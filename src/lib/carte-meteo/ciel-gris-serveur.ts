import 'server-only';
import { lecteurPrevisions, type FichierCommunes } from './base-previsions';
import type { CielPrevu, PointCiel } from './ciel-gris';
import { instantParis, jourParis } from './obs-pictos';
import { ajouterJours } from './pluie-totale';
import { heuresSoleil, type Ciel } from './soleil-week-end';

/** Ciel de chaque jour couvert par ARPEGE 0,1° (Météo-France), une commune (la plus peuplée) par carré d'environ 10 km. */
const H = 3_600_000;
type Point = Omit<PointCiel, 'part' | 'tx' | 'pluie'> & { jours: Record<string, [number, number, number] | null> };

export function pointsCiel(f: FichierCommunes, dep: string): { points: Point[]; jours: string[] } {
  const [iC, iB, iM, iHaut, iT, iP] = ['cloud_cover_pct', 'cloud_low_pct', 'cloud_mid_pct', 'cloud_high_pct', 'temperature_c', 'precipitation_mm'].map((n) => f.columns.values.indexOf(n));
  if (iC < 0 || iT < 0 || iP < 0) throw new Error(`ciel : colonnes absentes (${dep})`);
  const instants = f.forecast.map(([t]) => Date.parse(t));
  const jours: string[] = [];
  for (let d = jourParis(instants[0]); d <= jourParis(instants[instants.length - 1]); d = ajouterJours(d, 1)) if (instants[0] <= instantParis(d, 9) && instants[instants.length - 1] >= instantParis(d, 18)) jours.push(d);
  // Les heures de Paris sont longues à calculer : une fois par jour, pas une fois par commune.
  const bornes = jours.map((j) => ({ j, debut: instantParis(j, 0), fin: instantParis(ajouterJours(j, 1), 0), h8: instantParis(j, 8), h18: instantParis(j, 18) }));
  const carres = new Map<string, FichierCommunes['communes'][number]>();
  for (const c of f.communes) {
    const cle = `${Math.floor(c[4] / 0.09)}|${Math.floor(c[5] / 0.125)}`;
    const deja = carres.get(cle);
    if (!deja || c[3] > deja[3]) carres.set(cle, c);
  }
  const lire = (v: (number | null)[] | undefined, i: number) => (i >= 0 && typeof v?.[i] === 'number' ? (v[i] as number) : null);
  const points = [...carres.values()].map((c): Point => {
    const heures = f.forecast.map(([, valeurs], k) => {
      const v = valeurs[c[6]];
      return { t: instants[k], total: lire(v, iC), bas: lire(v, iB), moyens: lire(v, iM), hauts: lire(v, iHaut), temp: lire(v, iT), pluie: lire(v, iP) };
    });
    const ciels: Ciel[] = heures.filter((x) => x.total != null);
    const parJour = bornes.map(({ j, debut, fin, h8, h18 }): [string, [number, number, number] | null] => {
      const journee = heures.filter((x) => x.t > h8 && x.t <= h18);
      const temps = journee.flatMap((x) => (x.temp == null ? [] : [x.temp]));
      if (temps.length < 3 || ciels.filter((x) => x.t >= debut && x.t < fin).length < 3) return [j, null];
      const soleil = heuresSoleil(ciels, c[4], c[5], debut, fin);
      const possible = heuresSoleil([debut, fin].map((t) => ({ t, total: 0, bas: 0, moyens: 0, hauts: 0 })), c[4], c[5], debut, fin);
      if (soleil == null || !possible) return [j, null];
      return [j, [Math.round((100 * soleil) / possible) / 100, Math.round(Math.max(...temps) * 10) / 10, Math.round(journee.reduce((s, x) => s + (x.pluie ?? 0), 0) * 10) / 10]];
    });
    return { nom: c[1], dep, lat: Math.round(c[4] * 1000) / 1000, lon: Math.round(c[5] * 1000) / 1000, alt: Math.round(f.points?.[c[6]]?.[3] ?? 0), hab: c[3], jours: Object.fromEntries(parJour) };
  });
  return { points, jours };
}

const lecteur = lecteurPrevisions<Point, 'arpege'>({ nom: 'ciel', version: 1, ageMax: 48 * H, resumer: pointsCiel });

/** `demande` : un des jours proposés, sinon le premier (après 17 h, on passe au jour suivant). */
export async function cielPrevu(demande = ''): Promise<CielPrevu | null> {
  const base = await lecteur.lire('arpege');
  if (!base) return null;
  const maintenant = Date.now();
  const jours = base.jours.filter((j) => instantParis(j, 17) > maintenant).slice(0, 4);
  const jour = jours.includes(demande) ? demande : jours[0];
  if (!jour) return null;
  const points = base.points.flatMap(({ jours: j, ...p }) => (j[jour] ? [{ ...p, part: j[jour]![0], tx: j[jour]![1], pluie: j[jour]![2] }] : []));
  return points.length < 1000 ? null : { jour, jours, passage: base.passage.split('|')[0], modele: 'ARPEGE 0,1°', points };
}
export const preparerCiel = () => lecteur.preparer('arpege');
