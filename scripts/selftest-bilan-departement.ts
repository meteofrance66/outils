// Bilan d'un département (Actu, Studio Presse) : moyennes, rangs, mois en cours, stations, textes.
// npx tsx --conditions=react-server scripts/selftest-bilan-departement.ts
import assert from 'node:assert/strict';
import { anneeParDefaut, bilanMoyen, casesBilan, joursMois, nomLieu, pastilleBilan, periodeConnue, pourcent, sousTitreBilan, texteBilan, titreBilan, type MoisDepartement } from '../src/lib/carte-meteo/bilan-departement';
import { lireMensuels, stationsBilan } from '../src/lib/carte-meteo/bilan-departement-serveur';

const sp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
// 1959-2026, jusqu'au 23 décembre 2026 : 50 mm et 10°C chaque mois ; 2026 à 60 mm et 12°C, 2003 plus chaude encore.
const FIN = '2026-12-23';
const annees = Array.from({ length: 68 }, (_, i) => 1959 + i);
const mm = (a: number) => (a === 2026 ? 600 : 500 + (a % 10));
const deg = (a: number) => (a === 2026 ? 120 : a === 2003 ? 130 : 100);
const jusqua = (a: number) => Array.from({ length: 11 }, (_, m) => joursMois(a, m + 1)).reduce((x, y) => x + y, 23);
const d: MoisDepartement = {
  rr: annees.map((a) => Array.from({ length: 12 }, (_, m) => (a === 2026 && m === 11 ? null : mm(a)))),
  t: annees.map((a) => Array.from({ length: 12 }, (_, m) => (a === 2026 && m === 11 ? null : deg(a) * joursMois(a, m + 1)))),
  swi: annees.map((a) => Array.from({ length: 12 }, (_, m) => (a === 2026 && m === 11 ? null : 800))),
  rrA: annees.map((a) => mm(a) * 11 + (a === 2026 ? 100 : 300)),
  tA: annees.map((a) => deg(a) * jusqua(a)),
  swiA: annees.map((a) => (a === 2026 ? 400 : 800)),
};
const b = bilanMoyen(d, '66', 2026, null, FIN);
assert.deepEqual([b.du, b.au, b.partiel], ['2026-01-01', '2026-12-23', true]);
assert.ok(Math.abs(b.pluie.v - 670) < 1e-9 && Math.abs(b.temperature.v - 12) < 1e-9);
assert.deepEqual([b.pluie.rang, b.pluie.sens, b.pluie.sur, b.temperature.rang, b.temperature.sens, b.sols], [1, 'haut', 68, 2, 'haut', -50]);
// Le mois en cours s'arrête au même jour chaque année ; un mois à venir n'existe pas.
assert.ok(Math.abs(b.douze[11]!.rr - 10) < 1e-9 && Math.abs(b.douze[11]!.rrN - 30) < 1e-9 && Math.abs(b.douze[11]!.t - 12) < 1e-9 && Math.abs(b.douze[11]!.tN - 10.1) < 1e-9);
const dec = bilanMoyen(d, '66', 2026, 12, FIN);
assert.deepEqual([dec.du, dec.au, dec.partiel, dec.pluie.rang, dec.pluie.sens], ['2026-12-01', '2026-12-23', true, 1, 'bas']);
// Une année passée : entière, comparée aux années entières seulement ; février bissextile.
const p = bilanMoyen(d, '66', 2003, null, FIN);
assert.deepEqual([p.partiel, p.au, p.temperature.rang, p.temperature.sur, Math.round(p.temperature.v * 100)], [false, '2003-12-31', 1, 67, 1300]);
const fev = bilanMoyen(d, '66', 2020, 2, FIN);
assert.deepEqual([fev.au, Math.round(fev.temperature.v * 100)], ['2020-02-29', 1000]);
// Juin 2026 est fini, même si l'année ne l'est pas.
assert.deepEqual([bilanMoyen(d, '66', 2026, 6, FIN).partiel, bilanMoyen(d, '66', 2026, 6, FIN).pluie.sur], [false, 68]);
assert.deepEqual([[1958, null], [1959, 1], [2026, 12], [2027, null], [2026, 13], [2026, 0]].map(([a, m]) => periodeConnue(a!, m, FIN)), [false, true, true, false, false, false]);
assert.equal(periodeConnue(2027, 2, '2027-01-04'), false);
assert.deepEqual([anneeParDefaut(FIN), anneeParDefaut('2027-01-15'), anneeParDefaut('2027-02-01')], [2026, 2026, 2027]);

// Fichier mensuel : colonnes dans n'importe quel ordre, valeurs absentes, station incomplète, valeur douteuse, Corse coupée en deux.
const COL = ['NUM_POSTE', 'NOM_USUEL', 'LAT', 'LON', 'ALTI', 'AAAAMM', 'RR', 'NBRR', 'TX', 'TN', 'NBJRR1', 'RRAB', 'QRRAB', 'RRABDAT', 'TXAB', 'QTXAB', 'TXDAT', 'NBTX', 'NBJTX30', 'TNAB', 'QTNAB', 'TNDAT', 'NBTN', 'NBJGELEE', 'NBJTNS20', 'TMM', 'NBTMM', 'FXIAB', 'QFXIAB', 'FXIDAT', 'INST', 'NBINST'];
const ligne = (v: Record<string, string | number>) => COL.map((c) => v[c] ?? '').join(';');
const mois = (id: string, nom: string, aaaamm: number, nb: number, plus: Record<string, string | number> = {}) =>
  ligne({ NUM_POSTE: id, NOM_USUEL: nom, LAT: 42.7, LON: 2.8, ALTI: 42, AAAAMM: aaaamm, RR: 31, NBRR: nb, NBJRR1: 4, RRAB: 12.4, QRRAB: 1, RRABDAT: 5, TXAB: 20, QTXAB: 1, TXDAT: 9, NBTX: nb, NBJTX30: 1, TNAB: -1.5, QTNAB: 1, TNDAT: 8, NBTN: nb, NBJGELEE: 2, NBJTNS20: 0, TMM: 9, NBTMM: nb, FXIAB: 30, QFXIAB: 1, FXIDAT: 21, INST: 6000, NBINST: nb, ...plus });
const texte = [COL.join(';'), mois('66136001', 'PERPIGNAN', 195012, 31)];
for (let a = 1991; a <= 2020; a++) texte.push(mois('66136001', 'PERPIGNAN', a * 100 + 12, 31, { RR: 62, TMM: 8 }));
texte.push(mois('66136001', 'PERPIGNAN', 202612, 23), mois('66049001', 'CERET', 202612, 12, { TXAB: 45, QTXAB: 2, FXIAB: '', FXIDAT: '' }), mois('20004002', 'AJACCIO', 202612, 23, { LAT: 41.9 }), '');
const lues = new Map();
lireMensuels(texte.join('\r\n'), lues);
assert.equal(lues.get('66136001').mois.has(195012), false);
const s = stationsBilan([...lues.values()], '66', 2026, 12, 12, ['Perpignan', 'Céret']);
assert.deepEqual(s.map((x) => x.nom), ['Céret', 'Perpignan']);
const [ceret, perpi] = s;
assert.deepEqual([perpi.rr, perpi.rrN, perpi.tm, perpi.tmN, perpi.jp, perpi.gel, perpi.soleil], [31, 46, 9, 8, 4, 2, 100]);
assert.deepEqual([perpi.tx, perpi.tn, perpi.pj, perpi.raf], [[20, '2026-12-09'], [-1.5, '2026-12-08'], [12.4, '2026-12-05'], [108, '2026-12-21']]);
assert.deepEqual([ceret.rr, ceret.tm, ceret.tx, ceret.raf, ceret.pj, ceret.tn], [null, null, null, null, null, [-1.5, '2026-12-08']]);
assert.deepEqual(stationsBilan([...lues.values()], '2A', 2026, 12, 12).map((x) => x.nom), ['Ajaccio']);
// Toute l'année : il manque onze mois, pas de cumul.
assert.equal(stationsBilan([...lues.values()], '66', 2026, null, 12)[1].rr, null);
// Un capteur en défaut : −22,5°C seul, un autre jour que tous ; le même froid le jour des autres reste.
for (const [jour, attendu] of [[2, null], [7, -22.5]] as const) {
  const m = new Map();
  lireMensuels([COL.join(';'), ...[0, 1, 2, 3, 4].map((i) => mois(`0900000${i}`, `S${i}`, 202601, 31, { TN: -3, TNAB: i ? -12 - i / 10 : -22.5, TNDAT: i ? 7 : jour }))].join('\n'), m);
  assert.equal(stationsBilan([...m.values()], '09', 2026, 1, 1)[0].tn?.[0] ?? null, attendu);
}
assert.throws(() => lireMensuels('NUM_POSTE;RR\n1;2', new Map()), /colonnes absentes/);

assert.deepEqual(
  [['Saint Marsal', ['Saint-Marsal']], ['Ille-sur-Tet', ['Ille-sur-Têt']], ['Perpignan-Joffre', ['Perpignan']], ['Col d Ares', []], ['Puigmal-Nivose', []], ['Cap Bear', []], ['Porte-Puymorens', ['Porta', 'Porté-Puymorens']], ['Ghisoni Gend', ['Ghisoni']]].map(([n, c]) => nomLieu(n as string, c as string[])),
  ['Saint-Marsal', 'Ille-sur-Têt', 'Perpignan-Joffre', 'Col d’Ares', 'Puigmal', 'Cap Béar', 'Porté-Puymorens', 'Ghisoni'],
);

const complet = { ...dec, stations: s };
assert.equal(titreBilan(complet), 'Pyrénées-Orientales\nle bilan de décembre 2026');
assert.equal(titreBilan({ ...complet, mois: 8, annee: 2003 }), 'Pyrénées-Orientales\nle bilan d’août 2003');
assert.equal(pastilleBilan(complet), 'AU 23 DÉC. 2026');
assert.deepEqual([complet, { ...complet, partiel: false }].map(sousTitreBilan), ['Du 1er au 23 décembre, sur tout le département', 'Moyenne du département et extrêmes des stations']);
const c = casesBilan(complet);
assert.deepEqual([c.annee.length, c.jours.map((x) => x.nom)], [4, ['Le plus arrosé', 'Sols au 23 décembre', 'Jours de gel, hors montagne', 'Jours à 30°C ou plus']]);
assert.deepEqual(c.annee.map((x) => sp(`${x.valeur} ${x.detail}`)), ['10 mm −67 % / normale', '1er le plus sec sur 68', '12,0°C +1,9°C / normale', '2e le plus chaud sur 68']);
const t = sp(texteBilan(complet));
assert.match(t, /67 % de moins que la normale\. C’est le mois de décembre le plus sec à ces dates depuis 1959\./);
assert.match(t, /2e mois de décembre le plus chaud à ces dates depuis 1959/);
assert.match(t, /les sols sont 50 % plus secs que la normale/);
assert.doesNotMatch(t, /undefined|NaN|null|Celsius|demain/);
// Aucune station : l'affiche garde les moyennes.
assert.deepEqual([casesBilan({ ...complet, stations: [] }).records.length, casesBilan({ ...complet, stations: [] }).jours.length], [0, 1]);
assert.equal(pourcent(5, 4), null);
console.log('✓ bilan d’un département');
