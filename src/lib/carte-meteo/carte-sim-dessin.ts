import { avance, type Bloc, type Outils } from './affiche-fiche';
import { ajusterVue, versEcran, versMonde, type Boite, type Vue } from './projection-france';
import { dessinerLisse, preparerLisse, type ChampLisse } from './carte-sim-lisse';
import { bordFrance, dessinerFrontieres, effacerCote } from './lisere-cote';
import type { Relief } from './video-neige';
import { dessinerNeigeRelief, type CarresNeige } from './retro-neige-relief';

/**
 * Carte des carrés SIM2 de 8 km (Météo-France) sur le fond de France : une couleur par classe, coupée au bord de la France, des étiquettes
 * de lieux qui ne se recouvrent pas et une légende. Sert aux cartes de l'époque d'El Niño et aux rétrospectives.
 */
const POLICE = "'Inter Meteo', Inter, sans-serif";
const LEGENDE = 46;

export interface FondSim { france: { code: string; d: string }[]; terres: string[]; frontieres: string[]; boite: Boite; /** Relief (neige de la Rétrospective sur le relief). */ reliefs?: Relief[] }
export interface EchelleSim {
  /** Bas de chaque classe (la première prend tout ce qui est dessous quand `dessous`). */
  seuils: number[];
  couleurs: string[];
  /** Texte sous chaque case de la légende. */
  libelles: string[];
  titre: string;
  dessous?: boolean;
}
export function couleurSim(e: Pick<EchelleSim, 'seuils' | 'couleurs' | 'dessous'>, v: number | null): string | null {
  if (v == null) return null;
  if (v < e.seuils[0]) return e.dessous ? e.couleurs[0] : null;
  let k = 0;
  while (k + 1 < e.seuils.length && v >= e.seuils[k + 1]) k++;
  return e.couleurs[k];
}
/** Lieu écrit sur la carte : nom et valeur ; `fort` : mis en avant (cadre de couleur). */
export interface PointSim { nom: string; lat: number; lon: number; valeur: string; couleur: string; fort?: boolean }

/**
 * Film jour par jour (neige au sol) : la valeur de chaque carré de `idx` chaque jour ; la carte passe d'un jour au suivant en fondu des
 * valeurs, de DEBUT_FILM à FIN_FILM, puis rejoint la carte finale (`valeurs` de preparerCarteSim : le plus fort de la période).
 */
export interface FilmSim {
  idx: number[];
  jours: { date: string; h: number[] }[];
  titreFin: string;
  /** Neige : des flocons tombent sur les carrés où la hauteur augmente le jour montré (`avant` : la veille du premier jour). */
  flocons?: boolean;
  avant?: number[] | null;
  /** Film d'une autre mesure (température, pluie) : la neige au sol des mêmes carrés chaque jour, pour les flocons (`avant` : la veille). */
  neige?: { h: number[][]; avant: number[] | null } | null;
  /** Neige dessinée sur le relief, pixel par pixel, au lieu des carrés (retro-neige-relief.ts). */
  relief?: CarresNeige | null;
}
export const DEBUT_FILM = 0.3;
export const FIN_FILM = 5.8;
const FONDU_FILM = 0.6;
interface FilmPret extends FilmSim { rects: [number, number, number, number][]; fin: number[] }

export interface CarteSimPrete {
  film: FilmPret | null;
  echelle: EchelleSim;
  classes: Path2D[];
  boite: Boite;
  france: Path2D;
  /** Les carrés ne sont dessinés que dans ces départements (null : toute la France). */
  coupe: Path2D | null;
  deps: Path2D[];
  terres: Path2D;
  frontieres: Path2D;
  /** Frontière terrestre de la France au contour des départements (null : terres pas encore chargées). */
  bord: Path2D | null;
  /** Contours des départements (côte exacte, calculée une fois). */
  departements: { d: string }[];
  vues: Map<string, Vue>;
  /** Rendu lissé (courbes au lieu des carrés de 8 km) et valeurs de chaque carré de la grille (NaN : sans valeur). */
  lisse: ChampLisse | null;
  valeurs: Float32Array;
}
/** Cadre en degrés [sud, nord, ouest, est] ; null : toute la France. */
export function preparerCarteSim(lat: number[], lon: number[], valeurs: (number | null)[], echelle: EchelleSim, fond: FondSim, cadre: [number, number, number, number] | null, film: FilmSim | null = null, options: { demi?: number; departements?: string[]; lisse?: boolean } = {}): CarteSimPrete {
  const classes = echelle.couleurs.map(() => new Path2D());
  // Demi-côté d'un carré (degrés de latitude) : 0,0375 pour les carrés SIM2 de 8 km.
  const demi = options.demi ?? 0.0375;
  const carre = (i: number): [number, number, number, number] => {
    const dl = demi / Math.cos((lat[i] * Math.PI) / 180);
    const a = versMonde(lat[i] + demi, lon[i] - dl);
    const b = versMonde(lat[i] - demi, lon[i] + dl);
    return [a.x, a.y, b.x - a.x, b.y - a.y];
  };
  for (let i = 0; i < valeurs.length; i++) {
    const coul = couleurSim(echelle, valeurs[i]);
    if (!coul) continue;
    classes[echelle.couleurs.indexOf(coul)].rect(...carre(i));
  }
  const boite = cadre
    ? (() => {
        const [no, se] = [versMonde(cadre[1], cadre[2]), versMonde(cadre[0], cadre[3])];
        return { minX: no.x, minY: no.y, maxX: se.x, maxY: se.y };
      })()
    : fond.boite;
  return {
    film: film && film.jours.length ? { ...film, rects: film.idx.map(carre), fin: film.idx.map((i) => valeurs[i] ?? 0) } : null,
    echelle, classes, boite,
    france: new Path2D(fond.france.map((x) => x.d).join('')),
    coupe: options.departements ? new Path2D(fond.france.filter((x) => options.departements!.includes(x.code)).map((x) => x.d).join('')) : null,
    deps: fond.france.map((x) => new Path2D(x.d)),
    terres: new Path2D(fond.terres.join('')), frontieres: new Path2D(fond.frontieres.join('')), bord: bordFrance(fond.france), departements: fond.france, vues: new Map(),
    lisse: options.lisse && typeof document !== 'undefined' ? preparerLisse(lat, lon, cadre) : null,
    valeurs: Float32Array.from(valeurs, (v) => (v == null ? NaN : v)),
  };
}

/** Flocons sur toute la carte, tirés une fois pour toutes (même tirage à chaque image : l'aperçu et la vidéo sont identiques). */
const FLOCONS = (() => {
  let graine = 4242;
  const hasard = () => ((graine = (graine * 16807) % 2147483647) - 1) / 2147483646;
  return Array.from({ length: 1600 }, () => ({ x: hasard(), y: hasard(), vitesse: 26 + hasard() * 30, r: 1.4 + hasard() * 2.1, amplitude: 3 + hasard() * 6, phase: hasard() * Math.PI * 2, rang: hasard() }));
})();
/** Hausse de la neige au sol (cm) : de peu, assez, beaucoup ; part des flocons qui tombent dans chaque cas. */
const HAUSSES = [1, 5, 15];
const DENSITES = [0.45, 0.75, 1];
/** Densité des flocons selon la hausse du jour au point (cm). */
const densite = (h: number) => (h >= HAUSSES[2] ? DENSITES[2] : h >= HAUSSES[1] ? DENSITES[1] : h >= HAUSSES[0] ? DENSITES[0] : 0);

/** Flocons qui tombent sur le bloc (pixels de l'affiche) ; `hausse` : hausse au point du flocon ; `plafond` : densité au plus. */
function dessinerFlocons(ctx: CanvasRenderingContext2D, g: Bloc, s: number, alpha: number, hausse: (p: { x: number; y: number }) => number, plafond = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(30,58,138,0.6)';
  ctx.lineWidth = 0.9;
  for (const fl of FLOCONS) {
    if (fl.rang > plafond) continue;
    const pt = { x: g.x + fl.x * g.w + fl.amplitude * Math.sin(fl.phase + s * 1.4), y: g.y + ((fl.y * g.h + fl.vitesse * s) % g.h) };
    if (fl.rang > densite(hausse(pt))) continue;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, fl.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

const dateFilm = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^1 /, '1er ');

export function dessinerCarteSim(o: Outils, g: Bloc, p: CarteSimPrete, points: PointSim[]) {
  const { ctx, t, sombre, ecrire } = o;
  // Pixels réels par pixel de l'affiche (export en haute définition).
  const ratio = Math.max(1, Math.abs(ctx.getTransform().a));
  const cle = `${g.x},${g.y},${g.w},${g.h}`;
  let v = p.vues.get(cle);
  if (!v) p.vues.set(cle, (v = ajusterVue(p.boite, { gauche: g.x, haut: g.y, droite: g.x + g.w, bas: g.y + g.h - LEGENDE }, 0.03)));
  const vu = v;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(g.x, g.y, g.w, g.h, 12);
  ctx.clip();
  ctx.fillStyle = sombre ? '#14284f' : '#cfe0ec';
  ctx.fillRect(g.x, g.y, g.w, g.h);
  const trait = (chemin: Path2D, couleur: string, l: number) => {
    ctx.strokeStyle = couleur;
    ctx.lineWidth = l / vu.echelle;
    ctx.lineJoin = 'round';
    ctx.stroke(chemin);
  };
  ctx.save();
  ctx.translate(vu.tx, vu.ty);
  ctx.scale(vu.echelle, vu.echelle);
  ctx.fillStyle = sombre ? '#25365f' : '#e6e3da';
  ctx.fill(p.terres, 'evenodd');
  effacerCote(ctx, p.departements, p.france, sombre ? '#14284f' : '#cfe0ec');
  dessinerFrontieres(ctx, p.france, p.frontieres, null, sombre ? '#445784' : '#b3afa3', 1);
  ctx.fillStyle = sombre ? '#3a4d7d' : '#fbfcfe';
  ctx.fill(p.france);
  // Les carrés, classe après classe (ou jour après jour pour un film), coupés au bord de la France.
  ctx.save();
  ctx.clip(p.coupe ?? p.france);
  const f = p.film;
  const enFilm = f && Number.isFinite(t) && t < FIN_FILM + FONDU_FILM;
  let jourFilm: string | null = null;
  /** Neige sur le relief : valeurs par carré du relief, à partir des valeurs par carré du film. */
  const surRelief = (valeur: (c: number) => number) => {
    const out = new Float32Array(f!.relief!.grille.length);
    f!.relief!.rangFilm.forEach((r, c) => {
      if (r >= 0) out[r] = valeur(c);
    });
    return out;
  };
  /** Retour aux pixels de l'affiche (la découpe reste). */
  const versEcranAffiche = () => {
    ctx.scale(1 / vu.echelle, 1 / vu.echelle);
    ctx.translate(-vu.tx, -vu.ty);
  };
  const finesse = Math.min(ratio, Math.sqrt(420_000 / (g.w * g.h)));
  // Carte lissée : pleine finesse pour l'export (image et vidéo, faites image par image hors de la page) ; plus légère pour l'aperçu
  // de la page, qui doit suivre l'animation en direct.
  const apercu = typeof HTMLCanvasElement !== 'undefined' && ctx.canvas instanceof HTMLCanvasElement && ctx.canvas.isConnected;
  const finesseLisse = apercu ? Math.min(ratio, Math.sqrt(300_000 / (g.w * g.h))) : Math.max(1, Math.min(ratio, Math.sqrt(1_600_000 / (g.w * g.h))));
  if (f && enFilm) {
    // Valeurs du moment : fondu entre deux jours, puis vers la carte finale.
    const nj = f.jours.length;
    const x = Math.max(0, Math.min(1, (t - DEBUT_FILM) / (FIN_FILM - DEBUT_FILM))) * (nj - 1);
    const k0 = Math.floor(x);
    const k1 = Math.min(nj - 1, k0 + 1);
    const fr = x - k0;
    const versFin = Math.max(0, Math.min(1, (t - FIN_FILM) / FONDU_FILM));
    const apparition = Math.max(0, Math.min(1, (t - DEBUT_FILM + 0.3) / 0.3));
    jourFilm = f.jours[Math.round(x)].date;
    const valeurDuMoment = (c: number) => (f.jours[k0].h[c] * (1 - fr) + f.jours[k1].h[c] * fr) * (1 - versFin) + f.fin[c] * versFin;
    // Flocons : là où la neige au sol a augmenté le jour affiché ; pas pendant le fondu final.
    const d = Math.round(x);
    const neige = f.neige ? f.neige.h : f.jours.map((j) => j.h);
    const avant = f.neige ? f.neige.avant : f.avant;
    const avecFlocons = !!f.flocons && versFin < 1 && (d > 0 || !!avant);
    const hausseCarre = (c: number) => neige[d][c] - (d > 0 ? neige[d - 1][c] : avant![c]);
    ctx.globalAlpha = apparition;
    if (f.relief) {
      ctx.save();
      versEcranAffiche();
      const image = dessinerNeigeRelief(ctx, f.relief, vu, g, finesse, surRelief(valeurDuMoment), p.echelle, sombre, avecFlocons ? surRelief(hausseCarre) : null);
      if (avecFlocons) dessinerFlocons(ctx, g, t - DEBUT_FILM, apparition * (1 - versFin), (fl) => image.hausseEn(fl.x, fl.y));
      ctx.restore();
    } else {
      if (p.lisse) {
        const vals = new Float32Array(p.valeurs.length).fill(NaN);
        f.idx.forEach((i, c) => (vals[i] = valeurDuMoment(c)));
        ctx.save();
        versEcranAffiche();
        dessinerLisse(ctx, p.lisse, vu, g, finesseLisse, vals, p.echelle);
        ctx.restore();
      } else {
        const chemins = p.echelle.couleurs.map(() => new Path2D());
        f.rects.forEach((r, c) => {
          const coul = couleurSim(p.echelle, valeurDuMoment(c));
          if (coul) chemins[p.echelle.couleurs.indexOf(coul)].rect(...r);
        });
        chemins.forEach((chemin, k) => {
          ctx.fillStyle = p.echelle.couleurs[k];
          ctx.fill(chemin);
        });
      }
      if (avecFlocons) {
        const zones = HAUSSES.map(() => new Path2D());
        f.rects.forEach((r, c) => {
          const h = hausseCarre(c);
          let k = -1;
          while (k + 1 < HAUSSES.length && h >= HAUSSES[k + 1]) k++;
          if (k >= 0) zones[k].rect(...r);
        });
        zones.forEach((zone, k) => {
          ctx.save();
          ctx.clip(zone);
          versEcranAffiche();
          dessinerFlocons(ctx, g, t - DEBUT_FILM, apparition * (1 - versFin), () => HAUSSES[k], DENSITES[k]);
          ctx.restore();
        });
      }
    }
  } else if (f?.relief) {
    ctx.save();
    versEcranAffiche();
    dessinerNeigeRelief(ctx, f.relief, vu, g, finesse, surRelief((c) => f.fin[c]), p.echelle, sombre, null);
    ctx.restore();
  } else if (p.lisse) {
    // Carte lissée : elle apparaît en fondu (sans film).
    ctx.globalAlpha = Number.isFinite(t) && !f ? avance(t, 0.3, 1.2) : 1;
    if (ctx.globalAlpha > 0) {
      ctx.save();
      versEcranAffiche();
      dessinerLisse(ctx, p.lisse, vu, g, finesseLisse, p.valeurs, p.echelle);
      ctx.restore();
    }
  } else {
    const n = p.classes.length;
    p.classes.forEach((chemin, k) => {
      const a = Number.isFinite(t) && !f ? avance(t, 0.3 + (k * 1.6) / n, 0.5) : 1;
      if (a <= 0) return;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.echelle.couleurs[k];
      ctx.fill(chemin);
    });
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  for (const dep of p.deps) trait(dep, sombre ? 'rgba(255,255,255,0.25)' : 'rgba(71,85,105,0.35)', 0.7);
  trait(p.france, sombre ? 'rgba(255,255,255,0.6)' : 'rgba(51,65,85,0.7)', 1.2);
  if (p.bord) trait(p.bord, sombre ? '#445784' : '#b3afa3', 1.6);
  ctx.restore();

  // Film : la date du jour montré, puis le titre de la carte finale, en haut à gauche.
  const posees: { x: number; y: number; w: number; h: number }[] = [];
  if (f) {
    const texte = jourFilm ? dateFilm(jourFilm) : f.titreFin;
    ctx.font = `900 ${jourFilm ? 22 : 16}px ${POLICE}`;
    const w = ctx.measureText(texte).width + 26;
    const h = jourFilm ? 40 : 32;
    ctx.save();
    ctx.globalAlpha = jourFilm ? Math.max(0, Math.min(1, (t - DEBUT_FILM + 0.3) / 0.3)) : 1;
    ctx.beginPath();
    ctx.roundRect(g.x + 12, g.y + 12, w, h, 9);
    ctx.fillStyle = 'rgba(15,23,42,0.82)';
    ctx.fill();
    ecrire(texte, g.x + 25, g.y + 12 + (jourFilm ? 28 : 22), jourFilm ? 22 : 16, 900, '#ffffff');
    ctx.restore();
    posees.push({ x: g.x + 12, y: g.y + 12, w, h });
  }
  // Lieux : à droite du point, sinon à gauche, au-dessus ou au-dessous, sans en recouvrir un autre.
  const debutLieux = f ? FIN_FILM + 0.4 : 2.4;
  points.forEach((pt, k) => {
    const a = Number.isFinite(t) ? avance(t, debutLieux + k * 0.12, 0.4) : 1;
    const e = versEcran(versMonde(pt.lat, pt.lon), vu);
    if (e.x < g.x + 10 || e.x > g.x + g.w - 10 || e.y < g.y + 10 || e.y > g.y + g.h - LEGENDE - 10) return;
    ctx.font = `800 13px ${POLICE}`;
    const wn = ctx.measureText(pt.nom).width;
    ctx.font = `900 14px ${POLICE}`;
    const wv = pt.valeur ? ctx.measureText(pt.valeur).width : 0;
    const w = Math.max(wn, wv) + 14;
    const h = pt.valeur ? 38 : 22;
    const essais = [[e.x + 7, e.y - h / 2], [e.x - 7 - w, e.y - h / 2], [e.x - w / 2, e.y - h - 7], [e.x - w / 2, e.y + 7]];
    const dans = ([x, y]: number[]) => x >= g.x + 4 && x + w <= g.x + g.w - 4 && y >= g.y + 4 && y + h <= g.y + g.h - LEGENDE - 2;
    const libre = ([x, y]: number[]) => posees.every((r) => x + w + 3 < r.x || r.x + r.w + 3 < x || y + h + 3 < r.y || r.y + r.h + 3 < y);
    const place = essais.find((q) => dans(q) && libre(q));
    if (!place) return;
    const [x, y] = place;
    posees.push({ x, y, w, h }, { x: e.x - 4, y: e.y - 4, w: 8, h: 8 });
    if (a <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, a);
    ctx.beginPath();
    ctx.arc(e.x, e.y, pt.fort ? 4.5 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#111827';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.93)';
    ctx.shadowColor = 'rgba(15,23,42,0.2)';
    ctx.shadowBlur = 6;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    if (pt.fort) {
      ctx.strokeStyle = pt.couleur;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ecrire(pt.nom, x + 7, y + 15, 13, 800, '#1f2937');
    if (pt.valeur) ecrire(pt.valeur, x + 7, y + 32, 14, 900, pt.couleur);
    ctx.restore();
  });

  // Légende : une case par classe, son libellé dessous.
  const ly = g.y + g.h - LEGENDE + 6;
  ctx.fillStyle = sombre ? 'rgba(15,23,42,0.75)' : 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.roundRect(g.x + 8, ly, g.w - 16, LEGENDE - 14, 8);
  ctx.fill();
  ecrire(p.echelle.titre, g.x + 18, ly + 21, 13, 800, sombre ? '#ffffff' : '#1f2937', g.w * 0.3);
  const x0 = g.x + 18 + g.w * 0.31;
  const lw = (g.x + g.w - 18 - x0) / p.echelle.couleurs.length;
  p.echelle.couleurs.forEach((coul, k) => {
    ctx.fillStyle = coul;
    ctx.fillRect(x0 + k * lw, ly + 5, lw - 2, 11);
    ecrire(p.echelle.libelles[k] ?? '', x0 + k * lw + (lw - 2) / 2, ly + 29, 11, 700, sombre ? '#dbe4f3' : '#475569', lw - 2, 'center');
  });
  ctx.restore();
}
