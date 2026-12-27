import assert from 'node:assert/strict';
import { affiner, bilanVagues, cadreVagues, carteVagues, casesVagues, COTES, etatMer, hauteur, metres, pointsVagues, sourceVagues, sousVagues, sujetVagues, texteVagues, titreVagues, vaguesDevant, venantDe, type FichierVagues, type JourVagues } from '../src/lib/carte-meteo/vagues-prevues';
import { vaguesUtiles } from '../src/lib/carte-meteo/vagues-prevues-serveur';

const net = (s: string) => s.replace(/\s+/g, ' ');
const j = (h: number, heure = 14): JourVagues => [h, heure, 0, 6, h, h, h];
const LIEUX: [string, string, number][] = [['Cerbère', '66', 2.16], ['Argelès-sur-Mer', '66', 1.2], ['Canet-en-Roussillon', '66', 0.9], ['Le Barcarès', '66', 0.75], ['Leucate', '11', 0.77], ['Narbonne-Plage', '11', 0.42], ['Sète', '34', 0.52], ['Le Grau-du-Roi', '30', 0.69]];
const f: FichierVagues = { run: '2026-12-27T00:00:00Z', maj: '', jours: ['2026-12-27', '2026-12-28'], lieux: LIEUX.map(([n, d, h], i) => [n, d, 42.4 + i * 0.15, 3.1, [j(h), j(h / 2)]]), grille: { largeur: 1, hauteur: 1, ouest: 3, est: 4, nord: 43, sud: 42, octets: ['AA==', 'AQ=='] } };
const tout = pointsVagues(f, 0, COTES[0].deps);
const b = bilanVagues(tout)!;
assert.deepEqual([b.haut.nom, b.bas.nom, tout.length], ['Cerbère', 'Narbonne-Plage', 8]);
assert.equal(net(titreVagues(b)), 'Quelle hauteur de vagues ? Jusqu’à 2,2 m à Cerbère');
assert.match(net(sousVagues('2026-12-28', COTES[0])), /^Lundi 28 décembre, au plus fort de la journée, de Cerbère au Grau-du-Roi$/);
assert.deepEqual(vaguesDevant(tout, b).slice(0, 5).map((p) => p.nom), ['Cerbère', 'Argelès-sur-Mer', 'Sète', 'Canet-en-Roussillon', 'Narbonne-Plage']);
assert.equal(vaguesDevant(tout, b).length, 8);
for (const c of COTES) {
  const l = pointsVagues(f, 0, c.deps);
  const x = bilanVagues(l)!;
  assert.equal(casesVagues(x).annee.length, 4, c.nom);
  assert.doesNotMatch([titreVagues(x), texteVagues('2026-12-28', x, c, l), sousVagues('2026-12-28', c), sourceVagues(f), JSON.stringify(carteVagues(l, x)), JSON.stringify(cadreVagues(l))].join(), /undefined|NaN|demain|Open/);
}
assert.deepEqual([0.49, 0.5, 1.25, 2.5, 4, 7].map((h) => etatMer(h).nom), ['belle', 'peu agitée', 'agitée', 'forte', 'très forte', 'grosse']);
assert.deepEqual([0, 44, 100, 200, 350, 360].map(venantDe), ['du nord', 'du nord-est', 'de l’est', 'du sud', 'du nord', 'du nord']);
assert.deepEqual([metres(0), metres(1), metres(41)], [null, 0, 2]);
assert.equal(net(hauteur(0.96)), '1 m');
const fin = affiner([1, 41, 0, 41], 2, 2, 2);
assert.equal(fin.length, 16);
assert.deepEqual([fin[0], fin[3], Number.isNaN(fin[12]), fin[15]], [0, 2, true, 2]);
assert.ok(fin[1] === 0.5 && fin[2] === 1.5);
// Sujet du jour : dès 2 m seulement, et jamais hors de la côte.
assert.equal(sujetVagues('2026-12-27', tout, 'en France').length, 1);
assert.equal(sujetVagues('2026-12-28', pointsVagues(f, 1, COTES[0].deps), 'en France').length, 0);
assert.equal(sujetVagues('2026-12-28', [], 'en Bretagne').length, 0);
const g: FichierVagues = { ...f, lieux: [...f.lieux, ...f.lieux] };
assert.equal(vaguesUtiles(g, Date.parse('2026-12-27T10:00:00Z'))?.jours.length, 2);
const soir = vaguesUtiles(g, Date.parse('2026-12-27T19:00:00Z'))!;
assert.deepEqual([soir.jours, soir.lieux[0][4][0][0], soir.grille.octets], [['2026-12-28'], 1.08, ['AQ==']]);
assert.equal(vaguesUtiles(g, Date.parse('2026-12-29T10:00:00Z')), null);
assert.equal(vaguesUtiles(f, Date.parse('2026-12-27T10:00:00Z')), null);
assert.equal(vaguesUtiles({ ...g, lieux: g.lieux.map(([a, d, x, y]) => [a, d, x, y, [j(20), j(1)]]) }, Date.parse('2026-12-27T10:00:00Z')), null);
console.log('Vagues prévues : OK');
