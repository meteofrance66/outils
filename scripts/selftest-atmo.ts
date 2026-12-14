/** Indice ATMO : regroupement par jour et par commune (commune prioritaire sur son EPCI, diffusion la plus récente, jours passés écartés). */
import assert from 'node:assert/strict';
import { regrouper } from '../src/lib/pollution/atmo';
import { SEUILS_ATMO, classeDe, indiceDe, responsables, type Indices } from '../src/lib/pollution/atmo-commun';
import { indicesCommunes } from '../src/lib/pollution/cams';

const epci = new Map([['200000001', ['66136', '66001', '66002']]]);
const base = { code_no2: 1, code_so2: 1, code_o3: 1, code_pm10: 1, code_pm25: 1 };
const jours = regrouper(
  [
    // Avant-hier : écarté.
    { ...base, code_zone: '66136', type_zone: 'commune', lib_zone: 'Perpignan', code_qual: 6, date_ech: '2026-12-10', date_maj: '2026-12-10T11:00' },
    // Hier (J-1) : gardé.
    { ...base, code_zone: '66136', type_zone: 'commune', lib_zone: 'Perpignan', code_qual: 5, date_ech: '2026-12-11', date_maj: '2026-12-11T11:00' },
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

assert.deepEqual(jours.map((j) => j.date), ['2026-12-11', '2026-12-12', '2026-12-13']);
assert.equal(jours[0].communes['66136'][0], 5, 'indice de la veille');
const j0 = jours[1];
assert.equal(j0.communes['66136'][0], 2, 'indice de la commune, diffusion la plus récente');
assert.equal(j0.zones[j0.communes['66136'][6]], 'Perpignan');
assert.equal(j0.communes['66001'][0], 4, 'indice de l’EPCI reporté sur la commune');
assert.equal(j0.zones[j0.communes['66001'][6]], 'CU Perpignan');
assert.deepEqual(responsables(j0.communes['66001']), ['O₃']);
assert.deepEqual(responsables(j0.communes['66136']), ['NO₂']);
assert.equal(j0.maj, '2026-12-12T11:00');
assert.deepEqual(jours[2].sources, ['Atmo Occitanie']);
assert.equal(jours[2].communes['66001'], undefined);
assert.deepEqual(responsables([0, 0, 0, 0, 0, 0, 0]), []);

// Seuils ATMO : borne haute incluse dans la classe.
assert.equal(classeDe(10, SEUILS_ATMO.pm25), 1);
assert.equal(classeDe(10.1, SEUILS_ATMO.pm25), 2);
assert.equal(classeDe(26.6, SEUILS_ATMO.pm25), 4);
assert.equal(classeDe(381, SEUILS_ATMO.o3), 6);
assert.equal(classeDe(NaN, SEUILS_ATMO.o3), 0);
assert.equal(classeDe(-999, SEUILS_ATMO.no2), 0);
// Arrondissements de Paris, Lyon, Marseille : indice de la ville.
const villes = { '75056': [4, 1, 0, 1, 2, 4, 0], '69123': [2, 2, 0, 1, 1, 1, 0], '13055': [3, 1, 0, 3, 1, 1, 0] } as Record<string, Indices>;
assert.equal(indiceDe(villes, '75115')?.[0], 4);
assert.equal(indiceDe(villes, '69387')?.[0], 2);
assert.equal(indiceDe(villes, '13216')?.[0], 3);
assert.equal(indiceDe(villes, '13217'), undefined);

// CAMS : maille la plus proche du centre de la commune, indice = le plus mauvais des sous-indices.
const grille = {
  lat: [49, 48.9, 48.8],
  lon: [2.2, 2.3, 2.4],
  jours: [{ date: '2026-12-12', o3: Float32Array.from([10, 10, 10, 10, 140, 10, 10, 10, 10]), no2: new Float32Array(9).fill(20), pm10: new Float32Array(9).fill(15), pm25: Float32Array.from([5, 5, 5, 5, 30, 5, 5, 5, NaN]) }],
};
const [jc] = indicesCommunes(grille, [{ code: '75056', lat: 48.86, lon: 2.34 }, { code: '92012', lat: 48.99, lon: 2.21 }, { code: '94000', lat: 48.8, lon: 2.4 }, { code: '00000', lat: 40, lon: 2.3 }], '2026-12-12');
assert.deepEqual(jc.communes['75056'], [4, 1, 0, 4, 1, 4, 0], 'O₃ 140 et PM2,5 30 : mauvais');
assert.equal(jc.communes['92012'][0], 1);
assert.equal(jc.communes['94000'][0], 1, 'PM2,5 manquant : indice des autres polluants');
assert.equal(jc.communes['00000'], undefined, 'hors grille');

console.log('indice ATMO et CAMS : OK');
