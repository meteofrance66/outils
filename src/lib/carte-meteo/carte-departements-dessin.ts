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
  /** Taille de chaque département à l'écran (px). */
  tailles: Map<string, number>;
  carte: Bloc;
  encart: { cx: number; cy: number; r: number; vue: Vue } | null;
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
  const tailles = new Map(fond.departements.map((x) => [x.code, Math.sqrt((x.boite.maxX - x.boite.minX) * (x.boite.maxY - x.boite.minY)) * vue.echelle] as const));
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
    tailles,
    carte: zone,
    encart,
  };
  cache.set(format, p);
  return p;
}

/** Dessine la carte dans le bloc ; `t` : instant de l'animation (Infinity : image fixe). */
export function dessinerCarteDepartements(o: Outils, g: Bloc, format: string, carte: CarteDepartements, fond: FondDepartements, cache: Map<string, Prepare>) {
  const { ctx, t, sombre, ecrire } = o;
  const fixe = !Number.isFinite(t);
  const p = preparerCarte(cache, format, g, carte, fond);
  const { vue, chemins, france, terres, frontieres, tailles, encart } = p;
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

  // Valeurs écrites dans les départements (sauf la petite couronne, mise en médaillon).
  const ecrireValeurs = (v: Vue, filtre: (c: string) => boolean, tailleMax: number) => {
    if (!carte.textes) return;
    for (const [c, lib] of Object.entries(carte.textes)) {
      if (!filtre(c) || apparition(c) <= 0) continue;
      const pt = COORDS_DEPARTEMENTS[c];
      if (!pt) continue;
      const { x, y } = versEcran(versMonde(pt.lat, pt.lon), v);
      const taille = Math.max(8, Math.min(tailleMax, (tailles.get(c) ?? 30) * (v === vue ? 0.2 : 0.6)));
      ctx.globalAlpha = apparition(c);
      ecrire(lib, x, y + taille * 0.36, taille, 800, encreSur(carte.couleurs[c] ?? vide), taille * 5, 'center', POLICE);
      ctx.globalAlpha = 1;
    }
  };
  const horsEncart = (c: string) => !encart || !PETITE_COURONNE.includes(c);
  ecrireValeurs(vue, horsEncart, tl * 0.82);

  // Médaillon : Paris et la petite couronne.
  if (encart) {
    const paris = versEcran(versMonde(48.857, 2.352), vue);
    ctx.strokeStyle = texte;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(paris.x, paris.y, Math.max(6, vue.echelle * 14), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(paris.x - Math.max(6, vue.echelle * 14) * 0.7, paris.y - Math.max(6, vue.echelle * 14) * 0.7);
    ctx.lineTo(encart.cx + encart.r * 0.7, encart.cy + encart.r * 0.7);
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.arc(encart.cx, encart.cy, encart.r, 0, Math.PI * 2);
    ctx.fillStyle = mer;
    ctx.fill();
    ctx.clip();
    remplir(encart.vue, (c) => PETITE_COURONNE.includes(c), 1.6);
    ecrireValeurs(encart.vue, (c) => PETITE_COURONNE.includes(c), tl * 0.85);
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
    const points = villes.map((v) => versEcran(versMonde(v.lat, v.lon), vue));
    // Valeurs longues (plages de dates) : étiquettes plus petites.
    const long = villes.some((v) => v.valeur.length > 10);
    const serre = villes.length > 14;
    const tn = tl * (long || serre ? 0.6 : 0.72);
    const tv = tl * (long ? 0.82 : serre ? 0.9 : 1.02);
    const placees: Bloc[] = encart ? [{ x: encart.cx - encart.r, y: encart.cy - encart.r, w: encart.r * 2, h: encart.r * 2 }] : [];
    const zone = p.carte;
    const etiquettes = villes.map((v, i) => {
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
      for (const r of [2.5, 4, 5.5, 7])
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          essais.push([x + Math.cos(a) * r * d - w / 2, y + Math.sin(a) * r * d - h / 2]);
        }
      const dedans = ([ex, ey]: [number, number]): [number, number] => [Math.max(zone.x + 4, Math.min(zone.x + zone.w - w - 4, ex)), Math.max(zone.y + 4, Math.min(zone.y + zone.h - h - 4, ey))];
      const libre = (ex: number, ey: number) => !placees.some((q) => ex < q.x + q.w + 3 && ex + w + 3 > q.x && ey < q.y + q.h + 3 && ey + h + 3 > q.y) && !points.some((q, j) => j !== i && q.x > ex - 5 && q.x < ex + w + 5 && q.y > ey - 5 && q.y < ey + h + 5);
      // Sans place libre : celle qui recouvre le moins les étiquettes déjà posées.
      const recouvre = ([ex, ey]: [number, number]) => placees.reduce((s, q) => s + Math.max(0, Math.min(ex + w, q.x + q.w) - Math.max(ex, q.x)) * Math.max(0, Math.min(ey + h, q.y + q.h) - Math.max(ey, q.y)), 0);
      const places = essais.map(dedans);
      const choix = places.find(([ex, ey]) => libre(ex, ey)) ?? places.reduce((a, b) => (recouvre(b) < recouvre(a) ? b : a));
      const et = { x: choix[0], y: choix[1], w, h };
      placees.push(et);
      return et;
    });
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
