// Le Canigou vu de Perpignan, calculé sur l'altitude réelle : tuiles « Terrarium » (AWS Terrain Tiles) au zoom 12 (≈ 28 m par pixel).
// Pour chaque direction, on suit la ligne de visée (courbure de la Terre comprise) ; chaque versant visible est éclairé et enneigé en altitude.
// Usage : node scripts/panorama-canigou.mjs   → écrit src/lib/carte-meteo/canigou.ts (image WebP et ligne de crête)
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const OEIL = { lat: 42.6886, lon: 2.8948, haut: 70 };
const AZ = [227, 257]; // degrés, du sud-ouest à l'ouest-sud-ouest
const L = 1080;
const RELIEF = 1.7; // hauteurs agrandies par rapport à une photo, comme au téléobjectif
const Z = 12;
const rad = Math.PI / 180;
const tx = (lon) => ((lon + 180) / 360) * 2 ** Z;
const ty = (lat) => (0.5 - Math.log((1 + Math.sin(lat * rad)) / (1 - Math.sin(lat * rad))) / (4 * Math.PI)) * 2 ** Z;
const [x0, x1, y0, y1] = [Math.floor(tx(2.1)), Math.floor(tx(2.95)), Math.floor(ty(42.75)), Math.floor(ty(42.28))];
const W = (x1 - x0 + 1) * 256;
const alt = new Float32Array(W * (y1 - y0 + 1) * 256);
await Promise.all(
  Array.from({ length: (x1 - x0 + 1) * (y1 - y0 + 1) }, async (_, k) => {
    const x = x0 + (k % (x1 - x0 + 1));
    const y = y0 + Math.floor(k / (x1 - x0 + 1));
    const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`);
    if (!r.ok) throw new Error(`tuile ${x}/${y} : ${r.status}`);
    const d = await sharp(Buffer.from(await r.arrayBuffer())).removeAlpha().raw().toBuffer();
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const o = (j * 256 + i) * 3;
      alt[((y - y0) * 256 + j) * W + (x - x0) * 256 + i] = d[o] * 256 + d[o + 1] + d[o + 2] / 256 - 32768;
    }
  }),
);
const H0 = alt.length / W;
const altitude = (px, py) => {
  const i = Math.floor(px), j = Math.floor(py);
  if (i < 0 || j < 0 || i >= W - 1 || j >= H0 - 1) return 0;
  const a = px - i, b = py - j, k = j * W + i;
  return (alt[k] * (1 - a) + alt[k + 1] * a) * (1 - b) + (alt[k + W] * (1 - a) + alt[k + W + 1] * a) * b;
};
const pixel = (lat, lon) => [(tx(lon) - x0) * 256 - 0.5, (ty(lat) - y0) * 256 - 0.5];

const parDegre = L / (AZ[1] - AZ[0]);
const S = 3; // suréchantillonnage
const HI = 260 * S;
const img = new Float32Array(L * S * HI * 4);
const horizon = [];
const m = 40075016 * Math.cos(42.52 * rad) / (2 ** Z * 256); // mètres par pixel
const lum = [-0.62, -0.35, 0.7]; // soleil au sud-est, repère est / sud / haut (y vers le sud)
const lerp = (a, b, f) => a.map((v, k) => v + (b[k] - v) * f);
const lisse = (a, b, x) => { const p = Math.max(0, Math.min(1, (x - a) / (b - a))); return p * p * (3 - 2 * p); };
let sommet = { h: 0 };
for (let c = 0; c < L * S; c++) {
  const az = (AZ[0] + (c / (L * S)) * (AZ[1] - AZ[0])) * rad;
  let bas = 0; // hauteur déjà couverte (pixels au-dessus de l'horizontale)
  for (let d = 3000; d < 62000; d += 25) {
    const lat = OEIL.lat + (d * Math.cos(az)) / 111195;
    const lon = OEIL.lon + (d * Math.sin(az)) / (111195 * Math.cos(((lat + OEIL.lat) / 2) * rad));
    const [px, py] = pixel(lat, lon);
    const h = altitude(px, py);
    const angle = Math.atan((h - OEIL.haut - (0.87 * d * d) / (2 * 6371000)) / d) / rad;
    const haut = angle * parDegre * RELIEF * S;
    if (haut <= bas) continue;
    const gx = (altitude(px + 1.5, py) - altitude(px - 1.5, py)) / (3 * m);
    const gy = (altitude(px, py + 1.5) - altitude(px, py - 1.5)) / (3 * m);
    const n = Math.hypot(gx, gy, 1);
    const eclat = Math.max(0, (-gx * -lum[0] * 1 + -gy * -lum[1] + lum[2]) / n / Math.hypot(...lum));
    const pente = Math.hypot(gx, gy);
    const neige = lisse(1350, 1950, h - Math.max(0, pente - 0.55) * 700);
    const roche = lerp([22, 42, 78], [86, 116, 158], eclat);
    const blanc = lerp([112, 146, 196], [255, 255, 255], lisse(0.25, 0.95, eclat));
    const brume = 1 - Math.exp(-d / 95000);
    const rvb = lerp(lerp(roche, blanc, neige), [150, 180, 215], brume * (1 - neige * 0.7));
    for (let r = Math.floor(bas); r < Math.min(HI, haut); r++) {
      const o = ((HI - 1 - r) * L * S + c) * 4;
      img[o] = rvb[0]; img[o + 1] = rvb[1]; img[o + 2] = rvb[2]; img[o + 3] = 255;
    }
    bas = haut;
    if (h > sommet.h) sommet = { h, d, az: az / rad, haut: haut / S };
  }
  horizon.push(bas / S);
}
const max = Math.max(...horizon);
console.log('point le plus haut vu', sommet, 'hauteur', max, 'px');
const h = Math.ceil(max) + 2;
const brut = Buffer.from(Uint8ClampedArray.from(img).buffer);
const im = await sharp(brut, { raw: { width: L * S, height: HI, channels: 4 } }).extract({ left: 0, top: HI - h * S, width: L * S, height: h * S }).resize(L, h, { kernel: 'lanczos3' }).webp({ quality: 82, alphaQuality: 90 }).toBuffer();
const pts = Array.from({ length: 181 }, (_, k) => Math.round((horizon[Math.min(L * S - 1, Math.round((k / 180) * L * S))] / max) * 1000) / 10);
writeFileSync('src/lib/carte-meteo/canigou.ts', `// Fichier produit par scripts/panorama-canigou.mjs : ne pas modifier à la main.
/** Le Canigou vu de Perpignan (azimuts ${AZ[0]}° à ${AZ[1]}°), calculé sur l'altitude réelle ; hauteurs × ${RELIEF}. Altitudes : AWS Terrain Tiles. */
export const CANIGOU = { largeur: ${L}, hauteur: ${h}, image: 'data:image/webp;base64,${im.toString('base64')}' };
/** Ligne de crête de la même vue, de gauche à droite, en centièmes de la hauteur du sommet. */
export const HORIZON_CANIGOU = [${pts.join(', ')}];
`);
console.log('image', im.length, 'octets', L, 'x', h);
if (process.argv[2]) await sharp({ create: { width: L, height: h + 60, channels: 3, background: '#2b6a9b' } }).composite([{ input: im, left: 0, top: 60 }]).png().toFile(process.argv[2]);
