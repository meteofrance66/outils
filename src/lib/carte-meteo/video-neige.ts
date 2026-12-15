import type { Habillage, Mise } from './affiche-style';
import type { PointsNeige } from './sources';
import { ajusterVue, versEcran, versMonde, type Boite, type Vue } from './projection-france';
import { heureParis, typographieFr } from './affiche-textes';

/**
 * Vidéo des chutes de neige sur un massif, dans le style des affiches Alertes-Météo : la neige fraîche s'accumule au fil des heures,
 * pixel par pixel selon l'altitude du relief (pluie et température des points du modèle, température ramenée à l'altitude du pixel :
 * 0,6 °C par 100 m ; neige sous 0,5 °C, pluie au-dessus de 2 °C, mélange entre les deux ; 1 mm d'eau = 1 cm de neige), avec le haut
 * et le bas des stations de ski, et des flocons qui tombent là où il neige.
 */

export const POLICE_NEIGE = "'Inter Meteo', Inter, 'Segoe UI', system-ui, Arial, sans-serif";
const GRADIENT = 0.006;
const PLUIE_DES = 2;
const NEIGE_SOUS = 0.5;
const fractionNeige = (t: number) => (t <= NEIGE_SOUS ? 1 : t >= PLUIE_DES ? 0 : (PLUIE_DES - t) / (PLUIE_DES - NEIGE_SOUS));

/** Paliers de la légende (cm) et couleurs, du voile de neige au violet des très gros cumuls. */
export const PALIERS_NEIGE = [1, 5, 10, 20, 30, 50, 80, 100, 150];
const COULEURS_NEIGE: [number, number, number][] = [
  [212, 228, 247], [174, 203, 240], [138, 177, 232], [111, 147, 224], [122, 116, 214], [141, 87, 200], [162, 61, 180], [168, 36, 127], [109, 20, 82],
];
/** Couleur d'un cumul (cm), en dégradé entre les paliers ; null sous 1 cm. */
export function couleurNeige(v: number): [number, number, number] | null {
  if (!(v >= 1)) return null;
  const p = PALIERS_NEIGE;
  if (v >= p[p.length - 1]) return COULEURS_NEIGE[p.length - 1];
  let i = 0;
  while (v >= p[i + 1]) i++;
  const f = (v - p[i]) / (p[i + 1] - p[i]);
  const a = COULEURS_NEIGE[i];
  const b = COULEURS_NEIGE[i + 1];
  return [Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f), Math.round(a[2] + (b[2] - a[2]) * f)];
}
/** Table de couleurs au pas de 0,25 cm jusqu'à 200 cm. */
const TABLE = (() => {
  const t = new Uint8ClampedArray(801 * 3);
  for (let i = 0; i <= 800; i++) {
    const c = couleurNeige(Math.max(1, i / 4)) ?? COULEURS_NEIGE[0];
    t.set(c, i * 3);
  }
  return t;
})();

/** Stations de ski : nom, position, bas et haut du domaine (m). Dans l'ordre où elles sont étiquetées (bien réparties d'ouest en est). */
export interface StationSki {
  nom: string;
  lat: number;
  lon: number;
  bas: number;
  haut: number;
}
export const STATIONS_PYRENEES: StationSki[] = [
  { nom: 'La Pierre Saint-Martin', lat: 42.976, lon: -0.746, bas: 1500, haut: 2200 },
  { nom: 'Ax 3 Domaines', lat: 42.695, lon: 1.81, bas: 1400, haut: 2400 },
  { nom: 'Cauterets', lat: 42.868, lon: -0.137, bas: 1730, haut: 2415 },
  { nom: 'Font-Romeu', lat: 42.505, lon: 2.035, bas: 1750, haut: 2213 },
  { nom: 'Saint-Lary', lat: 42.812, lon: 0.318, bas: 1700, haut: 2515 },
  { nom: 'Gourette', lat: 42.958, lon: -0.33, bas: 1400, haut: 2400 },
  { nom: 'Luchon-Superbagnères', lat: 42.758, lon: 0.57, bas: 1440, haut: 2260 },
  { nom: 'Guzet', lat: 42.785, lon: 1.305, bas: 1100, haut: 2100 },
  { nom: 'Les Angles', lat: 42.57, lon: 2.075, bas: 1600, haut: 2400 },
  { nom: 'Grand Tourmalet', lat: 42.909, lon: 0.163, bas: 1400, haut: 2500 },
  { nom: 'Peyragudes', lat: 42.792, lon: 0.455, bas: 1600, haut: 2400 },
  { nom: 'Porté-Puymorens', lat: 42.548, lon: 1.832, bas: 1600, haut: 2500 },
  { nom: 'Piau-Engaly', lat: 42.785, lon: 0.158, bas: 1850, haut: 2600 },
  { nom: 'Luz-Ardiden', lat: 42.874, lon: -0.068, bas: 1680, haut: 2500 },
  { nom: 'Le Mourtis', lat: 42.917, lon: 0.765, bas: 1350, haut: 1850 },
  { nom: 'Camurac', lat: 42.788, lon: 1.915, bas: 1400, haut: 1800 },
];
/** Villes repères autour de la chaîne (y compris en Espagne et en Andorre). */
const VILLES_PYRENEES: [string, number, number][] = [
  ['Toulouse', 43.604, 1.444], ['Pau', 43.295, -0.371], ['Perpignan', 42.699, 2.895], ['Tarbes', 43.233, 0.078], ['Bayonne', 43.493, -1.475],
  ['Foix', 42.965, 1.607], ['Carcassonne', 43.213, 2.351], ['Saint-Gaudens', 43.108, 0.723], ['Andorre-la-Vieille', 42.507, 1.522],
  ['Pampelune', 42.812, -1.645], ['Huesca', 42.136, -0.408], ['Lourdes', 43.095, -0.046],
];
/** Cadre de la carte : la chaîne des Pyrénées, du Pays basque à la Méditerranée, centrée sur les crêtes (42,8° N). */
export const BOITE_PYRENEES: Boite = (() => {
  const no = versMonde(43.15, -1.35);
  const se = versMonde(42.45, 3.08);
  return { minX: no.x, minY: no.y, maxX: se.x, maxY: se.y };
})();

/** Relief en niveaux de gris (public/geo/relief-*.png) : position en pixels monde, pixels de l'image par pixel monde, mètres par niveau. */
export interface Relief {
  x0: number;
  y0: number;
  parPixelMonde: number;
  pas: number;
  largeur: number;
  hauteur: number;
  data: Uint8ClampedArray;
}
export async function chargerRelief(nom: string): Promise<Relief> {
  const meta = (await (await fetch(`/geo/${nom}.json`)).json()) as { x0: number; y0: number; parPixelMonde?: number; pasMetres: number; largeur: number; hauteur: number };
  const image = new Image();
  image.src = `/geo/${nom}.png`;
  await image.decode();
  const c = document.createElement('canvas');
  c.width = meta.largeur;
  c.height = meta.hauteur;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0);
  return { x0: meta.x0, y0: meta.y0, parPixelMonde: meta.parPixelMonde ?? 1, pas: meta.pasMetres, largeur: meta.largeur, hauteur: meta.hauteur, data: ctx.getImageData(0, 0, c.width, c.height).data };
}
/** Altitude (m) d'un point en pixels monde : relief fin s'il le couvre, sinon le relief de la France ; 0 ailleurs. */
function altitudeMonde(reliefs: Relief[], wx: number, wy: number): number {
  for (const r of reliefs) {
    const u = (wx - r.x0) * r.parPixelMonde - 0.5;
    const v = (wy - r.y0) * r.parPixelMonde - 0.5;
    if (u < 0 || v < 0 || u >= r.largeur - 1 || v >= r.hauteur - 1) continue;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fu = u - i;
    const fv = v - j;
    const o = (j * r.largeur + i) * 4;
    const l = r.largeur * 4;
    const d = r.data;
    return ((d[o] * (1 - fu) + d[o + 4] * fu) * (1 - fv) + (d[o + l] * (1 - fu) + d[o + l + 4] * fu) * fv) * r.pas;
  }
  return 0;
}

/** Contour d'un département (chemin SVG en pixels monde). */
export interface ContourDep {
  code: string;
  d: string;
  boite: Boite;
}
/** Terres et frontières d'Europe (FondStyle). */
export interface TerresNeige {
  anneaux: { d: string; minX: number; minY: number; maxX: number; maxY: number }[];
  frontieres: { d: string; minX: number; minY: number; maxX: number; maxY: number }[];
}

export interface Geometrie {
  mise: Mise;
  /** Pixels de sortie par pixel logique de l'affiche. */
  ratio: number;
  /** Taille de sortie (pixels). */
  L: number;
  H: number;
  vue: Vue;
}
export function geometrie(mise: Mise, largeurSortie: number): Geometrie {
  const ratio = largeurSortie / mise.L;
  const L = Math.round(mise.L * ratio / 2) * 2;
  const H = Math.round(mise.H * ratio / 2) * 2;
  return { mise, ratio, L, H, vue: ajusterVue(BOITE_PYRENEES, mise.france, 0) };
}
/** Pixels monde → pixels de sortie. */
const versSortie = (g: Geometrie, lat: number, lon: number) => {
  const p = versEcran(versMonde(lat, lon), g.vue);
  return { x: p.x * g.ratio, y: p.y * g.ratio };
};

/** Champ de neige calculé : cumuls (cm × 100) de chaque pas pour chaque pixel des départements du massif, ombrage du relief. */
export interface Champ {
  /** Rectangle des pixels calculés (sortie). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Indice du pixel actif, ou −1 hors des départements. */
  indice: Int32Array;
  /** Ombrage (0 à 1, 0,71 sur le plat) des pixels actifs. */
  ombre: Float32Array;
  /** cumuls[k][i] : neige (cm × 100) du pixel actif i à la fin du pas k (cumuls[0] : départ, nul). */
  cumuls: Uint16Array[];
  /** Instants : départ puis fin de chaque pas (ms). */
  instants: number[];
  /** Stations : cumul (cm) en haut et en bas du domaine, à chaque instant. */
  stations: { station: StationSki; x: number; y: number; haut: number[]; bas: number[] }[];
  /** Ombrage de toute l'affiche (fond de carte). */
  ombreFond: Float32Array;
}

/** Ombrage (éclairage du nord-ouest) de chaque pixel de sortie, d'après le relief. */
function ombrage(g: Geometrie, reliefs: Relief[]): Float32Array {
  const { L, H, vue, ratio } = g;
  const z = new Float32Array(L * H);
  const echelle = vue.echelle * ratio;
  for (let y = 0; y < H; y++) {
    const wy = (y + 0.5 - vue.ty * ratio) / echelle;
    for (let x = 0; x < L; x++) z[y * L + x] = altitudeMonde(reliefs, (x + 0.5 - vue.tx * ratio) / echelle, wy);
  }
  // Mètres au sol par pixel de sortie (1 pixel monde ≈ 1 223 m × cos(latitude)), relief exagéré 1,6 fois.
  const metres = (1223 * Math.cos((42.9 * Math.PI) / 180)) / echelle;
  const exag = 1.6;
  const s = new Float32Array(L * H);
  const lx = -Math.SQRT1_2 * Math.SQRT1_2;
  const ly = -Math.SQRT1_2 * Math.SQRT1_2;
  const lz = Math.SQRT1_2;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < L; x++) {
      const i = y * L + x;
      const dzdx = ((z[y * L + Math.min(L - 1, x + 1)] - z[y * L + Math.max(0, x - 1)]) * exag) / (2 * metres);
      const dzdy = ((z[Math.min(H - 1, y + 1) * L + x] - z[Math.max(0, y - 1) * L + x]) * exag) / (2 * metres);
      // Normale (−dz/dx, −dz/dy, 1) ; lumière venant du nord-ouest, à 45° de hauteur.
      const n = Math.hypot(dzdx, dzdy, 1);
      // Relief net en montagne, discret en plaine (le fond de la France reste clair).
      const k = 0.3 + 0.7 * Math.min(1, Math.max(0, (z[i] - 250) / 900));
      s[i] = 0.71 + (Math.max(0, (-dzdx * lx - dzdy * ly + lz) / n) - 0.71) * k;
    }
  }
  return s;
}

/**
 * Calcule le champ : points du modèle → grille grossière (noyau gaussien à la taille de la maille du modèle) → chaque pixel, dont la
 * température est ramenée à son altitude. `jours` : durée retenue à partir de minuit (heure de Paris) le premier jour.
 */
export function calculerChamp(g: Geometrie, donnees: PointsNeige, reliefs: Relief[], contours: ContourDep[], deps: string[], jours: number, ombreFond: Float32Array): Champ {
  const { L, H, vue, ratio } = g;
  const tous = donnees.t.map((t) => Date.parse(t));
  const pas0 = tous.length > 1 ? tous[1] - tous[0] : 3600_000;
  // Départ : minuit à Paris (donné par le serveur) ; un passage parti plus tard dans la journée (12 h UTC)
  // ne commence qu'un pas avant sa première échéance. La fin est comptée en jours entiers depuis minuit.
  const minuit = donnees.debut ? Date.parse(donnees.debut) : tous[0] - pas0;
  const depart = Math.max(minuit, Math.min(tous[0] - pas0, tous[0] - 60_000));
  const n = tous.filter((t) => t <= minuit + jours * 86_400_000 + 60_000).length;
  const instants = [depart, ...tous.slice(0, n)];

  // Départements du massif : masque des pixels actifs.
  const choisis = contours.filter((c) => deps.includes(c.code));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of choisis) {
    x0 = Math.min(x0, (c.boite.minX * vue.echelle + vue.tx) * ratio);
    y0 = Math.min(y0, (c.boite.minY * vue.echelle + vue.ty) * ratio);
    x1 = Math.max(x1, (c.boite.maxX * vue.echelle + vue.tx) * ratio);
    y1 = Math.max(y1, (c.boite.maxY * vue.echelle + vue.ty) * ratio);
  }
  const x = Math.max(0, Math.floor(x0));
  const y = Math.max(0, Math.floor(y0));
  const w = Math.max(1, Math.min(L, Math.ceil(x1)) - x);
  const h = Math.max(1, Math.min(H, Math.ceil(y1)) - y);
  const masque = document.createElement('canvas');
  masque.width = w;
  masque.height = h;
  const cm = masque.getContext('2d', { willReadFrequently: true })!;
  cm.setTransform(vue.echelle * ratio, 0, 0, vue.echelle * ratio, vue.tx * ratio - x, vue.ty * ratio - y);
  cm.fillStyle = '#000';
  for (const c of choisis) cm.fill(new Path2D(c.d));
  const alpha = cm.getImageData(0, 0, w, h).data;
  const indice = new Int32Array(w * h).fill(-1);
  let nb = 0;
  for (let i = 0; i < w * h; i++) if (alpha[i * 4 + 3] > 127) indice[i] = nb++;
  const px = new Float32Array(nb);
  const py = new Float32Array(nb);
  const zp = new Float32Array(nb);
  const ombre = new Float32Array(nb);
  const echelle = vue.echelle * ratio;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const a = indice[j * w + i];
      if (a < 0) continue;
      px[a] = x + i + 0.5;
      py[a] = y + j + 0.5;
      zp[a] = altitudeMonde(reliefs, (x + i + 0.5 - vue.tx * ratio) / echelle, (y + j + 0.5 - vue.ty * ratio) / echelle);
      ombre[a] = ombreFond[(y + j) * L + (x + i)] ?? 0.71;
    }

  // Points du modèle en pixels de sortie ; maille typique = distance médiane au plus proche voisin.
  const np = donnees.lat.length;
  const ptx = new Float32Array(np);
  const pty = new Float32Array(np);
  for (let k = 0; k < np; k++) {
    const p = versSortie(g, donnees.lat[k], donnees.lon[k]);
    ptx[k] = p.x;
    pty[k] = p.y;
  }
  const cellule = 24;
  const casiers = new Map<number, number[]>();
  const cleCasier = (cx: number, cy: number) => cx * 100003 + cy;
  for (let k = 0; k < np; k++) {
    const cle = cleCasier(Math.floor(ptx[k] / cellule), Math.floor(pty[k] / cellule));
    (casiers.get(cle) ?? casiers.set(cle, []).get(cle)!).push(k);
  }
  const voisins = (cx: number, cy: number, rayon: number) => {
    const r = Math.ceil(rayon / cellule);
    const bx = Math.floor(cx / cellule);
    const by = Math.floor(cy / cellule);
    const liste: number[] = [];
    for (let i = bx - r; i <= bx + r; i++) for (let j = by - r; j <= by + r; j++) liste.push(...(casiers.get(cleCasier(i, j)) ?? []));
    return liste;
  };
  const distancesNN: number[] = [];
  for (let k = 0; k < np; k += Math.max(1, Math.floor(np / 400))) {
    let m = Infinity;
    for (const o of voisins(ptx[k], pty[k], cellule * 4)) if (o !== k) m = Math.min(m, Math.hypot(ptx[o] - ptx[k], pty[o] - pty[k]));
    if (Number.isFinite(m)) distancesNN.push(m);
  }
  distancesNN.sort((a, b) => a - b);
  const sigma = Math.max(3, (distancesNN[Math.floor(distancesNN.length / 2)] ?? 20) * 0.9);
  const rayon = sigma * 2.6;

  /** Poids normalisés des points autour d'un endroit (au moins le plus proche). */
  const poidsDe = (cx: number, cy: number): [number[], number[]] => {
    const ids: number[] = [];
    const ws: number[] = [];
    let proche = -1;
    let dProche = Infinity;
    for (const k of voisins(cx, cy, rayon * 3)) {
      const d2 = (ptx[k] - cx) ** 2 + (pty[k] - cy) ** 2;
      if (d2 < dProche) {
        dProche = d2;
        proche = k;
      }
      if (d2 > rayon * rayon) continue;
      ids.push(k);
      ws.push(Math.exp(-d2 / (2 * sigma * sigma)));
    }
    if (!ids.length && proche >= 0) return [[proche], [1]];
    return [ids, ws];
  };
  // Valeurs d'un pas en un endroit : pluie (mm) et température ramenée au niveau de la mer (moyenne début / fin du pas).
  const valeursPas = (ids: number[], ws: number[], k: number): [number, number] | null => {
    let sp = 0, wp = 0, st = 0, wt = 0;
    for (let q = 0; q < ids.length; q++) {
      const id = ids[q];
      const p = donnees.p[id][k];
      if (p != null) {
        sp += p * ws[q];
        wp += ws[q];
      }
      const t1 = donnees.tc[id][k];
      const t0 = k > 0 ? (donnees.tc[id][k - 1] ?? t1) : t1;
      if (t1 != null && t0 != null) {
        st += ((t0 + t1) / 2 + GRADIENT * donnees.alt[id]) * ws[q];
        wt += ws[q];
      }
    }
    return wp && wt ? [sp / wp, st / wt] : null;
  };

  // Grille grossière (pas de 8 pixels) : pluie et température au niveau de la mer de chaque pas.
  const G = 8;
  const gx = Math.ceil(w / G) + 1;
  const gy = Math.ceil(h / G) + 1;
  const gP = new Float32Array(gx * gy);
  const gT = new Float32Array(gx * gy);
  const gOk = new Uint8Array(gx * gy);
  const poidsGrille = Array.from({ length: gx * gy }, (_, q) => poidsDe(x + (q % gx) * G, y + Math.floor(q / gx) * G));
  const cumul = new Float32Array(nb);
  const cumuls: Uint16Array[] = [new Uint16Array(nb)];
  for (let k = 0; k < n; k++) {
    for (let q = 0; q < gx * gy; q++) {
      const v = valeursPas(poidsGrille[q][0], poidsGrille[q][1], k);
      gOk[q] = v ? 1 : 0;
      gP[q] = v ? v[0] : 0;
      gT[q] = v ? v[1] : 99;
    }
    for (let a = 0; a < nb; a++) {
      const u = (px[a] - x) / G;
      const v = (py[a] - y) / G;
      const i = Math.min(gx - 2, Math.floor(u));
      const j = Math.min(gy - 2, Math.floor(v));
      const fu = u - i;
      const fv = v - j;
      const q = j * gx + i;
      const p = (gP[q] * (1 - fu) + gP[q + 1] * fu) * (1 - fv) + (gP[q + gx] * (1 - fu) + gP[q + gx + 1] * fu) * fv;
      if (p <= 0.02) continue;
      const t0 = (gT[q] * (1 - fu) + gT[q + 1] * fu) * (1 - fv) + (gT[q + gx] * (1 - fu) + gT[q + gx + 1] * fu) * fv;
      cumul[a] += p * fractionNeige(t0 - GRADIENT * zp[a]);
    }
    const c = new Uint16Array(nb);
    for (let a = 0; a < nb; a++) c[a] = Math.min(65535, Math.round(cumul[a] * 100));
    cumuls.push(c);
  }

  // Stations : haut et bas du domaine, au point même.
  const stations = STATIONS_PYRENEES.map((station) => {
    const p = versSortie(g, station.lat, station.lon);
    const [ids, ws] = poidsDe(p.x, p.y);
    const haut = [0];
    const bas = [0];
    for (let k = 0; k < n; k++) {
      const v = valeursPas(ids, ws, k);
      haut.push(haut[k] + (v ? v[0] * fractionNeige(v[1] - GRADIENT * station.haut) : 0));
      bas.push(bas[k] + (v ? v[0] * fractionNeige(v[1] - GRADIENT * station.bas) : 0));
    }
    return { station, x: p.x, y: p.y, haut, bas };
  });
  return { x, y, w, h, indice, ombre, cumuls, instants, stations, ombreFond };
}

/** Ombrage de tout le fond : à calculer une fois par format. */
export const ombrageFond = ombrage;

// ——— Dessin ———

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
const touche = (a: Rect, b: Rect, m = 0) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;

function arrondi(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function police(ctx: CanvasRenderingContext2D, taille: number, graisse: number, espacement = 0) {
  ctx.font = `${graisse} ${taille}px ${POLICE_NEIGE}`;
  (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${espacement}px`;
}
/** Texte avec halo (noms de villes et de stations). */
function texteHalo(ctx: CanvasRenderingContext2D, texte: string, x: number, y: number, encre: string, halo: string, epaisseur = 3) {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = halo;
  ctx.lineWidth = epaisseur;
  ctx.strokeText(texte, x, y);
  ctx.fillStyle = encre;
  ctx.fillText(texte, x, y);
}

/** Fond de carte (sous la neige) : mers, terres voisines, départements, relief ombré. */
export function dessinerFond(g: Geometrie, hab: Habillage, terres: TerresNeige, contours: ContourDep[], ombre: Float32Array): HTMLCanvasElement {
  const { L, H, vue, ratio } = g;
  const c = document.createElement('canvas');
  c.width = L;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = hab.mer;
  ctx.fillRect(0, 0, L, H);
  ctx.setTransform(vue.echelle * ratio, 0, 0, vue.echelle * ratio, vue.tx * ratio, vue.ty * ratio);
  const visible = (b: { minX: number; minY: number; maxX: number; maxY: number }) =>
    (b.maxX * vue.echelle + vue.tx) * ratio > -20 && (b.minX * vue.echelle + vue.tx) * ratio < L + 20 && (b.maxY * vue.echelle + vue.ty) * ratio > -20 && (b.minY * vue.echelle + vue.ty) * ratio < H + 20;
  ctx.fillStyle = hab.terres;
  for (const a of terres.anneaux) if (visible(a)) ctx.fill(new Path2D(a.d));
  ctx.fillStyle = hab.france;
  for (const d of contours) if (visible(d.boite)) ctx.fill(new Path2D(d.d));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // Relief : ombres (multiplication) et lumières (éclaircissement) d'après l'ombrage.
  const sombre = hab.id === 'marine';
  const ombres = ctx.createImageData(L, H);
  const lumieres = ctx.createImageData(L, H);
  for (let i = 0; i < L * H; i++) {
    const s = ombre[i];
    const o = i * 4;
    const nuit = Math.max(0, Math.min(1, (0.71 - s) / 0.71));
    const jour = Math.max(0, Math.min(1, (s - 0.71) / 0.29));
    ombres.data[o] = ombres.data[o + 1] = ombres.data[o + 2] = 0;
    ombres.data[o + 3] = Math.round(255 * nuit * (sombre ? 0.55 : 0.42));
    lumieres.data[o] = lumieres.data[o + 1] = lumieres.data[o + 2] = 255;
    lumieres.data[o + 3] = Math.round(255 * jour * (sombre ? 0.16 : 0.35));
  }
  const calque = document.createElement('canvas');
  calque.width = L;
  calque.height = H;
  const cc = calque.getContext('2d')!;
  cc.putImageData(ombres, 0, 0);
  ctx.drawImage(calque, 0, 0);
  cc.clearRect(0, 0, L, H);
  cc.putImageData(lumieres, 0, 0);
  ctx.drawImage(calque, 0, 0);
  return c;
}

/** Bulle d'une station (taille logique). */
const BW = 96;
const BH = 52;
const NOM = 18;

export interface Placement {
  stations: { indice: number; bulle: Rect; ancre: { x: number; y: number } }[];
  villes: { nom: string; x: number; y: number; gauche: boolean }[];
}
/** Place les bulles des stations (près de leur station, sans se toucher, dans le cadre) puis les noms de villes. Coordonnées logiques. */
export function placer(g: Geometrie, champ: Champ, maxStations: number): Placement {
  const cadre = g.mise.cadre;
  const pris: Rect[] = [];
  const stations: Placement['stations'] = [];
  const marqueurs = champ.stations.map((s) => ({ x: s.x / g.ratio, y: s.y / g.ratio }));
  for (const m of marqueurs) pris.push({ x: m.x - 7, y: m.y - 7, w: 14, h: 12 });
  champ.stations.forEach((s, indice) => {
    if (stations.length >= maxStations) return;
    const m = marqueurs[indice];
    if (m.x < cadre.gauche + 10 || m.x > cadre.droite - 10 || m.y < cadre.haut + 10 || m.y > cadre.bas - 10) return;
    let choix: Rect | null = null;
    // Au-dessus d'abord (côté France), puis au-dessous (côté Espagne), puis de biais.
    const angles = [-90, -70, -110, -50, -130, 90, 70, 110, -30, -150, 50, 130];
    for (const rayon of [62, 84, 108, 134, 162, 194]) {
      for (const a of angles) {
        const cx = m.x + rayon * Math.cos((a * Math.PI) / 180);
        const cy = m.y + rayon * Math.sin((a * Math.PI) / 180);
        const r = { x: cx - BW / 2, y: cy - (BH + NOM) / 2, w: BW, h: BH + NOM };
        if (r.x < cadre.gauche + 6 || r.x + r.w > cadre.droite - 6 || r.y < cadre.haut + 4 || r.y + r.h > cadre.bas - 4) continue;
        if (pris.some((p) => touche(r, p, 6))) continue;
        choix = r;
        break;
      }
      if (choix) break;
    }
    if (!choix) return;
    pris.push(choix);
    const bulle = { x: choix.x, y: choix.y, w: BW, h: BH };
    // Le trait part du bord de la bulle le plus proche de la station.
    const ancre = { x: Math.max(bulle.x + 14, Math.min(bulle.x + bulle.w - 14, m.x)), y: m.y < bulle.y ? bulle.y : m.y > bulle.y + bulle.h ? bulle.y + bulle.h : bulle.y + bulle.h / 2 };
    stations.push({ indice, bulle, ancre });
  });
  const villes: Placement['villes'] = [];
  for (const [nom, lat, lon] of VILLES_PYRENEES) {
    const p = versSortie(g, lat, lon);
    const vx = p.x / g.ratio;
    const vy = p.y / g.ratio;
    if (vx < cadre.gauche + 20 || vx > cadre.droite - 20 || vy < cadre.haut + 14 || vy > cadre.bas - 14) continue;
    const largeur = nom.length * 8.6 + 4;
    let place: Rect | null = null;
    let gauche = false;
    for (const gch of [false, true]) {
      const r = { x: gch ? vx - 9 - largeur : vx + 9, y: vy - 11, w: largeur, h: 22 };
      if (r.x < cadre.gauche + 4 || r.x + r.w > cadre.droite - 4) continue;
      if (pris.some((o) => touche(r, o, 4) || touche({ x: vx - 5, y: vy - 5, w: 10, h: 10 }, o, 2))) continue;
      place = r;
      gauche = gch;
      break;
    }
    if (!place) continue;
    pris.push(place, { x: vx - 5, y: vy - 5, w: 10, h: 10 });
    villes.push({ nom, x: vx, y: vy, gauche });
  }
  return { stations, villes };
}

export interface Textes {
  titre: string;
  sousTitre: string;
  zone: string;
  legende: string;
  source: string;
}

/** Découpe un titre (passages surlignés entre crochets) en lignes tenant dans `largeur`. */
function lignesTitre(ctx: CanvasRenderingContext2D, titre: string, largeur: number, padding: number) {
  const morceaux = titre.split(/(\[[^\]]*\])/).filter((m) => m !== '');
  const jetons: { texte: string; surligne: boolean }[] = [];
  for (const m of morceaux) {
    if (m.startsWith('[') && m.endsWith(']')) jetons.push({ texte: m.slice(1, -1), surligne: true });
    else for (const mot of m.split(/(\s+)/)) if (mot) jetons.push({ texte: mot, surligne: false });
  }
  const lignes: { texte: string; surligne: boolean; w: number }[][] = [[]];
  let courant = 0;
  for (const j of jetons) {
    const espace = /^\s+$/.test(j.texte);
    const wj = ctx.measureText(j.texte).width + (j.surligne ? 2 * padding + 4 : 0);
    const ligne = lignes[lignes.length - 1];
    if (!espace && courant + wj > largeur && ligne.length) {
      while (ligne.length && /^\s+$/.test(ligne[ligne.length - 1].texte)) ligne.pop();
      lignes.push([]);
      courant = 0;
      if (espace) continue;
    }
    if (espace && !lignes[lignes.length - 1].length) continue;
    lignes[lignes.length - 1].push({ ...j, w: wj });
    courant += wj;
  }
  return lignes;
}

/** Lignes d'un paragraphe simple. */
function lignesTexte(ctx: CanvasRenderingContext2D, texte: string, largeur: number): string[] {
  const lignes: string[] = [];
  for (const para of texte.split('\n')) {
    let ligne = '';
    for (const mot of para.split(' ')) {
      const essai = ligne ? `${ligne} ${mot}` : mot;
      if (ctx.measureText(essai).width > largeur && ligne) {
        lignes.push(ligne);
        ligne = mot;
      } else ligne = essai;
    }
    lignes.push(ligne);
  }
  return lignes;
}

/** Icônes des pastilles (repère 20 × 20). */
function icone(ctx: CanvasRenderingContext2D, type: 'flocon' | 'lieu' | 'prevision', x: number, y: number, couleur: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(17 / 20, 17 / 20);
  ctx.strokeStyle = couleur;
  ctx.fillStyle = couleur;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (type === 'flocon') {
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3 + Math.PI / 2;
      const dx = Math.cos(a) * 7.5;
      const dy = Math.sin(a) * 7.5;
      ctx.beginPath();
      ctx.moveTo(10 - dx, 10 - dy);
      ctx.lineTo(10 + dx, 10 + dy);
      ctx.stroke();
      for (const sgn of [1, -1]) {
        const bx = 10 + sgn * dx * 0.62;
        const by = 10 + sgn * dy * 0.62;
        for (const r of [0.55, -0.55]) {
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + sgn * Math.cos(a + r) * 3, by + sgn * Math.sin(a + r) * 3);
          ctx.stroke();
        }
      }
    }
  } else if (type === 'lieu') {
    ctx.stroke(new Path2D('M10 18s-5.5-5.2-5.5-9.3a5.5 5.5 0 0 1 11 0C15.5 12.8 10 18 10 18zm0-7.2a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'));
  } else {
    ctx.beginPath();
    ctx.arc(10, 10, 4.6, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Calque du dessus (fixe) : limites des départements, frontières, villes, en-tête (marque, titre, sous-titre, pastilles), légende et source. */
export function dessinerDessus(g: Geometrie, hab: Habillage, terres: TerresNeige, contours: ContourDep[], placement: Placement, textes: Textes, logo: HTMLImageElement | null): HTMLCanvasElement {
  const { L, H, vue, ratio, mise } = g;
  const c = document.createElement('canvas');
  c.width = L;
  c.height = H;
  const ctx = c.getContext('2d')!;
  // Limites des départements et frontières, en traits fins.
  ctx.setTransform(vue.echelle * ratio, 0, 0, vue.echelle * ratio, vue.tx * ratio, vue.ty * ratio);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = hab.id === 'marine' ? 'rgba(255,255,255,0.28)' : 'rgba(110,110,105,0.45)';
  ctx.lineWidth = (0.7 * ratio) / (vue.echelle * ratio);
  for (const d of contours) ctx.stroke(new Path2D(d.d));
  ctx.strokeStyle = hab.frontieres;
  ctx.lineWidth = (1.3 * ratio) / (vue.echelle * ratio);
  for (const f of terres.frontieres) ctx.stroke(new Path2D(f.d));
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  // Villes.
  police(ctx, 15, 800);
  ctx.textBaseline = 'middle';
  for (const v of placement.villes) {
    ctx.beginPath();
    ctx.arc(v.x, v.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = hab.point.fond;
    ctx.fill();
    ctx.strokeStyle = hab.point.bord;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = v.gauche ? 'right' : 'left';
    texteHalo(ctx, v.nom, v.gauche ? v.x - 9 : v.x + 9, v.y + 0.5, hab.ville.fond, hab.ville.halo, 3.5);
  }
  ctx.textAlign = 'left';

  // En-tête : marque (la date, qui change, est dessinée à chaque image).
  const T = mise.texte;
  ctx.textBaseline = 'middle';
  if (logo) {
    const hl = 36;
    const wl = (logo.naturalWidth / logo.naturalHeight) * hl;
    ctx.drawImage(logo, T.x, T.y + 2, wl, hl);
  } else {
    police(ctx, T.w < 500 ? 21 : 24, 900, -0.4);
    ctx.fillStyle = '#e00020';
    ctx.fillText('A', T.x, T.y + 20);
    const wA = ctx.measureText('A').width;
    ctx.fillStyle = hab.signature;
    ctx.fillText('lertes-meteo.com', T.x + wA, T.y + 20);
  }

  // Titre.
  let yy = T.y + 40 + 18;
  police(ctx, T.titre, 800, -0.015 * T.titre);
  const padding = 14;
  const lignes = lignesTitre(ctx, textes.titre, T.w, padding);
  ctx.textBaseline = 'alphabetic';
  for (const ligne of lignes) {
    let xx = T.x;
    const base = yy + T.interligne * 0.5 + T.titre * 0.36;
    for (const m of ligne) {
      if (m.surligne) {
        const hS = T.titre * 1.12;
        arrondi(ctx, xx + 2, base - T.titre * 0.36 - hS / 2 - 1, m.w - 4, hS, 14);
        ctx.fillStyle = hab.surlignage.bleu;
        ctx.fill();
        ctx.fillStyle = hab.surlignage.texte;
        ctx.fillText(m.texte, xx + 2 + padding, base);
      } else {
        ctx.fillStyle = hab.titre;
        ctx.fillText(m.texte, xx, base);
      }
      xx += m.w;
    }
    yy += T.interligne;
  }
  // Sous-titre.
  yy += 8;
  police(ctx, T.sous, 500);
  ctx.fillStyle = hab.secondaire;
  for (const l of lignesTexte(ctx, textes.sousTitre, T.w)) {
    ctx.fillText(l, T.x, yy + T.sous * 1.0);
    yy += T.sous * 1.3;
  }
  // Pastilles.
  yy += 14;
  let xx = T.x;
  police(ctx, 14, 800, 0.42);
  ctx.textBaseline = 'middle';
  for (const [texte, type] of [['CHUTES DE NEIGE', 'flocon'], [textes.zone.toUpperCase(), 'lieu'], ['PRÉVISION', 'prevision']] as const) {
    const wt = ctx.measureText(texte).width;
    const wp = 10 + 17 + 6 + wt + 14;
    if (xx + wp > T.x + T.w) {
      xx = T.x;
      yy += 40;
    }
    arrondi(ctx, xx, yy, wp, 32, 16);
    ctx.fillStyle = hab.puce.fond;
    ctx.fill();
    ctx.strokeStyle = hab.puce.bord;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    icone(ctx, type, xx + 10, yy + 7.5, hab.puce.texte);
    ctx.fillStyle = hab.puce.texte;
    ctx.fillText(texte, xx + 10 + 17 + 6, yy + 16.5);
    xx += wp + 8;
  }

  // Pied : source (en bas), légende au-dessus.
  const P = mise.pied;
  police(ctx, 14, 500);
  const lignesSource = lignesTexte(ctx, textes.source, P.w);
  let bas = mise.H - P.bas;
  ctx.fillStyle = hab.source;
  ctx.textBaseline = 'alphabetic';
  for (let k = lignesSource.length - 1; k >= 0; k--) {
    ctx.fillText(lignesSource[k], P.x, bas - 4);
    bas -= 18.2;
  }
  bas -= 12;
  // Repères, barre, titre de la légende.
  const W = P.legende;
  const pos = (k: number) => P.x + (k / (PALIERS_NEIGE.length - 1)) * W;
  police(ctx, W < 500 ? 14 : 15.5, 800);
  ctx.fillStyle = hab.reperes;
  // Repères : le premier calé à gauche, le dernier à droite ; un repère qui toucherait son voisin est omis.
  const dernier = PALIERS_NEIGE.length - 1;
  const reperes = PALIERS_NEIGE.map((v, k) => {
    const t = k === dernier ? `${v}+` : String(v);
    const w = ctx.measureText(t).width;
    const x = k === 0 ? P.x : k === dernier ? P.x + W - w : pos(k) - w / 2;
    return { t, x, w };
  });
  const finDernier = reperes[dernier].x;
  let bord = -Infinity;
  for (const [k, r] of reperes.entries()) {
    if (k < dernier && (r.x < bord + 6 || r.x + r.w > finDernier - 6)) continue;
    ctx.fillText(r.t, r.x, bas - 4);
    bord = r.x + r.w;
  }
  bas -= 21 + 5;
  const degrade = ctx.createLinearGradient(P.x, 0, P.x + W, 0);
  COULEURS_NEIGE.forEach((col, k) => degrade.addColorStop(k / (COULEURS_NEIGE.length - 1), `rgb(${col.join(',')})`));
  arrondi(ctx, P.x, bas - 13, W, 13, 7);
  ctx.fillStyle = degrade;
  ctx.fill();
  ctx.strokeStyle = hab.contourLegende;
  ctx.lineWidth = 1;
  ctx.stroke();
  bas -= 13 + 7;
  police(ctx, 15, 900, 1.05);
  ctx.fillStyle = hab.titre;
  const titreLeg = 'CHUTES DE NEIGE CUMULÉES';
  ctx.fillText(titreLeg, P.x, bas - 3);
  const wl = ctx.measureText(titreLeg).width;
  police(ctx, 14, 500);
  ctx.fillStyle = hab.secondaire;
  ctx.fillText(textes.legende, P.x + wl + 10, bas - 3);
  return c;
}

const dateCourte = (ms: number) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(ms)).toUpperCase();

/** Flocons : positions de départ fixes (tirage déterministe), chute continue. */
export interface Flocon {
  x: number;
  y: number;
  vitesse: number;
  r: number;
  amplitude: number;
  phase: number;
}
export function creerFlocons(champ: Champ, ratio: number): Flocon[] {
  let graine = 12345;
  const hasard = () => ((graine = (graine * 16807) % 2147483647) - 1) / 2147483646;
  const nb = Math.min(1400, Math.round((champ.w * champ.h) / (650 * ratio * ratio)));
  return Array.from({ length: nb }, () => ({
    x: hasard() * champ.w,
    y: hasard() * champ.h,
    vitesse: (22 + hasard() * 26) * ratio,
    r: (1.6 + hasard() * 2) * ratio,
    amplitude: (3 + hasard() * 7) * ratio,
    phase: hasard() * Math.PI * 2,
  }));
}

/** Durées de la vidéo (secondes) : courte pause au début, animation, image finale tenue. */
export const dureesVideo = (jours: number) => {
  const debut = 0.6;
  const animation = Math.max(6, jours * 3.4);
  const fin = 3;
  return { debut, animation, fin, total: debut + animation + fin };
};

export interface Scene {
  g: Geometrie;
  hab: Habillage;
  champ: Champ;
  fond: HTMLCanvasElement;
  dessus: HTMLCanvasElement;
  placement: Placement;
  flocons: Flocon[];
  jours: number;
}

/** Dessine l'image de l'instant `s` (secondes depuis le début de la vidéo) sur un contexte à la taille de sortie. */
export function dessinerImage(ctx: CanvasRenderingContext2D, scene: Scene, s: number, calque: HTMLCanvasElement) {
  const { g, hab, champ, fond, dessus, placement, flocons } = scene;
  const { ratio } = g;
  const d = dureesVideo(scene.jours);
  const n = champ.cumuls.length - 1;
  // Temps régulier : une heure dure autant à l'écran, que les échéances soient de 1, 3 ou 6 h.
  const ins = champ.instants;
  const cible = ins[0] + (ins[n] - ins[0]) * Math.max(0, Math.min(1, (s - d.debut) / d.animation));
  let k = 0;
  while (k < n - 1 && ins[k + 1] <= cible) k++;
  const f = Math.max(0, Math.min(1, (cible - ins[k]) / (ins[k + 1] - ins[k] || 1)));
  const tau = k + f;
  const ca = champ.cumuls[k];
  const cb = champ.cumuls[k + 1];

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(fond, 0, 0);

  // Neige : couleur du cumul, nuancée par le relief ; fondu de 0,6 à 1 cm.
  const { w, h, indice, ombre } = champ;
  if (calque.width !== w || calque.height !== h) {
    calque.width = w;
    calque.height = h;
  }
  const cc = calque.getContext('2d')!;
  const image = cc.createImageData(w, h);
  const px = image.data;
  for (let i = 0; i < w * h; i++) {
    const a = indice[i];
    if (a < 0) continue;
    const v = (ca[a] + (cb[a] - ca[a]) * f) / 100;
    if (v < 0.6) continue;
    const t = Math.min(800, Math.round(v * 4)) * 3;
    const m = 1 + 0.6 * (ombre[a] - 0.71);
    const o = i * 4;
    px[o] = TABLE[t] * m;
    px[o + 1] = TABLE[t + 1] * m;
    px[o + 2] = TABLE[t + 2] * m;
    px[o + 3] = Math.round(240 * Math.min(1, (v - 0.6) / 0.4));
  }
  cc.putImageData(image, 0, 0);
  ctx.drawImage(calque, champ.x, champ.y);
  ctx.drawImage(dessus, 0, 0);

  // Flocons : là où il neige à cet instant, d'autant plus visibles que la neige tombe fort.
  if (tau < n) {
    const heures = Math.max(1, (champ.instants[k + 1] - champ.instants[k]) / 3600_000);
    const sombre = hab.id === 'marine';
    for (const fl of flocons) {
      const yy = (fl.y + fl.vitesse * s) % h;
      const xx = fl.x + fl.amplitude * Math.sin(fl.phase + s * 1.3);
      const i = Math.floor(yy) * w + Math.floor(xx);
      const a = xx >= 0 && xx < w ? indice[i] : -1;
      if (a < 0) continue;
      const taux = (cb[a] - ca[a]) / 100 / heures;
      if (taux < 0.03) continue;
      const op = Math.min(1, 0.45 + taux / 0.5);
      ctx.globalAlpha = op;
      ctx.beginPath();
      ctx.arc(champ.x + xx, champ.y + yy, fl.r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      if (!sombre) {
        ctx.strokeStyle = 'rgba(30,60,130,0.6)';
        ctx.lineWidth = 0.8 * ratio;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Stations : marqueur, trait, bulle (haut et bas du domaine), nom.
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  for (const p of placement.stations) {
    const st = champ.stations[p.indice];
    const mx = st.x / ratio;
    const my = st.y / ratio;
    ctx.strokeStyle = hab.trait.couleur;
    ctx.globalAlpha = hab.trait.opacite;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(p.ancre.x, p.ancre.y);
    ctx.lineTo(mx, my);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(mx, my - 6.5);
    ctx.lineTo(mx + 6, my + 4);
    ctx.lineTo(mx - 6, my + 4);
    ctx.closePath();
    ctx.fillStyle = hab.point.fond;
    ctx.fill();
    ctx.strokeStyle = hab.point.bord;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  for (const p of placement.stations) {
    const st = champ.stations[p.indice];
    const haut = Math.round(st.haut[k] + (st.haut[k + 1] - st.haut[k]) * f);
    const bas = Math.round(st.bas[k] + (st.bas[k + 1] - st.bas[k]) * f);
    const rvb = couleurNeige(haut);
    const fondBulle = rvb ? `rgb(${rvb.join(',')})` : hab.date.fond;
    const encre = rvb ? ((0.2126 * rvb[0] + 0.7152 * rvb[1] + 0.0722 * rvb[2]) / 255 > 0.55 ? '#0d1b3a' : '#ffffff') : hab.date.texte;
    const b = p.bulle;
    if (hab.anneauBulle) {
      arrondi(ctx, b.x - 1, b.y - 1, b.w + 2, b.h + 2, 15);
      ctx.fillStyle = hab.anneauBulle;
      ctx.fill();
    }
    arrondi(ctx, b.x, b.y, b.w, b.h, 14);
    ctx.fillStyle = hab.bordBulle;
    ctx.fill();
    arrondi(ctx, b.x + 2.5, b.y + 2.5, b.w - 5, b.h - 5, 11.5);
    ctx.fillStyle = fondBulle;
    ctx.fill();
    // Ligne du haut : ▲ et la valeur ; ligne du bas : ▼ et la valeur, plus petite.
    ctx.fillStyle = encre;
    ctx.textBaseline = 'alphabetic';
    const triangle = (x: number, y: number, t: number, bas: boolean) => {
      ctx.beginPath();
      if (bas) {
        ctx.moveTo(x - t / 2, y - t * 0.85);
        ctx.lineTo(x + t / 2, y - t * 0.85);
        ctx.lineTo(x, y);
      } else {
        ctx.moveTo(x, y - t * 0.85);
        ctx.lineTo(x + t / 2, y);
        ctx.lineTo(x - t / 2, y);
      }
      ctx.closePath();
      ctx.fill();
    };
    police(ctx, 24, 800, -0.3);
    const vH = String(haut);
    const wv = ctx.measureText(vH).width;
    police(ctx, 12, 700);
    const wu = ctx.measureText('cm').width;
    const total = 12 + 5 + wv + 3 + wu;
    let x0 = b.x + (b.w - total) / 2;
    triangle(x0 + 6, b.y + 26, 11, false);
    police(ctx, 24, 800, -0.3);
    ctx.fillText(vH, x0 + 17, b.y + 27);
    police(ctx, 12, 700);
    ctx.fillText('cm', x0 + 17 + wv + 3, b.y + 27);
    police(ctx, 15, 700);
    const vB = `${bas}`;
    const wb = ctx.measureText(vB).width;
    police(ctx, 11, 700);
    const wu2 = ctx.measureText('cm').width;
    const total2 = 10 + 5 + wb + 3 + wu2;
    x0 = b.x + (b.w - total2) / 2;
    triangle(x0 + 5, b.y + 44, 9, true);
    police(ctx, 15, 700);
    ctx.fillText(vB, x0 + 15, b.y + 44);
    police(ctx, 11, 700);
    ctx.fillText('cm', x0 + 15 + wb + 3, b.y + 44);
    // Nom de la station sous la bulle.
    police(ctx, 13.5, 700);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    texteHalo(ctx, st.station.nom, b.x + b.w / 2, b.y + b.h + 3, hab.titre, hab.mer, 3.5);
    ctx.textAlign = 'left';
  }

  // Date et heure de l'image (en haut à droite).
  const T = g.mise.texte;
  const instant = champ.instants[k] + (champ.instants[k + 1] - champ.instants[k]) * f;
  const heure = Math.floor(instant / 3600_000) * 3600_000;
  const morceaux = [dateCourte(heure), typographieFr(heureParis(new Date(heure).toISOString()))];
  police(ctx, T.w < 500 ? 17 : 18, 800, 0.18);
  const w0 = ctx.measureText(morceaux[0]).width;
  const w1 = ctx.measureText(morceaux[1]).width;
  const wd = 16 + w0 + 10 + 1.5 + 10 + w1 + 16;
  const xd = T.x + T.w - wd;
  arrondi(ctx, xd, T.y + 2, wd, 36, 18);
  ctx.fillStyle = hab.date.fond;
  ctx.fill();
  if (hab.id !== 'marine') {
    ctx.strokeStyle = hab.date.trait;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = hab.date.texte;
  ctx.textBaseline = 'middle';
  ctx.fillText(morceaux[0], xd + 16, T.y + 20.5);
  ctx.fillRect(xd + 16 + w0 + 10, T.y + 10, 1.5, 20);
  ctx.fillText(morceaux[1], xd + 16 + w0 + 10 + 1.5 + 10, T.y + 20.5);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/** Textes proposés d'après le champ : le plus gros cumul en haut des stations, la période. */
export function textesAuto(champ: Champ, modeleLibelle: string): { titre: string; sousTitre: string; legende: string; source: string } {
  const n = champ.cumuls.length - 1;
  const meilleure = champ.stations.reduce((a, b) => (b.haut[n] > a.haut[n] ? b : a));
  const max = Math.round(meilleure.haut[n]);
  const jour = (ms: number, long = true) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', ...(long ? { day: 'numeric', month: 'long' } : {}) }).format(new Date(ms));
  const debut = champ.instants[0];
  const fin = champ.instants[n];
  const titre = max >= 100 ? 'Plus de [1 m] de neige en altitude' : max >= 2 ? `Jusqu’à [${max} cm] de neige en altitude` : max >= 1 ? 'Quelques [centimètres] de neige en altitude' : 'Pas de neige notable sur les Pyrénées';
  const h = (ms: number) => heureParis(new Date(ms).toISOString()).replace(/h00$/, 'h');
  // Fin à minuit : « jeudi 24h » plutôt que « vendredi 0h ».
  const finTexte = h(fin) === '0h' ? `${jour(fin - 3600_000, false)} 24h` : `${jour(fin, false)} ${h(fin)}`;
  const periode = `de ${jour(debut, false)} ${h(debut)} à ${finTexte}`;
  const sousTitre = max >= 1 ? `Neige fraîche cumulée ${periode} · ${max} cm en haut du domaine de ${meilleure.station.nom}` : `Neige fraîche cumulée ${periode}`;
  return {
    titre: typographieFr(titre),
    sousTitre: typographieFr(sousTitre),
    legende: typographieFr(`cm, depuis ${jour(debut, false)} ${h(debut)}`),
    source: typographieFr(`▲ haut du domaine · ▼ bas du domaine. Modèle ${modeleLibelle}, neige calculée selon l'altitude par Alertes-Météo · 1 mm d'eau = 1 cm`),
  };
}
