import { borne, CHIFFRES, DORE, dessinerPied, dessinerTitre, doux, GLACIER, TEXTE, TITRE } from '@/lib/climat-video/habillage';
import { FORMATS_VAGUES, type FormatVagues } from '@/lib/vagues/dessin';
import { nombre } from '@/lib/vagues/donnees';
import { ecart, nomMois, partielle, recordJusque, type FicheMondiale, type Prevision, type SerieMondiale } from './donnees';

/**
 * Une barre par année depuis 1850, du bleu au rouge, puis la prévision de l'année qui vient, hachurée, avec sa fourchette. Au-dessus,
 * l'année, son écart et le record du moment ; en dessous, les mêmes années en rayures. Aperçu, image et vidéo passent par ce dessin.
 */
export const FORMATS_MONDE = FORMATS_VAGUES;
export type FormatMonde = FormatVagues;
const X = 56;
/** Bord gauche du graphique : les graduations (« +1,5°C ») se placent avant. */
const GAUCHE = X + 62;
const MARGE = 8;
const ROUGE = '#ff8a4c';
const PREVU = 'rgba(216,16,43,0.45)';

export interface TextesMonde {
  titre: string;
  sousTitre: string;
  question: string;
  adresse: string;
}
export interface DonneesMonde {
  serie: SerieMondiale;
  prevision: Prevision | null;
  fiches: FicheMondiale[];
  bilan: string[];
  sources: string[];
}
export interface SceneMonde {
  L: number;
  H: number;
  W: number;
  titre: number;
  chiffres: number;
  /** Cadre du graphique, ordonnée d'un écart, graduations. */
  y: number;
  h: number;
  yv: (v: number) => number;
  graduations: { y: number; texte: string }[];
  /** Années publiées, et barres en tout (la prévision en plus). */
  nObs: number;
  n: number;
  /** Bord gauche et largeur de la place de l'indice k : la prévision vient après un intervalle, trois fois plus large qu'une année. */
  xg: (k: number) => number;
  place: (k: number) => number;
  /** Moyenne 1961-1990 : le blanc de la palette, comme dans les rayures du réchauffement. */
  centre: number;
  rayures: { y: number; h: number };
  pied: number;
  d: DonneesMonde;
}

export function preparerScene(f: FormatMonde, d: DonneesMonde): SceneMonde {
  const { W } = f;
  const s = d.serie;
  const pied = f.H - f.bas - 100;
  const chiffres = f.haut + 176;
  const hR = f.H > 1500 ? 92 : 58;
  const yR = pied - 50 - hR;
  const y = chiffres + 194;
  const h = yR - 96 - y;
  const nObs = s.annees.length;
  const n = nObs + (d.prevision ? 1 : 0);
  const pas = (X + W - GAUCHE - 2 * MARGE) / (nObs + (d.prevision ? 4 : 0));
  const xg = (k: number) => GAUCHE + MARGE + (k < nObs ? k : nObs + 1) * pas;
  const place = (k: number) => (k < nObs ? 1 : 3) * pas;
  const lo = Math.min(-0.3, Math.min(...s.valeurs) - 0.1);
  const hi = Math.max(1.75, ...s.valeurs.map((v) => v + 0.25), d.prevision ? d.prevision.haut + 0.25 : -Infinity);
  const yv = (v: number) => y + h - ((v - lo) / (hi - lo)) * h;
  const graduations = [];
  for (let v = Math.ceil(lo * 2) / 2; v <= hi + 1e-9; v += 0.5) {
    const t = Math.round(v * 10) / 10;
    // Pas de graduation collée au bord haut, sous le nom du graphique.
    if (yv(t) < y + 14) continue;
    graduations.push({ y: yv(t), texte: t === 0 ? '0°C' : `${t > 0 ? '+' : ''}${nombre(t, Number.isInteger(t) ? 0 : 1)}°C` });
  }
  const ref = s.valeurs.filter((_, k) => s.annees[k] >= 1961 && s.annees[k] <= 1990);
  const centre = ref.length ? ref.reduce((t, v) => t + v, 0) / ref.length : 0.36;
  return { L: f.L, H: f.H, W, titre: f.haut, chiffres, y, h, yv, graduations, nObs, n, xg, place, centre, rayures: { y: yR, h: hR }, pied, d };
}

export interface InstantMonde {
  /** Barres montrées, en fractions (Infinity : affiche complète). */
  u: number;
  /** Secondes depuis le début (Infinity : affiche) et depuis le début de la séquence finale (-1 : pas encore). */
  t: number;
  fin: number;
  /** Secondes écoulées depuis que la barre d'indice k a commencé à monter. */
  age: (k: number) => number;
}

const melange = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * borne(t))).join(',')})`;
};
/** Du bleu au rouge, plus vif au chaud pour rester lisible sur le fond sombre. */
const PALETTE: [number, string][] = [
  [-1, '#2f6fd0'],
  [-0.5, '#7fb6ec'],
  [0, '#e9eff6'],
  [0.35, '#fdc4a8'],
  [0.65, '#fb7b53'],
  [0.85, '#f0432c'],
  [1, '#d8102b'],
];
export function couleurEcart(v: number, centre: number) {
  // Plus d'écart au chaud qu'au froid : les années récentes restent distinctes les unes des autres.
  const t = Math.max(-1, Math.min(1, v < centre ? (v - centre) / 0.6 : (v - centre) / 1.15));
  let k = 1;
  while (k < PALETTE.length - 1 && PALETTE[k][0] < t) k++;
  const [[t0, c0], [t1, c1]] = [PALETTE[k - 1], PALETTE[k]];
  return melange(c0, c1, (t - t0) / (t1 - t0));
}
const teinteTexte = (v: number) => (v > 0.05 ? ROUGE : v < -0.05 ? GLACIER : '#ffffff');

const anneeDe = (s: SceneMonde, k: number) => (k < s.nObs ? s.d.serie.annees[k] : s.d.prevision!.annee);
const valeurDe = (s: SceneMonde, k: number) => (k < s.nObs ? s.d.serie.valeurs[k] : s.d.prevision!.centrale);
const centreDe = (s: SceneMonde, k: number) => s.xg(k) + s.place(k) / 2;
/** Écart montré pour l'indice k : la barre en cours monte de 0 à sa valeur. */
function montee(s: SceneMonde, k: number, vu: number) {
  if (k >= vu) return null;
  return valeurDe(s, k) * doux(Math.min(1, vu - k));
}

export function dessinerMonde(ctx: CanvasRenderingContext2D, s: SceneMonde, x: TextesMonde, i: InstantMonde, logo: HTMLImageElement | null) {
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

  const vu = Math.min(s.n, i.u);
  // À la fin, le bilan prend la place des chiffres de l'année : il ne cache aucune barre.
  const bilan = !Number.isFinite(i.t) ? 1 : i.fin < 0 ? 0 : doux((i.fin - 0.25) / 0.7);
  if (bilan < 1) {
    ctx.save();
    ctx.globalAlpha = 1 - bilan;
    dessinerChiffres(ctx, s, vu);
    ctx.restore();
  }
  dessinerGraphique(ctx, s, vu, i);
  if (bilan > 0) dessinerCarteBilan(ctx, s, bilan);
  dessinerFiche(ctx, s, i);
  dessinerRayures(ctx, s, vu);
  dessinerPied(ctx, { sources: s.d.sources }, { taillePolices: 1, animFin: true, adresse: x.adresse }, { pied: s.pied }, { fin: i.fin }, logo, s.W);
  ctx.restore();
}

function dessinerChiffres(ctx: CanvasRenderingContext2D, s: SceneMonde, vu: number) {
  const k = Math.max(0, Math.min(s.n - 1, Math.ceil(vu) - 1));
  const prevision = k >= s.nObs;
  const annee = anneeDe(s, k);
  // Valeur exacte de l'année dès qu'elle paraît : seule la barre monte, une image arrêtée ne montre jamais un chiffre intermédiaire.
  const v = valeurDe(s, k);
  // Record des années complètes montrées, celle en cours comprise.
  const rec = vu > 0 ? recordJusque(s.d.serie, Math.min(s.nObs - 1, k)) : null;
  const blocs = [
    { texte: ecart(v), lignes: prevision ? ['PRÉVISION', 'MET OFFICE'] : ['ÉCART À', '1850-1900'], couleur: prevision ? DORE : teinteTexte(v) },
    ...(rec ? [{ texte: ecart(rec.v), lignes: ['RECORD', `EN ${rec.annee}`], couleur: ROUGE }] : []),
  ];
  ctx.font = `900 100px ${TITRE}`;
  const wAnnee = ctx.measureText(String(annee)).width + 40;
  const mesures = blocs.map((b) => {
    ctx.font = `800 92px ${CHIFFRES}`;
    const w1 = ctx.measureText(b.texte).width;
    ctx.font = `800 21px ${TEXTE}`;
    const w2 = Math.max(...b.lignes.map((l) => ctx.measureText(l).width));
    return { ...b, w1, w: w1 + 12 + w2 + 34 };
  });
  const z = Math.min(1, s.W / (wAnnee + mesures.reduce((t, b) => t + b.w, 0)));
  ctx.save();
  ctx.translate(X - 4, s.chiffres);
  ctx.scale(z, z);
  ctx.fillStyle = prevision ? DORE : '#ffffff';
  ctx.font = `900 100px ${TITRE}`;
  ctx.fillText(String(annee), 0, 92);
  if (!prevision && partielle(s.d.serie) && k === s.nObs - 1) {
    ctx.font = `700 19px ${TEXTE}`;
    ctx.fillStyle = 'rgba(226,237,250,0.85)';
    ctx.fillText(`janvier à ${nomMois(s.d.serie.dernierMois)}`, 4, 118);
  }
  let xc = wAnnee + 20;
  for (const b of mesures) {
    ctx.fillStyle = b.couleur;
    ctx.fillRect(xc - 20, 14, 5, 82);
    ctx.font = `800 92px ${CHIFFRES}`;
    ctx.fillText(b.texte, xc, 92);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 21px ${TEXTE}`;
    b.lignes.forEach((l, q) => ctx.fillText(l, xc + b.w1 + 12, 40 + q * 25));
    xc += b.w;
  }
  ctx.restore();
}

function dessinerGraphique(ctx: CanvasRenderingContext2D, s: SceneMonde, vu: number, i: InstantMonde) {
  const { W, y, h, yv, d } = s;
  const droite = X + W;
  ctx.textAlign = 'left';
  ctx.fillStyle = ROUGE;
  ctx.font = `900 24px ${TITRE}`;
  const nom = 'TEMPÉRATURE DU GLOBE';
  ctx.fillText(nom, X, y - 14);
  const xt = X + ctx.measureText(nom).width + 12;
  ctx.fillStyle = 'rgba(226,237,250,0.85)';
  ctx.font = `600 17px ${TEXTE}`;
  ctx.fillText('écart à la moyenne 1850-1900, année par année', xt, y - 14, droite - xt);

  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  ctx.beginPath();
  ctx.roundRect(GAUCHE, y, droite - GAUCHE, h, 12);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.13)';
  ctx.beginPath();
  for (const g of s.graduations) {
    ctx.moveTo(GAUCHE, g.y);
    ctx.lineTo(droite, g.y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.moveTo(GAUCHE, yv(0));
  ctx.lineTo(droite, yv(0));
  ctx.stroke();
  ctx.font = `700 19px ${TEXTE}`;
  ctx.fillStyle = 'rgba(230,238,250,0.95)';
  ctx.textAlign = 'right';
  for (const g of s.graduations) ctx.fillText(g.texte, GAUCHE - 6, g.y + 7);
  ctx.textAlign = 'left';

  // Repère de 1,5°C, à gauche : les barres de cette époque sont loin dessous.
  const y15 = yv(1.5);
  ctx.save();
  ctx.strokeStyle = DORE;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.moveTo(GAUCHE, y15);
  ctx.lineTo(droite, y15);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = DORE;
  ctx.font = `800 19px ${TEXTE}`;
  ctx.fillText('+1,5°C : limite de l’accord de Paris', GAUCHE + 12, y15 - 10);

  const enCours = Math.ceil(vu) - 1;
  const incomplete = partielle(d.serie);
  for (let k = 0; k < s.n; k++) {
    const v = montee(s, k, vu);
    if (v === null) continue;
    const [y0, y1] = [yv(0), yv(v)];
    const w = s.place(k) * 0.8;
    const xb = s.xg(k) + (s.place(k) - w) / 2;
    const [haut, hauteur] = [Math.min(y0, y1), Math.max(1.5, Math.abs(y1 - y0))];
    if (k >= s.nObs) {
      dessinerPrevision(ctx, s, xb, w, haut, hauteur, i.age(k));
      continue;
    }
    const enCoursDAnnee = incomplete && k === s.nObs - 1;
    ctx.save();
    ctx.globalAlpha = enCoursDAnnee ? 0.8 : 1;
    ctx.fillStyle = couleurEcart(d.serie.valeurs[k], s.centre);
    if (k === enCours && vu < s.n) {
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 18;
    }
    ctx.fillRect(xb, haut, w, hauteur);
    ctx.restore();
    if (enCoursDAnnee) {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(xb - 0.5, haut, w + 1, hauteur);
      ctx.restore();
    }
  }
  // Repère de l'année en cours pendant le défilement.
  if (vu < s.n && enCours >= 0) {
    ctx.save();
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 14;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(centreDe(s, enCours) - 1, y, 2, h);
    ctx.restore();
  }
  ctx.font = `700 19px ${TEXTE}`;
  ctx.fillStyle = 'rgba(230,238,250,0.95)';
  ctx.textAlign = 'center';
  const derniere = d.serie.annees[s.nObs - 1];
  d.serie.annees.forEach((a, k) => {
    if (a % 25 === 0 && a <= derniere - 12) ctx.fillText(String(a), centreDe(s, k), y + h + 24);
  });
  if (d.prevision) {
    ctx.fillStyle = DORE;
    ctx.font = `800 19px ${TEXTE}`;
    ctx.fillText(String(d.prevision.annee), centreDe(s, s.nObs), y + h + 24);
  }
  ctx.textAlign = 'left';
}

/** Barre de la prévision : hachurée, puis sa fourchette une fois montée. */
function dessinerPrevision(ctx: CanvasRenderingContext2D, s: SceneMonde, xb: number, w: number, haut: number, hauteur: number, age: number) {
  const p = s.d.prevision!;
  ctx.save();
  ctx.fillStyle = PREVU;
  ctx.shadowColor = DORE;
  ctx.shadowBlur = 16;
  ctx.fillRect(xb, haut, w, hauteur);
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.rect(xb, haut, w, hauteur);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,201,77,0.8)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let yy = haut - w; yy < haut + hauteur + w; yy += 7) {
    ctx.moveTo(xb, yy + w);
    ctx.lineTo(xb + w, yy);
  }
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = DORE;
  ctx.lineWidth = 2;
  ctx.strokeRect(xb, haut, w, hauteur);
  ctx.restore();
  const a = Number.isFinite(age) ? borne((age - 0.6) / 0.4) : 1;
  if (a <= 0) return;
  const xc = xb + w / 2;
  const [yb, yh] = [s.yv(p.bas), s.yv(p.haut)];
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(xc, yb);
  ctx.lineTo(xc, yh);
  for (const yy of [yb, yh]) {
    ctx.moveTo(xc - w / 2 - 4, yy);
    ctx.lineTo(xc + w / 2 + 4, yy);
  }
  ctx.stroke();
  ctx.restore();
}

function dessinerRayures(ctx: CanvasRenderingContext2D, s: SceneMonde, vu: number) {
  const { y, h } = s.rayures;
  const droite = X + s.W;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 21px ${TEXTE}`;
  const titre = 'LES ANNÉES EN RAYURES';
  ctx.fillText(titre, X, y - 18);
  const xt = X + ctx.measureText(titre).width + 12;
  ctx.font = `600 17px ${TEXTE}`;
  ctx.fillStyle = 'rgba(226,237,250,0.85)';
  ctx.fillText('du bleu (plus froid) au rouge (plus chaud)', xt, y - 18, droite - xt);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(GAUCHE, y, droite - GAUCHE, h, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.clip();
  const incomplete = partielle(s.d.serie);
  for (let k = 0; k < s.n && k < vu; k++) {
    ctx.globalAlpha = doux(Math.min(1, vu - k)) * (incomplete && k === s.nObs - 1 ? 0.8 : 1);
    const [xr, wr] = [s.xg(k), s.place(k)];
    if (k < s.nObs) {
      ctx.fillStyle = couleurEcart(s.d.serie.valeurs[k], s.centre);
      // Un peu plus large qu'une année : pas de fil sombre entre deux rayures.
      ctx.fillRect(xr, y, wr + 0.6, h);
      continue;
    }
    ctx.fillStyle = PREVU;
    ctx.fillRect(xr, y, wr, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(xr, y, wr, h);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,201,77,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let yy = y - wr; yy < y + h + wr; yy += 7) {
      ctx.moveTo(xr, yy + wr);
      ctx.lineTo(xr + wr, yy);
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** Fiche de l'année marquante que la vidéo vient d'atteindre, posée au-dessus des barres, à gauche de la sienne. */
function dessinerFiche(ctx: CanvasRenderingContext2D, s: SceneMonde, i: InstantMonde) {
  // Pas de fiche sur l'affiche ; dans la vidéo, la dernière finit son temps pendant la séquence finale (elle ne couvre que le graphique).
  if (!Number.isFinite(i.t)) return;
  const der = s.d.fiches
    .map((f) => ({ f, k: f.prevision ? s.nObs : s.d.serie.annees.indexOf(f.annee) }))
    .filter((x) => x.k >= 0 && x.k < s.n && x.k < i.u)
    .sort((p, q) => q.k - p.k)[0];
  if (!der) return;
  const age = i.age(der.k);
  if (age > 2.4) return;
  const { f } = der;
  ctx.save();
  ctx.globalAlpha = borne(age / 0.2) * borne((2.4 - age) / 0.3);
  ctx.font = `900 30px ${TITRE}`;
  let w = ctx.measureText(f.lignes[1]).width;
  ctx.font = `700 20px ${TEXTE}`;
  w = Math.max(w, ctx.measureText(f.lignes[2]).width);
  ctx.font = `800 18px ${TEXTE}`;
  w = Math.max(w, ctx.measureText(f.lignes[0]).width) + 40;
  const hc = 120;
  const x = Math.max(GAUCHE + 6, Math.min(X + s.W - w - 4, s.xg(der.k) - w - 16));
  const yc = Math.max(s.y + 6, Math.min(s.y + s.h - hc - 6, s.yv(valeurDe(s, der.k)) - hc - 14));
  ctx.fillStyle = 'rgba(9,16,34,0.92)';
  ctx.strokeStyle = DORE;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, yc, w, hc, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = f.prevision ? DORE : ROUGE;
  ctx.font = `800 18px ${TEXTE}`;
  ctx.fillText(f.lignes[0], x + 20, yc + 32);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 30px ${TITRE}`;
  ctx.fillText(f.lignes[1], x + 20, yc + 68);
  ctx.font = `700 20px ${TEXTE}`;
  ctx.fillText(f.lignes[2], x + 20, yc + 99);
  ctx.restore();
}

/** Carte du bilan, à la place des chiffres de l'année : le record en rouge, la prévision en doré. */
function dessinerCarteBilan(ctx: CanvasRenderingContext2D, s: SceneMonde, a: number) {
  const lignes = s.d.bilan;
  if (!lignes.length) return;
  let taille = Math.min(32, Math.floor((142 - 30) / (lignes.length * 1.3)));
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = `800 ${taille}px ${TEXTE}`;
  const large = Math.max(...lignes.map((l) => ctx.measureText(l).width));
  if (large + 48 > s.W) {
    taille = Math.floor((taille * (s.W - 48)) / large);
    ctx.font = `800 ${taille}px ${TEXTE}`;
  }
  const pasLigne = taille * 1.3;
  const w = Math.min(s.W, Math.max(...lignes.map((l) => ctx.measureText(l).width)) + 48);
  const h = 26 + lignes.length * pasLigne;
  const [x, y] = [X - 4, s.chiffres + 6];
  ctx.fillStyle = 'rgba(9,16,34,0.88)';
  ctx.strokeStyle = DORE;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  lignes.forEach((l, k) => {
    ctx.fillStyle = k === 0 ? ROUGE : l.includes('prévu') ? DORE : '#ffffff';
    ctx.fillText(l, x + 24, y + 13 + pasLigne * (k + 0.5) + taille * 0.36);
  });
  ctx.restore();
}
