'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { chargerNeige, dateDuJour, derniereNeige, DIX_ANS, jourDeLaDate, moyennesHivers, neigeLe, PAS_HM, SURFACE_FRANCE, versLambert2e, type DonneesNeige } from '@/lib/neige-france/donnees';
import { encoderMp4Anime, telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import ChoixMusique, { useMusique } from '@/components/carte-meteo/ChoixMusique';

/**
 * « La neige en France » : chaque maille de 8 km garde la date de sa dernière neige (au moins 1 cm au sol), jour après jour depuis 1958,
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
const FOND = '#0a1424';
const TERRE_VOISINE = '#18263a';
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
  const pas = v >= 100_000 ? 1000 : v >= 10_000 ? 500 : 100;
  return milliers(Math.round(v / pas) * pas);
}
const pourcent = (v: number) => (v < 10 ? v.toFixed(1).replace('.', ',') : String(Math.round(v)));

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
function miseEnPage(id: IdFormat): Mise {
  switch (id) {
    case 'portrait':
      return { u: 1, titre: { x: 56, y: 64 }, panneau: { x: 1024, y: 64, aligne: 'right' }, carte: { x: 60, y: 250, w: 960, h: 790 }, legende: { x: 40, y: 820 }, graphe: { x: 80, y: 1090, w: 940, h: 150 }, pied: { x: 56, y: 1300 } };
    case 'tiktok':
      return { u: 1, titre: { x: 56, y: 190 }, panneau: { x: 56, y: 330, aligne: 'left' }, carte: { x: 30, y: 545, w: 900, h: 715 }, legende: { x: 630, y: 360 }, graphe: { x: 100, y: 1300, w: 810, h: 120 }, pied: { x: 56, y: 1500 } };
    case 'paysage':
      return { u: 1, titre: { x: 1180, y: 80 }, panneau: { x: 1180, y: 250, aligne: 'left' }, carte: { x: 40, y: 30, w: 1100, h: 1020 }, legende: { x: 1180, y: 560 }, graphe: { x: 1200, y: 800, w: 680, h: 160 }, pied: { x: 1180, y: 1030 } };
    default:
      return { u: 1, titre: { x: 50, y: 60 }, panneau: { x: 1030, y: 60, aligne: 'right' }, carte: { x: 120, y: 190, w: 860, h: 650 }, legende: { x: 36, y: 600 }, graphe: { x: 80, y: 880, w: 920, h: 104 }, pied: { x: 50, y: 1056 } };
  }
}

/** Tout ce qui ne change pas d'une image à l'autre pour une mise en page : projection, contours, grille. */
interface Fixe {
  echelle: number;
  ox: number;
  oy: number;
  xmin: number;
  ymax: number;
  gw: number;
  gh: number;
  /** Indice de pixel de la grille pour chaque maille. */
  pix: Int32Array;
  /** Pixel voisin à recopier pour les cases vides du bord (évite un liseré sombre au lissage), -1 sinon. */
  voisin: Int32Array;
  france: Path2D;
  departements: Path2D;
  voisins: Path2D;
  grille: HTMLCanvasElement;
  image: ImageData;
  /** Masque de la France : départements remplis et cernés d'un trait, pour boucher les fentes entre contours simplifiés. */
  masque: HTMLCanvasElement;
  /** Calque de travail de la carte, découpé par le masque. */
  calque: HTMLCanvasElement;
}

function preparerFixe(d: DonneesNeige, m: Mise, deps: Record<string, number[][][]>, europe: number[][]): Fixe {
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
  const largeur = xmax - xmin + PAS_HM;
  const hauteur = ymax - ymin + PAS_HM;
  const echelle = Math.min(m.carte.w / largeur, m.carte.h / hauteur);
  const ox = m.carte.x + (m.carte.w - largeur * echelle) / 2 + (PAS_HM / 2) * echelle - xmin * echelle;
  const oy = m.carte.y + (m.carte.h - hauteur * echelle) / 2 + (PAS_HM / 2) * echelle + ymax * echelle;
  const proj = (lon: number, lat: number): [number, number] => {
    const [x, y] = versLambert2e(lon, lat);
    return [ox + x * echelle, oy - y * echelle];
  };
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
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx >= 0 && ny >= 0 && nx < gw && ny < gh && occupe[ny * gw + nx]) {
        voisin[p] = ny * gw + nx;
        break;
      }
    }
  }
  const france = new Path2D();
  const departements = new Path2D();
  for (const poly of Object.values(deps)) {
    for (const anneau of poly) {
      anneau.forEach(([lon, lat], k) => {
        const [px, py] = proj(lon, lat);
        if (k) {
          france.lineTo(px, py);
          departements.lineTo(px, py);
        } else {
          france.moveTo(px, py);
          departements.moveTo(px, py);
        }
      });
      france.closePath();
      departements.closePath();
    }
  }
  const voisins = new Path2D();
  for (const t of europe) {
    for (let k = 0; k < t.length; k += 2) {
      const [px, py] = proj(t[k], t[k + 1]);
      if (k) voisins.lineTo(px, py);
      else voisins.moveTo(px, py);
    }
    voisins.closePath();
  }
  const grille = document.createElement('canvas');
  grille.width = gw;
  grille.height = gh;
  const image = grille.getContext('2d')!.createImageData(gw, gh);
  const masque = document.createElement('canvas');
  const calque = document.createElement('canvas');
  masque.width = calque.width = Math.ceil(m.carte.x + m.carte.w + 40);
  masque.height = calque.height = Math.ceil(m.carte.y + m.carte.h + 40);
  const cm = masque.getContext('2d')!;
  cm.fillStyle = '#000';
  cm.strokeStyle = '#000';
  cm.lineWidth = 2.5;
  cm.lineJoin = 'round';
  cm.fill(france);
  cm.stroke(france);
  return { echelle, ox, oy, xmin, ymax, gw, gh, pix, voisin, france, departements, voisins, grille, image, masque, calque };
}

/** Graphique de la surface enneigée (fond fixe) : courbe jour par jour et barres de la moyenne de chaque hiver. */
function preparerGraphe(d: DonneesNeige, m: Mise, hivers: ReturnType<typeof moyennesHivers>, debutVue: number) {
  const g = m.graphe;
  const c = document.createElement('canvas');
  c.width = Math.ceil(g.x + g.w + 10);
  c.height = Math.ceil(g.y + g.h + 40);
  const ctx = c.getContext('2d')!;
  const vmax = 500_000;
  const xj = (j: number) => g.x + ((j - debutVue) / (d.nbJours - 1 - debutVue)) * g.w;
  const yv = (v: number) => g.y + g.h - (Math.min(v, vmax) / vmax) * g.h;
  ctx.font = `500 18px ${POLICE}`;
  ctx.fillStyle = 'rgba(220,230,245,0.75)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const v of [0, 100_000, 200_000, 300_000, 400_000, 500_000]) {
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(g.x, yv(v));
    ctx.lineTo(g.x + g.w, yv(v));
    ctx.stroke();
    if (v % 200_000 === 0) ctx.fillText(String(v / 1000), g.x - 8, yv(v));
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
}

/** Dessine l'image du jour `n` (état des dernières neiges fourni). Renvoie la part des mailles sans neige depuis dix ans. */
function dessiner(ctx: CanvasRenderingContext2D, r: Rendu, n: number, dernier: Int32Array) {
  const { d, m, fixe, L, H } = r;
  ctx.fillStyle = FOND;
  ctx.fillRect(0, 0, L, H);
  ctx.fillStyle = TERRE_VOISINE;
  ctx.fill(fixe.voisins);

  // Couleurs des mailles, puis les cases vides du bord reprennent la couleur d'une voisine.
  const px = fixe.image.data;
  px.fill(0);
  let sansNeige = 0;
  for (let i = 0; i < d.x.length; i++) {
    const age = n - dernier[i];
    let c: number[];
    if (age === 0 && neigeLe(d, n, i)) c = BLANC;
    else if (age > DIX_ANS) {
      // Avant 1968, moins de dix ans de recul : « aucune neige depuis dix ans » ne peut pas encore se dire.
      if (n >= DIX_ANS) {
        c = AMBRE;
        sansNeige++;
      } else c = couleurAge(1);
    } else c = couleurAge(age / DIX_ANS);
    const p = fixe.pix[i] * 4;
    px[p] = c[0];
    px[p + 1] = c[1];
    px[p + 2] = c[2];
    px[p + 3] = 255;
  }
  for (let p = 0; p < fixe.gw * fixe.gh; p++) {
    const v = fixe.voisin[p];
    if (v < 0) continue;
    px[p * 4] = px[v * 4];
    px[p * 4 + 1] = px[v * 4 + 1];
    px[p * 4 + 2] = px[v * 4 + 2];
    px[p * 4 + 3] = 255;
  }
  fixe.grille.getContext('2d')!.putImageData(fixe.image, 0, 0);
  const cc = fixe.calque.getContext('2d')!;
  cc.globalCompositeOperation = 'source-over';
  cc.clearRect(0, 0, fixe.calque.width, fixe.calque.height);
  cc.imageSmoothingEnabled = true;
  cc.imageSmoothingQuality = 'high';
  const s = fixe.echelle * PAS_HM;
  cc.drawImage(fixe.grille, fixe.ox + fixe.xmin * fixe.echelle - s / 2, fixe.oy - fixe.ymax * fixe.echelle - s / 2, fixe.gw * s, fixe.gh * s);
  cc.strokeStyle = 'rgba(10,20,36,0.13)';
  cc.lineWidth = 0.8;
  cc.stroke(fixe.departements);
  cc.globalCompositeOperation = 'destination-in';
  cc.drawImage(fixe.masque, 0, 0);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 6;
  ctx.drawImage(fixe.calque, 0, 0);
  ctx.restore();

  // Titre.
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 64px ${POLICE_TITRE}`;
  ctx.fillText('La neige en France', m.titre.x, m.titre.y + 52);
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
  ctx.fillText(Number.isNaN(surface) ? '' : `ENNEIGÉS · ${pourcent((surface / SURFACE_FRANCE) * 100)} % DE LA FRANCE`, pa.x, pa.y + 226);
  const partSans = (sansNeige / d.x.length) * 100;
  ctx.fillStyle = 'rgb(240,190,120)';
  if (n >= DIX_ANS) ctx.fillText(`SANS NEIGE DEPUIS 10 ANS · ${pourcent(partSans)} %`, pa.x, pa.y + 254);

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
  ctx.fillText('Dernière neige il y a…', lg.x, lg.y + 80);
  const lr = 300;
  const grad = ctx.createLinearGradient(lg.x, 0, lg.x + lr, 0);
  RAMPE.forEach(([f, c]) => grad.addColorStop(f, rgb(c)));
  ctx.fillStyle = grad;
  ctx.fillRect(lg.x, lg.y + 92, lr, 16);
  ctx.font = `500 18px ${POLICE}`;
  ctx.fillStyle = 'rgba(225,235,248,0.9)';
  ctx.fillText('récente', lg.x, lg.y + 130);
  ctx.textAlign = 'center';
  ctx.fillText('5 ans', lg.x + lr / 2, lg.y + 130);
  ctx.textAlign = 'right';
  ctx.fillText('10 ans', lg.x + lr, lg.y + 130);

  // Graphique : dévoilé jusqu'au jour affiché.
  const g = m.graphe;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 22px ${POLICE}`;
  ctx.fillText('SURFACE ENNEIGÉE', g.x - 50, g.y - 16);
  const lt = ctx.measureText('SURFACE ENNEIGÉE  ').width;
  ctx.font = `500 18px ${POLICE}`;
  ctx.fillStyle = 'rgba(225,235,248,0.8)';
  const sousTitre = 'milliers de km² · barres : moyenne de chaque hiver (sept. à août)';
  // Trop long pour la ligne (paysage) : l'unité seule, à côté du titre.
  ctx.fillText(g.x - 50 + lt + ctx.measureText(sousTitre).width > L - 20 ? 'milliers de km² · barres : moyenne de l’hiver' : sousTitre, g.x - 50 + lt, g.y - 16);
  const xc = r.graphe.xj(n);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, g.y - 4, xc + 1, g.h + 50);
  ctx.rect(0, g.y + g.h, L, 50);
  ctx.clip();
  ctx.drawImage(r.graphe.image, 0, 0);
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
  const pied = 'Données : Météo-France, réanalyse SIM2 (Safran-Isba), maille 8 km, Licence Ouverte · Neige : au moins 1 cm au sol · alertes-meteo.com';
  const largeurPied = r.L - m.pied.x - 30;
  if (ctx.measureText(pied).width > largeurPied) {
    ctx.fillText('Données : Météo-France, réanalyse SIM2 (Safran-Isba), maille 8 km, Licence Ouverte', m.pied.x, m.pied.y - 20);
    ctx.fillText('Neige : au moins 1 cm au sol · alertes-meteo.com', m.pied.x, m.pied.y);
  } else ctx.fillText(pied, m.pied.x, m.pied.y);
  return partSans;
}

export default function NeigeFrance() {
  const [d, setD] = useState<DonneesNeige | null>(null);
  const [progres, setProgres] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [geo, setGeo] = useState<{ deps: Record<string, number[][][]>; europe: number[][] } | null>(null);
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
        setD(x);
        setJour(x.nbJours - 1);
        setFinVideo(dateDuJour(x, x.nbJours - 1).toISOString().slice(0, 10));
      })
      .catch((e: Error) => setErreur(e.message));
    Promise.all([fetch('/geo/departements-simplifies.json').then((r) => r.json()), fetch('/geo/europe.json').then((r) => r.json())])
      .then(([deps, eu]) => setGeo({ deps, europe: eu.terres }))
      .catch(() => setErreur('Contours indisponibles.'));
  }, []);

  const format = FORMATS.find((f) => f.id === formatId)!;
  const m = useMemo(() => miseEnPage(formatId), [formatId]);
  const hivers = useMemo(() => (d ? moyennesHivers(d) : []), [d]);
  const minJour = 0;
  const rendu = useMemo<Rendu | null>(() => {
    if (!d || !geo) return null;
    return { d, m, fixe: preparerFixe(d, m, geo.deps, geo.europe), graphe: preparerGraphe(d, m, hivers, minJour), L: format.L, H: format.H };
  }, [d, geo, m, hivers, minJour, format.L, format.H]);

  // Statistiques de la page : record, moyennes des dix premiers et des dix derniers hivers, tendance par décennie.
  const stats = useMemo(() => {
    if (!d || !hivers.length) return null;
    let rec = 0;
    for (let j = 1; j < d.nbJours; j++) if (!(d.surface[j] <= d.surface[rec])) rec = j;
    const complets = hivers.filter((h) => h.fin - h.debut >= 360 && h.annee >= 1968);
    const moy = (l: typeof complets) => l.reduce((s, h) => s + h.moyenne, 0) / l.length;
    const premiers = complets.slice(0, 10);
    const derniers = complets.slice(-10);
    // Pente (moindres carrés) de la moyenne d'hiver, rapportée à la moyenne : % par décennie.
    const xm = complets.reduce((s, h) => s + h.annee, 0) / complets.length;
    const ym = moy(complets);
    const pente = complets.reduce((s, h) => s + (h.annee - xm) * (h.moyenne - ym), 0) / complets.reduce((s, h) => s + (h.annee - xm) ** 2, 0);
    return { rec, premiers, derniers, mp: moy(premiers), md: moy(derniers), parDecennie: ((pente * 10) / ym) * 100 };
  }, [d, hivers]);

  // Image affichée : recalculée à chaque jour (avance d'un pas si possible).
  useEffect(() => {
    const c = toile.current;
    if (!c || !rendu) return;
    const n = Math.max(minJour, jour);
    etat.current = derniereNeige(rendu.d, n, etat.current ?? undefined);
    dessiner(c.getContext('2d')!, rendu, n, etat.current.dernier);
  }, [rendu, jour, minJour]);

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

  const nomFichier = (ext: string) => `neige-france-${d ? dateDuJour(d, jour).toISOString().slice(0, 10) : ''}-${formatId}.${ext}`;

  async function exporterImage() {
    const c = toile.current;
    if (!c) return;
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    if (blob) telechargerBlob(blob, nomFichier('png'));
  }

  async function exporterVideo() {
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
      telechargerBlob(blob, `neige-france-${debutVideo}-${finVideo}-${formatId}.mp4`);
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
              ❄️ Record : {dateLongue(stats.rec)}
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
            Image PNG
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

      <canvas ref={toile} width={format.L} height={format.H} style={{ width: largeurApercu, maxWidth: '100%', height: 'auto', borderRadius: 10, margin: '0 auto' }} aria-label="Carte de la dernière neige en France" />

      {stats && (
        <section className="prose-tool max-w-3xl text-sm">
          <h2>Ce que disent les chiffres</h2>
          <ul>
            <li>
              Record d’enneigement de la série : <strong>{dateLongue(stats.rec)}</strong>, {surfaceArrondie(d.surface[stats.rec])} km² sous la neige, soit {pourcent((d.surface[stats.rec] / SURFACE_FRANCE) * 100)} % de la France.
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
