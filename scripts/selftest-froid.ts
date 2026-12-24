// Heures de froid des vergers (Actu, Studio Presse) : périodes, sommes, comparaison, textes, contrôle, couleurs.
// npx tsx --conditions=react-server scripts/selftest-froid.ts
import assert from 'node:assert/strict';
import { bilanFroid, bornesFroid, ecrireFroid, habituel, pastilleFroid, propositionsFroid, saisonDe, stationsFroid, sujetFroid, verifierFroid, type HeuresFroid, type StationFroid } from '../src/lib/carte-meteo/froid';
import { rangHiver, sommeHiver } from '../src/lib/carte-meteo/froid-serveur';
import { PALETTES_FROID } from '../src/lib/carte-meteo/palettes-affiche';
import { contraste } from '../src/lib/carte-meteo/affiche-controle';
import { HABILLAGES } from '../src/lib/carte-meteo/affiche-style';

const b = (d: string, fin: string) => Object.values(bornesFroid(d, fin)).join(' ');
assert.deepEqual(['2026-10-20', '2026-11-09', '2026-11-10', '2026-12-23', '2027-02-10', '2027-03-20', '2028-03-31', '2027-07-01'].map((f) => b('auto', f)), [
  '2026-10-01 2026-10-20', '2026-10-01 2026-11-09', '2026-11-01 2026-11-10', '2026-11-01 2026-12-23', '2026-11-01 2027-02-10', '2026-11-01 2027-02-28', '2027-11-01 2028-02-29', '2026-11-01 2027-02-28']);
assert.equal(b('octobre', '2026-12-23'), '2026-10-01 2026-12-23');
assert.equal(b('dernier', '2026-12-23'), '2025-11-01 2026-02-28');
assert.equal(b('2019-11-01_2020-02-29', '2026-12-23'), '2019-11-01 2020-02-29');
// Deux hivers, date impossible, avant 2010, futur : la période habituelle.
for (const x of ['2019-11-01_2020-12-01', '2021-02-29_2021-03-01', '2009-11-01_2010-02-01', '2026-12-01_2027-01-05', '2026-06-01_2026-07-01', 'n’importe quoi']) assert.equal(b(x, '2026-12-23'), '2026-11-01 2026-12-23', x);
assert.deepEqual(['2026-10-01', '2027-03-31', '2026-09-30'].map(saisonDe), [2026, 2026, 2025]);

assert.deepEqual(['2026-10-01', '2026-12-31', '2027-01-01', '2027-02-28', '2028-02-29', '2027-03-01', '2027-03-31'].map(rangHiver), [0, 91, 92, 150, 151, 152, 182]);
const h = new Uint8Array(400).fill(10);
assert.equal(sommeHiver(h, 183, 150, 152, 2027), 20);
assert.equal(sommeHiver(h, 183, 150, 152, 2028), 30);
h[0] = 255;
assert.equal(sommeHiver(h, 0, 0, 99, 2027), 1000);
for (let i = 0; i < 6; i++) h[i] = 255;
assert.equal(sommeHiver(h, 0, 0, 99, 2027), -1);

const station = (v: number, base: number, alt = 40, x: Partial<StationFroid> = {}): StationFroid => ({ id: String(Math.random()), nom: 'PERPIGNAN', dep: '66', lat: 42.7, lon: 2.9, alt, v, h: null, exacte: false, hivers: Array.from({ length: 10 }, (_, i) => base + (i - 4.5) * 10), ...x });
assert.equal(Math.round(habituel(station(1, 300))!), 300);
assert.equal(habituel(station(1, 300, 40, { hivers: [1, 2, 3, 4, 5, 6, 7, -1, -1, -1] })), null);
assert.deepEqual(stationsFroid([station(180, 300), station(180, 300, 40, { hivers: [] })], 'ecart').map((s) => s.v), [-120]);
assert.deepEqual([ecrireFroid('nombre', 180), ecrireFroid('ecart', -120), ecrireFroid('ecart', 0)].map((x) => x.join(' ')), ['180 h', '−120 h', '0 h']);
// La montagne ne compte pas dans la moyenne des vergers.
const zone = [station(180, 300), station(200, 300), station(220, 300), station(1200, 1300, 1600)];
const bilan = bilanFroid(zone)!;
assert.deepEqual([bilan.valeur, Math.round(bilan.habituel), bilan.extreme, bilan.net, bilan.n, bilan.plaine], [200, 300, true, true, 3, true]);
assert.equal(bilanFroid([station(1200, 1300, 1600)])!.plaine, false);
assert.equal(bilanFroid([]), null);

const f: HeuresFroid = { du: '2026-11-01', au: '2026-12-23', min: '2010-10-01', max: '2026-12-23', saison: 2026 };
const t = propositionsFroid(f, zone, 'sur les Pyrénées-Orientales', false)!.observees;
assert.equal(t.titre, 'Vergers : jamais aussi peu de froid en 10 ans dans les Pyrénées-Orientales\nEn plaine : [200 heures] au lieu de 300 (−100)');
assert.equal(t.sous, 'Heures à moins de 7,2°C du 1er novembre au 23 décembre 2026, comparées aux 10 hivers précédents');
assert.deepEqual(pastilleFroid(f), ['HEURES DE FROID', 'DU 01/11 AU 23/12']);
for (const [v, debut] of [[265, 'Vergers : moins de froid que d’habitude'], [280, 'Vergers : un peu moins de froid que d’habitude'], [320, 'Vergers : un peu plus de froid que d’habitude'], [300, 'Vergers : autant de froid que d’habitude'], [335, 'Vergers : plus de froid que d’habitude'], [400, 'Vergers : jamais autant de froid en 10 ans']] as const) for (const lieu of ['en France', 'en Provence-Alpes-Côte d’Azur']) for (const g of [f, { ...f, du: '2015-11-01', au: '2016-02-29', saison: 2015 }]) {
  const s = [station(v, 300), station(v, 300), station(v, 300)];
  const p = propositionsFroid(g, s, lieu, true)!.observees;
  assert.equal(p.titre.split('\n')[0], `${debut}${lieu === 'en France' ? '' : ` ${lieu}`}`);
  const k = verifierFroid({ rapport: g, stations: s, total: 1200, titre: p.titre, sous: p.sous, pied: 'Source : Météo-France', saisi: false, maintenant: Date.parse('2026-12-24T20:00:00Z') });
  assert.equal(k.reduce((a, x) => a + x.points, 0), 45);
  assert.deepEqual(k.filter((x) => x.obtenus < x.points).map((x) => `${x.libelle} : ${p.titre} / ${p.sous}`), []);
}
assert.ok(verifierFroid({ rapport: f, stations: zone, total: 1200, titre: 'Vergers\n[999 heures]', sous: t.sous, pied: '', saisi: false, maintenant: Date.parse('2026-12-24T20:00:00Z') }).some((x) => x.bloque));
assert.equal(sujetFroid(f, zone, 'en France', true)[0].carte, 'froid');
assert.equal(sujetFroid(f, [station(300, 300)], 'en France', true).length, 0);

const encre = [1, 3, 5].map((i) => parseInt(HABILLAGES.journal.encreSurClair.slice(i, i + 2), 16));
for (const [vue, valeurs] of [['nombre', [0, 60, 150, 250, 350, 500, 700, 900, 1100, 1500, 2500]], ['ecart', [-450, -250, -150, -70, 0, 70, 150, 250, 450]]] as const) for (const x of valeurs) {
  const fond = PALETTES_FROID[vue].rvb(x);
  assert.ok(Math.max(contraste([255, 255, 255], fond), contraste(encre, fond)) >= 3, `contraste ${vue} ${x}`);
}
console.log('✓ heures de froid');
