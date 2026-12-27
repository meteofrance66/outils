import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { bilanProduction, carteProduction, casesProduction, extremesDevant, pointsDuJour, sourceProduction, sujetProduction, texteProduction, titreProduction, type FichierSolaire, type LieuSolaire } from '../src/lib/carte-meteo/production-solaire';
import { encoreUtile } from '../src/lib/carte-meteo/production-solaire-serveur';
import { aVille, bilanMer, cadreDesPlages, carteMer, casesMer, depuisOctet, PLAGES, plagesEspacees, rvbMer, sourceMer, sujetMer, texteMer, titreMer, versOctet, type MerDuJour, type PointMer } from '../src/lib/carte-meteo/temperature-mer';
import { auLarge, lireEcarts, lireMer, lirePng } from '../src/lib/carte-meteo/temperature-mer-serveur';

const net = (s: string) => s.replace(/\s/g, ' ');
const interdit = /undefined|NaN|null|demain|Open/;

// PNG : les cinq filtres redonnent l'image de départ.
const [L, H] = [40, 25];
const brut = Buffer.alloc(L * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) brut.set([0, 200 + ((x * 3 + y * 5) % 50), (x * y) % 256, x > 30 ? 0 : 255], (y * L + x) * 4);
const lignes: Buffer[] = [];
for (let y = 0; y < H; y++) {
  const f = y % 5;
  const l = Buffer.alloc(L * 4 + 1);
  l[0] = f;
  for (let x = 0; x < L * 4; x++) {
    const v = (yy: number, xx: number) => (yy < 0 || xx < 0 ? 0 : brut[yy * L * 4 + xx]);
    const [a, h, d] = [v(y, x - 4), v(y - 1, x), v(y - 1, x - 4)];
    const p = a + h - d;
    const [pa, ph, pd] = [Math.abs(p - a), Math.abs(p - h), Math.abs(p - d)];
    l[x + 1] = v(y, x) - [0, a, h, (a + h) >> 1, pa <= ph && pa <= pd ? a : ph <= pd ? h : d][f];
  }
  lignes.push(l);
}
const morceau = (nom: string, d: Buffer) => {
  const t = Buffer.alloc(4);
  t.writeUInt32BE(d.length);
  return Buffer.concat([t, Buffer.from(nom), d, Buffer.alloc(4)]);
};
const entete = Buffer.alloc(13);
entete.writeUInt32BE(L, 0);
entete.writeUInt32BE(H, 4);
entete.set([8, 6, 0, 0, 0], 8);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), morceau('IHDR', entete), morceau('IDAT', deflateSync(Buffer.concat(lignes))), morceau('IEND', Buffer.alloc(0))]);
const lue = lirePng(png);
assert.deepEqual([lue.largeur, lue.hauteur], [L, H]);
assert.ok(Buffer.from(lue.rva).equals(brut));
assert.throws(() => lirePng(Buffer.from('<html>pas une image</html>')));

// Une mer à 15°C partout, sauf une terre à l'est de 4°E : les plages de l'ouest seulement.
const [W2, H2] = [1251, 801];
const mer15 = new Uint8Array(W2 * H2 * 4);
for (let y = 0; y < H2; y++) for (let x = 0; x < (W2 * 14) / 25; x++) mer15.set([0, 250, 0, 255], (y * W2 + x) * 4);
const bornes = { ouest: -10, est: 15, nord: 55, sud: 39 };
const vue = lireMer({ largeur: W2, hauteur: H2, rva: mer15 }, bornes, [[42.7, 3.05, 0.6], [42.7, 3.1, 0.8]]);
assert.ok(vue.points.every((p) => p.t === 15 && p.lon < 4.2));
assert.equal(vue.points.find((p) => p.nom === 'Canet-en-Roussillon')?.ecart, 0.7);
assert.equal(vue.points.find((p) => p.nom === 'Brest')?.ecart, null);
const o = Buffer.from(vue.grille.octets, 'base64');
assert.equal(o.length, vue.grille.largeur * vue.grille.hauteur);
assert.ok(Math.abs(depuisOctet(o[vue.grille.largeur * 10 + 100])! - 15) < 0.1 && depuisOctet(o[600]) === null);
assert.equal(versOctet(null), 0);
assert.equal(auLarge([[20, 12]]), null);
assert.equal(auLarge([[1, 10], [2, 12], [16, 40]]), 11);
assert.equal(lireEcarts('2026-12-25T09:00:00Z,41.0,-6.0,NaN\n'), null);
assert.equal(lireEcarts('2026-12-25T09:00:00Z,42.6,3.1,0.787\n'.repeat(1001))?.jour, '2026-12-25');
for (let t = -2; t <= 36; t += 0.5) assert.ok(rvbMer(t).every((x) => x >= 0 && x <= 255));
assert.equal(new Set(PLAGES.map((p) => p[0])).size, PLAGES.length);
assert.deepEqual(['Nice', 'Le Barcarès', 'Les Sables-d’Olonne', 'La Baule'].map(aVille), ['à Nice', 'au Barcarès', 'aux Sables-d’Olonne', 'à La Baule']);

const plage = (nom: string, dep: string, t: number, ecart: number | null): PointMer => ({ nom, dep, lat: 43, lon: 3, t, ecart });
const plages = [plage('Canet-en-Roussillon', '66', 14.6, 0.7), plage('Nice', '06', 15.8, 0.9), plage('Dunkerque', '59', 10.2, 0.2)];
const m: MerDuJour = { jour: '2026-12-26', jourEcart: '2026-12-25', points: plages, grille: vue.grille };
const b = bilanMer(plages)!;
assert.equal(net(titreMer(b)), 'Quelle est la température de la mer ? 15,8°C à Nice, 10,2°C à Dunkerque');
assert.ok(Math.abs(b.ecart! - 0.6) < 1e-9 && Math.abs(b.mediterranee! - 15.2) < 1e-9 && b.ouest === 10.2);
assert.equal(bilanMer([]), null);
const toutes = PLAGES.map(([nom, dep, lat, lon]): PointMer => ({ nom, dep, lat, lon, t: 14, ecart: null }));
const ordre = plagesEspacees(toutes);
assert.equal(ordre.length, PLAGES.length);
assert.ok(ordre[0].nom === 'Canet-en-Roussillon' && ordre.findIndex((p) => p.nom === 'Banyuls-sur-Mer') > 15);
assert.ok(toutes.every((p) => ((c) => p.lat > c[0] && p.lat < c[1] && p.lon > c[2] && p.lon < c[3])(cadreDesPlages(toutes))));
assert.equal(carteMer(plages, b).legende.length, 6);
for (const l of [plages, [plages[0]], plages.map((p) => ({ ...p, ecart: null }))]) {
  const x = bilanMer(l)!;
  assert.doesNotMatch([titreMer(x), texteMer(m, x, 'en France', l), sourceMer(m), JSON.stringify([casesMer(x), carteMer(l, x), sujetMer(m, x, 'en France')])].join(), interdit);
}

// Production solaire.
const lieu = (nom: string, dep: string, hab: number, kwh: number[]): LieuSolaire => [nom, dep, 43, 3, hab, kwh.map((k) => k * 0.8), kwh];
const f: FichierSolaire = { run: '2026-12-27T00:00:00Z', maj: '2026-12-27T06:00:00Z', jours: ['2026-12-27', '2026-12-28'], points: [lieu('Perpignan', '66', 121000, [1.6, 2.61]), lieu('Lyon', '69', 519000, [0.7, 0.58]), lieu('Lille', '59', 238000, [1.4, 4.1])] };
const p = pointsDuJour(f, '2026-12-28', new Map([['66|Perpignan', 30]]));
assert.deepEqual([p[0].kwh, p[0].alt, p[1].kwh], [2.61, 30, 0.58]);
const s = bilanProduction(p, p)!;
assert.deepEqual([s.ville.nom, s.haut.nom, s.bas.nom], ['Perpignan', 'Lille', 'Lyon']);
assert.equal(net(titreProduction(s, 3)), 'Que vont produire les panneaux solaires ? 12 kWh à Lille, 1,7 kWh à Lyon');
const longue = { ...s, bas: { ...s.bas, nom: 'Amélie-les-Bains-Palalda' } };
assert.equal(net(titreProduction(longue, 3)), 'Que vont produire les panneaux solaires ? De 1,7 à 12 kWh dans la journée');
for (const kwc of [1, 3, 6, 9] as const) assert.doesNotMatch([titreProduction(s, kwc), texteProduction('2026-12-28', s, kwc, 'en France', p), sourceProduction(f), JSON.stringify([casesProduction(s, kwc), carteProduction(p, p, s, kwc)])].join(), interdit);
assert.equal(sujetProduction('2026-12-28', s, 'en France').length, 1);
assert.equal(bilanProduction([], []), null);
// Les villes citées par le titre sont en tête, même la moins peuplée.
const foule = Array.from({ length: 40 }, (_, i) => ({ ...p[1], nom: `V${i}`, kwh: 2 + (i === 35 ? 3 : i === 38 ? -1.5 : 0) }));
const bf = bilanProduction(foule, foule)!;
assert.deepEqual(extremesDevant(foule, bf).slice(0, 3).map((x) => x.nom), ['V0', 'V35', 'V38']);
assert.equal(extremesDevant(foule, bf).length, 40);
const grand = { ...f, points: Array.from({ length: 1200 }, () => f.points[0]) };
assert.deepEqual(encoreUtile(grand, Date.parse('2026-12-27T10:00:00Z'))?.jours, ['2026-12-27', '2026-12-28']);
const soir = encoreUtile(grand, Date.parse('2026-12-27T17:00:00Z'))!;
assert.deepEqual([soir.jours, soir.points[0][6]], [['2026-12-28'], [2.61]]);
assert.equal(encoreUtile(grand, Date.parse('2026-12-30T10:00:00Z')), null);
assert.equal(encoreUtile(f, Date.parse('2026-12-27T10:00:00Z')), null);
console.log('Température de la mer et production solaire : OK');
