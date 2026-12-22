import { heureParis } from './affiche-textes';
import { MONDE_PX, type Vue } from './projection-france';

/**
 * Radar de pluie : mosaïque nationale de Météo-France (lame d'eau, 5 minutes) et extrapolation à une heure, publiées par alertes-meteo.com
 * (extension « carte radar »). Chaque image est un PNG transparent de 1200 × 800 pixels, en projection plate (latitude et longitude régulières)
 * sur `render.bounds` ; les couleurs sont celles de la légende (une couleur par classe d'intensité).
 */
export const URL_INDEX_RADAR = 'https://alertes-meteo.com/wp-json/amradar/v1/index';
export const BASE_DONNEES_RADAR = 'https://data.alertes-meteo.com/radar/';
/**
 * Prévision des précipitations heure par heure, moyenne des modèles de la carte de France (AROME, HARMONIE, ARPEGE, CEP, GFS), au
 * format des images du radar (même grille, mêmes couleurs ; la neige en roses) : calculée chaque heure sur le VPS3.1
 * (/opt/radar-prevision/prevision_moyenne.py). Variable d'environnement : essais sur une copie locale.
 */
export const BASE_PREVISION_RADAR = (process.env.NEXT_PUBLIC_RADAR_PREVISION_BASE || 'https://data.alertes-meteo.com/radar-prevision/').replace(/\/?$/, '/');

export interface ImageRadar {
  /** Observée, extrapolée (une heure, calcul Alertes-Météo) ou prévue par les modèles (pluie de l'heure qui se termine à `time`). */
  kind: 'observation' | 'nowcast' | 'prevision';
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

/** Adresse d'une image du radar : les images du direct changent de contenu toutes les 5 minutes, celles de l'historique jamais. */
export function urlImageRadar(index: IndexRadar, image: ImageRadar): string {
  if (image.kind === 'prevision') return `${BASE_PREVISION_RADAR}${image.file}`;
  return `${BASE_DONNEES_RADAR}${image.file}${image.file.startsWith('map/historique') ? '' : `?v=${encodeURIComponent(index.generated_at)}`}`;
}

/** Pixels d'une image du radar (le serveur autorise la lecture depuis nos pages). */
export async function chargerImageRadar(index: IndexRadar, image: ImageRadar): Promise<ImageData> {
  const el = new Image();
  el.crossOrigin = 'anonymous';
  const url = urlImageRadar(index, image);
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

/** Fichier PNG d'une image du radar, gardé tel quel (130 ko) : les pixels (3,8 Mo) ne sont décodés qu'à l'affichage. */
export async function chargerFichierRadar(url: string, signal?: AbortSignal): Promise<Blob> {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error('Image radar illisible.');
  return r.blob();
}

/** Pixels d'un fichier PNG du radar. */
export async function pixelsDuFichier(fichier: Blob): Promise<ImageData> {
  const bitmap = await createImageBitmap(fichier);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canevas indisponible.');
    ctx.drawImage(bitmap, 0, 0);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
}

/** Historique du radar gardé sur notre serveur : 3 heures toutes les 5 minutes (« historique »), 24 heures tous les quarts d'heure (« historique-24h »). */
export interface HistoriqueRadar {
  radar_time: string;
  heures: number;
  pas_minutes: number;
  bounds: IndexRadar['render']['bounds'];
  frames: { time: string; file: string }[];
}

export type DossierHistorique = 'historique' | 'historique-24h';

export async function chargerHistoriqueRadar(dossier: DossierHistorique, signal?: AbortSignal): Promise<HistoriqueRadar> {
  const r = await fetch(`${BASE_DONNEES_RADAR}map/${dossier}/index.json`, { cache: 'no-store', signal });
  const json = (await r.json().catch(() => null)) as HistoriqueRadar | null;
  if (!r.ok || !json || !Array.isArray(json.frames)) throw new Error('Historique du radar momentanément indisponible.');
  return json;
}

/** Prévision des modèles publiée par notre serveur (voir BASE_PREVISION_RADAR). */
export interface IndexPrevisionRadar {
  generated_at: string;
  /** Heure ronde du calcul : la première image se termine une heure plus tard. */
  base_time: string;
  bounds: IndexRadar['render']['bounds'];
  modeles: { id: string; nom: string; run: string }[];
  legend: ClasseRadar[];
  legend_neige: ClasseRadar[];
  /** Cases de `degres` degrés (colonnes d'ouest en est, lignes du nord au sud ; case = ligne × colonnes + colonne). */
  cases?: { degres: number; colonnes: number; lignes: number };
  /** Fin de l'heure ; nombres de pixels de pluie et de neige (sur toute l'image) ; cases où de la neige est prévue. */
  frames: { time: string; file: string; modeles: string[]; pluie: number; neige: number; neige_cases?: number[] }[];
}

/**
 * Cases de la grille de neige de la prévision (`IndexPrevisionRadar.cases`) touchées par une zone, d'après son masque
 * (masqueZoneRadar : même image, même pas).
 */
export function casesDeLaZone(masque: Uint8Array, largeur: number, hauteur: number, bounds: IndexRadar['render']['bounds'], cases: NonNullable<IndexPrevisionRadar['cases']>, pas = 4): Set<number> {
  const [[latS, lonO], [latN, lonE]] = bounds;
  const l = Math.ceil(largeur / pas);
  const touchees = new Set<number>();
  for (let k = 0; k < masque.length; k++) {
    if (!masque[k]) continue;
    const x = (k % l) * pas + pas / 2;
    const y = Math.floor(k / l) * pas + pas / 2;
    const lat = latN - (y / hauteur) * (latN - latS);
    const lon = lonO + (x / largeur) * (lonE - lonO);
    const ligne = Math.floor((latN - lat) / cases.degres);
    const colonne = Math.floor((lon - lonO) / cases.degres);
    if (ligne >= 0 && ligne < cases.lignes && colonne >= 0 && colonne < cases.colonnes) touchees.add(ligne * cases.colonnes + colonne);
  }
  return touchees;
}

export async function chargerPrevisionRadar(signal?: AbortSignal): Promise<IndexPrevisionRadar> {
  const r = await fetch(`${BASE_PREVISION_RADAR}index.json`, { cache: 'no-store', signal });
  const json = (await r.json().catch(() => null)) as IndexPrevisionRadar | null;
  if (!r.ok || !json || !Array.isArray(json.frames) || json.frames.length === 0 || !Array.isArray(json.legend_neige)) throw new Error('Prévision des modèles momentanément indisponible.');
  return json;
}

/** Après le radar des dernières heures : l'extrapolation d'une heure, ou la prévision des modèles sur 6 à 48 heures. */
export type SuiteRadar = 'extrapolation' | 6 | 12 | 24 | 48;
export const SUITES_RADAR: { id: SuiteRadar; libelle: string }[] = [
  { id: 'extrapolation', libelle: 'Extrapolation du radar (1 h)' },
  { id: 6, libelle: 'Prévision des modèles, 6 h' },
  { id: 12, libelle: 'Prévision des modèles, 12 h' },
  { id: 24, libelle: 'Prévision des modèles, 24 h' },
  { id: 48, libelle: 'Prévision des modèles, 48 h' },
];
/** Durée d'une image prévue dans la vidéo (s) et pause entre deux dans l'aperçu (ms). */
export const DUREE_IMAGE_PREVUE = 0.5;
export const APERCU_IMAGE_PREVUE = 320;

export type IdDureeRadar = 'direct' | '1' | '3' | '6' | '12' | '24';

/**
 * Durées de l'animation. « direct » : les 10 dernières minutes et l'extrapolation à une heure (les images de l'index). Sinon, les dernières
 * heures observées (toutes les 5 minutes jusqu'à 3 heures, tous les quarts d'heure au-delà), puis l'extrapolation ou la prévision des
 * modèles (SUITES_RADAR). `image` : durée d'une
 * image dans la vidéo (s) ; `apercu` : pause entre deux images de l'aperçu (ms).
 */
export const DUREES_RADAR: { id: IdDureeRadar; libelle: string; heures: number; dossier: DossierHistorique | null; image: number; apercu: number }[] = [
  { id: 'direct', libelle: 'Maintenant : 10 min observées, puis 1 h d’extrapolation', heures: 0, dossier: null, image: 1.4, apercu: 900 },
  { id: '1', libelle: 'Radar de la dernière heure', heures: 1, dossier: 'historique', image: 0.6, apercu: 380 },
  { id: '3', libelle: 'Radar des 3 dernières heures', heures: 3, dossier: 'historique', image: 0.34, apercu: 160 },
  { id: '6', libelle: 'Radar des 6 dernières heures', heures: 6, dossier: 'historique-24h', image: 0.42, apercu: 200 },
  { id: '12', libelle: 'Radar des 12 dernières heures', heures: 12, dossier: 'historique-24h', image: 0.3, apercu: 130 },
  { id: '24', libelle: 'Radar des 24 dernières heures', heures: 24, dossier: 'historique-24h', image: 0.22, apercu: 90 },
];

/**
 * Images d'une animation : l'historique des `heures` dernières heures jusqu'à l'heure du radar, la dernière observation du direct si
 * l'historique s'arrête avant (au quart d'heure, il peut avoir 10 minutes de retard), puis l'extrapolation.
 */
export function serieRadar(index: IndexRadar, historique: HistoriqueRadar | null, heures: number, prevision?: { index: IndexPrevisionRadar; heures: number } | null): ImageRadar[] {
  if (!historique || heures <= 0) return index.frames;
  const tRadar = Date.parse(index.radar_time);
  const debut = tRadar - heures * 3_600_000;
  const observees: ImageRadar[] = historique.frames
    .map((f) => ({ f, t: Date.parse(f.time) }))
    .filter(({ t }) => t >= debut && t <= tRadar)
    .sort((a, b) => a.t - b.t)
    .map(({ f, t }) => ({ kind: 'observation', time: f.time, offset_minutes: Math.round((t - tRadar) / 60_000), lead_minutes: 0, file: f.file, label: 'Observation radar' }));
  const dernier = observees.length ? Date.parse(observees[observees.length - 1].time) : -Infinity;
  const maintenant = index.frames.filter((f) => f.kind === 'observation' && Date.parse(f.time) > dernier).slice(-1);
  const obs = [...observees, ...maintenant];
  if (!prevision) return [...obs, ...index.frames.filter((f) => f.kind === 'nowcast')];
  // Prévision : les heures qui commencent au plus tôt une demi-heure avant la dernière image du radar, sur `heures` heures.
  const tFin = obs.length ? Date.parse(obs[obs.length - 1].time) : tRadar;
  const v = encodeURIComponent(prevision.index.generated_at);
  const prevues: ImageRadar[] = prevision.index.frames
    .map((f) => ({ f, t: Date.parse(f.time) }))
    .filter(({ t }) => t - 3_600_000 >= tFin - 30 * 60_000 && t <= tFin + prevision.heures * 3_600_000 + 30 * 60_000)
    .map(({ f, t }) => ({ kind: 'prevision', time: f.time, offset_minutes: Math.round((t - tRadar) / 60_000), lead_minutes: Math.round((t - tFin) / 60_000), file: `${f.file}?v=${v}`, label: 'Prévision des modèles' }));
  return [...obs, ...prevues];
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

/**
 * Points examinés par `analyserRadar` qui sont dans la zone (1) ou non (0), dans l'ordre de sa boucle : à calculer une fois par zone, la
 * même pour toutes les images d'une animation.
 */
export function masqueZoneRadar(largeur: number, hauteur: number, bounds: IndexRadar['render']['bounds'], dansZone: (lat: number, lon: number) => boolean, pas = 4): Uint8Array {
  const [[latS, lonO], [latN, lonE]] = bounds;
  const masque = new Uint8Array(Math.ceil(largeur / pas) * Math.ceil(hauteur / pas));
  let k = 0;
  for (let y = 0; y < hauteur; y += pas) {
    const lat = latN - ((y + 0.5) / hauteur) * (latN - latS);
    for (let x = 0; x < largeur; x += pas) masque[k++] = dansZone(lat, lonO + ((x + 0.5) / largeur) * (lonE - lonO)) ? 1 : 0;
  }
  return masque;
}

/**
 * Pluie sur une zone : part de la surface touchée et classe la plus forte. `dansZone` dit si une latitude et une longitude sont dans la zone ;
 * `masque` (masqueZoneRadar, même taille d'image et même pas) évite de le refaire pour chaque image.
 */
export function analyserRadar(img: ImageData, bounds: IndexRadar['render']['bounds'], legende: ClasseRadar[], dansZone: (lat: number, lon: number) => boolean, pas = 4, masque?: Uint8Array | null): AnalyseRadar {
  const [[latS, lonO], [latN, lonE]] = bounds;
  const avecMasque = !!masque && masque.length === Math.ceil(img.width / pas) * Math.ceil(img.height / pas);
  let points = 0;
  let pluie = 0;
  let maxClasse = -1;
  let lieuMax: AnalyseRadar['lieuMax'] = null;
  let k = 0;
  for (let y = 0; y < img.height; y += pas) {
    const lat = latN - ((y + 0.5) / img.height) * (latN - latS);
    for (let x = 0; x < img.width; x += pas) {
      const lon = lonO + ((x + 0.5) / img.width) * (lonE - lonO);
      if (avecMasque ? !masque![k++] : !dansZone(lat, lon)) continue;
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


const jourParis = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long' }).format(new Date(iso));

/** « de 13h25 à 19h25 », ou « de lundi 19h30 à mardi 19h25 » quand la période passe minuit (heure de Paris). */
export function plageRadar(debut: string, fin: string): string {
  const jd = jourParis(debut);
  const jf = jourParis(fin);
  return jd === jf ? `de ${heureParis(debut)} à ${heureParis(fin)}` : `de ${jd} ${heureParis(debut)} à ${jf} ${heureParis(fin)}`;
}

/**
 * Titre et sous-titre d'une animation des dernières heures. `heures` : la durée vraiment couverte par les images (l'historique de 24 heures
 * se remplit pendant sa première journée), arrondie à l'heure.
 */
export function textesSerieRadar(e: {
  zone: string;
  heures: number;
  debut: string;
  fin: string;
  extrapolation: boolean;
  /** Prévision des modèles après le radar : heures couvertes, fin, neige prévue ou non, modèles. */
  prevision?: { heures: number; fin: string; neige: boolean; modeles: string[] } | null;
}): { titre: string; sous: string } {
  const lieu = e.zone === 'en France' ? '' : ` ${e.zone}`;
  if (e.prevision) {
    // Titre et sous-titre courts : la frise donne les heures, la ligne des sources les modèles.
    const p = e.prevision;
    return {
      titre: `${p.neige ? 'Pluie et neige' : 'Pluie'} : [${e.heures <= 1 ? '1h observée' : `${e.heures}h observées`}], ${p.heures}h prévues`,
      sous: e.zone === 'en France' ? 'Radar de Météo-France, puis moyenne des modèles météo.' : `Radar ${e.zone}, puis moyenne des modèles météo.`,
    };
  }
  const duree = e.heures <= 1 ? 'de [la dernière heure]' : `des [${e.heures} dernières heures]`;
  return {
    titre: `La pluie ${duree}`,
    sous: `Radar de Météo-France${lieu}, ${plageRadar(e.debut, e.fin)}${e.extrapolation ? ', puis extrapolation à une heure' : ''}.`,
  };
}
