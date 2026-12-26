import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bilanDuree, casesDuree, CLASSES_DUREE, couleurDuree, duree, periodeEnClair, stationDuree, sujetDuree, texteDuree, titreDuree, type FichierDuree } from '../src/lib/carte-meteo/duree-saisons';
import { villesDesReperes } from '../src/lib/carte-meteo/premier-40';
import { VILLES_REPERES } from '../src/lib/carte-meteo/villes-coords';

const f = JSON.parse(readFileSync('public/duree-saisons.json', 'utf8')) as FichierDuree;
assert.ok(f.stations.length > 200, 'assez de stations');
const st = f.stations.map(stationDuree);
for (const s of st) {
  assert.ok(Math.abs(duree(s.eteAvant) - 91) <= 1 && Math.abs(duree(s.hiverAvant) - 90) <= 1, s.nom);
  assert.ok(s.gain > 5 && s.gain < 50 && s.perte >= 0 && s.perte <= 91, `${s.nom} ${s.gain} ${s.perte}`);
}
assert.equal(duree([341, 41]), 66);
assert.equal(duree(null), 0);
assert.equal(periodeEnClair([153, 265]), 'du 3 juin au 23 septembre');
const villes = villesDesReperes(st, VILLES_REPERES, (a, b) => a.alt - b.alt);
const b = bilanDuree(st, villes, f.fin)!;
const net = (s: string) => s.replace(/\s/g, ' ');
assert.match(net(titreDuree(b, 'ete')), /^Des étés plus longs Perpignan : \d+ jours de plus$/);
assert.match(net(titreDuree(b, 'hiver')), /^Des hivers plus courts Perpignan : \d+ jours de moins$/);
assert.equal(CLASSES_DUREE.ete.length, 6);
assert.ok(new Set(st.map((s) => couleurDuree(s, 'ete'))).size >= 5 && new Set(st.map((s) => couleurDuree(s, 'hiver'))).size >= 5);
assert.doesNotMatch(texteDuree(b, 'en France', villes.slice(0, 15)) + JSON.stringify(casesDuree(b)), /undefined|NaN|null/);
assert.equal(sujetDuree('2026-12-26', b, 'en France').length, 1);
assert.equal(sujetDuree('2026-11-26', b, 'en France').length, 0);
assert.equal(bilanDuree([], [], f.fin), null);
console.log(net(texteDuree(b, 'en France', villes.slice(0, 12))), CLASSES_DUREE.ete.map((c) => [c.nom, st.filter((s) => couleurDuree(s, 'ete') === c.couleur).length]), CLASSES_DUREE.hiver.map((c) => [c.nom, st.filter((s) => couleurDuree(s, 'hiver') === c.couleur).length]));
