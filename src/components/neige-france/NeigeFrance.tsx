'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { chargerNeige, dateDuJour, depuisLambert2e, derniereNeige, DIX_ANS, jourDeLaDate, moyennesHivers, PAS_HM, SURFACE_FRANCE, versLambert2e, type DonneesNeige } from '@/lib/neige-france/donnees';
import { encoderMp4Anime, telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import { HABILLAGES } from '@/lib/carte-meteo/affiche-style';
import SelecteurZone from '@/components/carte-meteo/SelecteurZone';
import { surfaceZone, VALEUR_MEDITERRANEE, villesDeLaZone, zoneNeige, type Ville, type ZoneNeige } from '@/lib/neige-france/zones';
import ChoixMusique, { useMusique } from '@/components/carte-meteo/ChoixMusique';

/**
 * « La neige en France » : chaque maille de 8 km garde la date de sa dernière neige (au moins 1 cm au sol dans la journée, ou une chute d'environ 2 cm), jour après jour depuis 1958,
 * d'après la réanalyse SIM2 de Météo-France. Blanc : neige ce jour-là ; du bleu glacé au gris : dernière neige de plus en plus ancienne ;
 * ambre : aucune neige depuis dix ans. Sous la carte, la surface enneigée du pays, jour par jour et en moyenne de chaque hiver.
 * Tout est dessiné sur un canevas : l'aperçu, l'image et la vidéo sont la même chose.
 */

const FORMATS = [
  { id: 'carre', nom: 'Carré', L: 1080, H: 1080 },
  { id: 'portrait', nom: 'Portrait', L: 1080, H: 1350 },
  { id: 'tiktok', nom: 'TikTok / Reels', L: 1080, H: 1920 },
  { id: 'paysage', nom: 'Paysage', L: 1920, H: 1080 },
] as const;
type IdFormat = (typeof FORMATS)[number]['id'];

const VITESSES = [
  { jours: 30, nom: '1 mois par seconde' },
  { jours: 91, nom: '3 mois par seconde' },
  { jours: 182, nom: '6 mois par seconde' },
  { jours: 365, nom: '1 an par seconde' },
  { jours: 730, nom: '2 ans par seconde' },
];

const POLICE_TITRE = "'Montserrat Meteo', 'Inter Meteo', 'Segoe UI', Arial, sans-serif";
const POLICE = "'Inter Meteo', 'Segoe UI', Arial, sans-serif";
/** Fond « Bleu nuit (ancien) » des cartes d'observations. */
const HAB = HABILLAGES.marine;
const BLANC = [255, 255, 255];
const AMBRE = [227, 168, 87];
/** Du bleu glacé (neige récente) au gris ardoise (il y a dix ans). */
const RAMPE: [number, number[]][] = [
  [0, [214, 232, 250]],
  [0.15, [178, 202, 228]],
  [0.5, [128, 146, 172]],
  [1, [78, 90, 110]],
];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

function couleurAge(f: number): number[] {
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
const rgb = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`;
const milliers = (v: number) => Math.round(v).toLocaleString('fr-FR').replace(/ | /g, ' ');
/** Surface arrondie comme on la dit : 483 000 km², 13 500 km², 1 100 km². */
function surfaceArrondie(v: number) {
  if (v > 0 && v < 10) return v.toFixed(1).replace('.', ',');
  const pas = v >= 100_000 ? 1000 : v >= 10_000 ? 500 : v >= 1000 ? 100 : v >= 100 ? 10 : 1;
  return milliers(Math.round(v / pas) * pas);
}
const pourcent = (v: number) => (v === 0 ? '0' : v < 10 ? v.toFixed(1).replace('.', ',') : String(Math.round(v)));

interface Cadre {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Mise {
  u: number;
  carte: Cadre;
  titre: { x: number; y: number };
  panneau: { x: number; y: number; aligne: CanvasTextAlign };
  legende: { x: number; y: number };
  graphe: Cadre;
  pied: { x: number; y: number };
}

/** Mise en page de chaque format (TikTok : dans les zones que l'application ne recouvre pas). */
function miseEnPage(id: IdFormat, zone: boolean, allongee = false): Mise {
  if (zone) {
    // Un département ou une région remplit son cadre : rien ne se pose sur la carte, contrairement à la France entourée de mer.
    if (id === 'carre' && allongee) return { u: 1, titre: { x: 50, y: 36 }, panneau: { x: 50, y: 156, aligne: 'left' }, carte: { x: 50, y: 432, w: 980, h: 396 }, legende: { x: 650, y: 210 }, graphe: { x: 90, y: 880, w: 920, h: 104 }, pied: { x: 50, y: 1056 } };
    if (id === 'carre') return { u: 1, titre: { x: 50, y: 44 }, panneau: { x: 50, y: 190, aligne: 'left' }, carte: { x: 400, y: 172, w: 640, h: 650 }, legende: { x: 50, y: 610 }, graphe: { x: 90, y: 880, w: 920, h: 104 }, pied: { x: 50, y: 1056 } };
    if (id === 'portrait') return { u: 1, titre: { x: 56, y: 50 }, panneau: { x: 56, y: 186, aligne: 'left' }, carte: { x: 50, y: 450, w: 980, h: 585 }, legende: { x: 640, y: 240 }, graphe: { x: 96, y: 1096, w: 924, h: 134 }, pied: { x: 56, y: 1318 } };
    if (id === 'tiktok') return { ...miseEnPage(id, false), carte: { x: 56, y: 585, w: 850, h: 660 } };
  }
  switch (id) {
    case 'portrait':
      return { u: 1, titre: { x: 56, y: 64 }, panneau: { x: 1024, y: 64, aligne: 'right' }, carte: { x: 112, y: 240, w: 960, h: 790 }, legende: { x: 30, y: 872 }, graphe: { x: 80, y: 1090, w: 940, h: 140 }, pied: { x: 56, y: 1318 } };
    case 'tiktok':
      return { u: 1, titre: { x: 56, y: 190 }, panneau: { x: 56, y: 330, aligne: 'left' }, carte: { x: 30, y: 545, w: 900, h: 715 }, legende: { x: 630, y: 360 }, graphe: { x: 100, y: 1300, w: 810, h: 120 }, pied: { x: 56, y: 1500 } };
    case 'paysage':
      return { u: 1, titre: { x: 1180, y: 80 }, panneau: { x: 1180, y: 250, aligne: 'left' }, carte: { x: 40, y: 30, w: 1100, h: 1020 }, legende: { x: 1180, y: 560 }, graphe: { x: 1200, y: 800, w: 680, h: 160 }, pied: { x: 1180, y: 1030 } };
    default:
      return { u: 1, titre: { x: 50, y: 60 }, panneau: { x: 1030, y: 60, aligne: 'right' }, carte: { x: 148, y: 200, w: 860, h: 640 }, legende: { x: 30, y: 584 }, graphe: { x: 80, y: 880, w: 920, h: 104 }, pied: { x: 50, y: 1056 } };
  }
}

interface Relief {
  x0: number;
  y0: number;
  largeur: number;
  hauteur: number;
  /** Pixels du relief par « pixel monde » du zoom 7 (environ 900 m). */
  ppm: number;
  /** Altitude (m) de chaque pixel. */
  alt: Float32Array;
}
interface Geo {
  /** Anneaux (longitude, latitude) des départements. */
  deps: { code: string; anneaux: number[][] }[];
  terres: number[][];
  frontieres: number[][];
  relief: Relief;
}

const json = async (u: string) => {
  const r = await fetch(u);
  if (!r.ok) throw new Error(u);
  return r.json();
};

async function chargerRelief(nom: string): Promise<Relief> {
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
function estAllongee(geo: Geo, codes: string[]): boolean {
  const pts = geo.deps.filter((d) => codes.includes(d.code)).flatMap((d) => d.anneaux.flatMap((a) => a.flatMap((_, i) => (i % 2 ? [] : [versLambert2e(a[i], a[i + 1])]))));
  const etendue = (q: 0 | 1) => pts.reduce((m, p) => Math.max(m, p[q]), -Infinity) - pts.reduce((m, p) => Math.min(m, p[q]), Infinity);
  return etendue(0) > 1.6 * etendue(1);
}

/** Relief le plus fin qui couvre la zone : 220 m dans les Pyrénées et les Alpes, 450 m ailleurs. */
function reliefDeLaZone(geo: Geo, codes: string[]): string {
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
function partsZone(d: DonneesNeige, geo: Geo, codes: string[]): Float32Array {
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

async function chargerGeo(): Promise<Geo> {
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
function altitude(r: Relief, lon: number, lat: number, dx = 0, dy = 0): number {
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
function noyau(t: number): number {
  const x = Math.abs(t);
  if (x < 1) return (7 * x ** 3 - 12 * x ** 2 + 16 / 3) / 6;
  if (x < 2) return ((-7 / 3) * x ** 3 + 12 * x ** 2 - 20 * x + 32 / 3) / 6;
  return 0;
}

/** Tout ce qui ne change pas d'une image à l'autre pour une mise en page : projection, contours, relief, poids d'interpolation. */
interface Fixe {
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
  /** Pixels de la France, ombrage du relief et décalage de seuil selon l'altitude. */
  idx: Int32Array;
  ombre: Float32Array;
  decalage: Float32Array;
  /** Taille d'une maille en pixels réels. */
  taille: number;
  champs: { neige: Float32Array; ambre: Float32Array; age: Float32Array };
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
interface Vue {
  zone: ZoneNeige;
  relief: Relief;
  villes: Ville[];
  /** Part de chaque maille dans la zone, et leur somme. */
  parts: Float32Array;
  total: number;
}

function preparerFixe(d: DonneesNeige, m: Mise, geo: Geo, L: number, H: number, k: number, vue: Vue | null): Fixe {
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
  cf.fillStyle = HAB.mer;
  cf.fillRect(0, 0, fond.width, fond.height);
  cf.fillStyle = HAB.terres;
  cf.fill(tracer(geo.terres, true));
  cf.strokeStyle = HAB.frontieres;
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
    return { base, w };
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
    colBase: col.base, colPoids: col.w, ligBase: lig.base, ligPoids: lig.w,
    idx, ombre, decalage, taille,
    champs: { neige: new Float32Array(gw * gh), ambre: new Float32Array(gw * gh), age: new Float32Array(gw * gh) },
    temp: new Float32Array(gh * zw * 3),
    image: calque.getContext('2d')!.createImageData(zw, zh),
    fond, traits, masque, calque, villes: vue ? placerVilles(vue.villes, m, (lo, la) => { const [x, y] = versLambert2e(lo, la); return [(ox + x * echelle) / k, (oy - y * echelle) / k]; }) : [],
  };
}

interface VillePlacee {
  nom: string;
  x: number;
  y: number;
  tx: number;
  ty: number;
}
const POLICE_VILLE = `600 19px ${POLICE}`;

/** Place les noms des villes dans le cadre de la carte, sans chevauchement : une ville qui ne tient pas est laissée de côté. */
function placerVilles(villes: Ville[], m: Mise, vers: (lon: number, lat: number) => [number, number]): VillePlacee[] {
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
const PALETTE = Array.from({ length: 256 }, (_, i) => couleurAge(i / 255));

/** Peint la carte : champs lissés entre les mailles, limites nettes, relief ombré. */
function peindreCarte(f: Fixe) {
  const { gw, gh, zw, champs, temp, colBase, colPoids, ligBase, ligPoids } = f;
  for (const c of [champs.neige, champs.ambre, champs.age]) for (let p = 0; p < gw * gh; p++) if (f.voisin[p] >= 0) c[p] = c[f.voisin[p]];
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
    const c = PALETTE[Math.max(0, Math.min(255, Math.round(age * 255)))];
    const d = f.decalage[o];
    const fa = Math.max(0, Math.min(1, (ambre - 0.5 - d) * raideur + 0.5));
    const fn = Math.max(0, Math.min(1, (neige - 0.5 + d) * raideur + 0.5));
    const s = f.ombre[o];
    for (let q = 0; q < 3; q++) {
      let v = c[q] + (AMBRE[q] - c[q]) * fa;
      v += (BLANC[q] - v) * fn;
      px[p * 4 + q] = v * s;
    }
    px[p * 4 + 3] = 255;
  }
  const cc = f.calque.getContext('2d')!;
  cc.globalCompositeOperation = 'source-over';
  cc.putImageData(f.image, 0, 0);
  cc.globalCompositeOperation = 'destination-in';
  cc.drawImage(f.masque, 0, 0);
  cc.globalCompositeOperation = 'source-over';
  cc.drawImage(f.traits, 0, 0);
}

/** Graphique de la surface enneigée (fond fixe) : courbe jour par jour et barres de la moyenne de chaque hiver. */
function preparerGraphe(d: DonneesNeige, m: Mise, hivers: ReturnType<typeof moyennesHivers>, debutVue: number, k: number, vue: Vue | null) {
  const g = m.graphe;
  const c = document.createElement('canvas');
  c.width = Math.ceil(g.x + g.w + 10) * k;
  c.height = Math.ceil(g.y + g.h + 40) * k;
  const ctx = c.getContext('2d')!;
  ctx.scale(k, k);
  // France : milliers de km². Zone : part du territoire, sur une échelle qui s'arrête juste au-dessus de son record.
  const cent = vue ? vue.total * 64 : 0;
  let max = 0;
  if (vue) for (const v of d.surface) if (v > max) max = v;
  const plafond = [0.1, 0.2, 0.5, 1].find((p) => max <= p * cent * 1.0001) ?? 1;
  const vmax = vue ? cent * plafond : 500_000;
  const xj = (j: number) => g.x + ((j - debutVue) / (d.nbJours - 1 - debutVue)) * g.w;
  const yv = (v: number) => g.y + g.h - (Math.min(v, vmax) / vmax) * g.h;
  ctx.font = `500 18px ${POLICE}`;
  ctx.fillStyle = 'rgba(220,230,245,0.75)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const n of [0, 1, 2, 3, 4, 5]) {
    const v = (n / 5) * vmax;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(g.x, yv(v));
    ctx.lineTo(g.x + g.w, yv(v));
    ctx.stroke();
    if (vue ? n === 0 || n === 5 : n % 2 === 0) ctx.fillText(vue ? `${Math.round(n * 20 * plafond)} %` : String(v / 1000), g.x - 8, yv(v));
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const a0 = dateDuJour(d, debutVue).getUTCFullYear();
  const a1 = dateDuJour(d, d.nbJours - 1).getUTCFullYear();
  for (let a = Math.ceil(a0 / 10) * 10; a <= a1; a += 10) {
    const j = jourDeLaDate(d, `${a}-01-01`);
    if (j > debutVue) ctx.fillText(String(a), xj(j), g.y + g.h + 8);
  }
  for (const h of hivers) {
    if (h.fin < debutVue) continue;
    ctx.fillStyle = 'rgba(96,165,250,0.55)';
    const x0 = xj(Math.max(h.debut, debutVue));
    ctx.fillRect(x0, yv(h.moyenne), xj(h.fin) - x0 - 1, g.y + g.h - yv(h.moyenne));
  }
  ctx.strokeStyle = 'rgba(235,242,252,0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let j = debutVue; j < d.nbJours; j++) {
    if (Number.isNaN(d.surface[j])) continue;
    const x = xj(j);
    if (j === debutVue) ctx.moveTo(x, yv(d.surface[j]));
    else ctx.lineTo(x, yv(d.surface[j]));
  }
  ctx.stroke();
  return { image: c, xj, yv };
}

interface Rendu {
  d: DonneesNeige;
  m: Mise;
  fixe: Fixe;
  graphe: ReturnType<typeof preparerGraphe>;
  L: number;
  H: number;
  /** Pixels réels par pixel de la mise en page (2 : image haute définition). */
  k: number;
  vue: Vue | null;
}

/** Dessine l'image du jour `n` (état des dernières neiges fourni). Renvoie la part des mailles sans neige depuis dix ans. */
function dessiner(ctx: CanvasRenderingContext2D, r: Rendu, n: number, dernier: Int32Array) {
  const { d, m, fixe, L, k, vue } = r;
  // Une valeur par maille : neige ce jour-là, sans neige depuis dix ans, ancienneté de la dernière neige (0 à 1).
  let sansNeige = 0;
  for (let i = 0; i < d.x.length; i++) {
    const age = n - dernier[i];
    const p = fixe.pix[i];
    const vieux = age > DIX_ANS;
    // Avant 1968, moins de dix ans de recul : « aucune neige depuis dix ans » ne peut pas encore se dire.
    const sans = vieux && n >= DIX_ANS;
    if (sans) sansNeige += vue ? vue.parts[i] : 1;
    fixe.champs.neige[p] = age === 0 ? 1 : 0;
    fixe.champs.ambre[p] = sans ? 1 : 0;
    fixe.champs.age[p] = vieux ? 1 : age / DIX_ANS;
  }
  peindreCarte(fixe);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(fixe.fond, 0, 0);
  ctx.drawImage(fixe.calque, fixe.zx, fixe.zy);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  if (fixe.villes.length) {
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

  // Titre.
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  const lignes = !vue ? ['La neige en France'] : L > 1080 ? ['La neige', vue.zone.lieu] : [`La neige ${vue.zone.lieu}`];
  let corps = 64;
  ctx.font = `900 ${corps}px ${POLICE_TITRE}`;
  // Un titre long rapetisse pour tenir (TikTok : à gauche des boutons de l'application).
  const place = (r.H > 1500 ? 900 : L - 40) - m.titre.x;
  if (vue) corps = Math.floor(Math.min(64, (64 * place) / Math.max(...lignes.map((l) => ctx.measureText(l).width))));
  ctx.font = `900 ${corps}px ${POLICE_TITRE}`;
  // Deux lignes (paysage) : la première remonte, le sous-titre reste à sa place.
  lignes.forEach((l, i) => ctx.fillText(l, m.titre.x, m.titre.y + 52 - (lignes.length - 1 - i) * (corps + 6)));
  ctx.font = `500 26px ${POLICE}`;
  ctx.fillStyle = 'rgba(225,235,248,0.85)';
  ctx.fillText('La dernière neige de chaque lieu, jour après jour', m.titre.x, m.titre.y + 94);

  // Panneau : année, date, surface enneigée.
  const date = dateDuJour(d, n);
  const surface = d.surface[n];
  const pa = m.panneau;
  ctx.textAlign = pa.aligne;
  ctx.fillStyle = '#7cc4ff';
  ctx.font = `900 112px ${POLICE_TITRE}`;
  ctx.fillText(String(date.getUTCFullYear()), pa.x, pa.y + 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 32px ${POLICE}`;
  const jourMois = `${date.getUTCDate() === 1 ? '1er' : date.getUTCDate()} ${MOIS[date.getUTCMonth()]}`;
  ctx.fillText(jourMois, pa.x, pa.y + 138);
  ctx.font = `800 46px ${POLICE}`;
  ctx.fillText(Number.isNaN(surface) ? '–' : `${surfaceArrondie(surface)} km²`, pa.x, pa.y + 196);
  ctx.font = `600 20px ${POLICE}`;
  ctx.fillStyle = 'rgba(225,235,248,0.85)';
  const partSurface = pourcent((surface / (vue ? vue.total * 64 : SURFACE_FRANCE)) * 100);
  if (Number.isNaN(surface)) ctx.fillText('', pa.x, pa.y + 226);
  else if (vue) {
    ctx.fillText('SOUS LA NEIGE, SOIT', pa.x, pa.y + 226);
    ctx.fillText(`${partSurface} % ${vue.zone.de.toUpperCase()}`, pa.x, pa.y + 252);
  } else ctx.fillText(`ENNEIGÉS · ${partSurface} % DE LA FRANCE`, pa.x, pa.y + 226);
  const partSans = (sansNeige / (vue ? vue.total : d.x.length)) * 100;

  // Légende.
  const lg = m.legende;
  ctx.textAlign = 'left';
  ctx.font = `600 21px ${POLICE}`;
  const pastille = (y: number, c: number[], texte: string) => {
    ctx.fillStyle = rgb(c);
    ctx.beginPath();
    ctx.roundRect(lg.x, y - 16, 24, 22, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(texte, lg.x + 34, y + 1);
  };
  pastille(lg.y, BLANC, 'Neige ce jour-là');
  pastille(lg.y + 34, AMBRE, 'Pas de neige depuis 10 ans');
  if (n >= DIX_ANS) {
    ctx.fillStyle = 'rgb(240,190,120)';
    ctx.fillText(`${pourcent(partSans)} % ${vue ? vue.zone.de : 'du pays'}`, lg.x + 34, lg.y + 62);
    ctx.fillStyle = '#ffffff';
  }
  ctx.fillText('Dernière neige il y a…', lg.x, lg.y + 106);
  const lr = 300;
  const grad = ctx.createLinearGradient(lg.x, 0, lg.x + lr, 0);
  RAMPE.forEach(([f, c]) => grad.addColorStop(f, rgb(c)));
  ctx.fillStyle = grad;
  ctx.fillRect(lg.x, lg.y + 118, lr, 16);
  ctx.font = `500 18px ${POLICE}`;
  ctx.fillStyle = 'rgba(225,235,248,0.9)';
  ctx.fillText('récente', lg.x, lg.y + 156);
  ctx.textAlign = 'center';
  ctx.fillText('5 ans', lg.x + lr / 2, lg.y + 156);
  ctx.textAlign = 'right';
  ctx.fillText('10 ans', lg.x + lr, lg.y + 156);

  // Graphique : dévoilé jusqu'au jour affiché.
  const g = m.graphe;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 22px ${POLICE}`;
  ctx.fillText('SURFACE ENNEIGÉE', g.x - 50, g.y - 16);
  const lt = ctx.measureText('SURFACE ENNEIGÉE  ').width;
  ctx.font = `500 18px ${POLICE}`;
  ctx.fillStyle = 'rgba(225,235,248,0.8)';
  const unite = vue ? `en % ${vue.zone.de}` : 'milliers de km²';
  const sousTitre = `${unite} · barres : moyenne de chaque hiver (sept. à août)`;
  // Trop long pour la ligne (paysage) : l'unité seule, à côté du titre.
  ctx.fillText(g.x - 50 + lt + ctx.measureText(sousTitre).width > L - 20 ? `${unite} · barres : moyenne de l’hiver` : sousTitre, g.x - 50 + lt, g.y - 16);
  const xc = r.graphe.xj(n);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, g.y - 12, xc + 1, g.h + 58);
  ctx.rect(0, g.y + g.h + 3, L, 47);
  ctx.clip();
  ctx.drawImage(r.graphe.image, 0, 0, r.graphe.image.width / k, r.graphe.image.height / k);
  ctx.restore();
  if (!Number.isNaN(surface)) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(xc, r.graphe.yv(surface), 6, 0, 2 * Math.PI);
    ctx.fill();
  }

  // Source.
  ctx.font = `500 16px ${POLICE}`;
  ctx.fillStyle = 'rgba(210,222,240,0.7)';
  ctx.textAlign = 'left';
  const pied = 'Données : Météo-France, réanalyse SIM2 (Safran-Isba), maille 8 km, Licence Ouverte · Neige : au moins 1 cm au sol dans la journée, ou chute d’environ 2 cm · alertes-meteo.com';
  const largeurPied = r.L - m.pied.x - 30;
  if (ctx.measureText(pied).width > largeurPied) {
    ctx.fillText('Données : Météo-France, réanalyse SIM2 (Safran-Isba), maille 8 km, Licence Ouverte', m.pied.x, m.pied.y - 20);
    ctx.fillText('Neige : au moins 1 cm au sol dans la journée, ou chute d’environ 2 cm · alertes-meteo.com', m.pied.x, m.pied.y);
  } else ctx.fillText(pied, m.pied.x, m.pied.y);
  return partSans;
}

export default function NeigeFrance() {
  const [toutes, setToutes] = useState<DonneesNeige | null>(null);
  const [zoneId, setZoneId] = useState('france');
  const [decor, setDecor] = useState<{ id: string; relief: Relief; villes: Ville[] } | null>(null);
  const [progres, setProgres] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [geo, setGeo] = useState<Geo | null>(null);
  const [jour, setJour] = useState(0);
  const [lecture, setLecture] = useState(false);
  const [vitesse, setVitesse] = useState(365);
  const [formatId, setFormatId] = useState<IdFormat>('carre');
  const [debutVideo, setDebutVideo] = useState('1968-09-01');
  const [finVideo, setFinVideo] = useState('');
  const [export_, setExport] = useState<string | null>(null);
  const musique = useMusique();
  const toile = useRef<HTMLCanvasElement>(null);
  const etat = useRef<{ jour: number; dernier: Int32Array } | null>(null);

  useEffect(() => {
    chargerNeige(setProgres)
      .then((x) => {
        setToutes(x);
        setJour(x.nbJours - 1);
        setFinVideo(dateDuJour(x, x.nbJours - 1).toISOString().slice(0, 10));
      })
      .catch((e: Error) => setErreur(e.message));
    chargerGeo()
      .then(setGeo)
      .catch(() => setErreur('Contours indisponibles.'));
  }, []);

  const format = FORMATS.find((f) => f.id === formatId)!;
  const m = useMemo(() => {
    const zone = zoneNeige(zoneId);
    return miseEnPage(formatId, !!zone, !!zone && !!geo && estAllongee(geo, zone.codes));
  }, [formatId, zoneId, geo]);
  // Zone : relief fin et villes repères, chargés à la demande.
  useEffect(() => {
    const zone = zoneNeige(zoneId);
    if (!zone || !geo) return;
    let actif = true;
    Promise.all([chargerRelief(reliefDeLaZone(geo, zone.codes)).catch(() => geo.relief), villesDeLaZone(zone.codes).catch(() => [])]).then(([relief, villes]) => {
      if (actif) setDecor({ id: zoneId, relief, villes });
    });
    return () => {
      actif = false;
    };
  }, [zoneId, geo]);
  // Données de la zone : les mêmes mailles, avec la surface enneigée de la zone à la place de celle du pays.
  const calcul = useMemo(() => {
    const zone = zoneNeige(zoneId);
    if (!zone || !toutes || !geo) return null;
    const parts = partsZone(toutes, geo, zone.codes);
    return { zone, parts, total: parts.reduce((a, b) => a + b, 0), d: { ...toutes, surface: surfaceZone(toutes, parts) } as DonneesNeige };
  }, [zoneId, toutes, geo]);
  const d = calcul?.d ?? toutes;
  const vue = useMemo<Vue | null>(() => (calcul && decor?.id === zoneId ? { zone: calcul.zone, parts: calcul.parts, total: calcul.total, relief: decor.relief, villes: decor.villes } : null), [calcul, decor, zoneId]);
  const attente = !!calcul && !vue;
  const zone = calcul?.zone ?? null;
  const aireZone = calcul ? calcul.total * 64 : SURFACE_FRANCE;
  const hivers = useMemo(() => (d ? moyennesHivers(d) : []), [d]);
  const minJour = 0;
  // Double définition à l'arrêt et pour l'image ; taille simple pendant la lecture, pour rester fluide.
  const k = lecture ? 1 : 2;
  const fabriquer = useMemo(() => {
    const faits = new Map<number, Rendu>();
    return (kk: number): Rendu | null => {
      if (!d || !geo || attente) return null;
      let r = faits.get(kk);
      if (!r) {
        r = { d, m, fixe: preparerFixe(d, m, geo, format.L, format.H, kk, vue), graphe: preparerGraphe(d, m, hivers, minJour, kk, vue), L: format.L, H: format.H, k: kk, vue };
        faits.set(kk, r);
      }
      return r;
    };
  }, [d, geo, m, hivers, minJour, format.L, format.H, vue, attente]);

  // Statistiques de la page : record, moyennes des dix premiers et des dix derniers hivers, tendance par décennie.
  const stats = useMemo(() => {
    if (!d || !hivers.length) return null;
    let rec = 0;
    // Une petite zone peut être couverte en entier plusieurs fois : le record montré est le plus récent.
    for (let j = 1; j < d.nbJours; j++) if (d.surface[j] >= (d.surface[rec] || 0)) rec = j;
    let fois = 0;
    for (const v of d.surface) if (v === d.surface[rec]) fois++;
    const complets = hivers.filter((h) => h.fin - h.debut >= 360 && h.annee >= 1968);
    const moy = (l: typeof complets) => l.reduce((s, h) => s + h.moyenne, 0) / l.length;
    const premiers = complets.slice(0, 10);
    const derniers = complets.slice(-10);
    // Pente (moindres carrés) de la moyenne d'hiver, rapportée à la moyenne : % par décennie.
    const xm = complets.reduce((s, h) => s + h.annee, 0) / complets.length;
    const ym = moy(complets);
    const pente = complets.reduce((s, h) => s + (h.annee - xm) * (h.moyenne - ym), 0) / complets.reduce((s, h) => s + (h.annee - xm) ** 2, 0);
    return { rec, fois, premiers, derniers, mp: moy(premiers), md: moy(derniers), parDecennie: ((pente * 10) / ym) * 100 };
  }, [d, hivers]);

  // Image affichée : recalculée à chaque jour (avance d'un pas si possible).
  useEffect(() => {
    const c = toile.current;
    const rendu = fabriquer(k);
    if (!c || !rendu) return;
    if (c.width !== rendu.L * k || c.height !== rendu.H * k) {
      c.width = rendu.L * k;
      c.height = rendu.H * k;
    }
    const n = Math.max(minJour, jour);
    etat.current = derniereNeige(rendu.d, n, etat.current ?? undefined);
    dessiner(c.getContext('2d')!, rendu, n, etat.current.dernier);
  }, [fabriquer, k, jour, minJour]);

  // Lecture : `vitesse` jours par seconde.
  useEffect(() => {
    if (!lecture || !d) return;
    let id = 0;
    let avant = performance.now();
    let reste = 0;
    const pas = (t: number) => {
      reste += ((t - avant) / 1000) * vitesse;
      avant = t;
      const k = Math.floor(reste);
      if (k > 0) {
        reste -= k;
        setJour((j) => {
          const s = Math.min(d.nbJours - 1, j + k);
          if (s >= d.nbJours - 1) setLecture(false);
          return s;
        });
      }
      id = requestAnimationFrame(pas);
    };
    id = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(id);
  }, [lecture, vitesse, d]);

  const nomFichier = (ext: string) => `neige-${zone?.id ?? 'france'}-${d ? dateDuJour(d, jour).toISOString().slice(0, 10) : ''}-${formatId}.${ext}`;

  async function exporterImage() {
    const c = toile.current;
    if (!c) return;
    if (lecture) {
      setExport('Mettez la lecture en pause pour enregistrer l’image.');
      return;
    }
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    if (blob) telechargerBlob(blob, nomFichier('png'));
  }

  async function exporterVideo() {
    const rendu = fabriquer(1);
    if (!rendu || !d) return;
    setLecture(false);
    const j0 = Math.max(minJour, jourDeLaDate(d, debutVideo));
    const j1 = Math.min(d.nbJours - 1, jourDeLaDate(d, finVideo || '9999-12-31'));
    if (!(j1 > j0)) {
      setExport('La fin de la vidéo doit venir après son début.');
      return;
    }
    // Une seconde d'arrêt sur la première image et trois sur la dernière.
    const duree = 1 + (j1 - j0) / vitesse + 3;
    let e = derniereNeige(d, j0);
    try {
      setExport('Création de la vidéo…');
      const blob = await encoderMp4Anime(
        duree,
        rendu.L,
        rendu.H,
        (ctx, t) => {
          const n = Math.min(j1, j0 + Math.max(0, Math.round((t - 1) * vitesse)));
          e = derniereNeige(d, n, e);
          dessiner(ctx, rendu, n, e.dernier);
        },
        { musique: musique.musique, fonduNoir: 0.8, progres: (p) => setExport(`Encodage de la vidéo… ${Math.round(p * 100)} %`) },
      );
      telechargerBlob(blob, `neige-${zone?.id ?? 'france'}-${debutVideo}-${finVideo}-${formatId}.mp4`);
      setExport(null);
    } catch (err) {
      setExport(err instanceof Error ? err.message : "La vidéo n'a pas pu être créée.");
    }
  }

  const bouton = (actif: boolean) => `rounded-full border px-3 py-1 text-[13px] font-semibold ${actif ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-bg hover:border-[#e00020]'}`;
  const champ = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
  const iso = (n: number) => (d ? dateDuJour(d, n).toISOString().slice(0, 10) : '');
  const dateLongue = (n: number) => (d ? new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(dateDuJour(d, n)) : '');
  const largeurApercu = Math.min(900, format.L);

  if (erreur) return <p role="alert" className="text-sm text-danger">{erreur}</p>;
  if (!d || !geo) return <p className="text-sm text-muted">Chargement de 69 ans de neige… {Math.round(progres * 100)} %</p>;

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-end gap-3">
          <SelecteurZone valeur={zoneId} onChange={setZoneId} />
          <button type="button" aria-pressed={zoneId === VALEUR_MEDITERRANEE} onClick={() => setZoneId(VALEUR_MEDITERRANEE)} className={bouton(zoneId === VALEUR_MEDITERRANEE)}>
            🌊 Pourtour méditerranéen
          </button>
          {attente && <span className="text-sm text-muted" aria-live="polite">Chargement de la zone…</span>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => { if (jour >= d.nbJours - 1) setJour(minJour); setLecture((l) => !l); }} className="rounded-lg bg-[#e00020] px-4 py-1.5 text-sm font-semibold text-white">
            {lecture ? '⏸ Pause' : '▶ Lecture'}
          </button>
          <label className="flex items-center gap-2 text-sm">
            Vitesse
            <select value={vitesse} onChange={(e) => setVitesse(Number(e.target.value))} className={champ}>
              {VITESSES.map((v) => (
                <option key={v.jours} value={v.jours}>{v.nom}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            Jour
            <input type="date" value={iso(Math.max(minJour, jour))} min={iso(minJour)} max={iso(d.nbJours - 1)} onChange={(e) => e.target.value && setJour(Math.max(minJour, Math.min(d.nbJours - 1, jourDeLaDate(d, e.target.value))))} className={champ} />
          </label>
          {stats && (
            <button type="button" onClick={() => { setLecture(false); setJour(stats.rec); }} className={bouton(jour === stats.rec)}>
              ❄️ {stats.fois > 1 ? `Couvert à ${pourcent((d.surface[stats.rec] / aireZone) * 100)} %` : 'Record'} : {dateLongue(stats.rec)}
            </button>
          )}
          <button type="button" onClick={() => { setLecture(false); setJour(d.nbJours - 1); }} className={bouton(jour === d.nbJours - 1)}>
            Dernier jour connu
          </button>
        </div>
        <input type="range" min={minJour} max={d.nbJours - 1} value={Math.max(minJour, jour)} onChange={(e) => { setLecture(false); setJour(Number(e.target.value)); }} aria-label="Jour affiché" className="w-full" />
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Format">
          <span className="mr-1 text-sm font-medium">Format</span>
          {FORMATS.map((f) => (
            <button key={f.id} type="button" aria-pressed={f.id === formatId} onClick={() => setFormatId(f.id)} className={bouton(f.id === formatId)}>
              {f.nom} <span className="opacity-70">{f.L}×{f.H}</span>
            </button>
          ))}
          <button type="button" onClick={exporterImage} className="ml-2 rounded-lg bg-[#e00020] px-3 py-1.5 text-sm font-semibold text-white">
            Image PNG haute définition ({format.L * 2}×{format.H * 2})
          </button>
        </div>
        <fieldset className="grid gap-2 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-semibold">🎬 Vidéo</legend>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2">
              Du
              <input type="date" value={debutVideo} min={iso(minJour)} max={iso(d.nbJours - 1)} onChange={(e) => setDebutVideo(e.target.value)} className={champ} />
            </label>
            <label className="flex items-center gap-2">
              au
              <input type="date" value={finVideo} min={iso(minJour)} max={iso(d.nbJours - 1)} onChange={(e) => setFinVideo(e.target.value)} className={champ} />
            </label>
            <span className="text-muted">
              {VITESSES.find((v) => v.jours === vitesse)?.nom} · durée : {Math.round(1 + Math.max(0, jourDeLaDate(d, finVideo || iso(d.nbJours - 1)) - jourDeLaDate(d, debutVideo)) / vitesse + 3)} s
            </span>
          </div>
          <ChoixMusique etat={musique} />
          <div>
            <button type="button" disabled={!!export_?.endsWith('…') || !!export_?.includes('%')} onClick={exporterVideo} className="rounded-lg bg-[#e00020] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
              🎞️ Créer la vidéo MP4 ({format.nom} {format.L}×{format.H})
            </button>
          </div>
          {export_ && <p className="text-sm text-muted" aria-live="polite">{export_}</p>}
        </fieldset>
      </div>

      <canvas ref={toile} style={{ width: largeurApercu, maxWidth: '100%', height: 'auto', borderRadius: 10, margin: '0 auto' }} aria-label={`Carte de la dernière neige ${zone?.lieu ?? 'en France'}`} />

      {stats && (
        <section className="prose-tool max-w-3xl text-sm">
          <h2>Ce que disent les chiffres</h2>
          <ul>
            <li>
              Record d’enneigement {zone ? `${zone.lieu} ` : 'de la série '}: <strong>{dateLongue(stats.rec)}</strong>, {surfaceArrondie(d.surface[stats.rec])} km² sous la neige, soit {pourcent((d.surface[stats.rec] / aireZone) * 100)} % {zone?.de ?? 'de la France'} {stats.fois > 1 ? `(atteint ${stats.fois} jours depuis 1958, le dernier à cette date)` : ''}.
            </li>
            <li>
              Surface enneigée moyenne des hivers {stats.premiers[0].annee}-{stats.premiers[stats.premiers.length - 1].annee + 1} : <strong>{surfaceArrondie(stats.mp)} km²</strong> par jour ; des hivers{' '}
              {stats.derniers[0].annee}-{stats.derniers[stats.derniers.length - 1].annee + 1} : <strong>{surfaceArrondie(stats.md)} km²</strong>, soit {stats.md < stats.mp ? '−' : '+'}
              {Math.abs(Math.round((stats.md / stats.mp - 1) * 100))} %.
            </li>
            <li>
              Tendance sur les hivers complets depuis 1968 : <strong>{stats.parDecennie < 0 ? '−' : '+'}{pourcent(Math.abs(stats.parDecennie))} % par décennie</strong> (droite des moindres carrés sur la moyenne de chaque hiver, rapportée à la moyenne de la série).
            </li>
          </ul>
          <p className="text-xs text-muted">Données mises à jour le {new Date(d.maj).toLocaleDateString('fr-FR')} ; dernier jour connu : {dateLongue(d.nbJours - 1)}.</p>
        </section>
      )}
    </div>
  );
}
