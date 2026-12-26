/**
 * Neige au sol le 25 décembre, station par station, pour l'affiche « Dernier Noël blanc » : archives quotidiennes de Météo-France
 * (data.gouv.fr, « autres paramètres »). À refaire chaque année en février :
 *   node scripts/generer-noel-blanc.mjs
 * Écrit public/noel-blanc.json : { fin, stations: [[id, nom, dép., lat, lon, alt, [[année blanche, cm]…], [années mesurées]]…] }.
 */
import { writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const BASE = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT';
const annee = new Date().getUTCFullYear();
/** Dernier Noël dont les mesures sont publiées et contrôlées. */
const FIN = annee - 1;
const COL = ['NUM_POSTE', 'NOM_USUEL', 'LAT', 'LON', 'ALTI', 'AAAAMMJJ', 'NEIGETOTX', 'QNEIGETOTX', 'NEIGETOT06', 'QNEIGETOT06', 'NEIG', 'SOLNEIGE'];
const stations = new Map();

async function lire(dep, periode) {
  const nom = `Q_${dep}_${periode}_autres-parametres.csv.gz`;
  let buf;
  for (let essai = 0; !buf; essai++) {
    try {
      const r = await fetch(`${BASE}/${nom}`, { signal: AbortSignal.timeout(90_000) });
      if (!r.ok) throw new Error(`${nom} : ${r.status}`);
      buf = Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (essai >= 2) throw e;
    }
  }
  const texte = gunzipSync(buf).toString('utf8');
  const col = texte.slice(0, texte.indexOf('\n')).trim().split(';');
  const i = COL.map((n) => col.indexOf(n));
  for (const m of texte.matchAll(/^.*;\d{4}122[45];.*$/gm)) {
    const c = m[0].split(';');
    const [id, nomPoste, lat, lon, alt, jour, x, qx, h6, q6, neig, sol] = i.map((k) => (k < 0 ? '' : c[k].trim()));
    if (!/^\d{4}122[45]$/.test(jour)) continue;
    const s = stations.get(id) ?? { id, dep, ans: new Map(), signes: new Set() };
    stations.set(id, s);
    const a = Number(jour.slice(0, 4));
    if (a > FIN) continue;
    Object.assign(s, { nom: nomPoste, lat: Number(lat), lon: Number(lon), alt: Math.round(Number(alt) || 0) });
    // Il a neigé la veille ou le jour même, ou le sol était blanc.
    if (neig === '1' || sol === '1') s.signes.add(a);
    if (!jour.endsWith('25')) continue;
    // Qualité 2 : valeur douteuse.
    const v = [[x, qx], [h6, q6]].filter(([t, q]) => t !== '' && q !== '2').map(([t]) => Number(t));
    if (v.length) s.ans.set(a, Math.max(...v));
  }
}

const deps = Array.from({ length: 95 }, (_, i) => String(i + 1).padStart(2, '0'));
const taches = deps.flatMap((d) => ['avant-1949', `previous-1950-${annee - 2}`, `latest-${annee - 1}-${annee}`].map((p) => [d, p]));
await Promise.all(Array.from({ length: 6 }, async () => {
  while (taches.length) await lire(...taches.shift());
}));

const blancs = new Map();
for (const s of stations.values()) for (const [a, v] of s.ans) if (v >= 1) blancs.set(a, [...(blancs.get(a) ?? []), s]);
const km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lon - b.lon) * 77);
let ecartees = 0;
const sortie = [];
for (const s of stations.values()) {
  const mesures = [...s.ans.keys()].sort((a, b) => a - b);
  if (mesures.filter((a) => a > FIN - 16).length < 10 || mesures.at(-1) < FIN - 2) continue;
  const neige = mesures.filter((a) => s.ans.get(a) >= 1);
  // Une case vide ne veut pas dire « pas de neige ». Après le dernier Noël blanc mesuré, une année vide où la station ou une voisine
  // (moins de 40 km, pas plus de 150 m plus haut) signale de la neige rend la réponse douteuse : la station n'est pas montrée.
  let doute = false;
  for (let a = (neige.at(-1) ?? mesures[0]) + 1; a <= FIN && !doute; a++) {
    if (!s.ans.has(a)) doute = s.signes.has(a) || (blancs.get(a) ?? []).some((v) => v.alt <= s.alt + 150 && km(s, v) < 40);
  }
  if (doute) ecartees++;
  else sortie.push([s.id, s.nom, s.dep === '20' ? (Number(s.id.slice(2, 5)) && s.lat < 42.25 ? '2A' : '2B') : s.dep, Math.round(s.lat * 1000) / 1000, Math.round(s.lon * 1000) / 1000, s.alt, neige.map((a) => [a, Math.round(s.ans.get(a))]), mesures]);
}
sortie.sort((a, b) => a[0].localeCompare(b[0]));
writeFileSync('public/noel-blanc.json', JSON.stringify({ fin: FIN, stations: sortie }));
console.log(`${sortie.length} stations, ${ecartees} écartées (doute)`);
