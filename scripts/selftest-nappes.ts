// Niveau des nappes (Actu, Studio Presse) : dizaines de jours, place parmi les années, textes, contrôle, couleurs.
// npx tsx --conditions=react-server scripts/selftest-nappes.ts
import assert from 'node:assert/strict';
import { bilanNappes, bornesDizaine, classeNappe, dizaine, dizaineDemandee, ecrireNappe, pastilleNappes, placeNiveau, propositionsNappes, stationsNappes, sujetNappes, verifierNappes, type EtatNappes, type StationNappe } from '../src/lib/carte-meteo/nappes';
import { degrouper, etatPuits } from '../src/lib/carte-meteo/nappes-serveur';
import { PALETTES_NAPPES } from '../src/lib/carte-meteo/palettes-affiche';
import { contraste } from '../src/lib/carte-meteo/affiche-controle';
import { HABILLAGES } from '../src/lib/carte-meteo/affiche-style';

assert.deepEqual(['2026-01-01', '2026-01-10', '2026-01-11', '2026-01-31', '2026-12-31'].map(dizaine), [0, 0, 1, 2, 35]);
assert.deepEqual([bornesDizaine(2026, 33), bornesDizaine(2028, 5), bornesDizaine(2026, 5)], [{ du: '2026-12-01', au: '2026-12-10' }, { du: '2028-02-21', au: '2028-02-29' }, { du: '2026-02-21', au: '2026-02-28' }]);
const der: [number, number] = [2027, 1];
assert.deepEqual(['auto', 'mois', 'an', '2003-08-15', '2027-01-20', '2027-01-21', '1989-12-31', '2021-02-29', 'x'].map((d) => dizaineDemandee(d, der)), [der, [2026, 34], [2026, 1], [2003, 22], der, der, der, der, der]);

// Place : l'inverse des centiles interpolés.
const dix = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110];
assert.deepEqual([5, 10, 20, 25, 60, 110, 111].map((x) => placeNiveau(x, dix)), [-1, 0, 10, 15, 50, 100, 101]);
assert.equal(placeNiveau(5, dix.slice(0, 9)), null);
assert.equal(placeNiveau(7, Array(12).fill(7)), 50);
assert.deepEqual([-1, 10, 10.1, 24.9, 25, 75, 75.1, 90, 90.1, 101].map(classeNappe), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
assert.deepEqual([-1, 5, 20, 50, 80, 95, 101].map((v) => ecrireNappe('niveau', v).join(' ').trim()), ['Record bas', 'Très bas', 'Bas', 'Normal', 'Haut', 'Très haut', 'Record haut']);
assert.deepEqual([-1234, -120, -35, 0, 7, 100, 250].map((v) => ecrireNappe('mois', v).join(' ')), ['−12 m', '−1,2 m', '−35 cm', '0 cm', '+7 cm', '+1,0 m', '+2,5 m']);

// Octets regroupés, puis un puits : 12 années, la dernière la plus basse.
const V = -2147483648;
const l = new Int32Array(12 * 36).fill(V);
for (let a = 0; a < 12; a++) l[a * 36 + 1] = 1000 + a;
l[11 * 36 + 1] = -70000;
l[10 * 36 + 34] = -69950;
const brut = new Uint8Array(l.buffer);
const o = new Uint8Array(brut.length);
for (let i = 0; i < l.length; i++) for (let b = 0; b < 4; b++) o[b * l.length + i] = brut[i * 4 + b];
assert.deepEqual([...degrouper(o)], [...l]);
assert.deepEqual(etatPuits(l, 11, 1), { v: -1, mois: -50, annees: 12 });
assert.equal(etatPuits(l, 11, 2), null);
assert.equal(etatPuits(l, 0, 1)!.mois, null);
assert.equal(etatPuits(l, 12, 1), null);

const s = (v: number, mois: number | null = 0): StationNappe => ({ id: String(Math.random()), nom: 'Perpignan', dep: '66', lat: 42.7, lon: 2.9, alt: 40, v, h: null, exacte: false, mois });
const rep = (n: number, x: () => StationNappe) => Array.from({ length: n }, x);
const e: EtatNappes = { du: '2026-12-01', au: '2026-12-10', min: '1990-01-01', max: '2026-12-10', annee: 2026, k: 33 };
const po = [...rep(12, () => s(5, -20)), ...rep(8, () => s(20, 30)), ...rep(10, () => s(50, 30)), ...rep(4, () => s(80, 0))];
const t = propositionsNappes(e, 'niveau', po, 'sur les Pyrénées-Orientales', false)!.observees;
assert.equal(t.titre, 'Les nappes sont basses dans les Pyrénées-Orientales\n[20] puits sur 34 plus bas que d’habitude, 4 plus hauts\nEn un mois : 18 puits sur 34 en hausse, 12 en baisse');
assert.equal(t.sous, 'Du 1er au 10 décembre 2026, comparé aux autres années');
assert.equal(propositionsNappes(e, 'mois', po, 'en France', true)!.observees.titre.split('\n').slice(0, 2).join(' / '), 'Des nappes montent, d’autres baissent / En un mois : [18] puits sur 34 en hausse, 12 en baisse');
assert.deepEqual(pastilleNappes(e), ['NAPPES', 'DU 01/12 AU 10/12']);
assert.deepEqual(stationsNappes([s(50, 12), s(50, null)], 'mois').map((x) => x.v), [12]);
for (const [n, fin] of [[0, 'aucun plus haut'], [1, '1 plus haut'], [2, '2 plus hauts']] as const) assert.ok(propositionsNappes(e, 'niveau', [...rep(10, () => s(5)), ...rep(n, () => s(80))], 'en France', true)!.observees.titre.split('\n')[1].endsWith(`, ${fin}`));
const cas: [string, StationNappe[]][] = [
  ['sont très basses', rep(60, () => s(-1, -30))], ['sont très hautes', rep(60, () => s(101, 30))], ['sont basses', rep(60, () => s(20, null))], ['sont hautes', rep(9, () => s(80, 200))],
  ['sont plutôt basses', [...rep(40, () => s(20)), ...rep(60, () => s(50))]], ['sont plutôt hautes', [...rep(40, () => s(80)), ...rep(60, () => s(50))]], ['sont proches de la normale', rep(4, () => s(50))],
  ['sont normales ou basses', [...rep(30, () => s(20)), ...rep(70, () => s(50))]], ['sont normales ou hautes', [...rep(10, () => s(80)), ...rep(20, () => s(50))]],
  ['Des nappes basses, d’autres hautes', [...rep(30, () => s(20, 20)), ...rep(30, () => s(80, -20))]],
];
for (const [mots, l2] of cas) for (const lieu of ['en France', 'en Provence-Alpes-Côte d’Azur']) for (const g of [e, { ...e, du: '2003-08-11', au: '2003-08-20', annee: 2003, k: 22 }]) for (const vue of ['niveau', 'mois'] as const) {
  const p = propositionsNappes(g, vue, l2, lieu, true)?.observees;
  if (!p) {
    assert.ok(vue === 'mois' && l2[0].mois == null);
    continue;
  }
  if (vue === 'niveau') assert.ok(p.titre.split('\n')[0].includes(mots), p.titre);
  assert.ok(!/demain|NaN|undefined/.test(p.titre + p.sous));
  const k = verifierNappes({ rapport: g, vue, stations: l2, total: 1900, titre: p.titre, sous: p.sous, pied: 'Source : ADES', saisi: false, maintenant: Date.parse('2026-12-24T20:00:00Z') });
  assert.equal(k.reduce((a, x) => a + x.points, 0), 45);
  assert.deepEqual(k.filter((x) => x.obtenus < x.points).map((x) => `${x.libelle} : ${p.titre} / ${p.sous}`), []);
}
assert.ok(verifierNappes({ rapport: e, vue: 'niveau', stations: po, total: 1900, titre: 'Nappes\n[99 %] des puits', sous: t.sous, pied: '', saisi: false, maintenant: Date.parse('2026-12-24T20:00:00Z') }).some((x) => x.bloque));
assert.equal(bilanNappes([]), null);
assert.equal(sujetNappes(e, po, 'en France', true)[0].carte, 'nappes');
assert.equal(sujetNappes(e, rep(20, () => s(50)), 'en France', true).length, 0);
assert.equal(sujetNappes({ ...e, au: '2025-12-10' }, po, 'en France', true).length, 0);

const encre = [1, 3, 5].map((i) => parseInt(HABILLAGES.journal.encreSurClair.slice(i, i + 2), 16));
for (const [vue, valeurs] of [['niveau', [-1, 5, 17, 25, 37, 50, 62, 75, 82, 95, 101]], ['mois', [-3000, -300, -70, -35, -10, 0, 10, 35, 70, 300, 3000]]] as const) for (const x of valeurs) {
  const fond = PALETTES_NAPPES[vue].rvb(x);
  assert.ok(fond.every(Number.isFinite));
  assert.ok(Math.max(contraste([255, 255, 255], fond), contraste(encre, fond)) >= 4.2, `${vue} ${x}`);
}
console.log('✓ niveau des nappes');
