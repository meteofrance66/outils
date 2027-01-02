/** Neige en 3D : relief, neige au sol, neige fraîche et fonte. Lancer : npx tsx scripts/selftest-neige-3d.ts */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { PointsNeige } from '../src/lib/carte-meteo/sources';
import { arrondirNeige, calculerChamp, decoderRelief, lire, neigeAu, placeDans, type CadreRelief, type NeigeAuSol } from '../src/lib/neige-3d/calcul';
import { lieu3D, SECTEURS_3D, secteur3D, vueDeDepart } from '../src/lib/neige-3d/secteurs';
import { LIEUX_TEXTE, texteNeige3D } from '../src/lib/neige-3d/texte';
import MAILLES from '../src/lib/neige-3d/mailles.json';

const index = JSON.parse(readFileSync('public/geo/neige-3d/index.json', 'utf8')) as Record<string, CadreRelief>;
for (const s of SECTEURS_3D) {
  const c = index[s.id];
  const alt = decoderRelief(gunzipSync(readFileSync(`public/geo/neige-3d/${s.id}.bin`)), c.l, c.h);
  let min = 9999;
  let max = -9;
  for (const v of alt) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  assert.deepEqual([min, max], [c.min, c.max], s.id);
  for (const nom of s.lieux) {
    const l = lieu3D(nom);
    const { u, v } = placeDans(c, l.lat, l.lon);
    assert.ok(u > 0.01 && u < 0.99 && v > 0.01 && v < 0.99, `${nom} hors du secteur ${s.id}`);
  }
  // Prévisions : les points de PO, Aude et Ariège ne suffisent plus à l'ouest de l'Ariège ; neige au sol : des mailles SIM partout.
  assert.equal(s.massif, s.ouest < 0.8 ? 'pyrenees' : undefined, s.id);
  const dedans = (MAILLES as number[][]).filter((m) => m[2] < s.nord && m[2] > s.sud && m[3] > s.ouest && m[3] < s.est).length;
  assert.ok(dedans >= 12, `${s.id} : ${dedans} mailles SIM`);
}
assert.equal(new Set(SECTEURS_3D.map((s) => s.id)).size, SECTEURS_3D.length);
// Toute la chaîne : dans sa longueur en hauteur, de face (depuis le nord) en 16:9 ; les autres secteurs gardent la même vue.
assert.equal(vueDeDepart(secteur3D('chaine'), '16x9').azimut, 0);
assert.equal(vueDeDepart(secteur3D('chaine'), '4x5'), secteur3D('chaine').vue);
assert.equal(vueDeDepart(secteur3D('cerdagne-capcir'), '16x9'), secteur3D('cerdagne-capcir').vue);

const c = index['cerdagne-capcir'];
const mailles = (MAILLES as number[][]).map((m) => [m[2], m[3], m[4], Math.max(0, (m[4] - 1200) / 20)] as [number, number, number, number]);
const sol: NeigeAuSol = { jour: '2026-12-23', mailles, stations: [] };
const debut = Date.parse('2026-12-24T12:00:00Z');
const t = Array.from({ length: 10 }, (_, i) => new Date(debut + (i - 3) * 3600_000).toISOString());
/** Même pluie partout, température donnée au niveau de la mer. */
const points = (mm: number, mer: number): PointsNeige => {
  const lat = [42.4, 42.4, 42.65, 42.65, 42.5];
  const alt = [1200, 1500, 1800, 2000, 1600];
  return { modele: 'arome', runTime: '', debut: t[0], t, lat, lon: [1.8, 2.1, 1.8, 2.1, 1.95], alt, p: lat.map(() => t.map(() => mm)), tc: alt.map((a) => t.map(() => mer - 0.006 * a)) } as PointsNeige;
};
// 6 heures après l'instant présent (la 1re à 13 h) à 2 mm par heure ; 0 °C à 1500 m.
const fraiche = calculerChamp(points(2, 9), c, null, debut);
assert.equal(fraiche.t.length, 7);
assert.ok(fraiche.neige.length === 7 && fraiche.pluie.length === 7 && fraiche.t0.length === 7);
const fin = neigeAu(fraiche, 6);
assert.ok(Math.abs(lire(fin, 0.5, 0.5, 2400) - 12) < 0.05, String(lire(fin, 0.5, 0.5, 2400)));
assert.ok(lire(fin, 0.5, 0.5, 900) < 0.05);
assert.ok(Math.abs(lire(neigeAu(fraiche, 2.5), 0.3, 0.7, 2400) - 5) < 0.05);
// Neige au sol : elle augmente avec l'altitude, fond en bas et pas en haut.
const avec = calculerChamp(points(0, 15), c, sol, debut);
const [bas, haut] = [1600, 2700].map((z) => [lire(avec.neige[0], 0.5, 0.5, z), lire(avec.neige[6], 0.5, 0.5, z)]);
assert.ok(haut[0] > bas[0] && bas[0] > 1);
assert.ok(bas[1] < bas[0] - 1.5 && Math.abs(haut[1] - haut[0]) < 0.05, `${bas} ${haut}`);
// Une station qui mesure deux fois plus tire l'estimation vers le haut autour d'elle.
const station = { nom: 'Essai', lat: 42.52, lon: 1.98, alt: 2000, cm: 2 * lire(avec.neige[0], 0.5, 0.5, 2000), heure: t[3] };
const corrige = calculerChamp(points(0, 0), c, { ...sol, stations: [station] }, debut);
assert.ok(lire(corrige.neige[0], 0.5, 0.5, 2000) > 1.4 * lire(avec.neige[0], 0.5, 0.5, 2000));
assert.deepEqual([0.3, 7.4, 13, 62].map(arrondirNeige), [0, 7, 15, 60]);

// Texte à publier : lieu par lieu, « pas de neige » plutôt que 0 cm, au plus LIEUX_TEXTE lieux, typographie française.
const cerdagne = SECTEURS_3D.find((s) => s.id === 'cerdagne-capcir')!;
const epais = (bas: number, haut: number | null = null) => ({ bas, haut });
const lignes = cerdagne.lieux.map((nom, i) => ({ l: lieu3D(nom), debut: i === 0 ? epais(1, 10) : epais(0), fin: i === 0 ? epais(9, 25) : i === 1 ? epais(12) : epais(0) }));
const auSol = texteNeige3D({ auSol: true, ou: cerdagne.ou, sousTitre: 'Jusqu’à 20 cm de plus d’ici mercredi 6 janvier', jourFin: 'mercredi 6 janvier', lignes, source: 'Source.' });
const net = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
assert.match(net(auSol), /^❄️ Neige au sol en Cerdagne et en Capcir : jusqu’à 20 cm de plus d’ici mercredi 6 janvier\./);
assert.match(net(auSol), /⛷️ Font-Romeu \(1750 à 2213 m\) : 1 à 10 cm → 9 à 25 cm\n/);
assert.match(net(auSol), /⛷️ Les Angles \(1600 à 2400 m\) : pas de neige → 10 cm\n/);
assert.match(net(auSol), /⛷️ Formiguères \(1700 à 2350 m\) : pas de neige\n/);
assert.equal(auSol.split('\n').filter((l) => / : /.test(net(l)) && /\(\d+/.test(l)).length, Math.min(LIEUX_TEXTE, lignes.length));
assert.doesNotMatch(auSol, / [:!?;]|undefined|NaN/);
const texteFraiche = texteNeige3D({ auSol: false, ou: cerdagne.ou, sousTitre: '', jourFin: 'mercredi 6 janvier', lignes, source: 'Source.' });
assert.match(net(texteFraiche), /^🌨️ Neige fraîche attendue en Cerdagne et en Capcir\.\n\n📍 Lieu par lieu, d’ici mercredi 6 janvier :\n⛷️ Font-Romeu \(1750 à 2213 m\) : 9 à 25 cm\n/);
console.log('neige en 3D : OK');
