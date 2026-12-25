// Histoire des stations de Météo-France qui ont une fiche climat : première mesure, déplacements, périodes de chaque mesure (carte « Histoire d'une station »).
// Source : « Informations sur les stations (métadonnées) », fichier de 200 Mo relu à la main une fois par an : node scripts/generer-histoire-stations.mjs [fiches.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const FICHES = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/METADONNEES_STATION/fiches.json';
const CATALOGUE = 'https://data.alertes-meteo.com/climato/data/stations.json.gz';
const MESURES = { temperature: 'TEMPERATURE MAXIMALE SOUS ABRI QUOTIDIENNE', pluie: 'HAUTEUR DE PRECIPITATIONS QUOTIDIENNE', soleil: "DUREE D'INSOLATION QUOTIDIENNE", vent: 'VITESSE VENT MAXI INSTANTANE QUOTIDIENNE', humidite: 'HUMIDITE RELATIVE HORAIRE', pression: 'PRESSION MER HORAIRE' };
const JOUR = 86_400_000;
const lire = async (u) => {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`${u} : ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
};
const fiches = JSON.parse(process.argv[2] ? readFileSync(process.argv[2], 'utf8') : (await lire(FICHES)).toString('utf8'));
let b = await lire(CATALOGUE);
if (b[0] === 0x1f) b = gunzipSync(b);
const catalogue = JSON.parse(b.toString('utf8'));
const ids = new Set((catalogue.stations ?? catalogue).filter((s) => s.has_normales).map((s) => s.num_poste));
const jour = (d) => (d ? d.slice(0, 10) : '');
const distance = (a, z) => Math.round(1000 * Math.hypot((a.latitude - z.latitude) * 111.2, (a.longitude - z.longitude) * 111.2 * Math.cos((a.latitude * Math.PI) / 180)));

const stations = {};
for (const f of fiches) {
  const id = String(f.id).padStart(8, '0');
  if (!ids.has(id)) continue;
  const mesures = {};
  for (const [cle, nom] of Object.entries(MESURES)) {
    const l = [];
    for (const p of f.parametres.filter((x) => x.nom === nom).map((x) => [jour(x.dateDebut), jour(x.dateFin)]).sort((x, y) => x[0].localeCompare(y[0]))) {
      const d = l[l.length - 1];
      // Un trou de moins de six mois ne se verrait pas sur la frise.
      if (d && (!d[1] || Date.parse(p[0]) - Date.parse(d[1]) < 183 * JOUR)) d[1] = !d[1] || !p[1] ? '' : d[1] > p[1] ? d[1] : p[1];
      else l.push(p);
    }
    const longues = l.filter(([d, fin]) => (fin ? Date.parse(fin) : Date.now()) - Date.parse(d) >= 183 * JOUR);
    if (longues.length) mesures[cle] = longues;
  }
  // Déplacement : au moins 100 m plus loin, ou 10 m plus haut ou plus bas.
  const pos = [...f.positions].sort((x, y) => x.dateDebut.localeCompare(y.dateDebut));
  let ici = pos[0];
  const lieux = [[jour(ici.dateDebut), Math.round(ici.altitude), 0]];
  for (const p of pos.slice(1)) {
    const d = distance(ici, p);
    if (d < 100 && Math.abs(p.altitude - ici.altitude) < 10) continue;
    lieux.push([jour(p.dateDebut), Math.round(p.altitude), d]);
    ici = p;
  }
  stations[id] = { fin: jour(f.dateFin), lieux, mesures };
}
const n = Object.keys(stations).length;
if (n < 1300) throw new Error(`${n} stations seulement`);
writeFileSync(new URL('../src/lib/carte-meteo/histoire-stations.json', import.meta.url), `${JSON.stringify({ lu: new Date().toISOString().slice(0, 10), stations })}\n`);
console.log(`${n} stations`);
