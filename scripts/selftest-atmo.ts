/** Indice ATMO : regroupement par jour et par commune (commune prioritaire sur son EPCI, diffusion la plus récente, jours passés écartés). */
import assert from 'node:assert/strict';
import { regrouper } from '../src/lib/pollution/atmo';
import { responsables } from '../src/lib/pollution/atmo-commun';

const epci = new Map([['200000001', ['66136', '66001', '66002']]]);
const base = { code_no2: 1, code_so2: 1, code_o3: 1, code_pm10: 1, code_pm25: 1 };
const jours = regrouper(
  [
    // Hier : écarté.
    { ...base, code_zone: '66136', type_zone: 'commune', lib_zone: 'Perpignan', code_qual: 6, date_ech: '2026-12-11', date_maj: '2026-12-11T11:00' },
    // EPCI aujourd'hui (Mauvais, ozone) : reporté sur ses communes.
    { ...base, code_zone: '200000001', type_zone: 'EPCI', lib_zone: 'CU Perpignan', code_qual: 4, code_o3: 4, date_ech: '2026-12-12', date_maj: '2026-12-12T11:00' },
    // Commune avec son propre indice : il l'emporte sur l'EPCI. Deux diffusions : la plus récente l'emporte.
    { ...base, code_zone: '66136', type_zone: 'commune', lib_zone: 'Perpignan', code_qual: 3, code_pm10: 3, date_ech: '2026-12-12', date_maj: '2026-12-11T11:00' },
    { ...base, code_zone: '66136', type_zone: 'commune', lib_zone: 'Perpignan', code_qual: 2, code_no2: 2, date_ech: '2026-12-12', date_maj: '2026-12-12T11:00' },
    // Demain.
    { ...base, code_zone: '66136', type_zone: 'commune', lib_zone: 'Perpignan', code_qual: 1, date_ech: '2026-12-13', date_maj: '2026-12-12T11:00', source: 'Atmo Occitanie' },
  ],
  epci,
  '2026-12-12',
);

assert.deepEqual(jours.map((j) => j.date), ['2026-12-12', '2026-12-13']);
const j0 = jours[0];
assert.equal(j0.communes['66136'][0], 2, 'indice de la commune, diffusion la plus récente');
assert.equal(j0.zones[j0.communes['66136'][6]], 'Perpignan');
assert.equal(j0.communes['66001'][0], 4, 'indice de l’EPCI reporté sur la commune');
assert.equal(j0.zones[j0.communes['66001'][6]], 'CU Perpignan');
assert.deepEqual(responsables(j0.communes['66001']), ['O₃']);
assert.deepEqual(responsables(j0.communes['66136']), ['NO₂']);
assert.equal(j0.maj, '2026-12-12T11:00');
assert.deepEqual(jours[1].sources, ['Atmo Occitanie']);
assert.equal(jours[1].communes['66001'], undefined);
assert.deepEqual(responsables([0, 0, 0, 0, 0, 0, 0]), []);

console.log('indice ATMO : OK');
