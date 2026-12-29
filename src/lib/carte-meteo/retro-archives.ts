import archives from '@/data/pluies-extremes-66.json';
import type { DonneesRetro, StationRetro } from './retro';

/**
 * Grands épisodes de pluie des Pyrénées-Orientales d'après les cartes « Cumuls pluviométriques » de Météo-France (Pluies extrêmes,
 * pluiesextremes.meteo.fr) : les relevés écrits sur chaque carte (lieu, cumul en mm), relevés un à un, et les pluies jour par jour
 * des mêmes stations (fichiers quotidiens de Météo-France, ou cartes de chaque jour pour l'Aïguat de 1940), ramenées au cumul de la carte.
 * La carte est refaite ici : couleurs interpolées entre les relevés (pondération par l'inverse du carré de la distance), sur une grille
 * de 600 m coupée au département. Elle ne reproduit pas la carte de Météo-France, qui tient compte du relief.
 */
interface PointArchive { n: string | null; la: number; lo: number; mm: number; j?: (number | null)[]; hors?: number }
interface EpisodeArchive { id: string; nom: string; titreMF: string | null; dates: string[]; edite: string | null; points: PointArchive[] }
const DONNEES = archives as { source: string; episodes: EpisodeArchive[] };

export const SOURCE_ARCHIVES = DONNEES.source;
export const EPISODES_ARCHIVES = DONNEES.episodes.map((e) => ({ id: e.id, nom: e.nom, du: e.dates[0], au: e.dates[e.dates.length - 1] }));

/** Grille de 600 m sur le cadre des Pyrénées-Orientales. */
const PAS_LAT = 0.0055;
const PAS_LON = 0.0075;
export const DEMI_ARCHIVES = 0.0029;
function grille(): { lat: number[]; lon: number[] } {
  const lat: number[] = [];
  const lon: number[] = [];
  for (let la = 42.98; la >= 42.3; la -= PAS_LAT)
    for (let lo = 1.66; lo <= 3.22; lo += PAS_LON) {
      lat.push(Math.round(la * 10000) / 10000);
      lon.push(Math.round(lo * 10000) / 10000);
    }
  return { lat, lon };
}

/** Pluie de chaque point jour par jour : ses relevés du jour, sinon la répartition moyenne des points qui les ont tous. */
function parJour(e: EpisodeArchive): number[][] {
  const n = e.dates.length;
  const complets = e.points.filter((p) => p.j && p.j.every((x) => x != null) && p.mm > 0);
  const forme = Array.from({ length: n }, (_, k) => (complets.length ? complets.reduce((s, p) => s + p.j![k]! / p.mm, 0) / complets.length : 1 / n));
  return e.points.map((p) => {
    const connus = p.j ?? Array<number | null>(n).fill(null);
    const reste = Math.max(0, p.mm - connus.reduce<number>((s, x) => s + (x ?? 0), 0));
    const poids = forme.reduce((s, f, k) => s + (connus[k] == null ? f : 0), 0);
    const vides = connus.filter((x) => x == null).length;
    return connus.map((x, k) => x ?? (poids > 0 ? (reste * forme[k]) / poids : vides ? reste / vides : 0));
  });
}

const memo = new Map<string, DonneesRetro>();
/** Données d'un épisode d'archive, au format de la rétrospective (null : inconnu). */
export function donneesArchive(id: string): DonneesRetro | null {
  if (memo.has(id)) return memo.get(id)!;
  const e = DONNEES.episodes.find((x) => x.id === id);
  if (!e) return null;
  const { lat, lon } = grille();
  const pts = e.points;
  const jours = parJour(e);
  // Poids de chaque point pour chaque carré (inverse du carré de la distance en km, +1 km² pour adoucir les pics).
  const poids = lat.map((la, c) => {
    const k = Math.cos((la * Math.PI) / 180);
    const w = pts.map((p) => 1 / (((p.la - la) * 111) ** 2 + ((p.lo - lon[c]) * 111 * k) ** 2 + 1));
    const s = w.reduce((a, b) => a + b, 0);
    return w.map((x) => x / s);
  });
  const champ = (valeurs: number[]) => poids.map((w) => w.reduce((s, x, i) => s + x * valeurs[i], 0));
  const total = champ(pts.map((p) => p.mm));
  const idx = total.flatMap((v, i) => (v >= 1 ? [i] : []));
  // Film : rien, puis le cumul à la fin de chaque jour.
  const cumuls: number[][] = [pts.map(() => 0)];
  e.dates.forEach((_, k) => cumuls.push(pts.map((_, i) => cumuls[k][i] + jours[i][k])));
  const film = {
    idx,
    jours: cumuls.map((c, k) => {
      const v = champ(c);
      return { date: e.dates[Math.max(0, k - 1)], h: idx.map((i) => Math.round(v[i] * 10) / 10) };
    }),
  };
  const stations: StationRetro[] = pts.flatMap((p, i) => {
    if (!p.n || p.hors) return [];
    // Plus forte pluie d'un jour : seulement si les relevés du jour sont connus pour toute la période.
    const j = p.j && p.j.every((x) => x != null) ? (p.j as number[]) : null;
    const k = j ? j.indexOf(Math.max(...j)) : -1;
    return [{ nom: p.n, lat: p.la, lon: p.lo, alt: 0, dep: '66', tn: null, tx: null, rr: p.mm, rrMax: j && e.dates.length > 1 ? [Math.round(jours[i][k]), e.dates[k]] : null, sansDegel: 0, gel: 0, chaud: 0 }];
  });
  const d: DonneesRetro = {
    type: 'pluie', zone: 'po', du: e.dates[0], au: e.dates[e.dates.length - 1], lat, lon, dep: lat.map(() => '66'), v: total.map((v) => (v >= 1 ? Math.round(v) : null)),
    normale: null, stations, jours: [], neigeJours: null,
    archive: { titreMF: e.titreMF, edite: e.edite, releves: pts.filter((p) => !p.hors).length, film },
  };
  memo.set(id, d);
  return d;
}
