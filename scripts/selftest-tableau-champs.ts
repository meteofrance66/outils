import assert from 'node:assert/strict';
import type { PointChampJour } from '../src/lib/carte-meteo/planche-champs';
import { classementPeriode, joursDisponibles, lignesChamps } from '../src/lib/carte-meteo/tableau-champs';

const p = (code: string, nom: string, pluie: number | null, rafale: number): PointChampJour => ({ code, nom, lat: 45, lon: 3, tx: 10, tn: -0.3, tap: 10, pluie, rafale, heures: { tx: 15, tn: 7, tap: 15, rafale: 22 } });
const jours = [
  { iso: '2026-12-19', points: [p('75', 'Paris', 2, 60), p('2A', 'Ajaccio', 70.4, 80), p('48', 'Mende', 5, 112), p('92', 'Nanterre', 99, 150), p('01', 'Bourg-en-Bresse', 1, 40)] },
  { iso: '2026-12-20', points: [p('75', 'Paris', 3, 50), p('2A', 'Ajaccio', 78.2, 90), p('48', 'Mende', null, 70), p('01', 'Bourg-en-Bresse', 1, 40)] },
];

// Grandes villes d'abord, la petite couronne écartée, puis les plus arrosées.
const toutes = lignesChamps(jours, 'resume', 'villes', 0, true);
assert.deepEqual(toutes.map((l) => l.nom), ['Paris', 'Ajaccio', 'Lozère', 'Ain']);
assert.deepEqual(toutes.map((l) => l.detail), [null, 'Corse-du-Sud', 'Mende', 'Bourg-en-Bresse']);
// La commune change avec le modèle : la ligne porte le nom du département, à la place de sa grande ville.
const change = lignesChamps([{ iso: '2026-12-19', points: [p('34', 'Roujan', 1, 40), p('13', 'Marseille', 1, 40), p('31', 'Toulouse', 1, 40)] }, { iso: '2026-12-20', points: [p('34', 'Montpellier', 1, 40)] }], 'resume', 'villes', 0, true);
assert.deepEqual(change.map((l) => [l.nom, l.detail]), [['Marseille', 'Bouches-du-Rhône'], ['Toulouse', 'Haute-Garonne'], ['Hérault', 'Roujan puis Montpellier']]);
// Valeurs arrondies comme sur les cartes, avec leur heure ; la pluie est un cumul, sans heure.
assert.deepEqual(toutes[1].jours[0], [{ valeur: 70, heure: null }, { valeur: 80, heure: 22 }, { valeur: 10, heure: 15 }]);
assert.equal(toutes[2].jours[1][0], null);
// Lignes limitées : la rafale la plus forte et le plus gros cumul gardent leur place.
assert.deepEqual(lignesChamps(jours, 'rafales', 'villes', 2, true).map((l) => l.nom), ['Paris', 'Lozère']);
assert.equal(lignesChamps(jours, 'rafales', 'valeurs', 1, true)[0].nom, 'Lozère');
// -0,3 °C s'écrit 0, pas -0.
assert.ok(Object.is(lignesChamps(jours, 'tn', 'villes', 0, true)[0].jours[0][0]!.valeur, 0));

// Un seul département : sa grande ville d'abord, sans numéro ; une commune absente d'un jour compte pour les rafales, pas pour le cumul.
const po = [{ iso: '2026-12-19', points: [p('a', 'Sournia', 30, 60), p('b', 'Perpignan', 1, 70)] }, { iso: '2026-12-20', points: [p('a', 'Sournia', 5, 60), p('b', 'Perpignan', 1, 70), p('c', 'Rabouillet', 80, 110)] }];
assert.deepEqual(lignesChamps(po, 'resume', 'villes', 0, false, '66').map((l) => [l.nom, l.dep]), [['Perpignan', null], ['Rabouillet', null], ['Sournia', null]]);
assert.equal(classementPeriode(po, 'rafale', false)[0].lieu, 'Rabouillet');
assert.equal(classementPeriode(po, 'pluie', false)[0].lieu, 'Sournia');

// Cumul sur la période avant arrondi ; une ville à qui il manque un jour n'est pas classée.
assert.deepEqual(classementPeriode(jours, 'pluie', true), [{ lieu: 'Corse-du-Sud', valeur: 150 }, { lieu: 'Paris', valeur: 5 }, { lieu: 'Ain', valeur: 2 }]);
assert.deepEqual(classementPeriode(jours, 'rafale', true)[0], { lieu: 'Lozère', valeur: 110 });
assert.equal(joursDisponibles([...jours, { iso: '2026-12-21', points: null }]).length, 2);
console.log('Tableau des cartes en couleurs : OK');
