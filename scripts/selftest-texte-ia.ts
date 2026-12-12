// Texte IA : températures avec leur décimale, « °C » collé au nombre ; pluie et vent sans décimale. npx tsx scripts/selftest-texte-ia.ts
import assert from 'node:assert/strict';
import { nettoyerNarration, nettoyerTexte } from '../src/lib/carte-meteo/texte-ia';

assert.equal(nettoyerTexte('Toulon en tête avec 18,7 °C aujourd’hui.'), 'Toulon en tête avec 18,7°C aujourd’hui.');
assert.equal(nettoyerTexte('Maximale de 18.7\u202f°C à Toulon, 21\u00a0°C à Nice, de 17 à 22 ° C.'), 'Maximale de 18,7°C à Toulon, 21°C à Nice, de 17 à 22°C.');
assert.equal(nettoyerTexte('Cumul de 7,7 mm, rafales à 12,4 km/h, 0,4 mm ailleurs.'), 'Cumul de 8 mm, rafales à 12 km/h, 1 mm ailleurs.');
assert.equal(nettoyerNarration('Jusqu’à 20,5 °C à Perpignan (66).'), 'Jusqu’à 21°C à Perpignan.');
console.log('texte IA : OK');
