import assert from 'node:assert/strict';
import { bilanZone, bornesMois, casesMois, couleurMois, estEntiere, rangsMois, recordMois, sourceMois, sousMois, sujetMois, texteMois, titreMois, villesMois, type FichierMois } from '../src/lib/carte-meteo/mois-annee';
import { versLambert2e } from '../src/lib/neige-france/donnees';

const net = (s: string) => s.replace(/\s/g, ' ');
// Bornes : année en cours, mois en cours trop jeune, janvier et février racontent l'année finie, année bissextile.
const b = bornesMois('2026-12-23');
assert.deepEqual([b.annee, b.mois.length, b.mois[1], b.mois[11]], [2026, 12, { du: '2026-02-01', au: '2026-02-28', entier: true }, { du: '2026-12-01', au: '2026-12-23', entier: false }]);
assert.equal(bornesMois('2026-07-04').mois.length, 6);
assert.deepEqual([bornesMois('2027-02-10').annee, bornesMois('2027-01-02').mois[11].entier, bornesMois('2028-03-31').mois[1].au], [2026, true, '2028-02-29']);
// Zone : moyenne pondérée, places parmi les années.
const serie = (base: number, v: number) => Array.from({ length: 68 }, (_, a) => (a === 67 ? v : base));
const z = bilanZone([{ deps: '66', n: 1, moyennes: serie(10000, 13000) }, { deps: '11', n: 3, moyennes: serie(10000, 11000) }], [{ deps: '66', n: 1, moyennes: serie(5000, 2500) }], 2026, 1959);
assert.deepEqual(z, { zoneT: { v: 1.5, haut: 1, bas: 68 }, zoneP: { v: -50, haut: 68, bas: 1 } });

const [x, y] = versLambert2e(2.895, 42.699);
const T = [1.2, -0.8, 2, 0.4, 3.1, 4.2, 1, 2.2, 0.1, 1.9, 0, 2.6];
const P = [80, -20, -45, 0, -61, -12, 10, -5, -30, 140, -8, -2];
const f: FichierMois = { annee: 2026, premiere: 1959, x: [Math.round(x)], y: [Math.round(y)], mois: b.mois.map((m, i) => ({ ...m, t: [T[i] * 10], p: [P[i]], zoneT: { v: T[i], haut: i === 5 || i === 11 ? 1 : 20, bas: 40 }, zoneP: { v: P[i], haut: 30, bas: i === 4 ? 2 : 30 } })) };
assert.equal(net(titreMois(f, 'temperature', 'en France')), '2026 mois par mois en France 10 mois sur 12 plus chauds que la normale');
assert.match(net(titreMois(f, 'pluie', 'en France')), / 8 mois sur 12 plus secs que la normale$/);
assert.match(net(sousMois(f)), /décembre jusqu’au 23$/);
assert.deepEqual([recordMois(f.mois[5], 'temperature'), recordMois(f.mois[11], 'temperature'), recordMois(f.mois[5], 'pluie')], [true, false, false]);
assert.deepEqual(casesMois(f).annee.map((c) => net(`${c.nom} ${c.valeur} ${c.detail}`)), ['Mois trop chaud +4,2°C Juin, record depuis 1959', 'Sous la normale −0,8°C Février', 'Mois trop sec −61 % Mai, 2e depuis 1959', 'Mois trop arrosé +140 % Octobre']);
const egaux = { ...f, mois: f.mois.map((m, i) => (i === 6 ? { ...m, zoneT: f.mois[5].zoneT } : m)) };
assert.equal(net(casesMois(egaux).annee[0].detail), 'Juin et juillet, records');
assert.deepEqual(rangsMois(f.mois[4], 1959).map(net), ['2e mois de mai le plus sec depuis 1959']);
assert.deepEqual([couleurMois('temperature', -0.1), couleurMois('temperature', 0), couleurMois('temperature', 9)], ['#a9cdea', '#fbd77a', '#7a0c2e']);
const v = villesMois(f, [['Lyon', 45.76, 4.84, '69'], ['Perpignan', 42.699, 2.895, '66']], () => true);
assert.deepEqual([v.length, v[0].nom, v[0].t[5]], [1, 'Perpignan', 4.2]);
const texte = texteMois(f, v, 'en France');
assert.doesNotMatch(texte + sourceMois(f), /undefined|NaN|null|demain| -\d/);
assert.match(net(texte), /À Perpignan : Janvier : \+1,2°C, pluie \+80 %/);
assert.equal(estEntiere(f), false);
assert.equal(sujetMois('2026-12-26', f, 'en France').length, 1);
assert.equal(sujetMois('2026-08-26', f, 'en France').length, 0);
console.log(net(texte).slice(0, 700));
