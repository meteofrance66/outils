/**
 * Dernier gel avant la période lue chaque jour par l'affiche « Depuis quand il n'a pas gelé », pour les stations qui n'ont pas gelé depuis
 * (littoral, Corse) : archives quotidiennes de Météo-France (data.gouv.fr, 1950 à l'avant-dernière année). À refaire chaque année en février :
 *   node scripts/gels-anciens.mjs [dossier où garder les archives]
 * Écrit src/lib/carte-meteo/gels-anciens.json : { fin, stations: { id: [dernier gel ou null, premier jour du suivi continu] } }.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const BASE = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT';
const dossier = process.argv[2];
const J = 86_400_000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const froid = (d) => !['06', '07', '08', '09'].includes(d.slice(5, 7));
/** Au plus tant de jours froids sans mesure dans un même hiver : au-delà, un gel a pu passer inaperçu et le suivi s'arrête là. */
const TROUS_HIVER = 5;

const annee = new Date().getUTCFullYear();
async function archive(dep, nom) {
  const f = dossier && `${dossier}/${nom.includes('latest') ? `l${dep}` : dep}.gz`;
  if (f && existsSync(f)) return readFileSync(f);
  const r = await fetch(`${BASE}/${nom}`);
  if (!r.ok) throw new Error(`${nom} : ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (f) writeFileSync(f, b);
  return b;
}
/** Minimales de chaque station : Map(id → Map(jour → TN)). */
function lire(buf, garder) {
  const texte = gunzipSync(buf).toString('utf8');
  const fin = texte.indexOf('\n');
  const col = texte.slice(0, fin).trim().split(';');
  const [iP, iD, iT, iQ] = ['NUM_POSTE', 'AAAAMMJJ', 'TN', 'QTN'].map((n) => col.indexOf(n));
  const stations = new Map();
  for (let p = fin + 1; p < texte.length; ) {
    let q = texte.indexOf('\n', p);
    if (q < 0) q = texte.length;
    const c = texte.slice(p, q).split(';');
    p = q + 1;
    const id = c[iP]?.trim();
    // Qualité 2 : valeur douteuse.
    if (!id || (garder && !garder.has(id)) || !c[iT]?.trim() || c[iQ]?.trim() === '2') continue;
    if (!stations.has(id)) stations.set(id, new Map());
    stations.get(id).set(`${c[iD].slice(0, 4)}-${c[iD].slice(4, 6)}-${c[iD].slice(6, 8)}`, Number(c[iT]));
  }
  return stations;
}

const deps = ['01', '02', '03', '04', '05', '06', '07', '08', '09', ...Array.from({ length: 86 }, (_, i) => String(i + 10))];
const sortie = {};
const finAncien = `${annee - 2}-12-31`;
for (const dep of deps) {
  const recents = lire(await archive(dep, `Q_${dep}_latest-${annee - 1}-${annee}_RR-T-Vent.csv.gz`));
  const sansGel = new Set([...recents].filter(([, m]) => m.size > 200 && ![...m.values()].some((v) => v <= 0)).map(([id]) => id));
  if (!sansGel.size) continue;
  const anciens = lire(await archive(dep, `Q_${dep}_previous-1950-${annee - 2}_RR-T-Vent.csv.gz`), sansGel);
  for (const id of sansGel) {
    const m = anciens.get(id);
    if (!m?.size) continue;
    let gel = null;
    let debut = iso(Date.parse(finAncien) + J);
    const trous = {};
    const premier = [...m.keys()].reduce((a, b) => (a < b ? a : b));
    for (let t = Date.parse(finAncien); iso(t) >= premier; t -= J) {
      const d = iso(t);
      const v = m.get(d);
      if (v == null) {
        if (!froid(d)) continue;
        const hiver = Number(d.slice(0, 4)) + (d.slice(5) >= '10' ? 1 : 0);
        trous[hiver] = (trous[hiver] ?? 0) + 1;
        if (trous[hiver] > TROUS_HIVER) break;
        continue;
      }
      debut = d;
      if (v <= 0) {
        gel = d;
        break;
      }
    }
    sortie[id] = [gel, debut];
  }
  console.log(dep, [...sansGel].map((id) => `${id} ${sortie[id]?.join(' ') ?? 'aucune archive'}`).join(' | '));
}
writeFileSync('src/lib/carte-meteo/gels-anciens.json', `{"fin":"${finAncien}","stations":{\n${Object.entries(sortie).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n')}\n}}\n`);
console.log(Object.keys(sortie).length, 'stations');
