import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bilanNoel, couleurNoel, stationNoel, sujetNoel, texteNoel, titreNoel, villesNoel, type FichierNoel } from '../src/lib/carte-meteo/noel-blanc';
import { VILLES_REPERES } from '../src/lib/carte-meteo/villes-coords';

const f = JSON.parse(readFileSync('public/noel-blanc.json', 'utf8')) as FichierNoel;
assert.ok(f.stations.length > 200, 'assez de stations');
for (const [id, nom, dep, lat, lon, alt, blancs, mesures] of f.stations) {
  assert.ok(lat > 41 && lat < 51.5 && lon > -5.5 && lon < 10 && alt < 3500 && /^(\d\d|2[AB])$/.test(dep), `${id} ${nom}`);
  assert.ok(mesures.length >= 10 && mesures.at(-1)! <= f.fin);
  for (const [a, cm] of blancs) assert.ok(mesures.includes(a) && cm >= 1 && cm < (alt < 500 ? 60 : 600), `${nom} ${a} ${cm}`);
}
const st = f.stations.map(stationNoel);
const villes = villesNoel(st, VILLES_REPERES);
const b = bilanNoel(f.stations, villes, f.fin)!;
assert.equal(b.ville.nom, 'Perpignan');
assert.match(titreNoel(b).replace(/\s/g, ' '), /^Le dernier Noël blanc Perpignan : 1962, 20 cm$/);
assert.equal(new Set(villes).size, st.length);
assert.notEqual(couleurNoel(f.fin, f.fin), couleurNoel(1962, f.fin));
assert.doesNotMatch(texteNoel(b, 'en France', villes.slice(0, 15)), /undefined|NaN|null/);
assert.equal(sujetNoel('2026-12-26', b, 'en France').length, 1);
assert.equal(sujetNoel('2027-06-26', b, 'en France').length, 0);
assert.equal(bilanNoel([], [], f.fin), null);
console.log(titreNoel(b).replace('\n', ' | '), JSON.stringify(b), villes.slice(0, 30).map((v) => v.nom).join(', '));
