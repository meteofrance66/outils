import { strict as assert } from 'node:assert';
import sharp from 'sharp';
import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { COULEURS_GIF, FichierGif, reglageSuivant } from '../src/lib/carte-meteo/gif-images';

// Un fond en dégradé avec un titre immobile, et une pastille qui se déplace : ce que montrent nos vidéos.
const L = 160;
const H = 120;
const image = (k: number) => {
  const d = new Uint8ClampedArray(L * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < L; x++) {
      const o = (y * L + x) * 4;
      const dedans = Math.hypot(x - (20 + k * 9), y - 70) < 12;
      const titre = y > 8 && y < 20 && x > 10 && x < 110 && (x >> 2) % 2 === 0;
      const c = dedans ? [224, 0, 32] : titre ? [20, 20, 20] : [150 + (x * 80) / L, 180 + (y * 60) / H, 235];
      d.set([...c, 255], o);
    }
  return d;
};
async function principal() {
  const n = 12;
  const toutes = new Uint8Array(L * H * 4 * n);
  for (let k = 0; k < n; k++) toutes.set(image(k), k * L * H * 4);
  const palette = quantize(toutes, COULEURS_GIF);
  const gif = new FichierGif(GIFEncoder, palette, L, H);
  // Images 5 et 6 identiques : une seule écrite, deux fois plus longue. 0,07 s : l'arrondi au centième ne s'accumule pas.
  const montrees = Array.from({ length: n }, (_, k) => (k === 6 ? 5 : k));
  for (const k of montrees) gif.ajouter(image(k), 0.0725);
  const octets = gif.finir();
  assert.equal(gif.images, n - 1, 'une image identique à la précédente n’est pas réécrite');

  const meta = await sharp(Buffer.from(octets), { animated: true }).metadata();
  assert.equal(meta.pages, n - 1);
  assert.equal(meta.width, L);
  assert.equal(meta.loop, 0, 'boucle sans fin');
  const total = meta.delay!.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - n * 72.5) <= 10, `durée ${total} ms`);
  assert.ok(meta.delay![5] >= 140, 'image identique : affichée deux fois plus longtemps');

  // Chaque image relue ressemble à l'original (palette et tolérance comprises), partout, y compris là où la pastille est passée.
  const { data, info } = await sharp(Buffer.from(octets), { animated: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const parImage = L * H * info.channels;
  const vraies = montrees.filter((k, i) => i === 0 || k !== montrees[i - 1]);
  vraies.forEach((k, i) => {
    const voulu = image(k);
    let pire = 0;
    for (let p = 0; p < L * H; p++) for (let c = 0; c < 3; c++) pire = Math.max(pire, Math.abs(data[i * parImage + p * info.channels + c] - voulu[p * 4 + c]));
    assert.ok(pire <= 22, `image ${i} : écart ${pire}`);
  });

  // Le même film, toutes images entières : nettement plus lourd.
  const entier = GIFEncoder();
  for (let k = 0; k < n; k++) entier.writeFrame(applyPalette(image(k), palette), L, H, { ...(k ? {} : { palette }), delay: 70 });
  entier.finish();
  assert.ok(octets.length < entier.bytes().length * 0.5, `${octets.length} octets contre ${entier.bytes().length}`);

  // Dégradé doux dans une palette pauvre : la trame garde la bonne couleur en moyenne, sans marches visibles.
  const doux = new Uint8ClampedArray(256 * 64 * 4);
  for (let p = 0; p < 256 * 64; p++) doux.set([20, 60, 100 + ((p % 256) * 40) / 256, 255], p * 4);
  const peu = Array.from({ length: 6 }, (_, i) => [20, 60, 100 + i * 8]);
  const g2 = new FichierGif(GIFEncoder, peu, 256, 64);
  g2.ajouter(doux, 1);
  g2.ajouter(doux, 1);
  const lu = await sharp(Buffer.from(g2.finir())).ensureAlpha().raw().toBuffer();
  assert.equal(g2.images, 1);
  for (let x = 0; x + 8 <= 256; x += 8) {
    let somme = 0;
    let attendu = 0;
    for (let y = 0; y < 64; y++) for (let i = 0; i < 8; i++) {
      somme += lu[(y * 256 + x + i) * 4 + 2];
      attendu += doux[(y * 256 + x + i) * 4 + 2];
    }
    assert.ok(Math.abs(somme - attendu) / 512 < 3, `dégradé, colonne ${x} : ${somme / 512} au lieu de ${attendu / 512}`);
  }

  const mini = { nombre: 90, cote: 480 };
  const plein = { nombre: 300, cote: 960 };
  assert.equal(reglageSuivant(plein, 12e6, 15e6, mini), null);
  assert.equal(reglageSuivant(plein, 16e6, 15e6, mini), null, '10 % de marge');
  const r = reglageSuivant(plein, 30e6, 15e6, mini)!;
  assert.ok(r.nombre < 300 && r.nombre > 180 && r.cote < 960 && r.cote >= 760, JSON.stringify(r));
  assert.ok((r.nombre / 300) * (r.cote / 960) ** 2 <= 0.5, 'assez réduit pour tenir dans le poids voulu');
  assert.deepEqual(reglageSuivant(plein, 900e6, 15e6, mini), mini);
  assert.equal(reglageSuivant(mini, 90e6, 15e6, mini), null);
  console.log(`selftest-gif : OK (${octets.length} octets au lieu de ${entier.bytes().length})`);
}
principal().catch((e) => {
  console.error(e);
  process.exit(1);
});
