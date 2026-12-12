// Maximales de 6 h UTC à 6 h UTC (journée climatologique Météo-France) et de 0 h à 24 h. npx tsx --conditions=react-server scripts/selftest-obs-temperature.ts
import assert from 'node:assert/strict';
import { temperaturesObservees } from '../src/lib/carte-meteo/obs-temperature';
import type { ObsSnapshot } from '../src/lib/obs/types';

const H = 3600_000;
/** Une station, relevés horaires de `debut` à `fin` (UTC) ; tx = 10 sauf un pic à l'instant donné. */
function snap(debut: string, fin: string, pics: Record<string, number>): ObsSnapshot {
  const obs = [];
  for (let t = Date.parse(debut); t <= Date.parse(fin); t += H) {
    const iso = new Date(t).toISOString().replace('.000Z', 'Z');
    obs.push({ time: iso, t: 10, tx: pics[iso] ?? 10, tn: 10 });
  }
  return { updatedAt: fin, stations: [{ id: 'X', name: 'TOULON', dept: '83', lat: 43.1, lon: 5.9, alt: 20, kind: 'synop' }], obs: { X: obs } } as unknown as ObsSnapshot;
}
const max = (s: ObsSnapshot, jour: 0 | -1, journee: '0-24' | '6-6') => {
  const r = temperaturesObservees(s, {}, 'maxi', jour, journee)!;
  return { v: r.stations[0]?.v, debut: r.debut, jusqua: r.jusqua, complete: r.complete, jour: r.jour };
};

// Samedi 12 décembre, 18 h 00 UTC (19 h Paris). Pic de 18,7 à 5 h UTC (avant 6 h UTC) et de 15 à 13 h UTC.
const s1 = snap('2026-12-10T00:00:00Z', '2026-12-12T18:00:00Z', { '2026-12-12T05:00:00Z': 18.7, '2026-12-12T13:00:00Z': 15 });
assert.equal(max(s1, 0, '0-24').v, 18.7, '0 h → 24 h : le pic de 6 h Paris compte');
const a = max(s1, 0, '6-6');
assert.equal(a.v, 15, '6 h → 6 h : le pic d’avant 6 h UTC est exclu');
assert.equal(a.debut, '2026-12-12T06:00:00.000Z');
assert.equal(a.jour, '2026-12-12');
assert.equal(a.complete, false);
const b = max(s1, -1, '6-6');
assert.equal(b.v, 18.7, 'veille : le pic de 5 h UTC appartient à la journée du 11 (6 h UTC le 11 → 6 h UTC le 12)');
assert.equal(b.debut, '2026-12-11T06:00:00.000Z');
assert.equal(b.complete, true);

// Dimanche 13 à 3 h UTC : la journée climatologique du 13 n'a pas commencé, « aujourd'hui » est celle du 12.
const s2 = snap('2026-12-10T00:00:00Z', '2026-12-13T03:00:00Z', {});
assert.equal(max(s2, 0, '6-6').debut, '2026-12-12T06:00:00.000Z');

// Été : 6 h UTC = 8 h Paris ; même découpage en UTC.
const s3 = snap('2026-07-10T00:00:00Z', '2026-07-12T12:00:00Z', {});
assert.equal(max(s3, 0, '6-6').debut, '2026-07-12T06:00:00.000Z');
console.log('obs-temperature 6 h → 6 h : OK');
