import assert from 'node:assert/strict';
import type { FichierCommunes } from '../src/lib/carte-meteo/base-previsions';
import { aLeurAltitude, bilanSoir, carteSoir, casesSoir, cielSoir, ressentie, sourceSoir, sousSoir, sujetSoir, texteSoir, titreSoir, type PointSoir, type SoireePrevue } from '../src/lib/carte-meteo/reveillon';
import { enSaison, pointsSoir, reponseSoir } from '../src/lib/carte-meteo/reveillon-serveur';

const net = (s: string) => s.replace(/\s/g, ' ');
assert.equal(cielSoir(0.9, 0, 0, 5), 'clair');
assert.equal(cielSoir(0.5, 0.2, 0.2, 5), 'nuages');
assert.equal(cielSoir(0.1, 0, 0, 5), 'couvert');
assert.equal(cielSoir(0.9, 0.6, 0, 5), 'pluie');
assert.equal(cielSoir(0.1, 0.2, 0.4, 1), 'neige');
assert.equal(cielSoir(0.1, 0.6, 0, -2), 'neige');
assert.equal(Math.round(ressentie(0, 30)), -6);
assert.equal(ressentie(12, 60), 12);
assert.deepEqual(['2026-12-09', '2026-12-10', '2026-12-31', '2027-01-01'].map(enSaison), [false, true, true, false]);

// Fichier du CEP, une échéance toutes les trois heures : 19 h, 22 h, 1 h (heure de Paris).
const colonnes = ['temperature_c', 'cloud_cover_pct', 'precipitation_mm', 'snowfall_mm', 'wind_speed_kmh', 'wind_gust_kmh'];
const fichier = (lignes: [string, number[]][]): FichierCommunes => ({ columns: { values: colonnes }, communes: [['66136', 'Perpignan', [], 120000, 42.7, 2.9, 0]], points: [[42.7, 2.9, 0, 30]], forecast: lignes.map(([t, v]) => [t, [v]]) });
const f = fichier([
  ['2026-12-31T15:00:00Z', [12, 90, 0, 0, 40, 90]],
  ['2026-12-31T18:00:00Z', [10, 10, 5, 0, 30, 59]],
  ['2026-12-31T21:00:00Z', [9, 10, 0, 0, 30, 49]],
  ['2027-01-01T00:00:00Z', [6, 10, 0, 0, 30, 48]],
  ['2027-01-01T06:00:00Z', [2, 10, 9, 0, 30, 99]],
]);
const lu = pointsSoir(f, '66', false);
assert.deepEqual(lu.jours, ['2026-12-31']);
// 5 mm à 19 h sont tombés l'après-midi ; 99 km/h à 7 h, le matin.
assert.deepEqual(lu.points[0].soirs['2026-12-31'], ['clair', 7, 60, 30]);
assert.deepEqual(pointsSoir(fichier([['2026-12-31T18:00:00Z', [10, 10, 5, 0, 30, 59]], ['2026-12-31T21:00:00Z', [9, 10, 0, 0, 30, 49]]]), '66', false).jours, []);
const base = (nom: string) => ({ passage: '2026-12-26T00:00:00Z|x', jours: ['2026-12-24', '2026-12-31'], points: Array.from({ length: 1000 }, () => ({ ...lu.points[0], nom, soirs: { '2026-12-24': null, '2026-12-31': lu.points[0].soirs['2026-12-31'] } })) });
const rep = reponseSoir([{ modele: 'arpege', base: base('A') }, { modele: 'cep', base: base('B') }], '', Date.parse('2026-12-26T12:00:00Z'))!;
assert.deepEqual([rep.jour, rep.jours.length, rep.modele, rep.points[0].nom, rep.points.length], ['2026-12-31', 1, 'ARPEGE 0,1°', 'A', 1000]);
assert.equal(reponseSoir([{ modele: 'cep', base: base('B') }], '', Date.parse('2027-01-01T00:30:00Z')), null);

const p = (nom: string, ciel: PointSoir['ciel'], minuit: number, rafale: number): PointSoir => ({ nom, dep: '66', lat: 42.7, lon: 2.9, alt: 30, hab: 100, ciel, minuit, rafale, vent: rafale / 2 });
const points = [p('Perpignan', 'clair', 8.2, 60), p('Prades', 'nuages', 4, 45), p('Mont-Louis', 'neige', -3.4, 30), p('Elne', 'pluie', 7, 65)];
const b = bilanSoir(points, points)!;
assert.deepEqual([b.sec, b.pluie, b.neige, b.etoiles, b.froid.nom, b.vent.nom], [50, 25, 25, 25, 'Mont-Louis', 'Elne']);
const s: SoireePrevue = { jour: '2026-12-31', jours: ['2026-12-31'], passage: '2026-12-26T00:00:00Z', modele: 'CEP', source: 'du Centre européen', points };
assert.equal(net(titreSoir(s.jour, b, 'en France')), 'Quel temps pour le réveillon ? Temps sec sur 50 % de la France');
assert.match(net(titreSoir('2026-12-24', b, 'en France')), /réveillon de Noël/);
const texte = texteSoir(s, b, 'en France', points);
assert.doesNotMatch([texte, sousSoir(s.jour, 'en France'), sourceSoir(s), JSON.stringify(casesSoir(b, 'en France'))].join(), /undefined|NaN|null|demain|[ "]-\d/);
assert.equal(sujetSoir('2026-12-26', s, b, 'en France').length, 1);
assert.equal(sujetSoir('2027-01-01', s, b, 'en France').length, 0);
assert.equal(carteSoir(s.jour, points, points, b, 'en France').villes[2].grand, '−3°C');
// Clermont-Ferrand (400 m) : le point voisin à 384 m plutôt que le sien à 771 m, et la neige du relief y est de la pluie.
const relief = [{ ...p('Clermont-Ferrand', 'neige', 1.1, 65), dep: '63', lat: 45.78, lon: 3.09, alt: 771 }, { ...p('Cournon', 'couvert', 3.4, 30), dep: '63', lat: 45.74, lon: 3.19, alt: 384 }];
const [clermont] = aLeurAltitude(relief, new Map([['63|Clermont-Ferrand', 400]]));
assert.deepEqual([clermont.ciel, clermont.minuit, clermont.rafale, clermont.alt], ['pluie', 3.3, 30, 400]);
const [seul] = aLeurAltitude(relief.slice(0, 1), new Map([['63|Clermont-Ferrand', 400]]));
assert.equal(seul.minuit, 3.5);
console.log(net(texte));
