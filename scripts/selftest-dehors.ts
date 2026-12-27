import assert from 'node:assert/strict';
import { ACTIVITES, avis, bilanAbri, bilanActivite, carteAbri, carteActivite, casesActivite, lieuPossible, lieuxAbri, sujetAbri, sujetActivite, texteAbri, texteActivite, titreAbri, titreActivite, type Activite, type DehorsPrevu, type PointDehors, type TempsDehors } from '../src/lib/carte-meteo/dehors';
import { dehorsDepartement, reponseDehors } from '../src/lib/carte-meteo/dehors-serveur';
import { instantParis } from '../src/lib/carte-meteo/obs-pictos';

const net = (s: string) => s.replace(/\s/g, ' ');
const interdit = /undefined|NaN|null|demain/;
const beau: TempsDehors = [22, 0, 20, 15, 20, 50, 0];
assert.deepEqual(avis(beau, 'terrasse'), { note: 3, gene: '' });
assert.deepEqual(avis([22, 0, 82, 15, 20, 50, 0], 'velo'), { note: 0, gene: 'vent' });
assert.deepEqual(avis([14, 0, 20, 15, 20, 50, 0], 'terrasse'), { note: 1, gene: 'froid' });
assert.deepEqual(avis([25, 0, 20, 15, 20, 50, 3], 'randonnee'), { note: 0, gene: 'orage' });
assert.deepEqual(avis([16, 0, 20, 15, 20, 90, 0], 'linge'), { note: 0, gene: 'air humide' });
const lieu = (nom: string, lat: number, lon: number, rafale: number, dep = '66', alt = 50): PointDehors => ({ nom, dep, lat, lon, alt, hab: 2000, temps: [12, 0, rafale, 14, 10, 50, 0] });
assert.ok(!lieuPossible(lieu('Lyon', 45.7, 4.8, 20, '69'), 'plage') && lieuPossible(lieu('Canet', 42.7, 3, 20), 'plage') && !lieuPossible(lieu('Prades', 42.6, 2.4, 20, '66', 350), 'plage'));
const points = [lieu('Perpignan', 42.7, 2.9, 78), lieu('Céret', 42.48, 2.75, 24), lieu('Leucate', 42.91, 3.03, 104, '11'), lieu('Prades', 42.62, 2.42, 45), lieu('Amélie', 42.47, 2.67, 27)];
const d: DehorsPrevu = { jour: '2026-12-28', jours: ['2026-12-28'], modele: 'AROME 0,01°', passage: '2026-12-27T21:00:00Z', points };
const lieux = lieuxAbri(points, [points[0]], 0.05, 400);
assert.deepEqual(lieux.map((l) => l.nom).slice(0, 3), ['Perpignan', 'Céret', 'Leucate']);
const a = bilanAbri(points, lieux)!;
assert.deepEqual([a.calme.nom, a.vente.nom, a.abrite], ['Céret', 'Leucate', 40]);
assert.equal(net(titreAbri(a)), 'Où s’abriter du vent ? Céret : 24 km/h au plus');
assert.equal(sujetAbri(d.jour, a, 'dans les Pyrénées-Orientales').length, 1);
assert.equal(carteAbri(points, lieux, a, 'en France').legende.length, 6);
assert.doesNotMatch(texteAbri(d, a, 'en France', lieux), interdit);
for (const x of Object.keys(ACTIVITES) as Activite[]) {
  const b = bilanActivite(points, points, x)!;
  assert.ok(Math.abs(b.parts.reduce((s, y) => s + y, 0) - 100) <= 2);
  assert.doesNotMatch([titreActivite(b, x, 'en France'), texteActivite(d, b, x, 'en France', points), JSON.stringify(casesActivite(b, x, 'en France')), JSON.stringify(carteActivite(points, points, b, x, 'en France'))].join(), interdit);
}
const r = bilanActivite(points, points, 'randonnee')!;
assert.deepEqual(r.parts, [40, 0, 20, 40]);
assert.equal(sujetActivite(d.jour, r, 'randonnee', 'en France').length, 1);
assert.equal(bilanActivite([], [], 'velo'), null);

// Fichier de département : seule la journée (9 h à 19 h) compte.
const t0 = instantParis('2026-12-28', 0);
const f = {
  columns: { values: ['temperature_c', 'precipitation_mm', 'wind_gust_kmh', 'cloud_cover_pct', 'humidity_pct', 'thunder_risk_code'] },
  communes: [['66136', 'Perpignan', [], 120000, 42.7, 2.9, 0]], points: [[42.7, 2.9, 0, 40]],
  forecast: Array.from({ length: 25 }, (_, h) => [new Date(t0 + h * 3_600_000).toISOString(), [[h === 14 ? 15.2 : 8, h === 3 ? 20 : h === 12 ? 1.2 : 0, h === 5 ? 130 : h === 16 ? 71 : 30, 50, 60, 0]]]),
} as never;
const dep = dehorsDepartement(f, '66');
assert.deepEqual(dep.points[0].j['2026-12-28'], [15.2, 1.2, 71, 16, 50, 60, 0]);
const base = { passage: '2026-12-27T21:00:00Z|', jours: ['2026-12-28', '2026-12-29'], points: Array.from({ length: 1200 }, (_, i) => ({ ...dep.points[0], nom: `V${i}`, j: { '2026-12-28': beau, '2026-12-29': beau } })) };
assert.equal(reponseDehors([{ modele: 'arome', base }], '', t0)!.jour, '2026-12-28');
assert.equal(reponseDehors([{ modele: 'arome', base }], '', t0 + 17 * 3_600_000)!.jour, '2026-12-29');
assert.equal(reponseDehors([], '', t0), null);
console.log(net(texteAbri(d, a, 'dans les Pyrénées-Orientales', lieux)), '\n', net(texteActivite(d, r, 'randonnee', 'en France', points)));
