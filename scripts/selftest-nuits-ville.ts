// Nuits tropicales d'une ville (Actu, Studio Presse) : comptage, normale, rang, séries, textes. npx tsx scripts/selftest-nuits-ville.ts
import assert from 'node:assert/strict';
import { calculerNuits, casesNuits, pastilleNuits, rangNuits, sourceNuits, sousTitreNuits, texteNuits, titreNuits } from '../src/lib/carte-meteo/nuits-ville';
import { caseDuJour } from '../src/lib/carte-meteo/pluie-manque';

const sp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
const c = (jour: string) => caseDuJour(`2024-${jour}`) % 366;
/** 10°C toute l'année, 21°C sur les cases données ; coupée après `fin`. */
const annee = (a: number, chaudes: [string, string][], fin = 365) =>
  Array.from({ length: 366 }, (_, i) => (i > fin || (i === 59 && a % 4) ? null : chaudes.some(([x, y]) => i >= c(x) && i <= c(y)) ? 210 : 100));
const tn = new Map<number, (number | null)[]>();
for (let a = 1980; a <= 2026; a++) tn.set(a, annee(a, [['07-01', '07-10']]));
tn.set(2003, annee(2003, [['07-01', '07-31']]));
tn.set(1995, Array(366).fill(null).map((_, i) => (i < 200 ? 100 : null)));
tn.set(2026, annee(2026, [['06-20', '06-21'], ['07-01', '07-12'], ['09-05', '09-05']], c('12-23')));
tn.get(2026)![c('07-04')] = 256;
tn.get(2026)![c('07-20')] = 200;
tn.get(2026)![c('07-21')] = 199;
const S = { id: '66136001', nom: 'Perpignan', dep: '66', alt: 42 };
const n = calculerNuits(S, tn, null)!;
assert.deepEqual([n.annee, n.enCours, n.au, n.nuits, n.rang, n.sur, n.egales], [2026, true, '2026-12-23', 16, 2, 46, 1], '20,0°C compte, 19,9°C non ; 1995 écartée');
assert.ok(Math.abs(n.normale - (28 * 10 + 31) / 29) < 1e-9);
assert.deepEqual([n.premiere, n.derniere, n.serie, n.chaude], ['2026-06-20', '2026-09-05', { nuits: 12, du: '2026-07-01', au: '2026-07-12' }, { v: 25.6, jour: '2026-07-04' }]);
assert.deepEqual(n.mois.filter((m) => m.nuits).map((m) => [m.mois, m.nuits]), [[5, 2], [6, 13], [8, 1]]);
assert.equal(n.mois.reduce((s, m) => s + m.nuits, 0), n.nuits);
assert.deepEqual([n.autreRecord, n.classement[0], n.barres[1995 - n.debut]], [{ annee: 2003, nuits: 31 }, { annee: 2003, nuits: 31 }, null]);
assert.ok(!n.annees.includes(1995));
assert.equal(sp(titreNuits(n)), 'Perpignan :\n16 nuits tropicales en 2026');
assert.equal(sp(sousTitreNuits(n)), 'Nuits à 20°C ou plus : 11 en moyenne à cette date');
assert.equal(pastilleNuits(n), 'AU 23 DÉCEMBRE 2026');
assert.deepEqual([casesNuits(n).annee.length, casesNuits(n).jours.length, casesNuits(n).records.length, rangNuits(n)], [4, 4, 3, '2e année']);

// En été, tout s'arrête à la même date : 5 nuits au 5 juillet partout (1995, encore complète, n'en a aucune) ; au printemps, l'année d'avant s'affiche.
const ete = new Map(tn).set(2026, annee(2026, [['07-01', '07-10']], c('07-05')));
const e = calculerNuits(S, ete, null)!;
assert.deepEqual([e.nuits, Math.round(e.normale * 30), rangNuits(e), casesNuits(e).jours.length], [5, 29 * 5, 'Record égalé', 2]);
assert.equal(calculerNuits(S, new Map(tn).set(2026, annee(2026, [], c('03-05'))), null)!.annee, 2025);
// Année passée, record, aucune nuit, normale absente, année à trous.
const r = calculerNuits(S, tn, 2003)!;
assert.deepEqual([r.enCours, rangNuits(r), pastilleNuits(r), casesNuits(r).records[2].nom], [false, 'Record', 'ANNÉE 2003', 'Ensuite']);
const zero = calculerNuits(S, new Map([...tn.keys()].map((a) => [a, annee(a, [])])), 2020)!;
assert.deepEqual([zero.nuits, zero.serie, rangNuits(zero), sp(titreNuits(zero)), casesNuits(zero).records.length], [0, null, '', 'Perpignan :\naucune nuit tropicale en 2020', 2]);
assert.equal(calculerNuits(S, new Map([...tn].filter(([a]) => a > 2005)), null), null);
assert.equal(calculerNuits(S, tn, 1995), null);
for (const x of [n, e, r, zero]) {
  const t = [titreNuits(x), sousTitreNuits(x), sourceNuits(x), texteNuits(x), JSON.stringify(casesNuits(x))].join('\n');
  assert.ok(!/undefined|NaN|null|[Dd]emain/.test(t), t);
}
console.log('Nuits tropicales d’une ville : tout est bon');
