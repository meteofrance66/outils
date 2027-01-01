/**
 * Carte animée du vent sur le littoral : à chaque repère des côtes, une pastille de la couleur de la rafale (km/h), une flèche dans
 * le sens où souffle le vent, et la hauteur des vagues. Le film passe d'une heure à l'autre (toutes les 3 heures, sur 3 jours).
 */
import type { Habillage, Mise } from './affiche-style';
import { dessinerCadre, type Outils, type TextesFiche } from './affiche-fiche';
import { ajusterVue, versEcran, versMonde, type Vue } from './projection-france';
import { dessinerFrontieres } from './lisere-cote';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { metres, momentVagues, type VaguesFrance } from './vagues-france';
import { casesLittoral, CLASSES_RAFALES, couleurRafale, vagueA, type BilanLittoral, type PointLittoral, type VentLittoral } from './vent-littoral';

type Bloc = { x: number; y: number; w: number; h: number };
const POLICE = "'Inter Meteo', Inter, sans-serif";
const LEGENDE = 58;
const DEBUT = 0.8;
const FILM = 10;
export const DUREE_LITTORAL = DEBUT + FILM + 1.7;
/** France et ses mers, Corse comprise (comme la carte des vagues). */
const BOITE = (() => {
  const a = versMonde(51.4, -6.6);
  const b = versMonde(40.9, 10.4);
  return { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y };
})();

export interface FondLittoral {
  terres: string[];
  frontieres: string[];
  france: string[];
}
interface Prepare {
  vue: Vue;
  carte: Bloc;
  reperes: { p: PointLittoral; x: number; y: number }[];
  terres: Path2D;
  frontieres: Path2D;
  france: Path2D;
}

/** Valeur interpolée entre deux heures ; les directions par le plus court chemin. */
const entre = (a: number | null, b: number | null, r: number) => (a == null || b == null ? (a ?? b) : a + (b - a) * r);
const angleEntre = (a: number | null, b: number | null, r: number) => {
  if (a == null || b == null) return a ?? b;
  const d = ((b - a + 540) % 360) - 180;
  return (a + d * r + 360) % 360;
};

export function dessinateurLittoral(l: VentLittoral, b: BilanLittoral, vagues: VaguesFrance | null, fond: FondLittoral, fixe: number | null) {
  const n = l.heures.length;
  const cases = casesLittoral(b);
  const prets = new Map<string, Prepare>();

  const preparer = (g: Bloc): Prepare => {
    const cle = `${g.x},${g.y},${g.w},${g.h}`;
    const connu = prets.get(cle);
    if (connu) return connu;
    const carte = { x: g.x, y: g.y, w: g.w, h: g.h - LEGENDE };
    const vue = ajusterVue(BOITE, { gauche: carte.x, haut: carte.y, droite: carte.x + carte.w, bas: carte.y + carte.h }, 0.005);
    // Repères sans chevauchement, les plus venteux d'abord.
    const rayon = g.w < 700 ? 15 : 19;
    const tries = [...l.points].sort((x, y) => Math.max(0, ...y.r.map((v) => v ?? 0)) - Math.max(0, ...x.r.map((v) => v ?? 0)));
    const reperes: Prepare['reperes'] = [];
    for (const p of tries) {
      const e = versEcran(versMonde(p.lat, p.lon), vue);
      if (e.x < carte.x + rayon + 4 || e.x > carte.x + carte.w - rayon - 4 || e.y < carte.y + 64 || e.y > carte.y + carte.h - rayon - 14) continue;
      if (reperes.some((q) => Math.hypot(q.x - e.x, q.y - e.y) < rayon * 2.25)) continue;
      reperes.push({ p, ...e });
    }
    const chemin = (x: string[]) => new Path2D(x.join(''));
    const pr = { vue, carte, reperes, terres: chemin(fond.terres), frontieres: chemin(fond.frontieres), france: chemin(fond.france) };
    prets.set(cle, pr);
    return pr;
  };

  const position = (t: number) => (Number.isFinite(t) ? Math.max(0, Math.min(n - 1, ((t - DEBUT) / FILM) * (n - 1))) : (fixe ?? b.pic));

  const graphe = (o: Outils, g: Bloc) => {
    const { ctx, t, sombre, ecrire } = o;
    const p = preparer(g);
    const { carte, vue } = p;
    const f = position(t);
    const k = Math.floor(f);
    const r = f - k;
    const k2 = Math.min(n - 1, k + 1);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 12);
    ctx.clip();
    ctx.fillStyle = sombre ? '#14284f' : '#a9cde8';
    ctx.fillRect(g.x, g.y, g.w, g.h);
    ctx.save();
    ctx.translate(vue.tx, vue.ty);
    ctx.scale(vue.echelle, vue.echelle);
    ctx.fillStyle = sombre ? '#25365f' : '#e6e2d6';
    ctx.fill(p.terres, 'evenodd');
    dessinerFrontieres(ctx, p.france, p.frontieres, null, sombre ? '#445784' : '#b3afa3', 1);
    ctx.fillStyle = sombre ? '#33467a' : '#fbfcfe';
    ctx.fill(p.france);
    ctx.strokeStyle = sombre ? '#7d90c0' : '#5d6b7a';
    ctx.lineWidth = 1.1 / vue.echelle;
    ctx.stroke(p.france);
    ctx.restore();

    const rayon = g.w < 700 ? 15 : 19;
    const heure = l.heures[Math.min(n - 1, Math.round(f))];
    for (const { p: pt, x, y } of p.reperes) {
      const raf = entre(pt.r[k], pt.r[k2], r);
      if (raf == null) continue;
      const dir = angleEntre(pt.d[k], pt.d[k2], r);
      const couleur = couleurRafale(raf);
      // Flèche : le vent souffle vers (direction d'où il vient + 180°). Elle oscille un peu pendant le film, comme une manche à air.
      if (dir != null) {
        const a = (((dir + 180) % 360) * Math.PI) / 180 + (Number.isFinite(t) ? Math.sin(t * 5 + x) * 0.05 : 0);
        const [ux, uy] = [Math.sin(a), -Math.cos(a)];
        const long = rayon + 14 + Math.min(12, raf / 12);
        ctx.beginPath();
        ctx.moveTo(x + ux * long, y + uy * long);
        ctx.lineTo(x + ux * (rayon - 2) - uy * 9, y + uy * (rayon - 2) + ux * 9);
        ctx.lineTo(x + ux * (rayon - 2) + uy * 9, y + uy * (rayon - 2) - ux * 9);
        ctx.closePath();
        ctx.fillStyle = couleur;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x, y, rayon, 0, Math.PI * 2);
      ctx.fillStyle = couleur;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      const clair = raf >= 70 && raf < 90;
      ecrire(String(Math.round(raf)), x, y + (rayon < 17 ? 5 : 6), rayon < 17 ? 13 : 16, 900, clair ? '#13233d' : '#ffffff', rayon * 2 - 4, 'center');
      // Hauteur des vagues sous la pastille.
      const h = vagueA(vagues, heure, pt);
      if (h != null) {
        const s = `${metres(h)} m`;
        ctx.font = `800 12px ${POLICE}`;
        const w = ctx.measureText(s).width + 10;
        ctx.beginPath();
        ctx.roundRect(x - w / 2, y + rayon + 3, w, 17, 8.5);
        ctx.fillStyle = sombre ? 'rgba(11,21,51,0.9)' : 'rgba(255,255,255,0.95)';
        ctx.fill();
        ecrire(s, x, y + rayon + 15.5, 12, 800, sombre ? '#cfe3f1' : '#1f5f99', w, 'center');
      }
    }

    // Moment montré, en haut à gauche, et l'avancement du film.
    const quand = momentVagues(heure);
    ctx.font = `800 17px ${POLICE}`;
    const wq = ctx.measureText(quand).width + 26;
    ctx.beginPath();
    ctx.roundRect(carte.x + 12, carte.y + 12, wq, 34, 17);
    ctx.fillStyle = sombre ? 'rgba(11,21,51,0.86)' : 'rgba(255,255,255,0.92)';
    ctx.fill();
    ecrire(quand.charAt(0).toUpperCase() + quand.slice(1), carte.x + 25, carte.y + 35, 17, 800, sombre ? '#ffffff' : '#13233d', wq - 20);
    if (Number.isFinite(t)) {
      ctx.fillStyle = sombre ? 'rgba(255,255,255,0.25)' : 'rgba(19,35,61,0.18)';
      ctx.fillRect(carte.x + 26, carte.y + 52, wq - 28, 3);
      ctx.fillStyle = '#e00020';
      ctx.fillRect(carte.x + 26, carte.y + 52, (wq - 28) * (f / Math.max(1, n - 1)), 3);
    }

    // Légende : classes de rafales.
    const y0 = carte.y + carte.h;
    ctx.fillStyle = sombre ? '#0f1f45' : '#ffffff';
    ctx.fillRect(g.x, y0, g.w, LEGENDE);
    ecrire('Rafales', g.x + 16, y0 + 24, 14, 800, sombre ? '#ffffff' : '#13233d', 120);
    ecrire(vagues ? '(km/h) · vagues en m' : '(km/h)', g.x + 16, y0 + 42, 12, 600, sombre ? '#b9c4e0' : '#5d6b7a', 140);
    const x0 = g.x + 170;
    const lg = g.w - 170 - 20;
    const pas = lg / CLASSES_RAFALES.length;
    CLASSES_RAFALES.forEach(([s, c], i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(x0 + i * pas + 2, y0 + 12, pas - 4, 14, 4);
      ctx.fill();
      const suivant = CLASSES_RAFALES[i + 1]?.[0];
      ecrire(suivant ? (s === 0 ? `< ${suivant}` : `${s}-${suivant}`) : `${s} et +`, x0 + i * pas + pas / 2, y0 + 44, 12.5, 800, sombre ? '#dfe6f7' : '#33435a', pas, 'center');
    });
    ctx.restore();
  };

  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(ctx, { cases, pastille: 'LITTORAL', temperature: [31, 102, 184], sansJours: true, deuxLignes: true, graphe: (o) => graphe(o, bloc) }, mise, hab, textes, ratio, instant);
  };
}
