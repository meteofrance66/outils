import { MONDE_PX, type Vue } from './projection-france';

/**
 * Radar de pluie : mosaïque nationale de Météo-France (lame d'eau, 5 minutes) et extrapolation à une heure, publiées par alertes-meteo.com
 * (extension « carte radar »). Chaque image est un PNG transparent de 1200 × 800 pixels, en projection plate (latitude et longitude régulières)
 * sur `render.bounds` ; les couleurs sont celles de la légende (une couleur par classe d'intensité).
 */
export const URL_INDEX_RADAR = 'https://alertes-meteo.com/wp-json/amradar/v1/index';
export const BASE_DONNEES_RADAR = 'https://data.alertes-meteo.com/radar/';

export interface ImageRadar {
  kind: 'observation' | 'nowcast';
  time: string;
  offset_minutes: number;
  lead_minutes: number;
  file: string;
  label: string;
}

export interface ClasseRadar {
  min: number;
  max: number | null;
  color: string;
  label: string;
}

export interface IndexRadar {
  status: string;
  generated_at: string;
  radar_time: string;
  render: { bounds: [[number, number], [number, number]]; width: number; height: number; default_frame?: number };
  legend: ClasseRadar[];
  frames: ImageRadar[];
}

/** Index du radar : images disponibles, légende et emprise. */
export async function chargerIndexRadar(signal?: AbortSignal): Promise<IndexRadar> {
  const r = await fetch(URL_INDEX_RADAR, { cache: 'no-store', signal });
  const json = (await r.json().catch(() => null)) as IndexRadar | null;
  if (!r.ok || !json || json.status !== 'ok' || !Array.isArray(json.frames) || json.frames.length === 0 || !Array.isArray(json.legend)) throw new Error('Radar momentanément indisponible.');
  return json;
}

/** Pixels d'une image du radar (le serveur autorise la lecture depuis nos pages). */
export async function chargerImageRadar(index: IndexRadar, image: ImageRadar): Promise<ImageData> {
  const el = new Image();
  el.crossOrigin = 'anonymous';
  const url = `${BASE_DONNEES_RADAR}${image.file}?v=${encodeURIComponent(index.generated_at)}`;
  await new Promise<void>((ok, ko) => {
    el.onload = () => ok();
    el.onerror = () => ko(new Error('Image radar illisible.'));
    el.src = url;
  });
  const canvas = document.createElement('canvas');
  canvas.width = el.naturalWidth;
  canvas.height = el.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canevas indisponible.');
  ctx.drawImage(el, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

const lonDeX = (x: number) => (x / MONDE_PX) * 360 - 180;
const latDeY = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / MONDE_PX))) * 180) / Math.PI;

/** Latitude et longitude d'un point de l'affiche (pixels logiques). */
export function latLonDePoint(x: number, y: number, vue: Vue): { lat: number; lon: number } {
  return { lat: latDeY((y - vue.ty) / vue.echelle), lon: lonDeX((x - vue.tx) / vue.echelle) };
}

/**
 * Image du radar replacée dans la projection de la carte (Web Mercator) : un pixel de l'image rendue vaut 1/`echelle` pixel de l'affiche
 * (L × H pixels logiques). Plus proche voisin : les couleurs restent celles de la légende. Retourne une image PNG (data:), ou null.
 */
export function projeterRadar(img: ImageData, bounds: IndexRadar['render']['bounds'], vue: Vue, L: number, H: number, echelle: number): string | null {
  const w = Math.ceil(L * echelle);
  const h = Math.ceil(H * echelle);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const sortie = ctx.createImageData(w, h);
  const [[latS, lonO], [latN, lonE]] = bounds;
  // La projection est séparable : une longitude par colonne, une latitude par ligne.
  // Interpolation bilinéaire (couleurs pondérées par la transparence) : pas de gros carrés quand on zoome sur un département.
  const colonne0 = new Int32Array(w);
  const colonneT = new Float32Array(w);
  for (let px = 0; px < w; px++) {
    const lon = lonDeX((px / echelle - vue.tx) / vue.echelle);
    if (lon < lonO || lon > lonE) {
      colonne0[px] = -2;
      continue;
    }
    const fx = ((lon - lonO) / (lonE - lonO)) * img.width - 0.5;
    const x0 = Math.floor(fx);
    colonne0[px] = x0;
    colonneT[px] = fx - x0;
  }
  const L4 = img.width * 4;
  const d = img.data;
  for (let py = 0; py < h; py++) {
    const lat = latDeY((py / echelle - vue.ty) / vue.echelle);
    if (lat < latS || lat > latN) continue;
    const fy = ((latN - lat) / (latN - latS)) * img.height - 0.5;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const ya = Math.max(0, Math.min(img.height - 1, y0)) * L4;
    const yb = Math.max(0, Math.min(img.height - 1, y0 + 1)) * L4;
    for (let px = 0; px < w; px++) {
      const x0 = colonne0[px];
      if (x0 === -2) continue;
      const tx = colonneT[px];
      const xa = Math.max(0, Math.min(img.width - 1, x0)) * 4;
      const xb = Math.max(0, Math.min(img.width - 1, x0 + 1)) * 4;
      const i00 = ya + xa;
      const i10 = ya + xb;
      const i01 = yb + xa;
      const i11 = yb + xb;
      const w00 = (1 - tx) * (1 - ty) * d[i00 + 3];
      const w10 = tx * (1 - ty) * d[i10 + 3];
      const w01 = (1 - tx) * ty * d[i01 + 3];
      const w11 = tx * ty * d[i11 + 3];
      const pa = w00 + w10 + w01 + w11;
      if (pa < 8) continue;
      const o = (py * w + px) * 4;
      sortie.data[o] = (w00 * d[i00] + w10 * d[i10] + w01 * d[i01] + w11 * d[i11]) / pa;
      sortie.data[o + 1] = (w00 * d[i00 + 1] + w10 * d[i10 + 1] + w01 * d[i01 + 1] + w11 * d[i11 + 1]) / pa;
      sortie.data[o + 2] = (w00 * d[i00 + 2] + w10 * d[i10 + 2] + w01 * d[i01 + 2] + w11 * d[i11 + 2]) / pa;
      sortie.data[o + 3] = pa;
    }
  }
  ctx.putImageData(sortie, 0, 0);
  return canvas.toDataURL('image/png');
}

const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

/** Classe d'intensité d'un pixel (indice dans la légende), ou -1 s'il n'y a pas de pluie. */
export function classeDuPixel(img: ImageData, x: number, y: number, legende: ClasseRadar[]): number {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return -1;
  const i = (y * img.width + x) * 4;
  if (img.data[i + 3] < 100) return -1;
  let meilleur = -1;
  let ecart = Infinity;
  legende.forEach((c, k) => {
    const [r, g, b] = hex(c.color);
    const d = Math.abs(r - img.data[i]) + Math.abs(g - img.data[i + 1]) + Math.abs(b - img.data[i + 2]);
    if (d < ecart) {
      ecart = d;
      meilleur = k;
    }
  });
  return ecart < 90 ? meilleur : -1;
}

/** Pixel de l'image radar d'une latitude et d'une longitude. */
export function pixelDuLieu(img: ImageData, bounds: IndexRadar['render']['bounds'], lat: number, lon: number): { x: number; y: number } {
  const [[latS, lonO], [latN, lonE]] = bounds;
  return { x: Math.floor(((lon - lonO) / (lonE - lonO)) * img.width), y: Math.floor(((latN - lat) / (latN - latS)) * img.height) };
}

/** Classe la plus forte autour d'un lieu (carré de 2 × `rayon` + 1 pixels : un écho voisin compte). */
export function classeAuLieu(img: ImageData, bounds: IndexRadar['render']['bounds'], legende: ClasseRadar[], lat: number, lon: number, rayon = 2): number {
  const p = pixelDuLieu(img, bounds, lat, lon);
  let max = -1;
  for (let dy = -rayon; dy <= rayon; dy++) for (let dx = -rayon; dx <= rayon; dx++) max = Math.max(max, classeDuPixel(img, p.x + dx, p.y + dy, legende));
  return max;
}

export interface AnalyseRadar {
  /** Part de la zone sous la pluie (0 à 1). */
  part: number;
  /** Classe la plus forte de la zone (-1 : aucune pluie) et lieu d'un pixel de cette classe. */
  maxClasse: number;
  lieuMax: { lat: number; lon: number } | null;
  /** Nombre de points de la zone examinés. */
  points: number;
}

/** Pluie sur une zone : part de la surface touchée et classe la plus forte. `dansZone` dit si une latitude et une longitude sont dans la zone. */
export function analyserRadar(img: ImageData, bounds: IndexRadar['render']['bounds'], legende: ClasseRadar[], dansZone: (lat: number, lon: number) => boolean, pas = 4): AnalyseRadar {
  const [[latS, lonO], [latN, lonE]] = bounds;
  let points = 0;
  let pluie = 0;
  let maxClasse = -1;
  let lieuMax: AnalyseRadar['lieuMax'] = null;
  for (let y = 0; y < img.height; y += pas) {
    const lat = latN - ((y + 0.5) / img.height) * (latN - latS);
    for (let x = 0; x < img.width; x += pas) {
      const lon = lonO + ((x + 0.5) / img.width) * (lonE - lonO);
      if (!dansZone(lat, lon)) continue;
      points++;
      const c = classeDuPixel(img, x, y, legende);
      if (c < 0) continue;
      pluie++;
      if (c > maxClasse) {
        maxClasse = c;
        lieuMax = { lat, lon };
      }
    }
  }
  return { part: points ? pluie / points : 0, maxClasse, lieuMax, points };
}

/** Distance approximative (km) entre deux points. */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dx = (lon2 - lon1) * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180)) * 111.3;
  const dy = (lat2 - lat1) * 111.2;
  return Math.hypot(dx, dy);
}

export interface EntreeTextesRadar {
  /** Nom de la zone (« la France », « l’Occitanie »… précédé de l'article) et niveau. */
  zone: string;
  niveau: 'france' | 'region' | 'departement';
  analyse: AnalyseRadar;
  legende: ClasseRadar[];
  nature: ImageRadar['kind'];
  echeanceMin: number;
  /** Ville la plus proche de la pluie la plus forte, avec sa distance. */
  villeMax: { nom: string; km: number } | null;
}

/** Titre (crochets : passage surligné) et sous-titre d'une vue radar, d'après l'analyse de l'image. */
export function textesRadar(e: EntreeTextesRadar): { titre: string; sous: string } {
  const { analyse: a } = e;
  const quand = e.nature === 'nowcast' ? `Dans ${e.echeanceMin} min` : '';
  const debut = (t: string) => (quand ? `${quand} : ${t.charAt(0).toLowerCase()}${t.slice(1)}` : t);
  const classe = a.maxClasse >= 0 ? e.legende[a.maxClasse].label.toLowerCase() : '';
  const part = Math.round(a.part * 100);
  if (a.maxClasse < 0 || a.part < 0.003) {
    return { titre: debut(`Pas de pluie ${e.zone}`), sous: e.nature === 'nowcast' ? 'Extrapolation du radar de Météo-France : aucun écho de précipitations prévu.' : 'Radar de Météo-France : aucun écho de précipitations sur la zone.' };
  }
  const cible = e.niveau === 'france' ? 'du pays' : e.niveau === 'region' ? 'de la région' : 'du département';
  const titre = part < 1 ? debut(`Quelques [averses] ${e.zone}`) : debut(`Pluie sur [${part} %] ${cible}`);
  const pres = e.villeMax && e.villeMax.km <= 80 ? `, près de ${e.villeMax.nom}` : '';
  return { titre, sous: `Pluie la plus forte : ${classe}${pres}. ${e.nature === 'nowcast' ? 'Extrapolation du radar à très courte échéance.' : 'Radar de Météo-France.'}` };
}

