import assert from 'node:assert/strict';
import { COORDS_DEPARTEMENTS } from '../src/lib/carte-meteo/departements-coords';
import { ECART_MAX_REGION, placerPres, pointsParRegion, type PointJour } from '../src/lib/carte-meteo/planches-jours';
import { versMonde } from '../src/lib/carte-meteo/projection-france';

const points: PointJour[] = Object.entries(COORDS_DEPARTEMENTS).map(([code, c], i) => ({
  code, nom: code, lat: c.lat, lon: c.lon, maxi: 10 + (i % 5), mini: 2, codeJournee: null, nuagesJournee: 90, pluieJournee: 0, rafale: 40 + i, neige: code === '05' ? 30 : 0,
}));
const regions = pointsParRegion(points);
assert.equal(regions.length, 13, '13 régions');
const paca = regions.find((r) => r.code.startsWith('Provence'))!;
assert.equal(paca.neige, 30, 'neige la plus forte de la région');
const occ = points.filter((p) => ['09', '11', '12', '30', '31', '32', '34', '46', '48', '65', '66', '81', '82'].includes(p.code));
assert.ok(Math.abs(regions.find((r) => r.code === 'Occitanie')!.maxi! - occ.reduce((s, p) => s + p.maxi!, 0) / occ.length) < 1e-9, 'maxi moyenne');

// 13 régions et Perpignan sur une petite carte (planche de 16 jours) : aucune étiquette ne se recouvre ni ne sort.
const tous = [...regions, points.find((p) => p.code === '66')!].map((p) => ({ code: p.code, ...versMonde(p.lat, p.lon) }));
const [x0, x1] = [Math.min(...tous.map((p) => p.x)), Math.max(...tous.map((p) => p.x))];
const [y0, y1] = [Math.min(...tous.map((p) => p.y)), Math.max(...tous.map((p) => p.y))];
for (const [largeur, part] of [[380, 0.085], [780, 0.085], [400, 0.13], [400, 0.17]]) {
  const t0 = largeur * part;
  const k = (largeur * 0.8) / Math.max(x1 - x0, y1 - y0);
  const boitesA = (e: number) => tous.map((p) => ({ code: p.code, x: largeur * 0.1 + (p.x - x0) * k, y: largeur * 0.14 + (p.y - y0) * k, demi: t0 * e * 0.8, haut: t0 * e * 0.5, bas: t0 * e * 1.4 }));
  const cadre = { gauche: 2, haut: largeur * 0.1, droite: largeur - 2, bas: largeur - 2 };
  const { echelle, places } = placerPres(boitesA, cadre, largeur * 0.8 * ECART_MAX_REGION);
  const boites = boitesA(echelle);
  assert.ok(echelle > 0.4, `taille lisible (${largeur} px, ${part}) : ${echelle}`);
  // Chaque picto reste chez lui : le département le plus proche de sa place appartient à sa région.
  for (const [code, pl] of places) {
    const proche = points.map((d) => { const m = versMonde(d.lat, d.lon); return { d, e: Math.hypot(largeur * 0.1 + (m.x - x0) * k - pl.x, largeur * 0.14 + (m.y - y0) * k - pl.y) }; }).sort((a, b) => a.e - b.e)[0].d;
    const chezLui = code === '66' ? occ.includes(proche) : pointsParRegion([proche])[0].code === code;
    assert.ok(chezLui, `${code} placé près de ${proche.code} (${largeur} px, ${part})`);
  }
  assert.equal(places.size, 14);
  const posees = boites.map((b) => ({ ...b, ...places.get(b.code)! }));
  for (const [i, p] of posees.entries()) {
    assert.ok(p.x - p.demi >= cadre.gauche - 0.01 && p.x + p.demi <= cadre.droite + 0.01 && p.y - p.haut >= cadre.haut - 0.01 && p.y + p.bas <= cadre.bas + 0.01, `${p.code} dans le cadre`);
    for (const q of posees.slice(i + 1)) {
      const recouvre = Math.min(p.x + p.demi, q.x + q.demi) - Math.max(p.x - p.demi, q.x - q.demi) > 1.5 && Math.min(p.y + p.bas, q.y + q.bas) - Math.max(p.y - p.haut, q.y - q.haut) > 1.5;
      assert.ok(!recouvre, `${p.code} / ${q.code} (${largeur} px)`);
    }
  }
}
console.log('Planches par région : OK');
