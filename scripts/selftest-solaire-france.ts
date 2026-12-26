import assert from 'node:assert/strict';
import { bilanSolaire, ecrireSolaire, pastilleSolaireFrance, propositionsSolaire, retirerIsolees, stationSolaire, stationsSolaire, sujetSolaire, verifierSolaire, type SolaireFrance, type StationSolaire } from '../src/lib/carte-meteo/solaire-france';
import type { Solaire } from '../src/lib/carte-meteo/energie-solaire';
import { paletteSolaire } from '../src/lib/carte-meteo/palettes-affiche';

const f: SolaireFrance = { du: '2026-01-01', au: '2026-12-24', min: '1991-01-01', max: '2026-12-24', periode: 'janv', annee: 2026, annees: [2026, 2025], enCours: true };
const s = (id: string, v: number, record: 1 | 0 | -1 = 0, dep = '66', lat = 43, lon = 2): StationSolaire =>
  ({ id, nom: id, dep, lat, lon, alt: 10, v, h: null, exacte: false, kwh: 1000 + 10 * v, moyenne: 1000, record });
const texte = (l: StationSolaire[], g = f, vue: 'ecart' | 'kwh' = 'ecart') => propositionsSolaire(g, vue, l, 'en France', true)!.observees.titre;

// Record : il faut 20 ans de mesures et presque aucun jour estimé.
const base = (mouilles: number, secs: number, total: number, estimes: number) =>
  ({ id: 'a', nom: 'A', dep: '66', alt: 1, cumul: [1100], normale: [1000], rang: { mouilles, secs, total, depuis: '1980' }, estimes }) as unknown as Solaire;
assert.deepEqual([stationSolaire(base(1, 46, 46, 0), 1, 1).record, stationSolaire(base(1, 46, 46, 0), 1, 1).moment, stationSolaire(base(1, 46, 46, 0), 1, 1).v], [1, 'record en 46 ans', 10]);
assert.deepEqual([stationSolaire(base(1, 46, 46, 18), 1, 1).record, stationSolaire(base(1, 46, 46, 18), 1, 1).moment], [0, 'estimation, 18 jours sans mesure']);
assert.deepEqual([stationSolaire(base(1, 15, 15, 0), 1, 1).record, stationSolaire(base(1, 15, 15, 0), 1, 1).moment], [0, undefined]);
assert.equal(stationSolaire(base(30, 1, 30, 0), 1, 1).record, -1);
assert.equal(stationSolaire(base(3, 44, 46, 0), 1, 1).record, 0);

// Titre : l'écart, puis le nombre de stations record, le même que celui des étoiles.
const l = [s('a', 12, 1), s('b', 10, 1), s('c', 8)];
assert.deepEqual(bilanSolaire(l), { n: 3, ecart: 10, kwh: 1100, records: 2, recordsBas: 0 });
assert.match(texte(l), /^Énergie solaire : du jamais vu en France\n\[\+10 %\] par rapport à la moyenne\n★ Jamais autant à ces dates : record dans 2 stations sur 3$/);
assert.match(texte([s('a', -8), s('b', -6), s('c', -7, -1)]), /^Moins d’énergie solaire[^\n]+\n\[−7 %\][^\n]+\n★ Jamais aussi peu à ces dates : record dans 1 station sur 3$/);
assert.match(texte([s('a', 1), s('b', -1)]), /dans la moyenne en France\n\[0 %\][^\n]+$/);
assert.match(texte([s('a', 5, 1)]), /record de la station$/);
assert.match(texte(l, { ...f, enCours: false, annee: 2022, au: '2022-12-31' }), /année record en France[\s\S]*en un an/);
assert.match(texte([]), /Aucune station/);
assert.deepEqual(pastilleSolaireFrance({ ...f, enCours: false }), ['ÉNERGIE SOLAIRE', 'ANNÉE 2026']);
assert.deepEqual(ecrireSolaire('ecart', -3.4), ['−3', '%']);
assert.equal(ecrireSolaire('kwh', 1326.4)[0].replace(/\s/g, ''), '1326');
assert.equal(stationsSolaire(l, 'kwh')[0].v, 1120);

// Un capteur déréglé au milieu de stations d'accord est écarté.
const grille = Array.from({ length: 25 }, (_, i) => s(`g${i}`, i === 12 ? 24 : 10, 0, '66', 43 + Math.floor(i / 5), (i % 5) * 1.4));
const r = retirerIsolees(grille, false);
assert.deepEqual([r.gardees.length, r.ecartees.map((x) => x.nom)], [24, ['g12']]);
assert.equal(retirerIsolees(grille.map((x) => ({ ...x, v: x.id === 'g12' ? 18 : 10 })), false).ecartees.length, 0);

// Légende : au plus neuf repères, dans l'ordre, pour trois mois d'hiver comme pour une année.
for (const v of [[40, 230], [900, 1720], [300, 620], [1200, 1201]]) {
  const p = paletteSolaire('kwh', v).reperes.map((x) => x.t);
  assert.ok(p.length >= 3 && p.length <= 9 && p[0] <= v[0] && p[p.length - 1] >= v[1], `${v} : ${p}`);
}

const verif = verifierSolaire({ rapport: f, vue: 'ecart', stations: l, total: 80, titre: texte(l), sous: propositionsSolaire(f, 'ecart', l, 'en France', true)!.observees.sous, pied: 'Source : Météo-France', saisi: false, maintenant: Date.parse('2026-12-26T10:00:00Z') });
for (const x of verif) assert.equal(x.obtenus, x.points, x.libelle);
assert.equal(sujetSolaire(f, l, 'en France', true).length, 1);
assert.equal(sujetSolaire(f, [s('a', 2)], 'en France', true).length, 0);
console.log('Énergie solaire en France : tout est bon');
