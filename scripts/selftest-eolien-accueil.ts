import assert from 'node:assert/strict';
import { salut, texteAccueil, troisSujets } from '../src/lib/carte-meteo/accueil-presse';
import { bilanEolien, carteEolien, casesEolien, lieuxDevant, lieuxEoliens, sourceEolien, sujetEolien, texteEolien, titreEolien, type FichierEolien, type Parc } from '../src/lib/carte-meteo/production-eolienne';
import { eolienUtile } from '../src/lib/carte-meteo/production-eolienne-serveur';
import type { Sujet } from '../src/lib/carte-meteo/studio-presse';

const net = (s: string) => s.replace(/\s+/g, ' ');
const interdit = /undefined|NaN|null|demain|Open/;
const parcs: Parc[] = [['Baixas', '66', 42.75, 2.8, 100, [60, 20]], ['Le Barcarès', '66', 42.79, 3.03, 50, [30, 10]], ['Fécamp', '76', 49.75, 0.37, 500, [70, 5]], ['Paris', '75', 48.8, 2.3, 1, [2, 2]], ['Troyes', '10', 48.3, 4, 1000, [10, 3]]];
const deps = lieuxEoliens(parcs, 0, false);
assert.deepEqual(deps.map((l) => l.dep), ['10', '76', '66', '75']);
const po = deps.find((l) => l.dep === '66')!;
assert.ok(Math.abs(po.part - 50) < 1e-9 && Math.abs(po.gwh - 1.8) < 1e-9 && po.nom === 'Pyrénées-Orientales');
const b = bilanEolien(deps, false)!;
// Paris, 1 MW, n'est pas cité comme le plus faible.
assert.deepEqual([b.haut.dep, b.bas.dep, b.po?.dep], ['76', '10', '66']);
assert.ok(Math.abs(b.gwh - (1.8 + 8.4 + 2.4 + 0.00048)) < 1e-6);
assert.deepEqual(lieuxDevant(deps, b).map((l) => l.dep), ['66', '76', '10', '75']);
assert.equal(net(titreEolien(b)), 'Que vont produire les éoliennes ? 32 % de leur puissance, soit 13 GWh');
const communes = lieuxEoliens(parcs.filter((p) => p[1] === '66'), 1, true);
const c = bilanEolien(communes, true)!;
assert.deepEqual([communes.length, c.po, c.bas.nom], [2, null, 'Le Barcarès']);
assert.match(net(texteEolien('2026-12-28', c, 'sur les Pyrénées-Orientales', communes, true)), /10 % au Barcarès/);
assert.equal(bilanEolien([], false), null);
assert.equal(sujetEolien('2026-12-28', b, 'en France', false).length, 0);
assert.equal(sujetEolien('2026-12-28', bilanEolien(lieuxEoliens(parcs, 1, false), false), 'en France', false).length, 1);
for (const [x, l, p] of [[b, deps, false], [c, communes, true], [bilanEolien([po], false)!, [po], false]] as [typeof b, typeof deps, boolean][])
  assert.doesNotMatch([titreEolien(x), texteEolien('2026-12-28', x, 'en France', l, p), sourceEolien({ run: '2026-12-27T00:00:00Z' }), JSON.stringify([casesEolien(x), sujetEolien('2026-12-28', { ...x, part: 60 }, 'en France', p), carteEolien([['66', 42, 2, [10]]], 0, l, x)])].join(), interdit);
const f: FichierEolien = { run: '2026-12-27T00:00:00Z', maj: '', jours: ['2026-12-27', '2026-12-28'], parcs: Array.from({ length: 600 }, () => parcs[0]), fond: Array.from({ length: 1100 }, () => ['66', 42, 2, [10, 20]]) };
assert.deepEqual(eolienUtile(f, Date.parse('2026-12-27T10:00:00Z'))?.jours.length, 2);
const soir = eolienUtile(f, Date.parse('2026-12-27T19:00:00Z'))!;
assert.deepEqual([soir.jours, soir.parcs[0][5], soir.fond[0][3]], [['2026-12-28'], [20], [20]]);
assert.equal(eolienUtile({ ...f, parcs: parcs }, Date.parse('2026-12-27T10:00:00Z')), null);
assert.equal(eolienUtile(f, Date.parse('2026-12-29T10:00:00Z')), null);

// Accueil : trois rubriques différentes d'abord, puis les meilleures notes.
const s = (id: string, note: number, rubrique: string, carte?: Sujet['carte']): Sujet => ({ id, note, rubrique, couleur: '#000', titre: `Titre ${id}`, texte: `Texte ${id}`, carte });
const l = [s('a', 90, 'Records'), s('b', 85, 'Records'), s('c', 60, 'Vent', 'rafales'), s('d', 70, 'Mer', 'temperature-mer'), s('e', 65, 'Bord de mer', 'temperature-mer')];
assert.deepEqual(troisSujets(l).map((x) => x.id), ['a', 'd', 'c']);
assert.deepEqual(troisSujets(l.slice(0, 2)).map((x) => x.id), ['a', 'b']);
assert.deepEqual(troisSujets([s('a', 90, 'Records'), s('b', 85, 'Records'), s('c', 60, 'Vent')]).map((x) => x.id), ['a', 'b', 'c']);
assert.deepEqual(troisSujets([]), []);
assert.deepEqual([3, 7, 17, 18].map(salut), ['Bonsoir', 'Bonjour', 'Bonjour', 'Bonsoir']);
assert.match(net(texteAccueil('dimanche 27 décembre', 'en France', troisSujets(l))), /^Vos sujets météo du dimanche 27 décembre, en France 1\. Titre a Texte a 2\. Titre d/);
console.log('Production éolienne et accueil : OK');
