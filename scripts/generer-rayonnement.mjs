// Énergie solaire reçue au sol chaque jour (J/cm²) par les stations de Météo-France, des années 1960 à l'avant-dernière année civile (carte « Énergie solaire »).
// Les deux dernières années sont lues en direct par le site. À relancer en février, quand Météo-France a renommé ses archives : node scripts/generer-rayonnement.mjs
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { createGunzip, gunzipSync, gzipSync } from 'node:zlib';

const BASE = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT';
const CATALOGUE = 'https://data.alertes-meteo.com/climato/data/stations.json.gz';
const SORTIE = new URL('../public/rayonnement/', import.meta.url);
/** Assez d'années entières pour une moyenne jusqu'en 2020. */
const ANNEES_MIN = 15;
const CUMULS = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];

let b = Buffer.from(await (await fetch(CATALOGUE)).arrayBuffer());
if (b[0] === 0x1f) b = gunzipSync(b);
const j = JSON.parse(b.toString('utf8'));
const ids = new Map((j.stations ?? j).filter((s) => s.has_normales && s.active).map((s) => [s.num_poste, s]));
const deps = [...new Set([...ids.keys()].map((i) => i.slice(0, 2)))].sort();
const an = new Date().getUTCFullYear();
const series = new Map();

async function lire(dep) {
  let r;
  // Tant que les archives ne sont pas renommées, elles s'arrêtent un an plus tôt.
  for (const fin of [an - 1, an - 2, an - 3]) {
    r = await fetch(`${BASE}/Q_${dep}_previous-1950-${fin}_autres-parametres.csv.gz`);
    if (r.ok) break;
    await r.body?.cancel();
  }
  if (!r.ok) throw new Error(`${dep} : ${r.status}`);
  let col = null;
  for await (const l of createInterface({ input: Readable.fromWeb(r.body).pipe(createGunzip()), crlfDelay: Infinity })) {
    if (!col) {
      const t = l.split(';');
      col = { jour: t.indexOf('AAAAMMJJ'), v: t.indexOf('GLOT'), q: t.indexOf('QGLOT') };
      if (Object.values(col).includes(-1)) throw new Error(`${dep} : colonnes`);
      continue;
    }
    const id = l.slice(0, 8);
    if (!ids.has(id)) continue;
    const t = l.split(';', col.q + 1);
    // Code 2 : valeur jugée douteuse par Météo-France.
    if (!t[col.v] || t[col.q] === '2') continue;
    const [v, d] = [Number(t[col.v]), t[col.jour]];
    if (!(v >= 0 && v <= 3500)) continue;
    const a = d.slice(0, 4);
    const s = series.get(id) ?? series.set(id, {}).get(id);
    (s[a] ??= new Array(366).fill(null))[CUMULS[Number(d.slice(4, 6)) - 1] + Number(d.slice(6)) - 1] = Math.round(v);
  }
}
let k = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (k < deps.length) {
    const d = deps[k++];
    await lire(d).catch(() => lire(d));
  }
}));

// Capteur déréglé : l'écart d'une année à la moyenne de la station ne peut pas s'éloigner de plus de 12 points de celui des autres stations (Paris 1991, Nice 2020…).
const mesures = (l) => l.filter((v) => v != null).length;
const ecarts = new Map();
for (const [id, s] of series) {
  const m = Array.from({ length: 366 }, (_, c) => {
    const v = Object.values(s).map((l) => l[c]).filter((x) => x != null);
    return v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0;
  });
  for (const [a, l] of Object.entries(s)) {
    if (mesures(l) < 329) continue;
    let [t, n] = [0, 0];
    l.forEach((v, c) => { if (v != null) [t, n] = [t + v, n + m[c]]; });
    (ecarts.get(a) ?? ecarts.set(a, new Map()).get(a)).set(id, t / n - 1);
  }
}
let fausses = 0;
let derniere = 0;
for (const [a, e] of ecarts) {
  derniere = Math.max(derniere, Number(a));
  if (e.size < 6) continue;
  const tries = [...e.values()].sort((x, y) => x - y);
  const mediane = tries[tries.length >> 1];
  for (const [id, v] of e) if (Math.abs(v - mediane) > 0.12) {
    delete series.get(id)[a];
    fausses++;
  }
}
mkdirSync(SORTIE, { recursive: true });
for (const f of readdirSync(SORTIE)) rmSync(new URL(f, SORTIE));
const index = {};
for (const [id, s] of [...series].sort()) {
  const pleines = Object.entries(s).filter(([a, l]) => a >= 1991 && a <= 2020 && l.filter((v) => v != null).length >= 329).length;
  // Il faut une moyenne, et que la station mesure encore.
  if (pleines < ANNEES_MIN || !Object.entries(s).some(([a, l]) => a >= derniere - 1 && mesures(l) >= 300)) continue;
  index[id] = [ids.get(id).lat, Math.round(ids.get(id).alti ?? 0), ids.get(id).lon];
  writeFileSync(new URL(`${id}.json.gz`, SORTIE), gzipSync(JSON.stringify(s), { level: 9 }));
}
if (Object.keys(index).length < 50) throw new Error('trop peu de stations');
// Latitude, altitude (limite physique d'une journée) et longitude (carte de France) de chaque station.
writeFileSync(new URL('../src/lib/carte-meteo/rayonnement-stations.json', import.meta.url), `${JSON.stringify(index)}\n`);
console.log(`${Object.keys(index).length} stations, ${fausses} années écartées, archives jusqu’en ${derniere}`);
