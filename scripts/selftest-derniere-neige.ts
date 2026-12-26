import assert from 'node:assert/strict';
import { bilanNeige, casesNeige, couleurNeige, ilYA, stationNeige, sujetNeige, texteNeige, titreNeige, type StationNeigeBrute } from '../src/lib/carte-meteo/derniere-neige';
import { villesDesReperes } from '../src/lib/carte-meteo/premier-40';
import { VILLES_REPERES } from '../src/lib/carte-meteo/villes-coords';

const fin = '2026-12-24';
const brutes: StationNeigeBrute[] = [
  ['66136001', 'PERPIGNAN', '66', 42.737, 2.873, 42, '2012-02-06', 1, '2010-03-08', 25, '1952-11-18'],
  ['75114001', 'PARIS-MONTSOURIS', '75', 48.822, 2.338, 75, '2026-01-07', 10, '2026-01-07', 10, '1958-01-20'],
  ['67124001', 'STRASBOURG-ENTZHEIM', '67', 48.549, 7.64, 150, '2026-12-09', 1, '2021-01-15', 22, '1950-01-01'],
  ['84007005', 'AVIGNON', '84', 43.91, 4.9, 34, null, 0, null, 0, '2011-12-08'],
  ['66081401', 'CANIGOU-NIVOSE', '66', 42.53, 2.45, 2160, '2026-12-23', 8, '2026-01-24', 235, '1996-07-23'],
];
const st = brutes.map((s) => stationNeige(s, fin));
const villes = villesDesReperes(st, VILLES_REPERES, (a, b) => a.alt - b.alt);
const b = bilanNeige(st, villes, fin)!;
const net = (s: string) => s.replace(/\s/g, ' ');
assert.equal(net(titreNeige(b)), 'La dernière neige au sol Perpignan : février 2012');
assert.equal(b.cetHiver, 25);
assert.equal(b.longtemps, 2);
assert.equal(st[4].nom, 'Canigou');
const nom = (n: string) => stationNeige([ '0', n, '20', 41.9, 8.8, 5, null, 0, null, 0, '1950-01-01'], fin);
assert.deepEqual(['SELESTAT SA', 'LA_BRESSE_SAPC', 'LE-TOUQUET', 'L Alpe d Huez (SATA)', 'LA MURE- RADOME'].map((n) => nom(n).nom), ['Sélestat', 'La Bresse', 'Le Touquet', 'L’Alpe d’Huez', 'La Mure']);
assert.equal(nom('AJACCIO').dep, '2A');
assert.equal(ilYA('2026-12-23', fin), 'en ce moment');
assert.equal(ilYA('2026-01-07', fin), 'l’hiver dernier');
assert.equal(ilYA('2012-02-06', fin), 'il y a 14 ans');
assert.equal(new Set(['2026-12-09', '2026-01-07', '2023-01-18', '2018-02-28', '2012-02-06', null].map((d) => couleurNeige(d, fin))).size, 6);
assert.match(net(texteNeige(b, 'en France', villes)), /8 mars 2010 : 25 cm/);
assert.doesNotMatch(texteNeige(b, 'en France', villes) + JSON.stringify(casesNeige(b)), /undefined|NaN|null/);
assert.equal(sujetNeige('2026-12-26', b, 'en France')[0].note, 46);
assert.equal(sujetNeige('2026-06-26', b, 'en France').length, 0);
assert.equal(bilanNeige([], [], fin), null);
console.log(net(texteNeige(b, 'en France', villes)));
