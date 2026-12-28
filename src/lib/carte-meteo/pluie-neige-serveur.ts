import 'server-only';
import { lecteurPrevisions, type FichierCommunes } from './base-previsions';
import { instantParis, jourParis } from './obs-pictos';
import { ajouterJours } from './pluie-totale';
import type { ZeroPrevu } from './altitude-zero';
import { limiteDepuisZero, type LimitePrevue, type PointLimite } from './pluie-neige';

/** Limite pluie-neige de chaque jour couvert par ARPEGE 0,1° (Météo-France), une commune (la plus peuplée) par carré d'environ 10 km. */
const H = 3_600_000;
/** Heure arrosée (mm en une heure) et jour arrosé (mm). */
const [HEURE_MIN, JOUR_MIN] = [0.2, 0.5];
type Jour = [limite: number | null, zero: number, eau: number, neige: 0 | 1, /** Altitude du 0°C : à 13 h, au plus bas et au plus haut du jour. */ midi: number, min: number, max: number];
type Point = Pick<PointLimite, 'nom' | 'dep' | 'lat' | 'lon' | 'alt' | 'hab'> & { jours: Record<string, Jour | null> };

/** Altitude du 0°C à toutes les heures : ARPEGE ne la donne plus que toutes les trois heures après deux jours. */
export function completer(v: (number | null)[], t: number[]): (number | null)[] {
  return v.map((x, i) => {
    if (x != null) return x;
    let [a, b] = [i - 1, i + 1];
    while (a >= 0 && v[a] == null) a--;
    while (b < v.length && v[b] == null) b++;
    if (a < 0 || b >= v.length || t[b] - t[a] > 6 * H) return null;
    return v[a]! + ((v[b]! - v[a]!) * (t[i] - t[a])) / (t[b] - t[a]);
  });
}

export function pointsLimite(f: FichierCommunes, dep: string): { points: Point[]; jours: string[] } {
  const [iZ, iP, iN] = ['freezing_level_m', 'precipitation_mm', 'snow_phase_code'].map((n) => f.columns.values.indexOf(n));
  if (iZ < 0 || iP < 0 || iN < 0) throw new Error(`pluie-neige : colonnes absentes (${dep})`);
  const t = f.forecast.map(([x]) => Date.parse(x));
  const bornes: { j: string; debut: number; midi: number; fin: number }[] = [];
  // Jours couverts au moins de 9 h à 21 h.
  for (let j = jourParis(t[0]); j <= jourParis(t[t.length - 1]); j = ajouterJours(j, 1)) if (t[0] <= instantParis(j, 9) && t[t.length - 1] >= instantParis(j, 21)) bornes.push({ j, debut: instantParis(j, 0), midi: instantParis(j, 13), fin: instantParis(ajouterJours(j, 1), 0) });
  const carres = new Map<string, FichierCommunes['communes'][number]>();
  for (const c of f.communes) {
    const cle = `${Math.floor(c[4] / 0.09)}|${Math.floor(c[5] / 0.125)}`;
    const deja = carres.get(cle);
    if (!deja || c[3] > deja[3]) carres.set(cle, c);
  }
  const lire = (k: number, id: number, i: number) => {
    const v = f.forecast[k][1][id]?.[i];
    return typeof v === 'number' ? v : null;
  };
  const points = [...carres.values()].map((c): Point => {
    const alt = Math.round(f.points?.[c[6]]?.[3] ?? 0);
    const zeros = completer(t.map((_, k) => lire(k, c[6], iZ)), t);
    const jours = bornes.map(({ j, debut, midi, fin }): [string, Jour | null] => {
      let [eau, limite, zeroPluie, zeroJour, neige]: [number, number | null, number, number, 0 | 1] = [0, null, 0, Infinity, 0];
      let [zMidi, ecartMidi, zMax] = [0, Infinity, 0];
      for (let k = 0; k < t.length; k++) {
        const z = zeros[k];
        if (t[k] <= debut || t[k] > fin || z == null) continue;
        if (Math.abs(t[k] - midi) < ecartMidi) [zMidi, ecartMidi] = [z, Math.abs(t[k] - midi)];
        zMax = Math.max(zMax, z);
        const [p, phase] = [lire(k, c[6], iP) ?? 0, lire(k, c[6], iN) ?? 0];
        eau += p;
        zeroJour = Math.min(zeroJour, z);
        if (p < HEURE_MIN) continue;
        // Phase 2 : pluie et neige mêlées ; 3 : neige.
        if (phase === 2 || phase === 3) neige = 1;
        const l = limiteDepuisZero(z, phase === 3 ? alt : null);
        if (limite == null || l < limite) [limite, zeroPluie] = [l, z];
      }
      if (!Number.isFinite(zeroJour)) return [j, null];
      const sec = limite == null || eau < JOUR_MIN;
      return [j, [sec ? null : limite, Math.round(sec ? zeroJour : zeroPluie), Math.round(eau * 10) / 10, sec ? 0 : neige, Math.round(zMidi), Math.round(zeroJour), Math.round(zMax)]];
    });
    return { nom: c[1], dep, lat: Math.round(c[4] * 1000) / 1000, lon: Math.round(c[5] * 1000) / 1000, alt, hab: c[3], jours: Object.fromEntries(jours) };
  });
  return { points, jours: bornes.map((b) => b.j) };
}

const lecteur = lecteurPrevisions<Point, 'arpege'>({ nom: 'pluie-neige', version: 2, ageMax: 48 * H, resumer: pointsLimite });

/** `demande` : un des jours proposés, sinon le premier (dès 17 h, on passe au jour suivant). */
export async function limitePrevue(demande = ''): Promise<LimitePrevue | null> {
  const base = await lecteur.lire('arpege');
  if (!base) return null;
  const jours = base.jours.filter((j) => instantParis(j, 17) > Date.now()).slice(0, 4);
  const jour = jours.includes(demande) ? demande : jours[0];
  if (!jour) return null;
  const points = base.points.flatMap(({ jours: j, ...p }): PointLimite[] => {
    const v = j[jour];
    return v ? [{ ...p, limite: v[0], zero: v[1], eau: v[2], neige: v[3] === 1 }] : [];
  });
  return points.length < 1000 ? null : { jour, jours, passage: base.passage.split('|')[0], modele: 'ARPEGE 0,1°', points };
}
/** Même lecture pour la carte « À quelle altitude gèle-t-il ? » ; dès 17 h, on passe au jour suivant. */
export async function zeroPrevu(demande = ''): Promise<ZeroPrevu | null> {
  const base = await lecteur.lire('arpege');
  const jours = base?.jours.filter((j) => instantParis(j, 17) > Date.now()).slice(0, 4) ?? [];
  const jour = jours.includes(demande) ? demande : jours[0];
  if (!base || !jour) return null;
  const points = base.points.flatMap(({ jours: j, ...p }) => (j[jour] ? [{ ...p, midi: j[jour][4], min: j[jour][5], max: j[jour][6] }] : []));
  return points.length < 1000 ? null : { jour, jours, passage: base.passage.split('|')[0], modele: 'ARPEGE 0,1°', points };
}
export const preparerLimite = () => lecteur.preparer('arpege');
