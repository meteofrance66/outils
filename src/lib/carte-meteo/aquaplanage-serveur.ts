import 'server-only';
import { SOUTENUE, type AquaplanagePrevu, type PluieTroncon } from './aquaplanage';
import { lecteurPrevisions, type BasePrevisions, type FichierCommunes } from './base-previsions';
import { instantParis, jourParis } from './obs-pictos';
import { ajouterJours } from './pluie-totale';
import { MATIN, SOIR } from './vent-routes';
import { communeProche, TRONCONS } from './vent-routes-serveur';

/** Pluie de chaque tronçon : AROME 0,01° (deux jours) puis ARPEGE 0,1° (quatre jours), à la commune la plus proche. */
const H = 3_600_000;
type Modele = 'arome' | 'arpege';
const LIBELLES: Record<Modele, string> = { arome: 'AROME 0,01°', arpege: 'ARPEGE 0,1°' };
/** `i` : rang du tronçon ; `h` : par échéance, l'heure de fin (heures depuis 1970), le nombre d'heures et la pluie sans la neige (mm). */
export interface EauPoint { i: number; h: [number, number, number][] }

export function eauDepartement(f: FichierCommunes, dep: string): { points: EauPoint[]; jours: string[] } {
  const [iP, iN] = ['precipitation_mm', 'snowfall_mm'].map((n) => f.columns.values.indexOf(n));
  if (iP < 0) throw new Error(`aquaplanage : colonne absente (${dep})`);
  const t = f.forecast.map(([x]) => Math.round(Date.parse(x) / H));
  const jours: string[] = [];
  for (let d = jourParis(t[0] * H); instantParis(d, SOIR) <= t[t.length - 1] * H; d = ajouterJours(d, 1)) if (instantParis(d, SOIR) > t[0] * H) jours.push(d);
  const series = new Map<number, EauPoint['h']>();
  const points = TRONCONS.flatMap(([, dp, , lat, lon], i): EauPoint[] => {
    const c = dp === dep ? communeProche(f, lat, lon) : null;
    if (!c) return [];
    let h = series.get(c[6]);
    if (!h) {
      h = f.forecast.flatMap(([, valeurs], k): EauPoint['h'] => {
        const [p, n] = [valeurs[c[6]]?.[iP], iN < 0 ? 0 : valeurs[c[6]]?.[iN]];
        return k && typeof p === 'number' ? [[t[k], t[k] - t[k - 1], Math.round(Math.max(0, p - (n ?? 0)) * 10) / 10]] : [];
      });
      series.set(c[6], h);
    }
    return h.length ? [{ i, h }] : [];
  });
  return { points, jours };
}

const lecteur = lecteurPrevisions<EauPoint, Modele>({ nom: 'aquaplanage', version: 2, ageMax: 36 * H, resumer: eauDepartement });
const heure = (t: number) => Number(new Date(t * H).toLocaleString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }));

/** Pluie la plus forte entre deux instants et heures de pluie soutenue autour ; nulle s'il manque plus d'un quart de la période. */
export function pluieTroncon(h: EauPoint['h'], debut: number, fin: number): PluieTroncon | null {
  const l = h.filter(([t]) => t * H > debut && t * H <= fin);
  if (l.reduce((s, x) => s + x[1], 0) < ((fin - debut) / H) * 0.75) return null;
  const force = (k: number) => (l[k] ? l[k][2] / l[k][1] : 0);
  let k = 0;
  for (let j = 1; j < l.length; j++) if (force(j) > force(k)) k = j;
  const seuil = Math.min(SOUTENUE, force(k));
  let [a, b] = [k, k];
  while (force(k) > 0 && a > 0 && force(a - 1) >= seuil) a--;
  while (force(k) > 0 && b < l.length - 1 && force(b + 1) >= seuil) b++;
  return [Math.round(force(k) * 10) / 10, heure(Math.max(l[a][0] - l[a][1], debut / H)), heure(l[b][0]), Math.round(l.reduce((s, x) => s + x[2], 0) * 10) / 10];
}

export function reponseEau(prets: { modele: Modele; base: Pick<BasePrevisions<EauPoint>, 'passage' | 'jours' | 'points'> }[], demande: string, maintenant: number): AquaplanagePrevu | null {
  // Dès 17 h, on passe au jour suivant.
  const jours = [...new Set(prets.flatMap((p) => p.base.jours))].filter((j) => instantParis(j, SOIR - 5) > maintenant).sort().slice(0, 4);
  const jour = jours.includes(demande) ? demande : jours[0];
  const dispo = prets.filter((p) => p.base.jours.includes(jour));
  if (!jour || !dispo.length) return null;
  const debut = Math.max(instantParis(jour, MATIN), Math.floor(maintenant / H) * H);
  const fin = instantParis(jour, SOIR);
  const troncons: (PluieTroncon | null)[] = TRONCONS.map(() => null);
  // Le second modèle ne sert que là où le premier n'a pas de valeur.
  for (const { base } of dispo) for (const { i, h } of base.points) if (TRONCONS[i]) troncons[i] ??= pluieTroncon(h, debut, fin);
  if (troncons.filter(Boolean).length < TRONCONS.length * 0.8) return null;
  return { jour, jours, de: SOIR - Math.round((fin - debut) / H), a: SOIR, modele: LIBELLES[dispo[0].modele], passage: dispo[0].base.passage.split('|')[0], troncons };
}
export async function aquaplanagePrevu(demande = ''): Promise<AquaplanagePrevu | null> {
  const [arome, arpege] = await Promise.all((['arome', 'arpege'] as const).map((m) => lecteur.lire(m).catch((e: Error) => (console.error('Aquaplanage', m, e.message), null))));
  return reponseEau([...(arome ? [{ modele: 'arome' as const, base: arome }] : []), ...(arpege ? [{ modele: 'arpege' as const, base: arpege }] : [])], demande, Date.now());
}
export async function preparerAquaplanage(): Promise<void> {
  for (const m of ['arome', 'arpege'] as const) await lecteur.preparer(m);
}
