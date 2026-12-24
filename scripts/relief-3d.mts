// Relief et photo de chaque secteur de la neige en 3D : altitudes « Terrarium » (AWS Terrain Tiles, données publiques) et photographies aériennes
// de l'IGN (Géoplateforme, Licence ouverte, crédit « © IGN »).
// Usage : npx tsx scripts/relief-3d.mts <dossier des tuiles gardées> [secteur…]
// Écrit public/geo/neige-3d/<secteur>.bin (altitudes en mètres, mer = -1 : écart à la pente voisine, octets bas puis octets hauts, gzip),
// <secteur>.webp et index.json ({ secteur: { x, y, z, l, h, min, max } }, coin nord-ouest en pixels du zoom z). Vérifie l'altitude des lieux.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { urlTuile } from '../src/lib/carte-meteo/tuiles';
import { LIEUX_3D, SECTEURS_3D, type Secteur3D } from '../src/lib/neige-3d/secteurs';

const [cache, ...choisis] = process.argv.slice(2);
if (!cache) throw new Error('Usage : npx tsx scripts/relief-3d.mts <dossier des tuiles gardées> [secteur…]');
mkdirSync(cache, { recursive: true });
const SORTIE = 'public/geo/neige-3d';
mkdirSync(SORTIE, { recursive: true });

const X = (lon: number, z: number) => ((lon + 180) / 360) * 2 ** z * 256;
const Y = (lat: number, z: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z * 256;
};

async function tuile(nom: string, url: string): Promise<Buffer> {
  const f = `${cache}/${nom}`;
  if (existsSync(f)) return readFileSync(f);
  for (let essai = 0; ; essai++) {
    const r = await fetch(url).catch(() => null);
    if (r?.ok) {
      const b = Buffer.from(await r.arrayBuffer());
      writeFileSync(f, b);
      return b;
    }
    if (essai === 3) throw new Error(`${url} : ${r?.status}`);
    await new Promise((x) => setTimeout(x, 1000 * (essai + 1)));
  }
}

/** Assemble les tuiles qui couvrent [x0, x0 + l[ × [y0, y0 + h[ (pixels du zoom z), six à la fois. */
async function assembler(z: number, x0: number, y0: number, l: number, h: number, canaux: number, lire: (col: number, lig: number) => Promise<Buffer>, poser: (i: number, d: Buffer, o: number) => void) {
  const taches: [number, number][] = [];
  for (let lig = Math.floor(y0 / 256); lig * 256 < y0 + h; lig++) for (let col = Math.floor(x0 / 256); col * 256 < x0 + l; col++) taches.push([col, lig]);
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let t = taches.pop(); t; t = taches.pop()) {
        const [col, lig] = t;
        const { data } = await sharp(await lire(col, lig)).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
        for (let j = 0; j < 256; j++) {
          const y = lig * 256 + j - y0;
          if (y < 0 || y >= h) continue;
          for (let i = 0; i < 256; i++) {
            const x = col * 256 + i - x0;
            if (x >= 0 && x < l) poser(y * l + x, data, (j * 256 + i) * canaux);
          }
        }
      }
    }),
  );
}

const cadre = (s: Secteur3D, z: number) => {
  const x = Math.round(X(s.ouest, z));
  const y = Math.round(Y(s.nord, z));
  return { x, y, l: Math.round(X(s.est, z)) - x, h: Math.round(Y(s.sud, z)) - y };
};

/** Altitudes (m) d'un secteur au zoom demandé. */
async function altitudes(s: Secteur3D, z: number) {
  const c = cadre(s, z);
  const alt = new Float32Array(c.l * c.h);
  await assembler(z, c.x, c.y, c.l, c.h, 3, (col, lig) => tuile(`alt-${z}-${col}-${lig}.png`, `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${col}/${lig}.png`), (i, d, o) => {
    alt[i] = d[o] * 256 + d[o + 1] + d[o + 2] / 256 - 32768;
  });
  return { ...c, alt };
}

const index: Record<string, { x: number; y: number; z: number; l: number; h: number; min: number; max: number }> = existsSync(`${SORTIE}/index.json`) ? JSON.parse(readFileSync(`${SORTIE}/index.json`, 'utf8')) : {};
let total = 0;
for (const s of SECTEURS_3D) {
  if (choisis.length && !choisis.includes(s.id)) continue;
  const { x, y, l, h, alt } = await altitudes(s, s.zoom);
  const m = Int16Array.from(alt, (v) => (v < -0.5 ? -1 : Math.max(0, Math.round(v))));
  const octets = Buffer.alloc(l * h * 2);
  for (let j = 0, i = 0; j < h; j++)
    for (let k = 0; k < l; k++, i++) {
      const gauche = k ? m[i - 1] : 0;
      const haut = j ? m[i - l] : 0;
      const e = m[i] - (k && j ? gauche + haut - m[i - l - 1] : gauche || haut);
      const zz = ((e << 1) ^ (e >> 31)) & 0xffff;
      octets[i] = zz & 255;
      octets[l * h + i] = zz >> 8;
    }
  const bin = gzipSync(octets, { level: 9 });
  writeFileSync(`${SORTIE}/${s.id}.bin`, bin);

  const p = cadre(s, s.zoomPhoto);
  const rvb = Buffer.alloc(p.l * p.h * 3);
  await assembler(s.zoomPhoto, p.x, p.y, p.l, p.h, 3, (col, lig) => tuile(`ign-${s.zoomPhoto}-${col}-${lig}.jpg`, urlTuile('ortho', s.zoomPhoto, col, lig)), (i, d, o) => {
    rvb[i * 3] = d[o];
    rvb[i * 3 + 1] = d[o + 1];
    rvb[i * 3 + 2] = d[o + 2];
  });
  const image = await sharp(rvb, { raw: { width: p.l, height: p.h, channels: 3 } })
    .resize({ width: Math.min(2048, p.l), kernel: 'lanczos3' })
    .webp({ quality: 74, effort: 6 })
    .toBuffer({ resolveWithObject: true });
  writeFileSync(`${SORTIE}/${s.id}.webp`, image.data);
  let min = 9999;
  let max = -1;
  for (const v of m) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  index[s.id] = { x, y, z: s.zoom, l, h, min, max };
  total += bin.length + image.data.length;
  console.log(`${s.id.padEnd(18)} relief ${l} × ${h}, ${min} à ${max} m, ${(bin.length / 1000).toFixed(0)} Ko ; photo ${image.info.width} × ${image.info.height}, ${(image.data.length / 1000).toFixed(0)} Ko`);
}
writeFileSync(`${SORTIE}/index.json`, JSON.stringify(index));
console.log(`total ${(total / 1e6).toFixed(1)} Mo`);

// Lieux : altitude du relief fin (56 m) au point donné, et point le plus haut à moins de 700 m pour les sommets.
const tout = await altitudes({ ...SECTEURS_3D[0], ouest: 0.75, est: 3.3, nord: 43.55, sud: 42.3 }, 11);
const parMetre = (2 ** 11 * 256) / (40075017 * Math.cos((42.8 * Math.PI) / 180));
const lonDe = (px: number) => (px / (2 ** 11 * 256)) * 360 - 180;
const latDe = (py: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * py) / (2 ** 11 * 256)))) * 180) / Math.PI;
for (const u of LIEUX_3D) {
  const cx = X(u.lon, 11) - tout.x;
  const cy = Y(u.lat, 11) - tout.y;
  const ici = tout.alt[Math.round(cy) * tout.l + Math.round(cx)];
  const r = Math.ceil(700 * parMetre);
  let haut = { v: -1, i: 0, j: 0 };
  for (let j = -r; j <= r; j++)
    for (let i = -r; i <= r; i++) {
      const v = tout.alt[(Math.round(cy) + j) * tout.l + Math.round(cx) + i];
      if (Math.hypot(i, j) <= r && v > haut.v) haut = { v, i: Math.round(cx) + i, j: Math.round(cy) + j };
    }
  if (u.genre === 'sommet') {
    if (Math.abs(haut.v - u.alt) > 80 || Math.abs(ici - haut.v) > 60) console.log(`SOMMET ${u.nom} : ${u.alt} m annoncés, ${Math.round(ici)} au point, ${Math.round(haut.v)} au plus haut en ${latDe(haut.j + tout.y + 0.5).toFixed(4)}, ${lonDe(haut.i + tout.x + 0.5).toFixed(4)}`);
  } else if (u.genre === 'ski' ? ici < u.alt - 60 || ici > (u.haut ?? u.alt) + 60 : Math.abs(ici - u.alt) > (u.genre === 'col' ? 40 : 60)) {
    console.log(`${u.genre.toUpperCase()} ${u.nom} : ${u.alt}${u.haut ? `–${u.haut}` : ''} m annoncés, ${Math.round(ici)} au point`);
  }
}
