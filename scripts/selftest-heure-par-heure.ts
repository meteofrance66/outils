/**
 * Journée en cours heure par heure (`&heures=1`) : pas de la rafale la plus forte et du cumul de pluie depuis minuit (heure de Paris) ;
 * `&heures=chaque` : la rafale et la pluie de chaque heure seule.
 * npx tsx --conditions=react-server scripts/selftest-heure-par-heure.ts
 */
import assert from 'node:assert/strict';
import { veilleObservee } from '../src/lib/carte-meteo/obs-veille';
import type { ObsSnapshot } from '../src/lib/obs/types';

const H = 3600_000;
// Minuit à Paris le 15 janvier = 23h00 UTC la veille ; relevés horaires jusqu'à 10h00 UTC (11h00 à Paris).
const minuit = Date.parse('2027-01-14T23:00:00Z');
const iso = (t: number) => new Date(t).toISOString();
const heures = Array.from({ length: 12 }, (_, k) => minuit + k * H);
const snap: ObsSnapshot = {
  updatedAt: iso(minuit + 11 * H),
  source: 'test',
  errors: [],
  stations: [
    { id: 'A', name: 'Station A', dept: '66', lat: 42.7, lon: 2.9, alt: 40, kind: 'principale' },
    { id: 'B', name: 'Station B', dept: '11', lat: 43.2, lon: 2.4, alt: 120, kind: 'principale' },
  ],
  obs: {
    // La veille au soir (avant minuit) ne compte pas ; puis 1 mm à 1h00, 0 ensuite, 2,5 mm à 4h00.
    A: [minuit - H, ...heures.slice(1)].map((t, k) => ({ time: iso(t), t: 10, rr1: k === 0 ? 9 : k === 1 ? 1 : k === 4 ? 2.5 : 0 })),
  },
  rafH: {
    A: { [iso(minuit)]: 120, [iso(minuit + H)]: 40, [iso(minuit + 2 * H)]: 35, [iso(minuit + 3 * H)]: 62, [iso(minuit + 6 * H)]: 58, [iso(minuit + 8 * H)]: 81 },
    // Rafale relevée chaque heure : le vent forcit jusqu'à 5h00, puis retombe.
    B: Object.fromEntries(heures.slice(1).map((t, k) => [iso(t), [30, 45, 70, 96.4, 110, 88, 60, 52, 41, 38, 35][k]])),
  },
};

const raf = veilleObservee(snap, {}, 'rafales', 0, true);
assert.ok(raf?.heures?.length, 'heures');
const a = raf.stations.find((s) => s.id === 'A')!;
// 120 km/h à minuit pile est la rafale de la veille : elle ne compte pas.
assert.equal(a.v, 81);
assert.deepEqual(a.pas?.map((p) => [p[0], p[1]]), [[0, 40], [2, 62], [7, 81]]);
assert.equal(a.pas?.[2][2], iso(minuit + 8 * H));

const pluie = veilleObservee(snap, {}, 'pluie', 0, true);
const p = pluie!.stations.find((s) => s.id === 'A')!;
assert.equal(p.v, 3.5);
assert.deepEqual(p.pas?.map((x) => [x[0], x[1]]), [[0, 1], [3, 3.5]]);
// La rafale de chaque heure : la station A (5 heures sur 11) clignoterait, elle est laissée de côté ; B redescend après 5h00.
const chaque = veilleObservee(snap, {}, 'rafales', 0, 'chaque');
assert.equal(chaque?.heures?.length, raf.heures.length);
assert.equal(chaque!.stations.find((s) => s.id === 'A')!.pas, undefined);
const b = chaque!.stations.find((s) => s.id === 'B')!;
assert.equal(b.v, 110);
assert.deepEqual(b.pas?.map((x) => x[1]), [30, 45, 70, 96, 110, 88, 60, 52, 41, 38, 35]);
assert.deepEqual(b.pas?.map((x) => x[0]), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
assert.equal(b.pas?.[4][2], iso(minuit + 5 * H));
// Même demande en cumul : B ne fait que monter.
assert.deepEqual(veilleObservee(snap, {}, 'rafales', 0, 'cumul')!.stations.find((s) => s.id === 'B')!.pas?.map((x) => x[1]), [30, 45, 70, 96, 110]);
// La pluie de chaque heure : 1 mm de 0h00 à 1h00, 2,5 mm de 3h00 à 4h00, rien les autres heures.
const pluieChaque = veilleObservee(snap, {}, 'pluie', 0, 'chaque')!.stations.find((s) => s.id === 'A')!;
assert.deepEqual(pluieChaque.pas?.map((x) => x[1]), [1, 0, 0, 2.5, 0, 0, 0, 0, 0, 0, 0]);
// Sans la demande, rien de plus dans la réponse.
assert.equal(veilleObservee(snap, {}, 'rafales', 0)?.heures, undefined);
console.log('selftest-heure-par-heure : OK', raf.heures.length, 'heures');
