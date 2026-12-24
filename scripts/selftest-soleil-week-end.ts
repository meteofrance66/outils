// Soleil du week-end (Actu, Studio Presse) : part de soleil, durée du jour, jours proposés, réponse, textes, sujet. npx tsx --conditions=react-server scripts/selftest-soleil-week-end.ts
import assert from 'node:assert/strict';
import { boutonSoleil, heuresSoleil, joursEnClair, joursWeekEnd, partSoleil, pastilleSoleil, propositionsSoleil, sujetSoleil, type Ciel } from '../src/lib/carte-meteo/soleil-week-end';
import { joursCouverts, pointsSoleil, reponseSoleil, type PointSoleil } from '../src/lib/carte-meteo/soleil-week-end-serveur';
import { verifierDonnees, verifierTextes } from '../src/lib/carte-meteo/affiche-controle';
import { PALETTE_SOLEIL_2J } from '../src/lib/carte-meteo/palettes-affiche';

const H = 3_600_000;
const ms = Date.parse;
// Ciel clair, voile élevé, ciel bas ; total seul (CEP) ; rien.
const ciel = (bas: number | null, moyens: number | null, hauts: number | null, total: number | null = null) => partSoleil({ bas, moyens, hauts, total });
assert.equal(ciel(0, 0, 0), 1);
assert.ok(ciel(0, 0, 100)! >= 0.6);
assert.ok(ciel(100, 0, 0)! <= 0.11 && ciel(0, 100, 0)! === 0);
assert.equal(ciel(null, null, null, 0), 1);
assert.ok(ciel(null, null, null, 100)! < 0.15);
assert.equal(ciel(null, null, null), null);

// Durée possible par ciel clair : environ 8 h à Perpignan fin décembre, plus de 14 h à Lille en juin ; le pas des échéances ne change rien.
const clair = (debut: string, pas: number, n: number, c: Partial<Ciel> = {}): Ciel[] => Array.from({ length: n }, (_, i) => ({ t: ms(debut) + i * pas * H, total: 0, bas: 0, moyens: 0, hauts: 0, ...c }));
const jour = (c: Ciel[], lat: number, lon: number, j: string) => heuresSoleil(c, lat, lon, ms(`${j}T00:00Z`), ms(`${j}T00:00Z`) + 24 * H)!;
const perpignan = jour(clair('2026-12-26T00:00Z', 1, 25), 42.7, 2.9, '2026-12-26');
assert.ok(perpignan > 7.5 && perpignan < 8.8, String(perpignan));
assert.ok(jour(clair('2026-06-20T00:00Z', 1, 25), 50.6, 3.1, '2026-06-20') > 14);
assert.ok(Math.abs(jour(clair('2026-12-26T00:00Z', 6, 5), 42.7, 2.9, '2026-12-26') - perpignan) < 0.01);
// Matin gris, après-midi clair : une partie seulement ; prévision qui commence après le lever ; trou.
const mixte = clair('2026-12-26T00:00Z', 1, 25).map((c) => (c.t < ms('2026-12-26T12:00Z') ? { ...c, bas: 100, moyens: 100 } : c));
assert.ok(jour(mixte, 42.7, 2.9, '2026-12-26') > 3 && jour(mixte, 42.7, 2.9, '2026-12-26') < 5);
assert.equal(jour(clair('2026-12-26T00:00Z', 1, 25, { total: null, bas: null, moyens: null, hauts: null }), 42.7, 2.9, '2026-12-26'), null);

// Jours proposés.
assert.deepEqual(joursWeekEnd('2026-12-24', 19), ['2026-12-26', '2026-12-27']);
assert.deepEqual(joursWeekEnd('2026-12-26', 10), ['2026-12-26', '2026-12-27']);
assert.deepEqual(joursWeekEnd('2026-12-26', 17), ['2026-12-27']);
assert.deepEqual(joursWeekEnd('2026-12-27', 10), ['2026-12-27']);
assert.deepEqual(joursWeekEnd('2026-12-27', 17), ['2027-01-02', '2027-01-03']);
assert.deepEqual(joursWeekEnd('2026-12-28', 8), ['2027-01-02', '2027-01-03']);
assert.deepEqual(joursCouverts(ms('2026-12-24T06:00Z'), ms('2026-12-28T12:00Z')), ['2026-12-26', '2026-12-27']);
assert.deepEqual(joursCouverts(ms('2026-12-26T12:00Z'), ms('2026-12-27T15:00Z')), []);
assert.equal(joursEnClair(['2026-12-26', '2026-12-27']), 'Samedi 26 et dimanche 27 décembre');
assert.equal(joursEnClair(['2027-01-30', '2027-01-31'].map((j) => j)), 'Samedi 30 et dimanche 31 janvier');
assert.equal(joursEnClair(['2027-07-31', '2027-08-01']), 'Samedi 31 juillet et dimanche 1er août');
assert.equal(boutonSoleil(['2026-12-26']), 'Samedi');

// Fichier départemental : une commune par carré de 10 km, la plus peuplée ; samedi clair, dimanche couvert.
const fichier = {
  columns: { values: ['temperature_c', 'cloud_cover_pct', 'cloud_low_pct', 'cloud_mid_pct', 'cloud_high_pct'] },
  communes: [['1', 'Petite', [], 100, 45, 3, 0], ['2', 'Grande', [], 5000, 45.01, 3.01, 1], ['3', 'Loin', [], 50, 45.5, 3.5, 0]] as [string, string, string[], number, number, number, number][],
  points: [[0, 45, 3, 500], [1, 45.01, 3.01, 480]] as [number, number, number, number][],
  forecast: Array.from({ length: 103 }, (_, i): [string, number[][]] => {
    const t = ms('2026-12-24T06:00Z') + i * H;
    const n = t >= ms('2026-12-27T00:00Z') ? 100 : 0;
    return [new Date(t).toISOString(), [[5, n, n, n, 0], [5, n, n, n, 0]]];
  }),
};
const lu = pointsSoleil(fichier, '15');
assert.deepEqual(lu.jours, ['2026-12-26', '2026-12-27']);
assert.deepEqual(lu.points.map((p) => p.nom).sort(), ['Grande', 'Loin']);
const grande = lu.points.find((p) => p.nom === 'Grande')!;
assert.ok(grande.jours['2026-12-26']! > 7 && grande.jours['2026-12-27'] === 0, JSON.stringify(grande));
assert.throws(() => pointsSoleil({ ...fichier, columns: { values: ['x'] } }, '15'));

// Réponse : deux jours additionnés, ou un seul ; rien si le week-end n'est pas entièrement couvert.
const points: PointSoleil[] = Array.from({ length: 300 }, (_, i) => ({ id: `c${i}`, nom: `Lieu ${i}`, dep: '15', lat: 45 + i / 1000, lon: 3, alt: 300, hab: 20_000 + i, jours: { '2026-12-26': i === 7 ? 7.6 : 3.2, '2026-12-27': i === 8 ? 0.4 : 2.4 } }));
const base = { passage: '2026-12-24T06:00:00Z|x', jours: ['2026-12-26', '2026-12-27'], points };
const jeudi = ms('2026-12-24T18:00Z');
const r = reponseSoleil('arpege', base, 'week-end', jeudi)!;
assert.equal(r.reponse.stations[0].nom, 'Lieu 7');
assert.equal(r.reponse.stations[0].v, 10);
assert.equal(r.reponse.stations[0].moment, 'samedi 8 h, dimanche 2 h');
assert.equal(r.reponse.stations.at(-1)!.nom, 'Lieu 8');
assert.equal(r.villes.length, 300);
const dimanche = reponseSoleil('arpege', base, '2026-12-27', jeudi)!.reponse;
assert.deepEqual([dimanche.soleil!.jours, dimanche.stations[0].v, dimanche.stations[0].moment], [['2026-12-27'], 2, '']);
assert.equal(reponseSoleil('arpege', { ...base, jours: ['2026-12-26'] }, '', jeudi), null);
assert.equal(reponseSoleil('cep', { ...base, points: points.slice(0, 20) }, '', jeudi), null);

// Textes : passent les contrôles, jamais « demain ».
const p = propositionsSoleil(r.reponse.soleil!, r.reponse.stations, 5000, 'en France', true)!.presse;
assert.equal(p.titre, 'Soleil du week-end\nLe plus : [10 h] à Lieu 7 (Cantal)\nLe moins : [3 h] à Lieu 8 (Cantal)');
assert.equal(p.sous, 'Samedi 26 et dimanche 27 décembre, total des deux jours');
assert.match(propositionsSoleil(dimanche.soleil!, dimanche.stations, 5000, 'dans le Cantal', false)!.presse.titre, /^Durée de soleil prévue dans le Cantal\n/);
assert.match(propositionsSoleil(r.reponse.soleil!, r.reponse.stations.map((s) => ({ ...s, v: 0 })), 5000, 'en France', true)!.presse.titre, /Presque pas de soleil/);
const controle = [
  ...verifierDonnees({ mode: 'maxi', jour: -1, complete: true, jusqua: r.reponse.jusqua, debut: r.reponse.debut, nStations: 300, maintenant: jeudi, ecartees: [], nbJours: 2 }),
  ...verifierTextes({ titre: p.titre, sous: p.sous, pied: 'Source : prévisions de Météo-France. Couleurs interpolées.', legende: '', stations: r.reponse.stations, altMax: 5000, mode: 'maxi', jour: -1, complete: true, jusqua: r.reponse.jusqua, debut: r.reponse.debut, saisiAMain: false }),
];
assert.deepEqual(controle.filter((v) => v.bloque || v.obtenus < v.points), []);
assert.deepEqual(pastilleSoleil(r.reponse.soleil!)[0], 'SOLEIL');
assert.equal(PALETTE_SOLEIL_2J.reperes.at(-1)!.t, 24);

// Sujet du Studio Presse : à quatre jours au plus.
const [sujet] = sujetSoleil({ soleil: r.reponse.soleil!, points: r.villes }, r.villes, 'en France', true, '2026-12-24');
assert.equal(sujet.carte, 'soleil-week-end');
assert.ok(sujet.note > 40 && sujet.note <= 75);
assert.ok(!/demain/i.test(JSON.stringify([sujet, p])));
assert.deepEqual(sujetSoleil({ soleil: r.reponse.soleil!, points: r.villes }, r.villes, 'en France', true, '2026-12-21'), []);
console.log('Soleil du week-end : tout est bon.', sujet.titre, '|', sujet.texte, '|', pastilleSoleil(r.reponse.soleil!)[1]);
