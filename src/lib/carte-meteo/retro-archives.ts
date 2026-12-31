import archives from '@/data/pluies-extremes-66.json';
import relevesNeige from '@/data/neige-releves.json';
import type { DonneesRetro, StationRetro } from './retro';
import { cadreRetro, dansZoneRetro, departementsRetro, type ZoneRetro } from './retro-zones';

/**
 * Grands épisodes de pluie des Pyrénées-Orientales d'après les cartes « Cumuls pluviométriques » de Météo-France (Pluies extrêmes,
 * pluiesextremes.meteo.fr) : les relevés écrits sur chaque carte (lieu, cumul en mm), relevés un à un, et les pluies jour par jour
 * des mêmes stations (fichiers quotidiens de Météo-France, ou cartes de chaque jour pour l'Aïguat de 1940), ramenées au cumul de la carte.
 * La carte est refaite ici : couleurs interpolées entre les relevés (pondération par l'inverse du carré de la distance), sur une grille
 * de 200 m coupée au département (assez fine pour que les limites de couleur ne fassent pas d'escaliers). Elle ne reproduit pas la carte de Météo-France, qui tient compte du relief.
 */
interface PointArchive { n: string | null; la: number; lo: number; mm: number; j?: (number | null)[]; hors?: number }
interface EpisodeArchive { id: string; nom: string; titreMF: string | null; dates: string[]; edite: string | null; points: PointArchive[] }
const DONNEES = archives as { source: string; episodes: EpisodeArchive[] };

export const SOURCE_ARCHIVES = DONNEES.source;
/**
 * Neiges refaites d'après des hauteurs relevées sur place (observateurs, presse, agence routière), quand la grille SIM2 (carrés de 8 km)
 * les écrase : même carte que les pluies (interpolation entre les relevés, coupée à la zone), pour chaque zone de `zones`. Tous les relevés
 * colorent la carte ; seuls ceux de la zone ont une étiquette. Hors des Pyrénées-Orientales, rien au-delà de DISTANCE_NEIGE km d'un relevé.
 */
/** Altitude (`alt`) : celle du centre de la commune. */
interface PointNeige { n: string; dep: string; la: number; lo: number; alt: number; cm: number }
interface EpisodeNeige { id: string; nom: string; dates: string[]; zones: ZoneRetro[]; points: PointNeige[] }
const NEIGES = relevesNeige as { source: string; episodes: EpisodeNeige[] };
export const SOURCE_NEIGES = NEIGES.source;
export const DISTANCE_NEIGE = 40;
/** Identifiant de l'épisode dans une zone : celui du fichier pour les Pyrénées-Orientales, suivi de la zone ailleurs. */
const idNeige = (id: string, z: ZoneRetro) => (z === 'po' ? id : `${id}-${z}`);
export const EPISODES_NEIGES_RELEVES = NEIGES.episodes.flatMap((e) =>
  e.zones.map((zone) => ({ id: idNeige(e.id, zone), nom: e.nom, du: e.dates[0], au: e.dates[e.dates.length - 1], zone }))
);
/** Grille de chaque zone : cadre (sud, nord, ouest, est) et pas (degrés) ; 200 m dans les Pyrénées-Orientales, 1,5 à 3,5 km ailleurs. */
function grilleZone(z: ZoneRetro): { lat: number[]; lon: number[]; demi: number } {
  const cadre = cadreRetro(z) ?? [41.3, 51.15, -5.2, 9.6];
  const [pasLat, pasLon] = z === 'po' ? [PAS_LAT, PAS_LON] : z === 'mediterranee' ? [0.012, 0.016] : z === 'france' ? [0.03, 0.04] : [0.016, 0.022];
  const lat: number[] = [];
  const lon: number[] = [];
  for (let la = cadre[1]; la >= cadre[0] - pasLat; la -= pasLat)
    for (let lo = cadre[2] - pasLon; lo <= cadre[3] + pasLon; lo += pasLon) {
      lat.push(Math.round(la * 10000) / 10000);
      lon.push(Math.round(lo * 10000) / 10000);
    }
  return { lat, lon, demi: z === 'po' ? DEMI_ARCHIVES : pasLat * 0.53 };
}

export const EPISODES_ARCHIVES = DONNEES.episodes.map((e) => ({ id: e.id, nom: e.nom, du: e.dates[0], au: e.dates[e.dates.length - 1] }));

/** Grille de 200 m sur le cadre des Pyrénées-Orientales. */
const PAS_LAT = 0.0055 / 3;
const PAS_LON = 0.0075 / 3;
export const DEMI_ARCHIVES = 0.00097;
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

/**
 * Chaque carré de la grille : moyenne des relevés pondérée par l'inverse du carré de la distance en km (+1 km² pour adoucir les pics),
 * pour le total et pour la valeur à la fin de chaque jour, en un seul passage (la grille compte environ 210 000 carrés).
 */
function interpoler(lat: number[], lon: number[], pts: { la: number; lo: number }[], totaux: number[], parJourPoints: number[][]) {
  const n = parJourPoints[0]?.length ?? 0;
  const total = new Float64Array(lat.length);
  const parJourCarre = Array.from({ length: n }, () => new Float32Array(lat.length));
  const w = new Float64Array(pts.length);
  for (let c = 0; c < lat.length; c++) {
    const k = Math.cos((lat[c] * Math.PI) / 180);
    let somme = 0;
    for (let i = 0; i < pts.length; i++) {
      const dy = (pts[i].la - lat[c]) * 111;
      const dx = (pts[i].lo - lon[c]) * 111 * k;
      somme += w[i] = 1 / (dx * dx + dy * dy + 1);
    }
    let t = 0;
    for (let i = 0; i < pts.length; i++) t += w[i] * totaux[i];
    total[c] = t / somme;
    for (let j = 0; j < n; j++) {
      let v = 0;
      for (let i = 0; i < pts.length; i++) v += w[i] * parJourPoints[i][j];
      parJourCarre[j][c] = v / somme;
    }
  }
  return { total, parJourCarre };
}

const memo = new Map<string, DonneesRetro>();
/** Données d'un épisode d'archive (pluie « Pluies extrêmes » ou neige relevée sur place), au format de la rétrospective (null : inconnu). */
export function donneesArchive(id: string): DonneesRetro | null {
  if (memo.has(id)) return memo.get(id)!;
  const neige = EPISODES_NEIGES_RELEVES.find((x) => x.id === id);
  if (neige) {
    const d = donneesNeige(NEIGES.episodes.find((x) => id === x.id || id.startsWith(`${x.id}-`))!, neige.zone);
    memo.set(id, d);
    return d;
  }
  const e = DONNEES.episodes.find((x) => x.id === id);
  if (!e) return null;
  const { lat, lon } = grille();
  const pts = e.points;
  const jours = parJour(e);
  const cumulsPoints: number[][] = [];
  pts.forEach((_, i) => {
    let c = 0;
    cumulsPoints.push(jours[i].map((x) => (c += x)));
  });
  const { total, parJourCarre } = interpoler(lat, lon, pts, pts.map((p) => p.mm), cumulsPoints);
  const idx: number[] = [];
  total.forEach((v, i) => v >= 1 && idx.push(i));
  // Film : rien, puis le cumul à la fin de chaque jour.
  const film = {
    idx,
    jours: [
      { date: e.dates[0], h: idx.map(() => 0) },
      ...e.dates.map((date, j) => ({ date, h: idx.map((i) => Math.round(parJourCarre[j][i] * 10) / 10) })),
    ],
  };
  const stations: StationRetro[] = pts.flatMap((p, i) => {
    if (!p.n || p.hors) return [];
    // Plus forte pluie d'un jour : seulement si les relevés du jour sont connus pour toute la période.
    const j = p.j && p.j.every((x) => x != null) ? (p.j as number[]) : null;
    const k = j ? j.indexOf(Math.max(...j)) : -1;
    return [{ nom: p.n, lat: p.la, lon: p.lo, alt: 0, dep: '66', tn: null, tx: null, rr: p.mm, rrMax: j && e.dates.length > 1 ? [Math.round(jours[i][k]), e.dates[k]] : null, sansDegel: 0, gel: 0, chaud: 0 }];
  });
  const d: DonneesRetro = {
    type: 'pluie', zone: 'po', du: e.dates[0], au: e.dates[e.dates.length - 1], lat, lon, dep: lat.map(() => '66'), v: Array.from(total, (v) => (v >= 1 ? Math.round(v) : null)),
    normale: null, stations, jours: [], neigeJours: null,
    archive: { titreMF: e.titreMF, edite: e.edite, releves: pts.filter((p) => !p.hors).length, film },
  };
  memo.set(id, d);
  return d;
}

/** Neige relevée sur place : hauteur au sol interpolée entre les relevés ; film : rien, puis la hauteur relevée le jour de l'épisode. */
function donneesNeige(e: EpisodeNeige, zone: ZoneRetro): DonneesRetro {
  const { lat, lon, demi } = grilleZone(zone);
  const pts = e.points;
  const { total } = interpoler(lat, lon, pts, pts.map((p) => p.cm), []);
  // Loin de tout relevé, on ne sait pas : pas de couleur (sauf dans les Pyrénées-Orientales, où les relevés couvrent tout le département).
  if (zone !== 'po')
    for (let c = 0; c < lat.length; c++) {
      const k = Math.cos((lat[c] * Math.PI) / 180);
      let proche = Infinity;
      for (const p of pts) proche = Math.min(proche, ((p.la - lat[c]) * 111) ** 2 + ((p.lo - lon[c]) * 111 * k) ** 2);
      if (proche > DISTANCE_NEIGE ** 2) total[c] = 0;
    }
  const idx: number[] = [];
  total.forEach((v, i) => v >= 1 && idx.push(i));
  const h = idx.map((i) => Math.round(total[i]));
  const film = { idx, jours: [{ date: e.dates[0], h: idx.map(() => 0) }, ...e.dates.map((date) => ({ date, h }))] };
  const stations: StationRetro[] = pts
    .filter((p) => dansZoneRetro(zone, p.dep))
    .map((p) => ({ nom: p.n, lat: p.la, lon: p.lo, alt: p.alt, dep: p.dep, tn: null, tx: null, rr: null, rrMax: null, sansDegel: 0, gel: 0, chaud: 0, neige: p.cm }));
  // Les carrés n'ont pas de département : ils comptent tous dans la zone (la carte est coupée à ses départements au dessin).
  const depZone = departementsRetro(zone)?.[0] ?? '';
  return {
    type: 'neige', zone, du: e.dates[0], au: e.dates[e.dates.length - 1], lat, lon, dep: lat.map(() => depZone), v: Array.from(total, (v) => (v >= 1 ? Math.round(v) : null)),
    normale: null, stations, jours: [], neigeJours: null,
    archive: { titreMF: null, edite: null, releves: stations.length, film, source: SOURCE_NEIGES, demi, distance: zone === 'po' ? undefined : DISTANCE_NEIGE },
  };
}
