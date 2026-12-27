import 'server-only';
import { Reserve } from '../reserve';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { Rayonnement } from './energie-solaire';
import { caseDuJour } from './pluie-manque';

/** Rayonnement solaire mesuré : l'historique est préparé (scripts/generer-rayonnement.mjs), les deux dernières années sont lues chez Météo-France, un fichier par département. */
const BASE = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT';
const VALIDITE = 3 * 3_600_000;
type Recent = Map<string, Rayonnement>;
const recents = new Reserve<string, { a: number; p: Promise<Recent> }>(12);

/** Lignes « GLOT » (J/cm²) d'un fichier quotidien ; une valeur jugée douteuse par Météo-France (code 2) est laissée de côté. */
export function lireRayonnement(csv: string): Recent {
  const lignes = csv.split(/\r?\n/);
  const t = lignes[0].split(';');
  const [jour, v, q] = ['AAAAMMJJ', 'GLOT', 'QGLOT'].map((c) => t.indexOf(c));
  if (jour < 0 || v < 0 || q < 0) throw new Error('rayonnement : colonnes');
  const r: Recent = new Map();
  for (const l of lignes.slice(1)) {
    const c = l.split(';', q + 1);
    if (!c[v] || c[q] === '2') continue;
    const [x, d] = [Number(c[v]), c[jour]];
    if (!(x >= 0 && x <= 3500)) continue;
    const id = c[0].trim().padStart(8, '0');
    const s = r.get(id) ?? r.set(id, new Map()).get(id)!;
    const a = Number(d.slice(0, 4));
    const an = s.get(a) ?? s.set(a, new Array(366).fill(null)).get(a)!;
    an[caseDuJour(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`) % 366] = x;
  }
  return r;
}

async function charger(dep: string): Promise<Recent> {
  const an = new Date().getUTCFullYear();
  // En janvier, le fichier garde quelque temps son nom de l'année d'avant.
  for (const fin of [an, an - 1]) {
    const r = await fetch(`${BASE}/Q_${dep}_latest-${fin - 1}-${fin}_autres-parametres.csv.gz`, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    if (r.ok) return lireRayonnement(gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8'));
  }
  throw new Error(`rayonnement ${dep} : fichier introuvable`);
}

export async function rayonnementStation(id: string): Promise<Rayonnement> {
  const dep = id.slice(0, 2);
  let g = recents.get(dep);
  if (!g || Date.now() - g.a > VALIDITE) {
    const avant = g;
    const garde = { a: Date.now(), p: charger(dep) };
    if (avant) garde.p = garde.p.catch(() => {
      // En panne : les relevés d'avant servent encore dix minutes.
      garde.a = Date.now() - VALIDITE + 600_000;
      return avant.p;
    });
    garde.p.catch(() => recents.delete(dep));
    recents.set(dep, garde);
    g = garde;
  }
  const [ancien, recent] = await Promise.all([readFile(path.join(process.cwd(), 'public/rayonnement', `${id}.json.gz`)), g.p]);
  const s: Rayonnement = new Map(Object.entries(JSON.parse(gunzipSync(ancien).toString('utf8')) as Record<string, (number | null)[]>).map(([a, l]) => [Number(a), l]));
  for (const [a, l] of recent.get(id) ?? []) s.set(a, l);
  return s;
}
