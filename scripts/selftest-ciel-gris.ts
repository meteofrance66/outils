import assert from 'node:assert/strict';
import { bilanCiel, cielDe, sousCiel, sujetCiel, texteCiel, titreCiel, villesCiel, type PointCiel } from '../src/lib/carte-meteo/ciel-gris';

const p = (nom: string, part: number, o: Partial<PointCiel> = {}): PointCiel => ({ nom, dep: '66', lat: 42.7, lon: 2.9, alt: 50, hab: 1000, part, tx: 5, pluie: 0, ...o });
assert.deepEqual([cielDe(p('a', 0.1)), cielDe(p('a', 0.4)), cielDe(p('a', 0.8)), cielDe(p('a', 0.1, { pluie: 2 }))], ['gris', 'eclaircies', 'soleil', 'pluie']);

const l = [...Array.from({ length: 12 }, () => p('plaine', 0.05)), ...Array.from({ length: 8 }, () => p('mont', 0.9, { alt: 1500 }))];
const b = bilanCiel(l, 1031)!;
assert.deepEqual([b.gris, b.soleil, b.montagne, b.pression, b.anticyclone], [60, 40, 100, 1031, true]);
assert.match(titreCiel(b, 'en Occitanie').replace(/\s/g, ' '), /^Anticyclone : gris ou soleil \? Gris sur 60 % du territoire$/);
assert.equal(bilanCiel(l, 1012)!.anticyclone, false);
assert.doesNotMatch(titreCiel(bilanCiel(l, null)!, 'en France'), /anticyclone/i);
assert.equal(bilanCiel([], 1031), null);
assert.match(sousCiel('2026-12-26', 'sur les Pyrénées-Orientales'), /^Samedi 26 décembre dans les Pyrénées-Orientales/);

// Jamais « demain » : toujours le jour de la semaine.
const t = texteCiel('2026-12-27', 'en France', b, [p('Lille', 0.1)]);
assert.match(t, /Dimanche 27 décembre/);
assert.doesNotMatch(t, /demain/i);
assert.match(t, /Lille gris 5°C/);

assert.equal(sujetCiel('2026-12-26', b, 'en France').length, 1);
assert.equal(sujetCiel('2026-12-26', bilanCiel(l, 1010), 'en France').length, 0);

// Le point de calcul est bien plus haut que la ville : le ciel seul est écrit.
// Perpignan d'abord, une seule fois ; un point trop loin ne prête pas ses valeurs à une ville.
const v = villesCiel([p('Perpignan', 1, { hab: 120000 }), p('Paris', 0, { dep: '75', lat: 48.86, lon: 2.35, hab: 2e6 }), p('Gap', 1, { dep: '05', alt: 1278 })], [['Paris', 48.857, 2.352, '75'], ['Perpignan', 42.699, 2.895, '66'], ['Lille', 50.6, 3, '59']], new Map([['66|Perpignan', 40], ['75|Paris', 43], ['05|Gap', 745]]));
assert.deepEqual(v.map((x) => x.nom), ['Perpignan', 'Paris', 'Gap']);
assert.deepEqual(v.map((x) => !!x.cielSeul), [false, false, true]);
assert.match(texteCiel('2026-12-27', 'en France', b, v), /Gap soleil\./);
console.log('Gris ou soleil : tout est bon');
