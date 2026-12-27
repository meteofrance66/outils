import assert from 'node:assert/strict';
import { Reserve } from '../src/lib/reserve';

const r = new Reserve<string, number | null>(3);
r.set('a', 1).set('b', 2).set('c', 3);
assert.equal(r.get('a'), 1);
r.set('d', 4);
assert.deepEqual([...r.keys()], ['c', 'a', 'd'], 'le moins utilisé (b) est oublié, pas le plus ancien (a)');
r.set('c', 30);
assert.deepEqual([r.size, r.get('c'), r.get('b')], [3, 30, undefined]);
r.set('nul', null);
assert.ok(r.has('nul') && r.get('nul') === null && r.size === 3, 'une absence connue est gardée comme une valeur');
for (let i = 0; i < 1000; i++) r.set(`x${i}`, i);
assert.equal(r.size, 3);
r.delete('x999');
assert.equal(r.size, 2);
r.clear();
assert.equal(r.size, 0);
console.log('Réserve plafonnée : ok');
