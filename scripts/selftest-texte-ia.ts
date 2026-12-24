// Texte IA : « °C » collé au nombre ; températures exactes pour les observations, arrondies pour les prévisions ; pluie et vent
// sans décimale. npx tsx scripts/selftest-texte-ia.ts
import assert from 'node:assert/strict';
import { chiffresAbsents, estPrevision, nettoyerNarration, nettoyerTexte, type CarteTexte } from '../src/lib/carte-meteo/texte-ia';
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
// Chiffres absents des données : la moyenne de 601 mm inventée, 2016 arrondi de travers (+1,29°C dans les données).
const pluie: CarteTexte = {
  type: 'Climatologie : série observée année après année',
  titre: 'La pluie à Perpignan',
  periode: '1959-2026 (jusqu’au 21/12)',
  zone: 'Perpignan (66)',
  source: 'Météo-France, réanalyse SIM2 (Safran-Isba), grille de 8 km. Vague : au moins 3 jours au-delà du seuil.',
  rubriques: [
    { nom: 'Pluie de l’année, années record', unite: 'mm', sens: 'plus hautes', classement: [{ lieu: '1959', valeur: 1192.4 }, { lieu: '1965', valeur: 1076.5 }] },
    { nom: 'Pluie de l’année, moyenne par an', unite: 'mm', sens: 'plus hautes', classement: [{ lieu: 'moyenne 1961-1990', valeur: 596 }, { lieu: 'moyenne 2016-2025', valeur: 524.7 }] },
    { nom: 'Jours de gel par an', unite: 'jours', sens: 'plus hautes', classement: [{ lieu: 'moyenne 1961-1990', valeur: 8 }, { lieu: 'moyenne 2016-2025', valeur: 2.7 }] },
    { nom: 'Écart à 1850-1900', unite: '°C', sens: 'plus hautes', ecart: true, decimales: 2, classement: [{ lieu: '2016', valeur: 1.29 }, { lieu: '1985', valeur: -6.2 }] },
  ],
};
const climat = { jours: true };
assert.deepEqual(chiffresAbsents('La moyenne annuelle s’établit à 601 mm, loin des 1192 mm de 1959.', pluie, climat), ['601 mm']);
assert.deepEqual(chiffresAbsents('Records : 1 192 mm en 1959, 1077 mm en 1965 ; 596 mm puis 525 mm en moyenne.', pluie, climat), []);
assert.deepEqual(chiffresAbsents('2016 : +1,30°C. 2016 : +1,29°C. Puis −6,2°C, soit 6,2°C sous zéro.', pluie, climat), ['+1,30°C']);
assert.deepEqual(chiffresAbsents('De 8,0 jours à 2,7 jours : 5,3 jours de moins ; vague d’au moins 3 jours ; 4 jours inventés.', pluie, climat), ['4 jours']);
// Sur une carte, « N jours » est une durée : pas vérifié ; températures de prévision arrondies à l'entier admises.
const carte: CarteTexte = { type: 'Prévisions météo', titre: 'Maximales', periode: 'lundi 21 décembre', zone: 'Var', source: '', rubriques: [{ nom: 'Maximales', unite: '°C', sens: 'plus hautes', classement: [{ lieu: 'Toulon', valeur: 20.5 }, { lieu: 'Hyères', valeur: 17.2 }] }] };
assert.deepEqual(chiffresAbsents('Sur 7 jours, de 17 à 21°C, jusqu’à 25°C.', carte), ['25°C']);
// Le signe d'un chiffre écrit dans le titre compte ; le tiret d'une période (« 1991-2020 ») n'en est pas un.
const ecartPluie: CarteTexte = { ...carte, titre: 'Moins de pluie que la normale 1991-2020. En moyenne : −31 %, 60 mm au lieu de 87 mm' };
assert.deepEqual(chiffresAbsents('Un écart de −31 %, soit 31 % de pluie en moins : 60 mm au lieu de 87 mm, et −25 % ailleurs.', ecartPluie), ['−25 %']);
console.log('texte IA : OK');
