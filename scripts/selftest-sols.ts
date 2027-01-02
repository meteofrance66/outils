// Sécheresse des sols (Actu, Studio Presse) : place parmi les années, normale, 29 février, zone, textes, contrôle, couleurs.
// npx tsx --conditions=react-server scripts/selftest-sols.ts
import assert from 'node:assert/strict';
import { bilanSols, classeSols, CLASSES_SOLS, dateSols, ecartSols, ecrireSols, humidite, jourSols, partsSols, phraseRang, place, propositionsSols, resumeClassesSols, solsSecs, valeurSols, verifierSols, type BilanSols, type RapportSols } from '../src/lib/carte-meteo/sols';
import { comparer, placeNormale } from '../src/lib/carte-meteo/depot-sim';
import { completerBissextile } from '../src/lib/carte-meteo/sols-sim';
import { PALETTES_SOLS } from '../src/lib/carte-meteo/palettes-affiche';
import { contraste } from '../src/lib/carte-meteo/affiche-controle';
import { HABILLAGES } from '../src/lib/carte-meteo/affiche-style';
import type { ReleveTemperature } from '../src/lib/carte-meteo/obs-temperature';

assert.deepEqual([humidite(-40), humidite(312), humidite(1086)], [0, 31, 109]);
assert.deepEqual([ecartSols(312, 670), ecartSols(-20, 200), ecartSols(50, 99)], [-53, -100, null]);

// Trois mailles, 68 années (1959-2026) : la maille 0 monte d'année en année, la maille 1 descend, la maille 2 ne change jamais.
const [n, premiere, annees] = [3, 1959, 68];
const v = new Int16Array(n * annees);
for (let a = 0; a < annees; a++) v.set([200 + a * 10, 900 - a * 10, 500], a * n);
const c = comparer(v, n, premiere, 2026, ['66', '66 11', '11']);
assert.deepEqual([c.annees, c.rang], [68, 67]);
assert.deepEqual(c.mailles.valeur, [870, 230, 500]);
// Moyenne 1991-2020 : années 32 à 61, milieu 46,5.
assert.deepEqual(c.mailles.normale, [665, 435, 500]);
assert.deepEqual([c.mailles.bas, c.mailles.hauts], [[67, 0, 67], [0, 67, 67]]);
assert.deepEqual(c.groupes.map((g) => [g.deps, g.n, g.moyennes[0], g.moyennes[67]]), [['66', 1, 200, 870], ['66 11', 1, 900, 230], ['11', 1, 500, 500]]);
assert.throws(() => comparer(v, n, premiere, 2027, ['66', '66 11', '11']));

// Place : record sec, record humide, et rien de remarquable quand toutes les années se valent.
const { valeur, normale, bas: secs, hauts: humides } = c.mailles;
const m = { x: [0, 80, 160], y: [0, 0, 0], deps: ['66', '66 11', '11'], valeur, normale, secs, humides };
const p = [0, 1, 2].map((i) => valeurSols('rarete', m, i, 68)!);
assert.deepEqual(p.map((x) => ecrireSols('rarete', x, 68)), [['record', 'humide'], ['record', 'sec'], ['habituel', '']]);
assert.deepEqual([[1, 66], [2, 65], [12, 55], [20, 47], [55, 12], [64, 3]].map(([s, h]) => ecrireSols('rarete', place(s, h, 68), 68).join(' ')), ['2e plus sec', '3e plus sec', '13e plus sec', 'habituel ', '13e plus humide', '4e plus humide']);
assert.deepEqual([ecrireSols('humidite', 31, 68), ecrireSols('ecart', -53, 68), ecrireSols('ecart', 12, 68)], [['31', '%'], ['−53', '%'], ['+12', '%']]);
// Chaque rang de 1 à 13 se relit dans la valeur, des deux côtés, pour 60 à 90 années.
for (let ans = 60; ans <= 90; ans++) for (let r = 2; r <= ans / 5; r++) {
  assert.equal(ecrireSols('rarete', place(r - 1, ans - r, ans), ans).join(' '), `${r}e plus sec`);
  assert.equal(ecrireSols('rarete', place(ans - r, r - 1, ans), ans).join(' '), `${r}e plus humide`);
}

// 29 février : les années ordinaires prennent leur 28 février.
const complet = completerBissextile(new Int16Array([-32768, -32768, 5, 6]), new Int16Array([1, 2, 3, 4]), 2);
assert.deepEqual([...complet], [1, 2, 5, 6]);

// Zone : moyenne des mailles qui touchent le département ; place de cette moyenne parmi les années.
const rapport: RapportSols = { jour: '2026-12-22', min: '1959-01-01', max: '2026-12-22', premiere, annees: 68, rang: 67, groupes: c.groupes, mailles: m };
assert.equal(bilanSols(rapport, new Set(['75'])), null);
const b11 = bilanSols(rapport, new Set(['11']))!;
assert.deepEqual([b11.valeur, b11.normale, b11.rangSec, b11.rangHumide, b11.sens, b11.rares, b11.records], [37, 47, 1, 68, 'sec', 50, 50]);
const b66 = bilanSols(rapport, new Set(['66']))!;
assert.deepEqual([b66.valeur, b66.rangSec, b66.rangHumide], [55, 68, 68]);
assert.equal(phraseRang(b66, rapport), '');
assert.equal(phraseRang({ ...b11, rangSec: 4 }, rapport), '4e année la plus sèche à cette date depuis 1959');
assert.equal(phraseRang(b11, rapport), 'année la plus sèche à cette date depuis 1959');
assert.equal(phraseRang({ ...b11, rangSec: 60, rangHumide: 2 }, rapport), '2e année la plus humide à cette date depuis 1959');

assert.deepEqual([jourSols('2026-12-22'), jourSols('2027-01-01'), dateSols('2026-12-22')], ['mardi 22 décembre 2026', 'vendredi 1er janvier 2027', '22 DÉC. 2026']);
const lieu = (nom: string, dep: string, val: number): ReleveTemperature => ({ id: `${dep}-${nom}`, nom, dep, lat: 42.7, lon: 2.9, alt: null, v: val, h: null, exacte: false });
const po = { valeur: 31, normale: 67, ecart: -54, rangSec: 4, rangHumide: 65, sens: 'sec' as const, rares: 62, records: 12 };
const villes = [lieu('Perpignan', '66', 29), lieu('Mont-Louis', '66', 58)];
const t = propositionsSols(rapport, 'humidite', po, villes, 'sur les Pyrénées-Orientales', false)!.observees;
assert.equal(t.titre, 'Sols très secs pour la saison dans les Pyrénées-Orientales\nHumidité moyenne : [31 %] (normale : 67 %)\nDe [29 %] à Perpignan à [58 %] à Mont-Louis');
assert.equal(t.sous, 'Le 22 décembre 2026 : 4e année la plus sèche à cette date depuis 1959');
const te = propositionsSols(rapport, 'ecart', { ...po, rangSec: 30, rangHumide: 39, ecart: 4 }, villes, 'en France', true)!.observees;
assert.match(te.titre, /^Humidité des sols proche de la normale\nEn moyenne : \[\+4 %\], 31 % d’humidité au lieu de 67 %\n/);
assert.equal(te.sous, 'Le 22 décembre 2026, comparé à la même date depuis 1959');
// Extrêmes : avec les départements s'ils tiennent sur une ligne, sinon sans.
const extremes = (a: ReleveTemperature, b: ReleveTemperature) => propositionsSols(rapport, 'humidite', po, [a, b], 'en Occitanie', true)!.observees.titre.split('\n').slice(2);
assert.deepEqual(extremes(lieu('Nice', '06', 27), lieu('Auch', '32', 112)), ['De [27 %] à Nice (Alpes-Maritimes) à [112 %] à Auch (Gers)']);
assert.deepEqual(extremes(lieu('Argelès-sur-Mer', '66', 17), lieu('Decazeville', '12', 110)), ['De [17 %] à Argelès-sur-Mer à [110 %] à Decazeville']);
const tr = propositionsSols(rapport, 'rarete', { ...po, rangSec: 1 }, villes, 'en France', true)!.observees;
assert.equal(tr.titre, 'Sols jamais aussi secs à cette date\n[62 %] du territoire très sec (1 an sur 10 au plus)\nDont [12 %] jamais aussi sec à cette date');
assert.equal(propositionsSols(rapport, 'humidite', null, villes, 'en France', true), null);
assert.ok(![t, te, tr].some((x) => /demain/i.test(`${x.titre} ${x.sous}`)));

// Une ligne de titre tient sur une ligne en 9:16 (54 lettres au plus), même avec les plus grands nombres.
for (const vue of ['humidite', 'ecart', 'rarete'] as const) {
  const grands = { ...po, valeur: 108, normale: 104, ecart: -100, rares: 100, records: 100, sens: 'humide' as const };
  const long = propositionsSols(rapport, vue, grands, [lieu('Argelès-sur-Mer', '66', -100), lieu('Decazeville', '12', 110)], 'en Occitanie', true)!.observees.titre;
  for (const ligne of long.split('\n').slice(1)) assert.ok(ligne.replace(/[[\]]/g, '').length <= 54, ligne);
}

// Contrôle : 30 points de rigueur, 15 d'édition ; un chiffre faux dans le titre bloque, sauf titre écrit à la main.
const grand = { ...rapport, mailles: { ...m, x: Array(9892).fill(0) } };
const humide = { ...po, rangSec: 61, rangHumide: 8, ecart: 14, sens: 'humide' as const };
const th = propositionsSols(rapport, 'rarete', humide, villes, 'en Provence-Alpes-Côte d’Azur', true)!.observees;
assert.equal(th.sous, 'Le 22 décembre 2026 : 8e année la plus humide à cette date depuis 1959');
for (const [vue, textes] of [['humidite', t], ['rarete', tr], ['rarete', th]] as const) {
  const controle = (titre: string, saisi = false) => verifierSols({ rapport: grand, vue, bilan: po, titre, sous: textes.sous, pied: 'Source : Météo-France', saisi, maintenant: Date.parse('2026-12-24T10:00:00Z') });
  const r = controle(textes.titre);
  assert.deepEqual(r.filter((x) => x.obtenus < x.points).map((x) => x.libelle), []);
  assert.deepEqual(['meteo', 'editorial'].map((k) => r.filter((x) => x.categorie === k).reduce((s, x) => s + x.points, 0)), [30, 15]);
  assert.ok(controle('Sols secs').some((x) => x.bloque) && !controle('Sols secs', true).some((x) => x.bloque));
}

// Couleurs : sec en rouge, humide en bleu, texte lisible sur chaque classe ; un repère écrit par classe pour la rareté.
const encre = [1, 3, 5].map((i) => parseInt(HABILLAGES.journal.encreSurClair.slice(i, i + 2), 16));
for (const [vue, essais] of [['humidite', [5, 15, 25, 35, 45, 55, 65, 75, 85, 95, 120]], ['ecart', [-80, -50, -30, -15, 0, 15, 30, 50, 80]], ['rarete', [0.7, 3, 8, 15, 50, 85, 92, 97, 99.3]], ['classes', [1, 7, 15, 50, 85, 93, 99]]] as const) {
  const pal = PALETTES_SOLS[vue];
  assert.equal(new Set(essais.map((x) => pal.rvb(x).join())).size, essais.length, vue);
  for (const x of essais) assert.ok(Math.max(contraste([255, 255, 255], pal.rvb(x)), contraste(encre, pal.rvb(x))) >= 4.5, `contraste ${vue} ${x}`);
  const rouge = (x: number) => { const [r, , b] = pal.rvb(x); return r - b; };
  assert.ok(rouge(essais[1]) > 80 && rouge(essais[essais.length - 1]) < -40);
}
assert.equal(PALETTES_SOLS.rarete.reperes.length, 9);
assert.deepEqual(PALETTES_SOLS.rarete.rvb(place(0, 67, 68)), PALETTES_SOLS.rarete.rvb(0));
assert.notDeepEqual(PALETTES_SOLS.rarete.rvb(place(1, 66, 68)), PALETTES_SOLS.rarete.rvb(0));
// Classes de Météo-France : place du jour parmi les 30 années 1991-2020 (sans l'année de la carte si elle en fait partie).
const ref = placeNormale(v, n, premiere, 2026);
assert.deepEqual([ref.debut, ref.fin, ref.annees, ref.bas, ref.hauts], [1991, 2020, 30, [30, 0, 30], [0, 30, 30]]);
assert.equal(placeNormale(v, n, premiere, 2000).annees, 29);
assert.throws(() => placeNormale(v, n, premiere, 2027));
// La plus sèche des 30 années : une sur 25 au moins ; 2e ou 3e : une sur 10 ; 4e à 6e : une sur 5 ; 7e : normale. De même côté humide.
assert.deepEqual([0, 1, 2, 3, 5, 6, 15].map((k) => classeSols(place(k, 30 - k, 31))), [0, 1, 1, 2, 2, 3, 3]);
assert.deepEqual([0, 1, 2, 3, 5, 6].map((k) => classeSols(place(30 - k, k, 31))), [6, 5, 5, 4, 4, 3]);
assert.deepEqual([0, 1, 2, 5, 6].map((k) => classeSols(place(k, 29 - k, 30))), [0, 1, 1, 2, 3]);
assert.deepEqual([classeSols(4), classeSols(4.01), classeSols(10), classeSols(20), classeSols(20.01), classeSols(50), classeSols(80), classeSols(79.99), classeSols(96)], [0, 1, 1, 2, 3, 3, 4, 3, 6]);
assert.equal(CLASSES_SOLS.length, 7);
const mn = { ...m, secsNormale: ref.bas, humidesNormale: ref.hauts };
const pn = [0, 1, 2].map((i) => valeurSols('classes', mn, i, 68, 30)!);
assert.deepEqual(pn.map((x) => ecrireSols('classes', x, 68)), [['1/25', 'humide'], ['1/25', 'sec'], ['normal', '']]);
assert.deepEqual([ecrireSols('classes', place(1, 29, 31), 68), ecrireSols('classes', place(25, 5, 31), 68)], [['1/10', 'sec'], ['1/5', 'humide']]);
// Réponse plus ancienne (sans la place parmi la normale) : carrés gris, pas de classes.
assert.equal(valeurSols('classes', m, 0, 68, 30), null);
assert.equal(valeurSols('classes', mn, 0, 68), null);

// Parts de la zone dans chaque classe ; côté mis en avant, parts sous 20 % : proche de la normale.
const rn: RapportSols = { ...rapport, mailles: mn, periodeNormale: { debut: 1991, fin: 2020, annees: 30 } };
assert.deepEqual(bilanSols(rn, new Set(['11']))!.classes, [50, 0, 0, 50, 0, 0, 0]);
assert.deepEqual(bilanSols(rn, new Set(['66']))!.classes, [50, 0, 0, 0, 0, 0, 50]);
assert.equal(bilanSols(rapport, new Set(['11']))!.classes, null);
const avec = (classes: number[]): BilanSols => ({ ...po, classes });
const sec = avec([4.2, 10.1, 21.4, 62.2, 1.6, 0.5, 0]);
assert.deepEqual([partsSols(sec)!.sens, partsSols(sec)!.chiffre], ['sec', '35,7 %']);
assert.deepEqual([partsSols(avec([1, 2, 5, 80, 8, 3, 1]))!.sens, partsSols(avec([0, 0, 1, 40, 30, 20, 9]))!.sens], ['normale', 'humide']);
assert.equal(partsSols(po), null);
const titreClasses = (b: BilanSols, lieuZone = 'en France', r: RapportSols = rn) => propositionsSols(r, 'classes', b, villes, lieuZone, true)?.observees;
const tc = titreClasses(sec)!;
assert.equal(tc.titre, '[35,7 %] des sols plus secs que la normale\nDont [4,2 %] exceptionnellement secs (1 an sur 25)\nPlus humides que la normale : 2,1 %');
assert.equal(tc.sous, 'Le 22 décembre 2026, comparé à la même date de 1991 à 2020');
assert.equal(titreClasses(avec([0, 0, 1, 40, 30, 20, 9]))!.titre, '[59 %] des sols plus humides que la normale\nDont [9 %] exceptionnellement humides (1 an sur 25)\nPlus secs que la normale : 1 %');
assert.equal(propositionsSols(rn, 'classes', avec([0, 3.3, 20, 76.7, 0, 0, 0]), villes, 'sur les Pyrénées-Orientales', false)!.observees.titre, '[23,3 %] des sols plus secs que la normale dans les Pyrénées-Orientales\nDont [3,3 %] inhabituellement secs (1 an sur 10)');
assert.equal(titreClasses(avec([1, 2, 5, 80, 8, 3, 1]))!.titre, 'Humidité des sols proche de la normale\nSur [80 %] du territoire\nPlus secs : 8 %, plus humides : 12 %');
assert.equal(propositionsSols(rn, 'classes', po, villes, 'en France', true), null);
assert.equal(titreClasses(sec, 'en France', rapport), undefined);
assert.equal(resumeClassesSols(sec), '35,7 % du territoire plus sec que la normale (classes de Météo-France), 2,1 % plus humide');
assert.equal(resumeClassesSols(po), '');
assert.deepEqual([solsSecs('classes', sec), solsSecs('classes', avec([0, 0, 1, 40, 30, 20, 9])), solsSecs('rarete', avec([0, 0, 1, 40, 30, 20, 9])), solsSecs('classes', null)], [true, false, true, true]);
for (const classes of [[100, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 100], [0, 0, 100, 0, 0, 0, 0], [5, 5, 5, 70, 5, 5, 5], [33.3, 33.3, 0, 0, 0, 0, 33.4]]) {
  for (const ligne of titreClasses(avec(classes), 'en Occitanie')!.titre.split('\n').slice(1)) assert.ok(ligne.replace(/[[\]]/g, '').length <= 54, ligne);
}
const controleClasses = (titre: string) => verifierSols({ rapport: { ...grand, periodeNormale: rn.periodeNormale }, vue: 'classes', bilan: sec, titre, sous: tc.sous, pied: 'Source : Météo-France', saisi: false, maintenant: Date.parse('2026-12-24T10:00:00Z') });
assert.deepEqual(controleClasses(tc.titre).filter((x) => x.obtenus < x.points).map((x) => x.libelle), []);
assert.ok(controleClasses('[34,7 %] des sols plus secs que la normale').some((x) => x.bloque));

// Couleurs des classes : celles de `classeSols`, partout entre 0 et 100.
const pc = PALETTES_SOLS.classes;
const teintes = [1, 7, 15, 50, 85, 93, 99].map((x) => pc.rvb(x).join());
assert.equal(new Set(teintes).size, 7);
for (let x = 0; x <= 100; x += 0.05) assert.equal(pc.rvb(x).join(), teintes[classeSols(x)], `couleur ${x}`);
assert.deepEqual(pc.reperes.map((r) => r.texte), ['1/25', '1/10', '1/5', 'normale', '1/5', '1/10', '1/25']);
console.log('✓ sécheresse des sols');
