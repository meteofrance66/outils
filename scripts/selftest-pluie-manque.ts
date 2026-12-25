// Manque de pluie d'une ville (Actu, Studio Presse) : dates, normale, rang, textes. npx tsx --conditions=react-server scripts/selftest-pluie-manque.ts
import assert from 'node:assert/strict';
import { bornesPeriode, calculerManque, casesManque, caseDuJour, ecartPluie, jourDeCase, pastilleManque, rangTexte, sourceManque, sousTitreManque, texteManque, titreManque, total, totalNormal, type AnneePluie, type PluieStation } from '../src/lib/carte-meteo/pluie-manque';
import { lireAnnee } from '../src/lib/carte-meteo/releves-jour-serveur';
import { pasRond } from '../src/lib/carte-meteo/pluie-manque-dessin';

const sp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
for (const d of ['2024-02-29', '2026-01-01', '2026-12-31', '2025-03-01', '2026-09-01']) assert.equal(jourDeCase(caseDuJour(d)), d);
const b = (p: Parameters<typeof bornesPeriode>[0], a: number | null, f: string) => {
  const x = bornesPeriode(p, a, f);
  return [jourDeCase(x.du), jourDeCase(x.au), x.annee];
};
assert.deepEqual(b('sept', null, '2026-12-23'), ['2026-09-01', '2026-12-23', 2026]);
assert.deepEqual(b('sept', null, '2026-08-15'), ['2025-09-01', '2026-08-15', 2025]);
assert.deepEqual(b('sept', 2022, '2026-12-23'), ['2022-09-01', '2023-08-31', 2022]);
assert.deepEqual(b('janv', 2022, '2026-12-23'), ['2022-01-01', '2022-12-31', 2022]);
assert.deepEqual(b('12m', null, '2026-12-23'), ['2025-12-24', '2026-12-23', null]);
assert.deepEqual(b('3m', null, '2026-12-23'), ['2026-09-24', '2026-12-23', null]);
assert.deepEqual(b('3m', null, '2026-02-10'), ['2025-11-11', '2026-02-10', null]);
assert.deepEqual(b('3m', null, '2026-05-31'), ['2026-03-01', '2026-05-31', null]);

// Une station où il pleut 2 mm par jour, sauf l'automne 2026 (1 mm) et celui de 2000 (0,5 mm) ; mesures depuis 1980, 1985 à trous.
const annee = (a: number, v: (c: number) => number | null): AnneePluie => Array.from({ length: 366 }, (_, c) => (c === 59 && a % 4 ? null : v(c)));
const pluie: PluieStation = new Map();
const sept = caseDuJour('2026-09-01') % 366;
for (let a = 1980; a <= 2026; a++) {
  const fin = a === 2026 ? caseDuJour('2026-12-23') % 366 : 365;
  pluie.set(a, annee(a, (c) => (c > fin ? null : a === 1985 && c > 300 && c < 330 ? null : c >= sept && a === 2026 ? 10 : c >= sept && a === 2000 ? 5 : 20)));
}
const S = { id: '66136001', nom: 'Perpignan', dep: '66', alt: 42 };
const m = calculerManque(S, pluie, 'sept', null)!;
assert.equal(m.cumul.length, 114);
assert.deepEqual([total(m), totalNormal(m), m.trous, m.enCours], [114, 222.3, 0, true]);
assert.deepEqual(m.rang, { secs: 2, mouilles: 45, total: 46, depuis: '1980' }, '1985 est écartée');
assert.deepEqual([m.sec.nom, m.sec.mm, m.avant, m.jours.pluie], ['2000', 57, { nom: '2025', mm: 228 }, 114]);
assert.deepEqual(ecartPluie(m), { mm: -108, sens: 'manque' });
assert.equal(sp(titreManque(m)), 'Perpignan :\nil manque 108 mm de pluie');
assert.equal(sp(sousTitreManque(m)), 'Depuis le 1er septembre : 114 mm au lieu de 222 mm (−49 %)');
assert.equal(pastilleManque(m), '1er SEPT. → 23 DÉC. 2026');
assert.deepEqual(m.mois.map((x) => [x.mois, x.mm]), [['septembre 2026', 30], ['octobre 2026', 31], ['novembre 2026', 30], ['décembre 2026', 23]]);
assert.equal(m.annees[0], 2026);
assert.ok(!m.annees.includes(1985));
assert.deepEqual(m.dernierePluie, { jour: '2026-12-23', mm: 1 });
const c = casesManque(m);
assert.deepEqual([c.annee.length, c.jours.length, c.records.length, c.annee[1].nom, sp(c.annee[1].valeur), c.annee[2].valeur], [4, 0, 3, 'Il manque', '108 mm', '2e plus sec']);

// Saison entière terminée, à cheval sur deux ans et avec un 29 février ; autres périodes.
const e = calculerManque(S, pluie, 'sept', 2023)!;
assert.deepEqual([e.du, e.au, e.enCours, total(e), e.trous, e.sec.nom], ['2023-09-01', '2024-08-31', false, 732, 0, '2000-2001']);
assert.equal(calculerManque(S, pluie, 'sept', 2022)!.trous, 0, 'le 29 février d’une année ordinaire n’est pas un trou');
assert.equal(pastilleManque(e), '1er SEPT. 2023 → 31 AOÛT 2024');
assert.equal(ecartPluie(e).sens, 'proche');
assert.equal(sp(titreManque(e)), 'Perpignan :\npluie proche de la normale');
const an = calculerManque(S, pluie, '12m', null)!;
assert.deepEqual([an.du, an.au, an.annee, an.annees, total(an)], ['2025-12-24', '2026-12-23', null, [], 2 * 251 + 114]);
assert.ok(calculerManque(S, pluie, '3m', null)!.rang);
assert.equal(calculerManque(S, new Map([...pluie].filter(([a]) => a > 2005)), 'sept', null), null, 'pas de normale');

// Rangs et textes selon le côté.
const r = (secs: number, mouilles: number) => rangTexte({ ...m, rang: { secs, mouilles, total: 100, depuis: '1925' } });
assert.deepEqual([r(1, 100), r(3, 98), r(100, 1), r(97, 4), r(50, 51)], ['Total le plus faible depuis 1925', '3e total le plus faible depuis 1925', 'Total le plus élevé depuis 1925', '4e total le plus élevé depuis 1925', 'Au milieu du classement (50e plus sec sur 100 ans)']);
for (const x of [m, e, an]) {
  const t = [titreManque(x), sousTitreManque(x), sourceManque(x), texteManque(x)].join('\n');
  assert.ok(!/undefined|NaN|null|[Dd]emain|\b[Hh]ier/.test(t), t);
}
const l = lireAnnee([{ date: '2024-02-29', rr: 1.2 }, { date: '2024-03-01', rr: null }, { date: '2024-03-02', rr: 0 }], 2024);
assert.deepEqual([l[59], l[60], l[61], l.length], [12, null, 0, 366]);
assert.deepEqual(lireAnnee([{ date: '2024-01-02', rr: 5, tn: -3.4 }, { date: '2024-01-03', tn: 99 }], 2024, 'tn').slice(0, 3), [null, -34, null]);
assert.deepEqual([pasRond(400), pasRond(90), pasRond(1500), pasRond(5)], [100, 25, 500, 2]);
console.log('Manque de pluie : tout est bon');
