import { ZONES_SURES, type ConfigClimat, type Evenement, type SujetClimat } from './config';

/** Habillage d'une vidéo climatologique verticale : titre, chiffres, légende, graphique, événements, séquence finale. */
export const TITRE = "'Montserrat Meteo', 'Inter Meteo', 'Segoe UI', Arial, sans-serif";
export const TEXTE = "'Inter Meteo', 'Segoe UI', Arial, sans-serif";
export const CHIFFRES = "'Barlow Condensed Meteo', 'Arial Narrow', Arial, sans-serif";
export const GLACIER = '#92d4ff';
export const DORE = '#ffc94d';
const L = 1080;
const H = 1920;
const X = ZONES_SURES.gauche;
const W = L - ZONES_SURES.gauche - ZONES_SURES.droite;

export const borne = (x: number) => Math.max(0, Math.min(1, x));
export const doux = (x: number) => 1 - (1 - borne(x)) ** 3;

/** À charger avant le premier dessin : un canevas n'attend pas les polices. */
export const chargerPolices = () =>
  Promise.all([`900 60px ${TITRE}`, `800 60px ${CHIFFRES}`, ...[500, 600, 700, 800].map((g) => `${g} 20px ${TEXTE}`)].map((p) => document.fonts.load(p).catch(() => [])));

export interface MiseClimat {
  titre: { y: number };
  indicateurs: number;
  carte: { x: number; y: number; w: number; h: number };
  legende: { y: number; enLigne: boolean };
  graphe: { x: number; y: number; w: number; h: number };
  pied: number;
}

/** Empile les blocs dans la zone que les applications ne recouvrent pas. `pleine` : la carte remplit son cadre (pas de mer où poser la légende). */
export function miseClimat(c: ConfigClimat, pleine: boolean): MiseClimat {
  const hChiffres = 128;
  const hG = Math.round(162 * c.hauteurGraphe);
  const pied = H - ZONES_SURES.bas - 100;
  const graphe = { x: X + 52, y: pied - 40 - hG, w: W - 62, h: hG };
  let y = ZONES_SURES.haut + 172;
  let fond = graphe.y - 46;
  let indicateurs = y + 6;
  if (c.indicateurs === 'haut') y += hChiffres;
  else {
    fond -= hChiffres;
    indicateurs = fond + 6;
  }
  if (pleine) fond -= 96;
  const h = fond - y - 4;
  // Agrandie autour de son centre : elle peut passer un peu derrière les textes, jamais hors de l'image.
  const cadre = pleine ? { x: X, w: W } : { x: 94, w: 920 };
  const t = c.tailleCarte;
  return {
    titre: { y: ZONES_SURES.haut },
    indicateurs,
    carte: { x: cadre.x + (cadre.w * (1 - t)) / 2, y: y + (h * (1 - t)) / 2, w: cadre.w * t, h: h * t },
    legende: pleine ? { y: fond + 8, enLigne: true } : { y: fond - 270, enLigne: false },
    graphe,
    pied,
  };
}

interface Mot {
  texte: string;
  couleur: string;
  /** Collé au mot précédent (virgule après un mot en couleur). */
  colle: boolean;
}
/** Mots d'un titre ; [crochets] en jaune doré, {accolades} en bleu glacier. */
function mots(texte: string): Mot[] {
  let blanc = true;
  return texte
    .replace(/'/g, '’')
    .split(/(\[[^\]]*\]|\{[^}]*\})/)
    .filter(Boolean)
    .flatMap((m) => {
      const couleur = m[0] === '[' ? DORE : m[0] === '{' ? GLACIER : '#ffffff';
      const brut = couleur === '#ffffff' ? m : m.slice(1, -1);
      const liste = brut.split(/\s+/).filter(Boolean).map((t, k) => ({ texte: t, couleur, colle: k === 0 && !blanc && !/^\s/.test(brut) }));
      blanc = /\s$/.test(brut);
      return liste;
    });
}

const PETITS_MOTS = new Set(['à', 'au', 'aux', 'de', 'des', 'du', 'en', 'et', 'la', 'le', 'les', 'un', 'une', 'sur', 'par', 'pour', 'dans', 'ou']);

/** Titre à la plus grande taille qui tient dans la largeur et la hauteur données, dessiné mot par mot. Renvoie son bord inférieur. */
/** `largeur` : largeur utile du format (par défaut celle de TikTok, hors zones couvertes par l'application). */
export function dessinerTitre(ctx: CanvasRenderingContext2D, texte: string, y: number, hauteur: number, tailleMax: number, apparition: (i: number) => number, largeur_ = W) {
  const W_ = largeur_;
  const liste = mots(texte);
  let taille = tailleMax;
  let lignes: Mot[][] = [];
  const largeur = (l: Mot[]) => ctx.measureText(l.map((m, k) => (k && !m.colle ? ' ' : '') + m.texte).join('')).width;
  for (; ; taille -= 1) {
    ctx.font = `900 ${taille}px ${TITRE}`;
    lignes = [];
    for (const m of liste) {
      const derniere = lignes[lignes.length - 1];
      // Une ponctuation isolée ne va jamais seule à la ligne, et un petit mot (« à », « de »…) ne reste pas seul en fin de ligne.
      if (derniere && (m.colle || /^[?!:;»]/.test(m.texte) || largeur([...derniere, m]) <= W_)) derniere.push(m);
      else if (derniere && derniere.length > 1 && PETITS_MOTS.has(derniere[derniere.length - 1].texte.toLowerCase())) lignes.push([derniere.pop()!, m]);
      else lignes.push([m]);
    }
    if (taille <= 24 || (lignes.length * taille * 1.06 <= hauteur && lignes.every((l) => largeur(l) <= W_))) break;
  }
  const espace = ctx.measureText(' ').width;
  let i = 0;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  lignes.forEach((l, k) => {
    let x = X;
    for (const m of l) {
      const w = ctx.measureText(m.texte).width;
      if (m.colle) x -= espace;
      const p = doux(apparition(i++));
      if (p > 0) {
        ctx.save();
        ctx.globalAlpha *= p;
        ctx.translate(x + w / 2, y + taille * (0.86 + k * 1.06) + (1 - p) * 24);
        const z = m.couleur === '#ffffff' ? 1 : 1 + 0.5 * (1 - p);
        ctx.scale(z, z);
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 3;
        ctx.fillStyle = m.couleur;
        ctx.fillText(m.texte, -w / 2, 0);
        ctx.restore();
      }
      x += w + espace;
    }
  });
  return y + lignes.length * taille * 1.06;
}

/** Graphique complet, préparé une fois : la vidéo le dévoile jusqu'au jour affiché. */
export function preparerGrapheClimat(s: SujetClimat, m: MiseClimat, c: ConfigClimat, j0: number, j1: number, date: (n: number) => Date, k: number) {
  const g = m.graphe;
  const calque = () => {
    const toile = document.createElement('canvas');
    toile.width = L * k;
    toile.height = (g.h + 60) * k;
    const ctx = toile.getContext('2d')!;
    ctx.scale(k, k);
    ctx.translate(0, 14 - g.y);
    return { toile, ctx };
  };
  const xj = (j: number) => g.x + ((j - j0) / Math.max(1, j1 - j0)) * g.w;
  const yv = (v: number) => g.y + g.h - Math.min(1, v / s.graphe.max) * g.h;

  const { toile: image, ctx } = calque();
  for (const h of s.graphe.saisons) {
    if (h.fin < j0 || h.debut > j1) continue;
    const a = xj(Math.max(h.debut, j0));
    const b = xj(Math.min(h.fin, j1));
    ctx.fillStyle = 'rgba(84,140,184,0.9)';
    ctx.fillRect(a, yv(h.moyenne), Math.max(1.5, b - a - 1.5), g.y + g.h - yv(h.moyenne));
  }
  ctx.strokeStyle = 'rgba(225,240,255,0.85)';
  ctx.lineWidth = 1.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  let leve = true;
  for (let j = j0; j <= j1; j++) {
    const v = s.graphe.valeurs[j];
    // Jour manquant : la courbe s'interrompt, elle n'invente rien.
    if (Number.isNaN(v)) {
      leve = true;
      continue;
    }
    ctx[leve ? 'moveTo' : 'lineTo'](xj(j), yv(v));
    leve = false;
  }
  ctx.stroke();

  // Graduations et années, toujours visibles.
  const { toile: axes, ctx: ca } = calque();
  ca.font = `700 ${Math.round(20 * c.taillePolices)}px ${TEXTE}`;
  ca.textBaseline = 'middle';
  ca.textAlign = 'right';
  for (const r of s.graphe.graduations) {
    ca.strokeStyle = r.v ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.5)';
    ca.lineWidth = r.v ? 1 : 2;
    ca.beginPath();
    ca.moveTo(g.x, yv(r.v));
    ca.lineTo(g.x + g.w, yv(r.v));
    ca.stroke();
    ca.fillStyle = 'rgba(230,238,250,0.95)';
    ca.fillText(r.texte, g.x - 8, yv(r.v));
  }
  ca.textAlign = 'center';
  ca.textBaseline = 'top';
  const a0 = date(j0).getUTCFullYear();
  const a1 = date(j1).getUTCFullYear();
  const pas = a1 - a0 > 34 ? 10 : a1 - a0 > 14 ? 5 : a1 - a0 > 6 ? 2 : 1;
  for (let a = Math.ceil(a0 / pas) * pas; a <= a1; a += pas) {
    const j = j0 + Math.round((Date.UTC(a, 0, 1, 12) - date(j0).getTime()) / 86_400_000);
    if (j >= j0 && j <= j1) ca.fillText(String(a), Math.max(g.x + 12, Math.min(g.x + g.w - 14, xj(j))), g.y + g.h + 8);
  }
  return { image, axes, xj, yv, haut: g.y - 14, h: g.h + 60 };
}
export type GrapheClimat = ReturnType<typeof preparerGrapheClimat>;

export interface InstantClimat {
  n: number;
  date: Date;
  /** Secondes depuis le début (Infinity : affiche complète) et depuis le début de la séquence finale (-1 : pas encore). */
  t: number;
  fin: number;
}

/** Dessine tout l'habillage par-dessus la carte déjà peinte. */
export function dessinerHabillage(ctx: CanvasRenderingContext2D, s: SujetClimat, c: ConfigClimat, m: MiseClimat, g: GrapheClimat, i: InstantClimat, logo: HTMLImageElement | null) {
  const f = c.taillePolices;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // Titre, puis la question à la fin.
  const bascule = i.fin < 0 || !c.question.trim() ? 0 : c.animFin ? borne(i.fin / 0.4) : 1;
  const mot = (depuis: number) => (k: number) => (Number.isFinite(depuis) ? (depuis - (k - 2) * 0.08) / 0.28 : 1);
  if (bascule < 1) {
    ctx.globalAlpha = 1 - bascule;
    const y = dessinerTitre(ctx, c.titre ?? s.titre, m.titre.y, 126, Math.round(74 * f), mot(c.animTitre ? i.t : Infinity));
    ctx.font = `600 ${Math.round(27 * f)}px ${TEXTE}`;
    ctx.fillStyle = 'rgba(226,237,250,0.95)';
    ctx.fillText((c.sousTitre ?? s.sousTitre).replace(/'/g, '’'), X, y + 32 * f, W);
  }
  if (bascule > 0) {
    ctx.globalAlpha = bascule;
    dessinerTitre(ctx, c.question, m.titre.y, 160, Math.round(74 * f), mot(c.animFin ? i.fin - 0.1 : Infinity));
  }
  ctx.globalAlpha = 1;

  dessinerChiffres(ctx, s, c, m, i);
  dessinerLegende(ctx, s, c, m, i.n);

  // Événement remarquable : nommé quand la date affichée s'en approche.
  if (c.evenements && i.fin < 0) {
    const e = s.evenements.filter((x) => x.actif).map((x) => ({ x, d: Math.abs(i.n - x.jour) })).sort((a, b) => a.d - b.d)[0];
    if (e && e.d <= 45) dessinerEvenement(ctx, s, e.x, m, borne((46 - e.d) / 14), f);
  }

  dessinerGraphe(ctx, s, c, m, g, i);
  dessinerPied(ctx, s, c, m, i, logo);
  ctx.restore();
}

/** Année et date, puis les indicateurs du sujet : toujours la valeur exacte du jour montré par la carte. */
function dessinerChiffres(ctx: CanvasRenderingContext2D, s: SujetClimat, c: ConfigClimat, m: MiseClimat, i: InstantClimat) {
  const f = c.taillePolices;
  const y = m.indicateurs;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(76 * f)}px ${TITRE}`;
  ctx.fillText(String(i.date.getUTCFullYear()), X - 3, y + 62 * f);
  ctx.font = `700 ${Math.round(27 * f)}px ${TEXTE}`;
  const mois = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', month: 'long' }).format(i.date);
  ctx.fillText(`${i.date.getUTCDate() === 1 ? '1er' : i.date.getUTCDate()} ${mois}`, X, y + 100 * f);
  const colonnes = [258, 480, 672];
  const pouls = c.animFin && i.fin > 0.5 && i.fin < 1.3 ? 1 + 0.12 * Math.sin(((i.fin - 0.5) / 0.8) * Math.PI) : 1;
  s.indicateurs(i.n).forEach((v, k) => {
    const x = X + colonnes[k];
    ctx.fillStyle = v.ton === 'froid' ? GLACIER : c.couleurs.absent;
    ctx.fillRect(x - 18, y + 6, 4, 98 * f);
    ctx.save();
    ctx.translate(x, y + 56 * f);
    ctx.scale(pouls, pouls);
    ctx.font = `800 ${Math.round(62 * f)}px ${CHIFFRES}`;
    ctx.fillText(v.valeur, 0, 0);
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(18.5 * f)}px ${TEXTE}`;
    v.legende.forEach((l, q) => ctx.fillText(l, x, y + (80 + q * 22) * f, k === 1 ? 168 : 220));
  });
  ctx.restore();
}

function dessinerLegende(ctx: CanvasRenderingContext2D, s: SujetClimat, c: ConfigClimat, m: MiseClimat, n: number) {
  const f = c.taillePolices;
  const l = s.legende(n);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 6;
  const police = (t: number) => (ctx.font = `800 ${Math.round(t * f)}px ${TEXTE}`);
  const pave = (x: number, y: number, couleur: string, lignes: string[], t: number) => {
    ctx.fillStyle = couleur;
    ctx.beginPath();
    ctx.roundRect(x, y, 36, 36, 7);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    police(t);
    lignes.forEach((ligne, k) => ctx.fillText(ligne, x + 46, y + 15 + k * t * 1.12 * f));
  };
  const echelle = (x: number, y: number, w: number) => {
    const d = ctx.createLinearGradient(x, 0, x + w, 0);
    d.addColorStop(0, c.couleurs.recent);
    d.addColorStop(0.5, c.couleurs.ancien);
    d.addColorStop(1, c.couleurs.tresAncien);
    ctx.fillStyle = d;
    ctx.beginPath();
    ctx.roundRect(x, y, w, 22, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    police(19);
    l.reperes.forEach((r, k) => {
      ctx.textAlign = (['left', 'center', 'right'] as const)[k] ?? 'left';
      ctx.fillText(r, x + (w * k) / 2, y + 42 * f);
    });
    ctx.textAlign = 'left';
  };
  const dernier = l.inconnu ? { couleur: c.couleurs.inconnu, lignes: l.inconnu } : { couleur: c.couleurs.absent, lignes: l.absent };
  let y = m.legende.y;
  if (m.legende.enLigne) {
    pave(X, y + 22, c.couleurs.actuel, l.actuel, 18);
    ctx.fillStyle = '#ffffff';
    police(16.5);
    ctx.fillText(l.echelle.join(' '), X + 196, y + 14, 400);
    echelle(X + 196, y + 26, 396);
    pave(X + 628, y + 22, dernier.couleur, dernier.lignes, 18);
  } else {
    pave(X, y, c.couleurs.actuel, l.actuel, 21);
    y += 68;
    ctx.fillStyle = '#ffffff';
    police(19);
    l.echelle.forEach((t, k) => ctx.fillText(t, X, y + 8 + k * 22 * f));
    const ye = y + 20 + (l.echelle.length - 1) * 22 * f;
    echelle(X, ye, 226);
    // Avant dix ans de recul, la légende le dit au lieu de montrer une couleur qui n'existe pas encore sur la carte.
    pave(X, ye + 62 * f, dernier.couleur, dernier.lignes, 20);
  }
  ctx.restore();
}

function dessinerEvenement(ctx: CanvasRenderingContext2D, s: SujetClimat, e: Evenement, m: MiseClimat, a: number, f: number) {
  const nom = e.nom.trim() || new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${e.date}T12:00:00Z`));
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = `900 ${Math.round(26 * f)}px ${TITRE}`;
  const w = Math.min(420, Math.max(290, ctx.measureText(nom).width + 36));
  const x = X;
  const y = m.carte.y + 2;
  ctx.fillStyle = 'rgba(9,16,34,0.85)';
  ctx.strokeStyle = DORE;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 104 * f, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(nom, x + 18, y + 62 * f, w - 34);
  ctx.fillStyle = DORE;
  ctx.font = `800 ${Math.round(17 * f)}px ${TEXTE}`;
  ctx.fillText('ÉPISODE REMARQUABLE', x + 18, y + 30 * f);
  ctx.fillStyle = GLACIER;
  ctx.font = `700 ${Math.round(20 * f)}px ${TEXTE}`;
  ctx.fillText(s.texteEvenement(e), x + 18, y + 90 * f, w - 34);
  ctx.restore();
}

function dessinerGraphe(ctx: CanvasRenderingContext2D, s: SujetClimat, c: ConfigClimat, m: MiseClimat, g: GrapheClimat, i: InstantClimat) {
  const f = c.taillePolices;
  const r = m.graphe;
  const y = r.y - 20;
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(21 * f)}px ${TEXTE}`;
  ctx.fillText(s.graphe.titre, X, y);
  // Courbe : chaque jour. Barres : moyenne de la saison. Les deux sont nommées, pour qu'on ne les confonde pas.
  let x = X + ctx.measureText(s.graphe.titre).width + 20;
  ctx.font = `600 ${Math.round(17 * f)}px ${TEXTE}`;
  const cle = (texte: string, trait: boolean) => {
    if (!texte) return;
    ctx.fillStyle = trait ? 'rgba(225,240,255,0.95)' : 'rgb(84,140,184)';
    ctx.fillRect(x, trait ? y - 7 : y - 13, 18, trait ? 3 : 14);
    ctx.fillStyle = 'rgba(230,238,250,0.95)';
    ctx.fillText(texte, x + 24, y);
    x += ctx.measureText(texte).width + 38;
  };
  cle(s.graphe.legendeJour, true);
  cle(s.graphe.legendeSaison, false);
  const xc = g.xj(i.n);
  ctx.drawImage(g.axes, 0, g.haut, L, g.h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, g.haut, xc + 1, g.h);
  ctx.clip();
  ctx.drawImage(g.image, 0, g.haut, L, g.h);
  ctx.restore();
  if (c.evenements) {
    ctx.fillStyle = DORE;
    for (const e of s.evenements) {
      const ex = g.xj(e.jour);
      if (!e.actif || e.jour > i.n || ex < r.x) continue;
      const ey = g.yv(e.valeur);
      ctx.beginPath();
      ctx.moveTo(ex, ey - 8);
      ctx.lineTo(ex + 7, ey);
      ctx.lineTo(ex, ey + 8);
      ctx.lineTo(ex - 7, ey);
      ctx.fill();
    }
  }
  const v = s.graphe.valeurs[i.n];
  ctx.save();
  ctx.shadowColor = GLACIER;
  if (c.curseur) {
    const d = ctx.createLinearGradient(0, r.y - 8, 0, r.y + r.h);
    d.addColorStop(0, 'rgba(146,212,255,0.3)');
    d.addColorStop(1, 'rgba(146,212,255,1)');
    ctx.shadowBlur = 16;
    ctx.fillStyle = d;
    ctx.fillRect(xc - 1.5, r.y - 8, 3, r.h + 8);
  }
  if (!Number.isNaN(v)) {
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(xc, g.yv(v), 8, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
}

export function dessinerPied(ctx: CanvasRenderingContext2D, s: Pick<SujetClimat, 'sources'>, c: Pick<ConfigClimat, 'taillePolices' | 'animFin' | 'adresse'>, m: Pick<MiseClimat, 'pied'>, i: Pick<InstantClimat, 'fin'>, logo: HTMLImageElement | null, largeur = W) {
  const f = c.taillePolices;
  let x = X;
  const y = m.pied;
  if (logo) {
    const w = Math.min(200, (logo.naturalWidth / logo.naturalHeight) * 82);
    const h = (w * logo.naturalHeight) / logo.naturalWidth;
    ctx.drawImage(logo, x, y + 6 + (82 - h) / 2, w, h);
    x += w + 18;
  }
  // Séquence finale : l'adresse passe sur une pastille dorée.
  const p = i.fin < 0 ? 0 : c.animFin ? doux(i.fin / 0.6) : 1;
  ctx.font = `800 ${Math.round((27 + 5 * p) * f)}px ${TEXTE}`;
  if (p > 0) {
    ctx.save();
    ctx.globalAlpha = p;
    ctx.fillStyle = DORE;
    ctx.beginPath();
    ctx.roundRect(x, y - 10, ctx.measureText(c.adresse).width + 32, 44 * f, 12);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = p > 0.5 ? '#0d172c' : '#ffffff';
  ctx.fillText(c.adresse, x + 16 * p, y + (22 + p) * f);
  ctx.font = `600 ${Math.round(16.5 * f)}px ${TEXTE}`;
  ctx.fillStyle = 'rgba(214,226,243,0.9)';
  s.sources.forEach((l, k) => ctx.fillText(l, x, y + (56 + k * 21) * f, X + largeur - x));
}
