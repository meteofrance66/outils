import 'server-only';
import { inflateSync } from 'node:zlib';
import { PLAGES, versOctet, type GrilleMer, type MerDuJour, type PointMer } from './temperature-mer';

/** Température de la mer : image de valeurs NASA/JPL MUR préparée toutes les six heures sur le serveur de données, et écart à la moyenne lu chez la NOAA. */
const DEPOT = (process.env.MER_URL || 'https://data.alertes-meteo.com/sst').replace(/\/$/, '');
const ECARTS = 'https://coastwatch.pfeg.noaa.gov/erddap/griddap/jplMURSST41anom1day.csv0?sstAnom[(last)][(41):5:(51.6)][(-6):5:(10)]';
const JOUR = 86_400_000;
/** Au-delà, l'analyse est trop vieille pour être publiée comme « du jour ». */
const AGE_MAX = 5 * JOUR;
export interface Bornes { ouest: number; est: number; nord: number; sud: number }
export interface ImageMer { largeur: number; hauteur: number; rva: Uint8Array }

/** PNG 8 bits rouge-vert-bleu(-alpha), non entrelacé : seule forme publiée. */
export function lirePng(b: Buffer): ImageMer {
  if (b.toString('latin1', 1, 4) !== 'PNG') throw new Error('mer : image illisible');
  const [largeur, hauteur] = [b.readUInt32BE(16), b.readUInt32BE(20)];
  const n = { 2: 3, 6: 4 }[b[25]];
  if (b[24] !== 8 || !n || b[28] !== 0 || largeur * hauteur > 4e6) throw new Error('mer : format d’image imprévu');
  const morceaux: Buffer[] = [];
  for (let i = 8; i + 8 < b.length; ) {
    const l = b.readUInt32BE(i);
    if (b.toString('latin1', i + 4, i + 8) === 'IDAT') morceaux.push(b.subarray(i + 8, i + 8 + l));
    i += l + 12;
  }
  const s = inflateSync(Buffer.concat(morceaux));
  const ligne = largeur * n;
  if (s.length !== (ligne + 1) * hauteur) throw new Error('mer : image incomplète');
  const o = new Uint8Array(ligne * hauteur);
  for (let y = 0; y < hauteur; y++) {
    const filtre = s[y * (ligne + 1)];
    for (let x = 0; x < ligne; x++) {
      const k = y * ligne + x;
      const a = x >= n ? o[k - n] : 0;
      const h = y ? o[k - ligne] : 0;
      const d = x >= n && y ? o[k - ligne - n] : 0;
      let p = 0;
      if (filtre === 1) p = a;
      else if (filtre === 2) p = h;
      else if (filtre === 3) p = (a + h) >> 1;
      else if (filtre === 4) {
        const [pa, ph, pd] = [Math.abs(h - d), Math.abs(a - d), Math.abs(a + h - 2 * d)];
        p = pa <= ph && pa <= pd ? a : ph <= pd ? h : d;
      }
      o[k] = s[y * (ligne + 1) + 1 + x] + p;
    }
  }
  if (n === 4) return { largeur, hauteur, rva: o };
  const rva = new Uint8Array(largeur * hauteur * 4).fill(255);
  for (let i = 0; i < largeur * hauteur; i++) rva.set(o.subarray(i * 3, i * 3 + 3), i * 4);
  return { largeur, hauteur, rva };
}
/** Température d'un point de l'image : (rouge × 256 + vert) / 10 − 10 ; nulle hors de la mer ou si la valeur est impossible. */
const temperature = (m: ImageMer, x: number, y: number): number | null => {
  if (x < 0 || y < 0 || x >= m.largeur || y >= m.hauteur) return null;
  const i = (y * m.largeur + x) * 4;
  const t = (m.rva[i] * 256 + m.rva[i + 1]) / 10 - 10;
  return m.rva[i + 3] && t >= -2 && t <= 36 ? t : null;
};
const mercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

/** Moyenne des quatre points de mer les plus proches, à moins de 15 km ; `valeurs` : [km, valeur]. */
export function auLarge(valeurs: [number, number][]): number | null {
  const l = valeurs.filter(([d]) => d <= 15).sort((a, b) => a[0] - b[0]).slice(0, 4);
  return l.length ? l.reduce((s, [, v]) => s + v, 0) / l.length : null;
}
const km = (lat: number, lon: number, lat2: number, lon2: number) => Math.hypot((lat2 - lat) * 111.2, (lon2 - lon) * 111.2 * Math.cos((lat * Math.PI) / 180));

export function lireMer(m: ImageMer, b: Bornes, ecarts: [number, number, number][]): { points: PointMer[]; grille: GrilleMer } {
  const [n, s] = [mercator(b.nord), mercator(b.sud)];
  const points = PLAGES.flatMap(([nom, dep, lat, lon]): PointMer[] => {
    const [cx, cy] = [Math.floor(((lon - b.ouest) / (b.est - b.ouest)) * m.largeur), Math.floor(((n - mercator(lat)) / (n - s)) * m.hauteur)];
    const l: [number, number][] = [];
    for (let y = cy - 12; y <= cy + 12; y++)
      for (let x = cx - 12; x <= cx + 12; x++) {
        const t = temperature(m, x, y);
        if (t == null) continue;
        const la = (Math.atan(Math.exp(n - ((y + 0.5) / m.hauteur) * (n - s))) * 360) / Math.PI - 90;
        l.push([km(lat, lon, la, b.ouest + ((x + 0.5) / m.largeur) * (b.est - b.ouest)), t]);
      }
    const t = auLarge(l);
    if (t == null) return [];
    const e = auLarge(ecarts.filter(([la, lo]) => Math.abs(la - lat) < 0.15 && Math.abs(lo - lon) < 0.2).map(([la, lo, v]) => [km(lat, lon, la, lo), v]));
    return [{ nom, dep, lat, lon, t: Math.round(t * 10) / 10, ecart: e == null || Math.abs(e) > 8 ? null : Math.round(e * 10) / 10 }];
  });
  // Un point sur deux suffit au dessin ; la mer déborde un peu sous la France, dessinée par-dessus.
  const [largeur, hauteur] = [Math.ceil(m.largeur / 2), Math.ceil(m.hauteur / 2)];
  let g: Uint8Array = new Uint8Array(largeur * hauteur);
  for (let y = 0; y < hauteur; y++) for (let x = 0; x < largeur; x++) g[y * largeur + x] = versOctet(temperature(m, 2 * x, 2 * y));
  for (let k = 0; k < 2; k++) {
    const a = g.slice();
    for (let y = 1; y < hauteur - 1; y++)
      for (let x = 1; x < largeur - 1; x++) {
        const i = y * largeur + x;
        if (g[i]) continue;
        const v = [g[i - 1], g[i + 1], g[i - largeur], g[i + largeur]].filter(Boolean);
        if (v.length) a[i] = Math.round(v.reduce((t, z) => t + z, 0) / v.length);
      }
    g = a;
  }
  return { points, grille: { largeur, hauteur, ...b, octets: Buffer.from(g).toString('base64') } };
}

export function lireEcarts(csv: string): { jour: string; valeurs: [number, number, number][] } | null {
  const valeurs: [number, number, number][] = [];
  let jour = '';
  for (const ligne of csv.split('\n')) {
    const [t, la, lo, v] = ligne.split(',');
    if (!v || v.trim() === 'NaN' || !Number.isFinite(Number(v))) continue;
    jour ||= t.slice(0, 10);
    valeurs.push([Number(la), Number(lo), Number(v)]);
  }
  return valeurs.length > 1000 ? { jour, valeurs } : null;
}
async function obtenir(url: string, delai: number): Promise<Response> {
  const r = await fetch(url, { cache: 'no-store', headers: { 'User-Agent': 'meteo-carte' }, signal: AbortSignal.timeout(delai) });
  if (!r.ok) throw new Error(`mer : HTTP ${r.status}`);
  return r;
}
let garde: { a: number; mer: MerDuJour } | null = null;
let lecture: Promise<MerDuJour> | null = null;
async function lire(): Promise<MerDuJour> {
  const meta = (await (await obtenir(`${DEPOT}/sst_france_metadata.json`, 15_000)).json()) as { analysis_time?: string; render?: { bounds?: { west: number; east: number; north: number; south: number } } };
  const quand = Date.parse(meta.analysis_time ?? '');
  const b = meta.render?.bounds;
  if (!b || !Number.isFinite(quand)) throw new Error('mer : description incomplète');
  if (Date.now() - quand > AGE_MAX) throw new Error('mer : analyse trop ancienne');
  const [image, ecarts] = await Promise.all([
    obtenir(`${DEPOT}/sst_france_values.png`, 20_000).then(async (r) => lirePng(Buffer.from(await r.arrayBuffer()))),
    obtenir(ECARTS, 25_000).then(async (r) => lireEcarts(await r.text())).catch((e: Error) => (console.error('Température de la mer, écarts', e.message), null)),
  ]);
  const jour = new Date(quand).toISOString().slice(0, 10);
  // L'écart d'un autre jour reste juste à un ou deux jours près ; au-delà, il n'est pas montré.
  const proche = ecarts && Math.abs(Date.parse(ecarts.jour) - Date.parse(jour)) <= 2 * JOUR ? ecarts : null;
  const { points, grille } = lireMer(image, { ouest: b.west, est: b.east, nord: b.north, sud: b.south }, proche?.valeurs ?? []);
  if (points.length < PLAGES.length * 0.8) throw new Error(`mer : ${points.length} plages seulement`);
  return { jour, jourEcart: proche?.jour ?? null, points, grille };
}
/** Relue toutes les heures ; la dernière bonne lecture sert si la source ne répond pas. */
export async function merDuJour(): Promise<MerDuJour> {
  if (garde && Date.now() - garde.a < 3_600_000) return garde.mer;
  lecture ??= lire().then((mer) => (garde = { a: Date.now(), mer }).mer).finally(() => {
    lecture = null;
  });
  return lecture.catch((e) => {
    if (!garde || Date.now() - Date.parse(garde.mer.jour) > AGE_MAX) throw e;
    console.error('Température de la mer', e);
    garde.a = Date.now() - 3_000_000;
    return garde.mer;
  });
}
