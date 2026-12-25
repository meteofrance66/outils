// Évolution du climat par saison (Actu, Studio Presse) : saisons, périodes, records, textes. npx tsx scripts/selftest-evolution-saisons.ts
import assert from 'node:assert/strict';
import { calculerEvolution, casesEvolution, decennies, pastilleEvolution, periodes, saisonForte, sourceEvolution, sousTitreEvolution, texteEvolution, titreEvolution, valeurSaison } from '../src/lib/carte-meteo/evolution-saisons';
import type { MoisZone } from '../src/lib/graph/types';

const sp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
// 10°C et 50 mm par mois ; +1°C et 40 mm depuis 1989, étés à +2°C ; un peu de hasard ; décembre 2026 manque.
const hasard = (a: number) => ((a * 7) % 5) / 10 - 0.2;
const z: MoisZone = {
  debut: 1958,
  t: Array.from({ length: 69 }, (_, i) => Array.from({ length: 12 }, (_, m) => (i === 68 && m === 11 ? null : 10 + hasard(1958 + i) + (i >= 31 ? (m >= 5 && m <= 7 ? 2 : 1) : 0) + (i === 45 && m >= 5 && m <= 7 ? 5 : 0)))),
  r: Array.from({ length: 69 }, (_, i) => Array.from({ length: 12 }, (_, m) => (i === 68 && m === 11 ? null : (i >= 31 && m >= 2 && m <= 4 ? 40 : 50) + 10 * hasard(1958 + i)))),
};
// Hiver : décembre de l'année d'avant, chaque mois pèse ses jours (février 1960 : 29).
const essai: MoisZone = { debut: 1959, t: [Array(12).fill(0).map((_, m) => (m === 11 ? 3 : 0)), Array(12).fill(6)], r: [Array(12).fill(5), Array(12).fill(7)] };
assert.equal(valeurSaison(essai, 't', [-1, 0, 1], 1960), (3 * 31 + 6 * 60) / 91);
assert.equal(valeurSaison(essai, 'r', [-1, 0, 1], 1960), 19);
assert.equal(valeurSaison(essai, 'r', [-1, 0, 1], 1959), null, 'pas de décembre 1958');

const e = calculerEvolution(z, 'dep:66', 't')!;
assert.deepEqual([e.fin, periodes(e)], [2026, ['1959-1988', '1997-2026']]);
assert.deepEqual(e.saisons.map((s) => [s.id, Math.round((s.apres - s.avant) * 10) / 10, s.net]), [['hiver', 1, true], ['printemps', 1, true], ['ete', 2.2, true], ['automne', 1, true]]);
assert.deepEqual([e.saisons[2].record.annee, saisonForte(e)!.id], [2003, 'ete']);
assert.equal(sp(titreEvolution(e)), 'Pyrénées-Orientales :\nles étés ont gagné 2,2°C');
assert.equal(sp(sousTitreEvolution(e)), 'Années 1997-2026 comparées à 1959-1988 (année entière : +1,3°C)');
assert.equal(pastilleEvolution(e), 'TEMPÉRATURE 1959 → 2026');
const c = casesEvolution(e);
assert.deepEqual([c.annee.length, c.jours.length, c.records.length, sp(c.annee[2].valeur), sp(c.annee[2].detail), c.records[2].detail], [4, 0, 4, '+2,2°C', '10,0 → 12,2°C', '2003']);

const r = calculerEvolution(z, 'FR', 'r')!;
assert.deepEqual(r.saisons.map((s) => s.net), [false, true, false, false]);
assert.equal(sp(titreEvolution(r)), 'France :\n20 % de pluie en moins au printemps');
assert.ok(sp(texteEvolution(r)).includes('Changement trop petit pour conclure, d’une année à l’autre tout varie beaucoup : hiver, été, automne.'));
assert.equal(sp(titreEvolution({ ...r, saisons: r.saisons.map((s) => ({ ...s, net: false })) })), 'France :\npluie, pas de tendance nette');

const d = decennies(e);
assert.deepEqual([d[0].nom, d.at(-1)!.nom, d.length], ['1960-1969', '2020-2026', 7]);
// Automne pas fini : l'année d'avant sert de fin. Trop de trous : rien.
const sansAutomne: MoisZone = { ...z, t: z.t.map((l, i) => (i === 68 ? l.map((v, m) => (m >= 10 ? null : v)) : l)) };
assert.equal(calculerEvolution(sansAutomne, 'dep:66', 't')!.fin, 2025);
assert.equal(calculerEvolution({ ...z, t: z.t.map((l, i) => (i < 12 ? l.map(() => null) : l)) }, 'dep:66', 't'), null);
for (const x of [e, r]) {
  const t = [titreEvolution(x), sousTitreEvolution(x), sourceEvolution(x), texteEvolution(x)].join('\n');
  assert.ok(!/undefined|NaN|null|[Dd]emain|Infinity/.test(t), t);
}
console.log('Évolution des saisons : tout est bon');
