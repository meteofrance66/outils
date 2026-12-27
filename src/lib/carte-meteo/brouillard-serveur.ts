import 'server-only';
import { lecteurPrevisions, type BasePrevisions, type FichierCommunes } from './base-previsions';
import { MOMENTS, type BrouillardPrevu, type Moment, type PointBrouillard } from './brouillard';
import { instantParis, jourParis } from './obs-pictos';
import { ajouterJours } from './pluie-totale';
import { communeProche, TRONCONS } from './vent-routes-serveur';

/**
 * Visibilité heure par heure du modèle HARMONIE (KNMI, 60 heures) : la colonne « visibilité » d'AROME, d'ARPEGE et du CEP est vide dans nos
 * fichiers (vérifié le 27 décembre 2026). Pour les affiches, une commune par carré d'environ 10 km ; pour les routes, la commune du tronçon.
 */
const H = 3_600_000;
/** Heure (depuis 1970) et visibilité en mètres. */
type Heures = [number, number][];
type Lieu = Pick<PointBrouillard, 'nom' | 'dep' | 'lat' | 'lon' | 'alt' | 'hab'>;
/** `h0` : première heure ; `m` : une valeur par heure, −1 si elle manque (une simple liste de nombres prend bien moins de mémoire que des couples). */
export interface PointVisibilite { i?: number; lieu?: Lieu; h0: number; m: number[] }
export const heuresDe = (p: Pick<PointVisibilite, 'h0' | 'm'>): Heures => p.m.flatMap((x, k): Heures => (x < 0 ? [] : [[p.h0 + k, x]]));

/** Une commune (la plus peuplée) par carré d'environ 10 km ; toutes celles des Pyrénées-Orientales. */
export function communesCarte(f: FichierCommunes, dep: string): FichierCommunes['communes'] {
  if (dep === '66') return f.communes;
  const carres = new Map<string, FichierCommunes['communes'][number]>();
  for (const c of f.communes) {
    const cle = `${Math.floor(c[4] / 0.09)}|${Math.floor(c[5] / 0.125)}`;
    const deja = carres.get(cle);
    if (!deja || c[3] > deja[3]) carres.set(cle, c);
  }
  return [...carres.values()];
}
export const lieuCommune = (f: FichierCommunes, c: FichierCommunes['communes'][number], dep: string): Lieu => ({ nom: c[1], dep, lat: Math.round(c[4] * 1000) / 1000, lon: Math.round(c[5] * 1000) / 1000, alt: Math.round(f.points?.[c[6]]?.[3] ?? 0), hab: c[3] });

export function visibiliteDepartement(f: FichierCommunes, dep: string): { points: PointVisibilite[]; jours: string[] } {
  const iV = f.columns.values.indexOf('visibility_km');
  if (iV < 0) throw new Error(`brouillard : visibilité absente (${dep})`);
  const t = f.forecast.map(([x]) => Date.parse(x));
  const h0 = Math.round(t[0] / H);
  const nb = Math.round(t[t.length - 1] / H) - h0 + 1;
  const series = new Map<number, number[]>();
  const serie = (c: FichierCommunes['communes'][number]) => {
    let m = series.get(c[6]);
    if (!m) {
      m = new Array<number>(nb).fill(-1);
      f.forecast.forEach(([, v], k) => {
        const x = v[c[6]]?.[iV];
        // Au-delà de 5 km, la valeur exacte ne sert pas : les séries sans brouillard deviennent identiques et sont partagées.
        if (typeof x === 'number') m![Math.round(t[k] / H) - h0] = x >= 5 ? 5000 : Math.round(x * 100) * 10;
      });
      series.set(c[6], m);
    }
    return m;
  };
  const jours: string[] = [];
  for (let d = jourParis(t[0]); d <= jourParis(t[t.length - 1]); d = ajouterJours(d, 1)) jours.push(d);
  return {
    jours,
    points: [
      ...communesCarte(f, dep).map((c) => ({ lieu: lieuCommune(f, c, dep), h0, m: serie(c) })),
      ...TRONCONS.flatMap(([, dp, , lat, lon], i): PointVisibilite[] => {
        const c = dp === dep ? communeProche(f, lat, lon) : null;
        return c ? [{ i, h0, m: serie(c) }] : [];
      }),
    ],
  };
}
const lecteur = lecteurPrevisions<PointVisibilite, 'harmonie'>({ nom: 'brouillard', version: 3, ageMax: 30 * H, resumer: visibiliteDepartement });
export const lireVisibilite = () => lecteur.lire('harmonie').catch((e: Error) => (console.error('Brouillard', e.message), null));
const heure = (t: number) => Number(new Date(t * H).toLocaleString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }));

/** Visibilité la plus faible entre deux instants et heures de brouillard (moins d'un kilomètre) autour ; nulle s'il manque plus d'un quart de la période. */
export function pireVisibilite(h: Heures, debut: number, fin: number): Pick<PointBrouillard, 'metres' | 'de' | 'a'> | null {
  const l = h.filter(([t]) => t * H >= debut && t * H <= fin);
  if (!l.length || l.length < ((fin - debut) / H) * 0.75) return null;
  let k = 0;
  for (let j = 1; j < l.length; j++) if (l[j][1] < l[k][1]) k = j;
  let [a, b] = [k, k];
  if (l[k][1] < 1000) {
    while (a > 0 && l[a - 1][1] < 1000) a--;
    while (b < l.length - 1 && l[b + 1][1] < 1000) b++;
  }
  return { metres: l[k][1], de: heure(l[a][0]), a: heure(l[b][0]) };
}
const bornes = (jour: string, m: Moment): [number, number] => {
  const [, , de, a] = MOMENTS.find((x) => x[0] === m)!;
  return [instantParis(jour, de), instantParis(jour, a)];
};
export function reponseBrouillard(base: Pick<BasePrevisions<PointVisibilite>, 'passage' | 'jours' | 'points'> | null, demande: string, maintenant: number): BrouillardPrevu | null {
  const lieux = base?.points.filter((p) => p.lieu) ?? [];
  if (!base || !lieux.length) return null;
  const derniere = lieux[0].h0 + lieux[0].m.length - 1;
  // Un matin ou une soirée reste proposé jusqu'à deux heures avant sa fin.
  const choix = base.jours.flatMap((j) => MOMENTS.map(([m]) => ({ cle: `${j}-${m}`, jour: j, moment: m }))).filter(({ jour, moment }) => {
    const [, fin] = bornes(jour, moment);
    return fin - 2 * H > maintenant && fin <= derniere * H;
  });
  const c = choix.find((x) => x.cle === demande) ?? choix[0];
  if (!c) return null;
  const [d, fin] = bornes(c.jour, c.moment);
  const debut = Math.max(d, Math.floor(maintenant / H) * H);
  const points = lieux.flatMap((p): PointBrouillard[] => {
    const v = pireVisibilite(heuresDe(p), debut, fin);
    return v ? [{ ...p.lieu!, ...v }] : [];
  });
  return points.length < 1000 ? null : { ...c, choix, passage: base.passage.split('|')[0], points };
}
export const brouillardPrevu = async (demande = '') => reponseBrouillard(await lireVisibilite(), demande, Date.now());
export const preparerBrouillard = () => lecteur.preparer('harmonie');
