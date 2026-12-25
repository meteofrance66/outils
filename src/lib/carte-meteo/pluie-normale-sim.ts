import 'server-only';
import { gunzipSync } from 'node:zlib';
import { departementsMaille } from './mailles-hors-france';
import type { ReponseTemperature } from './obs-temperature';
import type { MaillesPluie } from './pluie-normale';
import { ajouterJours, bornesPluie, joursEntre } from './pluie-totale';

/**
 * Pluie de chaque maille SIM de Météo-France sur une période, et sa normale 1991-2020 aux mêmes dates : fichiers préparés chaque nuit sur le VPS
 * (scripts/vagues-sim2/pluie-normale.py), gardés en mémoire.
 */
const BASE = (process.env.PLUIE_NORMALE_URL || 'https://data.alertes-meteo.com/pluie-normale-sim2').replace(/\/$/, '');
const VALIDITE = 30 * 60_000;

interface Base {
  maj: string;
  debut: string;
  fin: string;
  n: number;
  /** Une ligne de `n` valeurs par jour : dixièmes de mm. */
  jours: Int16Array;
  /** Du 1er janvier au 31 décembre d'une année bissextile : centièmes de mm. */
  normales: Uint16Array;
  grille: Pick<MaillesPluie, 'x' | 'y' | 'deps'>;
}
let base: Base | null = null;
let verifieeA = 0;
let lecture: Promise<Base> | null = null;
const reponses = new Map<string, ReponseTemperature>();

async function lire(nom: string): Promise<Response> {
  const r = await fetch(`${BASE}/${nom}`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`${nom} : HTTP ${r.status}`);
  return r;
}
const binaire = async (nom: string) => {
  const b = gunzipSync(Buffer.from(await (await lire(nom)).arrayBuffer()));
  // Copie alignée : les fichiers sont petit-boutistes, comme le serveur.
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

async function charger(): Promise<Base> {
  const index = (await (await lire('index.json')).json()) as { maj: string; debut: string; fin: string; mailles: number };
  if (base?.maj === index.maj) return base;
  const [jours, normales, grille] = await Promise.all([
    binaire('jours.bin.gz').then((b) => new Int16Array(b)),
    base ? base.normales : binaire('normales.bin.gz').then((b) => new Uint16Array(b)),
    base ? base.grille : lire('grille.json').then((r) => r.json() as Promise<{ points: [number, number, number, number, string[] | null][] }>).then(({ points }) => ({ x: points.map((p) => p[0]), y: points.map((p) => p[1]), deps: points.map(departementsMaille) })),
  ]);
  const n = index.mailles;
  // Fichiers en cours de remplacement sur le serveur : mieux vaut garder les précédents.
  if (jours.length !== n * (joursEntre(index.debut, index.fin) + 1) || normales.length !== n * 366 || grille.x.length !== n) throw new Error('fichiers de pluie incohérents');
  reponses.clear();
  return { maj: index.maj, debut: index.debut, fin: index.fin, n, jours, normales, grille };
}

async function lireBase(): Promise<Base> {
  if (base && Date.now() - verifieeA < VALIDITE) return base;
  lecture ??= charger()
    .then((b) => {
      verifieeA = Date.now();
      return (base = b);
    })
    .finally(() => {
      lecture = null;
    });
  // Données connues : elles servent si la mise à jour échoue.
  return lecture.catch((e) => {
    if (!base) throw e;
    console.error('Pluie et normale', e);
    verifieeA = Date.now() - VALIDITE + 5 * 60_000;
    return base;
  });
}

const rang = (iso: string) => joursEntre('2020-01-01', `2020-${iso.slice(5)}`);

/** Totaux de chaque maille du jour `du` au jour `au` : pluie et normale des mêmes dates (dixièmes de mm). */
export function sommes(b: Pick<Base, 'debut' | 'n' | 'jours' | 'normales'>, du: string, au: string): { pluie: number[]; normale: number[] } {
  const pluie = new Float64Array(b.n);
  const normale = new Float64Array(b.n);
  for (let d = du; d <= au; d = ajouterJours(d, 1)) {
    const j = joursEntre(b.debut, d) * b.n;
    const k = rang(d) * b.n;
    for (let i = 0; i < b.n; i++) {
      pluie[i] += b.jours[j + i];
      normale[i] += b.normales[k + i];
    }
  }
  return { pluie: Array.from(pluie), normale: Array.from(normale, (v) => Math.round(v / 10)) };
}

/** Période : « mois », « 30j », « annee » ou « AAAA-MM-JJ_AAAA-MM-JJ » (13 mois au plus). */
export async function pluieEtNormale(demande: string): Promise<ReponseTemperature> {
  const b = await lireBase();
  const { du, au } = bornesPluie(demande, b.debut, b.fin);
  const cle = `${du}_${au}`;
  let r = reponses.get(cle);
  if (!r) {
    if (reponses.size >= 12) reponses.delete(reponses.keys().next().value!);
    r = {
      majA: b.maj, mode: 'maxi', jour: au, debut: `${du}T06:00:00Z`, jusqua: `${ajouterJours(au, 1)}T06:00:00Z`, complete: true, stations: [], ecartees: [],
      rapport: { du, au, min: b.debut, max: b.fin, mailles: { ...b.grille, ...sommes(b, du, au) } },
    };
    reponses.set(cle, r);
  }
  return r;
}
