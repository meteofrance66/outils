import 'server-only';
import autoroutes from '../../../public/autoroutes.json';
import { lecteurPrevisions, type BasePrevisions, type FichierCommunes } from './base-previsions';
import { instantParis, jourParis } from './obs-pictos';
import { ajouterJours } from './pluie-totale';
import { MATIN, SOIR, ventDeTravers, type Troncon, type VentRoutesPrevu, type VentTroncon } from './vent-routes';

/** Vent de travers de chaque tronçon : rafales et direction d'AROME 0,01° (deux jours) puis d'ARPEGE 0,1° (quatre jours), à la commune la plus proche. */
const H = 3_600_000;
type Modele = 'arome' | 'arpege';
const LIBELLES: Record<Modele, string> = { arome: 'AROME 0,01°', arpege: 'ARPEGE 0,1°' };
export const TRONCONS = autoroutes as unknown as Troncon[];
/** `i` : rang du tronçon ; `h` : par échéance, l'heure (heures depuis 1970), la rafale (km/h) et la direction (degrés). */
export interface VentPoint { i: number; h: [number, number, number][] }

/** Commune la plus proche d'un tronçon ; nulle au-delà d'environ 12 km (fichier incomplet). */
export function communeProche(f: FichierCommunes, lat: number, lon: number): FichierCommunes['communes'][number] | null {
  let c: FichierCommunes['communes'][number] | null = null;
  let mini = 0.11 ** 2;
  for (const x of f.communes) {
    const d = (x[4] - lat) ** 2 + ((x[5] - lon) * 0.7) ** 2;
    if (d < mini) [mini, c] = [d, x];
  }
  return c;
}
export function ventDepartement(f: FichierCommunes, dep: string): { points: VentPoint[]; jours: string[] } {
  const [iR, iD] = ['wind_gust_kmh', 'wind_direction_deg'].map((n) => f.columns.values.indexOf(n));
  if (iR < 0 || iD < 0) throw new Error(`vent : colonnes absentes (${dep})`);
  const instants = f.forecast.map(([t]) => Date.parse(t));
  const [premier, dernier] = [instants[0], instants[instants.length - 1]];
  const jours: string[] = [];
  for (let d = jourParis(premier); instantParis(d, SOIR) <= dernier; d = ajouterJours(d, 1)) if (instantParis(d, SOIR) > premier) jours.push(d);
  const series = new Map<number, VentPoint['h']>();
  const points = TRONCONS.flatMap(([, dp, , lat, lon], i): VentPoint[] => {
    if (dp !== dep) return [];
    const c = communeProche(f, lat, lon);
    if (!c) return [];
    let h = series.get(c[6]);
    if (!h) {
      h = f.forecast.flatMap(([, valeurs], k): VentPoint['h'] => {
        const [r, d] = [valeurs[c[6]]?.[iR], valeurs[c[6]]?.[iD]];
        return typeof r === 'number' && typeof d === 'number' ? [[Math.round(instants[k] / H), Math.round(r), Math.round(d)]] : [];
      });
      series.set(c[6], h);
    }
    return [{ i, h }];
  });
  return { points, jours };
}

const lecteur = lecteurPrevisions<VentPoint, Modele>({ nom: 'vent-routes', version: 3, ageMax: 36 * H, resumer: ventDepartement });

/** Heure la plus exposée du tronçon entre deux instants ; nulle s'il manque trop d'échéances. */
export function pireHeure(h: VentPoint['h'], direction: number, debut: number, fin: number): VentTroncon | null {
  let pire: [number, number, number, number] | null = null;
  let n = 0;
  for (const [t, r, d] of h) {
    if (t * H <= debut || t * H > fin) continue;
    n++;
    const v = ventDeTravers(r, d, direction);
    if (!pire || v > pire[0]) pire = [v, r, d, t];
  }
  return !pire || n < Math.min(3, (fin - debut) / H) ? null : [Math.round(pire[0]), pire[1], pire[2], Number(new Date(pire[3] * H).toLocaleString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }))];
}

export function reponseVent(prets: { modele: Modele; base: Pick<BasePrevisions<VentPoint>, 'passage' | 'jours' | 'points'> }[], demande: string, maintenant: number): VentRoutesPrevu | null {
  // Dès 17 h, on passe au jour suivant.
  const jours = [...new Set(prets.flatMap((p) => p.base.jours))].filter((j) => instantParis(j, SOIR - 5) > maintenant).sort().slice(0, 4);
  const jour = jours.includes(demande) ? demande : jours[0];
  const [choix, secours] = prets.filter((p) => p.base.jours.includes(jour));
  if (!jour || !choix) return null;
  const debut = Math.max(instantParis(jour, MATIN), Math.floor(maintenant / H) * H);
  const fin = instantParis(jour, SOIR);
  const troncons: (VentTroncon | null)[] = TRONCONS.map(() => null);
  // Le second modèle ne sert que là où le premier n'a pas de valeur.
  for (const { i, h } of [...choix.base.points, ...(secours?.base.points ?? [])]) if (TRONCONS[i]) troncons[i] ??= pireHeure(h, TRONCONS[i][2], debut, fin);
  if (troncons.filter(Boolean).length < TRONCONS.length * 0.8) return null;
  return { jour, jours, de: SOIR - Math.round((fin - debut) / H), a: SOIR, modele: LIBELLES[choix.modele], passage: choix.base.passage.split('|')[0], troncons };
}
export async function ventRoutes(demande = ''): Promise<VentRoutesPrevu | null> {
  const [arome, arpege] = await Promise.all((['arome', 'arpege'] as const).map((m) => lecteur.lire(m).catch((e: Error) => (console.error('Vent sur les routes', m, e.message), null))));
  return reponseVent([...(arome ? [{ modele: 'arome' as const, base: arome }] : []), ...(arpege ? [{ modele: 'arpege' as const, base: arpege }] : [])], demande, Date.now());
}
export async function preparerVentRoutes(): Promise<void> {
  for (const m of ['arome', 'arpege'] as const) await lecteur.preparer(m);
}
