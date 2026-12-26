import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bilan40, carte40, classes40, station40, sujet40, texte40, titre40, villes40, type Fichier40 } from '../src/lib/carte-meteo/premier-40';
import { VILLES_REPERES } from '../src/lib/carte-meteo/villes-coords';

const f = JSON.parse(readFileSync('public/premier-40.json', 'utf8')) as Fichier40;
assert.ok(f.stations.length > 700, 'assez de stations');
for (const [id, nom, dep, lat, lon, , debut, etes, annees, premier] of f.stations) {
  assert.ok(lat > 41 && lat < 51.5 && lon > -5.5 && lon < 10 && /^(\d\d|2[AB])$/.test(dep) && dep !== '20', `${id} ${nom} ${dep}`);
  assert.ok(etes >= 30 && debut >= 1850 && debut < 2000, `${nom} ${debut}`);
  assert.equal(premier === '', annees.length === 0);
  if (premier) assert.equal(Number(premier.slice(0, 4)), annees[0][0]);
  for (const [a, n, max] of annees) assert.ok(a >= debut && a <= f.fin && n >= 1 && n < 40 && max >= 40 && max <= 46, `${nom} ${a} ${max}`);
}
const st = f.stations.map(station40);
const villes = villes40(st, VILLES_REPERES);
const b = bilan40(st, villes, f.fin)!;
assert.equal(titre40(b).replace(/\s/g, ' '), 'Le premier 40°C Perpignan : en 1982');
const de = (n: string) => villes.find((v) => v.nom === n)!;
assert.equal(de('Paris').annee, 1947);
assert.equal(de('Lille').annee, 2019);
assert.equal(de('Nice').annee, null);
assert.equal(villes.length, st.length);
assert.ok(b.avant < b.maintenant && b.maintenant <= 100);
for (const a of [null, 1880, 1969, 1970, 2002, 2003, 2018, 2019, f.fin - 1, f.fin]) assert.equal(classes40(f.fin).filter((c) => c.test(a)).length, 1, `une seule classe pour ${a}`);
assert.equal(carte40(st, villes, b).points.length, st.length);
assert.doesNotMatch(texte40(b, 'en France', villes.slice(0, 15)), /undefined|NaN|null/);
assert.equal(sujet40('2027-07-14', b, 'en France').length, 1);
assert.equal(sujet40('2026-12-26', b, 'en France').length, 0);
assert.equal(bilan40([], [], f.fin), null);
console.log(titre40(b).replace('\n', ' | '), JSON.stringify({ ...b, ville: b.ville.nom, championne: b.championne?.nom }), '\n', villes.slice(0, 45).map((v) => `${v.nom} ${v.annee ?? 'jamais'} ${v.jours} (${v.debut}, ${v.alt} m)`).join(' | '));
