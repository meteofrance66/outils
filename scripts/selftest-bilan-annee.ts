import assert from 'node:assert/strict';
import { bilanAnnee, carresAnnee, carteAnnee, casesAnnee, saisonBilan, sourceAnnee, sousAnnee, stationAnnee, sujetAnnee, texteAnnee, titreAnnee, VUES_ANNEE, type FichierAnnee, type StationAnneeBrute } from '../src/lib/carte-meteo/bilan-annee';
import type { RapportJamais } from '../src/lib/carte-meteo/jamais-vu';

const net = (s: string) => s.replace(/\s/g, ' ');
const f: FichierAnnee = {
  annee: 2026, fin: '2026-12-24',
  stations: [
    ['1', 'PERPIGNAN', '66', 42.74, 2.87, 42, [40.1, '2026-07-08'], [-2.5, '2026-01-07'], [105.2, '2026-01-19'], [140, '2026-02-12'], 700, 6, 60],
    ['2', 'PUIGMAL-NIVOSE', '66', 42.38, 2.12, 2461, [22, '2026-07-08'], [-16, '2026-01-07'], null, [190, '2026-02-12'], null, null, null],
    ['3', 'PRUNIERS', '36', 46.79, 2.06, 164, [45.2, '2026-06-22'], [-8.1, '2026-01-06'], [40, '2026-05-01'], null, 650, 40, 45],
  ] as StationAnneeBrute[],
};
// Deux carrés de 8 km, 1959-2026 : 2026 est la 2e année la plus chaude, et la plus sèche.
const rapport = (mesure: 'moy' | 'pluie', base: number, an2026: number, autre: number): RapportJamais => {
  const moyennes = Array.from({ length: 68 }, (_, i) => (i === 67 ? an2026 : i === 63 ? autre : base));
  return {
    mesure, du: '2026-01-01', au: '2026-12-23', min: '1959-01-01', max: '2026-12-23', premiere: 1959, annees: 68, rang: 67,
    mailles: { x: [6480, 5600], y: [17500, 22000], deps: ['66', '36'], valeur: [an2026, an2026], normale: [base, base], bas: [1, 1], hauts: [1, 1], age: [4, 4] },
    groupes: ['66', '36'].map((deps) => ({ deps, n: 1, moyennes })),
  } as unknown as RapportJamais;
};
const [t, p] = [rapport('moy', 12000, 13400, 13900), rapport('pluie', 80000, 60000, 70000)];
const stations = f.stations.map(stationAnnee);
const b = bilanAnnee(f, stations, stations, t, p, null)!;
assert.deepEqual(b.records.map((r) => [r.type, r.v, r.s.dep]), [['tx', 45.2, '36'], ['tn', -8.1, '36'], ['pj', 105.2, '66'], ['raf', 140, '66']]);
assert.deepEqual(b.montagne.map((r) => [r.type, r.v]), [['tn', -16], ['raf', 190]]);
assert.equal(b.entiere, false);
assert.equal(net(titreAnnee(b, 'temperature', 'en France')), 'Le bilan de 2026 en France 2e année la plus chaude depuis 1959');
assert.match(net(titreAnnee(b, 'pluie', 'en France')), / Année la plus sèche depuis 1959$/);
assert.match(net(titreAnnee(b, 'tx', 'en France')), / Pruniers : 45,2°C$/);
assert.match(net(sousAnnee(b, 'temperature')), /^Température \+1,4°C, pluie −25 %, au 23 décembre$/);
const carres = carresAnnee(t, () => true);
assert.ok(carres.every((c) => c.lat > 41 && c.lat < 51.5 && c.lon > -5 && c.lon < 10 && Math.abs(c.v - 1.4) < 1e-9));
for (const { id } of VUES_ANNEE) {
  const c = carteAnnee(b, id, stations, stations, carres);
  assert.ok(c.legende.length === 6 && c.villes.length && c.villes.every((v) => v.grand && v.couleur), id);
}
const sans = bilanAnnee(f, stations.filter((s) => s.dep === '66'), [], t, p, new Set(['66']))!;
for (const x of [b, sans]) assert.doesNotMatch([texteAnnee(x, 'en France'), titreAnnee(x, 'temperature', 'en France'), sourceAnnee(x), JSON.stringify(casesAnnee(x))].join(), /undefined|NaN|null|demain|: -\d| -\d/);
assert.ok(saisonBilan('2026-12-26') && saisonBilan('2027-01-31') && !saisonBilan('2027-02-01'));
assert.equal(sujetAnnee('2026-12-26', b, 'en France').length, 1);
assert.equal(sujetAnnee('2026-07-01', b, 'en France').length, 0);
const entier = bilanAnnee({ ...f, fin: '2026-12-31' }, stations, stations, { ...t, au: '2026-12-31' }, p, null)!;
assert.equal(entier.entiere, true);
assert.doesNotMatch(texteAnnee(entier, 'en France') + sourceAnnee(entier), /provisoire|dates/);
console.log(net(texteAnnee(b, 'en France')), net(sujetAnnee('2026-12-26', b, 'en France')[0].titre));
