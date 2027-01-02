import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heuresDe, pireVisibilite, reponseBrouillard, visibiliteDepartement } from '../src/lib/carte-meteo/brouillard-serveur';
import { bilanBrouillard, carteBrouillard, ecrireVisibilite, heuresBrouillard, sousBrouillard, sujetBrouillard, texteBrouillard, titreBrouillard, type PointBrouillard } from '../src/lib/carte-meteo/brouillard';
import { bilanRoutes, carteRoutes, casesRoutes, dangerEnClair, lieuxRoutes, niveauBrouillard, niveauNeige, niveauPluie, niveauVent, palierVent, pires, pointsMeteoRoutes, sourceRoutes, sousRoutes, sujetRoutes, texteRoutes, titreRoutes, type DangerPrevu, type RoutesPrevues } from '../src/lib/carte-meteo/meteo-routes';
import { dangersDepartement, reponseRoutes, type PointDangers } from '../src/lib/carte-meteo/meteo-routes-serveur';
import { instantParis } from '../src/lib/carte-meteo/obs-pictos';
import { TRONCONS } from '../src/lib/carte-meteo/vent-routes-serveur';

const net = (s: string) => s.replace(/\s/g, ' ');
const interdit = /undefined|NaN|null|demain/;
assert.deepEqual([999, 1000, 499, 500, 199, 200].map(niveauBrouillard), [1, 0, 2, 1, 3, 2]);
assert.deepEqual([49, 50, 65, 100].map(niveauVent), [0, 1, 2, 3]);
assert.deepEqual([1.9, 2, 4, 8].map(niveauPluie), [0, 1, 2, 3]);
assert.deepEqual([niveauNeige(3, 2), niveauNeige(0.5, 1), niveauNeige(2, -1)], [0, 2, 3]);
// Une seule ligne par danger, la plus gênante ; le brouillard le plus épais est la plus petite visibilité.
assert.deepEqual(pires([[2, 2, 400, 7], [2, 2, 300, 8], [3, 3, 105, 15], [3, 2, 70, 9]]), [[3, 3, 105, 15], [2, 2, 300, 8]]);
assert.equal(dangerEnClair([2, 3, 60, 7]), 'brouillard, visibilité inférieure à 100 m vers 7h00');
assert.equal(dangerEnClair([4, 1, 2.5, 7]), 'pluie, 2,5 mm en une heure vers 7h00');
// Vent de côté de 5 en 5 km/h, au palier du dessous.
assert.deepEqual([82, 80, 79, 104, 100].map(palierVent), [80, 80, 75, 100, 100]);
assert.equal(dangerEnClair([3, 2, 82, 15]), 'vent de côté de 80 km/h vers 15h00');

const troncons = JSON.parse(readFileSync('public/autoroutes.json', 'utf8'));
const base: RoutesPrevues = { jour: '2026-12-28', jours: ['2026-12-28'], periode: 'journee', periodes: ['journee', 'matin'], de: 5, a: 23, modele: 'AROME 0,01°', passage: '2026-12-27T21:00:00Z', brouillard: true, troncons: [] };
const par: Record<string, DangerPrevu[]> = { '66': [[3, 2, 82, 15]], '51': [[0, 3, 3, 7], [2, 2, 300, 8]], '47': [[2, 3, 100, 8]], '59': [[4, 1, 2.4, 10]] };
const r = { ...base, troncons: TRONCONS.map((t) => par[t[1]] ?? []) };
const points = pointsMeteoRoutes(troncons, r);
const b = bilanRoutes(points)!;
assert.equal(points.length, TRONCONS.length);
assert.equal(b.pire.dep, '51');
assert.equal(b.ville?.dangers[0][2], 82);
assert.deepEqual(new Set(b.parDanger.map((x) => x.danger)), new Set(['brouillard', 'verglas', 'vent']));
assert.ok(b.prudence > 50 && b.risque < b.km / 5);
const lieux = lieuxRoutes(points, 0.5);
assert.equal(lieux[1].lieu, 'Perpignan');
const c = carteRoutes(points, lieux, b);
assert.deepEqual([c.villes[1].grand, c.villes[1].petit, c.villes[1].nom], ['Vent', '80 km/h', 'A9 Perpignan']);
assert.equal(c.legende.length, 6);
const calme = bilanRoutes(pointsMeteoRoutes(troncons, { ...base, troncons: TRONCONS.map(() => []) }))!;
assert.match(net(titreRoutes(calme)), /Pas de gêne prévue$/);
for (const x of [b, calme]) assert.doesNotMatch([titreRoutes(x), sousRoutes(r, 'en France'), sourceRoutes(r), texteRoutes(r, x, 'en France', lieux), JSON.stringify(casesRoutes(x))].join(), interdit);
assert.equal(sujetRoutes(r.jour, b, 'en France').length, 1);
assert.equal(sujetRoutes(r.jour, calme, 'en France').length, 0);
assert.equal(bilanRoutes([]), null);

// Un faux fichier de département : pluie verglaçante à 8 h, rafales d'ouest à 15 h.
const [, , , lat, lon] = TRONCONS.find((t) => t[1] === '66')!;
const t0 = instantParis('2026-12-28', 0);
const fichier = {
  columns: { values: ['temperature_c', 'dewpoint_c', 'humidity_pct', 'precipitation_mm', 'snowfall_mm', 'cloud_low_pct', 'wind_speed_kmh', 'wind_gust_kmh', 'wind_direction_deg'] },
  communes: TRONCONS.filter((t) => t[1] === '66').map((t, i) => [`66${i}`, t[5], [], 1000, t[3], t[4], 0]), points: [[lat, lon, 0, 30]],
  forecast: Array.from({ length: 25 }, (_, h) => [new Date(t0 + h * 3_600_000).toISOString(), [[h < 10 ? -3 : 8, h < 10 ? -3 : 0, 90, h === 8 ? 1.5 : 0, 0, 100, 10, h === 15 ? 120 : 20, 315]]]),
} as never;
const dep = dangersDepartement(fichier, '66');
assert.deepEqual(dep.jours, ['2026-12-28']);
const j = dep.points[0].j['2026-12-28'];
assert.equal(j.length, 6);
assert.ok(j[0]!.some((d) => d[0] === 0 && d[1] === 3 && d[3] === 8), 'verglas à 8 h');
assert.ok(dep.points.some((p) => p.j['2026-12-28'][3]!.some((d) => d[0] === 3 && d[3] === 15)), 'vent à 15 h');
// Tous les tronçons, avec un brouillard à 7 h ; l'après-midi, le matin n'est plus compté.
const prets = [{ modele: 'arome' as const, base: { passage: '2026-12-27T21:00:00Z|', jours: ['2026-12-28'], points: TRONCONS.map((_, i): PointDangers => ({ i, j: { '2026-12-28': [[[0, 2, 2, 7]], [], [], [[3, 1, 55, 15]], [], []] } })) } }];
const heures = (v: (h: number) => number): [number, number][] => Array.from({ length: 48 }, (_, h) => [t0 / 3_600_000 + h, v(h)]);
const serie = (v: (h: number) => number) => ({ h0: t0 / 3_600_000, m: heures(v).map((x) => x[1]) });
assert.deepEqual(heuresDe({ h0: 10, m: [500, -1, 900] }), [[10, 500], [12, 900]]);
const brume = { passage: 'x', jours: ['2026-12-28', '2026-12-29'], points: TRONCONS.map((_, i) => ({ i, ...serie((h) => (h === 7 ? 150 : 9000)) })) };
const matin = reponseRoutes(prets, brume, '', 'matin', t0 + 3_600_000)!;
assert.deepEqual([matin.de, matin.a, matin.brouillard, matin.troncons[0]], [5, 11, true, [[2, 3, 150, 7], [0, 2, 2, 7]]]);
const tard = reponseRoutes(prets, null, '', 'matin', t0 + 12 * 3_600_000)!;
assert.deepEqual([tard.periode, tard.de, tard.brouillard, tard.periodes.includes('matin'), tard.troncons[0]], ['journee', 11, false, false, [[3, 1, 55, 15]]]);
assert.match(sourceRoutes(tard), /brouillard non calculé/);
assert.equal(reponseRoutes([{ ...prets[0], base: { ...prets[0].base, points: prets[0].base.points.slice(0, 100) } }], null, '', '', t0), null);

// Brouillard.
const vis = visibiliteDepartement({ columns: { values: ['visibility_km'] }, communes: [['66136', 'Perpignan', [], 120000, 42.7, 2.9, 0]], forecast: [[new Date(t0).toISOString(), [[12.3]]], [new Date(t0 + 7_200_000).toISOString(), [[0.123]]]] } as never, '66').points[0];
assert.deepEqual([vis.lieu?.nom, vis.m], ['Perpignan', [5000, -1, 120]]);
assert.deepEqual(pireVisibilite(heures((h) => (h >= 6 && h <= 9 ? (h === 7 ? 80 : 700) : 9000)), t0 + 4 * 3_600_000, t0 + 11 * 3_600_000), { metres: 80, de: 6, a: 9 });
assert.equal(pireVisibilite(heures(() => 9000).slice(0, 6), t0 + 4 * 3_600_000, t0 + 11 * 3_600_000), null);
const lieu = (i: number) => ({ nom: i ? `V${i}` : 'Perpignan', dep: '66', lat: 42.7, lon: 2.9, alt: 30, hab: 1000 - i });
const pb = reponseBrouillard({ ...brume, points: Array.from({ length: 1200 }, (_, i) => ({ lieu: lieu(i), ...serie((h) => (i < 300 && h === 8 ? 400 : 9000)) })) }, '', t0)!;
assert.deepEqual([pb.cle, pb.choix.length, pb.points[0].metres, pb.points[0].de], ['2026-12-28-matin', 4, 400, 8]);
assert.equal(reponseBrouillard(null, '', t0), null);
const villes = pb.points.slice(0, 5) as PointBrouillard[];
const bb = bilanBrouillard(pb.points, villes)!;
assert.equal(bb.brouillard, 25);
assert.deepEqual([60, 340, 1400, 9000].map(ecrireVisibilite), ['moins de 100 m', '300 m', '1,5 km', 'plus de 5 km']);
assert.equal(heuresBrouillard(villes[0]), 'vers 8 h');
assert.equal(carteBrouillard(pb.points, villes, bb, 'en France').villes[0].grand, '400 m');
assert.doesNotMatch([titreBrouillard(bb, 'en France'), sousBrouillard(pb, 'en France'), texteBrouillard(pb, bb, 'en France', villes)].join(), interdit);
assert.equal(sujetBrouillard(pb, bb, 'en France').length, 1);
console.log(net(texteRoutes(r, b, 'en France', lieux.slice(0, 5))), '\n', net(sujetRoutes(r.jour, b, 'en France')[0].titre), '\n', net(texteBrouillard(pb, bb, 'en France', villes)));
