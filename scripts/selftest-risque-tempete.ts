import assert from 'node:assert/strict';
import fs from 'node:fs';
import { carteRisque, casesRisque, CLASSES_RISQUE, lireRisque, niveauRisque, risqueDeZone, sousRisque, sousRisqueZone, sujetRisque, texteRisque, titreRisque, valeurEn, villesRisque, type FichierRisque, type VilleGps } from '../src/lib/carte-meteo/risque-tempete';

const g = { nord: 51.75, ouest: -6, pas: 0.25, lignes: 44, colonnes: 66 };
const N = g.lignes * g.colonnes;
/** Risque fort au nord-ouest seulement (au nord de 47°, à l'ouest de 0°). */
const champ = (fort: number, faible: number) => Array.from({ length: N }, (_, i) => (g.nord - Math.floor(i / g.colonnes) * g.pas >= 47 && g.ouest + (i % g.colonnes) * g.pas <= 0 ? fort : faible));
const dates = Array.from({ length: 10 }, (_, i) => new Date(Date.UTC(2026, 11, 27 + i)).toISOString().slice(0, 10));
const f: FichierRisque = {
  run: '2026-12-26T12:00:00Z', membres: 50, seuils: [80, 100, 120], dates, grille: g,
  periodes: [3, 5, 7, 10].map((j) => ({ jours: j, risque: [champ(90, 10), champ(30 + j, 0), champ(4, 0)], mediane: champ(92, 41), haute: champ(118, 63) })),
  jours: dates.map((_, d) => [champ(50, 5), champ(d === 1 ? 28 : 6, 0), champ(2, 0)]),
};
const T = Date.parse('2026-12-26T21:00:00Z');
assert.ok(lireRisque(f, T));
assert.equal(lireRisque(f, T + 48 * 3_600_000), null, 'calcul trop ancien');
assert.equal(lireRisque({ ...f, membres: 12 }, T), null);
assert.equal(lireRisque({ ...f, periodes: f.periodes.slice(1) }, T), null);
assert.equal(lireRisque({ ...f, jours: f.jours.map((j) => j.map((x) => x.map(() => 101))) }, T), null);
assert.equal(lireRisque(null, T), null);

const rampe = Array.from({ length: N }, (_, i) => i % g.colonnes);
assert.ok(Math.abs(valeurEn(g, rampe, 46.1, -5.625) - 1.5) < 1e-9, 'interpolation');
assert.ok(Number.isFinite(valeurEn(g, rampe, 60, 40)), 'hors grille');

const gps = JSON.parse(fs.readFileSync('public/villes-gps.json', 'utf8')) as VilleGps[];
assert.ok(gps.length > 1000 && new Set(gps.map((v) => v[1])).size === 96 && gps.every((v) => v[2] > 41 && v[2] < 51.3 && v[3] > -5.3 && v[3] < 9.7));

const r = risqueDeZone(f, gps, 3, 100, null, () => true)!;
assert.equal(r.bilan.pire.risque, 33);
assert.equal(r.bilan.ville.nom, 'Perpignan');
assert.equal(r.bilan.expose, '2026-12-28');
assert.equal(r.bilan.pire.mediane, 90);
assert.equal(r.bilan.au, '2026-12-29');
assert.ok(titreRisque(r.bilan).endsWith(`${r.bilan.pire.nom} : 33 %`.replace(/ ([:%])/g, '\u00a0$1')) || titreRisque(r.bilan).replace(/[\u00a0\u202f]/g, ' ').endsWith(`${r.bilan.pire.nom} : 33 %`));
assert.equal(sousRisque(r.bilan, 'en France').replace(/[\u00a0\u202f]/g, ' '), 'Rafales de 100 km/h ou plus, du 27 au 29 décembre, en France');
assert.match(sousRisque(risqueDeZone(f, gps, 7, 100, null, () => true)!.bilan, 'en France').replace(/[\u00a0\u202f]/g, ' '), /du 27 décembre au 2 janvier/);
assert.equal(casesRisque(r.bilan).annee[3].valeur, 'lundi');
assert.ok(!/demain/i.test(texteRisque(r.bilan, 'en France', r.villes.slice(0, 5))));
const v = villesRisque(r, ['Paris', 'Brest']);
assert.deepEqual([v[0].nom, v[1], v[2].nom], ['Perpignan', r.bilan.pire, 'Paris']);
assert.equal(new Set(v).size, v.length);
assert.equal(sujetRisque(r.bilan, 'en France')[0].carte, 'risque-tempete');
// Département au calme : pas de sujet, et la carte dit « très faible ».
const po = risqueDeZone(f, gps, 3, 100, new Set(['66']), (lat, lon) => lat < 42.9 && lon > 1.8 && lon < 3.2)!;
assert.equal(po.bilan.max, 0);
assert.ok(po.pas < 0.02 && po.points.length < 35_000);
assert.equal(sousRisqueZone(po.bilan, 'Pyrénées-Orientales').replace(/[\u00a0\u202f]/g, ' '), 'Rafales dès 100 km/h, 27 déc. au 29 déc., Pyrénées-Orientales');
assert.match(titreRisque(po.bilan), /Très faible partout/);
assert.deepEqual(sujetRisque(po.bilan, 'x'), []);
assert.equal(casesRisque(po.bilan).annee[3].valeur, 'aucun');
assert.match(titreRisque(risqueDeZone(f, gps, 5, 80, null, () => true)!.bilan), /^Risque de coup de vent sur 5 jours/);
assert.equal(risqueDeZone(f, gps, 4, 100, null, () => true), null);
const c = carteRisque(r, v);
assert.ok(c.points.length > 10_000 && c.points.length < 35_000 && c.legende.length === CLASSES_RISQUE.length);
assert.deepEqual([0, 5, 20, 45, 79, 100].map(niveauRisque), ['très faible', 'faible', 'modéré', 'élevé', 'fort', 'très fort']);
console.log('risque-tempete : ok');
