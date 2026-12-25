// « Histoire d'une station » (Actu, Studio Presse) : première mesure, déplacements, totaux, textes. npx tsx scripts/selftest-histoire-station.ts
import assert from 'node:assert/strict';
import { age, calculerHistoire, casesHistoire, deplacementTexte, pastilleHistoire, periodesTexte, sourceHistoire, sousTitreHistoire, texteHistoire, titreHistoire, type PasseStation } from '../src/lib/carte-meteo/histoire-station';
import type { FicheClimat } from '../src/lib/carte-meteo/fiche-climat';
import { rangerEpingles } from '../src/lib/carte-meteo/histoire-station-dessin';
import donnees from '../src/lib/carte-meteo/histoire-stations.json';

const sp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
const passes = donnees.stations as unknown as Record<string, PasseStation>;
const plat = (v: number, fin = 366) => Array.from({ length: 366 }, (_, i) => (i < fin ? v : null));
const fiche = {
  id: '66136001', nom: 'Perpignan', dep: '66', alt: 42, du: '1924-11-17', au: '2026-12-01',
  records: { chaud: { v: 42.4, date: '2019-06-28' }, froid: { v: -11, date: '1956-02-11' }, pluie: { v: 222, date: '1992-09-26' }, rafale: null },
} as FicheClimat;
const rel = { rr: new Map([[1925, plat(20)], [1926, plat(10)]]), tn: new Map([[1925, plat(0)], [1926, plat(200)]]), tx: new Map([[1925, plat(299)], [1926, plat(300, 100)]]) };
const h = calculerHistoire(fiche, passes['66136001'], rel, '2026-12-23')!;
assert.deepEqual([h.depuis, h.deplacements.length, h.annees], ['1924-11-17', 0, [{ annee: 1925, t: 14.95 }]], '1926, trop courte, n’a pas de barre');
assert.deepEqual(h.total, { jours: 466, gel: 366, chaud: 100, tropicales: 366, pluie: 1098 });
assert.equal(sp(titreHistoire(h)), 'Perpignan : la météo\nmesurée depuis 1924');
assert.deepEqual([age('1924-11-17', '2026-11-16'), age('1924-11-17', '2026-11-17')], [101, 102]);
assert.equal(periodesTexte([['1924-11-17', '1942-11-30'], ['1945-02-16', '']]), '1924-1942, puis depuis 1945');
assert.equal(casesHistoire(h).annee[2].valeur, 'Aucun');
assert.equal(casesHistoire(h).records.length, 3);
// Fermée et déplacée ; un déplacement d'avant la première mesure ne compte pas.
const p: PasseStation = { fin: '2010-06-30', lieux: [['1900-01-01', 40, 0], ['1910-01-01', 60, 800], ['1950-03-01', 42, 2340]], mesures: { temperature: [['1924-11-17', '2010-06-30']] } };
const f = calculerHistoire(fiche, p, rel, '2010-06-30')!;
assert.deepEqual([f.deplacements.length, pastilleHistoire(f), casesHistoire(f).annee[0].valeur, casesHistoire(f).annee[0].detail, casesHistoire(f).annee[2].detail], [1, '1924-2010', '85 ans', 'fermée en 2010', 'en 1950']);
assert.equal(sp(deplacementTexte(f.deplacements[0])), '1er mars 1950 : à 2,3 km de là, altitude 42 m');
// Quelques mesures, puis un arrêt de 29 ans : l'histoire commence à la reprise.
const l = calculerHistoire(fiche, passes['69029001'], rel, '2026-12-23')!;
assert.deepEqual([l.depuis, l.avant, l.mesures[1].periodes.length, l.deplacements.length, h.avant], ['1920-09-01', [1888, 1891], 1, 7, null]);
assert.equal(calculerHistoire(fiche, { ...p, mesures: {} }, rel, '2010-06-30'), null);
for (const x of [h, f, l]) {
  const t = [titreHistoire(x), sousTitreHistoire(x), sourceHistoire(x), texteHistoire(x), JSON.stringify(casesHistoire(x))].join('\n');
  assert.ok(!/undefined|NaN|null|[Dd]emain/.test(t), t);
}
// Étiquettes des records : jamais l'une sur l'autre, même toutes à la même date contre un bord.
for (const xs of [[10, 300, 310, 330], [330, 331, 332, 333], [0, 1, 2, 3], [50, 150, 250, 320]]) {
  const l = xs.map((x, i) => ({ x, w: 60 + i * 5 }));
  const p = rangerEpingles(l, 0, 340);
  p.forEach((a, i) => assert.ok(a.x >= 0 && a.x + l[i].w <= 340 && p.every((b, j) => j <= i || a.rang !== b.rang || a.x + l[i].w <= b.x || b.x + l[j].w <= a.x), String(xs)));
}
// Le fichier préparé : toutes les stations ont une mesure de température, des dates dans l'ordre.
assert.ok(Object.keys(passes).length > 1300);
for (const [id, s] of Object.entries(passes)) for (const l of Object.values(s.mesures)) for (let i = 0; i < l!.length; i++) assert.ok(/^\d{4}-\d\d-\d\d$/.test(l![i][0]) && (i === 0 || (l![i - 1][1] !== '' && l![i - 1][1] < l![i][0])), id);
console.log('Histoire d’une station : tout est bon');
