import assert from 'node:assert/strict';
import { bilanStations, cadreStations, carteStations, casesStations, epaisseur, MASSIFS, posteNeige, rangHabitude, sourceStations, sousStations, stationsDevant, stationsMuettes, sujetStations, texteStations, titreStations, type FichierStations, type PosteBrut } from '../src/lib/carte-meteo/neige-stations';
import { placerRelies } from '../src/lib/carte-meteo/carte-annees-dessin';
import { stationsUtiles } from '../src/lib/carte-meteo/neige-stations-serveur';

const net = (s: string) => s.replace(/\s+/g, ' ');
const p = (nom: string, dep: string, cm: number, moyenne: number | null, jour = '2026-12-26', fraiche: number | null = 0): PosteBrut => [nom, dep, 42.5 + cm / 200, dep === '66' ? 1.8 : 0.1, 1900, cm, jour, fraiche, moyenne, 30, null];
const f: FichierStations = {
  maj: '', jour: '2026-12-26', moyenne: [2011, 2025],
  postes: [p('Cauterets', '65', 112, 62), p('Porté-Puymorens', '66', 45, 47), p('Cambre d’Aze', '66', 48, null), p('Beille', '09', 35, 34), p('Les Agudes', '31', 48, 18, '2026-12-25', 9), p('Valloire', '73', 43, 62), p('Le Corbier', '73', 10, 41)],
  ecartes: [['La Grave', '05', 2420]], attente: [['Les Angles', '66', 2108], ['Cambre d’Aze', '66', 2350], ['Font-Romeu', '66', 2144]],
};
const postes = f.postes.map(posteNeige);
assert.deepEqual(postes.map(rangHabitude), [4, 2, 5, 2, 4, 1, 0]);
assert.deepEqual([epaisseur(45), epaisseur(100), epaisseur(112), epaisseur(120)].map(net), ['45 cm', '1 m', '1,12 m', '1,20 m']);
const pyr = postes.filter((x) => (MASSIFS[0].deps as readonly string[]).includes(x.dep));
const b = bilanStations(pyr, f.jour)!;
assert.deepEqual([b.n, b.compares, b.plus, b.comme, b.moins, b.haut.nom, b.bas.nom, b.fraiche], [5, 4, 2, 2, 0, 'Cauterets', 'Beille', null]);
assert.equal(net(titreStations(b, 'hauteur')), 'Combien de neige dans les stations ? Jusqu’à 1,12 m à Cauterets');
assert.match(net(titreStations(b, 'habitude')), /Plus que d’habitude dans 2, moins dans 0$/);
assert.match(net(sousStations(b, MASSIFS[0], 'habitude')), /^Mesures du samedi 26 décembre, dans les Pyrénées, comparées aux 15 derniers hivers$/);
assert.deepEqual(stationsDevant(pyr, b).map((x) => x.nom), ['Cauterets', 'Porté-Puymorens', 'Cambre d’Aze', 'Beille', 'Les Agudes']);
assert.deepEqual(stationsMuettes(f, MASSIFS[0]), { attente: ['Les Angles', 'Font-Romeu'], ecartes: [] });
assert.deepEqual(stationsMuettes(f, MASSIFS[4]).ecartes, ['La Grave']);
assert.deepEqual(carteStations(pyr, b, 'habitude').villes.map((v) => v.petit), ['moy. 62', 'moy. 47', '', 'moy. 34', 'le 25/12']);
for (const m of MASSIFS) {
  const l = postes.filter((x) => (m.deps as readonly string[]).includes(x.dep));
  const x = bilanStations(l, f.jour);
  if (!x) continue;
  for (const mode of ['hauteur', 'habitude'] as const)
    assert.doesNotMatch([titreStations(x, mode), sousStations(x, m, mode), texteStations(x, m, l), sourceStations(f), JSON.stringify(casesStations(x)), JSON.stringify(carteStations(l, x, mode)), JSON.stringify(cadreStations(l))].join(), /undefined|NaN|demain|null|Open/);
}
assert.equal(bilanStations([], f.jour), null);
// Étiquettes reliées : jamais l'une sur l'autre, ni sur un point, toujours dans le cadre.
const semis = Array.from({ length: 14 }, (_, i) => ({ x: 120 + i * 24, y: 200 + (i % 3) * 12 }));
const cadre = { x: 0, y: 0, w: 600, h: 500 };
const debut = Date.now();
const posees = placerRelies(semis.map((q) => ({ ...q, w: 120 })), semis, cadre);
console.log(posees.length, 'étiquettes sur', semis.length, Date.now() - debut, 'ms');
assert.ok(posees.length >= 12, String(posees.length));
for (const [i, o] of posees.entries()) {
  assert.ok(o.x - 60 >= 0 && o.x + 60 <= 600 && o.y >= 0 && o.y + 40 <= 500);
  assert.ok(semis.every((q) => Math.abs(q.x - o.x) >= 60 || q.y < o.y || q.y > o.y + 40));
  assert.ok(posees.slice(i + 1).every((r) => Math.abs(r.x - o.x) >= 120 || Math.abs(r.y - o.y) >= 40));
}
// Sujet du jour : en saison, avec des relevés récents, dans la zone.
assert.equal(sujetStations('2026-12-27', f, (d) => d === '66').length, 1);
assert.equal(sujetStations('2026-12-27', f, () => true)[0].note, 52);
assert.equal(sujetStations('2026-12-27', { ...f, postes: [p('Vars', '05', 60, 50, f.jour, 25), p('Auron', '06', 60, 50, f.jour, 30)] }, () => true)[0].note, 72);
assert.equal(sujetStations('2026-12-27', f, (d) => d === '29').length, 0);
assert.equal(sujetStations('2026-12-31', f, () => true).length, 0);
assert.equal(stationsUtiles(f, Date.parse('2026-12-27T10:00:00Z'))?.postes.length, 7);
assert.equal(stationsUtiles({ ...f, postes: [...f.postes, p('Faux', '73', 950, 40)] }, Date.parse('2026-12-27T10:00:00Z'))?.postes.length, 7);
assert.equal(stationsUtiles(f, Date.parse('2027-01-02T10:00:00Z')), null);
console.log('Neige des stations : OK');
