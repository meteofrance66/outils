import type { Habillage, Mise } from './affiche-style';
import type { PointsNeige } from './sources';
import type { ZoneNeige } from './zones-neige';
import { ajusterVue, versEcran, versMonde, type Boite, type Vue } from './projection-france';
import { aLieu, heureParis, typographieFr } from './affiche-textes';
import { segmentTouche, traitsGenes } from './traits';
import { dessinerAverses, dessinerNuages, type Pluie } from './video-pluie';
import { rvbTemperature } from './palette-affiche';
import { cheminBordTerrestre, cheminEtranger, LISERE } from './lisere-cote';
import { arrondiPluie, memeLieu, periodeTitre, textePluie } from './pluie-relevee';

/**
 * Vidéos de montagne, dans le style des affiches Alertes-Météo : la neige fraîche, la pluie et la neige, ou le total des précipitations
 * s'accumulent au fil des heures, pixel par pixel selon l'altitude du relief (pluie et température des points du modèle, température
 * ramenée à l'altitude du pixel : 0,6 °C par 100 m ; neige sous 0,5 °C, pluie au-dessus de 2 °C, mélange entre les deux ; 1 mm d'eau =
 * 1 cm de neige), avec le haut et le bas des stations de ski (ou des villes et sommets), des flocons là où il neige et, là où il
 * pleut, des nuages, des averses et des ronds d'impact (video-pluie.ts).
 * Zones : voir zones-neige.ts.
 * Vidéo « vague de froid » : la température heure par heure (pas de cumul), ramenée à l'altitude de chaque pixel, isothermes tous les
 * 5 °C et ligne du 0 °C, cristaux de givre qui scintillent là où il gèle ; bulles : température de l'heure et la plus basse depuis le début.
 */

/**
 * Ce que la vidéo cumule (« orages » : le total des précipitations, avec le risque d'orage et des éclairs animés ; « froid » : rien de
 * cumulé, la température de chaque heure ; « pluie-obs » : la pluie tombée, mesurée heure par heure par les stations).
 */
export type GrandeurVideo = 'neige' | 'pluie-neige' | 'total' | 'orages' | 'froid' | 'pluie-obs' | 'rafales';
/** Vidéo des rafales : la plus forte rafale depuis le début, en km/h (pas de cumul ni de relief). */
export const enVent = (g: GrandeurVideo) => g === 'rafales';
/** Vidéo qui cumule l'eau (pluie et neige comptées en mm) : total et orages. */
export const enEau = (g: GrandeurVideo) => g === 'total' || g === 'orages' || g === 'pluie-obs';

export const POLICE_NEIGE = "'Inter Meteo', Inter, 'Segoe UI', system-ui, Arial, sans-serif";
const GRADIENT = 0.006;
const PLUIE_DES = 2;
const NEIGE_SOUS = 0.5;
const fractionNeige = (t: number) => (t <= NEIGE_SOUS ? 1 : t >= PLUIE_DES ? 0 : (PLUIE_DES - t) / (PLUIE_DES - NEIGE_SOUS));

type Rvb = [number, number, number];
/** Paliers d'une légende et leurs couleurs, avec la table de couleurs (TABLE teintes de 0 au dernier palier). */
export interface Palette {
  paliers: number[];
  couleurs: Rvb[];
  table: Uint8ClampedArray;
  /** Repères écrits de la légende, quand ce ne sont pas les paliers eux-mêmes (températures : vide pour un palier non écrit). */
  libelles?: string[];
}
const TABLE = 1024;
/** Indice (× 3) de la couleur d'un cumul dans la table de la palette. */
const caseTable = (p: Palette, v: number) => Math.min(TABLE - 1, Math.round((v / p.paliers[p.paliers.length - 1]) * (TABLE - 1))) * 3;
function couleurDe(paliers: number[], couleurs: Rvb[], v: number): Rvb {
  const dernier = paliers.length - 1;
  if (v >= paliers[dernier]) return couleurs[dernier];
  if (v <= paliers[0]) return couleurs[0];
  let i = 0;
  while (v >= paliers[i + 1]) i++;
  const f = (v - paliers[i]) / (paliers[i + 1] - paliers[i]);
  const a = couleurs[i];
  const b = couleurs[i + 1];
  return [Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f), Math.round(a[2] + (b[2] - a[2]) * f)];
}
function palette(paliers: number[], couleurs: Rvb[]): Palette {
  const fin = paliers[paliers.length - 1];
  const table = new Uint8ClampedArray(TABLE * 3);
  for (let i = 0; i < TABLE; i++) table.set(couleurDe(paliers, couleurs, (i / (TABLE - 1)) * fin), i * 3);
  return { paliers, couleurs, table };
}
/** Neige fraîche (cm) : du voile de neige au violet des très gros cumuls (onze teintes, du plus faible au plus fort). */
const RAMPE_NEIGE: Rvb[] = [[202, 222, 247], [170, 200, 240], [138, 177, 232], [111, 147, 224], [122, 116, 214], [141, 87, 200], [162, 61, 180], [168, 36, 127], [141, 27, 103], [109, 20, 82], [66, 9, 52]];
/** Pluie (mm) de la carte « pluie / neige » : du turquoise au vert d'eau profond, puis or, orange et rouge, distincts de la neige. */
const RAMPE_PLUIE: Rvb[] = [[200, 244, 236], [142, 229, 219], [80, 208, 203], [34, 180, 184], [14, 148, 160], [10, 114, 134], [242, 206, 74], [247, 163, 40], [240, 108, 42], [216, 54, 60], [146, 24, 66]];
/** Total des précipitations (mm) : de l'eau claire au bleu roi, puis indigo, violet, magenta, corail et or. */
const RAMPE_TOTAL: Rvb[] = [[222, 244, 255], [168, 222, 255], [104, 190, 250], [46, 150, 235], [32, 106, 210], [52, 72, 180], [104, 62, 180], [160, 50, 166], [214, 48, 130], [244, 88, 82], [255, 182, 56]];
/** Rafales (km/h) : du vert au jaune, orange, rouge, puis violet pour les tempêtes (couleurs des cartes de vent). */
const RAMPE_VENT: Rvb[] = [[150, 214, 120], [205, 228, 90], [250, 222, 60], [250, 176, 46], [244, 122, 42], [228, 64, 46], [196, 30, 72], [150, 30, 120], [104, 40, 150]];
/** Échelles des rafales (km/h) : la première qui contient la plus forte rafale de la vidéo. */
const ECHELLES_VENT: number[][] = [
  [40, 50, 60, 70, 80],
  [40, 50, 60, 70, 80, 90, 100],
  [40, 50, 60, 70, 80, 90, 100, 110, 120],
  [40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 150],
  [40, 60, 80, 100, 120, 140, 160, 180, 200],
];
/** Rafale (km/h) en dessous de laquelle la carte n'est pas coloriée ; elle se colore pleinement 10 km/h plus haut. */
export const SEUIL_VENT = 35;
/** Teinte à la position f (0 à 1) d'une rampe de couleurs régulièrement réparties. */
function teinte(rampe: Rvb[], f: number): Rvb {
  const x = Math.max(0, Math.min(1, f)) * (rampe.length - 1);
  const i = Math.min(rampe.length - 2, Math.floor(x));
  const u = x - i;
  return [0, 1, 2].map((c) => Math.round(rampe[i][c] + (rampe[i + 1][c] - rampe[i][c]) * u)) as Rvb;
}
/**
 * Échelles possibles (cm ou mm), de la plus courte à la plus longue : chaque vidéo prend la première qui contient son plus fort cumul,
 * pour que toute la rampe de couleurs serve (20 cm de neige ne restent pas dans les bleus pâles d'une échelle qui va à 200).
 */
const ECHELLES: number[][] = [
  [1, 2, 3, 4, 5],
  [1, 2, 3, 4, 5, 6, 8, 10],
  [1, 2, 3, 5, 7, 10, 12, 15],
  [1, 2, 4, 6, 8, 10, 12, 15, 20],
  [1, 2, 5, 8, 10, 12, 15, 20, 25, 30],
  [1, 2, 5, 10, 15, 20, 25, 30, 40, 50],
  [1, 5, 10, 15, 20, 30, 40, 50, 60, 70],
  [1, 5, 10, 20, 30, 40, 50, 60, 80, 100],
  [1, 5, 10, 20, 30, 50, 70, 100, 120, 150],
  [1, 5, 10, 20, 30, 50, 70, 100, 120, 150, 200],
  [1, 5, 10, 20, 30, 50, 70, 100, 150, 200, 300],
  [1, 10, 20, 30, 50, 70, 100, 150, 200, 300, 400, 500],
];
/** Échelle adaptée au plus fort cumul de la vidéo : le dernier palier (« >20 ») atteint ou dépasse 85 % de ce cumul. */
export function paletteAdaptee(rampe: Rvb[], maximum: number): Palette {
  const paliers = ECHELLES.find((e) => e[e.length - 1] >= maximum * 0.85) ?? ECHELLES[ECHELLES.length - 1];
  return palette(paliers, paliers.map((_, i) => teinte(rampe, i / (paliers.length - 1))));
}
/** Échelle des rafales adaptée à la plus forte de la vidéo. */
function paletteVent(maximum: number): Palette {
  const paliers = ECHELLES_VENT.find((e) => e[e.length - 1] >= maximum * 0.9) ?? ECHELLES_VENT[ECHELLES_VENT.length - 1];
  return palette(paliers, paliers.map((_, i) => teinte(RAMPE_VENT, i / (paliers.length - 1))));
}
/** Échelle de la pluie par défaut (celle des affiches). */
const PLUIE = paletteAdaptee(RAMPE_PLUIE, 300);
/** Températures : codées en °C + 100 (entiers positifs des séries, paliers de la palette). */
const DECALAGE_T = 100;
/** « −7 », avec le vrai signe moins. */
const signe = (v: number) => String(v).replace('-', '−').replace('.', ',');
/**
 * Palette des températures (celle des affiches de températures observées), de degré en degré entre les multiples de 5 qui encadrent les
 * températures de la vidéo ; un repère écrit tous les 5 °C (10 °C sur une grande plage).
 */
function paletteTemperature(tMin: number, tMax: number): Palette {
  const bas = Math.max(-40, Math.floor(tMin / 5) * 5);
  const haut = Math.max(bas + 15, Math.min(40, Math.ceil(tMax / 5) * 5));
  const ecart = haut - bas > 40 ? 10 : 5;
  const temps = Array.from({ length: haut - bas + 1 }, (_, k) => bas + k);
  const paliers = temps.map((t) => t + DECALAGE_T);
  const fin = paliers[paliers.length - 1];
  const table = new Uint8ClampedArray(TABLE * 3);
  for (let i = 0; i < TABLE; i++) table.set(rvbTemperature((i / (TABLE - 1)) * fin - DECALAGE_T), i * 3);
  return { paliers, couleurs: temps.map((t) => rvbTemperature(t)), table, libelles: temps.map((t) => (t % ecart === 0 ? signe(t) : '')) };
}
/** Couleur d'un cumul, en dégradé entre les paliers ; null sous 1 (cm ou mm). */
const couleurCumul = (p: Palette, v: number): Rvb | null => (v >= 1 ? couleurDe(p.paliers, p.couleurs, v) : null);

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
/**
 * Altitude retenue pour la neige : celle du relief fin s'il couvre le point ; sur le relief de la France (un pixel monde ≈ 1 km, moyenne
 * des altitudes), la plus haute des quatre cases voisines, car la moyenne rabote les crêtes (mont Lozère à 1 500 m au lieu de 1 699 m) et
 * la neige qui ne tombe que sur les sommets disparaissait.
 */
function altitudeNeige(reliefs: Relief[], wx: number, wy: number): number {
  for (const r of reliefs) {
    const u = (wx - r.x0) * r.parPixelMonde - 0.5;
    const v = (wy - r.y0) * r.parPixelMonde - 0.5;
    if (u < 0 || v < 0 || u >= r.largeur - 1 || v >= r.hauteur - 1) continue;
    if (r.parPixelMonde >= 2) return altitudeMonde([r], wx, wy);
    // Relief des crêtes (plus haute des cases 2 × 2), interpolé entre ses points pour ne pas dessiner de carrés.
    const d = r.data;
    const crete = (i: number, j: number) => {
      const ic = Math.max(0, Math.min(r.largeur - 2, i));
      const jc = Math.max(0, Math.min(r.hauteur - 2, j));
      const o = (jc * r.largeur + ic) * 4;
      const l = r.largeur * 4;
      return Math.max(d[o], d[o + 4], d[o + l], d[o + l + 4]);
    };
    const uu = u - 0.5;
    const vv = v - 0.5;
    const i = Math.floor(uu);
    const j = Math.floor(vv);
    const fu = uu - i;
    const fv = vv - j;
    return ((crete(i, j) * (1 - fu) + crete(i + 1, j) * fu) * (1 - fv) + (crete(i, j + 1) * (1 - fu) + crete(i + 1, j + 1) * fu) * fv) * r.pas;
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
  /** `pts` : points en pixels monde aplatis (côté étranger des frontières, pour le liseré de côte). */
  frontieres: { d: string; minX: number; minY: number; maxX: number; maxY: number; pts?: number[] }[];
}

export interface Geometrie {
  mise: Mise;
  /** Pixels de sortie par pixel logique de l'affiche. */
  ratio: number;
  /** Taille de sortie (pixels). */
  L: number;
  H: number;
  vue: Vue;
  /** Où les bulles et les noms de villes peuvent aller (coordonnées logiques). */
  cadre: Mise['cadre'];
  /** Titre et légende, que les bulles évitent quand la carte passe sous la colonne des textes (coordonnées logiques). */
  obstacles: Rect[];
}
/**
 * Géométrie de la vidéo. En 16:9 (textes à gauche, carte à droite), la carte glisse vers le milieu de l'image tant que la zone ne
 * touche ni le titre ni la légende (`contoursZone` : contours des départements de la zone, en pixels monde).
 */
export function geometrie(mise: Mise, largeurSortie: number, boite: Boite, contoursZone: { d: string }[] = []): Geometrie {
  const ratio = largeurSortie / mise.L;
  const L = Math.round(mise.L * ratio / 2) * 2;
  const H = Math.round(mise.H * ratio / 2) * 2;
  const vue = ajusterVue(boite, mise.france, 0);
  const sansDecalage = { mise, ratio, L, H, vue, cadre: mise.cadre, obstacles: [] };
  if (mise.france.gauche <= 0 || !contoursZone.length || typeof document === 'undefined') return sansDecalage;
  const T = mise.texte;
  const P = mise.pied;
  const obstacles: Rect[] = [
    { x: 0, y: 0, w: T.x + T.w + 14, h: T.y + 58 + 3 * T.interligne + 14 },
    { x: 0, y: mise.H - P.bas - 112, w: P.x + P.legende + 18, h: P.bas + 112 },
  ];
  // La zone est agrandie au plus, calée à droite (peu de mer au-delà de la côte), tant qu'elle tient en hauteur et ne passe ni
  // sous le titre ni sous la légende (masque de la zone en pixels logiques).
  const c = document.createElement('canvas');
  c.width = mise.L;
  c.height = mise.H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return sansDecalage;
  const F = mise.france;
  const centreY = (F.haut + F.bas) / 2;
  const centreX = ((boite.minX + boite.maxX) / 2) * vue.echelle + vue.tx;
  const essayer = (k: number): Vue | null => {
    const echelle = vue.echelle * k;
    // Zoom autour du centre vertical du cadre : seule l'échelle et le décalage vertical changent avant le calage à droite.
    const ty = centreY - (centreY - vue.ty) * k;
    const tx = centreX - (centreX - vue.tx) * k;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, mise.L, mise.H);
    ctx.setTransform(echelle, 0, 0, echelle, tx, ty);
    ctx.fillStyle = '#000';
    for (const z of contoursZone) ctx.fill(new Path2D(z.d));
    const masque = ctx.getImageData(0, 0, mise.L, mise.H).data;
    let x0 = mise.L, x1 = -1, y0 = mise.H, y1 = -1;
    for (let y = 0; y < mise.H; y += 2)
      for (let x = 0; x < mise.L; x += 2)
        if (masque[(y * mise.L + x) * 4 + 3] > 0) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    // Zone vide ou coupée par un bord de l'image : agrandissement refusé.
    if (x1 < 0 || x0 <= 2 || x1 >= mise.L - 3 || y0 <= 2 || y1 >= mise.H - 3) return null;
    // La zone déborde du haut ou du bas de l'image (avant calage : on ne peut corriger qu'horizontalement).
    if (k > 1 && (y0 < F.haut + 10 || y1 > F.bas - 10)) return null;
    const dx = Math.round(F.droite - x1);
    if (x0 + dx < 8) return null;
    const dansZone = (x: number, y: number) => x >= 0 && x < mise.L && y >= 0 && y < mise.H && masque[(y * mise.L + x) * 4 + 3] > 0;
    const libre = obstacles.every((o) => {
      for (let y = Math.max(0, o.y); y < Math.min(mise.H, o.y + o.h); y += 3)
        for (let x = Math.max(0, o.x); x < o.x + o.w; x += 3) if (dansZone(Math.round(x - dx), y)) return false;
      return true;
    });
    return libre ? { ...vue, echelle, tx: tx + dx, ty } : null;
  };
  for (let k = 1.8; k > 1.001; k -= 0.05) {
    const v = essayer(k);
    if (v) return { ...sansDecalage, vue: v, cadre: { ...mise.cadre, gauche: 6 }, obstacles };
  }
  return sansDecalage;
}
/** Pixels monde → pixels de sortie. */
const versSortie = (g: Geometrie, lat: number, lon: number) => {
  const p = versEcran(versMonde(lat, lon), g.vue);
  return { x: p.x * g.ratio, y: p.y * g.ratio };
};

/** Champ calculé : cumuls (× 100) de chaque pas pour chaque pixel des départements de la zone, ombrage du relief. */
export interface Champ {
  grandeur: GrandeurVideo;
  /** Rectangle des pixels calculés (sortie). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Indice du pixel actif, ou −1 hors des départements. */
  indice: Int32Array;
  /** Ombrage (0 à 1, 0,71 sur le plat) des pixels actifs. */
  ombre: Float32Array;
  /**
   * cumuls[k][i] : neige (cm × 100), ou total des précipitations (mm × 100), du pixel actif i à la fin du pas k (cumuls[0] : départ, nul) ;
   * vague de froid : température à cet instant ((°C + 100) × 100).
   */
  cumuls: Uint16Array[];
  /** Carte « pluie / neige » : la pluie (mm × 100), comme `cumuls` ; null sinon. */
  pluies: Uint16Array[] | null;
  /** Instants : départ puis fin de chaque pas (ms). */
  instants: number[];
  /**
   * Stations (cumul en haut et en bas du domaine) ou villes et sommets (`simple` : une seule altitude), à chaque instant (neige ou
   * total ; et pluie pour « pluie / neige »). `mixte` : ville ou sommet où il pleut et neige (« pluie / neige ») : les deux valeurs
   * dans la bulle.
   */
  stations: { nom: string; lat: number; lon: number; x: number; y: number; simple: boolean; mixte: boolean; altitude: number; a?: string; haut: number[]; bas: number[]; pluieHaut: number[]; pluieBas: number[]; orage: number[]; instantMin: number; choisie: boolean }[];
  /**
   * Vidéo des orages : risque d'orage (× 50 ; 1 faible, 2 modéré, 3 fort, 4 sévère) de chaque intervalle entre deux images (`orages[j]` :
   * de l'instant j à j + 1), sur la grille grossière `grille` (cases de G pixels de sortie, depuis le coin du rectangle calculé).
   */
  orages: Uint8Array[] | null;
  grille: { G: number; gx: number; gy: number };
  /** Altitude (m) où la neige commence à tenir (1 cm et plus en fin de vidéo), null sans neige. */
  neigeDes: number | null;
  /** Vague de froid : température la plus basse et la plus haute des pixels de la zone sur toute la vidéo (°C). */
  temperatures: { min: number; max: number } | null;
  /** Vague de froid : altitude (m) de chaque pixel actif, pour alléger les isothermes en montagne. */
  altitudes: Float32Array | null;
  /** Ombrage de toute l'affiche (fond de carte). */
  ombreFond: Float32Array;
  /** Échelles adaptées aux plus forts cumuls de la vidéo : neige ou total, et pluie de la carte « pluie / neige ». */
  palettes: { principale: Palette; pluie: Palette | null };
  /** Pluie et neige tombées (radar, pluviomètres, AROME, stations), et non prévues. */
  observe: boolean;
}

/** Ombrage (éclairage du nord-ouest) de chaque pixel de sortie, d'après le relief. */
function ombrage(g: Geometrie, reliefs: Relief[], latitude: number): Float32Array {
  const { L, H, vue, ratio } = g;
  const z = new Float32Array(L * H);
  const echelle = vue.echelle * ratio;
  for (let y = 0; y < H; y++) {
    const wy = (y + 0.5 - vue.ty * ratio) / echelle;
    for (let x = 0; x < L; x++) z[y * L + x] = altitudeMonde(reliefs, (x + 0.5 - vue.tx * ratio) / echelle, wy);
  }
  // Mètres au sol par pixel de sortie (1 pixel monde ≈ 1 223 m × cos(latitude)), relief exagéré 1,6 fois.
  const metres = (1223 * Math.cos((latitude * Math.PI) / 180)) / echelle;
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
export function calculerChamp(g: Geometrie, zone: ZoneNeige, grandeur: GrandeurVideo, donnees: PointsNeige, reliefs: Relief[], contours: ContourDep[], jours: number, ombreFond: Float32Array): Champ {
  const { L, H, vue, ratio } = g;
  const froid = grandeur === 'froid';
  const vent = enVent(grandeur);
  const tous = donnees.t.map((t) => Date.parse(t));
  const pas0 = tous.length > 1 ? tous[1] - tous[0] : 3600_000;
  // Départ : minuit à Paris (donné par le serveur) ; un passage parti plus tard dans la journée (12 h UTC)
  // ne commence qu'un pas avant sa première échéance. La fin est comptée en jours entiers depuis minuit.
  const minuit = donnees.debut ? Date.parse(donnees.debut) : tous[0] - pas0;
  const depart = Math.max(minuit, Math.min(tous[0] - pas0, tous[0] - 60_000));
  const n = tous.filter((t) => t <= minuit + jours * 86_400_000 + 60_000).length;

  // Départements de la zone : masque des pixels actifs.
  const choisis = contours.filter((c) => zone.deps.includes(c.code));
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
  // Séries horaires longues (ICON, UKMO…) et grandes zones (France) : une image gardée tous les quelques pas, pour ne pas saturer la
  // mémoire du navigateur (au plus 60 images, et environ 64 Mo par série de cumuls).
  const maxImages = Math.max(24, Math.min(60, Math.floor(32_000_000 / Math.max(1, nb))));
  const tous_les = Math.max(1, Math.ceil(n / maxImages));
  const gardes = [0, ...Array.from({ length: n }, (_, k) => k + 1).filter((i) => i % tous_les === 0 || i === n)];
  const departEtPas = [depart, ...tous.slice(0, n)];
  const instants = gardes.map((i) => departEtPas[i]);
  // Intervalle (entre deux images gardées) de chaque pas du modèle.
  const intervalle = Array.from({ length: n }, (_, k) => gardes.findIndex((i) => i >= k + 1) - 1);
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
      // Température : l'altitude moyenne du relief (celle des crêtes ne sert qu'à la neige).
      zp[a] = (froid ? altitudeMonde : altitudeNeige)(reliefs, (x + i + 0.5 - vue.tx * ratio) / echelle, (y + j + 0.5 - vue.ty * ratio) / echelle);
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
  // Écart typique entre points voisins, cherché partout : sur une petite zone, les points des modèles grossiers (CEP, GFS…) sont
  // très espacés à l'écran.
  const distancesNN: number[] = [];
  for (let k = 0; k < np; k += Math.max(1, Math.floor(np / 400))) {
    let m = Infinity;
    for (let o = 0; o < np; o++) if (o !== k) m = Math.min(m, (ptx[o] - ptx[k]) ** 2 + (pty[o] - pty[k]) ** 2);
    if (Number.isFinite(m)) distancesNN.push(Math.sqrt(m));
  }
  distancesNN.sort((a, b) => a - b);
  const sigma = Math.max(3, (distancesNN[Math.floor(distancesNN.length / 2)] ?? 20) * 0.9);
  const rayon = sigma * 3;
  // Poids qui tombe à zéro au bord du rayon : aucune marche quand un point entre ou sort.
  const plancher = Math.exp(-(rayon * rayon) / (2 * sigma * sigma));
  const cellule = Math.max(24, sigma);
  const casiers = new Map<number, number[]>();
  const cleCasier = (cx: number, cy: number) => cx * 100003 + cy;
  for (let k = 0; k < np; k++) {
    const cle = cleCasier(Math.floor(ptx[k] / cellule), Math.floor(pty[k] / cellule));
    (casiers.get(cle) ?? casiers.set(cle, []).get(cle)!).push(k);
  }
  const voisins = (cx: number, cy: number, portee: number) => {
    const r = Math.ceil(portee / cellule);
    const bx = Math.floor(cx / cellule);
    const by = Math.floor(cy / cellule);
    const liste: number[] = [];
    for (let i = bx - r; i <= bx + r; i++) for (let j = by - r; j <= by + r; j++) liste.push(...(casiers.get(cleCasier(i, j)) ?? []));
    return liste;
  };

  /** Poids normalisés des points autour d'un endroit (au moins le plus proche). */
  const poidsDe = (cx: number, cy: number): [number[], number[]] => {
    // Pluies relevées : moyenne des 8 stations les plus proches, très tirée vers la plus proche : la carte passe par les valeurs
    // mesurées au lieu de les lisser (le poids s'annule à la distance de la 9e, sans marche).
    if (grandeur === 'pluie-obs') {
      const proches: [number, number][] = [];
      for (let k = 0; k < np; k++) {
        const d = Math.hypot(ptx[k] - cx, pty[k] - cy);
        if (proches.length === 9 && d >= proches[8][0]) continue;
        let i = proches.length;
        while (i > 0 && proches[i - 1][0] > d) i--;
        proches.splice(i, 0, [d, k]);
        if (proches.length > 9) proches.pop();
      }
      const R = proches.length === 9 ? proches[8][0] : (proches[proches.length - 1]?.[0] ?? 1) * 1.5 + 1;
      const utiles = proches.slice(0, 8);
      return [utiles.map(([, k]) => k), utiles.map(([d]) => ((R - d) / (R * Math.max(1, d))) ** 2 + 1e-12)];
    }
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
      ws.push(Math.exp(-d2 / (2 * sigma * sigma)) - plancher);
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
  // Température à la fin d'un pas en un endroit, ramenée au niveau de la mer (vague de froid).
  const temperatureFin = (ids: number[], ws: number[], k: number): number | null => {
    let st = 0, wt = 0;
    for (let q = 0; q < ids.length; q++) {
      const t = donnees.tc[ids[q]][k];
      if (t == null) continue;
      st += (t + GRADIENT * donnees.alt[ids[q]]) * ws[q];
      wt += ws[q];
    }
    return wt ? st / wt : null;
  };
  // Rafale d'un pas en un endroit (km/h) : moyenne pondérée des points du modèle.
  const rafaleDuPas = (ids: number[], ws: number[], k: number): number | null => {
    const r = donnees.r;
    if (!r) return null;
    let sr = 0, w = 0;
    for (let q = 0; q < ids.length; q++) {
      const v = r[ids[q]][k];
      if (v == null) continue;
      sr += v * ws[q];
      w += ws[q];
    }
    return w ? sr / w : null;
  };
  // Risque d'orage d'un pas en un endroit : moyenne pondérée des points, un point sans pluie (moins de 0,1 mm/h) comptant pour 0.
  const heuresPas = (k: number) => Math.max(1, (tous[k] - (k ? tous[k - 1] : depart)) / 3600_000);
  const orageDuPas = (ids: number[], ws: number[], k: number): number => {
    const o = donnees.o;
    if (!o) return 0;
    const hp = heuresPas(k);
    let so = 0, w = 0;
    for (let q = 0; q < ids.length; q++) {
      const v = o[ids[q]][k];
      const p = donnees.p[ids[q]][k];
      w += ws[q];
      if (v != null && p != null && p / hp >= 0.1) so += v * ws[q];
    }
    return w ? so / w : 0;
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
  const cumulPluie = grandeur === 'pluie-neige' ? new Float32Array(nb) : null;
  const pluies: Uint16Array[] | null = cumulPluie ? [new Uint16Array(nb)] : null;
  // Orages : le plus fort risque des pas de chaque intervalle, case par case.
  const gO = grandeur === 'orages' && donnees.o ? new Float32Array(gx * gy) : null;
  const orages: Uint8Array[] | null = gO ? [] : null;
  const figer = (v: Float32Array) => {
    const c = new Uint16Array(nb);
    for (let a = 0; a < nb; a++) c[a] = Math.min(65535, Math.round(v[a] * 100));
    return c;
  };
  // Vague de froid : la température de chaque pixel à la fin du pas k (le départ prend celle du premier pas).
  let tMin = Infinity;
  let tMax = -Infinity;
  const temperaturesPas = (k: number) => {
    for (let q = 0; q < gx * gy; q++) gT[q] = temperatureFin(poidsGrille[q][0], poidsGrille[q][1], k) ?? NaN;
    const c = new Uint16Array(nb);
    for (let a = 0; a < nb; a++) {
      const u = (px[a] - x) / G;
      const v = (py[a] - y) / G;
      const i = Math.min(gx - 2, Math.floor(u));
      const j = Math.min(gy - 2, Math.floor(v));
      const fu = u - i;
      const fv = v - j;
      const q = j * gx + i;
      // Case sans température (donnée manquante) : la plus proche des quatre qui en a une.
      const coins = [gT[q], gT[q + 1], gT[q + gx], gT[q + gx + 1]];
      const repli = coins.find((t) => !Number.isNaN(t)) ?? 0;
      const [t00, t10, t01, t11] = coins.map((t) => (Number.isNaN(t) ? repli : t));
      const t = (t00 * (1 - fu) + t10 * fu) * (1 - fv) + (t01 * (1 - fu) + t11 * fu) * fv - GRADIENT * zp[a];
      if (t < tMin) tMin = t;
      if (t > tMax) tMax = t;
      c[a] = Math.max(0, Math.min(65535, Math.round((t + DECALAGE_T) * 100)));
    }
    return c;
  };
  if (froid) cumuls[0] = temperaturesPas(0);
  for (let k = 0; k < n; k++) {
    if (froid) {
      if ((k + 1) % tous_les === 0 || k === n - 1) cumuls.push(temperaturesPas(k));
      continue;
    }
    // Rafales : la plus forte depuis le début, pixel par pixel.
    if (vent) {
      for (let q = 0; q < gx * gy; q++) gP[q] = rafaleDuPas(poidsGrille[q][0], poidsGrille[q][1], k) ?? 0;
      for (let a = 0; a < nb; a++) {
        const u = (px[a] - x) / G;
        const v = (py[a] - y) / G;
        const i = Math.min(gx - 2, Math.floor(u));
        const j = Math.min(gy - 2, Math.floor(v));
        const fu = u - i;
        const fv = v - j;
        const q = j * gx + i;
        const r = (gP[q] * (1 - fu) + gP[q + 1] * fu) * (1 - fv) + (gP[q + gx] * (1 - fu) + gP[q + gx + 1] * fu) * fv;
        if (r > cumul[a]) cumul[a] = r;
      }
      if ((k + 1) % tous_les === 0 || k === n - 1) cumuls.push(figer(cumul));
      continue;
    }
    for (let q = 0; q < gx * gy; q++) {
      const v = valeursPas(poidsGrille[q][0], poidsGrille[q][1], k);
      gOk[q] = v ? 1 : 0;
      gP[q] = v ? v[0] : 0;
      gT[q] = v ? v[1] : 99;
      if (gO) gO[q] = Math.max(gO[q], orageDuPas(poidsGrille[q][0], poidsGrille[q][1], k));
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
      if (enEau(grandeur)) {
        cumul[a] += p;
        continue;
      }
      const t0 = (gT[q] * (1 - fu) + gT[q + 1] * fu) * (1 - fv) + (gT[q + gx] * (1 - fu) + gT[q + gx + 1] * fu) * fv;
      const neige = fractionNeige(t0 - GRADIENT * zp[a]);
      cumul[a] += p * neige;
      if (cumulPluie) cumulPluie[a] += p * (1 - neige);
    }
    if ((k + 1) % tous_les === 0 || k === n - 1) {
      cumuls.push(figer(cumul));
      if (cumulPluie) pluies!.push(figer(cumulPluie));
      if (gO) {
        orages!.push(Uint8Array.from(gO, (r) => Math.round(r * 50)));
        gO.fill(0);
      }
    }
  }

  // Stations (haut et bas du domaine), villes et sommets, au point même.
  const nomSimple = (nom: string) => nom.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();
  const duModule: ZoneNeige['stations'] =
    froid
      ? (zone.stationsPluie ?? zone.stations)
      : enEau(grandeur) || vent
      ? zone.lieux.map(([nom, lat, lon]) => ({ nom, lat, lon, bas: 0, haut: 0, simple: true }))
      : grandeur === 'pluie-neige'
        ? (zone.stationsPluie ?? zone.stations)
        : zone.stations;
  // Villes choisies par l'utilisateur : ajoutées aux lieux de la zone (qui servent toujours aux textes), sauf celles déjà là.
  const voulues = new Set((zone.choisies ?? []).map((s) => nomSimple(s.nom)));
  const connus = new Set(duModule.map((s) => nomSimple(s.nom)));
  const points = [...duModule, ...(zone.choisies ?? []).filter((s) => !connus.has(nomSimple(s.nom)))];
  // Pluies tombées : les stations elles-mêmes, avec leur mesure exacte.
  const releves = (donnees.releves ?? []).map((s): Champ['stations'][number] => {
    const p = versSortie(g, s.lat, s.lon);
    const serie = [0];
    for (let k = 0; k < n; k++) serie.push(serie[k] + (s.serie[k] ?? 0));
    const cumulees = gardes.map((i) => serie[i]);
    const rien = cumulees.map(() => 0);
    return { nom: s.nom, lat: s.lat, lon: s.lon, x: p.x, y: p.y, simple: true, mixte: false, altitude: s.alt, haut: cumulees, bas: cumulees, pluieHaut: rien, pluieBas: rien, orage: [], instantMin: 0, choisie: s.choisie };
  });
  const stations: Champ['stations'] = grandeur === 'pluie-obs' ? releves : points.map((station) => {
    const choisie = voulues.has(nomSimple(station.nom));
    const p = versSortie(g, station.lat, station.lon);
    const [ids, ws] = poidsDe(p.x, p.y);
    if (froid) {
      // Ville, sommet, ou village d'une station de ski : sa température à chaque instant, et la plus basse atteinte jusque-là.
      const alt = station.simple ? station.haut : station.bas;
      const aLaFin = (k: number) => {
        const t = temperatureFin(ids, ws, k);
        return t == null ? null : t - GRADIENT * alt;
      };
      const parPas = Array.from({ length: n }, (_, k) => aLaFin(k));
      const premiere = parPas.find((t) => t != null) ?? 0;
      const instant = parPas.map((t) => t ?? premiere);
      let plusBasse = instant[0];
      let instantMin = departEtPas[1] ?? depart;
      const minimum = instant.map((t, k) => {
        if (t < plusBasse) {
          plusBasse = t;
          instantMin = tous[k];
        }
        return plusBasse;
      });
      const temperature = gardes.map((i) => instant[Math.max(0, i - 1)]);
      const minimale = gardes.map((i) => minimum[Math.max(0, i - 1)]);
      return { nom: station.nom, lat: station.lat, lon: station.lon, x: p.x, y: p.y, simple: true, mixte: false, altitude: alt, a: station.a, haut: temperature, bas: minimale, pluieHaut: [], pluieBas: [], orage: [], instantMin, choisie };
    }
    if (vent) {
      // Ville : la plus forte rafale depuis le début.
      const serie = [0];
      for (let k = 0; k < n; k++) serie.push(Math.max(serie[k], rafaleDuPas(ids, ws, k) ?? 0));
      const gardee = gardes.map((i) => serie[i]);
      const rien = gardee.map(() => 0);
      return { nom: station.nom, lat: station.lat, lon: station.lon, x: p.x, y: p.y, simple: true, mixte: false, altitude: station.haut, a: station.a, haut: gardee, bas: gardee, pluieHaut: rien, pluieBas: rien, orage: [], instantMin: 0, choisie };
    }
    // Déjà tombé (radar, stations) : une seule valeur par station de ski, celle du bas du domaine, sans le sommet.
    const simple = !!station.simple || !!donnees.observe;
    const altitude = station.simple || !donnees.observe ? station.haut : station.bas;
    const haut = [0];
    const bas = [0];
    const pluieHaut = [0];
    const pluieBas = [0];
    const orage = new Array<number>(gardes.length - 1).fill(0);
    for (let k = 0; k < n; k++) {
      const v = valeursPas(ids, ws, k);
      const eau = v ? v[0] : 0;
      if (gO) orage[intervalle[k]] = Math.max(orage[intervalle[k]], orageDuPas(ids, ws, k));
      const nh = !v || enEau(grandeur) ? 1 : fractionNeige(v[1] - GRADIENT * altitude);
      const nbas = !v || enEau(grandeur) ? 1 : fractionNeige(v[1] - GRADIENT * station.bas);
      haut.push(haut[k] + eau * nh);
      bas.push(bas[k] + eau * nbas);
      pluieHaut.push(pluieHaut[k] + eau * (1 - nh));
      pluieBas.push(pluieBas[k] + eau * (1 - nbas));
    }
    const garder = (serie: number[]) => gardes.map((i) => serie[i]);
    const mixte = grandeur === 'pluie-neige' && simple && Math.round(haut[n]) >= 1 && Math.round(pluieHaut[n]) >= 1;
    return { nom: station.nom, lat: station.lat, lon: station.lon, x: p.x, y: p.y, simple, mixte, altitude, a: station.a, haut: garder(haut), bas: garder(bas), pluieHaut: garder(pluieHaut), pluieBas: garder(pluieBas), orage, instantMin: 0, choisie };
  });
  // Échelles : du plus fort cumul final, sur la carte comme dans les bulles.
  const fin = cumuls.length - 1;
  const plusFort = (serie: Uint16Array | undefined, ...bulles: number[]) => Math.max(serie ? maximum(serie) : 0, ...bulles.map((v) => Math.round(v)));
  const neigeMax = plusFort(cumuls[fin], ...stations.flatMap((s) => [s.haut[fin], s.bas[fin]]));
  if (froid)
    for (const s of stations)
      for (const t of s.haut) {
        tMin = Math.min(tMin, t);
        tMax = Math.max(tMax, t);
      }
  const palettes = {
    principale: froid ? paletteTemperature(tMin, tMax) : vent ? paletteVent(neigeMax) : paletteAdaptee(enEau(grandeur) ? RAMPE_TOTAL : RAMPE_NEIGE, neigeMax),
    pluie: pluies ? paletteAdaptee(RAMPE_PLUIE, plusFort(pluies[fin], ...stations.flatMap((s) => [s.pluieHaut[fin], s.pluieBas[fin]]))) : null,
  };
  // Altitude où la neige commence à tenir : celle sous laquelle se trouve 1 % des pixels enneigés (1 cm et plus), par tranches de 50 m.
  let neigeDes: number | null = null;
  if (!enEau(grandeur) && !froid && !vent) {
    const tranches = new Uint32Array(100);
    let enneiges = 0;
    for (let a = 0; a < nb; a++)
      if (cumuls[fin][a] >= 100) {
        tranches[Math.min(99, Math.max(0, Math.floor(zp[a] / 50)))]++;
        enneiges++;
      }
    if (enneiges >= 30)
      for (let b = 0, vus = 0; b < 100; b++) {
        vus += tranches[b];
        if (vus >= enneiges * 0.01) {
          neigeDes = b * 50;
          break;
        }
      }
  }
  const temperatures = froid && Number.isFinite(tMin) ? { min: tMin, max: tMax } : null;
  return { grandeur, x, y, w, h, indice, ombre, cumuls, pluies, instants, stations, ombreFond, palettes, orages, grille: { G, gx, gy }, neigeDes, temperatures, altitudes: froid ? zp : null, observe: !!donnees.observe };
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
  // Terres, sur un calque : la terre du Natural Earth dépasse un peu de la côte des départements ; ce liseré est retiré (la mer
  // reprend jusqu'au contour des départements), sauf le long des frontières terrestres, où la terre voisine est rendue.
  const calqueTerres = document.createElement('canvas');
  calqueTerres.width = L;
  calqueTerres.height = H;
  const tc = calqueTerres.getContext('2d')!;
  tc.setTransform(vue.echelle * ratio, 0, 0, vue.echelle * ratio, vue.tx * ratio, vue.ty * ratio);
  const cheminTerres = new Path2D(terres.anneaux.filter(visible).map((a) => a.d).join(''));
  tc.fillStyle = hab.terres;
  tc.fill(cheminTerres);
  const depsVisibles = contours.filter((d) => visible(d.boite));
  tc.globalCompositeOperation = 'destination-out';
  tc.strokeStyle = '#000';
  tc.lineWidth = LISERE;
  tc.lineJoin = 'round';
  for (const d of depsVisibles) tc.stroke(new Path2D(d.d));
  const bord = cheminBordTerrestre(contours, terres.frontieres, terres.anneaux);
  if (bord) {
    // Le long des frontières terrestres (et là seulement, pas sur la côte) : la terre voisine est rendue jusqu'au contour du
    // département, sans liseré de mer ; la France est peinte par-dessus.
    const bande = document.createElement('canvas');
    bande.width = L;
    bande.height = H;
    const bc = bande.getContext('2d')!;
    bc.setTransform(vue.echelle * ratio, 0, 0, vue.echelle * ratio, vue.tx * ratio, vue.ty * ratio);
    bc.strokeStyle = '#000';
    bc.lineWidth = LISERE * 1.3;
    bc.lineCap = 'butt';
    bc.lineJoin = 'round';
    bc.stroke(new Path2D(bord));
    // Et, au-delà de la frontière (côté étranger seulement), une bande de terre voisine : pas d'encoche de mer en Espagne.
    const frontieres = terres.frontieres.filter((f) => visible(f) && f.pts);
    if (frontieres.length) {
      const france = new Path2D(contours.map((c) => c.d).join(''));
      const essai = document.createElement('canvas').getContext('2d')!;
      const dansFrance = (x: number, y: number) => essai.isPointInPath(france, x, y);
      bc.lineWidth = LISERE * 1.1;
      bc.stroke(new Path2D(cheminEtranger(frontieres.map((f) => ({ pts: f.pts! })), LISERE * 0.5, dansFrance)));
    }
    bc.globalCompositeOperation = 'source-in';
    bc.fillStyle = hab.terres;
    bc.fill(cheminTerres);
    tc.globalCompositeOperation = 'source-over';
    tc.setTransform(1, 0, 0, 1, 0, 0);
    tc.drawImage(bande, 0, 0);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(calqueTerres, 0, 0);
  ctx.setTransform(vue.echelle * ratio, 0, 0, vue.echelle * ratio, vue.tx * ratio, vue.ty * ratio);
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
const NOM = 18;

export interface Placement {
  stations: { indice: number; bulle: Rect; ancre: { x: number; y: number } }[];
  villes: { nom: string; x: number; y: number; gauche: boolean }[];
}
/**
 * Place les bulles des stations (près de leur station, sans se toucher, dans le cadre) puis les noms de villes. Coordonnées logiques.
 * Villes choisies par l'utilisateur : elles seules ont une bulle (ou, sans place, leur nom).
 * `classer` (France) : les villes les plus enneigées d'abord (pluie / neige : puis les plus arrosées ; total : les plus arrosées).
 */
export function placer(g: Geometrie, champ: Champ, maxStations: number, villesZone: ZoneNeige['villes'], classer = false): Placement {
  let ordre = champ.stations.flatMap((s, i) => (s.choisie ? [i] : []));
  let meilleur = placerUneFois(g, champ, maxStations, villesZone, classer, ordre);
  // Villes choisies sans place pour leur bulle : d'autres essais, celles-là placées d'abord.
  for (let essai = 0; essai < 8 && meilleur.stations.length < ordre.length; essai++) {
    const dernier = essai ? placerUneFois(g, champ, maxStations, villesZone, classer, ordre) : meilleur;
    if (dernier.stations.length > meilleur.stations.length) meilleur = dernier;
    const placees = new Set(dernier.stations.map((s) => s.indice));
    ordre = [...ordre.filter((i) => !placees.has(i)), ...ordre.filter((i) => placees.has(i))];
  }
  return meilleur;
}

/** Une passe de placement ; `choisies` : indices des villes choisies, dans l'ordre où les placer (vide : choix automatique). */
function placerUneFois(g: Geometrie, champ: Champ, maxStations: number, villesZone: ZoneNeige['villes'], classer: boolean, choisies: number[]): Placement {
  const cadre = g.cadre;
  const pris: Rect[] = [...g.obstacles];
  const stations: Placement['stations'] = [];
  const marqueurs = champ.stations.map((s) => ({ x: s.x / g.ratio, y: s.y / g.ratio }));
  if (choisies.length) {
    classer = false;
    maxStations = choisies.length;
    villesZone = choisies.map((i) => [champ.stations[i].nom, champ.stations[i].lat, champ.stations[i].lon]);
  }
  for (const m of choisies.length ? choisies.map((i) => marqueurs[i]) : marqueurs) pris.push({ x: m.x - 7, y: m.y - 7, w: 14, h: 12 });
  // La station au plus fort cumul d'abord (celle du sous-titre), puis la plus arrosée, puis dans l'ordre de la zone.
  const n = champ.cumuls.length - 1;
  const premiere = (valeur: (s: Champ['stations'][number]) => number) => champ.stations.reduce((a, s, i) => (valeur(s) > valeur(champ.stations[a]) ? i : a), 0);
  const prioritaires =
    champ.grandeur === 'froid' ? [premiere((s) => -s.bas[n])] : [premiere((s) => s.haut[n]), ...(champ.grandeur === 'pluie-neige' ? [premiere((s) => s.pluieBas[n])] : [])];
  if (classer) {
    type S = Champ['stations'][number];
    const tri = (valeur: (s: S) => number) =>
      champ.stations.map((s, i) => ({ i, v: valeur(s) })).filter((x) => x.v >= 1).sort((a, b) => b.v - a.v).map((x) => x.i);
    // La neige en plaine (villes jusqu'à 500 m) d'abord, puis la montagne ; orages : les villes sous l'orage, puis les plus arrosées.
    const plaine = (s: S) => (s.altitude <= 500 ? s.haut[n] : 0);
    // Vague de froid : les villes de plaine les plus froides, puis les lieux les plus froids (montagne).
    const plusFroids = (garder: (s: S) => boolean) =>
      champ.stations.map((s, i) => ({ i, s })).filter((x) => garder(x.s)).sort((a, b) => a.s.bas[n] - b.s.bas[n]).map((x) => x.i);
    const classees =
      champ.grandeur === 'froid'
        ? [...plusFroids((s) => s.altitude <= 500).slice(0, 3), ...plusFroids(() => true).slice(0, 2)]
        : champ.grandeur === 'neige'
        ? [...tri(plaine).slice(0, 3), ...tri((s) => s.haut[n])]
        : champ.grandeur === 'pluie-neige'
          ? [...tri(plaine).slice(0, 3), ...tri((s) => s.haut[n]).slice(0, 2), ...tri((s) => s.pluieHaut[n])]
          : champ.grandeur === 'orages'
            ? [...tri((s) => (Math.max(0, ...s.orage) >= 1.5 ? 1 + s.haut[n] : 0)).slice(0, 3), ...tri((s) => s.haut[n])]
            : tri((s) => s.haut[n]);
    // Au plus la moitié des bulles (et une) pour les lieux classés : le reste montre le pays entier, dans l'ordre de la zone.
    prioritaires.splice(0, prioritaires.length, ...[...new Set(classees)].slice(0, Math.ceil(maxStations / 2) + 1));
  }
  let ordre = choisies.length ? choisies : [...new Set([...prioritaires, ...champ.stations.map((_, i) => i)])];
  // Beaucoup de lieux (France) : on retient d'abord ceux qui auront une bulle, assez loin les uns des autres ; seuls leurs repères
  // (les seuls dessinés) gênent alors les bulles et les traits.
  let actifs = choisies.length ? choisies : marqueurs.map((_, i) => i);
  // Pluies relevées : même tri, pour que la station la plus arrosée (celle du titre) ait toujours la place de sa bulle.
  const releves = champ.grandeur === 'pluie-obs' && !choisies.length;
  const ecartMin = releves && champ.stations.length <= 20 ? 36 : 64;
  if (classer || releves) {
    const dansCadre = (m: { x: number; y: number }) => m.x >= cadre.gauche + 10 && m.x <= cadre.droite - 10 && m.y >= cadre.haut + 10 && m.y <= cadre.bas - 10;
    const choisis: number[] = [];
    for (const i of ordre) {
      if (choisis.length >= maxStations + (releves ? 5 : 3)) break;
      const m = marqueurs[i];
      if (dansCadre(m) && choisis.every((j) => Math.hypot(marqueurs[j].x - m.x, marqueurs[j].y - m.y) > ecartMin)) choisis.push(i);
    }
    ordre = choisis;
    actifs = choisis;
    pris.length = 0;
    pris.push(...g.obstacles);
    for (const i of choisis) pris.push({ x: marqueurs[i].x - 7, y: marqueurs[i].y - 7, w: 14, h: 12 });
  }
  const traits: { ancre: { x: number; y: number }; marqueur: { x: number; y: number }; rect: Rect }[] = [];
  ordre.forEach((indice) => {
    if (stations.length >= maxStations) return;
    const m = marqueurs[indice];
    // Ville ou sommet : une seule valeur (sauf pluie et neige), bulle moins haute.
    const BH = champ.stations[indice].simple && !champ.stations[indice].mixte && champ.grandeur !== 'froid' ? 40 : 52;
    if (m.x < cadre.gauche + 10 || m.x > cadre.droite - 10 || m.y < cadre.haut + 10 || m.y > cadre.bas - 10) return;
    // Le nom sous la bulle peut être plus large qu'elle : la place réservée en tient compte.
    const large = Math.max(BW, Math.ceil(champ.stations[indice].nom.length * 7.8) + 6);
    const bulleDe = (r: Rect): Rect => ({ x: r.x + (r.w - BW) / 2, y: r.y, w: BW, h: BH });
    // Le trait part du bord de la bulle le plus proche de la station.
    const ancreDe = (r: Rect) => {
      const b = bulleDe(r);
      return { x: Math.max(b.x + 14, Math.min(b.x + BW - 14, m.x)), y: m.y < b.y ? b.y : m.y > b.y + BH ? b.y + BH : b.y + BH / 2 };
    };
    let choix: Rect | null = null;
    // Au-dessus d'abord (côté France), puis au-dessous (côté Espagne), puis de biais.
    const angles = [-90, -70, -110, -50, -130, 90, 70, 110, -30, -150, 50, 130];
    // Pluies relevées d'une grande zone : pas de bulle loin de sa ville (au milieu d'une autre région), sauf pour la plus arrosée.
    const rayonMax = releves && ecartMin === 64 && indice !== prioritaires[0] ? 108 : 194;
    for (const rayon of [62, 84, 108, 134, 162, 194].filter((r) => r <= rayonMax)) {
      for (const a of angles) {
        const cx = m.x + rayon * Math.cos((a * Math.PI) / 180);
        const cy = m.y + rayon * Math.sin((a * Math.PI) / 180);
        const r = { x: cx - large / 2, y: cy - (BH + NOM) / 2, w: large, h: BH + NOM };
        if (r.x < cadre.gauche + 6 || r.x + r.w > cadre.droite - 6 || r.y < cadre.haut + 4 || r.y + r.h > cadre.bas - 4) continue;
        if (pris.some((p) => touche(r, p, 6))) continue;
        // Aucun trait ne croise un autre trait, ne passe sur un autre repère ni sous une bulle.
        const ancre = ancreDe(r);
        if (actifs.some((i) => i !== indice && segmentTouche({ x: marqueurs[i].x - 4, y: marqueurs[i].y - 4, w: 8, h: 8 }, ancre, m))) continue;
        if (traits.some((t) => traitsGenes(ancre, m, t.ancre, t.marqueur) || segmentTouche(r, t.ancre, t.marqueur) || segmentTouche(t.rect, ancre, m))) continue;
        choix = r;
        break;
      }
      if (choix) break;
    }
    if (!choix) return;
    pris.push(choix);
    const bulle = bulleDe(choix);
    const ancre = ancreDe(choix);
    traits.push({ ancre, marqueur: m, rect: choix });
    stations.push({ indice, bulle, ancre });
  });
  const villes: Placement['villes'] = [];
  for (const [nom, lat, lon] of villesZone) {
    // Une ville en bulle porte déjà son nom.
    if (stations.some((s) => champ.stations[s.indice].nom === nom || (champ.grandeur === 'pluie-obs' && memeLieu(champ.stations[s.indice].nom, nom)))) continue;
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
  source: string;
  /** Carte fixe (bilan de la période) plutôt que vidéo : change le titre de la légende de la vague de froid. */
  fixe?: boolean;
}

/** Découpe un titre (passages surlignés entre crochets) en lignes tenant dans `largeur`. */
function lignesTitre(ctx: CanvasRenderingContext2D, titre: string, largeur: number, padding: number) {
  const morceaux = titre.split(/(\[[^\]]*\])/).filter((m) => m !== '');
  const jetons: { texte: string; surligne: boolean }[] = [];
  for (const m of morceaux) {
    if (m.startsWith('[') && m.endsWith(']')) jetons.push({ texte: m.slice(1, -1), surligne: true });
    // Les espaces insécables (« PYRÉNÉES : ») ne coupent pas la ligne.
    else for (const mot of m.split(/([ \t\n]+)/)) if (mot) jetons.push({ texte: mot, surligne: false });
  }
  const lignes: { texte: string; surligne: boolean; w: number }[][] = [[]];
  let courant = 0;
  for (const j of jetons) {
    const espace = /^[ \t\n]+$/.test(j.texte);
    const wj = ctx.measureText(j.texte).width + (j.surligne ? 2 * padding + 4 : 0);
    const ligne = lignes[lignes.length - 1];
    if (!espace && courant + wj > largeur && ligne.length) {
      while (ligne.length && /^[ \t\n]+$/.test(ligne[ligne.length - 1].texte)) ligne.pop();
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

/** Calque du dessus (fixe) : limites des départements, frontières, villes, en-tête (marque, titre, sous-titre), légende et source. */
export function dessinerDessus(g: Geometrie, hab: Habillage, terres: TerresNeige, contours: ContourDep[], placement: Placement, textes: Textes, logo: HTMLImageElement | null, champ: Champ): HTMLCanvasElement {
  const { L, H, vue, ratio, mise } = g;
  const { grandeur, palettes } = champ;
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
  // Frontières : le tracé Natural Earth, grossier, est effacé près de la France ; la frontière de la France y suit le contour
  // exact des départements (bord extérieur seulement, gardé là où passe une frontière terrestre).
  const largeurFrontiere = (1.3 * ratio) / (vue.echelle * ratio);
  const calque = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const k = document.createElement('canvas');
    k.width = L;
    k.height = H;
    const kc = k.getContext('2d')!;
    kc.setTransform(vue.echelle * ratio, 0, 0, vue.echelle * ratio, vue.tx * ratio, vue.ty * ratio);
    kc.lineJoin = 'round';
    return [k, kc];
  };
  const france = new Path2D(contours.map((d) => d.d).join(''));
  const [etr, ec] = calque();
  ec.strokeStyle = hab.frontieres;
  ec.lineWidth = largeurFrontiere;
  for (const f of terres.frontieres) ec.stroke(new Path2D(f.d));
  ec.globalCompositeOperation = 'destination-out';
  ec.fill(france);
  ec.lineWidth = LISERE * 2;
  ec.stroke(france);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(etr, 0, 0);
  const bord = cheminBordTerrestre(contours, terres.frontieres, terres.anneaux);
  if (bord) {
    ctx.setTransform(vue.echelle * ratio, 0, 0, vue.echelle * ratio, vue.tx * ratio, vue.ty * ratio);
    ctx.strokeStyle = hab.frontieres;
    ctx.lineWidth = largeurFrontiere;
    ctx.lineCap = 'round';
    ctx.stroke(new Path2D(bord));
    ctx.lineCap = 'butt';
  }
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

  // Titre : la taille diminue tant qu'un titre long (noms de zone) prend trop de lignes.
  let yy = T.y + 40 + 18;
  let taille = T.titre;
  let padding = 14;
  let lignes: ReturnType<typeof lignesTitre>;
  for (;;) {
    police(ctx, taille, 800, -0.015 * taille);
    padding = (14 * taille) / T.titre;
    lignes = lignesTitre(ctx, textes.titre, T.w, padding);
    if (lignes.length <= (T.w < 500 ? 4 : 3) || taille <= 30) break;
    taille -= 2;
  }
  const interligne = Math.round((T.interligne * taille) / T.titre);
  ctx.textBaseline = 'alphabetic';
  for (const ligne of lignes) {
    let xx = T.x;
    const base = yy + interligne * 0.5 + taille * 0.36;
    for (const m of ligne) {
      if (m.surligne) {
        const hS = taille * 1.12;
        arrondi(ctx, xx + 2, base - taille * 0.36 - hS / 2 - 1, m.w - 4, hS, padding);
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
    yy += interligne;
  }
  // Ni sous-titre ni source sur l'image (illisibles sur le relief) : ils restent dans les textes proposés sous la vidéo.
  // Pied : la légende, en bas.
  const P = mise.pied;
  const bas = mise.H - P.bas;
  ctx.textBaseline = 'alphabetic';
  // Légende : une échelle, ou deux côte à côte (pluie et neige), avec moins de repères.
  const W = P.legende;
  if (grandeur === 'froid') {
    const p = palettes.principale;
    const ecrits = p.paliers.map((_, k) => k).filter((k) => p.libelles?.[k]);
    dessinerEchelle(ctx, hab, p, ecrits, P.x, bas, W, textes.fixe ? 'TEMPÉRATURES LES PLUS BASSES PRÉVUES (°C)' : 'TEMPÉRATURES PRÉVUES (°C)');
  } else if (grandeur === 'pluie-neige') {
    const w = (W - 26) / 2;
    dessinerEchelle(ctx, hab, palettes.pluie ?? PLUIE, reperesRepartis(palettes.pluie ?? PLUIE, 6), P.x, bas, w, champ.observe ? 'PLUIE TOMBÉE (mm)' : 'PLUIE (mm)');
    dessinerEchelle(ctx, hab, palettes.principale, reperesRepartis(palettes.principale, 6), P.x + w + 26, bas, w, champ.observe ? 'NEIGE FRAÎCHE TOMBÉE (cm)' : 'NEIGE FRAÎCHE (cm)');
  } else {
    const p = palettes.principale;
    const titreEchelle =
      grandeur === 'rafales'
        ? 'RAFALES MAXIMALES PRÉVUES (km/h)'
        : grandeur === 'orages'
          ? 'PRÉCIPITATIONS (mm)'
          : grandeur === 'pluie-obs'
            ? 'PLUIE TOMBÉE (mm)'
            : enEau(grandeur)
              ? champ.observe
                ? 'CUMULS DE PRÉCIPITATIONS TOMBÉES (mm)'
                : 'CUMULS DE PRÉCIPITATIONS PRÉVUS (mm)'
              : champ.observe
                ? 'CUMULS DE NEIGE FRAÎCHE TOMBÉE (cm)'
                : 'CUMULS DE NEIGE FRAÎCHE PRÉVUS (cm)';
    const ligneTitre = dessinerEchelle(ctx, hab, p, p.paliers.map((_, k) => k), P.x, bas, W, titreEchelle);
    if (grandeur === 'orages') dessinerCleOrages(ctx, hab, P.x, W, ligneTitre.y, ligneTitre.largeur);
  }
  return c;
}

/** Repères écrits d'une légende en demi-largeur : tous jusqu'à `n` paliers, sinon un sur deux, et toujours le dernier. */
function reperesRepartis(p: Palette, n: number): number[] {
  const m = p.paliers.length;
  if (m <= n) return p.paliers.map((_, k) => k);
  const pairs = p.paliers.map((_, k) => k).filter((k) => k % 2 === 0);
  return pairs[pairs.length - 1] === m - 1 ? pairs : [...pairs, m - 1];
}

/**
 * Échelle de couleurs posée au-dessus de `bas` : titre, barre et repères (indices des paliers écrits), tous avec le même écart, du
 * premier calé à gauche au dernier à droite. La couleur de chaque palier écrit tombe au milieu de son repère.
 */
function dessinerEchelle(ctx: CanvasRenderingContext2D, hab: Habillage, pal: Palette, ecrits: number[], x: number, bas: number, W: number, titre: string): { y: number; largeur: number } {
  const serre = W < 500;
  police(ctx, serre ? 14 : 15.5, 800);
  ctx.fillStyle = hab.reperes;
  ctx.textBaseline = 'alphabetic';
  const reperes = ecrits.map((k) => pal.libelles?.[k] ?? (k === pal.paliers.length - 1 ? `>${pal.paliers[k]}` : String(pal.paliers[k])));
  const largeurs = reperes.map((t) => ctx.measureText(t).width);
  const ecart = (W - largeurs.reduce((a, b) => a + b, 0)) / (reperes.length - 1);
  let xr = x;
  const centres = reperes.map((t, k) => {
    ctx.fillText(t, xr, bas - 4);
    const centre = xr + largeurs[k] / 2;
    xr += largeurs[k] + ecart;
    return centre;
  });
  bas -= 21 + 5;
  const degrade = ctx.createLinearGradient(x, 0, x + W, 0);
  pal.couleurs.forEach((col, k) => {
    let j = ecrits.findIndex((e) => e >= k);
    if (j < 0) j = ecrits.length - 1;
    const i = ecrits[j] === k || j === 0 ? j : j - 1;
    const f = i === j ? 0 : (k - ecrits[i]) / (ecrits[j] - ecrits[i]);
    degrade.addColorStop(Math.max(0, Math.min(1, (centres[i] + (centres[j] - centres[i]) * f - x) / W)), `rgb(${col.join(',')})`);
  });
  arrondi(ctx, x, bas - 13, W, 13, 7);
  ctx.fillStyle = degrade;
  ctx.fill();
  ctx.strokeStyle = hab.contourLegende;
  ctx.lineWidth = 1;
  ctx.stroke();
  bas -= 13 + 7;
  police(ctx, 15, 900, serre ? 0.4 : 1.05);
  ctx.fillStyle = hab.titre;
  ctx.fillText(titre, x, bas - 3);
  return { y: bas - 3, largeur: ctx.measureText(titre).width };
}

/** Couleurs des niveaux de risque d'orage (comme la carte du risque d'orage) : 1 faible, 2 modéré, 3 fort, 4 sévère. */
const COULEURS_ORAGE: Rvb[] = [[0, 0, 0], [245, 196, 0], [255, 140, 26], [229, 25, 30], [123, 44, 191]];
const NOMS_ORAGE = ['', 'faible', 'modéré', 'fort', 'sévère'];
/** Niveau (0 à 4) d'un risque d'orage moyen. */
const niveauOrage = (r: number) => (r >= 3.5 ? 4 : r >= 2.5 ? 3 : r >= 1.5 ? 2 : r >= 0.75 ? 1 : 0);

/** Éclair (zigzag) dont la pointe du haut est en (x, y), de hauteur `t`. */
function cheminEclair(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  const pts = [[0.12, 0], [-0.22, 0.56], [0.02, 0.56], [-0.12, 1], [0.3, 0.38], [0.05, 0.38], [0.26, 0]];
  ctx.beginPath();
  pts.forEach(([u, v], k) => (k ? ctx.lineTo(x + u * t, y + v * t) : ctx.moveTo(x + u * t, y + v * t)));
  ctx.closePath();
}

/** Légende des orages : un éclair, puis les hachures des quatre niveaux ; sur la ligne du titre de l'échelle si la place suffit, sinon au-dessus. */
function dessinerCleOrages(ctx: CanvasRenderingContext2D, hab: Habillage, x: number, W: number, yTitre: number, largeurTitre: number) {
  police(ctx, 12.5, 800, 0.3);
  const libelles = NOMS_ORAGE.slice(1).map((m) => m.toUpperCase());
  const larg = libelles.map((l) => ctx.measureText(l).width);
  const total = 16 + larg.reduce((a, b) => a + b + 18 + 4 + 12, 0) - 12;
  const memeLigne = largeurTitre + 24 + total <= W;
  let xx = memeLigne ? x + W - total : x;
  const y = memeLigne ? yTitre : yTitre - 24;
  // Éclair.
  cheminEclair(ctx, xx + 6, y - 13, 15);
  ctx.fillStyle = '#ffd60a';
  ctx.fill();
  ctx.strokeStyle = '#3b2a00';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  xx += 16;
  libelles.forEach((l, k) => {
    // Case hachurée de la couleur du niveau.
    ctx.save();
    arrondi(ctx, xx, y - 11, 18, 11, 3);
    ctx.fillStyle = hab.id === 'marine' ? '#2a3550' : '#f3efe6';
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = `rgb(${COULEURS_ORAGE[k + 1].join(',')})`;
    ctx.lineWidth = k ? 2.4 : 1.4;
    for (let d = -12; d < 22; d += 5) {
      ctx.beginPath();
      ctx.moveTo(xx + d, y);
      ctx.lineTo(xx + d + 11, y - 11);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = hab.reperes;
    ctx.fillText(l, xx + 22, y);
    xx += 18 + 4 + larg[k] + 12;
  });
}

const dateCourte = (ms: number) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(ms)).toUpperCase();

const ROUGE = '#e00020';
/** Largeurs réservées au jour et à l'heure : les plus grandes de la vidéo, pour que le cadre reste immobile. */
const largeursDate = new WeakMap<Champ, { jour: number; heure: number; suite: number }>();

/** Jour et heure de l'image, en haut à droite : cartouche rouge et blanc, de taille et de place fixes pendant toute la vidéo. */
function dessinerDate(ctx: CanvasRenderingContext2D, g: Geometrie, champ: Champ, instant: number) {
  // Pluies tombées jusqu'à minuit : l'image finale s'écrit « jeudi 24h », pas « vendredi 0h ».
  const minuitFinal = champ.grandeur === 'pluie-obs' && instant === champ.instants[champ.instants.length - 1] && /^0h/.test(heureParis(new Date(instant).toISOString()));
  const T = g.mise.texte;
  const serre = T.w < 500;
  const taille = serre ? 15 : 18;
  const marge = serre ? 10 : 14;
  const policeJour = () => police(ctx, taille, 800, 0.4);
  const policeHeure = () => police(ctx, taille + 4, 900);
  let l = largeursDate.get(champ);
  if (!l) {
    policeJour();
    const jour = Math.ceil(Math.max(...champ.instants.map((t) => ctx.measureText(dateCourte(t)).width)));
    policeHeure();
    const heure = Math.ceil(Math.max(...Array.from({ length: 24 }, (_, h) => ctx.measureText(String(h)).width)));
    l = { jour, heure, suite: Math.ceil(ctx.measureText('h00').width) };
    largeursDate.set(champ, l);
  }
  const wj = l.jour + 2 * marge;
  const w = wj + l.heure + l.suite + 2 * marge;
  const h = 42;
  const x = T.x + T.w - w;
  const y = T.y - 1;

  ctx.save();
  ctx.shadowColor = 'rgba(120,0,18,0.28)';
  ctx.shadowBlur = 12 * g.ratio;
  ctx.shadowOffsetY = 4 * g.ratio;
  arrondi(ctx, x, y, w, h, 11);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(x, y, wj, h, [11, 0, 0, 11]);
  ctx.fillStyle = ROUGE;
  ctx.fill();
  arrondi(ctx, x + 1, y + 1, w - 2, h - 2, 10);
  ctx.strokeStyle = ROUGE;
  ctx.lineWidth = 2;
  ctx.stroke();

  const milieu = y + h / 2 + 1;
  const heure = minuitFinal ? '24' : heureParis(new Date(instant).toISOString()).replace(/h.*$/, '');
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  policeJour();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(dateCourte(minuitFinal ? instant - 60_000 : instant), x + wj / 2, milieu);
  // « h00 » ne bouge pas : le nombre des heures est calé à droite contre lui.
  policeHeure();
  ctx.fillStyle = '#1c1c1c';
  const pivot = x + wj + marge + l.heure;
  ctx.textAlign = 'right';
  ctx.fillText(heure, pivot, milieu);
  ctx.textAlign = 'left';
  ctx.fillText('h00', pivot, milieu);

  // Sous le cartouche : le début de la vidéo (les cumuls et les extrêmes partent de là).
  const debut = champ.instants[0];
  const texteDebut = `DEPUIS ${dateCourte(debut)} ${heureParis(new Date(debut).toISOString())}`;
  police(ctx, serre ? 11 : 12.5, 800, 0.4);
  const wd = ctx.measureText(texteDebut).width + 16;
  const yd = y + h + 6;
  arrondi(ctx, x + w - wd, yd, wd, 22, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fill();
  ctx.fillStyle = ROUGE;
  ctx.textAlign = 'right';
  ctx.fillText(texteDebut, x + w - 8, yd + 11.5);
  ctx.textAlign = 'left';
}

/** Carte fixe : la période (« DU 17 AU 19 DÉC. ») dans un cartouche rouge, à la place du jour et de l'heure. */
function dessinerPeriode(ctx: CanvasRenderingContext2D, g: Geometrie, champ: Champ) {
  const T = g.mise.texte;
  // dateCourte : « JEU. 17 DÉC. ».
  const premier = dateCourte(champ.instants[0]);
  // Fin à minuit : le dernier jour compté est celui d'avant.
  const dernier = dateCourte(champ.instants[champ.instants.length - 1] - 60_000);
  const [, j1, m1] = premier.split(/\s+/);
  const [, j2, m2] = dernier.split(/\s+/);
  const texte = premier === dernier ? premier : m1 === m2 ? `DU ${j1} AU ${j2} ${m2}` : `DU ${j1} ${m1} AU ${j2} ${m2}`;
  police(ctx, T.w < 500 ? 15 : 18, 800, 0.4);
  const w = Math.ceil(ctx.measureText(texte).width) + 2 * (T.w < 500 ? 12 : 16);
  const h = 42;
  const x = T.x + T.w - w;
  const y = T.y - 1;
  ctx.save();
  ctx.shadowColor = 'rgba(120,0,18,0.28)';
  ctx.shadowBlur = 12 * g.ratio;
  ctx.shadowOffsetY = 4 * g.ratio;
  arrondi(ctx, x, y, w, h, 11);
  ctx.fillStyle = ROUGE;
  ctx.fill();
  ctx.restore();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(texte, x + w / 2, y + h / 2 + 1);
  ctx.textAlign = 'left';
}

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

/** Durées de la vidéo (secondes) : courte pause au début, animation (selon la vitesse choisie), image finale tenue. */
export const dureesVideo = (jours: number, vitesse = 1) => {
  const debut = 0.6;
  const animation = Math.max(6, jours * 3.4) / vitesse;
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
  pluie: Pluie;
  jours: number;
  /** Vitesse de l'animation (1 : normale). */
  vitesse: number;
  /** Carte fixe : le bilan de toute la période sur une seule image (cumuls finaux, risque d'orage le plus fort, température la plus basse). */
  fixe?: boolean;
}

/** Carte fixe des orages : risque le plus fort de la période, case par case. */
const risquesMax = new WeakMap<Champ, Float32Array | null>();
function risqueOrageMax(champ: Champ): Float32Array | null {
  if (risquesMax.has(champ)) return risquesMax.get(champ)!;
  const O = champ.orages;
  let r: Float32Array | null = null;
  if (O?.length) {
    r = new Float32Array(O[0].length);
    for (const o of O) for (let q = 0; q < r.length; q++) r[q] = Math.max(r[q], o[q] / 50);
  }
  risquesMax.set(champ, r);
  return r;
}
/** Carte fixe de la vague de froid : température la plus basse de la période, pixel par pixel (même codage que les images). */
const temperaturesMin = new WeakMap<Champ, Uint16Array>();
function temperatureMin(champ: Champ): Uint16Array {
  let m = temperaturesMin.get(champ);
  if (!m) {
    m = champ.cumuls[0].slice();
    for (const c of champ.cumuls) for (let a = 0; a < m.length; a++) if (c[a] < m[a]) m[a] = c[a];
    temperaturesMin.set(champ, m);
  }
  return m;
}

/** Risque d'orage à l'instant `tau` (en images), case par case : fondu entre les intervalles, chacun valant en son milieu. */
const risquesInstant = new WeakMap<Champ, Float32Array>();
function risqueOrageInstant(champ: Champ, tau: number): Float32Array | null {
  const O = champ.orages!;
  if (!O.length) return null;
  const x = tau - 0.5;
  const j0 = Math.max(0, Math.min(O.length - 1, Math.floor(x)));
  const j1 = Math.min(O.length - 1, j0 + 1);
  const u = Math.max(0, Math.min(1, x - j0));
  let r = risquesInstant.get(champ);
  if (!r) risquesInstant.set(champ, (r = new Float32Array(O[0].length)));
  for (let q = 0; q < r.length; q++) r[q] = (O[j0][q] * (1 - u) + O[j1][q] * u) / 50;
  return r;
}
/** Même fondu pour une série par intervalle (risque d'orage d'une ville). */
function risqueSerie(serie: number[], tau: number): number {
  if (!serie.length) return 0;
  const x = tau - 0.5;
  const j0 = Math.max(0, Math.min(serie.length - 1, Math.floor(x)));
  const j1 = Math.min(serie.length - 1, j0 + 1);
  const u = Math.max(0, Math.min(1, x - j0));
  return serie[j0] * (1 - u) + serie[j1] * u;
}

/** Nombre pseudo-aléatoire fixe (0 à 1) d'une case et d'un tirage. */
const hache = (q: number, k: number) => {
  let x = Math.imul(q + 1, 374761393) ^ Math.imul(k + 7, 668265263);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};
/** Cases de la grille dans la zone, dans un ordre mélangé fixe (la limite d'éclairs ne favorise aucun coin). */
const casesMelangees = new WeakMap<Champ, number[]>();

/**
 * Éclairs : chaque case orageuse a son rythme (période de 0,5 à 1,4 s, phase fixe) ; à chaque éclat, elle s'allume d'autant plus souvent que
 * le risque est fort (une fois sur douze en risque faible, presque toujours en risque fort). Double éclat, halo, au plus 16 éclairs à la fois.
 */
function dessinerEclairs(ctx: CanvasRenderingContext2D, champ: Champ, risque: Float32Array, s: number, ratio: number) {
  const { G, gx, gy } = champ.grille;
  let ordre = casesMelangees.get(champ);
  if (!ordre) {
    ordre = [];
    for (let q = 0; q < gx * gy; q++) {
      const xl = Math.min(champ.w - 1, (q % gx) * G);
      const yl = Math.min(champ.h - 1, Math.floor(q / gx) * G);
      if (champ.indice[yl * champ.w + xl] >= 0) ordre.push(q);
    }
    ordre.sort((a, b) => hache(a, 99) - hache(b, 99));
    casesMelangees.set(champ, ordre);
  }
  const poses: { x: number; y: number }[] = [];
  const ecart = 34 * ratio;
  for (const q of ordre) {
    if (poses.length >= 16) break;
    const r = risque[q];
    if (r < 1.1) continue;
    // Une journée passe en une seconde environ : une case orageuse doit éclater plusieurs fois pendant qu'elle est à l'écran.
    const periode = 0.5 + hache(q, 1) * 0.9;
    const temps = s + hache(q, 2) * periode;
    const t = temps % periode;
    if (t > 0.2) continue;
    if (hache(q, 3 + Math.floor(temps / periode)) > (r - 0.9) / 2.5) continue;
    const x = (q % gx) * G + (hache(q, 4) - 0.5) * G;
    const y = Math.floor(q / gx) * G + (hache(q, 5) - 0.5) * G;
    if (x < 0 || y < 0 || x >= champ.w || y >= champ.h || champ.indice[Math.floor(y) * champ.w + Math.floor(x)] < 0) continue;
    if (poses.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < ecart * ecart)) continue;
    poses.push({ x, y });
    const taille = (15 + hache(q, 6) * 9) * ratio;
    const eclat = t < 0.04 ? 1 : t < 0.07 ? 0.3 : t < 0.11 ? 1 : 1 - (t - 0.11) / 0.09;
    const X = champ.x + x;
    const Y = champ.y + y;
    const R = taille * 2.3;
    const halo = ctx.createRadialGradient(X, Y, 0, X, Y, R);
    halo.addColorStop(0, `rgba(255,250,215,${0.8 * eclat})`);
    halo.addColorStop(0.4, `rgba(255,226,120,${0.35 * eclat})`);
    halo.addColorStop(1, 'rgba(255,210,90,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(X - R, Y - R, 2 * R, 2 * R);
    ctx.globalAlpha = Math.max(0, Math.min(1, eclat));
    cheminEclair(ctx, X, Y - taille / 2, taille);
    ctx.fillStyle = '#ffe14d';
    ctx.fill();
    ctx.strokeStyle = '#3b2a00';
    ctx.lineWidth = 1.3 * ratio;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/**
 * Givre (vague de froid) : des cristaux à six branches, à des places fixes, qui scintillent là où il gèle à l'heure affichée ; plus
 * nombreux et plus grands quand il fait plus froid (pleine taille à −12 °C).
 */
function dessinerGivre(ctx: CanvasRenderingContext2D, champ: Champ, flocons: Flocon[], temperature: (a: number) => number, s: number, ratio: number) {
  ctx.lineCap = 'round';
  for (let q = 0; q < flocons.length; q++) {
    const fl = flocons[q];
    const a = champ.indice[Math.floor(fl.y) * champ.w + Math.floor(fl.x)];
    if (a < 0) continue;
    const t = temperature(a);
    if (t > -1) continue;
    const froid = Math.min(1, -t / 12);
    if (hache(q, 11) > 0.4 + 0.6 * froid) continue;
    const scintille = 0.5 + 0.5 * Math.sin(fl.phase + s * (1.4 + hache(q, 12) * 1.6));
    const r = (4 + 5.5 * froid) * (0.85 + 0.15 * scintille) * ratio;
    const X = champ.x + fl.x;
    const Y = champ.y + fl.y;
    const tourne = fl.phase;
    ctx.beginPath();
    for (let b = 0; b < 6; b++) {
      const an = tourne + (b * Math.PI) / 3;
      const cx = Math.cos(an);
      const sy = Math.sin(an);
      ctx.moveTo(X, Y);
      ctx.lineTo(X + cx * r, Y + sy * r);
      // Petites branches en V aux deux tiers de chaque bras.
      const mx = X + cx * r * 0.6;
      const my = Y + sy * r * 0.6;
      for (const d of [0.7, -0.7]) {
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(an + d) * r * 0.35, my + Math.sin(an + d) * r * 0.35);
      }
    }
    ctx.globalAlpha = 0.25 + 0.75 * scintille * scintille;
    ctx.strokeStyle = 'rgba(16,40,110,0.55)';
    ctx.lineWidth = 2.6 * ratio;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2 * ratio;
    ctx.stroke();
    // Éclat au centre quand le cristal brille le plus.
    if (scintille > 0.85) {
      const R = r * 0.9;
      const eclat = ctx.createRadialGradient(X, Y, 0, X, Y, R);
      eclat.addColorStop(0, `rgba(255,255,255,${(scintille - 0.85) / 0.15})`);
      eclat.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = eclat;
      ctx.fillRect(X - R, Y - R, 2 * R, 2 * R);
    }
  }
  ctx.globalAlpha = 1;
}

/** Classe de pluie de chaque pixel (pour les filets entre deux classes), réutilisée d'une image à l'autre. */
const classesPluie = new WeakMap<Champ, Uint8Array>();

/** Dessine l'image de l'instant `s` (secondes depuis le début de la vidéo) sur un contexte à la taille de sortie. */
export function dessinerImage(ctx: CanvasRenderingContext2D, scene: Scene, s: number, calque: HTMLCanvasElement) {
  const { g, hab, champ, fond, dessus, placement, flocons } = scene;
  const { ratio } = g;
  const d = dureesVideo(scene.jours, scene.vitesse);
  // Carte fixe : toujours l'image de fin (cumuls de toute la période), sans pluie ni flocons qui tombent.
  const fixe = !!scene.fixe;
  if (fixe) s = d.total;
  const n = champ.cumuls.length - 1;
  // Temps régulier : une heure dure autant à l'écran, que les échéances soient de 1, 3 ou 6 h.
  const ins = champ.instants;
  const cible = ins[0] + (ins[n] - ins[0]) * Math.max(0, Math.min(1, (s - d.debut) / d.animation));
  let k = 0;
  while (k < n - 1 && ins[k + 1] <= cible) k++;
  const f = Math.max(0, Math.min(1, (cible - ins[k]) / (ins[k + 1] - ins[k] || 1)));
  const tau = k + f;
  const total = enEau(champ.grandeur);
  const vent = enVent(champ.grandeur);
  const froid = champ.grandeur === 'froid';
  // Vague de froid en carte fixe : la température la plus basse de la période.
  const ca = fixe && froid ? temperatureMin(champ) : champ.cumuls[k];
  const cb = fixe && froid ? ca : champ.cumuls[k + 1];
  const pa = champ.pluies?.[k];
  const pb = champ.pluies?.[k + 1];
  // Vague de froid : isothermes tous les 5 °C depuis le bas de l'échelle ; `zero` : la classe qui commence à 0 °C.
  const basEchelle = champ.palettes.principale.paliers[0] - DECALAGE_T;
  const zero = 1 + Math.round(-basEchelle / 5);
  // Orages : risque de l'instant, case par case (rien sur l'image finale tenue).
  // Carte fixe : le risque le plus fort de la période.
  const orageIci = champ.orages ? (fixe ? risqueOrageMax(champ) : tau < n ? risqueOrageInstant(champ, tau) : null) : null;
  const { G, gx, gy } = champ.grille;
  const bandes = Math.max(6, Math.round(5.2 * ratio));
  const principale = champ.palettes.principale;
  const palPluie = champ.palettes.pluie ?? PLUIE;
  /** La neige n'a pas de filets entre ses classes (pluie et total seulement). */
  const palNeige = total || vent ? null : principale;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(fond, 0, 0);

  // Couleur du cumul, nuancée par le relief ; fondu de 0,6 à 1. « Pluie / neige » : la couleur de ce qui domine.
  const { w, h, indice, ombre } = champ;
  if (calque.width !== w || calque.height !== h) {
    calque.width = w;
    calque.height = h;
  }
  const cc = calque.getContext('2d')!;
  const image = cc.createImageData(w, h);
  const px = image.data;
  let classes = classesPluie.get(champ);
  if (classes) classes.fill(0);
  else classesPluie.set(champ, (classes = new Uint8Array(w * h)));
  for (let i = 0; i < w * h; i++) {
    const a = indice[i];
    if (a < 0) continue;
    let v = (ca[a] + (cb[a] - ca[a]) * f) / 100;
    if (froid) {
      const o = i * 4;
      const t = caseTable(principale, v);
      const m = 1 + 0.6 * (ombre[a] - 0.71);
      px[o] = principale.table[t] * m;
      px[o + 1] = principale.table[t + 1] * m;
      px[o + 2] = principale.table[t + 2] * m;
      px[o + 3] = 235;
      classes[i] = Math.max(1, Math.min(250, 1 + Math.floor((v - DECALAGE_T - basEchelle) / 5)));
      continue;
    }
    let pal = principale;
    if (pa && pb) {
      const pluie = (pa[a] + (pb[a] - pa[a]) * f) / 100;
      if (pluie > v) {
        v = pluie;
        pal = palPluie;
      }
    }
    const o = i * 4;
    // Seuil de couleur : 0,6 mm ou cm ; rafales : 35 km/h, pleine couleur 10 km/h plus haut.
    const seuil = vent ? SEUIL_VENT : 0.6;
    if (v >= seuil) {
      const t = caseTable(pal, v);
      const m = 1 + 0.6 * (ombre[a] - 0.71);
      px[o] = pal.table[t] * m;
      px[o + 1] = pal.table[t + 1] * m;
      px[o + 2] = pal.table[t + 2] * m;
      px[o + 3] = Math.round(240 * Math.min(1, (v - seuil) / (vent ? 10 : 0.4)));
      if (pal !== palNeige && !orageIci) {
        let c = 0;
        while (c < pal.paliers.length && v >= pal.paliers[c]) c++;
        classes[i] = c;
      }
    }
    // Orages : hachures de la couleur du niveau de risque (une ligne sombre les détache des cumuls).
    if (orageIci) {
      const xl = i % w;
      const yl = (i - xl) / w;
      const uu = (xl + 0.5) / G;
      const vv = (yl + 0.5) / G;
      const ci = Math.min(gx - 2, Math.floor(uu));
      const cj = Math.min(gy - 2, Math.floor(vv));
      const fu = uu - ci;
      const fv = vv - cj;
      const q = cj * gx + ci;
      const r = (orageIci[q] * (1 - fu) + orageIci[q + 1] * fu) * (1 - fv) + (orageIci[q + gx] * (1 - fu) + orageIci[q + gx + 1] * fu) * fv;
      const niv = niveauOrage(r);
      if (!niv) continue;
      classes[i] = niv;
      const bande = (xl + yl) % bandes;
      const large = niv >= 2 ? 2 : 1;
      if (bande < large) {
        const col = COULEURS_ORAGE[niv];
        px[o] = col[0];
        px[o + 1] = col[1];
        px[o + 2] = col[2];
        px[o + 3] = 255;
      } else if (bande === large && niv >= 2) {
        if (px[o + 3]) for (let c = o; c < o + 3; c++) px[c] *= 0.55;
        else {
          px[o] = 45;
          px[o + 1] = 30;
          px[o + 2] = 60;
          px[o + 3] = 120;
        }
      }
    }
  }
  if (froid) {
    // Isothermes : filet blanc tous les 5 °C, ligne bleu nuit à 0 °C. En montagne (au-dessus de 900 m), le relief les morcelle : pas de
    // filets blancs, et une ligne du 0 °C fine et adoucie.
    const altitudes = champ.altitudes;
    for (let i = 0; i < w * h; i++) {
      const c = classes[i];
      if (!c) continue;
      const montagne = !!altitudes && altitudes[indice[i]] > 900;
      let bord = false;
      let gel = false;
      for (const j of montagne ? [i + 1, i + w] : [i + 1, i + 2, i + w, i + 2 * w]) {
        if (j >= w * h || !classes[j] || classes[j] === c) continue;
        bord = true;
        if (Math.min(c, classes[j]) === zero - 1 && Math.max(c, classes[j]) === zero) gel = true;
      }
      if (!bord) continue;
      const o = i * 4;
      if (gel) {
        const k = montagne ? 0.5 : 1;
        px[o] += (22 - px[o]) * k;
        px[o + 1] += (36 - px[o + 1]) * k;
        px[o + 2] += (100 - px[o + 2]) * k;
        px[o + 3] = 255;
      } else if (!montagne) for (let q = o; q < o + 3; q++) px[q] += (255 - px[q]) * 0.55;
    }
  } else if (orageIci) {
    // Contour de chaque zone de risque, dans la couleur du niveau (pas sur les côtes ni les frontières).
    const differe = (j: number, c: number) => j >= 0 && j < w * h && indice[j] >= 0 && classes[j] !== c;
    for (let i = 0; i < w * h; i++) {
      const c = classes[i];
      if (!c) continue;
      if (!differe(i + 1, c) && !differe(i - 1, c) && !differe(i + w, c) && !differe(i - w, c) && !differe(i + 2, c) && !differe(i - 2, c) && !differe(i + 2 * w, c) && !differe(i - 2 * w, c)) continue;
      const col = COULEURS_ORAGE[c];
      const o = i * 4;
      px[o] = col[0];
      px[o + 1] = col[1];
      px[o + 2] = col[2];
      px[o + 3] = 255;
    }
  } else
    // Filets blancs entre deux classes de pluie : la carte se lit comme des courbes de niveau.
    for (let i = 0; i < w * h; i++) {
      const c = classes[i];
      if (!c) continue;
      const autre = (j: number) => j < w * h && classes[j] > 0 && classes[j] !== c;
      if (!autre(i + 1) && !autre(i + 2) && !autre(i + w) && !autre(i + 2 * w)) continue;
      const o = i * 4;
      for (let q = o; q < o + 3; q++) px[q] += (255 - px[q]) * 0.7;
    }
  cc.putImageData(image, 0, 0);
  ctx.drawImage(calque, champ.x, champ.y);

  // Intensités de l'instant (mm/h, ou cm/h pour la neige), lissées d'un pas au suivant.
  const k2 = Math.min(n - 1, k + 1);
  const heuresDe = (j: number) => Math.max(1, (ins[j + 1] - ins[j]) / 3600_000);
  const h1 = heuresDe(k);
  const h2 = heuresDe(k2);
  const taux = (serie: Uint16Array[], a: number) => (((serie[k + 1][a] - serie[k][a]) / h1) * (1 - f) + ((serie[k2 + 1][a] - serie[k2][a]) / h2) * f) / 100;
  const neigeA = (a: number) => (total ? 0 : taux(champ.cumuls, a));
  const pluieA = (a: number) => (total ? taux(champ.cumuls, a) : champ.pluies ? taux(champ.pluies, a) : 0);
  // La neige seule garde ses flocons ; la pluie ajoute nuages (sous les noms), averses et impacts.
  const avecPluie = champ.grandeur !== 'neige' && !froid && !vent && tau < n;
  if (avecPluie) dessinerNuages(ctx, scene.pluie, champ, (a) => neigeA(a) + pluieA(a), s, ratio);
  // Givre là où il gèle à l'heure affichée (sous les noms des villes).
  if (froid) dessinerGivre(ctx, champ, flocons, (a) => (ca[a] + (cb[a] - ca[a]) * f) / 100 - DECALAGE_T, s, ratio);
  ctx.drawImage(dessus, 0, 0);

  if (avecPluie) dessinerAverses(ctx, scene.pluie, champ, (a) => (pluieA(a) >= neigeA(a) ? pluieA(a) : 0), s, ratio);
  if (orageIci && !fixe) dessinerEclairs(ctx, champ, orageIci, s, ratio);

  // Flocons là où il neige à cet instant, d'autant plus visibles que la neige tombe fort.
  if (tau < n && !total && !froid && !vent) {
    const { w: lc, h: hc } = champ;
    const sombre = hab.id === 'marine';
    ctx.lineCap = 'round';
    for (const fl of flocons) {
      const xx = fl.x + fl.amplitude * Math.sin(fl.phase + s * 1.3);
      const yy = (fl.y + fl.vitesse * s) % hc;
      const a = xx >= 0 && xx < lc ? indice[Math.floor(yy) * lc + Math.floor(xx)] : -1;
      if (a < 0) continue;
      const neige = neigeA(a);
      if (neige < 0.03 || neige < pluieA(a)) continue;
      ctx.globalAlpha = Math.min(1, 0.45 + neige / 0.5);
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

  // Stations : marqueur (triangle d'un sommet, ou point d'une ville), trait, bulle et nom.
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
    if (st.simple) ctx.arc(mx, my, 4.6, 0, Math.PI * 2);
    else {
      ctx.moveTo(mx, my - 6.5);
      ctx.lineTo(mx + 6, my + 4);
      ctx.lineTo(mx - 6, my + 4);
      ctx.closePath();
    }
    ctx.fillStyle = hab.point.fond;
    ctx.fill();
    ctx.strokeStyle = hab.point.bord;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  const enCours = (serie: number[]) => serie[k] + (serie[k + 1] - serie[k]) * f;
  /** Valeur d'une ligne de bulle : en « pluie / neige », ce qui domine à cet endroit. */
  const lecture = (principal: number[], pluie: number[], simple: boolean): { v: number; unite: 'cm' | 'mm' | '°C' | 'km/h'; pal: Palette } => {
    const a = enCours(principal);
    // Rafales de 5 en 5, comme sur les autres cartes de vent.
    if (vent) return { v: Math.round(a / 5) * 5, unite: 'km/h', pal: principale };
    if (total) return { v: champ.grandeur === 'pluie-obs' ? arrondiPluie(a) : Math.round(a), unite: 'mm', pal: principale };
    // Une ville ou un sommet n'a qu'une valeur : la neige y est lue sur « haut » (= « bas »).
    const b = champ.grandeur === 'pluie-neige' ? enCours(pluie) : 0;
    // Une ville restée au sec affiche « 0 mm » plutôt que « 0 cm » de neige.
    const pleut = b > a || (simple && champ.grandeur === 'pluie-neige' && Math.round(a) === 0);
    return pleut ? { v: Math.round(b), unite: 'mm', pal: palPluie } : { v: Math.round(a), unite: 'cm', pal: principale };
  };
  const dernier = champ.cumuls.length - 1;
  for (const p of placement.stations) {
    const st = champ.stations[p.indice];
    // Ville ou sommet où il pleut et neige : ce qui domine en fin de vidéo en grand, l'autre en dessous.
    const neige = { v: Math.round(enCours(st.haut)), unite: 'cm' as const, pal: principale };
    const eau = { v: Math.round(enCours(st.pluieHaut)), unite: 'mm' as const, pal: palPluie };
    const pluieDomine = st.pluieHaut[dernier] >= st.haut[dernier];
    // Vague de froid : la température de l'heure en grand, la plus basse depuis le début (▼) en dessous.
    const degres = (serie: number[]) => ({ v: Math.round(enCours(serie)), unite: '°C' as const, pal: principale });
    const haut = froid ? degres(st.haut) : st.mixte ? (pluieDomine ? eau : neige) : lecture(st.haut, st.pluieHaut, st.simple);
    const bas = froid ? degres(st.bas) : st.mixte ? (pluieDomine ? neige : eau) : lecture(st.bas, st.pluieBas, st.simple);
    const rvb = froid ? rvbTemperature(enCours(fixe ? st.bas : st.haut)) : vent && haut.v < SEUIL_VENT ? null : couleurCumul(haut.pal, haut.v);
    const fondBulle = rvb ? `rgb(${rvb.join(',')})` : hab.date.fond;
    // Orage prévu dans la ville à cette heure : anneau jaune qui palpite, éclair à la place de la goutte.
    const orageVille = orageIci && (fixe ? Math.max(0, ...st.orage) : risqueSerie(st.orage, tau)) >= 1.5;
    const encre = rvb ? ((0.2126 * rvb[0] + 0.7152 * rvb[1] + 0.0722 * rvb[2]) / 255 > 0.55 ? '#0d1b3a' : '#ffffff') : hab.date.texte;
    const b = p.bulle;
    if (orageVille) {
      ctx.globalAlpha = fixe ? 0.9 : 0.55 + 0.45 * Math.sin(s * 7);
      arrondi(ctx, b.x - 4.5, b.y - 4.5, b.w + 9, b.h + 9, 18);
      ctx.fillStyle = '#ffc400';
      ctx.fill();
      ctx.globalAlpha = 1;
    }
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
    ctx.fillStyle = encre;
    ctx.textBaseline = 'alphabetic';
    const triangle = (x: number, y: number, t: number, versLeBas: boolean) => {
      ctx.beginPath();
      if (versLeBas) {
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
    /** Goutte (pluie), flocon (neige) ou éclair (orage) devant la valeur d'une ville ou d'un sommet ; `e` : taille relative. */
    const symbole = (x: number, y: number, pluie: boolean, e = 1, orage = false) => {
      ctx.beginPath();
      if (orage) {
        cheminEclair(ctx, x + 1, y - 17 * e, 18 * e);
        ctx.fill();
        return;
      }
      if (pluie) {
        ctx.moveTo(x, y - 15 * e);
        ctx.bezierCurveTo(x + 7 * e, y - 6 * e, x + 6 * e, y, x, y);
        ctx.bezierCurveTo(x - 6 * e, y, x - 7 * e, y - 6 * e, x, y - 15 * e);
        ctx.fill();
        return;
      }
      ctx.strokeStyle = encre;
      ctx.lineWidth = 1.7 * Math.max(0.8, e);
      ctx.lineCap = 'round';
      for (let q = 0; q < 3; q++) {
        const a = (q * Math.PI) / 3 + Math.PI / 2;
        ctx.moveTo(x - 6.5 * e * Math.cos(a), y - 7 * e - 6.5 * e * Math.sin(a));
        ctx.lineTo(x + 6.5 * e * Math.cos(a), y - 7 * e + 6.5 * e * Math.sin(a));
      }
      ctx.stroke();
    };
    /** Une ligne centrée : triangle (haut ou bas du domaine) ou goutte / flocon, valeur et unité. */
    const ligne = (l: typeof haut, y: number, grande: boolean, sens: 'haut' | 'bas' | null) => {
      const [taille, petite, tri] = grande ? [24, 12, 11] : [15, 11, 9];
      const tailleValeur = () => police(ctx, taille, grande ? 800 : 700, grande ? -0.3 : 0);
      tailleValeur();
      const valeur = signe(l.v);
      const wv = ctx.measureText(valeur).width;
      police(ctx, petite, 700);
      const wu = ctx.measureText(l.unite).width;
      const e = grande ? 1 : 0.72;
      // Température au-dessus de 0 °C : pas de flocon devant.
      const sansSymbole = (!sens && l.unite === '°C' && l.v > 0) || l.unite === 'km/h';
      // Haut et bas du domaine, carte « pluie / neige » seulement : le triangle, puis le flocon (neige) ou la goutte (pluie).
      const avecSymbole = !sansSymbole && l.unite !== '°C' && l.unite !== 'km/h' && (!sens || champ.grandeur === 'pluie-neige');
      const wTri = sens ? tri + 5 : 0;
      const wt = wTri + (sens ? (avecSymbole ? 15 * e : 0) : sansSymbole ? 0 : 17 * e);
      const x0 = b.x + (b.w - (wt + wv + 3 + wu)) / 2;
      if (sens) {
        triangle(x0 + tri / 2, y - 1, tri, sens === 'bas');
        if (avecSymbole) symbole(x0 + wTri + 6 * e, y - 2 * e, l.unite === 'mm', e * 0.9, !!orageVille && grande);
      } else if (!sansSymbole) symbole(x0 + 6.5 * e, y - 2 * e, l.unite === 'mm', e, !!orageVille && grande);
      tailleValeur();
      ctx.fillText(valeur, x0 + wt, y);
      police(ctx, petite, 700);
      ctx.fillText(l.unite, x0 + wt + wv + 3, y);
    };
    // Carte fixe du froid : une seule valeur, la plus basse de la période.
    if (froid && fixe) ligne(bas, b.y + b.h / 2 + 9, true, null);
    else if (froid) {
      ligne(haut, b.y + 27, true, null);
      ligne(bas, b.y + 45, false, 'bas');
    } else if (st.mixte) {
      ligne(haut, b.y + 27, true, null);
      ligne(bas, b.y + 45, false, null);
    } else if (st.simple) ligne(haut, b.y + 29, true, null);
    else {
      ligne(haut, b.y + 27, true, 'haut');
      ligne(bas, b.y + 44, false, 'bas');
    }
    // Nom de la station ou de la ville sous la bulle.
    police(ctx, 13.5, 700);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    texteHalo(ctx, st.nom, b.x + b.w / 2, b.y + b.h + 3, hab.titre, hab.mer, 3.5);
    ctx.textAlign = 'left';
  }

  // Date et heure de l'image (en haut à droite).
  // (Carte fixe : la période, du premier au dernier jour.)
  const instant = champ.instants[k] + (champ.instants[k + 1] - champ.instants[k]) * f;
  if (fixe) dessinerPeriode(ctx, g, champ);
  else dessinerDate(ctx, g, champ, Math.floor(instant / 3600_000) * 3600_000);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/** Plus fort cumul final des pixels de la zone (en cm ou mm, arrondi). */
const maximum = (serie: Uint16Array | undefined) => {
  let m = 0;
  if (serie) for (const v of serie) if (v > m) m = v;
  return Math.round(m / 100);
};

/** Cumul de neige écrit comme dans le titre : au-delà d'un mètre, « plus de 1 m ». */
const neigeTitre = (cm: number) => (cm >= 100 ? '1 m' : `${cm} cm`);

/** Période cumulée : « de lundi 14h à jeudi 24h ». */
export function periodeChamp(champ: Champ): string {
  const debut = champ.instants[0];
  const fin = champ.instants[champ.instants.length - 1];
  const jour = (ms: number) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long' }).format(new Date(ms));
  const h = (ms: number) => heureParis(new Date(ms).toISOString()).replace(/h00$/, 'h');
  // Fin à minuit : « jeudi 24h » plutôt que « vendredi 0h ».
  return `de ${jour(debut)} ${h(debut)} à ${h(fin) === '0h' ? `${jour(fin - 3600_000)} 24h` : `${jour(fin)} ${h(fin)}`}`;
}

/** « de Font-Romeu », « d’Isola 2000 », « des Angles ». */
const deLieu = (nom: string) => (/^Les /.test(nom) ? `des ${nom.slice(4)}` : /^Le /.test(nom) ? `du ${nom.slice(3)}` : /^[AEIOUYÀÂÉÈÊÎÔ]/.test(nom) ? `d’${nom}` : `de ${nom}`);

/** Moment d'un instant, en mots : « mercredi après-midi », « jeudi matin », « dans la nuit de mercredi à jeudi ». */
function momentJournee(ms: number): string {
  const jour = (t: number) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long' }).format(new Date(t));
  const heure = Number(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', hourCycle: 'h23' }).format(new Date(ms)).replace(/\D/g, ''));
  return heure < 6 ? `dans la nuit de ${jour(ms - 86_400_000)} à ${jour(ms)}` : `${jour(ms)} ${heure < 12 ? 'matin' : heure < 18 ? 'après-midi' : 'soir'}`;
}

/**
 * Bilan des orages de la vidéo : le plus haut niveau atteint sur une surface notable (au moins 12 cases de la grille, dans la zone), et
 * le moment où la zone orageuse (risque modéré et plus) est la plus grande : « mercredi après-midi ».
 */
function bilanOrages(champ: Champ): { niveau: number; quand: string | null } {
  const O = champ.orages;
  if (!O?.length) return { niveau: 0, quand: null };
  const { G, gx, gy } = champ.grille;
  const dedans: number[] = [];
  for (let q = 0; q < gx * gy; q++) {
    const xl = Math.min(champ.w - 1, (q % gx) * G);
    const yl = Math.min(champ.h - 1, Math.floor(q / gx) * G);
    if (champ.indice[yl * champ.w + xl] >= 0) dedans.push(q);
  }
  let niveau = 0;
  let meilleur = -1;
  let surface = 0;
  O.forEach((grille, j) => {
    const parNiveau = [0, 0, 0, 0, 0];
    for (const q of dedans) parNiveau[niveauOrage(grille[q] / 50)]++;
    for (let l = 4; l > niveau; l--) if (parNiveau.slice(l).reduce((a, b) => a + b, 0) >= 12) niveau = l;
    const orageux = parNiveau[2] + parNiveau[3] + parNiveau[4];
    if (orageux > surface) {
      surface = orageux;
      meilleur = j;
    }
  });
  if (meilleur < 0 || surface < 12) return { niveau, quand: null };
  return { niveau, quand: momentJournee((champ.instants[meilleur] + champ.instants[meilleur + 1]) / 2) };
}

/** Textes proposés d'après le champ : les plus gros cumuls, la période. `sourceModele` : « Modèle CEP (ECMWF) ». */
export function textesAuto(champ: Champ, sourceModele: string, zone: ZoneNeige): Textes {
  const n = champ.cumuls.length - 1;
  const meilleure = champ.stations.reduce((a, b) => (b.haut[n] > a.haut[n] ? b : a));
  const max = Math.round(meilleure.haut[n]);
  const periode = periodeChamp(champ);
  const ou = meilleure.simple ? (meilleure.a ?? aLieu(meilleure.nom)) : `en haut du domaine ${deLieu(meilleure.nom)}`;
  const domaines = champ.stations.some((s) => !s.simple);
  const points = champ.stations.some((s) => s.simple);
  // Pluie et neige tombées (radar, stations) : « tombée » là où la prévision dit « prévue » ou « cumulée ».
  const obs = champ.observe;
  const tombee = obs ? ' tombée' : '';
  const symboles = domaines ? `▲ haut du domaine · ▼ bas du domaine${points ? ' · ● ville ou sommet' : ''}.` : `● cumul ${obs ? 'tombé' : 'prévu'} au point indiqué.`;

  let titre: string;
  let sousTitre: string;
  let source: string;
  // France : la neige en plaine (villes jusqu'à 500 m), l'altitude où elle commence et le plus fort cumul en montagne.
  const villePlaine = champ.stations.filter((s) => s.simple && s.altitude <= 500).reduce<Champ['stations'][number] | null>((a, b) => (!a || b.haut[n] > a.haut[n] ? b : a), null);
  const enPlaine = villePlaine ? Math.round(villePlaine.haut[n]) : 0;
  const montagne = maximum(champ.cumuls[n]);
  const des = champ.neigeDes;
  const neigeDes = des == null ? '' : des <= 100 ? 'jusqu’en plaine' : `dès ${des.toLocaleString('fr-FR')} m`;
  if (champ.grandeur === 'froid') {
    const degres = (t: number) => `${signe(Math.round(t))} °C`;
    type S = Champ['stations'][number];
    const plusFroide = (liste: S[]) => liste.reduce<S | null>((a, b) => (!a || b.bas[n] < a.bas[n] ? b : a), null);
    const plaine = champ.stations.filter((s) => s.altitude <= 500);
    // Plaine : les villes jusqu'à 500 m (France) ; ailleurs, tous les lieux de la zone.
    const ville = plusFroide(zone.plaine && plaine.length ? plaine : champ.stations);
    const tVille = ville ? ville.bas[n] : null;
    const tMontagne = champ.temperatures?.min ?? tVille ?? 0;
    const ouVille = ville ? `${ville.a ?? aLieu(ville.nom)} ${momentJournee(ville.instantMin)}` : '';
    if (zone.plaine && tVille != null) {
      titre =
        tVille <= -9.5
          ? `Grand froid, jusqu’à [${degres(tVille)}] en plaine`
          : tVille <= -4.5
            ? `Fortes gelées, jusqu’à [${degres(tVille)}] en plaine`
            : tVille <= -0.5
              ? `Gelées jusqu’à [${degres(tVille)}] en plaine`
              : `Pas de gel en plaine, [${degres(tVille)}] au plus bas`;
      sousTitre = `Températures prévues ${periode} · ${degres(tVille)} ${ouVille}${tMontagne < tVille - 2 ? ` · ${degres(tMontagne)} en montagne` : ''}`;
    } else {
      titre = tMontagne <= -0.5 ? `Jusqu’à [${degres(tMontagne)}] en montagne` : `Pas de gel, [${degres(tMontagne)}] au plus bas`;
      sousTitre = `Températures prévues ${periode}${ville ? ` · ${degres(ville.bas[n])} ${ouVille}` : ''}`;
    }
    source = `● température prévue à l’heure affichée, ▼ la plus basse depuis le début. Cristaux de givre : il gèle. Ligne bleu nuit : 0 °C ; filets blancs tous les 5 °C. ${sourceModele}, température ramenée à l’altitude du relief par Alertes-Météo (0,6 °C par 100 m)`;
  } else if (champ.grandeur === 'rafales') {
    const rafale = Math.round(maximum(champ.cumuls[n]) / 5) * 5;
    titre = rafale >= 40 ? `Rafales jusqu’à [${rafale} km/h]` : '[Vent faible]';
    sousTitre = `Rafales maximales prévues ${periode}${max >= 40 ? ` · ${Math.round(max / 5) * 5} km/h ${ou}` : ''}`;
    source = `● plus forte rafale prévue dans la ville depuis le début. ${sourceModele}, calcul Alertes-Météo`;
  } else if (champ.grandeur === 'pluie-obs') {
    // Le plus fort cumul mesuré par une station, jamais une valeur calculée entre deux stations.
    const mesure = meilleure.haut[n];
    // Villes choisies : la station la plus arrosée n'a pas de bulle si elle n'en fait pas partie, le titre dit alors où elle est.
    const sansBulle = !meilleure.choisie && champ.stations.some((x) => x.choisie);
    const quand = periodeTitre({ debut: champ.instants[0], fin: champ.instants[n] });
    titre = mesure < 0.15 ? `[Pas de pluie] ${quand}` : `Jusqu’à [${textePluie(mesure)} mm] de pluie ${sansBulle ? `${ou} ` : ''}${quand}`;
    sousTitre = `Pluie tombée ${periode}${mesure >= 0.15 ? ` · ${textePluie(mesure)} mm ${ou}` : ''}`;
    source = `● pluie mesurée par la station. ${sourceModele} ; couleurs estimées entre les stations par Alertes-Météo`;
  } else if (champ.grandeur === 'orages') {
    const eau = maximum(champ.cumuls[n]);
    const { niveau, quand } = bilanOrages(champ);
    titre =
      niveau >= 1
        ? `Risque d’orage [${NOMS_ORAGE[niveau]}]${eau >= 1 ? ` et jusqu’à [${eau} mm] de pluie` : ''}`
        : eau >= 1
          ? `Pas d’orage notable, jusqu’à [${eau} mm] de pluie`
          : '[Temps sec]';
    sousTitre = `Précipitations cumulées ${periode}${quand ? ` · orages surtout ${quand}` : ''}${max >= 1 ? ` · ${max} mm ${ou}` : ''}`;
    source = `⚡ orage prévu à l’heure affichée · hachures : risque d’orage (jaune faible, orange modéré, rouge fort, violet sévère). ● cumul prévu dans la ville. ${sourceModele}, calcul Alertes-Météo`;
  } else if (zone.plaine && champ.grandeur === 'neige') {
    titre =
      enPlaine >= 1
        ? `Jusqu’à [${neigeTitre(enPlaine)}] de neige${tombee} en plaine`
        : montagne >= 1 && des != null
          ? `Neige [${neigeDes}] et jusqu’à [${neigeTitre(montagne)}] en montagne`
          : 'Pas de neige notable';
    sousTitre = `Neige fraîche ${obs ? 'tombée' : 'cumulée'} ${periode}${enPlaine >= 1 && villePlaine ? ` · ${enPlaine} cm ${villePlaine.a ?? aLieu(villePlaine.nom)}` : ''}${enPlaine >= 1 && des != null && des > 100 ? ` · neige ${neigeDes}` : ''}${enPlaine >= 1 && montagne > enPlaine ? ` · jusqu’à ${neigeTitre(montagne)} en montagne` : ''}`;
    source = `● neige ${obs ? 'tombée' : 'prévue'} dans la ville. ${sourceModele}, neige calculée selon l'altitude par Alertes-Météo · 1 mm d'eau = 1 cm`;
  } else if (zone.plaine && champ.grandeur === 'pluie-neige') {
    const pluie = maximum(champ.pluies?.[n]);
    titre =
      enPlaine >= 1
        ? pluie >= 1
          ? `Jusqu’à [${pluie} mm] de pluie et [${neigeTitre(enPlaine)}] de neige en plaine`
          : `Jusqu’à [${neigeTitre(enPlaine)}] de neige en plaine`
        : montagne >= 1 && des != null
          ? pluie >= 1
            ? `Jusqu’à [${pluie} mm] de pluie, neige [${neigeDes}]`
            : `Neige [${neigeDes}]`
          : pluie >= 1
            ? `Jusqu’à [${pluie} mm] de pluie, pas de neige notable`
            : '[Temps sec]';
    sousTitre = `Pluie et neige ${obs ? 'tombées' : 'cumulées'} ${periode}${enPlaine >= 1 && villePlaine ? ` · ${enPlaine} cm de neige ${villePlaine.a ?? aLieu(villePlaine.nom)}` : ''}${montagne >= 1 ? ` · jusqu’à ${neigeTitre(montagne)} en montagne` : ''}`;
    source = `● cumul ${obs ? 'tombé' : 'prévu'} dans la ville (goutte : pluie, flocon : neige). Turquoise : pluie ; bleu à violet : neige. ${sourceModele}, neige calculée selon l'altitude par Alertes-Météo · 1 mm d'eau = 1 cm`;
  } else if (champ.grandeur === 'total') {
    const eau = maximum(champ.cumuls[n]);
    titre = eau >= 1 ? `Jusqu’à [${eau} mm] de précipitations${obs ? ' tombées' : ''}` : '[Temps sec]';
    sousTitre = `Pluie et neige ${obs ? 'tombées' : 'cumulées'} ${periode}${max >= 1 ? ` · ${max} mm ${ou}` : ''}`;
    source = `● cumul ${obs ? 'tombé' : 'prévu'} dans la ville. ${sourceModele}, calcul Alertes-Météo. Pluie et neige comptées en eau : 1 mm ≈ 1 cm de neige fraîche`;
  } else if (champ.grandeur === 'pluie-neige') {
    const pluie = maximum(champ.pluies?.[n]);
    // Neige des bulles ; sans neige dans les bulles, celle de la carte (jamais « pas de neige » quand la carte en montre).
    const neige = max >= 1 ? max : montagne;
    titre =
      pluie >= 1 && neige >= 1
        ? `Jusqu’à [${pluie} mm] de pluie et [${neigeTitre(neige)}] de neige`
        : neige >= 1
          ? `Jusqu’à [${neigeTitre(neige)}] de neige${tombee} en altitude`
          : pluie >= 1
            ? `Jusqu’à [${pluie} mm] de pluie, pas de neige`
            : '[Temps sec]';
    sousTitre = `Pluie et neige ${obs ? 'tombées' : 'cumulées'} ${periode}${max >= 1 ? ` · ${max} cm de neige ${ou}` : ''}`;
    source = `${symboles} Turquoise : pluie ; bleu à violet : neige. ${sourceModele}, neige calculée selon l'altitude par Alertes-Météo · 1 mm d'eau = 1 cm`;
  } else {
    // Neige des bulles ; sans neige dans les bulles, celle de la carte.
    const neige = max >= 1 ? max : montagne;
    titre =
      neige >= 100
        ? `Plus de [1 m] de neige${tombee} en altitude`
        : neige >= 2
          ? `Jusqu’à [${neige} cm] de neige${tombee} en altitude`
          : neige >= 1
            ? `Quelques [centimètres] de neige${tombee} en altitude`
            : 'Pas de neige notable';
    const cumulee = obs ? 'tombée' : 'cumulée';
    sousTitre = max >= 1 ? `Neige fraîche ${cumulee} ${periode} · ${max} cm ${ou}` : `Neige fraîche ${cumulee} ${periode}`;
    source = `${symboles} ${sourceModele}, neige calculée selon l'altitude par Alertes-Météo · 1 mm d'eau = 1 cm`;
  }
  return { titre: typographieFr(`${zone.titre} : ${titre}`), sousTitre: typographieFr(sousTitre), source: typographieFr(source) };
}
