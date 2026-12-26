import assert from 'node:assert/strict';
import { poserOfficielles } from '../src/lib/obs/rafales-officielles';

const h = (n: number) => new Date(Date.parse('2026-12-25T00:00:00Z') + n * 3600_000).toISOString();
const rafH: Record<string, Record<string, number>> = { a: { [h(1)]: 79, [h(3)]: 40 } };
const f = { maj: '', fin: h(2), debut: '2026-12-25T00:00:00+00:00', stations: { a: [50, 90, null], b: [98, 60, 500], inconnue: [10] } };
assert.equal(poserOfficielles(rafH, f, new Set(['a', 'b']), Date.parse(h(1))), 2);
// L'officielle remplace le direct ; une heure pas encore publiée garde le direct ; une valeur impossible ou trop ancienne est ignorée.
assert.deepEqual(rafH, { a: { [h(1)]: 90, [h(3)]: 40 }, b: { [h(1)]: 60 } });
console.log('rafales-officielles : ok');
