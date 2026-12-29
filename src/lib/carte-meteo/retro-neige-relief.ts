import { versMonde, type Vue } from './projection-france';
import { altitudeMonde, type Relief } from './video-neige';
import type { EchelleSim } from './carte-sim-dessin';

/**
 * Neige au sol de la Rétrospective sur le relief, comme la vidéo « Chutes de neige » : chaque pixel prend la hauteur des carrés SIM2 de
 * 8 km voisins (Météo-France), surtout de ceux dont l'altitude moyenne est proche de la sienne. Les vallées gardent la valeur des carrés
 * bas, les crêtes celle des carrés hauts ; aucune neige n'est ajoutée au-delà de ce que donnent les carrés. Le relief est ombré dessous.
 */
export interface CarresNeige {
  /** Indice du carré dans la grille SIM2, centre (pixels monde) et altitude moyenne (m). */
  grille: Int32Array;
  cx: Float32Array;
  cy: Float32Array;
  alt: Float32Array;
  /** Rang dans `grille` de chaque carré du film (null : pas dans le cadre). */
  rangFilm: Int32Array;
  reliefs: Relief[];
  latitude: number;
  rasters: Map<string, RasterNeige>;
}
interface RasterNeige {
  l: number;
  h: number;
  /** Carrés voisins de chaque pixel et leur poids (K par pixel, poids nuls au-delà). */
  voisins: Int32Array;
  poids: Float32Array;
  ombre: Float32Array;
  /** Pixels sans carré voisin (hors de la grille). */
  vide: Uint8Array;
  canvas: HTMLCanvasElement;
  image: ImageData;
}
const K = 6;
/** Portée des voisins (pixels monde, ≈ 1,5 carré) et écart d'altitude qui divise le poids par e. */
const PORTEE = 13;
const ECART_ALT = 300;

export function preparerCarresNeige(lat: number[], lon: number[], cadre: [number, number, number, number] | null, idxFilm: number[], reliefs: Relief[]): CarresNeige {
  const garder: number[] = [];
  for (let i = 0; i < lat.length; i++) if (!cadre || (lat[i] >= cadre[0] - 0.25 && lat[i] <= cadre[1] + 0.25 && lon[i] >= cadre[2] - 0.35 && lon[i] <= cadre[3] + 0.35)) garder.push(i);
  const n = garder.length;
  const cx = new Float32Array(n);
  const cy = new Float32Array(n);
  const alt = new Float32Array(n);
  const rang = new Map<number, number>();
  garder.forEach((i, r) => {
    rang.set(i, r);
    const c = versMonde(lat[i], lon[i]);
    cx[r] = c.x;
    cy[r] = c.y;
    // Altitude moyenne du carré de 8 km : 5 × 5 points.
    const dl = 0.0375;
    const dg = dl / Math.cos((lat[i] * Math.PI) / 180);
    let s = 0;
    for (let u = 0; u < 5; u++)
      for (let v = 0; v < 5; v++) {
        const p = versMonde(lat[i] - dl + (dl * 2 * (u + 0.5)) / 5, lon[i] - dg + (dg * 2 * (v + 0.5)) / 5);
        s += altitudeMonde(reliefs, p.x, p.y);
      }
    alt[r] = s / 25;
  });
  const lats = garder.map((i) => lat[i]);
  return {
    grille: Int32Array.from(garder), cx, cy, alt,
    rangFilm: Int32Array.from(idxFilm.map((i) => rang.get(i) ?? -1)),
    reliefs, latitude: lats.length ? lats.reduce((a, b) => a + b, 0) / lats.length : 46, rasters: new Map(),
  };
}

function raster(c: CarresNeige, vu: Vue, x0: number, y0: number, w: number, h: number, finesse: number): RasterNeige {
  const l = Math.max(2, Math.round(w * finesse));
  const hh = Math.max(2, Math.round(h * finesse));
  const npx = l * hh;
  const z = new Float32Array(npx);
  const versWx = (px: number) => (x0 + ((px + 0.5) * w) / l - vu.tx) / vu.echelle;
  const versWy = (py: number) => (y0 + ((py + 0.5) * h) / hh - vu.ty) / vu.echelle;
  // Carrés rangés par case de PORTEE pixels monde.
  const cases = new Map<string, number[]>();
  for (let r = 0; r < c.cx.length; r++) {
    const k = `${Math.floor(c.cx[r] / PORTEE)},${Math.floor(c.cy[r] / PORTEE)}`;
    (cases.get(k) ?? cases.set(k, []).get(k)!).push(r);
  }
  const voisins = new Int32Array(npx * K).fill(-1);
  const poids = new Float32Array(npx * K);
  const vide = new Uint8Array(npx);
  const meilleurs: { r: number; p: number }[] = [];
  for (let py = 0; py < hh; py++) {
    const wy = versWy(py);
    for (let px = 0; px < l; px++) {
      const wx = versWx(px);
      const i = py * l + px;
      const a = (z[i] = altitudeMonde(c.reliefs, wx, wy));
      meilleurs.length = 0;
      const gx = Math.floor(wx / PORTEE);
      const gy = Math.floor(wy / PORTEE);
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (const r of cases.get(`${gx + dx},${gy + dy}`) ?? []) {
            const d2 = (c.cx[r] - wx) ** 2 + (c.cy[r] - wy) ** 2;
            if (d2 > PORTEE * PORTEE) continue;
            const ea = (a - c.alt[r]) / ECART_ALT;
            meilleurs.push({ r, p: Math.exp(-d2 / 40 - ea * ea) + 1e-9 });
          }
      if (!meilleurs.length) {
        vide[i] = 1;
        continue;
      }
      meilleurs.sort((u, v) => v.p - u.p);
      const m = Math.min(K, meilleurs.length);
      let t = 0;
      for (let k = 0; k < m; k++) t += meilleurs[k].p;
      for (let k = 0; k < m; k++) {
        voisins[i * K + k] = meilleurs[k].r;
        poids[i * K + k] = meilleurs[k].p / t;
      }
    }
  }
  // Ombrage : lumière du nord-ouest à 45°, relief exagéré 1,6 fois, discret en plaine (comme video-neige.ts).
  const metres = (1223 * Math.cos((c.latitude * Math.PI) / 180) * w) / (vu.echelle * l * 1);
  const ombre = new Float32Array(npx);
  const L = -0.5;
  const lz = Math.SQRT1_2;
  for (let py = 0; py < hh; py++)
    for (let px = 0; px < l; px++) {
      const i = py * l + px;
      const dzdx = ((z[py * l + Math.min(l - 1, px + 1)] - z[py * l + Math.max(0, px - 1)]) * 1.6) / (2 * metres);
      const dzdy = ((z[Math.min(hh - 1, py + 1) * l + px] - z[Math.max(0, py - 1) * l + px]) * 1.6) / (2 * metres);
      const nn = Math.hypot(dzdx, dzdy, 1);
      const k = 0.3 + 0.7 * Math.min(1, Math.max(0, (z[i] - 250) / 900));
      ombre[i] = 0.71 + (Math.max(0, (-dzdx * L - dzdy * L + lz) / nn) - 0.71) * k;
    }
  const canvas = document.createElement('canvas');
  canvas.width = l;
  canvas.height = hh;
  return { l, h: hh, voisins, poids, ombre, vide, canvas, image: new ImageData(l, hh) };
}

const rvb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** Couleur continue entre les classes de l'échelle (la légende reste juste à la classe près). */
function tableCouleurs(e: EchelleSim) {
  const cs = e.couleurs.map(rvb);
  return (v: number): [number, number, number] => {
    const s = e.seuils;
    if (v >= s[s.length - 1]) return cs[cs.length - 1];
    let k = 0;
    while (k + 1 < s.length && v >= s[k + 1]) k++;
    const f = (v - s[k]) / (s[k + 1] - s[k]);
    const a = cs[k];
    const b = cs[Math.min(cs.length - 1, k + 1)];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  };
}

export interface ImageNeige {
  /** Hausse (cm) au pixel d'écran, pour les flocons. */
  hausseEn: (x: number, y: number) => number;
}

/**
 * Dessine la neige au sol (cm par carré de `c.grille`, dans l'ordre de `valeurs`) sur le bloc `g` (pixels de l'affiche), relief ombré
 * compris. `hausse` : hausse du jour par carré (flocons), facultative.
 */
export function dessinerNeigeRelief(ctx: CanvasRenderingContext2D, c: CarresNeige, vu: Vue, g: { x: number; y: number; w: number; h: number }, finesse: number, valeurs: Float32Array, echelle: EchelleSim, sombre: boolean, hausse: Float32Array | null): ImageNeige {
  const cle = `${g.x},${g.y},${g.w},${g.h},${finesse.toFixed(2)}`;
  let r = c.rasters.get(cle);
  if (!r) c.rasters.set(cle, (r = raster(c, vu, g.x, g.y, g.w, g.h, finesse)));
  const R = r;
  const couleur = tableCouleurs(echelle);
  const fond: [number, number, number] = sombre ? [58, 77, 125] : [246, 246, 243];
  const d = R.image.data;
  const n = R.l * R.h;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    // Ombre : 0,71 sur le plat ; plus sombre sur les pentes à l'abri de la lumière, plus clair face à elle.
    const m = Math.max(0.62, Math.min(1.08, 1 + (R.ombre[i] - 0.71) * 1.2));
    let v = 0;
    if (!R.vide[i]) for (let k = 0; k < K; k++) {
      const q = R.voisins[i * K + k];
      if (q < 0) break;
      v += R.poids[i * K + k] * valeurs[q];
    }
    let cr = fond[0];
    let cg = fond[1];
    let cb = fond[2];
    if (v >= 0.5) {
      const col = couleur(Math.max(echelle.seuils[0], v));
      const a = Math.min(1, (v - 0.5) / 0.5);
      cr += (col[0] - cr) * a;
      cg += (col[1] - cg) * a;
      cb += (col[2] - cb) * a;
    }
    d[o] = Math.min(255, cr * m);
    d[o + 1] = Math.min(255, cg * m);
    d[o + 2] = Math.min(255, cb * m);
    d[o + 3] = 255;
  }
  R.canvas.getContext('2d')!.putImageData(R.image, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(R.canvas, g.x, g.y, g.w, g.h);
  return {
    hausseEn: (x, y) => {
      if (!hausse) return 0;
      const px = Math.floor(((x - g.x) / g.w) * R.l);
      const py = Math.floor(((y - g.y) / g.h) * R.h);
      if (px < 0 || py < 0 || px >= R.l || py >= R.h) return 0;
      const i = py * R.l + px;
      if (R.vide[i]) return 0;
      let v = 0;
      for (let k = 0; k < K; k++) {
        const q = R.voisins[i * K + k];
        if (q < 0) break;
        v += R.poids[i * K + k] * hausse[q];
      }
      return v;
    },
  };
}
