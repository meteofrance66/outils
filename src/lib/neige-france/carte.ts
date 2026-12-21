import { HABILLAGES } from '@/lib/carte-meteo/affiche-style';
import { depuisLambert2e, PAS_HM, versLambert2e, type DonneesNeige } from './donnees';
import type { Ville, ZoneNeige } from './zones';

/**
 * Cartographie de « La neige en France » : projection, contours, relief ombré, villes et couleurs de chaque maille. Rien ici ne calcule de
 * donnée ni ne dessine de titre : la carte reçoit une valeur par maille et la peint.
 */

export const POLICE_TITRE = "'Montserrat Meteo', 'Inter Meteo', 'Segoe UI', Arial, sans-serif";
export const POLICE = "'Inter Meteo', 'Segoe UI', Arial, sans-serif";
/** Fond « Bleu nuit (ancien) » des cartes d'observations. */
export const HAB = HABILLAGES.marine;
export const BLANC = [255, 255, 255];
export const AMBRE = [227, 168, 87];
/** Du bleu glacé (neige récente) au gris ardoise (il y a dix ans). */
export const RAMPE: [number, number[]][] = [
  [0, [214, 232, 250]],
  [0.15, [178, 202, 228]],
  [0.5, [128, 146, 172]],
  [1, [78, 90, 110]],
];
export const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function couleurAge(f: number): number[] {
  for (let k = 1; k < RAMPE.length; k++) {
    const [a, ca] = RAMPE[k - 1];
    const [b, cb] = RAMPE[k];
    if (f <= b) {
      const t = (f - a) / (b - a);
      return ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
    }
  }
  return RAMPE[RAMPE.length - 1][1];
}
export const rgb = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`;
export const milliers = (v: number) => Math.round(v).toLocaleString('fr-FR').replace(/ | /g, ' ');
/** Surface arrondie comme on la dit : 483 000 km², 13 500 km², 1 100 km². */
export function surfaceArrondie(v: number) {
  if (v > 0 && v < 10) return v.toFixed(1).replace('.', ',');
  const pas = v >= 100_000 ? 1000 : v >= 10_000 ? 500 : v >= 1000 ? 100 : v >= 100 ? 10 : 1;
  return milliers(Math.round(v / pas) * pas);
}
export const pourcent = (v: number) => (v === 0 ? '0' : v < 10 ? v.toFixed(1).replace('.', ',') : String(Math.round(v)));

export interface Cadre {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Relief {
  x0: number;
  y0: number;
  largeur: number;
  hauteur: number;
  /** Pixels du relief par « pixel monde » du zoom 7 (environ 900 m). */
  ppm: number;
  /** Altitude (m) de chaque pixel. */
  alt: Float32Array;
}
export interface Geo {
  /** Anneaux (longitude, latitude) des départements. */
  deps: { code: string; anneaux: number[][] }[];
  terres: number[][];
  frontieres: number[][];
  relief: Relief;
}

export const json = async (u: string) => {
  const r = await fetch(u);
  if (!r.ok) throw new Error(u);
  return r.json();
};

export async function chargerRelief(nom: string): Promise<Relief> {
  const meta = await json(`/geo/relief-${nom}.json`);
  const image = new Image();
  image.src = `/geo/relief-${nom}.png`;
  await image.decode();
  const c = document.createElement('canvas');
  c.width = meta.largeur;
  c.height = meta.hauteur;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0);
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  const alt = new Float32Array(c.width * c.height);
  for (let k = 0; k < alt.length; k++) alt[k] = px[k * 4] * meta.pasMetres;
  return { x0: meta.x0, y0: meta.y0, largeur: meta.largeur, hauteur: meta.hauteur, ppm: meta.parPixelMonde ?? 1, alt };
}

/** Zone nettement plus large que haute (pourtour méditerranéen, Pyrénées-Orientales) : la carte prend toute la largeur. */
export function estAllongee(geo: Geo, codes: string[]): boolean {
  const pts = geo.deps.filter((d) => codes.includes(d.code)).flatMap((d) => d.anneaux.flatMap((a) => a.flatMap((_, i) => (i % 2 ? [] : [versLambert2e(a[i], a[i + 1])]))));
  const etendue = (q: 0 | 1) => pts.reduce((m, p) => Math.max(m, p[q]), -Infinity) - pts.reduce((m, p) => Math.min(m, p[q]), Infinity);
  return etendue(0) > 1.6 * etendue(1);
}

/** Relief le plus fin qui couvre la zone : 220 m dans les Pyrénées et les Alpes, 450 m ailleurs. */
export function reliefDeLaZone(geo: Geo, codes: string[]): string {
  let o = Infinity;
  let e = -Infinity;
  let s = Infinity;
  let n = -Infinity;
  for (const d of geo.deps) if (codes.includes(d.code)) for (const a of d.anneaux) for (let i = 0; i < a.length; i += 2) {
    o = Math.min(o, a[i]);
    e = Math.max(e, a[i]);
    s = Math.min(s, a[i + 1]);
    n = Math.max(n, a[i + 1]);
  }
  if (o > -2.7 && e < 3.4 && s > 42 && n < 43.9) return 'pyrenees';
  if (o > 4.3 && e < 8.3 && s > 42.95 && n < 47) return 'alpes';
  return 'france-fin';
}

/** Part (0 à 1) de chaque maille de 8 km située dans les départements donnés. */
export function partsZone(d: DonneesNeige, geo: Geo, codes: string[]): Float32Array {
  const xmin = d.x.reduce((a, b) => Math.min(a, b));
  const xmax = d.x.reduce((a, b) => Math.max(a, b));
  const ymin = d.y.reduce((a, b) => Math.min(a, b));
  const ymax = d.y.reduce((a, b) => Math.max(a, b));
  const F = 10; // pixels par côté de maille
  const c = document.createElement('canvas');
  c.width = ((xmax - xmin) / PAS_HM + 1) * F;
  c.height = ((ymax - ymin) / PAS_HM + 1) * F;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const chemin = new Path2D();
  for (const dep of geo.deps) {
    if (!codes.includes(dep.code)) continue;
    for (const a of dep.anneaux) {
      for (let i = 0; i < a.length; i += 2) {
        const [x, y] = versLambert2e(a[i], a[i + 1]);
        chemin[i ? 'lineTo' : 'moveTo'](((x - xmin) / PAS_HM + 0.5) * F, ((ymax - y) / PAS_HM + 0.5) * F);
      }
      chemin.closePath();
    }
  }
  ctx.fill(chemin, 'evenodd');
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  const parts = new Float32Array(d.x.length);
  for (let i = 0; i < parts.length; i++) {
    const x0 = ((d.x[i] - xmin) / PAS_HM) * F;
    const y0 = ((ymax - d.y[i]) / PAS_HM) * F;
    let s = 0;
    for (let v = 0; v < F; v++) for (let u = 0; u < F; u++) s += px[((y0 + v) * c.width + x0 + u) * 4 + 3];
    parts[i] = s / (255 * F * F);
  }
  return parts;
}

export async function chargerGeo(): Promise<Geo> {
  const [dep, eu, relief] = await Promise.all([json('/geo/departements.geojson'), json('/geo/europe.json'), chargerRelief('france')]);
  // Un canevas n'attend pas les polices : les charger avant le premier dessin.
  await Promise.all([`900 64px 'Montserrat Meteo'`, ...[500, 600, 800].map((g) => `${g} 20px 'Inter Meteo'`)].map((p) => document.fonts.load(p).catch(() => [])));
  const deps: Geo['deps'] = [];
  for (const f of dep.features as { properties: { code: string }; geometry: { type: string; coordinates: unknown } }[]) {
    const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][];
    deps.push({ code: f.properties.code, anneaux: polys.flatMap((p) => p.map((a) => a.flat())) });
  }
  return { deps, terres: eu.terres, frontieres: eu.frontieres, relief };
}

/** Altitude (m) en un point, interpolée entre les pixels du relief. */
export function altitude(r: Relief, lon: number, lat: number, dx = 0, dy = 0): number {
  const monde = 256 * 2 ** 7;
  const s = Math.sin((lat * Math.PI) / 180);
  const x = Math.max(0, Math.min(r.largeur - 1.001, (((lon + 180) / 360) * monde - r.x0) * r.ppm - 0.5 + dx));
  const y = Math.max(0, Math.min(r.hauteur - 1.001, ((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * monde - r.y0) * r.ppm - 0.5 + dy));
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const o = j * r.largeur + i;
  return (r.alt[o] * (1 - u) + r.alt[o + 1] * u) * (1 - v) + (r.alt[o + r.largeur] * (1 - u) + r.alt[o + r.largeur + 1] * u) * v;
}

/** Noyau de Mitchell : lisse les carrés de 8 km sans effacer une maille isolée. */
export function noyau(t: number): number {
  const x = Math.abs(t);
  if (x < 1) return (7 * x ** 3 - 12 * x ** 2 + 16 / 3) / 6;
  if (x < 2) return ((-7 / 3) * x ** 3 + 12 * x ** 2 - 20 * x + 32 / 3) / 6;
  return 0;
}

/** Tout ce qui ne change pas d'une image à l'autre pour une mise en page : projection, contours, relief, poids d'interpolation. */
export interface Fixe {
  gw: number;
  gh: number;
  /** Case de la grille pour chaque maille. */
  pix: Int32Array;
  /** Maille la plus proche pour les cases vides autour de la France, -1 si trop loin ou déjà occupée. */
  voisin: Int32Array;
  /** Zone de la carte, en pixels réels. */
  zx: number;
  zy: number;
  zw: number;
  zh: number;
  /** Interpolation : première case et quatre poids par colonne et par ligne de pixels. */
  colBase: Int32Array;
  colPoids: Float32Array;
  ligBase: Int32Array;
  ligPoids: Float32Array;
  /** Colonne et ligne de la maille qui contient chaque pixel. */
  colPres: Int32Array;
  ligPres: Int32Array;
  /** Pixels de la France, ombrage du relief et décalage de seuil selon l'altitude. */
  idx: Int32Array;
  ombre: Float32Array;
  decalage: Float32Array;
  /** Taille d'une maille en pixels réels. */
  taille: number;
  champs: { neige: Float32Array; ambre: Float32Array; age: Float32Array; inconnu: Float32Array };
  temp: Float32Array;
  image: ImageData;
  /** Fond : mers, pays voisins, ombre portée de la France. */
  fond: HTMLCanvasElement;
  /** Traits des départements et contour de la France. */
  traits: HTMLCanvasElement;
  masque: HTMLCanvasElement;
  calque: HTMLCanvasElement;
  villes: VillePlacee[];
}

/** Zone choisie et ce qu'il faut pour la dessiner. */
export interface Vue {
  zone: ZoneNeige;
  relief: Relief;
  villes: Ville[];
  /** Part de chaque maille dans la zone, et leur somme. */
  parts: Float32Array;
  total: number;
}

export function preparerFixe(d: DonneesNeige, m: { carte: Cadre }, geo: Geo, L: number, H: number, k: number, vue: Vue | null, couleurs: CouleursFond = HAB): Fixe {
  const relief = vue?.relief ?? geo.relief;
  let xmin = Infinity;
  let xmax = -Infinity;
  let ymin = Infinity;
  let ymax = -Infinity;
  for (let i = 0; i < d.x.length; i++) {
    xmin = Math.min(xmin, d.x[i]);
    xmax = Math.max(xmax, d.x[i]);
    ymin = Math.min(ymin, d.y[i]);
    ymax = Math.max(ymax, d.y[i]);
  }
  const gw = Math.round((xmax - xmin) / PAS_HM) + 1;
  const gh = Math.round((ymax - ymin) / PAS_HM) + 1;
  // Cadre à montrer : toute la grille, ou les contours de la zone choisie.
  let [vx0, vx1, vy0, vy1] = [xmin - PAS_HM / 2, xmax + PAS_HM / 2, ymin - PAS_HM / 2, ymax + PAS_HM / 2];
  const depsZone = vue ? geo.deps.filter((x) => vue.zone.codes.includes(x.code)) : geo.deps;
  if (vue) {
    [vx0, vx1, vy0, vy1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const x of depsZone) for (const a of x.anneaux) for (let i = 0; i < a.length; i += 2) {
      const [px, py] = versLambert2e(a[i], a[i + 1]);
      vx0 = Math.min(vx0, px);
      vx1 = Math.max(vx1, px);
      vy0 = Math.min(vy0, py);
      vy1 = Math.max(vy1, py);
    }
  }
  const largeur = vx1 - vx0;
  const hauteur = vy1 - vy0;
  const echelle = Math.min(m.carte.w / largeur, m.carte.h / hauteur) * k;
  const ox = (m.carte.x + m.carte.w / 2) * k - ((vx0 + vx1) / 2) * echelle;
  const oy = (m.carte.y + m.carte.h / 2) * k + ((vy0 + vy1) / 2) * echelle;
  const taille = echelle * PAS_HM;
  const pix = new Int32Array(d.x.length);
  const occupe = new Uint8Array(gw * gh);
  for (let i = 0; i < d.x.length; i++) {
    const p = Math.round((ymax - d.y[i]) / PAS_HM) * gw + Math.round((d.x[i] - xmin) / PAS_HM);
    pix[i] = p;
    occupe[p] = 1;
  }
  const voisin = new Int32Array(gw * gh).fill(-1);
  for (let p = 0; p < gw * gh; p++) {
    if (occupe[p]) continue;
    const cx = p % gw;
    const cy = (p - cx) / gw;
    let mieux = 99;
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const nx = cx + dx;
        const ny = cy + dy;
        const q = dx * dx + dy * dy;
        if (q < mieux && nx >= 0 && ny >= 0 && nx < gw && ny < gh && occupe[ny * gw + nx]) {
          mieux = q;
          voisin[p] = ny * gw + nx;
        }
      }
    }
  }

  const tracer = (anneaux: number[][], fermer: boolean) => {
    const c = new Path2D();
    for (const a of anneaux) {
      for (let i = 0; i < a.length; i += 2) {
        const [x, y] = versLambert2e(a[i], a[i + 1]);
        if (i) c.lineTo(ox + x * echelle, oy - y * echelle);
        else c.moveTo(ox + x * echelle, oy - y * echelle);
      }
      if (fermer) c.closePath();
    }
    return c;
  };
  const france = tracer(depsZone.flatMap((x) => x.anneaux), true);
  const toile = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  // Zone de travail : le cadre et une marge.
  const marge = vue ? 24 * k : taille;
  const zx = Math.max(0, Math.floor(ox + vx0 * echelle - marge));
  const zy = Math.max(0, Math.floor(oy - vy1 * echelle - marge));
  const zw = Math.min(L * k, Math.ceil(ox + vx1 * echelle + marge)) - zx;
  const zh = Math.min(H * k, Math.ceil(oy - vy0 * echelle + marge)) - zy;

  const masque = toile(zw, zh);
  const cm = masque.getContext('2d', { willReadFrequently: true })!;
  cm.translate(-zx, -zy);
  cm.lineJoin = 'round';
  cm.lineWidth = 1.2 * k;
  cm.fill(france, vue ? 'evenodd' : 'nonzero');
  cm.stroke(france);
  const alpha = cm.getImageData(0, 0, zw, zh).data;

  // Contour blanc de la France : le masque élargi, dont on retire l'intérieur ; puis les départements par-dessus.
  const traits = toile(zw, zh);
  const ct = traits.getContext('2d')!;
  ct.translate(-zx, -zy);
  ct.lineJoin = 'round';
  ct.strokeStyle = '#ffffff';
  ct.lineWidth = 3.4 * k;
  ct.stroke(france);
  ct.setTransform(1, 0, 0, 1, 0, 0);
  ct.globalCompositeOperation = 'destination-out';
  ct.drawImage(masque, 0, 0);
  ct.globalCompositeOperation = 'source-over';
  const lignes = toile(zw, zh);
  const cl = lignes.getContext('2d')!;
  cl.translate(-zx, -zy);
  cl.lineJoin = 'round';
  cl.strokeStyle = 'rgba(11,21,46,0.42)';
  cl.lineWidth = 0.9 * k;
  cl.stroke(france);
  ct.drawImage(lignes, 0, 0);

  const fond = toile(L * k, H * k);
  const cf = fond.getContext('2d')!;
  cf.fillStyle = couleurs.mer;
  cf.fillRect(0, 0, fond.width, fond.height);
  cf.fillStyle = couleurs.terres;
  cf.fill(tracer(geo.terres, true));
  cf.strokeStyle = couleurs.frontieres;
  cf.lineWidth = 1.2 * k;
  cf.lineJoin = 'round';
  cf.stroke(tracer(geo.frontieres, false));
  if (vue) {
    const voisins = tracer(geo.deps.flatMap((x) => x.anneaux), true);
    cf.fill(voisins);
    cf.globalAlpha = 0.55;
    cf.lineWidth = 0.9 * k;
    cf.stroke(voisins);
    cf.globalAlpha = 1;
  }
  cf.shadowColor = 'rgba(0,0,0,0.65)';
  cf.shadowBlur = 26 * k;
  cf.shadowOffsetY = 6 * k;
  cf.drawImage(masque, zx, zy);

  // Poids d'interpolation : quatre cases par direction.
  const poids = (n: number, origine: number, max: number) => {
    const base = new Int32Array(n * 4);
    const w = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const g = (i + 0.5 - origine) / taille;
      const b = Math.floor(g);
      for (let q = 0; q < 4; q++) {
        base[i * 4 + q] = Math.max(0, Math.min(max - 1, b - 1 + q));
        w[i * 4 + q] = noyau(g - (b - 1 + q));
      }
    }
    const pres = Int32Array.from({ length: n }, (_, i) => Math.max(0, Math.min(max - 1, Math.round((i + 0.5 - origine) / taille))));
    return { base, w, pres };
  };
  const col = poids(zw, ox + xmin * echelle - zx, gw);
  const lig = poids(zh, oy - ymax * echelle - zy, gh);

  // Altitude moyenne de chaque maille : un pixel plus haut que sa maille garde la neige un peu plus loin, un fond de vallée la perd plus tôt.
  const moyenne = new Float32Array(gw * gh);
  for (let p = 0; p < gw * gh; p++) {
    if (!occupe[p] && voisin[p] < 0) continue;
    const cx = xmin + (p % gw) * PAS_HM;
    const cy = ymax - Math.floor(p / gw) * PAS_HM;
    let s = 0;
    for (let a = -2; a <= 2; a++) {
      for (let b = -2; b <= 2; b++) {
        const [lo, la] = depuisLambert2e(cx + (a * PAS_HM) / 5, cy + (b * PAS_HM) / 5);
        s += altitude(relief, lo, la);
      }
    }
    moyenne[p] = s / 25;
  }
  const pas = 860 / relief.ppm; // m par pixel de relief, à la latitude de la France
  const de = Math.max(0.8, relief.ppm * 0.4); // écart de mesure de la pente, en pixels de relief
  let nb = 0;
  for (let p = 0; p < zw * zh; p++) if (alpha[p * 4 + 3]) nb++;
  const idx = new Int32Array(nb);
  const ombre = new Float32Array(nb);
  const decalage = new Float32Array(nb);
  let o = 0;
  for (let y = 0; y < zh; y++) {
    for (let x = 0; x < zw; x++) {
      const p = y * zw + x;
      if (!alpha[p * 4 + 3]) continue;
      idx[o] = p;
      const [lo, la] = depuisLambert2e((x + 0.5 + zx - ox) / echelle, (oy - (y + 0.5 + zy)) / echelle);
      const ex = (altitude(relief, lo, la, de, 0) - altitude(relief, lo, la, -de, 0)) / (2 * de * pas);
      const ey = (altitude(relief, lo, la, 0, de) - altitude(relief, lo, la, 0, -de)) / (2 * de * pas);
      // Lumière du nord-ouest ; les pentes faibles (pas de 20 m du relief) restent sans grain.
      const pente = (ex + ey) * 1.5;
      ombre[o] = 1 - Math.max(-0.12, Math.min(vue ? 0.3 : 0.42, pente * Math.min(1, Math.abs(pente) / 0.05)));
      let zm = 0;
      for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) zm += moyenne[lig.base[y * 4 + a] * gw + col.base[x * 4 + b]] * lig.w[y * 4 + a] * col.w[x * 4 + b];
      decalage[o] = Math.max(-0.35, Math.min(0.35, (altitude(relief, lo, la) - zm) / 900));
      o++;
    }
  }
  const calque = toile(zw, zh);
  return {
    gw, gh, pix, voisin, zx, zy, zw, zh,
    colBase: col.base, colPoids: col.w, ligBase: lig.base, ligPoids: lig.w, colPres: col.pres, ligPres: lig.pres,
    idx, ombre, decalage, taille,
    champs: { neige: new Float32Array(gw * gh), ambre: new Float32Array(gw * gh), age: new Float32Array(gw * gh), inconnu: new Float32Array(gw * gh) },
    temp: new Float32Array(gh * zw * 3),
    image: calque.getContext('2d')!.createImageData(zw, zh),
    fond, traits, masque, calque, villes: vue ? placerVilles(vue.villes, m, (lo, la) => { const [x, y] = versLambert2e(lo, la); return [(ox + x * echelle) / k, (oy - y * echelle) / k]; }) : [],
  };
}

export interface VillePlacee {
  nom: string;
  x: number;
  y: number;
  tx: number;
  ty: number;
}
export const POLICE_VILLE = `600 19px ${POLICE}`;

/** Place les noms des villes dans le cadre de la carte, sans chevauchement : une ville qui ne tient pas est laissée de côté. */
export function placerVilles(villes: Ville[], m: { carte: Cadre }, vers: (lon: number, lat: number) => [number, number]): VillePlacee[] {
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.font = POLICE_VILLE;
  const pris: [number, number, number, number][] = [];
  const res: VillePlacee[] = [];
  const c = m.carte;
  for (const v of villes) {
    if (res.length >= 12) break;
    const [x, y] = vers(v.lon, v.lat);
    const w = ctx.measureText(v.nom).width;
    for (const [tx, ty] of [[x + 9, y + 7], [x - 9 - w, y + 7], [x - w / 2, y - 11], [x - w / 2, y + 25]]) {
      const b: [number, number, number, number] = [Math.min(tx, x - 6) - 5, Math.min(ty - 17, y - 6) - 3, Math.max(tx + w, x + 6) + 5, Math.max(ty + 5, y + 6) + 3];
      if (b[0] < c.x - 20 || b[2] > c.x + c.w + 30 || b[1] < c.y - 10 || b[3] > c.y + c.h + 10) continue;
      if (pris.some((p) => b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1])) continue;
      pris.push(b);
      res.push({ nom: v.nom, x, y, tx, ty });
      break;
    }
  }
  return res;
}

/** Couleur de chaque âge, de 0 à 10 ans, en 256 pas. */
export const PALETTE = Array.from({ length: 256 }, (_, i) => couleurAge(i / 255));

/** Mers, pays voisins et frontières du fond de carte. */
export interface CouleursFond {
  mer: string;
  terres: string;
  frontieres: string;
}
/** Couleurs des mailles : neige du jour, sans neige depuis dix ans, ancienneté en 256 pas, et données insuffisantes. */
export interface CouleursMailles {
  neige: number[];
  ambre: number[];
  age: number[][];
  /** Mailles sans assez de recul pour dater la dernière neige (absent : confondues avec les plus anciennes). */
  inconnu?: number[];
}
const COULEURS_CLASSIQUES: CouleursMailles = { neige: BLANC, ambre: AMBRE, age: PALETTE };

/**
 * Peint chaque maille de sa propre valeur, sans mélange avec ses voisines : carrés de 8 km tels que dans les données, relief ombré par-dessus.
 * La neige du jour reste presque blanche même à l'ombre, pour ne jamais ressembler aux bleus de l'ancienneté.
 */
export function peindreMailles(f: Fixe, couleurs: CouleursMailles) {
  const { gw, zw, champs } = f;
  for (const c of [champs.neige, champs.ambre, champs.age, champs.inconnu]) for (let p = 0; p < gw * f.gh; p++) if (f.voisin[p] >= 0) c[p] = c[f.voisin[p]];
  const px = f.image.data;
  for (let o = 0; o < f.idx.length; o++) {
    const p = f.idx[o];
    const x = p % zw;
    const g = f.ligPres[(p - x) / zw] * gw + f.colPres[x];
    const neige = champs.neige[g] > 0.5;
    const c = neige ? couleurs.neige : champs.ambre[g] > 0.5 ? couleurs.ambre : couleurs.inconnu && champs.inconnu[g] > 0.5 ? couleurs.inconnu : couleurs.age[Math.min(255, Math.round(champs.age[g] * 255))];
    const s = neige ? Math.max(0.86, f.ombre[o]) : Math.min(1.06, f.ombre[o]);
    px[p * 4] = c[0] * s;
    px[p * 4 + 1] = c[1] * s;
    px[p * 4 + 2] = c[2] * s;
    px[p * 4 + 3] = 255;
  }
  finirCarte(f);
}

/** Peint la carte : champs lissés entre les mailles, limites nettes, relief ombré. */
export function peindreCarte(f: Fixe, couleurs: CouleursMailles = COULEURS_CLASSIQUES) {
  const { gw, gh, zw, champs, temp, colBase, colPoids, ligBase, ligPoids } = f;
  for (const c of [champs.neige, champs.ambre, champs.age, champs.inconnu]) for (let p = 0; p < gw * gh; p++) if (f.voisin[p] >= 0) c[p] = c[f.voisin[p]];
  for (let j = 0; j < gh; j++) {
    for (let x = 0; x < zw; x++) {
      let a = 0;
      let b = 0;
      let c = 0;
      for (let q = x * 4; q < x * 4 + 4; q++) {
        const p = j * gw + colBase[q];
        const w = colPoids[q];
        a += champs.neige[p] * w;
        b += champs.ambre[p] * w;
        c += champs.age[p] * w;
      }
      const t = (j * zw + x) * 3;
      temp[t] = a;
      temp[t + 1] = b;
      temp[t + 2] = c;
    }
  }
  const px = f.image.data;
  // Limites adoucies sur environ un pixel.
  const raideur = Math.max(2, f.taille * 0.8);
  for (let o = 0; o < f.idx.length; o++) {
    const p = f.idx[o];
    const x = p % zw;
    const y = (p - x) / zw;
    let neige = 0;
    let ambre = 0;
    let age = 0;
    for (let q = y * 4; q < y * 4 + 4; q++) {
      const t = (ligBase[q] * zw + x) * 3;
      const w = ligPoids[q];
      neige += temp[t] * w;
      ambre += temp[t + 1] * w;
      age += temp[t + 2] * w;
    }
    const g = f.ligPres[y] * gw + f.colPres[x];
    const c = couleurs.inconnu && champs.inconnu[g] > 0.5 ? couleurs.inconnu : couleurs.age[Math.max(0, Math.min(255, Math.round(age * 255)))];
    const d = f.decalage[o];
    const fa = Math.max(0, Math.min(1, (ambre - 0.5 - d) * raideur + 0.5));
    const fn = Math.max(0, Math.min(1, (neige - 0.5 + d) * raideur + 0.5));
    // Nouvelle palette : la neige du jour garde son blanc à l'ombre.
    const s = couleurs === COULEURS_CLASSIQUES ? f.ombre[o] : f.ombre[o] + (Math.max(0.86, f.ombre[o]) - f.ombre[o]) * fn;
    for (let q = 0; q < 3; q++) {
      let v = c[q] + (couleurs.ambre[q] - c[q]) * fa;
      v += (couleurs.neige[q] - v) * fn;
      px[p * 4 + q] = v * s;
    }
    px[p * 4 + 3] = 255;
  }
  finirCarte(f);
}

/** Découpe au contour du territoire et pose les traits. */
function finirCarte(f: Fixe) {
  const cc = f.calque.getContext('2d')!;
  cc.globalCompositeOperation = 'source-over';
  cc.putImageData(f.image, 0, 0);
  cc.globalCompositeOperation = 'destination-in';
  cc.drawImage(f.masque, 0, 0);
  cc.globalCompositeOperation = 'source-over';
  cc.drawImage(f.traits, 0, 0);
}

/** Villes repères d'une zone, posées sur la carte. */
export function dessinerVilles(ctx: CanvasRenderingContext2D, fixe: Fixe) {
  if (!fixe.villes.length) return;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = POLICE_VILLE;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(8,16,38,0.85)';
  ctx.fillStyle = '#ffffff';
  for (const v of fixe.villes) {
    ctx.lineWidth = 4.5;
    ctx.strokeText(v.nom, v.tx, v.ty);
    ctx.fillText(v.nom, v.tx, v.ty);
    ctx.beginPath();
    ctx.arc(v.x, v.y, 4.5, 0, 2 * Math.PI);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fill();
  }
}
