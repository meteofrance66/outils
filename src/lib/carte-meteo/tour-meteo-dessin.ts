/**
 * Affiche « Tour météo » : la carte de la zone, le parcours d'une ville à l'autre et, en bas, la fiche de la ville du moment
 * (picto en relief, temps, maxi, mini). Animée, le trait avance de ville en ville et chaque ville garde son picto et sa maxi ;
 * à la fin (et sur l'image fixe), le bas donne la ville la plus douce et la plus froide.
 */
import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type Outils, type TextesFiche } from './affiche-fiche';
import { CARTES_CIEL, type FondCiel } from './ciel-gris-dessin';
import { dessinerFrontieres, effacerCote } from './lisere-cote';
import { aPicto3d, dessinerPicto3d } from './pictos-3d';
import { ajusterVue, versEcran, versMonde, type Vue } from './projection-france';
import { casesTour, cielTour, degres, pictoTour, type EtapeTour, type Tour } from './tour-meteo';

type Bloc = { x: number; y: number; w: number; h: number };
const POLICE = "'Inter Meteo', Inter, sans-serif";
const TITRE = "'Montserrat Meteo', Montserrat, sans-serif";
const CHAUD = '#ff8a3d';
const FROID = '#4aa8ff';
const TRAIT = '#ffd27a';
const DEBUT = 0.8;
const PAS = 1.6;
/** Part du bloc gardée en bas pour la fiche de la ville. */
const BAS = 0.27;

export const dureeTour = (t: Tour) => DEBUT + t.etapes.length * PAS + 3.5;

interface Etiquette { x: number; y: number; w: number; h: number }
interface Prepare {
  vue: Vue;
  points: { x: number; y: number }[];
  /** Place de l'étiquette de chaque ville (picto, nom, maxi), sans chevauchement. */
  etiquettes: Etiquette[];
  taille: number;
  france: Path2D;
  zone: Path2D;
  terres: Path2D;
  frontieres: Path2D;
}

export function dessinateurTour(tour: Tour, fond: FondCiel) {
  const cases = casesTour(tour);
  const n = tour.etapes.length;
  const fin = DEBUT + n * PAS;
  const prets = new Map<string, Prepare>();
  const chaud = tour.etapes.reduce((a, b) => ((b.tx as number) > (a.tx as number) ? b : a));
  const froid = tour.etapes.reduce((a, b) => ((b.tn as number) < (a.tn as number) ? b : a));

  /** `fixe` : l'image fixe prend tout le bloc (le bilan est déjà dans les cases du haut) ; la vidéo garde le bas pour la fiche. */
  const preparer = (ctx: CanvasRenderingContext2D, format: string, b: Bloc, fixe: boolean): Prepare => {
    const cle = `${format}|${fixe}`;
    const connu = prets.get(cle);
    if (connu) return connu;
    const bas = fixe ? 0 : b.h * BAS;
    const vue = ajusterVue(fond.boite, { gauche: b.x + 10, haut: b.y + 12, droite: b.x + b.w - 10, bas: b.y + b.h - bas - 12 }, 0.02);
    const chemin = (l: string[]) => new Path2D(l.join(''));
    const points = tour.etapes.map((e) => versEcran(versMonde(e.lat, e.lon), vue));
    const taille = Math.min(b.w / (n > 8 ? 17 : 13), 52);
    const tn = taille * 0.34;
    const tt = taille * 0.42;
    ctx.save();
    const placees: Etiquette[] = [];
    const etiquettes = tour.etapes.map((e, i) => {
      ctx.font = `800 ${tn}px ${POLICE}`;
      const l1 = ctx.measureText(e.nom).width;
      ctx.font = `900 ${tt}px ${TITRE}`;
      const l2 = ctx.measureText(degres(e.tx)).width;
      const w = taille * 0.95 + Math.max(l1, l2) + taille * 0.3;
      const h = taille * 0.95;
      const { x, y } = points[i];
      const d = taille * 0.35;
      // Au-dessus, en dessous, à droite, à gauche, puis plus loin.
      const essais: [number, number][] = [[x - w / 2, y - d - h], [x - w / 2, y + d], [x + d, y - h / 2], [x - d - w, y - h / 2], [x - w / 2, y - 2.6 * d - h], [x - w / 2, y + 2.6 * d], [x + d, y - h - d], [x - d - w, y - h - d], [x + d, y + d], [x - d - w, y + d]];
      const dedans = ([ex, ey]: [number, number]) => [Math.max(b.x + 4, Math.min(b.x + b.w - w - 4, ex)), Math.max(b.y + 4, Math.min(b.y + b.h - bas - h - 4, ey))] as [number, number];
      const libre = (ex: number, ey: number) => !placees.some((o) => ex < o.x + o.w + 3 && ex + w + 3 > o.x && ey < o.y + o.h + 3 && ey + h + 3 > o.y) && !points.some((q, j) => j !== i && q.x > ex - 4 && q.x < ex + w + 4 && q.y > ey - 4 && q.y < ey + h + 4);
      const choix = essais.map(dedans).find(([ex, ey]) => libre(ex, ey)) ?? dedans(essais[0]);
      const et = { x: choix[0], y: choix[1], w, h };
      placees.push(et);
      return et;
    });
    ctx.restore();
    const p: Prepare = {
      vue,
      points,
      etiquettes,
      taille,
      france: chemin(fond.france.map((d) => d.d)),
      zone: chemin(fond.france.filter((d) => fond.selection.has(d.code)).map((d) => d.d)),
      terres: chemin(fond.terres),
      frontieres: chemin(fond.frontieres),
    };
    prets.set(format, p);
    return p;
  };

  const picto = (ctx: CanvasRenderingContext2D, e: EtapeTour, x: number, y: number, taille: number, t: number, k: number) => {
    const p = pictoTour(e.code);
    if (aPicto3d(p)) dessinerPicto3d(ctx, p, x - taille / 2, y - taille / 2, taille, Number.isFinite(t) ? t : 0, k * 1.3);
  };

  const graphe = (o: Outils, g: Bloc, format: string) => {
    const { ctx, t, sombre, ecrire } = o;
    const fixe = !Number.isFinite(t);
    const { vue, points, etiquettes, taille, france, zone, terres, frontieres } = preparer(ctx, format, g, fixe);
    const mer = sombre ? '#14284f' : '#cfe0ec';
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 16);
    ctx.clip();
    ctx.fillStyle = mer;
    ctx.fillRect(g.x, g.y, g.w, g.h);
    ctx.save();
    ctx.translate(vue.tx, vue.ty);
    ctx.scale(vue.echelle, vue.echelle);
    ctx.fillStyle = sombre ? '#25365f' : '#e6e3da';
    ctx.fill(terres, 'evenodd');
    effacerCote(ctx, fond.france, france, mer);
    ctx.fill(france);
    dessinerFrontieres(ctx, france, frontieres, null, sombre ? '#445784' : '#b3afa3', 1);
    ctx.fillStyle = sombre ? '#34497a' : '#f6f2e6';
    ctx.fill(zone);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.35)' : 'rgba(70,76,88,0.35)';
    ctx.lineWidth = 0.6 / vue.echelle;
    ctx.stroke(france);
    ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.8)' : 'rgba(70,76,88,0.65)';
    ctx.lineWidth = 1.2 / vue.echelle;
    ctx.stroke(zone);
    ctx.restore();

    // Où en est le tour : k étape en cours, f sa progression (0 à 1).
    const temps = fixe ? Infinity : t;
    const k = fixe ? n : Math.min(n, Math.floor((temps - DEBUT) / PAS));
    const f = fixe || k >= n ? 1 : Math.max(0, (temps - DEBUT - k * PAS) / PAS);
    const arrivee = (i: number) => (fixe ? 1 : avance(temps, DEBUT + i * PAS, 0.45));

    // Le parcours : chaque tronçon se trace à l'arrivée dans la ville suivante.
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([Math.max(6, g.w / 90), Math.max(5, g.w / 110)]);
    ctx.strokeStyle = TRAIT;
    ctx.lineWidth = Math.max(3, g.w / 210);
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 4;
    ctx.beginPath();
    for (let i = 1; i < n; i++) {
      const a = arrivee(i);
      if (a <= 0) break;
      const p0 = points[i - 1];
      const p1 = points[i];
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p0.x + (p1.x - p0.x) * a, p0.y + (p1.y - p0.y) * a);
    }
    ctx.stroke();
    ctx.restore();

    // Les villes déjà passées : étiquette (picto, nom, maxi) ; la ville du moment, un halo.
    tour.etapes.forEach((e, i) => {
      const a = arrivee(i);
      if (a <= 0) return;
      const { x, y } = points[i];
      if (!fixe && i === k && k < n) {
        const r = taille * (0.35 + 0.35 * ((temps * 1.6) % 1));
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,210,122,${0.9 * (1 - ((temps * 1.6) % 1))})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      const et = etiquettes[i];
      ctx.globalAlpha = a;
      // Trait vers l'étiquette quand elle est écartée de la ville.
      const cx = Math.max(et.x, Math.min(et.x + et.w, x));
      const cy = Math.max(et.y, Math.min(et.y + et.h, y));
      if (Math.hypot(cx - x, cy - y) > taille * 0.45) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(cx, cy);
        ctx.strokeStyle = 'rgba(15,27,51,0.7)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.roundRect(et.x, et.y, et.w, et.h, et.h * 0.3);
      ctx.fillStyle = 'rgba(15,27,51,0.86)';
      ctx.fill();
      picto(ctx, e, et.x + taille * 0.5, et.y + et.h / 2, taille * 0.9, temps, i);
      const xt = et.x + taille * 0.95;
      ecrire(e.nom, xt, et.y + et.h * 0.4, taille * 0.34, 800, '#d6deee', et.w - taille, 'left', POLICE);
      ecrire(degres(e.tx), xt, et.y + et.h * 0.86, taille * 0.42, 900, '#ffffff', et.w - taille, 'left', TITRE);
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(4, taille * 0.11), 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1b2d52';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    });

    // En bas : la fiche de la ville du moment, puis le bilan.
    if (fixe) {
      ctx.restore();
      return;
    }
    const hb = g.h * BAS;
    const yb = g.y + g.h - hb;
    const fondBas = ctx.createLinearGradient(0, yb, 0, g.y + g.h);
    fondBas.addColorStop(0, '#0f1b33');
    fondBas.addColorStop(1, '#1b2d52');
    ctx.fillStyle = fondBas;
    ctx.fillRect(g.x, yb, g.w, hb);
    const m = Math.max(18, g.w * 0.04);
    if (k < 0) {
      // Avant la première ville : rien en bas.
    } else if (k < n) {
      const e = tour.etapes[k];
      const entre = avance(temps, DEBUT + k * PAS, 0.35);
      const sort = k === n - 1 ? 1 : 1 - avance(temps, DEBUT + (k + 1) * PAS - 0.25, 0.25);
      ctx.globalAlpha = Math.min(entre, sort);
      const dx = (1 - entre) * 30;
      const tp = hb * 0.78;
      picto(ctx, e, g.x + m + tp / 2 + dx, yb + hb / 2, tp, temps, k);
      const xNom = g.x + m + tp + m * 0.6 + dx;
      const large = g.w - (xNom - g.x) - m - g.w * 0.3;
      const tNom = Math.min(hb * 0.28, g.w / 15);
      ecrire(e.nom, xNom, yb + hb * 0.46, tNom, 900, '#ffffff', large, 'left', TITRE);
      ecrire(`${cielTour(e.code)} · ${k + 1}/${n}`, xNom, yb + hb * 0.46 + tNom * 0.95, tNom * 0.5, 700, '#b8c4dc', large, 'left', POLICE);
      const xv = g.x + g.w - m + dx;
      const tv = Math.min(hb * 0.24, g.w / 17);
      ecrire(degres(e.tx), xv, yb + hb * 0.42, tv, 900, CHAUD, g.w * 0.3, 'right', TITRE);
      ecrire(degres(e.tn), xv, yb + hb * 0.42 + tv * 1.15, tv * 0.8, 900, FROID, g.w * 0.3, 'right', TITRE);
      ecrire('maxi', xv - g.w * 0.19, yb + hb * 0.42, tv * 0.42, 700, '#b8c4dc', g.w * 0.1, 'right', POLICE);
      ecrire('mini', xv - g.w * 0.19, yb + hb * 0.42 + tv * 1.15, tv * 0.42, 700, '#b8c4dc', g.w * 0.1, 'right', POLICE);
      ctx.globalAlpha = 1;
    } else {
      const v = avance(temps, fin, 0.5);
      ctx.globalAlpha = v;
      const demi = (g.w - 2 * m) / 2;
      ([[chaud, 'Le plus doux', degres(chaud.tx), CHAUD], [froid, 'Le plus froid', degres(froid.tn), FROID]] as const).forEach(([e, nom, val, couleur], i) => {
        const x0 = g.x + m + i * demi;
        const tp = hb * 0.6;
        picto(ctx, e, x0 + tp / 2, yb + hb / 2, tp, temps, i);
        const xt = x0 + tp + m * 0.4;
        const large = demi - tp - m * 0.8;
        const tt = Math.min(hb * 0.15, g.w / 34);
        ecrire(nom, xt, yb + hb * 0.32, tt, 800, '#b8c4dc', large, 'left', POLICE);
        ecrire(e.nom, xt, yb + hb * 0.32 + tt * 1.6, tt * 1.35, 900, '#ffffff', large, 'left', TITRE);
        ecrire(val, xt, yb + hb * 0.32 + tt * 3.3, tt * 1.45, 900, couleur, large, 'left', TITRE);
      });
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const format = mise.id === 'print' ? '4x5' : mise.id;
    const bloc = CARTES_CIEL[format];
    dessinerCadre(ctx, { cases, pastille: 'TOUR MÉTÉO', temperature: [31, 102, 184], sansJours: true, deuxLignes: true, graphe: (o) => graphe(o, bloc, format) }, mise, hab, textes, ratio, instant);
  };
}
