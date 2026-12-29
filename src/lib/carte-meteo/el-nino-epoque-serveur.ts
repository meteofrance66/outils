import 'server-only';
import { gunzipSync } from 'node:zlib';
import type { CarteEpoque, TypeEpoque } from './el-nino-epoque';
import { jamaisVu } from './jamais-vu-sim';

/**
 * Cartes de l'époque des grands El Niño : pluie d'une période (sommes SIM2 de « Du jamais vu ») et jours de neige au sol (bits SIM2 de
 * « La neige en France »), carré de 8 km par carré, dans l'ordre de la grille SIM2 (le même pour les deux dépôts).
 */
const CUMULS = (process.env.CUMULS_URL || 'https://data.alertes-meteo.com/cumuls-sim2').replace(/\/$/, '');
const NEIGE = 'https://data.alertes-meteo.com/neige-sim2-v2';
const JOUR = 86_400_000;

async function lire(url: string): Promise<Buffer> {
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`Cartes El Niño : ${url} HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

let grille: Promise<{ lat: number[]; lon: number[]; dep: string[] }> | null = null;
export function grilleSim() {
  grille ??= lire(`${CUMULS}/grille.json`).then((b) => {
    const { points } = JSON.parse(b.toString('utf8')) as { points: [number, number, number, number, string[] | null][] };
    return { lat: points.map((p) => p[2]), lon: points.map((p) => p[3]), dep: points.map((p) => p[4]?.[0] ?? '') };
  });
  grille.catch(() => (grille = null));
  return grille;
}

/** Fichiers de neige d'une année (un bit par carré et par jour) ; les années finies restent en mémoire. */
const annees = new Map<number, { a: number; p: Promise<Uint8Array> }>();
function neigeAnnee(a: number): Promise<Uint8Array> {
  const g = annees.get(a);
  const recente = a >= new Date().getUTCFullYear() - 1;
  if (g && (!recente || Date.now() - g.a < 6 * 3_600_000)) return g.p;
  const p = lire(`${NEIGE}/neige-${a}.bin.gz`).then((b) => new Uint8Array(gunzipSync(b)));
  p.catch(() => annees.delete(a));
  annees.set(a, { a: Date.now(), p });
  while (annees.size > 12) annees.delete(annees.keys().next().value!);
  return p;
}
let indexNeige: { a: number; p: Promise<{ octets_par_jour: number; mailles: number; annees: Record<string, { jours: number }> }> } | null = null;
function indexDeNeige() {
  if (!indexNeige || Date.now() - indexNeige.a > 3_600_000) {
    const p = lire(`${NEIGE}/index.json`).then((b) => JSON.parse(b.toString('utf8')));
    p.catch(() => (indexNeige = null));
    indexNeige = { a: Date.now(), p };
  }
  return indexNeige.p;
}

/** Jours de neige au sol de chaque carré sur la période, et nombre de carrés enneigés chaque jour parmi ceux que garde `garder`. */
export async function neigeSim(du: string, au: string, garder: (i: number) => boolean = () => true): Promise<{ du: string; au: string; v: number[]; jours: { date: string; n: number }[] }> {
  const ix = await indexDeNeige();
  const n = ix.mailles;
  const o = ix.octets_par_jour;
  const v = new Array<number>(n).fill(0);
  const jours: { date: string; n: number }[] = [];
  let dernier = du;
  for (let t = Date.parse(du); t <= Date.parse(au); t += JOUR) {
    const d = new Date(t);
    const a = d.getUTCFullYear();
    const k = Math.round((t - Date.UTC(a, 0, 1)) / JOUR);
    if (k >= (ix.annees[a]?.jours ?? 0)) break;
    const bits = await neigeAnnee(a);
    if ((k + 1) * o > bits.length) break;
    let compte = 0;
    for (let i = 0; i < n; i++)
      if ((bits[k * o + (i >> 3)] >> (i & 7)) & 1) {
        v[i]++;
        if (garder(i)) compte++;
      }
    dernier = d.toISOString().slice(0, 10);
    jours.push({ date: dernier, n: compte });
  }
  return { du, au: dernier, v, jours };
}

const memo = new Map<string, { a: number; p: Promise<CarteEpoque> }>();
export function carteEpoqueServeur(type: TypeEpoque, du: string, au: string): Promise<CarteEpoque> {
  const cle = `${type}|${du}|${au}`;
  const g = memo.get(cle);
  if (g && Date.now() - g.a < 6 * 3_600_000) return g.p;
  const p = (async (): Promise<CarteEpoque> => {
    const { lat, lon, dep } = await grilleSim();
    if (type === 'neige') {
      const r = await neigeSim(du, au);
      if (r.v.length !== lat.length) throw new Error('Cartes El Niño : grilles différentes');
      return { type, du: r.du, au: r.au, lat, lon, dep, v: r.v, normale: null };
    }
    const r = await jamaisVu('pluie', `${du}_${au}`);
    const m = r.jamais!.mailles;
    if (m.valeur.length !== lat.length) throw new Error('Cartes El Niño : grilles différentes');
    const mm = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? null : Math.round(x) / 100);
    return { type, du: r.jamais!.du, au: r.jamais!.au, lat, lon, dep, v: m.valeur.map(mm), normale: m.normale.map(mm) };
  })();
  p.catch(() => memo.delete(cle));
  memo.set(cle, { a: Date.now(), p });
  while (memo.size > 30) memo.delete(memo.keys().next().value!);
  return p;
}
