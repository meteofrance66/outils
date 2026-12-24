// Écarts à la normale (Actu, Studio Presse) : normale d'un jour, textes, contrôle. npx tsx scripts/selftest-ecart-normale.ts
import assert from 'node:assert/strict';
import { ecartMoyen, ecartSigne, normaleDuJour, normalePeriode, pastilleEcart, periodeEcart, propositionsEcart, type EcartNormale } from '../src/lib/carte-meteo/ecart-normale';
import { verifierTextes } from '../src/lib/carte-meteo/affiche-controle';
import { PALETTE_ECART } from '../src/lib/carte-meteo/palettes-affiche';

const tx = [8, 9, 13, 16, 20, 25, 28, 28, 23, 18, 12, 9];
const normales = Object.fromEntries(tx.map((v, i) => [String(i + 1), { tx: v }]));
const proche = (a: number | null, b: number, e = 0.06) => assert.ok(a != null && Math.abs(a - b) <= e, `${a} au lieu de ${b}`);
// Milieu du mois : la normale du mois ; entre deux mois : entre les deux, y compris d'une année à l'autre.
proche(normaleDuJour(normales, '2026-04-15', 'tx'), 16);
proche(normaleDuJour(normales, '2026-04-30', 'tx'), 18, 0.15);
proche(normaleDuJour(normales, '2026-12-31', 'tx'), 8.5, 0.05);
proche(normaleDuJour(normales, '2027-01-01', 'tx'), 8.5, 0.05);
assert.equal(normaleDuJour(normales, '2026-04-15', 'tn'), null);
assert.equal(normaleDuJour(undefined, '2026-04-15', 'tx'), null);
const avril = Array.from({ length: 30 }, (_, i) => `2026-04-${String(i + 1).padStart(2, '0')}`);
assert.equal(normalePeriode(normales, avril, 'tx'), 16);
assert.ok(normalePeriode(normales, avril.slice(0, 10), 'tx')! < 15.5);

assert.deepEqual([2.14, 0, -0.04, -1.5].map(ecartSigne), ['+2,1', '0,0', '0,0', '−1,5']);
const jour: EcartNormale = { mesure: 'moy', type: 'jour', du: '2026-12-23', au: '2026-12-23', entier: false };
const mois: EcartNormale = { mesure: 'maxi', type: 'mois', du: '2026-12-01', au: '2026-12-23', entier: false };
assert.equal(periodeEcart(jour), 'du mercredi 23 décembre 2026');
assert.equal(periodeEcart(mois), 'du 1er au 23 décembre 2026');
assert.equal(periodeEcart({ ...mois, du: '2026-10-01', au: '2026-10-31', entier: true }), 'd’octobre 2026');
assert.deepEqual(pastilleEcart(mois), ['DÉCEMBRE 2026', 'DU 1er AU 23']);

const releves = (v: number[]) => v.map((x, i) => ({ id: String(i), nom: ['CERET', 'EUS', 'PERPIGNAN', 'PRADES', 'ELNE', 'MONT LOUIS'][i], dep: '66', lat: 42, lon: 2, alt: i === 5 ? 1600 : 10, v: x, h: null, exacte: false }));
const doux = releves([3.4, -0.5, 1.2, 2, 1.4, 12]);
assert.equal(ecartMoyen(doux, 1000), 1.5);
const p = propositionsEcart(jour, doux, 1000, 'sur les Pyrénées-Orientales', false)!.observees;
assert.equal(p.titre, 'Températures au-dessus de la normale sur les Pyrénées-Orientales\nEn moyenne : [+1,5°C]\nLe plus fort écart : [+3,4°C] à Ceret');
assert.match(propositionsEcart(mois, releves([-3.4, 0.5, -1.2, -2, -1.4]), 1000, 'en France', true)!.observees.titre, /^Maximales au-dessous de la normale\nEn moyenne : \[−1,5°C\]\nLe plus fort écart : \[−3,4°C\] à Ceret \(Pyrénées-Orientales\)$/);
assert.match(propositionsEcart(jour, releves([0.4, -0.5, 0.2, 0, 0.1]), 1000, 'en France', true)!.observees.titre, /^Températures proches de la normale/);
// Le contrôle accepte l'écart moyen calculé, et bloque une valeur inventée.
const verifier = (titre: string) => verifierTextes({ titre, sous: p.sous, pied: 'Météo-France, interpolées', legende: '', stations: doux, altMax: 1000, mode: 'maxi', jour: -1, complete: true, jusqua: '2026-12-23T23:00:00Z', saisiAMain: false, admises: [1.5] });
assert.deepEqual(verifier(p.titre).filter((v) => v.obtenus < v.points).map((v) => v.libelle), []);
assert.ok(verifier(p.titre.replace('+1,5', '+7,5')).some((v) => v.bloque));
// Palette symétrique : bleu au-dessous, rouge au-dessus, clair à zéro.
const [f, z, c] = [-6, 0, 6].map(PALETTE_ECART.rvb);
assert.ok(f[2] > f[0] + 80 && c[0] > c[2] + 80 && Math.min(...z) > 230);
console.log('écarts à la normale : ok');
