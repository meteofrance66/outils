import assert from 'node:assert/strict';
import { lirePrecipitations } from '../src/lib/precipitations/donnees';
import { donneesPluie, mm } from '../src/lib/precipitations/themes';
import { texteValeur } from '../src/lib/temperatures/themes';

/** Lieu fictif de 1959 à 2026 : valeurs simples, 2026 incomplète (jusqu'au 21 décembre). */
const A0 = 1959;
const N = 2026 - A0 + 1;
const serie = <T,>(f: (a: number) => T): T[] => Array.from({ length: N }, (_, i) => f(A0 + i));
// Fichier tel qu'écrit par precipitations.py : dixièmes de mm, millièmes.
const brut = {
  rr: serie((a) => (a === 1996 ? 12345 : a === 1985 ? 4000 : a === 2026 ? 3000 : a <= 1990 ? 8000 : 7000)),
  etp: serie(() => 9000),
  j1: serie(() => 110),
  j20: serie((a) => (a === 1992 || a === 1999 ? 12 : 8)),
  j50: serie((a) => (a === 1999 ? 4 : a === 1992 ? 2 : 0)),
  j100: serie(() => 0),
  rx: serie((a) => (a === 1992 ? [2874, 270] : [600, 300]) as [number, number]),
  sec: serie((a) => (a === 1976 ? [45, 190] : [20, 200]) as [number, number]),
  swi: serie(() => 600),
  ss: serie((a) => (a === 2022 ? 150 : a === 1976 ? 140 : a <= 1990 ? 20 : 50)),
  ssl: serie((a) => (a === 2022 ? 90 : 10)),
};
const lieu = lirePrecipitations(brut);
const ville = { nom: 'Perpignan', dep: '66' };
const FIN = '2026-12-21';

// --- Lecture : unités -----------------------------------------------------------------------------------------------------------
assert.equal(lieu.rr[1996 - A0], 1234.5, 'dixièmes de mm en mm');
assert.deepEqual(lieu.rx[1992 - A0], { valeur: 287.4, jour: 270 });
assert.equal(lieu.swi[0], 0.6, 'millièmes en fraction');
assert.deepEqual(lirePrecipitations({ ...brut, sec: serie(() => [0, 0] as [number, number]) }).sec[0], null, 'aucun jour sec : pas de période');

// --- Pluie de l'année ------------------------------------------------------------------------------------------------------------
const cumul = donneesPluie('cumul', lieu, ville, A0, FIN, '1991-2020');
assert.equal(cumul.partielle, true);
assert.equal(cumul.titre, '{LA PLUIE} À PERPIGNAN');
assert.deepEqual(cumul.bilan, ['1961-1990 : 787 mm par an', '2016-2025 : 700 mm par an'], 'moyennes des années complètes ; 2026 en est exclue');
assert.equal(cumul.fiches[0].annee, 1996);
assert.equal(cumul.fiches[0].lignes[2], `${mm(1234.5)} de pluie dans l’année`);
const seche = cumul.fiches.find((f) => f.lignes[0] === 'ANNÉE LA PLUS SÈCHE')!;
assert.equal(seche.annee, 1985, '2026, incomplète, n’est pas l’année la plus sèche');
assert.equal(seche.froid, false);
assert.equal(cumul.question, 'Il pleut [moins qu’avant] chez vous ?', '700 mm contre 787 mm : 11 % de moins');
assert.ok(cumul.sources.includes('2026 : jusqu’au 21/12.'));
assert.equal(mm(1234.5).replace(/\s/g, ' '), '1 235 mm');
assert.equal(mm(287.44, 1), '287,4 mm');

// --- Fortes pluies : les jours à 50 mm départagent ------------------------------------------------------------------------------
const fortes = donneesPluie('fortes', lieu, ville, A0, FIN, '1991-2020');
assert.deepEqual(fortes.fiches.slice(0, 2).map((f) => f.annee), [1999, 1992]);
assert.equal(fortes.fiches[0].lignes[2], '12 jours à 20 mm ou plus, dont 4 à 50 mm ou plus');
assert.equal(fortes.bilan[0], '1961-1990 : 8,0 jours par an');

// --- Jour le plus arrosé : date et décimale ---------------------------------------------------------------------------------------
const record = donneesPluie('record', lieu, ville, A0, FIN, '1991-2020');
assert.equal(record.fiches[0].lignes[1], '26 septembre 1992');
assert.equal(record.fiches[0].lignes[2], '287,4 mm en une journée');
assert.equal(record.question, 'Où étiez-vous le {26 septembre 1992} ?');
assert.equal(texteValeur(record.panneaux[0], 287.4), '287,4', 'le compteur garde la décimale');
assert.equal(record.panneaux[0].dates?.[1992 - A0], '26 septembre');

// --- Jours sans pluie : période en clair -------------------------------------------------------------------------------------------
const sec = donneesPluie('sec', lieu, ville, A0, FIN, '1991-2020');
assert.equal(sec.fiches[0].annee, 1976);
assert.equal(sec.fiches[0].lignes[2], '45 jours de suite, du 25 mai au 8 juillet 1976');
assert.equal(sec.froid, false);

// --- Sécheresse des sols --------------------------------------------------------------------------------------------------------
const sols = donneesPluie('sols', lieu, ville, A0, FIN, '1991-2020');
assert.deepEqual(sols.fiches.map((f) => f.annee).slice(0, 2), [2022, 1976]);
assert.equal(sols.fiches[0].lignes[2], '150 jours de sols très secs, dont 90 de suite');
assert.deepEqual(sols.bilan, ['1961-1990 : 24,0 jours par an', '2016-2025 : 60,0 jours par an']);
assert.equal(sols.question, 'Vous souvenez-vous de la sécheresse de [2022] ?');

console.log('selftest-precipitations : ok');
