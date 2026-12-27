import assert from 'node:assert/strict';
import { allegerExtrait } from '../src/lib/carte-meteo/alleger-extrait';
import { partagerListes } from '../src/lib/carte-meteo/partager-listes';

const heures = (jour = 24) => Array.from({ length: 5 }, (_, i) => `2026-12-${jour}T0${i}:00:00Z`);
const ville = (code: string, temp: (number | null)[] = [1, 2.5, null, 4, 5]) => ({ code, nom: code, serie: { t: heures(), temp } });
const creer = () => ({
  runTime: 'x',
  chef: { t: heures(), temp: [0, 1, 2, 3, 4] },
  villes: [{ ...ville('A'), vent: { t: heures(), rafale: [1, 2, 3, 4, 5] } }, ville('B')],
  montagne: [ville('B'), ville('C')],
  montagneAlt: { 300: [ville('B')], 2000: [] },
  bassesAlt: { 500: [ville('A'), ville('B', [9, 9, 9, 9, 9])] },
  pluiePoints: { t: heures(25), pluie: [[1, null]] },
});

const e = allegerExtrait(creer());
assert.deepEqual(e, creer(), 'aucune valeur ne change');
assert.equal(JSON.stringify(e), JSON.stringify(creer()), 'même fichier écrit sur le disque');
assert.equal(e.villes[1], e.montagne[0], 'commune identique partagée');
assert.equal(e.montagne[0], e.montagneAlt[300][0]);
assert.notEqual(e.villes[0], e.bassesAlt[500][0], 'même code, contenu différent (vent) : non partagée');
assert.notEqual(e.villes[1], e.bassesAlt[500][1], 'même code, valeurs différentes : non partagée');
assert.equal(e.chef.t, e.villes[1].serie.t, 'heures partagées');
assert.equal(allegerExtrait(creer()).chef.t, e.chef.t, 'heures partagées entre départements');
// Mêmes bornes et même longueur, mais une heure différente au milieu : à ne pas confondre.
const autre = creer();
autre.chef.t[2] = '2026-12-24T02:30:00Z';
assert.equal(allegerExtrait(autre).chef.t[2], '2026-12-24T02:30:00Z');

// Listes de valeurs : un seul exemplaire quand tout est identique, jamais quand une valeur diffère.
assert.equal(e.villes[1].serie.temp, e.villes[0].serie.temp, 'mêmes températures partagées');
const listes = partagerListes({ a: [[1, 0, 3], [2, 0, 3]], b: [[1, 0, 3], [2, 0, 3]], c: [[1, 0, 3], [2, 0, 4]], n: [null, 1], m: [NaN, 1], o: ['1'], p: [1], v: [], w: [[]] });
assert.equal(listes.a, listes.b, 'listes de listes partagées');
assert.equal(listes.a[0], listes.c[0]);
assert.notEqual(listes.a, listes.c);
assert.deepEqual(listes, { a: [[1, 0, 3], [2, 0, 3]], b: [[1, 0, 3], [2, 0, 3]], c: [[1, 0, 3], [2, 0, 4]], n: [null, 1], m: [NaN, 1], o: ['1'], p: [1], v: [], w: [[]] }, 'null et NaN, texte et nombre : non confondus');
console.log('alleger-extrait : OK');
