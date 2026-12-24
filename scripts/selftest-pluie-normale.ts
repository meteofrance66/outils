// Pluie par rapport à la normale (Actu, Studio Presse) : totaux, normale des mêmes dates, villes, textes, contrôle.
// npx tsx --conditions=react-server scripts/selftest-pluie-normale.ts
import assert from 'node:assert/strict';
import { versLambert2e } from '../src/lib/neige-france/donnees';
import { bilanPluie, chercheurDeMaille, coinsMaille, ecartPluie, lieuxMailles, pourcentSigne, propositionsRapport, verifierRapport, type RapportPluie } from '../src/lib/carte-meteo/pluie-normale';
import { sommes } from '../src/lib/carte-meteo/pluie-normale-sim';
import { PALETTE_RAPPORT } from '../src/lib/carte-meteo/palettes-affiche';
import { contraste } from '../src/lib/carte-meteo/affiche-controle';
import { HABILLAGES } from '../src/lib/carte-meteo/affiche-style';

// Deux mailles, du 27 février au 2 mars 2028 (année bissextile) puis 2027 : la normale suit la date, 29 février compris seulement s'il existe.
const normales = new Uint16Array(366 * 2);
for (let j = 0; j < 366; j++) normales.set([j * 10, 100], j * 2);
const jours = new Int16Array(10 * 2).map((_, i) => (i % 2 ? 5 : 10));
const s28 = sommes({ debut: '2028-02-25', n: 2, jours, normales }, '2028-02-28', '2028-03-01');
assert.deepEqual(s28, { pluie: [30, 15], normale: [58 + 59 + 60, 30] });
const s27 = sommes({ debut: '2027-02-25', n: 2, jours, normales }, '2027-02-28', '2027-03-01');
assert.deepEqual(s27, { pluie: [20, 10], normale: [58 + 60, 20] });

assert.deepEqual([ecartPluie(150, 100), ecartPluie(0, 100), ecartPluie(77, 100), ecartPluie(50, 19)], [50, -100, -23, null]);
assert.deepEqual([31, -18, 0, -0.0].map(pourcentSigne), ['+31', '−18', '0', '0']);

// Mailles autour de Perpignan : la ville tombe dans la sienne, un lieu en mer juste à côté prend la plus proche, un lieu lointain aucune.
const [px, py] = versLambert2e(2.895, 42.699);
const [x0, y0] = [Math.round(px / 80) * 80, Math.round(py / 80) * 80];
const mailles = { x: [x0 - 80, x0, x0 - 80, x0], y: [y0, y0, y0 + 80, y0 + 80], pluie: [100, 180, 300, 900], normale: [400, 450, 400, 500], deps: ['66', '66', '66 11', '11'] };
const maille = chercheurDeMaille(mailles);
assert.equal(maille(42.699, 2.895), 1);
assert.equal(maille(42.699, 2.99), 1);
assert.equal(maille(48.85, 2.35), null);
const [lon, lat] = coinsMaille(x0, y0, 0)[0];
assert.equal(maille(lat, lon), 1);
assert.equal(coinsMaille(x0, y0).length, 4);

// Zone : moyenne de la pluie et de la normale, pas moyenne des pourcentages ; une maille à cheval compte dans ses deux départements.
assert.equal(bilanPluie(mailles, null)!.ecart, Math.round((1480 / 1750 - 1) * 100));
assert.equal(bilanPluie(mailles, new Set(['66']))!.ecart, Math.round((580 / 1250 - 1) * 100));
assert.equal(bilanPluie(mailles, new Set(['11']))!.ecart, Math.round((1200 / 900 - 1) * 100));
assert.equal(bilanPluie(mailles, new Set(['75'])), null);

const perpignan = { nom: 'Perpignan', lat: 42.699, lon: 2.895, alt: 30, dep: '66' };
const [lonN, latN] = coinsMaille(x0, y0 + 80, 0)[0];
const lieux = lieuxMailles(mailles, [perpignan, perpignan, { nom: 'Leucate', lat: latN, lon: lonN, alt: 5, dep: '11' }, { nom: 'Paris', lat: 48.85, lon: 2.35, alt: 40, dep: '75' }], (i) => ecartPluie(mailles.pluie[i], mailles.normale[i]));
assert.deepEqual(lieux.map((l) => [l.nom, l.v]), [['Perpignan', -60], ['Leucate', 80]]);

const rapport: RapportPluie = { du: '2026-12-01', au: '2026-12-22', min: '2025-11-18', max: '2026-12-22', mailles };
const bilan = bilanPluie(mailles, null)!;
const p = propositionsRapport(rapport, bilan, lieux, 'en France', true)!.observees;
assert.equal(p.titre, 'Moins de pluie que la normale\nEn moyenne : [−15 %], 37,0 mm au lieu de 43,8 mm\nDe [−60 %] à Perpignan à [+80 %] à Leucate');
assert.equal(p.sous, 'Du 1er au 22 décembre 2026, par rapport aux mêmes dates de 1991 à 2020');
assert.match(propositionsRapport(rapport, { ...bilan, ecart: 4 }, lieux, 'en Occitanie', false)!.observees.titre, /^Pluie proche de la normale en Occitanie\n/);
assert.match(propositionsRapport(rapport, { ...bilan, ecart: 40 }, lieux.slice(0, 1), 'en France', false)!.observees.titre, /^Plus de pluie que la normale\nEn moyenne : \[\+40 %\][^\n]*$/);
assert.equal(propositionsRapport(rapport, { ...bilan, ecart: null }, lieux, 'en France', true), null);

const complet = { ...rapport, mailles: { ...mailles, x: Array(9892).fill(0) } };
const controle = (titre: string, saisi = false) => verifierRapport({ rapport: complet, bilan, titre, sous: p.sous, pied: 'Source : Météo-France', saisi, maintenant: Date.parse('2026-12-24T10:00:00Z') });
const v = controle(p.titre);
assert.deepEqual(v.filter((x) => x.obtenus < x.points).map((x) => x.libelle), []);
assert.deepEqual([v.filter((x) => x.categorie === 'meteo').reduce((s, x) => s + x.points, 0), v.filter((x) => x.categorie === 'editorial').reduce((s, x) => s + x.points, 0)], [30, 15]);
assert.ok(controle(p.titre.replace('−15', '−35')).some((x) => x.bloque));
assert.ok(!controle('Mon titre', true).some((x) => x.bloque));

// Palette : sec en rouge, normale claire, arrosé en bleu ; seuils inclus dans la classe au-dessus ; texte lisible sur chaque couleur.
const rouge = (x: number) => { const [r, , b] = PALETTE_RAPPORT.rvb(x); return r - b; };
assert.ok(rouge(-80) > 80 && rouge(150) < -40 && Math.abs(rouge(0)) < 40);
assert.deepEqual(PALETTE_RAPPORT.rvb(-10), PALETTE_RAPPORT.rvb(9));
assert.notDeepEqual(PALETTE_RAPPORT.rvb(-11), PALETTE_RAPPORT.rvb(-10));
assert.equal(PALETTE_RAPPORT.table().length, 401 * 3);
const encre = [1, 3, 5].map((i) => parseInt(HABILLAGES.journal.encreSurClair.slice(i, i + 2), 16));
for (const x of [-80, -30, -15, 0, 15, 30, 70, 150]) assert.ok(Math.max(contraste([255, 255, 255], PALETTE_RAPPORT.rvb(x)), contraste(encre, PALETTE_RAPPORT.rvb(x))) >= 4.5, `contraste ${x}`);
console.log('✓ pluie par rapport à la normale');
