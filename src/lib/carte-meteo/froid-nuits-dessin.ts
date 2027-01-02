/**
 * Affiche « Le froid qui arrive » : en haut la carte de la zone, un point par commune coloré selon sa mini ; en bas, nuit par nuit,
 * la moyenne de plaine de la zone face à sa normale. Animée, la carte passe d'une nuit à l'autre, puis donne la mini la plus basse
 * des 7 nuits (c'est aussi l'image fixe).
 */
import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type Outils, type TextesFiche } from './affiche-fiche';
import { CARTES_CIEL, type FondCiel } from './ciel-gris-dessin';
import { dessinerFrontieres, effacerCote } from './lisere-cote';
import { ajusterVue, versEcran, versMonde, type Vue } from './projection-france';
import { bilanFroid, casesFroid, datesNuit, deg, nuitCourte, type DonneesFroid, type PointFroid } from './froid-nuits';

type Bloc = { x: number; y: number; w: number; h: number };
const POLICE = "'Inter Meteo', Inter, sans-serif";
const TITRE = "'Montserrat Meteo', Montserrat, sans-serif";
const DEBUT = 0.6;
const PAS = 1.3;
/** Part du bloc gardée en bas pour les nuits. */
const BAS = 0.33;
export const dureeFroid = (d: DonneesFroid) => DEBUT + d.nuits.length * PAS + 3;

/** Échelle divergente des minimales : bleus sous 0°C, gris clair à 0°C, orangés au-dessus. */
const ECHELLE: [number, [number, number, number]][] = [
  [-12, [49, 54, 149]],
  [-8, [69, 117, 180]],
  [-4, [116, 173, 209]],
  [-1, [171, 217, 233]],
  [0, [232, 235, 238]],
  [2, [254, 224, 144]],
  [5, [253, 174, 97]],
  [9, [244, 109, 67]],
  [14, [215, 48, 39]],
];
export function couleurTn(v: number): string {
  const x = Math.max(ECHELLE[0][0], Math.min(ECHELLE[ECHELLE.length - 1][0], v));
  let k = 0;
  while (k < ECHELLE.length - 2 && x > ECHELLE[k + 1][0]) k++;
  const [a, ca] = ECHELLE[k];
  const [b, cb] = ECHELLE[k + 1];
  const f = (x - a) / (b - a);
  const c = ca.map((u, i) => Math.round(u + (cb[i] - u) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

interface Prepare {
  vue: Vue;
  ecran: { x: number; y: number }[];
  rayon: number;
  france: Path2D;
  zone: Path2D;
  terres: Path2D;
  frontieres: Path2D;
}

/** `reperes` : indices des communes dont on écrit toujours le nom et la valeur (la plus froide s'y ajoute). */
export function dessinateurFroid(points: PointFroid[], d: DonneesFroid, reperes: number[], fond: FondCiel) {
  const bilan = bilanFroid(points, d);
  const cases = casesFroid(points, d);
  const nuits = bilan?.nuits ?? [];
  const n = nuits.length;
  // La mini la plus basse des nuits, commune par commune.
  const semaine = points.map((_, i) => {
    const l = nuits.map((x) => x.nuit.tn[i]).filter((v): v is number => v != null);
    return l.length ? Math.min(...l) : null;
  });
  const etats = [...nuits.map((x) => x.nuit.tn), semaine];
  const prets = new Map<string, Prepare>();

  const preparer = (format: string, g: Bloc): Prepare => {
    const connu = prets.get(format);
    if (connu) return connu;
    const bas = g.h * BAS;
    const vue = ajusterVue(fond.boite, { gauche: g.x + 12, haut: g.y + 44, droite: g.x + g.w - 12, bas: g.y + g.h - bas - 40 }, 0.03);
    const ecran = points.map((p) => versEcran(versMonde(p.lat, p.lon), vue));
    const xs = ecran.map((p) => p.x);
    const ys = ecran.map((p) => p.y);
    const aire = Math.max(1, (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)));
    const rayon = Math.max(4, Math.min(13, Math.sqrt(aire / Math.max(1, points.length)) * 0.3));
    const chemin = (l: string[]) => new Path2D(l.join(''));
    const p: Prepare = {
      vue,
      ecran,
      rayon,
      france: chemin(fond.france.map((x) => x.d)),
      zone: chemin(fond.france.filter((x) => fond.selection.has(x.code)).map((x) => x.d)),
      terres: chemin(fond.terres),
      frontieres: chemin(fond.frontieres),
    };
    prets.set(format, p);
    return p;
  };

  const graphe = (o: Outils, g: Bloc, format: string) => {
    const { ctx, t, sombre, ecrire } = o;
    const fixe = !Number.isFinite(t);
    const { vue, ecran, rayon, france, zone, terres, frontieres } = preparer(format, g);
    const texte = sombre ? '#e6ecf5' : '#1d2433';
    const doux = sombre ? '#9fb0cf' : '#5b6577';
    const mer = sombre ? '#14284f' : '#cfe0ec';
    const tl = Math.max(12, g.w / 50);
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

    // État montré : une nuit (0 à n−1) ou la semaine (n), avec un fondu depuis l'état précédent.
    const temps = fixe ? Infinity : t;
    const s = fixe ? n : Math.max(0, Math.min(n, Math.floor((temps - DEBUT) / PAS)));
    const f = fixe || temps < DEBUT ? 1 : avance(temps, DEBUT + s * PAS, 0.35);
    const avant = s > 0 ? etats[s - 1] : etats[0];
    const valeurs = etats[s].map((v, i) => (v == null ? null : avant[i] == null ? v : (avant[i] as number) + (v - (avant[i] as number)) * f));

    // Les communes, les plus froides par-dessus.
    const ordre = valeurs.map((v, i) => [v, i] as const).filter((x): x is readonly [number, number] => x[0] != null).sort((a, b) => b[0] - a[0]);
    for (const [v, i] of ordre) {
      const { x, y } = ecran[i];
      ctx.beginPath();
      ctx.arc(x, y, rayon, 0, Math.PI * 2);
      ctx.fillStyle = couleurTn(v);
      ctx.fill();
      ctx.strokeStyle = sombre ? 'rgba(10,18,36,0.7)' : 'rgba(30,40,60,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Étiquettes : les repères, puis la plus froide de l'état (entourée).
    const cible = etats[s];
    const froid = cible.reduce<number>((k, v, i) => (v != null && (k < 0 || v < (cible[k] as number)) ? i : k), -1);
    const liste = [...(froid >= 0 ? [froid] : []), ...reperes.filter((i) => i !== froid)];
    const places: { x: number; y: number; w: number; h: number }[] = [];
    const te = tl * 0.82;
    for (const i of liste) {
      const v = valeurs[i];
      if (v == null) continue;
      const lib = `${points[i].nom} ${deg(Math.round(v * 10) / 10)}`;
      ctx.font = `800 ${te}px ${POLICE}`;
      const w = ctx.measureText(lib).width + te * 1.1;
      const h = te * 1.7;
      const { x, y } = ecran[i];
      const dd = rayon + 3;
      const essais: [number, number][] = [[x - w / 2, y - dd - h], [x - w / 2, y + dd], [x + dd, y - h / 2], [x - dd - w, y - h / 2], [x + dd, y - h - dd], [x - dd - w, y + dd]];
      const dedans = ([ex, ey]: [number, number]): [number, number] => [Math.max(g.x + 6, Math.min(g.x + g.w - w - 6, ex)), Math.max(g.y + 40, Math.min(g.y + g.h * (1 - BAS) - 40 - h, ey))];
      const libre = (ex: number, ey: number) => !places.some((q) => ex < q.x + q.w + 4 && ex + w + 4 > q.x && ey < q.y + q.h + 4 && ey + h + 4 > q.y);
      const choix = essais.map(dedans).find(([ex, ey]) => libre(ex, ey));
      if (!choix) continue;
      places.push({ x: choix[0], y: choix[1], w, h });
      const estFroid = i === froid;
      ctx.beginPath();
      ctx.roundRect(choix[0], choix[1], w, h, h * 0.35);
      ctx.fillStyle = estFroid ? '#1f3f9e' : 'rgba(15,27,51,0.86)';
      ctx.fill();
      ecrire(lib, choix[0] + w / 2, choix[1] + h * 0.68, te, 800, '#ffffff', w, 'center', POLICE);
      if (estFroid) {
        ctx.beginPath();
        ctx.arc(x, y, rayon + 3.5, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }

    // Ce que montre la carte, en haut à gauche.
    const titreCarte = s < n ? `Nuit ${datesNuit(nuits[s].nuit.jour)} · ${nuits[s].nuit.modeles}` : `Mini la plus basse des ${n} nuits`;
    ctx.font = `900 ${tl}px ${POLICE}`;
    const wt = Math.min(g.w - 24, ctx.measureText(titreCarte).width + tl * 1.4);
    ctx.beginPath();
    ctx.roundRect(g.x + 12, g.y + 10, wt, tl * 1.9, tl * 0.6);
    ctx.fillStyle = 'rgba(15,27,51,0.88)';
    ctx.fill();
    ecrire(titreCarte, g.x + 12 + tl * 0.7, g.y + 10 + tl * 1.3, tl, 900, '#ffffff', wt - tl * 1.4, 'left', POLICE);

    // Échelle des couleurs, sous la carte.
    const yEch = g.y + g.h * (1 - BAS) - 28;
    const xEch = g.x + g.w * 0.2;
    const wEch = g.w * 0.6;
    const [vMin, vMax] = [-12, 14];
    const grad = ctx.createLinearGradient(xEch, 0, xEch + wEch, 0);
    for (const [v] of ECHELLE) grad.addColorStop((v - vMin) / (vMax - vMin), couleurTn(v));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(xEch, yEch, wEch, 9, 4);
    ctx.fill();
    for (const v of [-10, -5, 0, 5, 10]) {
      const x = xEch + ((v - vMin) / (vMax - vMin)) * wEch;
      ecrire(`${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}`, x, yEch + 23, tl * 0.75, 800, texte, tl * 3, 'center', POLICE);
    }
    ecrire('°C', xEch + wEch + tl * 0.5, yEch + 9, tl * 0.75, 800, texte, tl * 2, 'left', POLICE);

    // En bas : la moyenne de plaine de chaque nuit, et la normale.
    const hb = g.h * BAS;
    const yb = g.y + g.h - hb;
    ctx.fillStyle = sombre ? '#142340' : '#ffffff';
    ctx.fillRect(g.x, yb, g.w, hb);
    const m = tl;
    const cw = (g.w - 2 * m) / Math.max(1, n);
    const moyennes = nuits.map((x) => x.moyenne);
    const normales = nuits.map((x) => x.nuit.normale).filter((v): v is number => v != null);
    const bas = Math.min(0, ...moyennes, ...normales) - 1;
    const haut = Math.max(0, ...moyennes, ...normales) + 1;
    const y0 = yb + tl * 2.9;
    const y1 = yb + hb - tl * 3.1;
    const Y = (v: number) => y1 - ((v - bas) / (haut - bas)) * (y1 - y0);
    ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.35)' : 'rgba(20,30,50,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(g.x + m, Y(0));
    ctx.lineTo(g.x + g.w - m, Y(0));
    ctx.stroke();
    ecrire('0°C', g.x + m * 0.3, Y(0) - 3, tl * 0.65, 700, doux, m * 2, 'left', POLICE);
    const actif = s < n ? s : bilan ? nuits.indexOf(bilan.froide) : -1;
    nuits.forEach((x, k) => {
      const cx = g.x + m + k * cw;
      const a = fixe ? 1 : avance(temps, DEBUT + k * PAS, 0.4);
      if (k === actif) {
        ctx.fillStyle = sombre ? 'rgba(255,255,255,0.08)' : 'rgba(31,63,158,0.08)';
        ctx.beginPath();
        ctx.roundRect(cx + 3, yb + 6, cw - 6, hb - 12, 10);
        ctx.fill();
      }
      ecrire(nuitCourte(x.nuit.jour), cx + cw / 2, yb + tl * 1.55, tl * 0.78, k === actif ? 900 : 700, k === actif ? texte : doux, cw - 6, 'center', POLICE);
      if (a <= 0) return;
      const bw = Math.min(cw * 0.46, 40);
      const yv = Y(x.moyenne);
      const yz = Y(0);
      ctx.globalAlpha = a;
      ctx.fillStyle = couleurTn(x.moyenne);
      ctx.beginPath();
      const h = (yv - yz) * a;
      ctx.roundRect(cx + cw / 2 - bw / 2, Math.min(yz, yz + h), bw, Math.max(2, Math.abs(h)), 4);
      ctx.fill();
      ctx.strokeStyle = sombre ? 'rgba(10,18,36,0.6)' : 'rgba(30,40,60,0.3)';
      ctx.stroke();
      if (x.nuit.normale != null) {
        ctx.strokeStyle = texte;
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + cw / 2 - bw * 0.85, Y(x.nuit.normale));
        ctx.lineTo(cx + cw / 2 + bw * 0.85, Y(x.nuit.normale));
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ecrire(deg(x.moyenne), cx + cw / 2, yb + hb - tl * 1.75, tl * 0.92, 900, texte, cw - 4, 'center', TITRE);
      ctx.globalAlpha = 1;
    });
    ecrire('Barres : moyenne des communes sous 400 m · tirets : normale de saison', g.x + g.w / 2, yb + hb - tl * 0.45, tl * 0.66, 700, doux, g.w - 2 * m, 'center', POLICE);
    ctx.restore();
  };

  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const format = mise.id === 'print' ? '4x5' : mise.id;
    const bloc = CARTES_CIEL[format];
    dessinerCadre(ctx, { cases, pastille: 'FROID', temperature: [49, 54, 149], sansJours: true, deuxLignes: true, graphe: (o) => graphe(o, bloc, format) }, mise, hab, textes, ratio, instant);
  };
}
