/** Déroulé de l'affiche animée : durées, ordre des bulles. Lancer : npx tsx scripts/selftest-affiche-animee.ts */
import assert from 'node:assert/strict';
import { etapesAffiche, etendueCouleurs, ordreBulles, rebond } from '../src/lib/carte-meteo/affiche-animee';

for (const n of [0, 1, 2, 6, 14, 40]) {
  const e = etapesAffiche(n, true);
  assert.equal(e.bulles.length, n);
  assert.ok(e.duree >= 6 && e.duree <= 12.5, `durée ${e.duree} pour ${n} bulles`);
  assert.ok(e.couleurs < e.villes && e.bulles.every((b, i) => b > e.villes && (i === 0 || b > e.bulles[i - 1])));
}
assert.ok(etapesAffiche(6, false).duree < etapesAffiche(6, true).duree);
assert.deepEqual(ordreBulles([{ role: 'ville', n: 'Perpignan' }, { role: 'chaud', n: '1er' }, { role: 'chaud', n: '2e' }, { role: 'ville', n: 'Lyon' }]).map((b) => b.n), ['Perpignan', 'Lyon', '2e', '1er']);
assert.equal(rebond(1), 1);
assert.ok(Math.abs(rebond(0)) < 1e-9 && rebond(0.75) > 1);
// Images de 5 × 2 : seules les colonnes 1 à 3 changent.
const gris = new Uint8ClampedArray(40).fill(200);
const peint = gris.slice();
peint[1 * 4] = 20;
peint[(5 + 3) * 4 + 1] = 20;
assert.deepEqual(etendueCouleurs(gris, peint, 5), [1, 4]);
assert.deepEqual(etendueCouleurs(gris, gris, 5), [0, 5]);
console.log('affiche animée : OK');
