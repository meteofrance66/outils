import 'server-only';
import { gunzipSync } from 'node:zlib';
import type { ReponseTemperature } from './obs-temperature';
import type { MaillesSols, RapportSols } from './sols';
import { ajouterJours } from './pluie-totale';

/**
 * Humidité des sols de chaque maille SIM de Météo-France, un jour donné, et la même date de toutes les années depuis 1959 : un fichier par jour du
 * calendrier, préparé chaque nuit sur le VPS (scripts/vagues-sim2/sols.py). Les derniers demandés restent en mémoire.
 */
const BASE = (process.env.SOLS_URL || 'https://data.alertes-meteo.com/sols-sim2').replace(/\/$/, '');
const VALIDITE = 30 * 60_000;
const VIDE = -32768;
const REFERENCE = [1991, 2020];
/** Cartes gardées en mémoire (environ 1 Mo chacune). */
const MAX_CARTES = 12;

interface Index {
  maj: string;
  premiere: number;
  debut: string;
  fin: string;
  mailles: number;
}
type Grille = Pick<MaillesSols, 'x' | 'y' | 'deps'>;
let index: Index | null = null;
let verifieA = 0;
let lecture: Promise<Index> | null = null;
let grille: Grille | null = null;
const cartes = new Map<string, ReponseTemperature>();

async function lire(nom: string): Promise<Response> {
  const r = await fetch(`${BASE}/${nom}`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`${nom} : HTTP ${r.status}`);
  return r;
}

async function lireIndex(): Promise<Index> {
  if (index && Date.now() - verifieA < VALIDITE) return index;
  lecture ??= lire('index.json')
    .then((r) => r.json() as Promise<Index>)
    .then((i) => {
      if (index?.maj !== i.maj) cartes.clear();
      verifieA = Date.now();
      return (index = i);
    })
    .finally(() => {
      lecture = null;
    });
  // Index connu : il sert si la mise à jour échoue.
  return lecture.catch((e) => {
    if (!index) throw e;
    console.error('Humidité des sols', e);
    verifieA = Date.now() - VALIDITE + 5 * 60_000;
    return index;
  });
}

async function lireGrille(): Promise<Grille> {
  if (grille) return grille;
  const { points } = (await (await lire('grille.json')).json()) as { points: [number, number, number, number, string[] | null][] };
  return (grille = { x: points.map((p) => p[0]), y: points.map((p) => p[1]), deps: points.map((p) => (p[4] ?? []).join(' ')) });
}

/** Une ligne de `n` valeurs par année depuis `premiere`. */
async function lireJour(cle: string, n: number): Promise<Int16Array> {
  const b = gunzipSync(Buffer.from(await (await lire(`j/${cle}.bin.gz`)).arrayBuffer()));
  const v = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  if (!v.length || v.length % n) throw new Error(`fichier du ${cle} incohérent`);
  return v;
}

/** Le 29 février des années ordinaires manque : leur 28 février le remplace, pour comparer toutes les années. */
export function completerBissextile(jour29: Int16Array, jour28: Int16Array, n: number): Int16Array {
  const v = jour29.slice();
  for (let k = 0; k < v.length; k += n) if (v[k] === VIDE) v.set(jour28.subarray(k, k + n), k);
  return v;
}

/** Valeur du jour, normale, place parmi les autres années, et moyennes par groupe de départements. `v` : une ligne de `n` valeurs par année. */
export function comparer(v: Int16Array, n: number, premiere: number, annee: number, deps: string[]): Pick<RapportSols, 'annees' | 'groupes' | 'rang'> & { mailles: Pick<MaillesSols, 'valeur' | 'normale' | 'secs' | 'humides'> } {
  const annees = v.length / n;
  const rang = annee - premiere;
  if (rang < 0 || rang >= annees) throw new Error(`année ${annee} absente`);
  const valeur = Array.from(v.subarray(rang * n, (rang + 1) * n));
  const normale = new Array<number>(n).fill(0);
  const secs = new Array<number>(n).fill(0);
  const humides = new Array<number>(n).fill(0);
  const parDeps = new Map<string, { deps: string; n: number; moyennes: number[] }>();
  const groupe = deps.map((d) => {
    let g = parDeps.get(d);
    if (!g) parDeps.set(d, (g = { deps: d, n: 0, moyennes: new Array<number>(annees).fill(0) }));
    g.n++;
    return g;
  });
  const [r0, r1] = REFERENCE.map((a) => a - premiere);
  const nRef = Math.min(annees - 1, r1) - r0 + 1;
  for (let a = 0; a < annees; a++) {
    const reference = a >= r0 && a <= r1;
    for (let i = 0; i < n; i++) {
      const x = v[a * n + i];
      groupe[i].moyennes[a] += x;
      if (reference) normale[i] += x;
      if (a === rang) continue;
      if (x <= valeur[i]) secs[i]++;
      if (x >= valeur[i]) humides[i]++;
    }
  }
  return {
    annees,
    rang,
    mailles: { valeur, normale: normale.map((s) => Math.round(s / nRef)), secs, humides },
    groupes: [...parDeps.values()].map((g) => ({ ...g, moyennes: g.moyennes.map((s) => Math.round(s / g.n)) })),
  };
}

/** Jour demandé (AAAA-MM-JJ), ramené aux jours disponibles ; sinon le dernier connu. */
export async function humiditeDesSols(demande: string): Promise<ReponseTemperature> {
  const ix = await lireIndex();
  const valide = /^\d{4}-\d{2}-\d{2}$/.test(demande) && !Number.isNaN(Date.parse(`${demande}T00:00:00Z`)) && ajouterJours(demande, 0) === demande;
  const jour = !valide || demande > ix.fin ? ix.fin : demande < ix.debut ? ix.debut : demande;
  let r = cartes.get(jour);
  if (!r) {
    const n = ix.mailles;
    const cle = jour.slice(5);
    const [g, v] = await Promise.all([lireGrille(), cle === '02-29' ? Promise.all([lireJour(cle, n), lireJour('02-28', n)]).then(([a, b]) => completerBissextile(a, b, n)) : lireJour(cle, n)]);
    if (g.x.length !== n) throw new Error('grille des sols incohérente');
    const { mailles, ...reste } = comparer(v, n, ix.premiere, Number(jour.slice(0, 4)), g.deps);
    r = {
      majA: ix.maj, mode: 'maxi', jour, debut: `${jour}T06:00:00Z`, jusqua: `${ajouterJours(jour, 1)}T06:00:00Z`, complete: true, stations: [], ecartees: [],
      sols: { jour, min: ix.debut, max: ix.fin, premiere: ix.premiere, ...reste, mailles: { ...g, ...mailles } },
    };
    if (cartes.size >= MAX_CARTES) cartes.delete(cartes.keys().next().value!);
    cartes.set(jour, r);
  }
  return r;
}
