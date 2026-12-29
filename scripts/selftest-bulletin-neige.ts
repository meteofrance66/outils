import assert from 'node:assert/strict';
import { bulletin, casesBulletin, centresPression, flecheVers, nombre, origine, sourceBulletin, sousBulletin, statsDepartements, texteBulletin, titreBulletin, ventGeostrophique, zonesBulletin } from '../src/lib/carte-meteo/bulletin-neige';
import type { GrilleEurope } from '../src/lib/carte-meteo/isobares';
import type { LimitePrevue, PointLimite } from '../src/lib/carte-meteo/pluie-neige';

// Trois départements de l'Est enneigés, deux du Sud-Ouest très arrosés, un seul département du Nord à peine touché.
const point = (dep: string, lat: number, lon: number, o: Partial<PointLimite>): PointLimite => ({ nom: `${dep}-${lat}`, dep, lat, lon, alt: 600, hab: 5000, limite: 2000, zero: 2300, eau: 0, neige: false, ...o });
const grappe = (dep: string, lat: number, lon: number, o: Partial<PointLimite>) => [0, 1, 2, 3, 4].map((k) => point(dep, lat + k * 0.05, lon, o));
const points = [
  ...grappe('21', 47.3, 5.0, { eau: 6, limite: 400, neige: true }),
  ...grappe('70', 47.6, 6.1, { eau: 5, limite: 500 }),
  ...grappe('25', 47.2, 6.4, { eau: 8, limite: 600, alt: 800 }),
  ...grappe('64', 43.3, -0.4, { eau: 35 }),
  ...grappe('40', 43.9, -0.8, { eau: 28 }),
  ...grappe('59', 50.6, 3.1, [{ eau: 2, limite: 0, neige: true }][0]).map((p, i) => (i ? { ...p, eau: 0, neige: false } : p)),
];
const stats = statsDepartements(points, [{ dep: '59', lat: 50.6, lon: 3.1, v: 3 }, { dep: '59', lat: 50.7, lon: 3.1, v: 2 }, { dep: '21', lat: 47.3, lon: 5, v: 0 }]);
assert.equal(stats.find((d) => d.dep === '21')!.neige, 1);
assert.equal(stats.find((d) => d.dep === '59')!.neige, 0.2);
assert.equal(stats.find((d) => d.dep === '59')!.verglas, 1);

const zones = zonesBulletin(stats, { seuilPluie: 20 });
const neige = zones.filter((z) => z.type === 'neige');
assert.equal(neige.length, 1, 'le Nord, seul et peu touché, ne fait pas une zone de neige');
assert.deepEqual([...neige[0].deps].sort(), ['21', '25', '70']);
assert.equal(neige[0].detail, 'dès 400 à 600 m');
const pluie = zones.find((z) => z.type === 'pluie')!;
assert.deepEqual([...pluie.deps].sort(), ['40', '64']);
assert.equal(pluie.titre, 'Pluie abondante');
assert.equal(zones.find((z) => z.type === 'verglas')!.deps.join(), '59', 'verglas fort sur un seul département : gardé');
assert.equal(zonesBulletin(stats, { seuilPluie: 50 }).filter((z) => z.type === 'pluie').length, 0);

assert.equal(origine(-5, -5), 'nord-est', 'vent qui souffle vers le sud-ouest');
assert.equal(origine(5, 0), 'ouest');
assert.equal(nombre(1100), '1\u00a0100');
assert.equal(nombre(400), '400');

// Géopotentiel qui monte vers le sud : vent d'ouest (hémisphère nord).
const air = { pas: 0.5, nLat: 41, nLon: 61, t: [] as number[], z: [] as number[] };
for (let i = 0; i < air.nLat; i++) for (let j = 0; j < air.nLon; j++) {
  air.z.push(Math.round((1500 - (i * 0.5) * 20) * 10));
  air.t.push(-60);
}
const g = { lat0: 35, lon0: -15 } as GrilleEurope;
const w = ventGeostrophique((lat, lon) => { const i = (lat - 35) / 0.5; return Number.isFinite(lon) ? 1500 - i * 0.5 * 20 : null; }, 47, 2)!;
assert.ok(w[0] > 5 && Math.abs(w[1]) < 0.5, `vent d'ouest : ${w}`);
const f = flecheVers(air, g, { lat: 47, lon: 5 })!;
assert.equal(f.titre, 'Air polaire d’ouest');
assert.equal(f.detail, '−6°C à 1 500 m');
assert.ok(f.points[0].lon < f.points[f.points.length - 1].lon, 'la flèche va vers l’est');

// Creux à 995 hPa sur la Manche, dans un champ à 1 015 hPa.
const nLat = 81, nLon = 121;
const p: number[] = [];
for (let i = 0; i < nLat; i++) for (let j = 0; j < nLon; j++) {
  const [lat, lon] = [35 + i * 0.25, -15 + j * 0.25];
  p.push(Math.round((1015 - 20 * Math.exp(-((lat - 50) ** 2 + (lon + 1) ** 2) / 8)) * 10));
}
const grille = { run: '', valide: '', h: 0, lat0: 35, lon0: -15, pas: 0.25, nLat, nLon, p } as GrilleEurope;
assert.deepEqual(centresPression(grille), [{ type: 'D', lat: 50, lon: -1, hpa: 995 }]);

const l: LimitePrevue = { jour: '2026-12-31', jours: ['2026-12-31'], passage: '2026-12-28T18:00:00Z', modele: 'ARPEGE 0,1°', points };
const b = bulletin(l, null, { ...grille, air }, { seuilPluie: 20 });
assert.equal(titreBulletin(b), 'Neige possible\nle jeudi 31 décembre');
assert.match(sousBulletin(b), /^Air polaire \(−6°C à 1 500 m\) · neige dès 400 à 600 m · pluie abondante/);
assert.equal(b.fleches.length, 1);
assert.deepEqual(casesBulletin(b).annee.map((c) => c.nom), ['Neige dès', 'Le plus d’eau', 'Dépression']);
const texte = texteBulletin(b);
assert.doesNotMatch(texte, /undefined|NaN|null|demain|\b(21|25|70)\b/);
assert.match(texte, /Côte-d’Or|Côte-d'Or/);
assert.match(sourceBulletin(l, true), /calcul du 28\/12 à 19h00/);
// Animation : vent d'ouest sur la France, pluie ou neige selon le département.
assert.ok(b.vent, 'champ de vent à 1 500 m');
const centre = b.vent!.u[Math.floor(b.vent!.nLat / 2) * b.vent!.nLon + Math.floor(b.vent!.nLon / 2)];
assert.ok(centre > 5, `vent d'ouest au centre : ${centre}`);
assert.ok(b.vent!.u.every((u, i) => Math.hypot(u, b.vent!.v[i]) <= 45.1), 'vent borné à 45 m/s');
assert.equal(b.pluies.find((p) => p.dep === '21')?.type, 'neige');
assert.equal(b.pluies.find((p) => p.dep === '64')?.type, 'pluie');
assert.equal(b.pluies.find((p) => p.dep === '64')?.force, 3);
assert.equal(bulletin(l, null, null, { seuilPluie: 20 }).vent, null, 'sans CEP, pas de vent');
console.log('bulletin neige : OK', titreBulletin(b).replace('\n', ' '), '|', sousBulletin(b));
