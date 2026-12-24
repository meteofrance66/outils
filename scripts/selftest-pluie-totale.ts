// Pluie totale sur une période (Actu) : dates, totaux, textes. npx tsx --conditions=react-server scripts/selftest-pluie-totale.ts
import assert from 'node:assert/strict';
import { pluieJournee, totaux } from '../src/lib/carte-meteo/pluie-periode';
import { paletteCumul } from '../src/lib/carte-meteo/palettes-affiche';
import { bornesPluie, seuilsPluie, formatMm, nbJours, periodePluie, propositionsPluie } from '../src/lib/carte-meteo/pluie-totale';

const b = (d: string) => Object.values(bornesPluie(d, '2025-11-19', '2026-12-22')).join(' ');
assert.equal(b('30j'), '2026-11-23 2026-12-22');
assert.equal(b('7j'), '2026-12-16 2026-12-22');
assert.equal(b('mois'), '2026-12-01 2026-12-22');
assert.equal(b('annee'), '2026-01-01 2026-12-22');
assert.equal(b('2026-10-01_2026-10-31'), '2026-10-01 2026-10-31');
assert.equal(b('2026-10-31_2026-10-01'), '2026-10-01 2026-10-31');
assert.equal(b('2020-01-01_2030-01-01'), '2025-11-19 2026-12-22');
assert.equal(b('2026-02-31_2026-03-05'), '2026-11-23 2026-12-22');
assert.equal(periodePluie({ du: '2026-12-01', au: '2026-12-22' }), 'du 1er au 22 décembre 2026');
assert.equal(periodePluie({ du: '2026-11-23', au: '2026-12-22' }), 'du 23 novembre au 22 décembre 2026');
assert.equal(periodePluie({ du: '2025-12-23', au: '2026-12-22' }), 'du 23 décembre 2025 au 22 décembre 2026');
assert.equal(periodePluie({ du: '2026-12-01', au: '2026-12-01' }), 'le 1er décembre 2026');
assert.equal(nbJours({ du: '2026-10-01', au: '2026-10-31' }), 31);
assert.deepEqual([formatMm(0), formatMm(12.34), formatMm(99.96), formatMm(1234.5)], ['0,0', '12,3', '100', '1235']);
assert.deepEqual([[5, 20], [150], [500], [1200], []].map((v) => seuilsPluie(v)[0]), [1, 10, 25, 200, 1]);
// Couleurs fondues : aucune marche entre deux valeurs voisines, et la même couleur dans la bulle et dans le fond de carte.
for (const v of [[20], [150], [500], [1200]]) {
  const seuils = seuilsPluie(v);
  const p = paletteCumul(seuils);
  const table = p.table();
  assert.equal(new Set(p.reperes.map((r) => r.pos)).size, 15);
  for (const s of seuils) {
    const [avant, apres] = [p.rvb(s * 0.999), p.rvb(s)];
    assert.ok(avant.every((c, k) => Math.abs(c - apres[k]) <= 4), `marche à ${s}`);
    const i = Math.round(s / p.tablePas) * 3;
    assert.deepEqual([...table.slice(i, i + 3)], apres);
  }
}

const s = (id: string, k: number, rr: (number | null)[]) => ({ id, nom: id, dep: '66', lat: 42.6 + k * 0.02, lon: 2.8, alt: 10, rr });
const jours = (v: number) => Array(40).fill(v) as number[];
const trou = jours(2) as (number | null)[];
trou[5] = null;
const deux = [...trou];
deux[6] = null;
const t = totaux([s('a', 0, jours(2)), s('b', 1, jours(2)), s('c', 2, jours(2)), s('trou', 3, trou), s('deux', 4, deux), s('bouche', 5, jours(0.1))], 0, 39);
// Un jour manquant sur 40 est admis, pas deux ; le pluviomètre bouché (4 mm contre 80) est écarté.
assert.deepEqual(t.map((x) => [x.id, x.v]), [['a', 80], ['b', 80], ['c', 80], ['trou', 78]]);
assert.equal(totaux([s('trou', 3, trou)], 0, 29)[0].v, 58, 'un jour manquant sur 30');
assert.deepEqual(totaux([s('trou', 3, trou)], 0, 9), [], 'aucun jour manquant sur une courte période');

const releves = [1, 2, 3, 4, 5].map((k) => ({ id: String(k), nom: 'CERET', dep: '66', lat: 42, lon: 2, alt: 10, v: k * 30, h: null, exacte: false }));
const p = propositionsPluie({ du: '2026-11-23', au: '2026-12-22', min: '', max: '' }, releves, 5000, 'sur les Pyrénées-Orientales', false)!.observees;
assert.equal(p.titre, 'Pluie totale en 30 jours sur les Pyrénées-Orientales\nLe plus arrosé : [150 mm] à Ceret\nLe moins arrosé : [30,0 mm] à Ceret');
assert.equal(p.sous, 'Du 23 novembre au 22 décembre 2026, 90,0 mm en moyenne');
// Journée de 6 h UTC à 6 h UTC : le relevé de 6 h appartient à la veille, 18 heures au moins.
const heures = Array.from({ length: 48 }, (_, h) => ({ time: new Date(Date.UTC(2026, 11, 22, h)).toISOString(), rr1: h <= 6 ? 5 : 1 }));
assert.equal(pluieJournee(heures, '2026-12-22'), 24);
assert.equal(pluieJournee(heures.filter((_, h) => h !== 10), '2026-12-22'), 23);
assert.equal(pluieJournee(heures.filter((_, h) => h < 10 || h > 15), '2026-12-22'), 18);
assert.equal(pluieJournee(heures.filter((_, h) => h < 10 || h > 16), '2026-12-22'), null);
assert.equal(pluieJournee(undefined, '2026-12-22'), null);
console.log('ok');
