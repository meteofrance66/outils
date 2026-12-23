/**
 * Records de chaque jour du calendrier (maximale la plus haute, minimale la plus basse) des stations Météo-France actives, pour les cartes
 * « Climatologie » d'Actu : toutes les années des relevés quotidiens du dépôt climato. Écrit data/records-jour/<MM>.json.gz.
 * À relancer une fois par an (janvier) : node scripts/generer-records-jour.mjs. Reprend où il s'est arrêté (copies dans .cache/records-jour).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';

const BASE = 'https://data.alertes-meteo.com/climato/data';
const ANNEES_MIN = 20;
const CONCURRENCE = 16;
const TAMPON = '.cache/records-jour';
const DUREE_MS = Number(process.env.DUREE_S ?? 3600) * 1000;
const depart = Date.now();

async function lireGz(url) {
  for (let essai = 1; ; essai++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8'));
    } catch (e) {
      if (essai >= 4) throw e;
      await new Promise((f) => setTimeout(f, 1000 * essai));
    }
  }
}
const jours = Array.from({ length: 366 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(5, 10));
const rang = new Map(jours.map((j, i) => [j, i]));

const { stations } = await lireGz(`${BASE}/stations.json.gz`);
const anneeFin = new Date().getUTCFullYear();
const retenues = stations.filter((s) => s.active && s.years.length >= ANNEES_MIN);
await mkdir(TAMPON, { recursive: true });
await mkdir('data/records-jour', { recursive: true });
console.log(`${retenues.length} stations, ${retenues.reduce((n, s) => n + s.years.length, 0)} fichiers`);

const resultats = {};
let faites = 0;
let lus = 0;
let suivant = 0;
let arret = false;
async function station(s) {
  const copie = `${TAMPON}/${s.num_poste}.json`;
  try {
    return JSON.parse(await readFile(copie, 'utf8'));
  } catch {}
  const r = { tx: Array(366).fill(null), ax: Array(366).fill(0), nx: Array(366).fill(0), tn: Array(366).fill(null), an: Array(366).fill(0), nn: Array(366).fill(0), depuis: null };
  for (const annee of s.years) {
    const f = await lireGz(`${BASE}/stations/${s.num_poste}/${annee}.json.gz`);
    lus++;
    for (const d of f?.days ?? []) {
      const i = rang.get(d.date.slice(5));
      if (d.tx != null && d.tx > -40 && d.tx < 47) {
        r.nx[i]++;
        r.depuis ??= annee;
        // À égalité, la date la plus ancienne reste.
        if (r.tx[i] == null || d.tx > r.tx[i]) [r.tx[i], r.ax[i]] = [d.tx, annee];
      }
      if (d.tn != null && d.tn > -45 && d.tn < 40) {
        r.nn[i]++;
        r.depuis ??= annee;
        if (r.tn[i] == null || d.tn < r.tn[i]) [r.tn[i], r.an[i]] = [d.tn, annee];
      }
    }
  }
  await writeFile(copie, JSON.stringify(r));
  return r;
}
await Promise.all(
  Array.from({ length: CONCURRENCE }, async () => {
    while (suivant < retenues.length) {
      if (Date.now() - depart > DUREE_MS) { arret = true; return; }
      const s = retenues[suivant++];
      resultats[s.num_poste] = await station(s);
      if (++faites % 100 === 0) console.log(`${faites}/${retenues.length} stations, ${lus} fichiers, ${Math.round((Date.now() - depart) / 1000)} s`);
    }
  })
);
console.log(`${faites}/${retenues.length} stations, ${lus} fichiers, ${Math.round((Date.now() - depart) / 1000)} s`);
if (arret) process.exit(2);
for (let m = 1; m <= 12; m++) {
  const mm = String(m).padStart(2, '0');
  const index = jours.flatMap((j, i) => (j.startsWith(mm) ? [i] : []));
  const sortie = {};
  for (const [id, r] of Object.entries(resultats)) {
    const garder = (v, n) => index.map((i) => (n[i] >= (jours[i] === '02-29' ? ANNEES_MIN / 4 : ANNEES_MIN) ? v[i] : null));
    const s = { depuis: r.depuis, tx: garder(r.tx, r.nx), ax: garder(r.ax, r.nx), tn: garder(r.tn, r.nn), an: garder(r.an, r.nn) };
    if (s.tx.some((v) => v != null) || s.tn.some((v) => v != null)) sortie[id] = s;
  }
  await writeFile(`data/records-jour/${mm}.json.gz`, gzipSync(JSON.stringify({ jusqua: anneeFin, stations: sortie }), { level: 9 }));
}
console.log('écrit');
