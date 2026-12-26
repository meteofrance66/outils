// Position des villes sur les cartes d'Actu : npx tsx scripts/selftest-lieux-stations.ts
import fs from 'node:fs';
import { nomPropre, pointDuNom } from '../src/lib/carte-meteo/noms-stations';
import { VILLES_REPERES } from '../src/lib/carte-meteo/villes-coords';

let echecs = 0;
const eq = (nom: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` : ${detail}`}`);
  if (!ok) echecs++;
};
const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.hypot((a.lat - b.lat) * 111.2, (a.lon - b.lon) * 111.2 * Math.cos((a.lat * Math.PI) / 180));
const cle = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const communes: Record<string, [string, number, number][]> = JSON.parse(fs.readFileSync('public/geo/communes.json', 'utf8'));

const loin = VILLES_REPERES.filter(([nom, lat, lon, dep]) => {
  const c = communes[dep]?.find((x) => cle(x[0]) === cle(nom));
  return c && km({ lat, lon }, { lat: c[1], lon: c[2] }) > 3;
});
eq('villes repères : toutes à moins de 3 km de leur mairie', loin.length === 0, loin.map((v) => v[0]).join(', '));

const perpignan = pointDuNom({ nom: 'PERPIGNAN', dep: '66', lat: 42.737167, lon: 2.872833 });
eq('Perpignan : sur la ville, pas à l’aéroport', km(perpignan, { lat: 42.699, lon: 2.895 }) < 0.5, JSON.stringify(perpignan));
eq('Bastia : sur la ville, pas à Poretta', km(pointDuNom({ nom: 'BASTIA', dep: '2B', lat: 42.540667, lon: 9.485167 }), { lat: 42.697, lon: 9.451 }) < 1);
const cap = { nom: 'CAP BEAR', dep: '66', lat: 42.516167, lon: 3.133667 };
eq('Cap Béar : n’est pas une commune, reste sur sa station', km(pointDuNom(cap), cap) === 0);
const homonyme = { nom: 'PERPIGNAN', dep: '66', lat: 42.4, lon: 1.9 };
eq('une station trop loin de la commune du même nom ne bouge pas', km(pointDuNom(homonyme), homonyme) === 0);

for (const [brut, attendu] of [['VIVES', 'Vivès'], ['ST PAUL DE FENOUILLET', 'Saint-Paul-de-Fenouillet'], ['PORT LA NOUVELLE', 'Port-la-Nouvelle'], ['CERET', 'Céret'], ['CAP BEAR', 'Cap Béar'], ['Vivès', 'Vivès']])
  eq(`nom : ${brut} → ${attendu}`, nomPropre(brut) === attendu, nomPropre(brut));

if (echecs) process.exit(1);
