/** Ombres : position du soleil, longueurs, levers et couchers. Lancer : npx tsx scripts/selftest-ombres.ts */
import assert from 'node:assert/strict';
import { MISES } from '../src/lib/carte-meteo/affiche-style';
import { projectionPour } from '../src/lib/ombres/carte';
import { ecrireHeure, ecrireOmbre, hauteurSoleil, instantParis, journeeSoleil, ombre, saisons, soleilA } from '../src/lib/ombres/soleil';
import { ZONES_OMBRE } from '../src/lib/ombres/villes';

const pres = (a: number, b: number, e: number, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} au lieu de ${b}`);
// Solstices : hauteur à midi = 90 − latitude ± 23,44.
for (const [jour, signe] of [['2026-06-21', 1], ['2026-12-21', -1]] as const) {
  const j = journeeSoleil(jour, 42.7, 2.9);
  const s = hauteurSoleil(soleilA(instantParis(jour, j.midi)), 42.7, 2.9);
  pres(s.hauteur, 90 - 42.7 + signe * 23.44, 0.05);
  pres(s.azimut, 180, 0.3);
}
// Au lever et au coucher calculés par ailleurs, le soleil est à −0,833°, à l'est puis à l'ouest.
for (const jour of ['2026-03-05', '2026-07-14', '2026-12-24'])
  for (const [lat, lon] of [[42.7, 2.9], [59.33, 18.07], [38.72, -9.14]]) {
    const j = journeeSoleil(jour, lat, lon);
    const [l, c] = [j.lever!, j.coucher!].map((m) => hauteurSoleil(soleilA(instantParis(jour, m)), lat, lon));
    pres(l.hauteur, -0.833, 0.12, jour);
    pres(c.hauteur, -0.833, 0.12, jour);
    assert.ok(l.azimut < 180 && c.azimut > 180);
  }
assert.equal(journeeSoleil('2026-12-24', 69.65, 18.96).polaire, 'nuit');
assert.equal(journeeSoleil('2026-06-21', 69.65, 18.96).polaire, 'jour');
pres(ombre(45, 1.8)!, 1.8, 1e-9);
assert.equal(ecrireOmbre(ombre(-1, 1.8)), 'nuit');
assert.equal(ecrireOmbre(ombre(1, 1.8)), '+ de 50 m');
assert.equal(ecrireOmbre(3.94), '3,9 m');
assert.equal(ecrireHeure(1439.7), '0 h 00');
assert.deepEqual(saisons(2026).map((s) => s.jour), ['2026-03-20', '2026-06-21', '2026-09-23', '2026-12-21']);
// Projection : aller et retour, et Perpignan dans les zones qui la contiennent.
for (const z of ZONES_OMBRE)
  for (const m of MISES) {
    const p = projectionPour(z, m);
    for (const v of z.villes) {
      const [x, y] = p.versEcran(v.lat, v.lon);
      const [a, b] = p.versCarte(x, y);
      pres(a, v.lat, 1e-6);
      pres(b, v.lon, 1e-6);
    }
  }
console.log('ombres : OK');
