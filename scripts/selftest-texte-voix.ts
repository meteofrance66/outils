/** Vérifie que le texte envoyé à la voix de synthèse ne fait jamais dire « Celsius ». npx tsx scripts/selftest-texte-voix.ts */
import assert from 'node:assert/strict';
import { texteVoix } from '../src/lib/carte-meteo/texte-voix';

const cas: [string, string][] = [
  ['Il fera 14 °C à Perpignan.', 'Il fera 14 degrés à Perpignan.'],
  ['-3°C au Canigou, 1°C à Font-Romeu', '-3 degrés au Canigou, 1 degré à Font-Romeu'],
  ['2,5 ºC ailleurs', '2,5 degrés ailleurs'],
  ['Jusqu’à 20 degrés Celsius !', 'Jusqu’à 20 degrés !'],
  ['Températures en °C.', 'Températures en degrés.'],
  ['Maxi 18° lundi.', 'Maxi 18 degrés lundi.'],
  ['Vent de 40 km/h.', 'Vent de 40 km/h.'],
];
for (const [entree, attendu] of cas) assert.equal(texteVoix(entree), attendu, entree);
for (const [entree] of cas) assert.doesNotMatch(texteVoix(entree), /celsius|°|º/i);
console.log(`texte-voix : ${cas.length} cas OK`);

import { surZone } from '../src/lib/carte-meteo/texte-voix';
for (const [nom, attendu] of [
  ['Pyrénées-Orientales', 'sur les Pyrénées-Orientales'],
  ['Aude', 'sur l’Aude'],
  ['Hérault', 'sur l’Hérault'],
  ['Haute-Garonne', 'sur la Haute-Garonne'],
  ['Haut-Rhin', 'sur le Haut-Rhin'],
  ['Hautes-Pyrénées', 'sur les Hautes-Pyrénées'],
  ['Gard', 'sur le Gard'],
  ['Lozère', 'sur la Lozère'],
  ['Paris', 'sur Paris'],
  ['France', 'en France'],
]) assert.equal(surZone(nom), attendu, nom);
console.log('surZone : OK');
