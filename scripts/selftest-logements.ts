import assert from 'node:assert/strict';
import {
  bilanChaleur, bilanFissures, bilanPrevision, carteChaleur, carteFissures, cartePrevision, classeJours, dedans, maillesDeZone, niveauFissure, sourceChaleur, sourceFissures, sourcePrevision, sousChaleur, sousFissures, sousPrevision,
  sujetChaleur, sujetFissures, texteChaleur, texteFissures, textePrevision, titreChaleur, titreFissures, titrePrevision, villesDeZone, type FichierChaleur, type FichierFissures, type FichierPrevision, type GrilleLogements,
} from '../src/lib/carte-meteo/logements';
import { previsionUtile } from '../src/lib/carte-meteo/logements-serveur';
import { depuisLambert2e, versLambert2e } from '../src/lib/neige-france/donnees';

const net = (s: string) => s.replace(/\s/g, ' ');
// Argile et sécheresse doivent se combiner.
assert.equal(niveauFissure(0, 20, 50, 0, 67), 0, 'peu argileux');
assert.equal(niveauFissure(60, 20, 100, 30, 67), 1, 'sécheresse courante');
assert.equal(niveauFissure(60, 20, 600, 0, 67), 1, 'sol humide, même record');
assert.equal(niveauFissure(60, 0, 100, 0, 67), 4, 'argile forte, record');
assert.equal(niveauFissure(0, 60, 100, 0, 67), 3, 'argile moyenne, record');
assert.equal(niveauFissure(60, 0, 100, 5, 67), 3, 'une fois sur 10');
assert.equal(niveauFissure(0, 60, 100, 5, 67), 2);
assert.equal(niveauFissure(60, 0, 100, 12, 67), 2, 'une fois sur 5');
assert.equal(niveauFissure(60, 0, 100, 14, 67), 1);
assert.deepEqual([0, 1, 14, 15, 39, 40, 69, 70].map(classeJours), [0, 1, 1, 2, 2, 3, 3, 4]);
assert.deepEqual([dedans(240, 'ordinaire'), dedans(239, 'ordinaire'), dedans(220, 'toit'), dedans(219, 'toit')], [26, 25, 26, 25], 'mêmes seuils que le calcul du serveur');

const xy = [[2.89, 42.69], [2.42, 42.62], [1.44, 43.6]].map(([lon, lat]) => versLambert2e(lon, lat).map(Math.round));
const [lon, lat] = depuisLambert2e(xy[0][0], xy[0][1]);
assert.ok(Math.abs(lon - 2.89) < 0.01 && Math.abs(lat - 42.69) < 0.01);
const g: GrilleLogements = { x: xy.map((p) => p[0]), y: xy.map((p) => p[1]), deps: ['66', '66', '31'], forte: [50, 0, 50], moyenne: [10, 5, 40] };
const communes = { '66': [['Perpignan', 42.69, 2.89, 30], ['Prades', 42.62, 2.42, 350], ['Font-Romeu', 42.5, 2.04, 1800]], '31': [['Toulouse', 43.6, 1.44, 150]] } as Record<string, [string, number, number, number][]>;
const toute = maillesDeZone(g, () => true);
const villes = villesDeZone(toute, [['Toulouse', 43.6, 1.44, '31'], ['Perpignan', 42.69, 2.89, '66']], communes, () => true);
assert.deepEqual(villes.map((v) => [v.nom, v.i]), [['Perpignan', 0], ['Toulouse', 2], ['Prades', 1]], 'Perpignan d’abord, pas de station de montagne');
assert.equal(maillesDeZone(g, (d) => d === '66').length, 2);

const f: FichierFissures = { du: '2026-07-01', au: '2026-09-30', v: [73, 200, 115], r: [1, 0, 30], n: 67 };
const b = bilanFissures(g, f, toute, villes)!;
assert.deepEqual([b.argile, b.eleve, b.tres, b.surveiller, b.recent, b.ville.niveau, b.ville.rang], [67, 33, 33, 0, false, 4, 2]);
assert.match(net(titreFissures(b, 'en France')), /Risque élevé sur 33 % de la France/);
assert.match(net(sousFissures(f, b, 'en France')), /^Été 2026/);
assert.equal(sujetFissures(b, 'en France').length, 0, 'pas de sujet du jour pour un été passé');
const f2 = { ...f, du: '2026-09-28', au: '2026-12-26' };
const b2 = bilanFissures(g, f2, toute, villes)!;
assert.equal(sujetFissures(b2, 'en France').length, 1);
assert.match(net(sousFissures(f2, b2, 'en France')), /Du 28 septembre 2026 au 26 décembre 2026/);

const c: FichierChaleur = { annee: 2026, au: '2026-12-26', a: [123, 60, 97], b: [94, 0, 82], normale: { a: [769, 300, 441], b: [402, 100, 149] } };
const bc = bilanChaleur(c, 'ordinaire', toute, villes)!;
assert.deepEqual([bc.ville.jours, bc.ville.normale, bc.moyenne, bc.normale, bc.touche, bc.pire.nom, bc.finie], [94, 40, 59, 22, 67, 'Perpignan', false]);
assert.match(net(titreChaleur(c, bc)), /94 jours de surchauffe à Perpignan/);
const p: FichierPrevision = { run: '2026-07-10T00:00:00+00:00', jours: ['2026-07-10', '2026-07-11', '2026-07-12', '2026-07-13'], m: [[255, 200, 262], [282, 210, 262], [250, 200, 200], [100, 100, 100]] };
const bp = bilanPrevision(p, 1, 'ordinaire', toute, villes)!;
assert.deepEqual([bp.chaud, bp.tres, bp.ville.t], [67, 67, 30]);
const froid = bilanPrevision(p, 3, 'toit', toute, villes)!;
assert.match(net(titrePrevision(froid, 'en France')), /Aucune surchauffe prévue/);
assert.equal(sujetChaleur(p, 3, froid, 'en France').length, 0);
assert.equal(sujetChaleur(p, 1, bp, 'en France').length, 1);
assert.deepEqual(previsionUtile(p, Date.parse('2026-07-11T08:00:00Z'))?.jours, p.jours.slice(1));
assert.equal(previsionUtile(p, Date.parse('2026-07-13T08:00:00Z')), null, 'prévision périmée');
const textes = [
  texteFissures(g, f, b, 'en France', villes), texteFissures(g, f2, b2, 'dans les Pyrénées-Orientales', villes), sourceFissures(), JSON.stringify(carteFissures(g, f, toute, villes, b, 'en France')),
  texteChaleur(c, bc, 'toit', 'en France', villes), sousChaleur(c, bc, 'ordinaire', 'en France'), sourceChaleur('toit'), JSON.stringify(carteChaleur(c, 'ordinaire', toute, villes, bc, 'en France')),
  textePrevision(p, 1, 'ordinaire', bp, 'en France', villes), textePrevision(p, 3, 'toit', froid, 'en France', villes), sousPrevision(p, 1, 'toit', 'en France'), sourcePrevision(p, 'toit'), JSON.stringify(cartePrevision(p, 1, 'toit', toute, villes, bp, 'en France')),
].join('\n');
assert.doesNotMatch(textes, /undefined|NaN|null|demain|°C\s?-/);
assert.match(net(texteFissures(g, f, b, 'en France', villes)), /pas un constat/);
console.log('Logements : OK');
