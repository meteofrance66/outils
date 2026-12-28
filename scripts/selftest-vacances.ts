import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bilanRoutes, pointsMeteoRoutes, sourceRoutes, sousRoutes, sujetVacances, texteRoutes, titreRoutes, type DangerPrevu } from '../src/lib/carte-meteo/meteo-routes';
import { dangersDepartement, parHeure, reponseRoutes, type PointDangers } from '../src/lib/carte-meteo/meteo-routes-serveur';
import { instantParis } from '../src/lib/carte-meteo/obs-pictos';
import { grandJour, grandsJours, prochainGrandJour } from '../src/lib/carte-meteo/vacances';
import { TRONCONS } from '../src/lib/carte-meteo/vent-routes-serveur';

const net = (s: string) => s.replace(/\s/g, ' ');
assert.deepEqual(grandsJours('2026-12-28').map((g) => [g.jour, g.nom, g.zones]), [['2027-01-02', 'Retours des vacances de Noël', ''], ['2027-01-03', 'Retours des vacances de Noël', '']]);
assert.equal(grandJour('2027-01-04'), null, 'la rentrée n’est pas un jour de retour');
assert.deepEqual([grandJour('2027-02-20')?.nom, grandJour('2027-02-20')?.zones], ['Départs et retours des vacances d’hiver', 'départs de la zone B, retours de la zone C']);
assert.equal(grandJour('2027-07-24')?.nom, 'Trajets des vacances d’été');
assert.equal(grandJour('2027-07-21'), null);
assert.deepEqual([grandJour('2027-08-28')?.nom, grandJour('2027-09-01')?.nom], ['Retours des vacances d’été', 'Retours des vacances d’été']);
assert.equal(grandJour('2028-05-01')?.nom, 'Retours des vacances de printemps', 'rentrée un mardi');
assert.match(net(prochainGrandJour('2027-01-10')), /départs des vacances d’hiver, samedi 6 février \(départs de la zone C\)\. .* à partir du samedi 30 janvier\./);
assert.doesNotMatch(prochainGrandJour('2030-01-01'), /undefined/);

// Pas de trois heures ramené à une heure : le total de pluie est gardé, la rafale n'est pas lissée.
const t0 = instantParis('2027-01-02', 1);
const routes66 = TRONCONS.filter((t) => t[1] === '66');
const fichier = {
  columns: { values: ['temperature_c', 'dewpoint_c', 'humidity_pct', 'precipitation_mm', 'snowfall_mm', 'cloud_cover_pct', 'cloud_low_pct', 'wind_speed_kmh', 'wind_gust_kmh', 'wind_direction_deg'] },
  communes: routes66.map((t, i) => [`66${i}`, t[5], [], 1000, t[3], t[4], 0]),
  forecast: Array.from({ length: 10 }, (_, k) => [new Date(t0 + k * 3 * 3_600_000).toISOString(), [[k === 1 ? 3 : 0, -2, 90, k === 3 ? 6 : 0, k === 3 ? 6 : 0, 100, null, 10, k === 5 ? 120 : 20, 315]]]),
} as never;
const h = parHeure(fichier, '66');
assert.equal(h.forecast.length, 28);
assert.deepEqual([1, 2, 3].map((k) => h.forecast[k][1][0][0]), [1, 2, 3]);
assert.equal(h.forecast.reduce((s, x) => s + (x[1][0][3] ?? 0), 0), 6);
assert.equal(Math.max(...h.forecast.map((x) => x[1][0][8] ?? 0)), 120);
const lu = dangersDepartement(h, '66');
assert.deepEqual(lu.jours, ['2027-01-02']);
const tranches = lu.points[0].j['2027-01-02'];
assert.ok(tranches.every(Boolean), 'toutes les tranches sont remplies');
assert.ok(tranches.flat().some((d) => d![0] === 1 && d![1] === 3 && d![2] === 2), 'deux centimètres par heure');

// Neige faible par temps de gel : pas de fausse pluie verglaçante. Gel limite : rien ; gel net sur route mouillée : « modéré » au plus.
const cas = (temp: number, phase: number) => {
  const f = { ...(fichier as { communes: unknown }), columns: { values: ['temperature_c', 'dewpoint_c', 'humidity_pct', 'precipitation_mm', 'snowfall_mm', 'cloud_cover_pct', 'cloud_low_pct', 'wind_speed_kmh', 'wind_gust_kmh', 'wind_direction_deg', 'snow_phase_code'] },
    forecast: Array.from({ length: 10 }, (_, k) => [new Date(t0 + k * 3 * 3_600_000).toISOString(), [[temp, temp - 1, 93, k === 3 ? 0.9 : 0, k === 3 && phase === 3 ? 0.08 : 0, 100, null, 10, 20, 315, k === 3 ? phase : 0]]]) } as never;
  return Math.max(0, ...dangersDepartement(parHeure(f, '66'), '66', true).points[0].j['2027-01-02'].flat().filter((d) => d![0] === 0).map((d) => d![1]));
};
assert.deepEqual([cas(-2, 3), cas(0.4, 1), cas(-3, 1)], [0, 0, 2]);

const neige: DangerPrevu[] = [[1, 2, 0.8, 8]];
const jours = ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
const base = { passage: '2026-12-28T00:00:00Z|', jours, points: TRONCONS.map((t, i): PointDangers => ({ i, j: Object.fromEntries(jours.map((j) => [j, Array.from({ length: 6 }, () => (t[1] === '51' ? neige : []))])) })) };
const maintenant = Date.parse('2026-12-28T10:00:00Z');
const r = reponseRoutes([{ modele: 'cep', base }], null, '', '', maintenant, true)!;
assert.deepEqual([r.jour, r.jours, r.modele, r.vacances?.nom], ['2027-01-02', ['2027-01-02', '2027-01-03'], 'CEP', 'Retours des vacances de Noël']);
assert.equal(reponseRoutes([{ modele: 'arpege', base }], null, '', '', maintenant)!.jour, '2026-12-31', 'carte ordinaire inchangée');
const proche = reponseRoutes([{ modele: 'arpege', base }, { modele: 'cep', base }], null, '2027-01-03', '', maintenant, true)!;
assert.deepEqual([proche.jour, proche.modele], ['2027-01-03', 'ARPEGE 0,1°'], 'Météo-France d’abord');
const b = bilanRoutes(pointsMeteoRoutes(JSON.parse(readFileSync('public/autoroutes.json', 'utf8')), r))!;
assert.match(net(titreRoutes(b, r.vacances)), /^Retours des vacances de Noël Attention à la neige$/);
assert.match(net(sousRoutes(r, 'en France')), /Samedi 2 janvier.*tendance/);
assert.match(net(sourceRoutes(r)), /^Prévision du Centre européen/);
assert.match(net(sourceRoutes(proche)), /^Prévision Météo-France/);
const texte = net(texteRoutes(r, b, 'en France', []));
assert.match(texte, /C’est une tendance/);
assert.doesNotMatch(texte, /Météo-France|undefined|NaN|demain/);
assert.equal(sujetVacances(r, b, 'en France').length, 1);
assert.equal(sujetVacances({ ...r, vacances: undefined }, b, 'en France').length, 0);
console.log('Vacances : OK');
