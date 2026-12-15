// Relief fin des Pyrénées (vidéo des chutes de neige : la neige suit l'altitude, vallée par vallée) : tuiles d'altitude « Terrarium »
// (Mapzen / AWS Terrain Tiles, données SRTM et autres sources publiques) au zoom 9 (≈ 220 m par pixel à 43° N).
// Usage : node scripts/relief-pyrenees.mjs
// Écrit public/geo/relief-pyrenees.png (niveaux de gris : altitude = valeur × 15 m, plafonnée à 3 825 m ; mer = 0) et
// public/geo/relief-pyrenees.json ({ x0, y0 } en pixels monde du zoom 7 (projection-france.ts), `parPixelMonde` pixels de l'image par pixel monde).
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const Z = 9;
const PAS = 15;
const NO = { lat: 43.75, lon: -2.3 };
const SE = { lat: 41.95, lon: 3.45 };
const tx = (lon) => ((lon + 180) / 360) * 2 ** Z;
const ty = (lat) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** Z;
};
const [x0, x1, y0, y1] = [Math.floor(tx(NO.lon)), Math.floor(tx(SE.lon)), Math.floor(ty(NO.lat)), Math.floor(ty(SE.lat))];
const L = (x1 - x0 + 1) * 256;
const H = (y1 - y0 + 1) * 256;
const sortie = Buffer.alloc(L * H);
for (let x = x0; x <= x1; x++) {
  for (let y = y0; y <= y1; y++) {
    const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`);
    if (!r.ok) throw new Error(`tuile ${x}/${y} : ${r.status}`);
    const { data } = await sharp(Buffer.from(await r.arrayBuffer())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let j = 0; j < 256; j++)
      for (let i = 0; i < 256; i++) {
        const o = (j * 256 + i) * 3;
        const alt = data[o] * 256 + data[o + 1] + data[o + 2] / 256 - 32768;
        sortie[((y - y0) * 256 + j) * L + (x - x0) * 256 + i] = Math.max(0, Math.min(255, Math.round(alt / PAS)));
      }
  }
}
await sharp(sortie, { raw: { width: L, height: H, channels: 1 } }).png({ compressionLevel: 9 }).toFile('public/geo/relief-pyrenees.png');
const parPixelMonde = 2 ** (Z - 7);
writeFileSync('public/geo/relief-pyrenees.json', JSON.stringify({ source: `AWS Terrain Tiles (Terrarium), zoom ${Z}`, x0: (x0 * 256) / parPixelMonde, y0: (y0 * 256) / parPixelMonde, parPixelMonde, pasMetres: PAS, largeur: L, hauteur: H }));
console.log(`relief-pyrenees.png : ${L} × ${H}`);
