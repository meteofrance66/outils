// « Une bulle par année » (Actu, Studio Presse) : moyennes, années écartées, rangs, périodes, textes. npx tsx scripts/selftest-bulles-annees.ts
import assert from 'node:assert/strict';
import { calculerBulles, caractere, casesBulles, extremes, pastilleBulles, sourceBulles, sousTitreBulles, texteBulles, titreBulles } from '../src/lib/carte-meteo/bulles-annees';
import { caseDuJour } from '../src/lib/carte-meteo/pluie-manque';

const sp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
type S = Map<number, (number | null)[]>;
/** Une valeur constante toute l'année (sauf le 29 février des années ordinaires), coupée après `fin`. */
const plat = (a: number, v: number, fin = 365) => Array.from({ length: 366 }, (_, i) => (i > fin || (i === 59 && a % 4) ? null : v));
const [rr, tn, tx]: S[] = [new Map(), new Map(), new Map()];
const mettre = (a: number, t: number, pluie: number, fin = 365) => { tn.set(a, plat(a, t - 50, fin)); tx.set(a, plat(a, t + 50, fin)); rr.set(a, plat(a, pluie, fin)); };
for (let a = 1950; a <= 2026; a++) mettre(a, a < 1991 ? 145 : 155, 20);
const fin = caseDuJour('2024-12-23') % 366;
mettre(2026, 175, 25, fin);
mettre(1956, 130, 20);
mettre(1959, 145, 40);
mettre(2023, 160, 10);
rr.set(1970, plat(1970, 20, 340));
tx.get(1980)!.fill(null, 0, 5);
const st = { id: '66136001', nom: 'Perpignan', dep: '66', alt: 42 };
const b = calculerBulles(st, { rr, tn, tx }, null)!;
assert.deepEqual([b.annee, b.enCours, b.au, b.points.length], [2026, true, '2026-12-23', 76], '1970 : 25 jours sans pluie mesurée, écartée ; 1980 : 5 jours seulement, gardée');
assert.deepEqual([b.ici.t, Math.round(b.ici.mm * 10) / 10, b.rangChaud, b.rangPluie], [17.5, 892.5, 1, 2], 'moyenne du mini et du maxi, pluie arrêtée au 23 décembre');
assert.ok(Math.abs(b.normale.t - 15.5) < 1e-9);
assert.ok(b.points.every((p) => p.annee === 1959 || p.mm < 893), 'toutes les années sont arrêtées à la même date');
const e = extremes(b);
assert.deepEqual([e.chaude.annee, e.froide.annee, e.arrosee.annee, e.seche.annee], [2026, 1956, 1959, 2023]);
assert.deepEqual(b.periodes.map((p) => p.nom), ['1950-1980', '1991-2020', '2017-2026']);
assert.equal(sp(titreBulles(b)), 'Perpignan : 2026,\nl’année la plus chaude');
assert.equal(sp(sousTitreBulles(b)), 'Température et pluie de 76 années, du 1er janvier au 23 décembre');
assert.equal(pastilleBulles(b), 'AU 23 DÉCEMBRE 2026');
const c = casesBulles(b);
assert.deepEqual([c.annee.length, c.jours.length, c.records.length], [4, 4, 3]);
assert.deepEqual([sp(c.annee[0].detail), c.annee[1].valeur, sp(c.annee[2].detail), c.annee[3].valeur], ['+2,0°C / normale', 'La plus chaude', '+25 % / normale', '2e plus arrosée']);

// Année passée : complète ; du côté froid ou sec, le rang se compte dans l'autre sens.
const v = calculerBulles(st, { rr, tn, tx }, 2023)!;
assert.deepEqual([v.enCours, caractere(v), casesBulles(v).annee[3].valeur, pastilleBulles(v)], [false, 'la plus chaude et la plus sèche', 'La plus sèche', '1950-2025'], '2026, pas finie, ne se compare pas à des années entières');
assert.equal(v.annees[0], 2026, 'mais on peut y revenir');
assert.equal(caractere(calculerBulles(st, { rr, tn, tx }, 2000)!), 'proche de la normale');
assert.equal(caractere(calculerBulles(st, { rr, tn, tx }, 1956)!), 'la plus froide');
mettre(2010, 159, 17);
assert.equal(caractere(calculerBulles(st, { rr, tn, tx }, 2010)!), 'chaude et sèche');
// Au printemps, l'année d'avant ; station trop récente, année à trous ou station sans pluie : rien.
const coupe = (m: S) => new Map([...m].map(([a, l]) => [a, a === 2026 ? l.map((x, i) => (i > 100 ? null : x)) : l] as const));
assert.equal(calculerBulles(st, { rr: coupe(rr), tn: coupe(tn), tx: coupe(tx) }, null)!.annee, 2025);
const recente = (m: S) => new Map([...m].filter(([a]) => a > 2005));
assert.equal(calculerBulles(st, { rr: recente(rr), tn: recente(tn), tx: recente(tx) }, null), null);
assert.equal(calculerBulles(st, { rr, tn, tx }, 1970), null);
assert.equal(calculerBulles(st, { rr: new Map(), tn, tx }, null), null);
for (const x of [b, v]) {
  const t = [titreBulles(x), sousTitreBulles(x), sourceBulles(x), texteBulles(x), JSON.stringify(casesBulles(x))].join('\n');
  assert.ok(!/undefined|NaN|null|[Dd]emain/.test(t), t);
}
console.log('Une bulle par année : tout est bon');
