import assert from 'node:assert/strict';
import { ficheQuiz } from '../src/lib/carte-meteo/le66-quiz';
import { calculer66 } from '../src/lib/carte-meteo/le66-serveur';
import { classement, fiche66, lieu66, vent66, type Journee66, type Station66 } from '../src/lib/carte-meteo/le66';
import type { HourlyObs, ObsSnapshot } from '../src/lib/obs/types';

const st = (nom: string, x: Partial<Station66>): Station66 => ({ id: nom, ...lieu66(nom), alt: 300, tx: null, txH: null, tn: null, tnH: null, raf: null, rafH: null, rr: null, var24: null, t: null, ...x });
const jour = (stations: Station66[], x: Partial<Journee66> = {}): Journee66 => ({ jour: '2026-12-25', quand: 'hier', jusqua: '2026-12-25T23:00:00.000Z', complete: true, stations, contraste: null, direction: 310, heureVar: null, ...x });
const o = { n: 5, ecart: 'maxi' as const };

// Classement : ex æquo au même rang, mesure absente jamais comptée comme zéro.
const S = [st('EUS', { tx: 24.8, tn: 3.7, rr: 0 }), st('CERET', { tx: 23.1, tn: 5.8, rr: 0 }), st('VINCA', { tx: 23.1, tn: 3.8 }), st('CAIXAS', { tx: 22, tn: 11.3, raf: 79 }), st('PUIGMAL-NIVOSE', { tx: 7.1, tn: -3.6 })];
assert.deepEqual(classement(S, 'tx').map((x) => x.rang), [1, 2, 2, 4, 5]);
assert.equal(classement(S, 'raf').length, 1);
assert.equal(classement(S, 'tn')[0].s.nom, 'Puigmal');
assert.equal(classement(S, 'amplitude')[0].v, 21.1);
// Titres : la commune d'abord ; articles et fêtes.
const f = (sujet: Parameters<typeof fiche66>[1], j = jour(S)) => fiche66(j, sujet, o)!;
assert.equal(f('chaud').titre, 'Eus écrase tout le monde : 24,8°C à Noël !');
assert.equal(f('froid').titre, 'Le Puigmal grelotte : −3,6°C à Noël !');
assert.equal(f('vent').titre, 'La tramontane souffle fort à Caixas : 79 km/h');
assert.equal(f('vent', jour([st('PUIGMAL-NIVOSE', { raf: 130 })])).titre, 'La tramontane se déchaîne au Puigmal : 130 km/h');
assert.match(f('vent', jour(S, { direction: null })).titre, /^Le vent /);
assert.equal(f('pluie').titre, 'Pas une goutte dans le 66 !');
assert.equal(fiche66(jour([st('EUS', { tx: 20 })]), 'pluie', o), null, 'sans pluviomètre, on ne dit pas que c’est sec');
assert.equal(f('ecart').ecart!.v, 17.7);
assert.equal(f('chaud', jour([st('EUS', { tx: 20 }), st('CERET', { tx: 20 })])).titre, 'Céret et Eus à égalité : 20°C à Noël !');
assert.equal(fiche66(jour(S), 'reveil', o), null, 'le réveil ne vaut que pour la journée en cours');
for (const s of ['extremes', 'chaud', 'vent'] as const) assert.ok(!/\*|demain/i.test(f(s).texte + f(s).texteCa));
assert.ok(f('chaud', jour(S, { complete: false })).texte.includes('provisoires'));
assert.deepEqual([310, 0, 120, 230, null].map(vent66), ['tramontane', 'tramontane', 'marinade', 'vent', 'vent']);

// Calcul : une station à qui il manque des heures n'est pas classée, une valeur impossible est ignorée.
const H = 3600_000;
const debut = Date.parse('2026-12-24T23:00:00Z');
const serie = (n: number, t: (i: number) => number): HourlyObs[] => Array.from({ length: n }, (_, i) => ({ time: new Date(debut + (i + 1) * H).toISOString(), t: t(i), tx: t(i) + 0.5, tn: t(i) - 0.5, rr1: i === 3 ? 1.2 : 0, ff: 40, dd: 315 }));
const poste = (id: string, name: string) => ({ id, name, dept: '66', lat: 42.6, lon: 2.4, alt: 300, kind: 'principale' as const });
const snap: ObsSnapshot = {
  updatedAt: '2026-12-26T06:00:00Z', source: 'essai', errors: [], stations: [poste('a', 'EUS'), poste('b', 'CERET'), poste('c', 'VINCA')],
  obs: { a: [...serie(26, (i) => (i < 14 ? i : 28 - i))], b: serie(26, () => 5), c: serie(10, () => -9) },
  rafH: { a: Object.fromEntries(serie(26, () => 0).map((x, i) => [x.time, i === 9 ? 91.4 : 30])) },
};
const r = calculer66(snap, {}, 'hier')!;
assert.equal(r.jour, '2026-12-25');
assert.equal(r.complete, true);
assert.deepEqual(r.stations.map((s) => s.nom), ['Eus', 'Céret'], 'Vinça, dix heures seulement, est laissée de côté');
const eus = r.stations[0];
assert.deepEqual([eus.tx, eus.tn, eus.raf, eus.rr], [14.5, -0.5, 91, 1.2]);
assert.equal(r.stations[1].raf, null);
assert.equal(r.contraste!.v, 9);
assert.equal(r.direction, 315);
console.log('le66 : ok');

// Suite : périodes, championnat, records, duel, secteurs et altitudes.
import { championnat, entre, ficheBilan, ficheChampionnat, ficheDuel, ficheRecords, ficheVent, lireSeuils, nomAltitude, periode, preparerHisto, records66, type Histo66Brut } from '../src/lib/carte-meteo/le66-suite';
import { classementGroupes } from '../src/lib/carte-meteo/le66';
import { rafalesOfficielles } from '../src/lib/carte-meteo/le66-serveur';
const N = 34;
const plein = (v: number | null) => Array.from({ length: N }, () => v);
const avecV = (v: number | null, x: Record<number, number | null>) => plein(v).map((y, i) => (i in x ? x[i] : y));
const brute = (nom: string, alt: number, x: object) => ({ nom, lat: 42.6, lon: 2.5, alt, tx: plein(null), tn: plein(null), rr: plein(null), raf: plein(null), dir: plein(null), ok: { tx: '1'.repeat(N), tn: '1'.repeat(N), rr: '1'.repeat(N), raf: '1'.repeat(N) }, records: {}, ...x });
const mois = (l: [number, string][]) => Array.from({ length: 12 }, () => l);
const top: [number, string][] = [[24.5, '1994-12-11'], [23.4, '1998-12-13'], [23, '2001-12-01']];
const hb: Histo66Brut = { maj: '', debut: '2026-11-22', fin: '2026-12-25', controle: '2026-12-24', seuils: [50, 70, 90, 100, 120, 140], heure0: '2026-12-24T23:00:00+00:00', stations: {
  a: brute('EUS', 321, { tx: avecV(15, { 33: 24.8, 30: 24.6 }), tn: avecV(2, { 33: null }), rr: plein(0), records: { tx: { depuis: 1995, annees: 32, tous: [[41, '2019-06-28']], mois: mois(top) } }, ok: { tx: '1'.repeat(N - 1) + '0', tn: '1'.repeat(N), rr: '1'.repeat(N), raf: '1'.repeat(N) } }),
  b: brute('CAIXAS', 347, { tx: avecV(15, { 33: 22 }), tn: plein(3), rr: avecV(0, { 5: 12 }), raf: avecV(60, { 33: 90, 29: 139.3 }), dir: plein(310), heures: plein(1).map(() => [10, 5, 1, 0, 0, 0]), h: Array.from({ length: 24 }, (_, i) => [i === 10 ? 90 : 40, 310] as [number, number]) }),
  c: brute('PUIGMAL-NIVOSE', 2461, { tx: plein(1), tn: plein(-8), raf: avecV(80, { 33: null }), dir: plein(300) }),
} };
const h66 = preparerHisto(hb);
const p7 = periode(h66, '7j')!;
assert.deepEqual([p7.jours, p7.texte], [7, 'du 19 au 25 décembre']);
assert.equal(periode(h66, 'semaine')!.texte, 'du 14 au 20 décembre', 'le vendredi, la dernière semaine complète finit dimanche');
assert.equal(periode(h66, 'moispasse'), null, 'novembre n’est pas couvert en entier');
assert.deepEqual(entre('2026-12-29', '2027-01-04')[0], 'du 29 décembre 2026 au 4 janvier 2027');
const ch = championnat(h66.stations, p7, 'chaleur');
assert.deepEqual([ch.journees, ch.classes.map((x) => [x.s.nom, x.points])], [7, [['Eus', 7], ['Caixas', 5]]], 'ex æquo : un point chacun');
assert.equal(championnat(h66.stations, p7, 'pluie').classes.length, 0, 'aucun point sans pluie');
assert.equal(championnat(h66.stations, p7, 'vent').journees, 6, 'une station manquante sur deux : journée non comptée');
assert.match(ficheChampionnat(h66.stations, p7, 'chaleur', 5)!.titre, /^Championnat de la chaleur : Eus en tête avec 7 points$/);
const re = records66(h66, h66.stations, p7);
assert.deepEqual(re.map((x) => [x.s.nom, x.v, x.statut, x.absolu, x.avant[0]]), [['Eus', 24.8, 'potentiel', false, 24.5]]);
assert.match(ficheRecords(h66, h66.stations, p7, 5, true)!.titre, /^Record possible à Eus : 24,8°C, à vérifier$/);
const contr = preparerHisto({ ...hb, stations: { ...hb.stations, a: { ...hb.stations.a, ok: { ...hb.stations.a.ok, tx: '1'.repeat(N) } } } });
assert.match(ficheRecords(contr, contr.stations, p7, 5, true)!.titre, /^Record de décembre battu à Eus : 24,8°C$/);
const fv = ficheVent(h66, h66.stations, p7, { n: 5, vue: 'classement', station: '' })!;
assert.equal(fv.titre, 'La tramontane jusqu’à 139 km/h à Caixas');
assert.equal(fv.lignes![0].nom, 'Puigmal');
const fh = ficheVent(h66, h66.stations, periode(h66, '1j')!, { n: 5, vue: 'heures', station: 'b' })!;
assert.equal(fh.courbe!.points.length, 23, 'la première heure appartient à la veille');
assert.deepEqual(fh.compteurs!.map((x) => x.valeur), ['10 h', '5 h', '1 h', '0 h', '0 h', '0 h']);
const fb = ficheBilan(h66, h66.stations, p7)!;
assert.equal(fb.titre, 'Bilan de la semaine : de −8°C à 24,8°C dans le 66');
assert.equal(fb.cases!.length % 2, 0);
const jd = jour([{ ...st('EUS', { tx: 24.8, tn: 3.7, rr: 0 }), id: 'a' }, { ...st('CAIXAS', { tx: 22, tn: 11.3, raf: 79, rr: 0 }), id: 'b' }]);
assert.equal(ficheDuel(jd, 'a', 'b', 'tx', 'soir')!.titre, 'Duel catalan : Eus bat Caixas, 24,8°C contre 22°C');
assert.equal(ficheDuel(jd, 'a', 'b', 'raf', 'soir')!.duel!.gagnant, '', 'pas de vainqueur sans les deux mesures');
assert.equal(ficheDuel(jd, 'a', 'b', 'rr', 'soir')!.duel!.gagnant, '=');
assert.equal(ficheDuel(jd, 'a', 'a', 'tx', 'soir'), null);
for (const x of [fv, fh, fb, ficheDuel(jd, 'a', 'b', 'tx', 'matin')!, ficheDuel(jd, 'a', 'b', 'tx', 'soir')!]) assert.ok(!/\*|demain|undefined|NaN/i.test(x.titre + x.sous + x.texte + x.texteCa));
assert.deepEqual(classementGroupes(S, 'tx', (s) => s.secteur).map((x) => x.groupe), ['Conflent', 'Vallespir', 'Aspres', 'Haute montagne']);
assert.deepEqual([nomAltitude(199, [200, 500]).replace(/\s/g, ' '), nomAltitude(200, [200, 500]).replace(/\s/g, ' '), nomAltitude(500, [200, 500]).replace(/\s/g, ' ')], ['0 à 199 m', '200 à 499 m', '500 m et plus']);
assert.deepEqual([lireSeuils('800, 200 200'), lireSeuils('abc')], [[200, 800], [200, 500, 1000, 1500]]);
const of5 = { ...hb, stations: Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((k) => [k, hb.stations.b])) };
const jo = rafalesOfficielles(jour(['a', 'b', 'c', 'd', 'e', 'z'].map((id) => ({ ...st('CAIXAS', { raf: 79 }), id }))), of5);
assert.deepEqual([jo.officielles, jo.stations[0].raf, jo.stations[5].raf, jo.stations[0].rafH], [true, 90, null, '2026-12-25T09:00:00.000Z']);
// Quiz : mêmes choix à la question et à la réponse, une seule bonne réponse, chiffres justes.
const lieuxQ = ['EUS', 'CERET', 'VINCA', 'CAIXAS', 'PERPIGNAN', 'TORREILLES'];
const hq = preparerHisto({ ...hb, stations: Object.fromEntries(lieuxQ.map((nom, k) => [nom === 'PERPIGNAN' ? '66136001' : `q${k}`, brute(nom, 100, { tx: plein(20 + k), tn: plein(3 - k), rr: plein(1 + k), raf: plein(60 + k) })])) });
const pq = periode(hq, 'mois')!;
const [fq, rq] = (['question', 'reponse'] as const).map((m) => ficheQuiz(hq, pq, m)!);
assert.equal(fq.quiz!.questions.length, 4);
assert.deepEqual(fq.quiz!.questions, rq.quiz!.questions);
const bonnes = fq.quiz!.questions.map((x) => x.choix[x.bonne]);
assert.deepEqual(bonnes, ['Torreilles', '−2°C', '65 km/h', 'Torreilles']);
for (const x of fq.quiz!.questions) assert.equal(new Set(x.choix).size, 3);
assert.ok(!fq.texte.includes('✅') && rq.texte.includes('✅ ') && rq.quiz!.revele);
assert.match(fq.titre, /^Le quiz du 66 : avez-vous suivi la météo de décembre \?$/);
const pers = ficheQuiz(hq, pq, 'reponse', { q: 'Quelle tempête ?', choix: ['Un', 'Deux', 'Trois'], bonne: 1, detail: 'en mars' })!;
assert.deepEqual([pers.quiz!.questions.length, pers.quiz!.questions[3].q, pers.texte.includes('✅ B. Deux (en mars)')], [4, 'Quelle tempête ?', true]);
assert.equal(ficheQuiz(hq, pq, 'question', { q: 'Vide ?', choix: ['', '', ''], bonne: 0, detail: '' })!.quiz!.questions[3].q, fq.quiz!.questions[3].q);
for (const x of [fq, rq, pers]) assert.ok(!/\*|demain|undefined|NaN|null/i.test(x.titre + x.sous + x.texte + x.texteCa));
console.log('le66, suite : ok');
