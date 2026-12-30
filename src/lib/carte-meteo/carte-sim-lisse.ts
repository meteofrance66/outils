import { versMonde, type Vue } from './projection-france';
import type { EchelleSim } from './carte-sim-dessin';

/**
 * Carte SIM2 lissée : au lieu des carrés de 8 km, chaque pixel prend la moyenne des carrés voisins (pondérée par la distance), puis la
 * couleur de sa classe. Les limites de couleur deviennent des courbes ; aucune valeur n'est inventée au-delà des carrés.
 */
export interface ChampLisse {
  /** Indice dans la grille SIM2 et centre (pixels monde) de chaque carré gardé. */
  ids: Int32Array;
  cx: Float32Array;
  cy: Float32Array;
  rasters: Map<string, RasterLisse>;
}
interface RasterLisse {
  l: number;
  h: number;
  voisins: Int32Array;
  poids: Float32Array;
  canvas: HTMLCanvasElement;
  image: ImageData;
}
const K = 7;
/** Portée des voisins (pixels monde, ≈ 2 carrés) ; le poids est divisé par e à √LARGEUR pixels monde. */
const PORTEE = 18;
const LARGEUR = 90;

export function preparerLisse(lat: number[], lon: number[], cadre: [number, number, number, number] | null): ChampLisse {
  const ids: number[] = [];
  for (let i = 0; i < lat.length; i++) if (!cadre || (lat[i] >= cadre[0] - 0.25 && lat[i] <= cadre[1] + 0.25 && lon[i] >= cadre[2] - 0.35 && lon[i] <= cadre[3] + 0.35)) ids.push(i);
  const cx = new Float32Array(ids.length);
  const cy = new Float32Array(ids.length);
  ids.forEach((i, r) => {
    const c = versMonde(lat[i], lon[i]);
    cx[r] = c.x;
    cy[r] = c.y;
  });
  return { ids: Int32Array.from(ids), cx, cy, rasters: new Map() };
}

function raster(c: ChampLisse, vu: Vue, x0: number, y0: number, w: number, h: number, finesse: number): RasterLisse {
  const l = Math.max(2, Math.round(w * finesse));
  const hh = Math.max(2, Math.round(h * finesse));
  const cases = new Map<number, number[]>();
  const cle = (i: number, j: number) => i * 100003 + j;
  for (let r = 0; r < c.cx.length; r++) {
    const k = cle(Math.floor(c.cx[r] / PORTEE), Math.floor(c.cy[r] / PORTEE));
    (cases.get(k) ?? cases.set(k, []).get(k)!).push(r);
  }
  const voisins = new Int32Array(l * hh * K).fill(-1);
  const poids = new Float32Array(l * hh * K);
  const meilleurs: { r: number; p: number }[] = [];
  for (let py = 0; py < hh; py++) {
    const wy = (y0 + ((py + 0.5) * h) / hh - vu.ty) / vu.echelle;
    for (let px = 0; px < l; px++) {
      const wx = (x0 + ((px + 0.5) * w) / l - vu.tx) / vu.echelle;
      meilleurs.length = 0;
      const gx = Math.floor(wx / PORTEE);
      const gy = Math.floor(wy / PORTEE);
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (const r of cases.get(cle(gx + dx, gy + dy)) ?? []) {
            const d2 = (c.cx[r] - wx) ** 2 + (c.cy[r] - wy) ** 2;
            if (d2 <= PORTEE * PORTEE) meilleurs.push({ r, p: Math.exp(-d2 / LARGEUR) + 1e-9 });
          }
      if (!meilleurs.length) continue;
      meilleurs.sort((u, v) => v.p - u.p);
      const i = (py * l + px) * K;
      for (let k = 0; k < Math.min(K, meilleurs.length); k++) {
        voisins[i + k] = c.ids[meilleurs[k].r];
        poids[i + k] = meilleurs[k].p;
      }
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = l;
  canvas.height = hh;
  return { l, h: hh, voisins, poids, canvas, image: new ImageData(l, hh) };
}

const rvb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/**
 * Dessine le champ sur le bloc `g` (pixels de l'affiche ; la découpe déjà posée reste). `valeurs` : valeur de chaque carré, rangée par
 * indice de la grille SIM2 (NaN : sans valeur).
 */
export function dessinerLisse(ctx: CanvasRenderingContext2D, c: ChampLisse, vu: Vue, g: { x: number; y: number; w: number; h: number }, finesse: number, valeurs: Float32Array, echelle: EchelleSim) {
  const cle = `${g.x},${g.y},${g.w},${g.h},${finesse.toFixed(2)},${vu.tx},${vu.ty},${vu.echelle}`;
  let r = c.rasters.get(cle);
  if (!r) c.rasters.set(cle, (r = raster(c, vu, g.x, g.y, g.w, g.h, finesse)));
  // Couleur de chaque classe en un entier (octets dans l'ordre de la mémoire : rouge, vert, bleu, opacité).
  const petit = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  const cs = Uint32Array.from(echelle.couleurs.map(rvb), ([a, b, c]) => (petit ? (255 << 24) | (c << 16) | (b << 8) | a : (a << 24) | (b << 16) | (c << 8) | 255) >>> 0);
  const seuils = echelle.seuils;
  const ns = seuils.length;
  const px = new Uint32Array(r.image.data.buffer);
  const n = r.l * r.h;
  const { voisins, poids } = r;
  for (let i = 0; i < n; i++) {
    let s = 0;
    let t = 0;
    const b = i * K;
    for (let k = 0; k < K; k++) {
      const q = voisins[b + k];
      if (q < 0) break;
      const v = valeurs[q];
      if (v !== v) continue;
      s += poids[b + k] * v;
      t += poids[b + k];
    }
    if (t === 0) {
      px[i] = 0;
      continue;
    }
    const v = s / t;
    if (v < seuils[0]) {
      px[i] = echelle.dessous ? cs[0] : 0;
      continue;
    }
    let k = 0;
    while (k + 1 < ns && v >= seuils[k + 1]) k++;
    px[i] = cs[k];
  }
  r.canvas.getContext('2d')!.putImageData(r.image, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(r.canvas, g.x, g.y, g.w, g.h);
}
