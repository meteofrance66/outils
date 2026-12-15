import assert from 'node:assert/strict';
import { accordModeles, arrondiCarte, finIncomplete, lieuEurope, modelesParDefaut, periodeEcrite, pointsARetenir } from '../src/lib/carte-meteo/dossier-cartes';

// Modèles comparés : cinq au plus, seulement ceux qui vont au bout de la période et qui sont publiés pour la zone.
assert.deepEqual(modelesParDefaut('2026-12-15', '2026-12-16', '66'), ['arome', 'harmonie2km', 'arpege', 'cep', 'gfs']);
assert.deepEqual(modelesParDefaut('2026-12-15', '2026-12-16', '66', ['harmonie2km']), ['arome', 'harmonie', 'arpege', 'cep', 'gfs']);
assert.deepEqual(modelesParDefaut('2026-12-15', '2026-12-17', null), ['arpege', 'cep', 'gfs', 'icon', 'ukmo']);
assert.deepEqual(modelesParDefaut('2026-12-15', '2026-12-25', null), ['cep', 'gfs', 'aifs']);

// Période incomplète : AROME coupé à 13h le dernier jour ; un modèle au pas de 6 h (19h) est complet.
assert.deepEqual(finIncomplete(['2026-12-17T12:00:00Z'], '2026-12-17'), { date: '2026-12-17', heure: 13 });
assert.equal(finIncomplete(['2026-12-17T18:00:00Z'], '2026-12-17'), null);
assert.equal(finIncomplete([null], '2026-12-17'), null);

assert.equal(periodeEcrite('2026-12-15', '2026-12-17'), 'du mardi 15 au jeudi 17 décembre');
assert.equal(periodeEcrite('2026-12-31', '2027-01-01'), 'du jeudi 31 décembre au vendredi 1er janvier');
assert.equal(periodeEcrite('2026-12-15', '2026-12-15'), 'mardi 15 décembre');
assert.equal(arrondiCarte(23, 'mm'), 25);
assert.equal(arrondiCarte(18.4, 'mm'), 18);
assert.equal(arrondiCarte(87, 'km/h'), 85);
assert.equal(lieuEurope(48.8, 2.3), 'près de Paris');
assert.equal(lieuEurope(60, 10.5), 'près d’Oslo');
assert.equal(lieuEurope(60, -20), 'au sud de l’Islande');
assert.equal(lieuEurope(34.5, 19), 'vers la Méditerranée centrale');
assert.equal(accordModeles([10, 12], 'mm'), 'bon');
assert.equal(accordModeles([10, 60], 'mm'), 'faible');

const vide = { date: '2026-12-15', debut: '2026-12-15', fin: '2026-12-17', modelePrincipal: 'CEP', europe: null, jet: null, pluie: [], vent: [], finModele: null, comparaisons: [] };
// Sans donnée, rien n'est écrit.
assert.deepEqual(pointsARetenir(vide), []);
const p = pointsARetenir({
  ...vide,
  pluie: [{ lieu: 'Céret', valeur: 45 }, { lieu: 'Perpignan', valeur: 0 }],
  vent: [{ lieu: 'Cap Béar', valeur: 50 }],
  comparaisons: [{ unite: 'mm', lieu: 'Céret', valeurs: [{ modele: 'CEP', valeur: 45 }, { modele: 'GFS', valeur: 10 }] }],
});
assert.deepEqual(p.map((x) => x.id), ['pluie', 'vent', 'modeles']);
assert.match(p[0].texte, /Céret 45\u00a0mm/);
assert.match(p[1].texte, /Pas de vent fort/);
assert.match(p[2].texte, /Pluie \(Céret\) : les modèles ne sont pas d’accord, de 10\u00a0mm pour GFS à 45\u00a0mm pour CEP/);
console.log('dossier : OK');
