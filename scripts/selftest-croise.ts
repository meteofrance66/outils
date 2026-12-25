// Deux mesures croisées (Actu, Studio Presse) : rangement des deux valeurs, cas, couleurs, bilan, textes, contrôle, pluie prévue.
// npx tsx --conditions=react-server scripts/selftest-croise.ts
import assert from 'node:assert/strict';
import { contraste } from '../src/lib/carte-meteo/affiche-controle';
import { bilanCroise, casDe, casesCroise, coder, couleurCroise, decoder, ecrireCroise, etiquetteCroise, forceCroise, joursDemandes, joursPluie, momentCroise, positions, propositionsCroise, sujetCroise, valeursCroise, verifierCroise, type RapportCroise } from '../src/lib/carte-meteo/croise';
import { interpoler, pointsPluie } from '../src/lib/carte-meteo/croise-serveur';
import { departementsMaille } from '../src/lib/carte-meteo/mailles-hors-france';
import HORS from '../src/lib/carte-meteo/mailles-hors-france.json';
import type { RapportJamais } from '../src/lib/carte-meteo/jamais-vu';
import type { RapportSols } from '../src/lib/carte-meteo/sols';

const net = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

// Deux valeurs dans un nombre, négatives et extrêmes comprises.
for (const [a, b] of [[0, 0], [-3.4, -100], [2.2, 0], [12.7, 640], [100, 412.3], [-25, 4900], [0.1, -0.1]] as const) assert.deepEqual(decoder(coder(a, b)), [a, b]);
assert.equal(net(ecrireCroise('temps', coder(2.4, -35)).join('')), '+2,4°C');
assert.equal(net(ecrireCroise('sols', coder(96, 34.2)).slice(0, 2).join(' ')), '34 mm');
assert.deepEqual([0, 0.4, 0.9].map((v) => net(ecrireCroise('sols', coder(30, v))[0])), ['0', '0,4', '0,9']);
assert.equal(net(momentCroise('temps', coder(2.4, -35))), 'pluie −35 %');
assert.equal(net(momentCroise('sols', coder(96, 34))), 'sol à 96 %');
assert.equal(net(etiquetteCroise('temps', coder(-0.4, 12))), '−0,4° +12 %');

// Un mois de décembre, trois carrés de 8 km : deux doux et secs (66), un froid et arrosé (59).
const annees = 67;
const base = { du: '2026-12-01', au: '2026-12-23', min: '1959-01-01', max: '2026-12-23', premiere: 1959 + 0, annees: annees + 1, rang: annees };
const maille = { x: [6000, 6080, 7000], y: [17000, 17000, 26000], deps: ['66', '66', '59'], bas: [0, 0, 0], hauts: [0, 0, 0], age: [0, 0, 0] };
const serie = (f: (a: number) => number) => Array.from({ length: annees + 1 }, (_, a) => f(1959 + a));
const jamais = (mesure: 'moy' | 'pluie', valeur: number[], normale: number[], pyr: (a: number) => number, nord: (a: number) => number) =>
  ({ ...base, mesure, mailles: { ...maille, valeur, normale }, groupes: [{ deps: '66', n: 2, moyennes: serie(pyr) }, { deps: '59', n: 1, moyennes: serie(nord) }] }) as unknown as RapportJamais;
const temps: RapportCroise = {
  type: 'temps',
  // 2,0°C de plus que la normale ; seule 2003 a été au moins aussi douce et aussi sèche.
  t: jamais('moy', [10_000, 10_000, 2000], [8000, 8000, 4000], (a) => (a === 2026 ? 10_000 : a === 2003 || a === 2015 ? 10_500 : 8000), (a) => (a === 2026 ? 2000 : 4000)),
  p: jamais('pluie', [3000, 3000, 9000], [6000, 6000, 6000], (a) => (a === 2026 ? 3000 : a === 2003 ? 2500 : 6000), (a) => (a === 2026 ? 9000 : 6000)),
};
assert.deepEqual([0, 2].map((i) => valeursCroise(temps, i)), [[2, -50], [-2, 50]]);
const po = bilanCroise(temps, new Set(['66']))!;
assert.deepEqual([po.a, po.b, po.cas, po.parts['1,-1'], po.dominant, po.depuis, po.autant], [2, -50, [1, -1], 100, [1, -1], 2003, 1]);
const titre = net(propositionsCroise(temps, po, 'dans les Pyrénées-Orientales', false)!.presse.titre);
assert.match(titre, /^Aussi doux et sec : du jamais vu depuis 2003 dans les Pyrénées-Orientales\n/);
assert.match(titre, /Température : \[\+2(,0)?°C\], pluie : \[−50 %\]/);
assert.match(titre, /\[100 %\] du territoire à la fois doux et sec/);
const nord = bilanCroise(temps, new Set(['59']))!;
assert.deepEqual([nord.cas, nord.dominant, nord.depuis, nord.autant], [[-1, 1], [-1, 1], null, 0]);
assert.match(net(propositionsCroise(temps, nord, 'dans le Nord', false)!.presse.titre), /^Aussi froid et arrosé : du jamais vu depuis 1959 dans le Nord/);
assert.equal(sujetCroise(temps, po, 'dans les Pyrénées-Orientales', false).length, 1);
assert.equal(bilanCroise(temps, new Set(['2A'])), null);

// Les quatre cas et leurs seuils.
assert.deepEqual([[0.5, -10], [0.4, -9], [-0.5, 10], [3, 0]].map(([a, b]) => casDe(temps, a, b).join()), ['1,-1', '0,0', '-1,1', '1,0']);
const m = Array(3).fill(0);
const sols: RapportSols = { jour: '2026-12-23', min: '1959-01-01', max: '2026-12-23', premiere: 1959, annees: annees + 1, rang: annees, mailles: { x: maille.x, y: maille.y, deps: maille.deps, valeur: [1000, 960, 300], normale: [800, 800, 800], secs: m, humides: m }, groupes: [{ deps: '66', n: 2, moyennes: serie(() => 980) }, { deps: '59', n: 1, moyennes: serie(() => 300) }] } as unknown as RapportSols;
const pluie = { jours: ['2026-12-25', '2026-12-26', '2026-12-27'], modele: 'ARPEGE 0,1°', source: 'Météo-France' as const, passage: '2026-12-24T18:00:00Z', mailles: [400, 120, 10] };
const eau: RapportCroise = { type: 'sols', sols, pluie };
assert.deepEqual([[90, 20], [90, 4.9], [90, 5], [50, 20], [51, 20], [100, 19.9]].map(([a, b]) => casDe(eau, a, b).join()), ['1,1', '1,-1', '1,0', '-1,1', '0,1', '1,0']);
const be = bilanCroise(eau, new Set(['66']))!;
assert.deepEqual([be.b, be.parts['1,1'], be.cas], [26, 50, [1, 1]]);
const te = propositionsCroise(eau, be, 'dans les Pyrénées-Orientales', false)!.presse;
assert.match(net(te.titre), /^Pluie attendue sur des sols déjà pleins d’eau dans les Pyrénées-Orientales\nEn moyenne : \[26 mm\] d’ici dimanche soir/);
assert.equal(net(te.sous), 'Prévision du vendredi 25 au dimanche 27 décembre 2026');
assert.equal(net(joursPluie(['2026-12-31', '2027-01-01', '2027-01-02'])), 'du jeudi 31 décembre au samedi 2 janvier 2027');
for (const [r, b, l] of [[temps, po, 'en France'], [temps, nord, 'en France'], [eau, be, 'en France'], [eau, bilanCroise(eau, new Set(['59']))!, 'dans le Nord']] as const) assert.doesNotMatch(JSON.stringify([propositionsCroise(r, b, l, true), sujetCroise(r, b, l, true)]), /demain|undefined|NaN|null/);
// Les bulles : le plus marqué du cas dominant d'abord, rien pour un cas ordinaire.
assert.ok(forceCroise(eau, [1, 1], coder(100, 40), 0) > forceCroise(eau, [1, 1], coder(96, 25), 0));
assert.deepEqual([forceCroise(eau, [1, 1], coder(96, 12), 0), forceCroise(eau, [1, 1], coder(30, 1), 0)], [0, 0]);
assert.ok(forceCroise(eau, [1, 1], coder(30, 1), 1) > 0);

// Contrôle : tout juste, puis un titre faux et une année fausse.
const t = propositionsCroise(temps, po, 'dans les Pyrénées-Orientales', false)!.presse;
const maintenant = Date.parse('2026-12-25T08:00:00Z');
const verif = (r: RapportCroise, b: typeof po, x: { titre: string; sous: string }) => verifierCroise({ rapport: r, bilan: b, ...x, pied: 'Source : Météo-France', saisi: false, maintenant });
const total = (l: ReturnType<typeof verif>) => l.reduce((s, v) => s + v.points, 0);
assert.equal(total(verif(temps, po, t)), 45);
assert.equal(total(verif(eau, be, te)), 45);
assert.ok(verif(temps, po, { ...t, titre: t.titre.replace('2003', '2005') }).some((v) => v.bloque));
assert.ok(verif(temps, po, { ...t, titre: 'Bonjour' }).some((v) => v.bloque));
assert.ok(!verif(temps, po, t).some((v) => v.bloque));

// Couleurs : les quatre coins bien séparés, positions bornées, texte des cases lisible.
for (const type of ['temps', 'sols'] as const) {
  const coins = [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, 0]].map(([a, b]) => couleurCroise(type, a, b));
  for (let i = 0; i < 5; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(...coins[i].map((c, k) => c - coins[j][k])) > 60, `${type} ${i} ${j}`);
}
for (const r of [temps, eau]) {
  assert.equal(casesCroise(r).length, 5);
  for (const c of casesCroise(r)) assert.ok(Math.max(contraste([255, 255, 255], c.rvb), contraste([16, 20, 24], c.rvb)) >= 4.5, c.lignes.join());
}
assert.deepEqual([positions(temps, 9, -100), positions(eau, 0, 400), positions(temps, 0, 0)], [[1, -1], [-1, 1], [0, 0]]);

// Pluie prévue : une échéance de minuit compte pour le jour fini ; la neige à part s'ajoute pour ARPEGE seulement.
assert.deepEqual([joursDemandes('2026-12-25', 17, 3), joursDemandes('2026-12-30', 18, 3)], [['2026-12-25', '2026-12-26', '2026-12-27'], ['2026-12-31', '2027-01-01', '2027-01-02']]);
const heures = Array.from({ length: 49 }, (_, h) => new Date(Date.parse('2026-12-24T23:00:00Z') + h * 3_600_000).toISOString());
const fichier = { columns: { values: ['precipitation_mm', 'snowfall_mm'] }, communes: [['66136', 'Perpignan', 0, 0, 42.7, 2.9, 0]], forecast: heures.map((h, k) => [h, { 0: k === 0 ? [50, 0] : k === 24 ? [3, 2] : k === 25 ? [7, 0] : [0, 0] }]) } as unknown as Parameters<typeof pointsPluie>[0];
const lu = pointsPluie(fichier, '66', true).points[0].jours;
assert.deepEqual([lu['2026-12-25'], lu['2026-12-26']], [5, 7]);
assert.equal(pointsPluie(fichier, '66', false).points[0].jours['2026-12-25'], 3);
const pts = [{ lat: 42.7, lon: 2.9, v: 10 }, { lat: 42.8, lon: 2.9, v: 20 }];
const [sur, milieu, loin] = interpoler(pts, [[2.9, 42.7], [2.9, 42.75], [8, 48]]);
assert.ok(sur > 10 && sur < 10.5 && Math.abs(milieu - 15) < 0.01 && loin === -1);

// Étranger : ni département, ni place dans les moyennes ; sans prévision proche, pas de valeur.
const [ligne, [x0]] = Object.entries(HORS as Record<string, number[]>)[0];
assert.equal(departementsMaille([x0, Number(ligne), 0, 0, ['74']]), '');
assert.equal(departementsMaille([6000, 17000, 0, 0, ['11', '66']]), '11 66');
const suisse: RapportCroise = { ...eau, sols: { ...sols, mailles: { ...sols.mailles, deps: ['66', '66', ''] } }, pluie: { ...pluie, mailles: [400, 120, -1] } } as RapportCroise;
assert.equal(valeursCroise(suisse, 2), null);
assert.equal(bilanCroise(suisse, null)!.b, 26);

console.log('selftest-croise : OK');
