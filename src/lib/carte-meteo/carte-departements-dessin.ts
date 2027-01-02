/**
 * Carte de France par département, commune à plusieurs affiches : une couleur par département, au besoin une valeur écrite dedans,
 * un médaillon pour Paris et la petite couronne, des villes étiquetées et une légende (classes ou dégradé) sous la carte.
 * Animée, les départements apparaissent dans l'ordre donné, puis les villes.
 */
import { avance, type Outils } from './affiche-fiche';
import { COORDS_DEPARTEMENTS } from './departements-coords';
import { dessinerFrontieres, effacerCote } from './lisere-cote';
import { ajusterVue, unirBoites, versEcran, versMonde, type Boite, type Vue } from './projection-france';

type Bloc = { x: number; y: number; w: number; h: number };
/** Valeur écrite dans un département : son centre, sa taille et la place qu'elle prend. */
type Valeur = { x: number; y: number; taille: number; boite: Bloc };
const POLICE = "'Inter Meteo', Inter, sans-serif";
const TITRE = "'Montserrat Meteo', Montserrat, sans-serif";
const PETITE_COURONNE = ['75', '92', '93', '94'];
/** Fin de l'apparition des départements, puis des villes (secondes). */
export const FIN_DEPARTEMENTS = 2.9;
export const FIN_CARTE = 3.9;

export interface VilleCarte {
  nom: string;
  lat: number;
  lon: number;
  /** Une ou deux lignes sous le nom : la valeur (en gras), puis un détail. */
  valeur: string;
  detail?: string;
}
export type LegendeCarte =
  | { type: 'classes'; titre: string; classes: { couleur: string; libelle: string }[] }
  | { type: 'degrade'; titre: string; couleurs: string[]; graduations: { pos: number; libelle: string }[] };

export interface CarteDepartements {
  /** Couleur de chaque département (« #rrggbb » ou « rgb(r,g,b) ») ; un département absent reste gris (aucune donnée). */
  couleurs: Record<string, string>;
  /** Texte écrit dans chaque département. */
  textes?: Record<string, string>;
  villes?: VilleCarte[];
  legende: LegendeCarte;
  /** Ordre d'apparition des départements dans l'animation (par défaut, d'ouest en est). */
  ordre?: string[];
  /** Médaillon de Paris et de la petite couronne (utile quand on écrit une valeur par département). */
  encart?: boolean;
  /** Étiquettes des villes posées hors de la France (mer, pays voisins), pour ne pas cacher les valeurs des départements. */
  large?: boolean;
  /**
   * Zones plus fines que le département (communes réunies), posées sur lui (repère monde, un chemin par polygone, trous en pair-impair) :
   * elles apparaissent avec leur département.
   */
  zones?: { dep: string; couleur: string; d: string }[];
}

export interface FondDepartements {
  departements: { code: string; d: string; boite: Boite }[];
  terres: string[];
  frontieres: string[];
  boite: Boite;
}

interface Prepare {
  vue: Vue;
  chemins: Map<string, Path2D>;
  france: Path2D;
  terres: Path2D;
  frontieres: Path2D;
  /** Boîte de chaque département (coordonnées du monde). */
  boites: Map<string, Boite>;
  carte: Bloc;
  encart: { cx: number; cy: number; r: number; vue: Vue } | null;
  /** Étiquettes des villes, placées au premier dessin. */
  etiquettes?: Bloc[];
  /** Valeurs des départements, placées au premier dessin : sur la carte, puis dans le médaillon. */
  valeurs?: Map<string, Valeur>;
  valeursEncart?: Map<string, Valeur>;
  /** Chemins des zones, faits au premier dessin (les mêmes pour les deux habillages). */
  zones?: Path2D[];
}

/** Luminance (0 à 1) d'une couleur « #rrggbb » ou « rgb(r,g,b) ». */
function luminance(c: string): number {
  const m = c.startsWith('#') ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : (c.match(/\d+/g) ?? ['0', '0', '0']).slice(0, 3).map(Number);
  const [r, g, b] = m.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const encreSur = (c: string) => (luminance(c) > 0.36 ? '#1d2433' : '#ffffff');

/** Hauteur gardée sous la carte pour la légende. */
const hauteurLegende = (g: Bloc, l: LegendeCarte) => Math.max(54, g.h * (l.type === 'classes' && l.classes.length > 4 ? 0.15 : 0.12));

export function preparerCarte(cache: Map<string, Prepare>, format: string, g: Bloc, carte: CarteDepartements, fond: FondDepartements): Prepare {
  const connu = cache.get(format);
  if (connu) return connu;
  const hl = hauteurLegende(g, carte.legende);
  const zone: Bloc = { x: g.x, y: g.y, w: g.w, h: g.h - hl };
  const vue = ajusterVue(fond.boite, { gauche: zone.x + 10, haut: zone.y + 10, droite: zone.x + zone.w - 10, bas: zone.y + zone.h - 6 }, 0.02);
  const chemins = new Map(fond.departements.map((x) => [x.code, new Path2D(x.d)] as const));
  let encart: Prepare['encart'] = null;
  if (carte.encart) {
    const b = unirBoites(fond.departements.filter((x) => PETITE_COURONNE.includes(x.code)).map((x) => x.boite));
    if (b) {
      const r = Math.min(zone.w, zone.h) * 0.13;
      const cx = zone.x + r + 14;
      const cy = zone.y + r + 14;
      encart = { cx, cy, r, vue: ajusterVue(b, { gauche: cx - r * 0.72, haut: cy - r * 0.72, droite: cx + r * 0.72, bas: cy + r * 0.72 }, 0.02) };
    }
  }
  const p: Prepare = {
    vue,
    chemins,
    france: new Path2D(fond.departements.map((x) => x.d).join('')),
    terres: new Path2D(fond.terres.join('')),
    frontieres: new Path2D(fond.frontieres.join('')),
    boites: new Map(fond.departements.map((x) => [x.code, x.boite] as const)),
    carte: zone,
    encart,
  };
  cache.set(format, p);
  return p;
}

/**
 * Place les valeurs écrites dans les départements : chacune dans son département, sans toucher les autres ni les obstacles
 * (médaillon, trait vers Paris, points des villes), au plus près de son point et à la plus grande taille qui tient.
 * Les plus petits départements passent d'abord, ce sont eux qui ont le moins de place. Une valeur qui ne tient nulle part
 * en entier (Territoire de Belfort) prend la place où elle déborde le moins.
 */
function placerValeurs(ctx: CanvasRenderingContext2D, p: Prepare, v: Vue, textes: [string, string][], tailleDe: (dim: number) => number, limite: (b: Bloc) => boolean, obstacles: Bloc[]) {
  const places = new Map<string, Valeur>();
  const posees = [...obstacles];
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = `800 100px ${POLICE}`;
  const departements = textes
    .flatMap(([c, lib]) => {
      const bo = p.boites.get(c);
      const ch = p.chemins.get(c);
      const pt = COORDS_DEPARTEMENTS[c];
      if (!bo || !ch || !pt) return [];
      const x0 = bo.minX * v.echelle + v.tx;
      const x1 = bo.maxX * v.echelle + v.tx;
      const y0 = bo.minY * v.echelle + v.ty;
      const y1 = bo.maxY * v.echelle + v.ty;
      return [{ c, ch, x0, x1, y0, y1, dim: Math.sqrt((x1 - x0) * (y1 - y0)), point: versEcran(versMonde(pt.lat, pt.lon), v), l100: ctx.measureText(lib).width }];
    })
    .sort((a, b) => a.dim - b.dim);
  const dans = (ch: Path2D, x: number, y: number) => ctx.isPointInPath(ch, (x - v.tx) / v.echelle, (y - v.ty) / v.echelle);
  const libre = (b: Bloc, m: number) => !posees.some((q) => b.x < q.x + q.w + m && b.x + b.w + m > q.x && b.y < q.y + q.h + m && b.y + b.h + m > q.y);
  const boite = (l100: number, e: { x: number; y: number; s: number }): Bloc => {
    const w = (l100 * e.s) / 100;
    const h = e.s * 0.74;
    return { x: e.x - w / 2, y: e.y - h / 2, w, h };
  };
  const BORDS: [number, number][] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  for (const d of departements) {
    const base = tailleDe(d.dim);
    const tailles: number[] = [];
    for (let s = base; s > 8; s *= 0.9) tailles.push(s);
    tailles.push(Math.min(base, 8));
    const positions: [number, number][] = [[d.point.x, d.point.y]];
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) positions.push([d.x0 + ((d.x1 - d.x0) * i) / 12, d.y0 + ((d.y1 - d.y0) * j) / 12]);
    // Rapetisser d'un dixième coûte autant que s'écarter de 7 % de la taille du département.
    const essais = tailles.flatMap((s) => positions.map(([x, y]) => ({ s, x, y, cout: 1.5 * (1 - s / base) + Math.hypot(x - d.point.x, y - d.point.y) / Math.max(1, d.dim) }))).sort((a, b) => a.cout - b.cout);
    let choix: (typeof essais)[number] | undefined;
    let secours: { e: (typeof essais)[number]; n: number } | undefined;
    for (const e of essais) {
      const b = boite(d.l100, e);
      if (!limite(b) || !libre(b, Math.max(1.5, e.s * 0.14)) || !dans(d.ch, e.x, e.y)) continue;
      const n = BORDS.filter(([fx, fy]) => dans(d.ch, e.x + fx * b.w * 0.46, e.y + fy * b.h * 0.4)).length;
      if (n === BORDS.length) {
        choix = e;
        break;
      }
      if (!secours || n > secours.n) secours = { e, n };
    }
    const e = choix ?? secours?.e ?? { s: tailles[tailles.length - 1], x: d.point.x, y: d.point.y };
    const b = boite(d.l100, e);
    posees.push(b);
    places.set(d.c, { x: e.x, y: e.y, taille: e.s, boite: b });
  }
  ctx.restore();
  return places;
}

/** Dessine la carte dans le bloc ; `t` : instant de l'animation (Infinity : image fixe). */
export function dessinerCarteDepartements(o: Outils, g: Bloc, format: string, carte: CarteDepartements, fond: FondDepartements, cache: Map<string, Prepare>) {
  const { ctx, t, sombre, ecrire } = o;
  const fixe = !Number.isFinite(t);
  const p = preparerCarte(cache, format, g, carte, fond);
  if (carte.zones && !p.zones) p.zones = carte.zones.map((z) => new Path2D(z.d));
  const { vue, chemins, france, terres, frontieres, encart } = p;
  const texte = sombre ? '#e6ecf5' : '#1d2433';
  const doux = sombre ? '#9fb0cf' : '#5b6577';
  const mer = sombre ? '#14284f' : '#d7e4ee';
  const vide = sombre ? '#3a4a6e' : '#d9d6cf';
  const tl = Math.max(12, g.w / 50);

  // Ordre d'apparition.
  const codes = fond.departements.map((x) => x.code);
  const ordre = carte.ordre ?? [...codes].sort((a, b) => (COORDS_DEPARTEMENTS[a]?.lon ?? 0) - (COORDS_DEPARTEMENTS[b]?.lon ?? 0));
  const rang = new Map(ordre.map((c, i) => [c, i] as const));
  const apparition = (c: string) => (fixe ? 1 : avance(t, 0.3 + ((rang.get(c) ?? ordre.length) / Math.max(1, ordre.length)) * (FIN_DEPARTEMENTS - 0.6), 0.3));

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(g.x, g.y, g.w, g.h, 16);
  ctx.clip();
  ctx.fillStyle = mer;
  ctx.fillRect(g.x, g.y, g.w, g.h);

  const remplir = (v: Vue, filtre: (c: string) => boolean, epaisseur: number) => {
    ctx.save();
    ctx.translate(v.tx, v.ty);
    ctx.scale(v.echelle, v.echelle);
    for (const [c, ch] of chemins) {
      if (!filtre(c)) continue;
      ctx.fillStyle = vide;
      ctx.fill(ch);
      const a = apparition(c);
      const coul = carte.couleurs[c];
      if (coul && a > 0) {
        ctx.globalAlpha = a;
        ctx.fillStyle = coul;
        ctx.fill(ch);
        ctx.globalAlpha = 1;
      }
    }
    if (carte.zones && p.zones) {
      carte.zones.forEach((z, i) => {
        const a = filtre(z.dep) ? apparition(z.dep) : 0;
        if (a <= 0) return;
        ctx.globalAlpha = a;
        ctx.fillStyle = z.couleur;
        ctx.fill(p.zones![i], 'evenodd');
      });
      ctx.globalAlpha = 1;
    }
    ctx.lineJoin = 'round';
    ctx.strokeStyle = sombre ? 'rgba(10,18,36,0.75)' : 'rgba(255,255,255,0.9)';
    ctx.lineWidth = epaisseur / v.echelle;
    for (const [c, ch] of chemins) if (filtre(c)) ctx.stroke(ch);
    ctx.restore();
  };

  // Les pays voisins, puis la France.
  ctx.save();
  ctx.translate(vue.tx, vue.ty);
  ctx.scale(vue.echelle, vue.echelle);
  ctx.fillStyle = sombre ? '#25365f' : '#ebe8e1';
  ctx.fill(terres, 'evenodd');
  effacerCote(ctx, fond.departements, france, mer);
  dessinerFrontieres(ctx, france, frontieres, null, sombre ? '#445784' : '#b3afa3', 1);
  ctx.restore();
  remplir(vue, () => true, 1.1);

  // Valeurs écrites dans les départements (sauf la petite couronne, mise en médaillon), placées une fois pour toutes.
  const paris = versEcran(versMonde(48.857, 2.352), vue);
  const rp = Math.max(6, vue.echelle * 14);
  const trait = encart ? { x0: paris.x - rp * 0.7, y0: paris.y - rp * 0.7, x1: encart.cx + encart.r * 0.7, y1: encart.cy + encart.r * 0.7 } : null;
  const rv = Math.max(3.5, tl * 0.28) + 2;
  const pointsVilles = (carte.villes ?? []).map((v) => versEcran(versMonde(v.lat, v.lon), vue));
  if (carte.textes && !p.valeurs) {
    const textes = Object.entries(carte.textes);
    const obstacles: Bloc[] = pointsVilles.map((q) => ({ x: q.x - rv, y: q.y - rv, w: rv * 2, h: rv * 2 }));
    if (encart && trait) {
      obstacles.push({ x: encart.cx - encart.r, y: encart.cy - encart.r, w: encart.r * 2, h: encart.r * 2 }, { x: paris.x - rp, y: paris.y - rp, w: rp * 2, h: rp * 2 });
      const n = Math.ceil(Math.hypot(trait.x1 - trait.x0, trait.y1 - trait.y0) / 3);
      for (let k = 0; k <= n; k++) obstacles.push({ x: trait.x0 + ((trait.x1 - trait.x0) * k) / n - 1.5, y: trait.y0 + ((trait.y1 - trait.y0) * k) / n - 1.5, w: 3, h: 3 });
    }
    const z = p.carte;
    p.valeurs = placerValeurs(ctx, p, vue, textes.filter(([c]) => !encart || !PETITE_COURONNE.includes(c)), (dim) => Math.max(8, Math.min(tl * 0.82, dim * 0.2)), (b) => b.x >= z.x + 3 && b.y >= z.y + 3 && b.x + b.w <= z.x + z.w - 3 && b.y + b.h <= z.y + z.h - 3, obstacles);
    if (encart) {
      const dansCercle = (b: Bloc) => [b.x, b.x + b.w].every((x) => [b.y, b.y + b.h].every((y) => Math.hypot(x - encart.cx, y - encart.cy) <= encart.r - 3));
      p.valeursEncart = placerValeurs(ctx, p, encart.vue, textes.filter(([c]) => PETITE_COURONNE.includes(c)), (dim) => Math.max(8, Math.min(tl * 0.85, dim * 0.3)), dansCercle, []);
    }
  }
  const ecrireValeurs = (places: Map<string, Valeur> | undefined) => {
    if (!carte.textes || !places) return;
    for (const [c, pl] of places) {
      const lib = carte.textes[c];
      if (!lib || apparition(c) <= 0) continue;
      ctx.globalAlpha = apparition(c);
      ecrire(lib, pl.x, pl.y + pl.taille * 0.36, pl.taille, 800, encreSur(carte.couleurs[c] ?? vide), Infinity, 'center', POLICE);
      ctx.globalAlpha = 1;
    }
  };
  ecrireValeurs(p.valeurs);

  // Médaillon : Paris et la petite couronne.
  if (encart && trait) {
    ctx.strokeStyle = texte;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(paris.x, paris.y, rp, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(trait.x0, trait.y0);
    ctx.lineTo(trait.x1, trait.y1);
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.arc(encart.cx, encart.cy, encart.r, 0, Math.PI * 2);
    ctx.fillStyle = mer;
    ctx.fill();
    ctx.clip();
    remplir(encart.vue, (c) => PETITE_COURONNE.includes(c), 1.6);
    ecrireValeurs(p.valeursEncart);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(encart.cx, encart.cy, encart.r, 0, Math.PI * 2);
    ctx.strokeStyle = texte;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Villes : un point, une étiquette sans chevauchement, un trait quand elle est écartée.
  const villes = carte.villes ?? [];
  if (villes.length) {
    const points = pointsVilles;
    // Valeurs longues (plages de dates) : étiquettes plus petites.
    const long = villes.some((v) => v.valeur.length > 10);
    const serre = villes.length > 14;
    const tn = tl * (long || serre ? 0.6 : 0.72);
    const tv = tl * (long ? 0.82 : serre ? 0.9 : 1.02);
    const placees: Bloc[] = [...(encart ? [{ x: encart.cx - encart.r, y: encart.cy - encart.r, w: encart.r * 2, h: encart.r * 2 }] : []), ...[...(p.valeurs?.values() ?? [])].map((q) => q.boite)];
    const zone = p.carte;
    // Part d'une étiquette posée sur la France : neuf points testés dans le contour (coordonnées du monde).
    const surTerre = (ex: number, ey: number, w: number, h: number) => {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      let n = 0;
      for (const fx of [0, 0.5, 1]) for (const fy of [0, 0.5, 1]) if (ctx.isPointInPath(france, (ex + fx * w - vue.tx) / vue.echelle, (ey + fy * h - vue.ty) / vue.echelle)) n++;
      ctx.restore();
      return n;
    };
    const etiquettes = (p.etiquettes ??= villes.map((v, i) => {
      ctx.font = `800 ${tn}px ${POLICE}`;
      const l1 = ctx.measureText(v.nom.toUpperCase()).width;
      ctx.font = `900 ${tv}px ${TITRE}`;
      const l2 = ctx.measureText(v.valeur).width;
      ctx.font = `700 ${tn * 0.9}px ${POLICE}`;
      const l3 = v.detail ? ctx.measureText(v.detail).width : 0;
      const w = Math.max(l1, l2, l3) + tl * 1.1;
      const h = tn * 1.5 + tv * 1.15 + (v.detail ? tn * 1.15 : 0) + tl * 0.3;
      const { x, y } = points[i];
      const d = tl * 0.7;
      const essais: [number, number][] = [[x - w / 2, y - d - h], [x - w / 2, y + d], [x + d, y - h / 2], [x - d - w, y - h / 2], [x + d, y - h - d], [x - d - w, y - h - d], [x + d, y + d], [x - d - w, y + d]];
      // Puis tout autour, de plus en plus loin.
      for (const r of carte.large ? [2.5, 4, 5.5, 7, 9, 12, 16, 20, 25, 30] : [2.5, 4, 5.5, 7])
        for (let k = 0, n = r > 7 ? 16 : 12; k < n; k++) {
          const a = (k / n) * Math.PI * 2;
          essais.push([x + Math.cos(a) * r * d - w / 2, y + Math.sin(a) * r * d - h / 2]);
        }
      const dedans = ([ex, ey]: [number, number]): [number, number] => [Math.max(zone.x + 4, Math.min(zone.x + zone.w - w - 4, ex)), Math.max(zone.y + 4, Math.min(zone.y + zone.h - h - 4, ey))];
      const libre = (ex: number, ey: number) => !placees.some((q) => ex < q.x + q.w + 3 && ex + w + 3 > q.x && ey < q.y + q.h + 3 && ey + h + 3 > q.y) && !points.some((q, j) => j !== i && q.x > ex - 5 && q.x < ex + w + 5 && q.y > ey - 5 && q.y < ey + h + 5);
      // Sans place libre : celle qui recouvre le moins les étiquettes déjà posées.
      const recouvre = ([ex, ey]: [number, number]) => placees.reduce((s, q) => s + Math.max(0, Math.min(ex + w, q.x + q.w) - Math.max(ex, q.x)) * Math.max(0, Math.min(ey + h, q.y + q.h) - Math.max(ey, q.y)), 0);
      const places = essais.map(dedans);
      const libres = places.filter(([ex, ey]) => libre(ex, ey));
      // Au large : la place libre la plus proche qui couvre le moins la France.
      const choix = (carte.large && libres.length ? libres.map((c) => ({ c, n: surTerre(c[0], c[1], w, h) })).reduce((a, b) => (b.n < a.n ? b : a)).c : libres[0]) ?? places.reduce((a, b) => (recouvre(b) < recouvre(a) ? b : a));
      const et = { x: choix[0], y: choix[1], w, h };
      placees.push(et);
      return et;
    }));
    villes.forEach((v, i) => {
      const a = fixe ? 1 : avance(t, FIN_DEPARTEMENTS + (i / Math.max(1, villes.length)) * (FIN_CARTE - FIN_DEPARTEMENTS - 0.3), 0.3);
      if (a <= 0) return;
      const { x, y } = points[i];
      const et = etiquettes[i];
      ctx.globalAlpha = a;
      const cx = Math.max(et.x, Math.min(et.x + et.w, x));
      const cy = Math.max(et.y, Math.min(et.y + et.h, y));
      if (Math.hypot(cx - x, cy - y) > tl * 0.5) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(cx, cy);
        ctx.strokeStyle = 'rgba(15,27,51,0.75)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.roundRect(et.x, et.y, et.w, et.h, tl * 0.45);
      ctx.fillStyle = 'rgba(15,27,51,0.9)';
      ctx.fill();
      const xc = et.x + et.w / 2;
      let yl = et.y + tl * 0.2 + tn * 1.1;
      ecrire(v.nom.toUpperCase(), xc, yl, tn, 800, '#c9d4ea', et.w, 'center', POLICE);
      yl += tv * 1.15;
      ecrire(v.valeur, xc, yl, tv, 900, '#ffffff', et.w, 'center', TITRE);
      if (v.detail) ecrire(v.detail, xc, yl + tn * 1.15, tn * 0.9, 700, '#c9d4ea', et.w, 'center', POLICE);
      ctx.beginPath();
      ctx.arc(x, y, Math.max(3.5, tl * 0.28), 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#1b2d52';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
  }

  // Légende, sous la carte.
  const hl = hauteurLegende(g, carte.legende);
  const yl = g.y + g.h - hl;
  ctx.fillStyle = sombre ? '#142340' : '#ffffff';
  ctx.fillRect(g.x, yl, g.w, hl);
  const l = carte.legende;
  ecrire(l.titre.toUpperCase(), g.x + tl, yl + tl * 1.35, tl * 0.72, 900, doux, g.w - 2 * tl, 'left', POLICE);
  if (l.type === 'classes') {
    const parLigne = l.classes.length > 4 ? Math.ceil(l.classes.length / 2) : l.classes.length;
    const colW = (g.w - 2 * tl) / parLigne;
    l.classes.forEach((c, k) => {
      const x = g.x + tl + (k % parLigne) * colW;
      const y = yl + tl * 2.75 + Math.floor(k / parLigne) * tl * 1.45;
      ctx.fillStyle = c.couleur;
      ctx.beginPath();
      ctx.roundRect(x, y - tl * 0.78, tl * 1.5, tl * 0.95, 3);
      ctx.fill();
      ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.3)' : 'rgba(20,30,50,0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ecrire(c.libelle, x + tl * 1.9, y, tl * 0.8, 700, texte, colW - tl * 2.1, 'left', POLICE);
    });
  } else {
    const x0 = g.x + tl;
    const w = g.w - 2 * tl;
    const y = yl + tl * 2.1;
    const grad = ctx.createLinearGradient(x0, 0, x0 + w, 0);
    l.couleurs.forEach((c, i) => grad.addColorStop(i / Math.max(1, l.couleurs.length - 1), c));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x0, y, w, tl * 0.7, 4);
    ctx.fill();
    for (const gr of l.graduations) {
      const x = x0 + gr.pos * w;
      ctx.fillStyle = texte;
      ctx.fillRect(x - 0.5, y + tl * 0.7, 1, tl * 0.3);
      ecrire(gr.libelle, Math.max(x0 + tl, Math.min(x0 + w - tl, x)), y + tl * 1.9, tl * 0.75, 800, texte, tl * 5, 'center', POLICE);
    }
  }
  ctx.restore();
}
