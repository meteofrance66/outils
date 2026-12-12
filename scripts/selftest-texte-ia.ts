// Texte IA : « °C » collé au nombre ; températures exactes pour les observations, arrondies pour les prévisions ; pluie et vent
// sans décimale. npx tsx scripts/selftest-texte-ia.ts
import assert from 'node:assert/strict';
import { estPrevision, nettoyerNarration, nettoyerTexte } from '../src/lib/carte-meteo/texte-ia';
import { redigerTexte } from '../src/lib/carte-meteo/texte-auto';

// Observations (par défaut) : valeur exacte de la carte.
assert.equal(nettoyerTexte('Toulon en tête avec 18,7 °C aujourd’hui.'), 'Toulon en tête avec 18,7°C aujourd’hui.');
assert.equal(nettoyerTexte('Maximale de 18.7 °C à Toulon, 21 °C à Nice, de 17 à 22 ° C.'), 'Maximale de 18,7°C à Toulon, 21°C à Nice, de 17 à 22°C.');
assert.equal(nettoyerTexte('Cumul de 7,7 mm, rafales à 12,4 km/h, 0,4 mm ailleurs.'), 'Cumul de 8 mm, rafales à 12 km/h, 1 mm ailleurs.');
// Prévisions : températures arrondies à l'entier.
assert.equal(nettoyerTexte('Jusqu’à 20,5 °C à Perpignan, 7,7 mm.', { arrondirTemperatures: true }), 'Jusqu’à 21°C à Perpignan, 8 mm.');
assert.equal(nettoyerNarration('Jusqu’à 20,5 °C à Perpignan (66).'), 'Jusqu’à 21°C à Perpignan.');

// Nature de la carte, d'après le type déclaré par chaque outil.
for (const t of ['Prévisions météo', 'Prévision du modèle AROME (Météo-France)', 'Prévisions saisonnières, écart à la normale', "Prévision, pour la narration d'une vidéo météo", 'Projection climatique TRACC']) assert.ok(estPrevision(t), t);
for (const t of ['Observations des stations Météo-France : maximales du jour', 'Bilan des observations des stations Météo-France', 'Bilan des stations : pluie relevée', 'Classement des stations', 'Tableau de valeurs']) assert.ok(!estPrevision(t), t);

// Texte automatique : « °C » collé.
const auto = redigerTexte({ type: 'Observations', titre: 'Maximales', periode: '', zone: 'Var', source: '', rubriques: [{ nom: 'Températures maximales', unite: '°C', sens: 'plus hautes', classement: [{ lieu: 'Toulon', valeur: 18.7 }] }] }, 'long');
assert.ok(auto.includes('18,7°C à Toulon'), auto);
console.log('texte IA : OK');
