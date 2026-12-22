import { borne, CHIFFRES, DORE, dessinerPied, dessinerTitre, doux, GLACIER, TEXTE, TITRE } from '@/lib/climat-video/habillage';
import { dateDe, nombre, periode, premierJanvier, type Vague } from './donnees';

/**
 * Vagues de chaleur (en haut) et de froid (en bas) d'un lieu : une bulle par vague, à sa date et à la température moyenne de son jour le plus
 * extrême ; sa surface est proportionnelle à la sévérité, sur la même échelle dans les deux cadres. En dessous, les jours de vague par an,
 * décennie par décennie. Aperçu, image et vidéo passent par ce dessin.
 */
/** L × H : taille de l'image ; W : largeur utile ; haut, bas : marges (TikTok : zones couvertes par l'application). */
export const FORMATS_VAGUES = [
  { id: 'tiktok', nom: 'TikTok / Reels', L: 1080, H: 1920, W: 874, haut: 170, bas: 335 },
  { id: 'portrait', nom: 'Portrait', L: 1080, H: 1350, W: 968, haut: 48, bas: 34 },
  { id: 'carre', nom: 'Carré', L: 1080, H: 1080, W: 968, haut: 40, bas: 26 },
  { id: 'paysage', nom: 'Paysage', L: 1920, H: 1080, W: 1808, haut: 40, bas: 26 },
] as const;
export type FormatVagues = (typeof FORMATS_VAGUES)[number];
const X = 56;
const ROUGE = '#ff8a4c';

/** Couleur selon le mois où la vague commence. */
const MOIS_CHAUD: [string, string][] = [['mai', '#ffe27a'], ['juin', '#ffb52e'], ['juillet', '#ff7a2f'], ['août', '#f0403c'], ['sept.', '#c2458f']];
const MOIS_FROID: [string, string][] = [['déc.', '#8be3ee'], ['janv.', '#4fa3f7'], ['févr.', '#6673ee'], ['mars', '#a98be8']];
function couleur(v: Vague): string {
  const m = dateDe(v.jour).getUTCMonth();
  if (!v.froid) return MOIS_CHAUD[Math.max(0, Math.min(4, m - 4))][1];
  return MOIS_FROID[m >= 8 ? 0 : Math.min(3, m + 1)][1];
}

export interface TextesVagues {
  titre: string;
  sousTitre: string;
  question: string;
  adresse: string;
}
interface Bulle {
  v: Vague;
  x: number;
  y: number;
  r: number;
  couleur: string;
  annee: string;
  /** Taille du texte de l'année (0 : pas de place). */
  corps: number;
}
interface Cadre {
  y: number;
  h: number;
  graduations: { y: number; texte: string }[];
}
export interface SceneVagues {
  L: number;
  H: number;
  /** Largeur utile (TikTok : à gauche des boutons de l'application). */
  W: number;
  titre: number;
  chiffres: number;
  cadres: [Cadre, Cadre];
  bulles: Bulle[];
  xj: (j: number) => number;
  decennies: { y: number; h: number; liste: { debut: number; fin: number; ans: number; nom: string }[]; max: number };
  pied: number;
  vagues: Vague[];
  episodes: Vague[];
  debut: number;
  fin: number;
}

/** Jours de vague entre deux jours compris. */
const joursEntre = (vagues: Vague[], froid: boolean, a: number, b: number) =>
  vagues.reduce((s, v) => (v.froid === froid ? s + Math.max(0, Math.min(b, v.jour + v.duree - 1) - Math.max(a, v.jour) + 1) : s), 0);

export function preparerScene(f: FormatVagues, vagues: Vague[], episodes: Vague[], debut: number, fin: number): SceneVagues {
  const { W } = f;
  const pied = f.H - f.bas - 100;
  const chiffres = f.haut + 176;
  const hDec = f.H > 1500 ? 128 : 104;
  const yDec = pied - 48 - hDec;
  const haut = chiffres + 158;
  const place = yDec - 88 - haut - 78;
  const hChaud = Math.round(place * 0.56);
  const a0 = dateDe(debut).getUTCFullYear();
  const jA = premierJanvier(a0);
  const marge = 34;
  const xj = (j: number) => X + 46 + marge + ((j - jA) / (fin - jA)) * (W - 46 - 2 * marge);
  const maxSev = Math.max(1, ...vagues.map((v) => v.severite));
  // Bulles plus petites dans les formats bas (carré, paysage) : l'échelle des températures garde sa place.
  const R = f.H > 1500 ? 74 : f.H > 1200 ? 60 : 46;
  const bulles: Bulle[] = [];
  const cadre = (froid: boolean, y: number, h: number): Cadre => {
    const liste = vagues.filter((v) => v.froid === froid);
    if (!liste.length) return { y, h, graduations: [] };
    const ext = liste.map((v) => v.extreme);
    const [lo, hi] = [Math.min(...ext), Math.max(...ext)];
    const rayon = (v: Vague) => Math.max(5, R * Math.sqrt(v.severite / maxSev));
    // Échelle la plus grande qui garde chaque bulle entière dans son cadre.
    let pas = (h - 12) / Math.max(1, hi - lo);
    let base = 0;
    for (; pas > 0.5; pas *= 0.97) {
      const hautB = Math.min(...liste.map((v) => (hi - v.extreme) * pas - rayon(v)));
      const basB = Math.max(...liste.map((v) => (hi - v.extreme) * pas + rayon(v)));
      base = y + 6 - hautB;
      if (basB - hautB <= h - 12) break;
    }
    const yt = (t: number) => base + (hi - t) * pas;
    for (const v of liste) bulles.push({ v, x: xj(v.jour), y: yt(v.extreme), r: rayon(v), couleur: couleur(v), annee: String(dateDe(v.jour).getUTCFullYear()), corps: 0 });
    // Aucune graduation plutôt que des chiffres empilés quand l'échelle est trop serrée.
    const saut = [1, 2, 5, 10, 20].find((s) => s * pas >= 44);
    const graduations = [];
    if (saut) for (let t = Math.ceil((hi - (y + h - 10 - base) / pas) / saut) * saut; yt(t) >= y + 10; t += saut) graduations.push({ y: yt(t), texte: `${nombre(t, 0)}°` });
    return { y, h, graduations };
  };
  const cadres: [Cadre, Cadre] = [cadre(false, haut + 34, hChaud), cadre(true, haut + 34 + hChaud + 44, place - hChaud)];
  // Années : les vagues les plus sévères d'abord, jamais deux textes l'un sur l'autre.
  bulles.sort((p, q) => q.r - p.r);
  const poses: { x: number; y: number; w: number; h: number }[] = [];
  for (const b of bulles) {
    if (b.r < 17) break;
    const corps = Math.max(17, Math.min(34, b.r * 0.6));
    const w = corps * 2.5;
    if (poses.some((p) => Math.abs(p.x - b.x) < (p.w + w) / 2 + 3 && Math.abs(p.y - b.y) < (p.h + corps) / 2 + 3)) continue;
    b.corps = corps;
    poses.push({ x: b.x, y: b.y, w, h: corps });
  }
  const liste = [];
  for (let a = Math.ceil(a0 / 10) * 10; premierJanvier(a) < fin; a += 10) {
    const [d, e] = [premierJanvier(a), Math.min(fin, premierJanvier(a + 10) - 1)];
    liste.push({ debut: d, fin: e, ans: (e - d + 1) / 365.25, nom: `${a}-${dateDe(e).getUTCFullYear()}` });
  }
  const max = Math.max(1, ...liste.flatMap((d) => [false, true].map((c) => joursEntre(vagues, c, d.debut, d.fin) / d.ans)));
  return { L: f.L, H: f.H, W, titre: f.haut, chiffres, cadres, bulles, xj, decennies: { y: yDec, h: hDec, liste, max }, pied, vagues, episodes, debut, fin };
}

export interface InstantVagues {
  n: number;
  /** Secondes depuis le début (Infinity : affiche complète) et depuis le début de la séquence finale (-1 : pas encore). */
  t: number;
  fin: number;
  /** Secondes écoulées à l'écran depuis qu'une vague est apparue (Infinity : déjà en place). */
  age: (jour: number) => number;
}

const SOURCES = [
  'Météo-France, réanalyse SIM2 (Safran), grille de 8 km, Licence Ouverte. Température moyenne de la journée.',
  'Vague : au moins 3 jours au-delà du seuil du lieu, avec un jour de pic (centiles 1976-2005).',
  'Grosseur des bulles : écarts au seuil, additionnés jour après jour.',
];

export function dessinerVagues(ctx: CanvasRenderingContext2D, s: SceneVagues, x: TextesVagues, i: InstantVagues, logo: HTMLImageElement | null) {
  ctx.save();
  const fond = ctx.createLinearGradient(0, 0, 0, s.H);
  fond.addColorStop(0, '#0b1326');
  fond.addColorStop(0.45, '#14203c');
  fond.addColorStop(1, '#0b1326');
  ctx.fillStyle = fond;
  ctx.fillRect(0, 0, s.L, s.H);

  const bascule = i.fin < 0 || !x.question.trim() ? 0 : borne(i.fin / 0.4);
  const mot = (depuis: number) => (k: number) => (Number.isFinite(depuis) ? (depuis - (k - 2) * 0.08) / 0.28 : 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (bascule < 1) {
    ctx.globalAlpha = 1 - bascule;
    const y = dessinerTitre(ctx, x.titre, s.titre, 126, 74, mot(i.t), s.W);
    ctx.font = `600 27px ${TEXTE}`;
    ctx.fillStyle = 'rgba(226,237,250,0.95)';
    ctx.fillText(x.sousTitre.replace(/'/g, '’'), X, y + 32, s.W);
  }
  if (bascule > 0) {
    ctx.globalAlpha = bascule;
    dessinerTitre(ctx, x.question, s.titre, 160, 74, mot(i.fin - 0.1), s.W);
  }
  ctx.globalAlpha = 1;

  dessinerChiffres(ctx, s, i);
  dessinerCadre(ctx, s, 0, 'CHALEUR', 'moyenne du jour le plus chaud', MOIS_CHAUD, ROUGE);
  dessinerCadre(ctx, s, 1, 'FROID', 'moyenne du jour le plus froid', MOIS_FROID, GLACIER);
  dessinerBulles(ctx, s, i);
  dessinerEpisode(ctx, s, i);
  dessinerDecennies(ctx, s, i);
  dessinerPied(ctx, { sources: SOURCES }, { taillePolices: 1, animFin: true, adresse: x.adresse }, { pied: s.pied }, { fin: i.fin }, logo, s.W);
  ctx.restore();
}

function dessinerChiffres(ctx: CanvasRenderingContext2D, s: SceneVagues, i: InstantVagues) {
  const y = s.chiffres;
  const pas = s.W > 900 ? 312 : 278;
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 100px ${TITRE}`;
  ctx.fillText(String(dateDe(i.n).getUTCFullYear()), X - 4, y + 92);
  const nb = (froid: boolean) => s.vagues.filter((v) => v.froid === froid && v.jour <= i.n).length;
  const depuis = `DEPUIS ${dateDe(s.debut).getUTCFullYear()}`;
  [{ v: nb(false), nom: 'DE CHALEUR', c: ROUGE }, { v: nb(true), nom: 'DE FROID', c: GLACIER }].forEach((k, q) => {
    const xc = X + 336 + q * pas;
    ctx.fillStyle = k.c;
    ctx.fillRect(xc - 20, y + 14, 5, 82);
    ctx.font = `800 92px ${CHIFFRES}`;
    ctx.fillText(String(k.v), xc, y + 92);
    const w = ctx.measureText(String(k.v)).width;
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 21px ${TEXTE}`;
    ctx.fillText(k.v > 1 ? 'VAGUES' : 'VAGUE', xc + w + 12, y + 40);
    ctx.fillText(k.nom, xc + w + 12, y + 65);
    ctx.font = `600 17px ${TEXTE}`;
    ctx.fillStyle = 'rgba(226,237,250,0.85)';
    ctx.fillText(depuis, xc + w + 12, y + 89);
  });
}

function dessinerCadre(ctx: CanvasRenderingContext2D, s: SceneVagues, k: 0 | 1, nom: string, precision: string, mois: [string, string][], c: string) {
  const { W } = s;
  const { y, h, graduations } = s.cadres[k];
  ctx.textAlign = 'left';
  ctx.fillStyle = c;
  ctx.font = `900 24px ${TITRE}`;
  ctx.fillText(nom, X, y - 12);
  let x = X + ctx.measureText(nom).width + 12;
  ctx.fillStyle = 'rgba(226,237,250,0.85)';
  ctx.font = `600 17px ${TEXTE}`;
  ctx.fillText(precision, x, y - 12);
  // Couleurs des mois, calées à droite.
  ctx.font = `700 17px ${TEXTE}`;
  x = X + W - mois.reduce((t, [m]) => t + ctx.measureText(m).width + 34, -15);
  for (const [m, cm] of mois) {
    ctx.fillStyle = cm;
    ctx.beginPath();
    ctx.arc(x + 7, y - 18, 7, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(m, x + 19, y - 12);
    x += ctx.measureText(m).width + 34;
  }
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  ctx.beginPath();
  ctx.roundRect(X + 46, y, W - 46, h, 12);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.13)';
  ctx.beginPath();
  for (const g of graduations) {
    ctx.moveTo(X + 46, g.y);
    ctx.lineTo(X + W, g.y);
  }
  const [a0, a1] = [dateDe(s.debut).getUTCFullYear(), dateDe(s.fin).getUTCFullYear()];
  for (let a = Math.ceil(a0 / 10) * 10; a <= a1; a += 10) {
    ctx.moveTo(s.xj(premierJanvier(a)), y);
    ctx.lineTo(s.xj(premierJanvier(a)), y + h);
  }
  ctx.stroke();
  ctx.font = `700 19px ${TEXTE}`;
  ctx.fillStyle = 'rgba(230,238,250,0.95)';
  ctx.textAlign = 'right';
  for (const g of graduations) ctx.fillText(g.texte, X + 38, g.y + 7);
  // Années sous le cadre du bas seulement : les deux cadres ont le même axe.
  if (k === 1) {
    ctx.textAlign = 'center';
    for (let a = Math.ceil(a0 / 10) * 10; a <= a1; a += 10) ctx.fillText(String(a), s.xj(premierJanvier(a)), y + h + 23);
  }
  ctx.textAlign = 'left';
}

function dessinerBulles(ctx: CanvasRenderingContext2D, s: SceneVagues, i: InstantVagues) {
  const derniere = String(dateDe(s.fin).getUTCFullYear());
  const visibles = s.bulles.filter((b) => b.v.jour <= i.n);
  const taille = (b: Bulle) => {
    const p = borne(i.age(b.v.jour) / 0.45);
    // Apparition : la bulle dépasse un peu sa taille puis se pose.
    const pose = p >= 1 ? 1 : doux(p) * (1 + 0.28 * Math.sin(p * Math.PI));
    const pouls = i.fin > 0.6 && i.fin < 1.8 && b.annee === derniere ? 1 + 0.1 * Math.sin(((i.fin - 0.6) / 0.6) * Math.PI) ** 2 : 1;
    return pose * pouls;
  };
  for (const b of visibles) {
    const neuf = 1 - borne(i.age(b.v.jour) / 0.9);
    ctx.save();
    ctx.globalAlpha = 0.62 + 0.3 * neuf;
    ctx.fillStyle = b.couleur;
    if (neuf > 0) {
      ctx.shadowColor = b.couleur;
      ctx.shadowBlur = 40 * neuf;
    }
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * taille(b), 0, 2 * Math.PI);
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = b.annee === derniere ? 3 : 1.4;
    ctx.strokeStyle = b.annee === derniere ? '#ffffff' : 'rgba(255,255,255,0.7)';
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const b of visibles) {
    if (!b.corps) continue;
    ctx.globalAlpha = borne(i.age(b.v.jour) / 0.3);
    ctx.font = `900 ${b.corps}px ${TEXTE}`;
    ctx.lineWidth = b.corps / 6;
    ctx.strokeStyle = 'rgba(9,16,34,0.75)';
    ctx.strokeText(b.annee, b.x, b.y + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(b.annee, b.x, b.y + 1);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (i.fin >= 0 || !Number.isFinite(i.t)) return;
  const xc = s.xj(i.n);
  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 14;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (const c of s.cadres) ctx.fillRect(xc - 1.5, c.y, 3, c.h);
  ctx.restore();
}

/** Fiche de l'épisode qui vient de se produire : dates, durée, jour le plus extrême. */
function dessinerEpisode(ctx: CanvasRenderingContext2D, s: SceneVagues, i: InstantVagues) {
  if (i.fin >= 0 || !Number.isFinite(i.t)) return;
  const v = s.episodes.filter((e) => e.jour <= i.n).sort((a, b) => b.jour - a.jour)[0];
  const age = v ? i.age(v.jour) : Infinity;
  if (!v || age > 2.2) return;
  const b = s.bulles.find((q) => q.v === v)!;
  const c = s.cadres[v.froid ? 1 : 0];
  const lignes = [`VAGUE DE ${v.froid ? 'FROID' : 'CHALEUR'}`, periode(v), `${v.duree} jours, jusqu’à ${nombre(v.extreme)}°C de moyenne`];
  ctx.save();
  ctx.globalAlpha = borne(age / 0.2) * borne((2.2 - age) / 0.3);
  ctx.font = `900 27px ${TITRE}`;
  let w = ctx.measureText(lignes[1]).width;
  ctx.font = `700 20px ${TEXTE}`;
  w = Math.max(w, ctx.measureText(lignes[2]).width) + 40;
  const h = 118;
  // À droite de la bulle tant qu'il y a la place (rien n'y est encore arrivé), sinon à gauche.
  const x = b.x + b.r + 18 + w <= X + s.W ? b.x + b.r + 18 : Math.max(X + 50, b.x - b.r - 18 - w);
  const y = Math.max(c.y + 6, Math.min(c.y + c.h - h - 6, b.y - h / 2));
  ctx.fillStyle = 'rgba(9,16,34,0.9)';
  ctx.strokeStyle = DORE;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = v.froid ? GLACIER : ROUGE;
  ctx.font = `800 18px ${TEXTE}`;
  ctx.fillText(lignes[0], x + 20, y + 32);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 27px ${TITRE}`;
  ctx.fillText(lignes[1], x + 20, y + 66);
  ctx.font = `700 20px ${TEXTE}`;
  ctx.fillText(lignes[2], x + 20, y + 97);
  ctx.restore();
}

function dessinerDecennies(ctx: CanvasRenderingContext2D, s: SceneVagues, i: InstantVagues) {
  const { W } = s;
  const { y, h, liste, max } = s.decennies;
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 21px ${TEXTE}`;
  const titre = 'JOURS DE VAGUE PAR AN';
  ctx.fillText(titre, X, y - 18);
  const xt = X + ctx.measureText(titre).width + 12;
  ctx.font = `600 17px ${TEXTE}`;
  ctx.fillStyle = 'rgba(226,237,250,0.85)';
  ctx.fillText('en moyenne sur chaque période', xt, y - 18);
  const pas = W / liste.length;
  ctx.textAlign = 'center';
  liste.forEach((d, k) => {
    const x = X + k * pas;
    const bout = Math.min(i.n, d.fin);
    [false, true].forEach((froid, q) => {
      const v = bout < d.debut ? 0 : joursEntre(s.vagues, froid, d.debut, bout) / d.ans;
      const hb = Math.max(2, (v / max) * (h - 26));
      const bx = x + pas / 2 + (q ? 3 : -3 - pas * 0.36);
      ctx.fillStyle = froid ? '#4fa3f7' : '#ff7a2f';
      ctx.fillRect(bx, y + h - hb, pas * 0.36, hb);
      if (i.n < d.debut) return;
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 24px ${CHIFFRES}`;
      ctx.fillText(v ? nombre(v) : '0', bx + pas * 0.18, y + h - hb - 7);
    });
    ctx.fillStyle = i.n >= d.debut ? 'rgba(230,238,250,0.95)' : 'rgba(230,238,250,0.4)';
    ctx.font = `700 18px ${TEXTE}`;
    ctx.fillText(d.nom, x + pas / 2, y + h + 23);
  });
  ctx.textAlign = 'left';
}
