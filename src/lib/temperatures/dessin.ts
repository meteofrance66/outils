import { borne, CHIFFRES, DORE, dessinerPied, dessinerTitre, doux, GLACIER, TEXTE, TITRE } from '@/lib/climat-video/habillage';
import { FORMATS_VAGUES, type FormatVagues } from '@/lib/vagues/dessin';
import { nombre } from '@/lib/vagues/donnees';
import { texteValeur, type DonneesTheme, type Fiche, type Panneau } from './themes';

/**
 * Une barre par année, de 1959 à aujourd'hui, pour un thème (jours de gel, nuits tropicales, canicules…) ou deux séries (chaleur et froid
 * extrêmes). Au-dessus, l'année et sa valeur ; en dessous, la moyenne de chaque décennie. Aperçu, image et vidéo passent par ce dessin.
 */
export const FORMATS_TEMPERATURES = FORMATS_VAGUES;
export type FormatTemperatures = FormatVagues;
const X = 56;
const ROUGE = '#ff8a4c';

export interface TextesTemperatures {
  titre: string;
  sousTitre: string;
  question: string;
  adresse: string;
}
interface Cadre {
  p: Panneau;
  y: number;
  h: number;
  /** Ordonnée d'une valeur. */
  yv: (v: number) => number;
  graduations: { y: number; texte: string }[];
  min: number;
  max: number;
}
export interface SceneTemperatures {
  L: number;
  H: number;
  W: number;
  titre: number;
  chiffres: number;
  cadres: Cadre[];
  /** Centre de la barre de l'année d'indice i, et largeur d'une barre. */
  xi: (i: number) => number;
  largeur: number;
  decennies: { y: number; h: number; liste: { a: number; b: number; nom: string }[] };
  pied: number;
  d: DonneesTheme;
}

/** Graduations rondes entre lo et hi, environ `n` lignes ; des nombres entiers pour compter des jours. */
function pasRond(etendue: number, n: number, entier: boolean) {
  const brut = Math.max(etendue / n, entier ? 1 : 0.1);
  const p = 10 ** Math.floor(Math.log10(brut));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= brut && (!entier || Number.isInteger(k))) ?? 10 * p;
}

export function preparerScene(f: FormatTemperatures, d: DonneesTheme): SceneTemperatures {
  const { W } = f;
  const pied = f.H - f.bas - 100;
  const chiffres = f.haut + 176;
  const hDec = f.H > 1500 ? 128 : 104;
  const yDec = pied - 48 - hDec;
  const haut = chiffres + 158;
  const n = d.annees.length;
  const marge = 8;
  const pas = (W - 46 - 2 * marge) / n;
  const xi = (i: number) => X + 46 + marge + (i + 0.5) * pas;
  const place = yDec - 92 - haut;
  const ecartCadres = 58;
  const hCadre = d.panneaux.length > 1 ? (place - ecartCadres) / 2 : place;
  const cadres = d.panneaux.map((p, k): Cadre => {
    const y = haut + 34 + k * (hCadre + ecartCadres);
    const h = hCadre - 34;
    const vals = p.valeurs.filter((v): v is number => v !== null);
    const [vmin, vmax] = [Math.min(...vals), Math.max(...vals)];
    let [lo, hi] = p.sens === 'haut' ? [p.base, Math.max(p.base + 1, vmax)] : p.sens === 'bas' ? [Math.min(p.base - 1, vmin), p.base] : [Math.min(-0.5, vmin), Math.max(0.5, vmax)];
    // Place pour le chiffre au bout de la barre.
    const marges = (hi - lo) * 0.1;
    if (p.sens !== 'bas') hi += marges;
    if (p.sens !== 'haut') lo -= marges;
    const yv = (v: number) => y + h - ((v - lo) / (hi - lo)) * h;
    const saut = pasRond(hi - lo, h > 400 ? 5 : 3, !p.degres);
    const graduations = [];
    for (let v = Math.ceil(lo / saut) * saut; v <= hi + 1e-9; v += saut) {
      const t = Math.round(v * 100) / 100;
      graduations.push({ y: yv(t), texte: p.degres ? `${t > 0 && p.sens === 'ecart' ? '+' : ''}${nombre(t, Number.isInteger(t) ? 0 : 1)}°` : nombre(t, 0) });
    }
    return { p, y, h, yv, graduations, min: vmin, max: vmax };
  });
  // Décennies : l'année en cours, incomplète, n'entre dans aucune moyenne.
  const liste = [];
  const [a0, a1] = [d.annees[0], d.partielle ? d.annees[n - 1] - 1 : d.annees[n - 1]];
  for (let a = Math.ceil(a0 / 10) * 10; a <= a1; a += 10) {
    const b = Math.min(a1, a + 9);
    liste.push({ a, b, nom: b > a ? `${a}-${b}` : String(a) });
  }
  return { L: f.L, H: f.H, W, titre: f.haut, chiffres, cadres, xi, largeur: Math.max(3, pas * 0.74), decennies: { y: yDec, h: hDec, liste }, pied, d };
}

export interface InstantTemperatures {
  /** Années montrées, en fractions : 2,5 = deux barres et la moitié de la troisième (Infinity : affiche complète). */
  u: number;
  /** Secondes depuis le début (Infinity : affiche) et depuis le début de la séquence finale (-1 : pas encore). */
  t: number;
  fin: number;
  /** Secondes écoulées depuis que la barre d'indice i a commencé à monter. */
  age: (i: number) => number;
}

const melange = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * borne(t))).join(',')})`;
};
/** Couleur d'une barre selon sa valeur dans la série. */
function teinte(c: Cadre, v: number) {
  const { p } = c;
  if (p.sens === 'ecart') {
    const m = Math.max(Math.abs(c.min), Math.abs(c.max), 0.1);
    return v >= 0 ? melange('#fddbc7', p.couleurs[1], v / m) : melange('#d1e5f0', p.couleurs[0], -v / m);
  }
  const t = (v - c.min) / Math.max(1e-9, c.max - c.min);
  return melange(p.couleurs[0], p.couleurs[1], p.sens === 'bas' ? 1 - t : t);
}

export function dessinerTemperatures(ctx: CanvasRenderingContext2D, s: SceneTemperatures, x: TextesTemperatures, i: InstantTemperatures, logo: HTMLImageElement | null) {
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

  const n = s.d.annees.length;
  const vu = Math.min(n, i.u);
  // À la fin, le bilan prend la place des chiffres de l'année : il ne cache aucune barre.
  const bilan = !Number.isFinite(i.t) ? 1 : i.fin < 0 ? 0 : doux((i.fin - 0.25) / 0.7);
  if (bilan < 1) {
    ctx.save();
    ctx.globalAlpha = 1 - bilan;
    dessinerChiffres(ctx, s, vu);
    ctx.restore();
  }
  s.cadres.forEach((c, k) => dessinerCadre(ctx, s, c, k === s.cadres.length - 1, vu));
  if (bilan > 0) dessinerBilan(ctx, s, bilan);
  dessinerFiche(ctx, s, i);
  dessinerDecennies(ctx, s, vu);
  dessinerPied(ctx, { sources: s.d.sources }, { taillePolices: 1, animFin: true, adresse: x.adresse }, { pied: s.pied }, { fin: i.fin }, logo, s.W);
  ctx.restore();
}

/** Valeur d'une année affichée à l'instant : la barre en cours monte de 0 à sa valeur. */
function montee(c: Cadre, k: number, vu: number): number | null {
  const v = c.p.valeurs[k];
  if (v === null || k >= vu) return null;
  const f = doux(Math.min(1, vu - k));
  const depart = c.p.sens === 'ecart' ? 0 : c.p.base;
  return depart + (v - depart) * f;
}

function dessinerChiffres(ctx: CanvasRenderingContext2D, s: SceneTemperatures, vu: number) {
  const y = s.chiffres;
  const n = s.d.annees.length;
  const k = Math.max(0, Math.min(n - 1, Math.ceil(vu) - 1));
  const annee = s.d.annees[k];
  // Mise en page d'abord mesurée, puis réduite si elle dépasse la largeur utile.
  ctx.font = `900 100px ${TITRE}`;
  const wAnnee = ctx.measureText(String(annee)).width + 40;
  const blocs = s.cadres.map((c) => {
    // Valeur exacte de l'année dès qu'elle paraît : seule la barre monte, une image arrêtée ne montre jamais un chiffre intermédiaire.
    const v = k < vu ? c.p.valeurs[k] : null;
    const texte = v === null ? '–' : texteValeur(c.p, v);
    ctx.font = `800 92px ${CHIFFRES}`;
    const w1 = ctx.measureText(texte).width;
    ctx.font = `800 21px ${TEXTE}`;
    const date = c.p.dates?.[k];
    const lignes = [c.p.court, date ? `LE ${date.toUpperCase()}` : c.p.degres ? '' : `EN ${annee}`].filter(Boolean);
    const w2 = Math.max(...lignes.map((l) => ctx.measureText(l).width));
    return { c, texte, lignes, w: w1 + 12 + w2 + 34, w1 };
  });
  const total = wAnnee + blocs.reduce((t, b) => t + b.w, 0);
  const z = Math.min(1, s.W / total);
  ctx.save();
  ctx.translate(X - 4, y);
  ctx.scale(z, z);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 100px ${TITRE}`;
  ctx.fillText(String(annee), 0, 92);
  if (s.d.partielle && k === n - 1) {
    ctx.font = `700 19px ${TEXTE}`;
    ctx.fillStyle = 'rgba(226,237,250,0.85)';
    ctx.fillText(`jusqu’au ${s.d.fin.slice(8, 10)}/${s.d.fin.slice(5, 7)}`, 4, 118);
  }
  let xc = wAnnee + 20;
  for (const b of blocs) {
    const couleur = b.c.p.sens === 'bas' || (s.d.froid && b.c.p.sens === 'haut') ? GLACIER : ROUGE;
    ctx.fillStyle = couleur;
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

function dessinerCadre(ctx: CanvasRenderingContext2D, s: SceneTemperatures, c: Cadre, dernier: boolean, vu: number) {
  const { W, d } = s;
  const { p, y, h, yv, graduations } = c;
  const n = d.annees.length;
  ctx.textAlign = 'left';
  ctx.fillStyle = p.sens === 'bas' || (d.froid && p.sens === 'haut') ? GLACIER : ROUGE;
  ctx.font = `900 24px ${TITRE}`;
  ctx.fillText(p.nom, X, y - 12);
  let xt = X + ctx.measureText(p.nom).width + 12;
  ctx.fillStyle = 'rgba(226,237,250,0.85)';
  ctx.font = `600 17px ${TEXTE}`;
  ctx.fillText(p.precision, xt, y - 12, X + W - xt);
  if (p.nomFort && p.couleurFort) {
    // Légende de la part la plus forte, calée à droite.
    ctx.font = `700 17px ${TEXTE}`;
    xt = X + W - ctx.measureText(p.nomFort).width - 22;
    ctx.fillStyle = p.couleurFort;
    ctx.fillRect(xt, y - 26, 14, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(p.nomFort, xt + 20, y - 13);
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
  ctx.stroke();
  if (p.sens === 'ecart') {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.moveTo(X + 46, yv(0));
    ctx.lineTo(X + W, yv(0));
    ctx.stroke();
  }
  ctx.font = `700 19px ${TEXTE}`;
  ctx.fillStyle = 'rgba(230,238,250,0.95)';
  ctx.textAlign = 'right';
  for (const g of graduations) ctx.fillText(g.texte, X + 38, g.y + 7);
  ctx.textAlign = 'left';

  const enCours = Math.ceil(vu) - 1;
  for (let k = 0; k < n; k++) {
    const v = montee(c, k, vu);
    if (v === null) continue;
    const depart = p.sens === 'ecart' ? 0 : p.base;
    const [y0, y1] = [yv(depart), yv(v)];
    const xb = s.xi(k) - s.largeur / 2;
    const partielle = d.partielle && k === n - 1;
    ctx.save();
    ctx.globalAlpha = partielle ? 0.8 : 1;
    ctx.fillStyle = teinte(c, p.valeurs[k]!);
    if (k === enCours && vu < n) {
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 18;
    }
    ctx.fillRect(xb, Math.min(y0, y1), s.largeur, Math.max(1.5, Math.abs(y1 - y0)));
    const fort = p.fort?.[k];
    if (fort && p.couleurFort && p.valeurs[k]) {
      // Part la plus forte, au pied de la barre, à la même vitesse de montée.
      const part = (fort / p.valeurs[k]!) * (v - depart);
      ctx.shadowBlur = 0;
      ctx.fillStyle = p.couleurFort;
      ctx.fillRect(xb, yv(depart + part), s.largeur, yv(depart) - yv(depart + part));
    }
    ctx.restore();
    if (partielle) {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(xb, Math.min(y0, y1), s.largeur, Math.max(1.5, Math.abs(y1 - y0)));
      ctx.restore();
    }
  }
  if (d.vide) {
    ctx.font = `800 34px ${TEXTE}`;
    ctx.fillStyle = 'rgba(226,237,250,0.9)';
    ctx.textAlign = 'center';
    ctx.fillText(d.vide, X + 46 + (W - 46) / 2, y + h / 2, W - 80);
    ctx.textAlign = 'left';
  }
  // Repère de l'année en cours pendant le défilement.
  if (vu < n && enCours >= 0) {
    ctx.save();
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 14;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(s.xi(enCours) - 1, y, 2, h);
    ctx.restore();
  }
  if (dernier) {
    ctx.font = `700 19px ${TEXTE}`;
    ctx.fillStyle = 'rgba(230,238,250,0.95)';
    ctx.textAlign = 'center';
    d.annees.forEach((a, k) => {
      if (a % 10 === 0) ctx.fillText(String(a), s.xi(k), y + h + 23);
    });
    ctx.textAlign = 'left';
  }
}

/** Fin de la vidéo et affiche : la moyenne d'autrefois et celle des dix dernières années, tracées sur leurs périodes. */
function dessinerBilan(ctx: CanvasRenderingContext2D, s: SceneTemperatures, a: number) {
  const { d } = s;
  const c = s.cadres[0];
  if (d.panneaux.length > 1) return dessinerCarteBilan(ctx, s, a);
  const periodes = d.bilan
    .map((t) => t.match(/^(\d{4})-(\d{4})/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => [Number(m[1]), Number(m[2])] as [number, number]);
  const moyenneDe = (p: [number, number]) => {
    const v = d.annees.map((an, k) => (an >= p[0] && an <= p[1] ? c.p.valeurs[k] : null)).filter((x): x is number => x !== null);
    return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null;
  };
  ctx.save();
  ctx.globalAlpha = a;
  periodes.forEach((p, q) => {
    const m = moyenneDe(p);
    const i0 = d.annees.indexOf(p[0]);
    const i1 = d.annees.indexOf(p[1]);
    if (m === null || i0 < 0 || i1 < 0) return;
    const y = c.yv(m);
    ctx.strokeStyle = q ? DORE : '#ffffff';
    ctx.lineWidth = 4;
    ctx.setLineDash(q ? [] : [10, 7]);
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(s.xi(i0) - s.largeur, y);
    ctx.lineTo(s.xi(i1) + s.largeur, y);
    ctx.stroke();
  });
  ctx.restore();
  dessinerCarteBilan(ctx, s, a);
}

/**
 * Carte du bilan, à la place des chiffres de l'année. Pour un seul cadre, chaque ligne porte l'échantillon du trait tracé sur ses années
 * (pointillé blanc pour autrefois, trait doré pour les dix dernières années).
 */
function dessinerCarteBilan(ctx: CanvasRenderingContext2D, s: SceneTemperatures, a: number) {
  const { d } = s;
  const traits = d.panneaux.length === 1;
  const couleurs = d.id === 'extremes' ? [ROUGE, GLACIER] : ['#ffffff', DORE];
  const echantillon = traits ? 62 : 0;
  const place = 142;
  let taille = Math.min(32, Math.floor((place - 30) / (d.bilan.length * 1.3)));
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = `800 ${taille}px ${TEXTE}`;
  const texte = Math.max(...d.bilan.map((l) => ctx.measureText(l).width));
  if (texte + echantillon + 48 > s.W) {
    taille = Math.floor((taille * (s.W - echantillon - 48)) / texte);
    ctx.font = `800 ${taille}px ${TEXTE}`;
  }
  const pasLigne = taille * 1.3;
  const w = Math.min(s.W, Math.max(...d.bilan.map((l) => ctx.measureText(l).width)) + echantillon + 48);
  const h = 26 + d.bilan.length * pasLigne;
  const x = X - 4;
  const y = s.chiffres + 6;
  ctx.fillStyle = 'rgba(9,16,34,0.88)';
  ctx.strokeStyle = DORE;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  d.bilan.forEach((l, k) => {
    const base = y + 13 + pasLigne * (k + 0.5) + taille * 0.36;
    if (traits) {
      ctx.save();
      ctx.strokeStyle = couleurs[k % 2];
      ctx.lineWidth = 4;
      ctx.setLineDash(k % 2 ? [] : [10, 7]);
      ctx.beginPath();
      ctx.moveTo(x + 22, base - taille * 0.36);
      ctx.lineTo(x + 22 + echantillon - 16, base - taille * 0.36);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = couleurs[k % 2];
    ctx.fillText(l, x + 24 + echantillon, base);
  });
  ctx.restore();
}

/** Fiche de l'année marquante que la vidéo vient d'atteindre. */
function dessinerFiche(ctx: CanvasRenderingContext2D, s: SceneTemperatures, i: InstantTemperatures) {
  // Pas de fiche sur l'affiche ; dans la vidéo, celle de la dernière année finit son temps pendant la séquence finale (elle ne couvre que le cadre).
  if (!Number.isFinite(i.t)) return;
  const { d } = s;
  const visibles = d.fiches.map((f) => ({ f, k: d.annees.indexOf(f.annee) })).filter((x) => x.k >= 0 && x.k < i.u);
  const der = visibles.sort((p, q) => q.k - p.k || Number(p.f.froid) - Number(q.f.froid))[0];
  if (!der) return;
  const age = i.age(der.k);
  if (age > 2.4) return;
  const f: Fiche = der.f;
  const c = s.cadres.find((q) => (f.froid ? q.p.sens === 'bas' : q.p.sens !== 'bas')) ?? s.cadres[0];
  ctx.save();
  ctx.globalAlpha = borne(age / 0.2) * borne((2.4 - age) / 0.3);
  ctx.font = `900 30px ${TITRE}`;
  let w = ctx.measureText(f.lignes[1]).width;
  ctx.font = `700 20px ${TEXTE}`;
  w = Math.max(w, ctx.measureText(f.lignes[2]).width) + 40;
  const h = 120;
  const xb = s.xi(der.k);
  // À gauche de la barre : les années suivantes ne sont pas encore là, mais la place manque vite à droite.
  const x = Math.max(X + 52, Math.min(X + s.W - w - 4, xb - w - 16));
  const v = c.p.valeurs[der.k] ?? c.p.base;
  const y = Math.max(c.y + 6, Math.min(c.y + c.h - h - 6, c.yv(v) - h / 2));
  ctx.fillStyle = 'rgba(9,16,34,0.92)';
  ctx.strokeStyle = DORE;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = f.froid ? GLACIER : ROUGE;
  ctx.font = `800 18px ${TEXTE}`;
  ctx.fillText(f.lignes[0], x + 20, y + 32);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 30px ${TITRE}`;
  ctx.fillText(f.lignes[1], x + 20, y + 68);
  ctx.font = `700 20px ${TEXTE}`;
  ctx.fillText(f.lignes[2], x + 20, y + 99);
  ctx.restore();
}

function dessinerDecennies(ctx: CanvasRenderingContext2D, s: SceneTemperatures, vu: number) {
  const { W, d } = s;
  const { y, h, liste } = s.decennies;
  const deux = s.cadres.length > 1;
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 21px ${TEXTE}`;
  const p0 = s.cadres[0].p;
  const titre = p0.titreDecennies ?? (p0.degres ? (p0.sens === 'ecart' ? p0.court : 'RECORDS DE L’ANNÉE') : `${p0.unite[1].toUpperCase()} PAR AN`);
  ctx.fillText(titre, X, y - 18);
  const xt = X + ctx.measureText(titre).width + 12;
  ctx.font = `600 17px ${TEXTE}`;
  ctx.fillStyle = 'rgba(226,237,250,0.85)';
  ctx.fillText('en moyenne sur chaque décennie', xt, y - 18);
  const pas = W / liste.length;
  /** Moyenne des années de a à b, limitée aux `jusque` premières barres (celles déjà montrées). */
  const moy = (c: Cadre, a: number, b: number, jusque = Infinity) => {
    const v = d.annees.map((an, k) => (an >= a && an <= b && k < jusque ? c.p.valeurs[k] : null)).filter((x): x is number => x !== null);
    return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null;
  };
  // Hauteur commune, fixée sur toute la série : écart à la base pour les températures, nombre pour les jours.
  const ampleur = (c: Cadre, v: number) => (c.p.sens === 'haut' ? v - c.p.base : c.p.sens === 'bas' ? c.p.base - v : Math.abs(v));
  const maxi = Math.max(0.1, ...s.cadres.flatMap((c) => liste.map((q) => ampleur(c, moy(c, q.a, q.b) ?? c.p.base))));
  ctx.textAlign = 'center';
  liste.forEach((q, k) => {
    const x = X + k * pas;
    const debut = d.annees.indexOf(q.a);
    s.cadres.forEach((c, j) => {
      const v = debut >= 0 && debut < vu ? moy(c, q.a, q.b, vu) : null;
      const larg = deux ? pas * 0.46 : pas * 0.56;
      const bx = deux ? x + pas / 2 + (j ? 2 : -2 - larg) : x + (pas - larg) / 2;
      const hb = v === null ? 2 : Math.max(2, (ampleur(c, v) / maxi) * (h - 28));
      ctx.fillStyle = v === null ? 'rgba(255,255,255,0.12)' : teinte(c, v);
      ctx.fillRect(bx, y + h - hb, larg, hb);
      if (v === null) return;
      ctx.fillStyle = '#ffffff';
      const txt = c.p.degres ? texteValeur(c.p, v) : nombre(v, c.p.unite[0] === 'mm' ? 0 : 1);
      // Deux barres côte à côte : le chiffre se réduit pour ne pas toucher celui de la voisine.
      let taille = deux ? 22 : 24;
      ctx.font = `800 ${taille}px ${CHIFFRES}`;
      const dispo = deux ? larg + 2 : pas - 8;
      const wt = ctx.measureText(txt).width;
      if (wt > dispo) {
        taille = Math.max(16, Math.floor((taille * dispo) / wt));
        ctx.font = `800 ${taille}px ${CHIFFRES}`;
      }
      ctx.fillText(txt, bx + larg / 2, y + h - hb - 7);
    });
    ctx.fillStyle = debut >= 0 && debut < vu ? 'rgba(230,238,250,0.95)' : 'rgba(230,238,250,0.4)';
    ctx.font = `700 18px ${TEXTE}`;
    ctx.fillText(q.nom, x + pas / 2, y + h + 23);
  });
  ctx.textAlign = 'left';
}
