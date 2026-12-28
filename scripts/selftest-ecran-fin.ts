import assert from 'node:assert/strict';
import { DUREE_FIN, annonces, avecFin, couper, equilibrer, sousPanneau, suiteFin, suiteProposee } from '../src/lib/carte-meteo/ecran-fin';
import { aVitesse } from '../src/lib/carte-meteo/vitesse-video';

const vus: number[] = [];
const lente = aVitesse(9, (_, t) => void vus.push(t), 0.5);
void lente.dessiner(null as never, 18);
assert.deepEqual([lente.duree, ...vus], [18, 9], 'deux fois plus long, mêmes images');

const decembre = 'Les températures les plus élevées dans les Pyrénées-Orientales en décembre';
assert.equal(suiteProposee(decembre), 'Les températures les plus basses dans les Pyrénées-Orientales en décembre');
assert.equal(suiteProposee(suiteProposee(decembre)), decembre);
assert.equal(suiteProposee('Températures [maximales] du jour\nLe plus doux : [17,7°C] à Vinça'), 'Températures minimales du jour');
assert.equal(suiteProposee('17,7°C : la plus élevée des maximales'), '', 'jamais une valeur');
assert.equal(suiteProposee('Hauteur des vagues'), '');
assert.equal(suiteProposee('Le maximum de l’année'), '', 'un mot plus long n’est pas remplacé');
assert.deepEqual(annonces(new Date('2026-12-28T12:00:00Z')), ['Demain', 'Mardi', 'Prochainement']);
assert.deepEqual(annonces(new Date('2026-12-28T23:30:00Z')), ['Demain', 'Mercredi', 'Prochainement'], 'à l’heure de Paris');
assert.deepEqual(couper('un deux trois\nquatre', 8, (s) => s.length), ['un deux', 'trois', 'quatre']);
assert.deepEqual(couper('aaaa bbbb cc dddd', 12, (s) => s.length), ['aaaa bbbb cc', 'dddd']);
assert.deepEqual(equilibrer('aaaa bbbb cc dddd', 12, (s) => s.length), ['aaaa bbbb', 'cc dddd']);
for (const max of [19, 20, 21, 25]) {
  const lignes = equilibrer(suiteProposee(decembre), max, (s) => s.length);
  assert.equal(lignes.join(' '), suiteProposee(decembre), 'aucun mot perdu');
  assert.ok(lignes.every((l) => l.length <= max && l.length > 3), `pas de petit mot seul (${max})`);
}
assert.deepEqual(equilibrer('un\ndeux', 9, (s) => s.length), ['un', 'deux']);
assert.deepEqual(equilibrer('', 9, (s) => s.length), []);

const dessin = () => {};
assert.deepEqual(avecFin(9, dessin, null, 800, 1000, 1), { duree: 9, dessiner: dessin });
assert.equal(avecFin(9, dessin, { annonce: 'Demain', texte: 'x', logo: null }, 800, 1000, 1).duree, 9 + DUREE_FIN);
console.log('écran de fin : OK');

assert.equal(suiteFin(null, 800, 1000, 1), undefined);
assert.equal(suiteFin({ annonce: 'Demain', texte: 'x', logo: null }, 800, 1000, 1)?.duree, DUREE_FIN);
const flocons: number[] = [];
const faux = { save() {}, restore() {}, beginPath() {}, rect() {}, clip() {} } as never;
const neige = sousPanneau((_, t) => void flocons.push(t), 10, 800, 1000)!;
for (const t of [9.9, 10.3, 10.6, 14]) neige(faux, t);
assert.deepEqual(flocons, [9.9, 10.3], 'plus rien devant le texte de fin');
assert.equal(sousPanneau(undefined, 10, 800, 1000), undefined);
