/**
 * Affiche de l'indicateur thermique national : la courbe des 10 jours face à la normale, en rouge au-dessus, en bleu en dessous,
 * la valeur de chaque jour, et la moyenne de la période. La courbe se trace de gauche à droite.
 */
import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type Outils, type TextesFiche } from './affiche-fiche';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { casesIndicateur, degres, jourEtiquette, type BilanIndicateur, type Indicateur } from './indicateur-thermique';

type Bloc = { x: number; y: number; w: number; h: number };
const POLICE = "'Inter Meteo', Inter, sans-serif";
const DEBUT = 0.8;
const TRACE = 5;
export const DUREE_INDICATEUR = DEBUT + TRACE + 2.4;
const ROUGE = '#d6312b';
const BLEU = '#2b6fd6';

export function dessinateurIndicateur(i: Indicateur, b: BilanIndicateur) {
  const cases = casesIndicateur(b);
  const n = i.jours.length;
  const valeurs = i.jours.flatMap((j) => [j.tm, j.normale]);
  const bas = Math.floor(Math.min(...valeurs) - 1.5);
  const haut = Math.ceil(Math.max(...valeurs) + 2);

  const graphe = (o: Outils, g: Bloc) => {
    const { ctx, t, sombre, ecrire, boite } = o;
    boite(g, sombre ? '#16244a' : '#ffffff', sombre ? 'rgba(255,255,255,0.14)' : '#d8dee6', 12);
    const zone = { x: g.x + 58, y: g.y + 64, w: g.w - 58 - 28, h: g.h - 64 - 58 };
    const X = (k: number) => zone.x + (zone.w * (k + 0.5)) / n;
    const Y = (v: number) => zone.y + zone.h * (1 - (v - bas) / (haut - bas));
    const encre = sombre ? '#ffffff' : '#13233d';
    const discret = sombre ? '#b9c4e0' : '#5d6b7a';
    // Graduations.
    const pas = haut - bas > 12 ? 4 : 2;
    ctx.lineWidth = 1;
    for (let v = Math.ceil(bas / pas) * pas; v <= haut; v += pas) {
      ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.1)' : '#edf0f4';
      ctx.beginPath();
      ctx.moveTo(zone.x, Y(v));
      ctx.lineTo(zone.x + zone.w, Y(v));
      ctx.stroke();
      ecrire(`${v}°C`, zone.x - 10, Y(v) + 4, 12, 600, discret, 50, 'right');
    }
    // Jours.
    i.jours.forEach((j, k) => {
      const [nom, num] = jourEtiquette(j.d).split(' ');
      ecrire(nom, X(k), zone.y + zone.h + 24, 13, 700, discret, zone.w / n, 'center');
      ecrire(num, X(k), zone.y + zone.h + 42, 15, 900, encre, zone.w / n, 'center');
    });
    // Avancée du tracé : nombre de jours déjà tracés (fractionnaire).
    const fait = Number.isFinite(t) ? (n - 1) * avance(t, DEBUT, TRACE) : n - 1;
    const pts = i.jours.map((j, k) => ({ x: X(k), y: Y(j.tm), yn: Y(j.normale) }));
    const jusque = (k: number) => {
      const a = Math.floor(k);
      const r = k - a;
      const p = pts[a];
      const q = pts[Math.min(n - 1, a + 1)];
      return { x: p.x + (q.x - p.x) * r, y: p.y + (q.y - p.y) * r, yn: p.yn + (q.yn - p.yn) * r };
    };
    const fin = jusque(fait);
    const visibles = [...pts.slice(0, Math.floor(fait) + 1), fin];
    // Aplat entre la courbe et la normale : rouge au-dessus, bleu en dessous (deux découpes du même aplat).
    const aplat = () => {
      ctx.beginPath();
      visibles.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      for (let k = visibles.length - 1; k >= 0; k--) ctx.lineTo(visibles[k].x, visibles[k].yn);
      ctx.closePath();
    };
    const normale = new Path2D();
    pts.forEach((p, k) => (k ? normale.lineTo(p.x, p.yn) : normale.moveTo(p.x, p.yn)));
    for (const [couleur, dessus] of [[ROUGE, true], [BLEU, false]] as const) {
      ctx.save();
      const coupe = new Path2D(normale);
      coupe.lineTo(pts[n - 1].x + 40, dessus ? zone.y - 40 : zone.y + zone.h + 40);
      coupe.lineTo(pts[0].x - 40, dessus ? zone.y - 40 : zone.y + zone.h + 40);
      coupe.closePath();
      ctx.clip(coupe);
      aplat();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = couleur;
      ctx.fill();
      ctx.globalAlpha = 1;
      // La courbe prend la couleur du côté de la normale où elle passe.
      ctx.beginPath();
      visibles.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.strokeStyle = couleur;
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }
    // Normale, en pointillés.
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = sombre ? '#dfe6f7' : '#33435a';
    ctx.lineWidth = 2;
    ctx.stroke(normale);
    ctx.setLineDash([]);
    // Au début de la ligne, du côté opposé à la courbe du premier jour : elle ne cache aucune valeur.
    ecrire(`Normale ${degres(i.jours[0].normale)}`, zone.x + 4, pts[0].yn + (i.jours[0].tm >= i.jours[0].normale ? 18 : -9), 12, 800, discret, 140, 'left');
    // Valeur de chaque jour tracé, au-dessus ou au-dessous du point selon le côté de la normale.
    i.jours.forEach((j, k) => {
      if (k > fait + 0.001) return;
      const p = pts[k];
      const dessus = j.tm >= j.normale;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, 2 * Math.PI);
      ctx.fillStyle = dessus ? ROUGE : BLEU;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      const s = degres(j.tm);
      ctx.font = `900 14px ${POLICE}`;
      const w = ctx.measureText(s).width + 12;
      const y = dessus ? p.y - 30 : p.y + 12;
      ctx.beginPath();
      ctx.roundRect(p.x - w / 2, y, w, 21, 10);
      ctx.fillStyle = dessus ? ROUGE : BLEU;
      ctx.fill();
      ecrire(s, p.x, y + 15.5, 14, 900, '#ffffff', w, 'center');
    });
    // Moyenne de la période, en haut à gauche, et légende en haut à droite.
    const moy = `Moyenne ${degres(b.moyenne)}`;
    ctx.font = `900 18px ${POLICE}`;
    const wm = ctx.measureText(moy).width + 26;
    ctx.beginPath();
    ctx.roundRect(g.x + 16, g.y + 14, wm, 36, 18);
    ctx.fillStyle = b.ecartMoyen >= 0 ? ROUGE : BLEU;
    ctx.fill();
    ecrire(moy, g.x + 16 + wm / 2, g.y + 38, 18, 900, '#ffffff', wm, 'center');
    const lx = g.x + g.w - 16;
    ecrire('au-dessus de la normale', lx, g.y + 30, 12.5, 700, discret, 190, 'right');
    ecrire('en dessous de la normale', lx, g.y + 48, 12.5, 700, discret, 190, 'right');
    for (const [y, c] of [[g.y + 25, ROUGE], [g.y + 43, BLEU]] as const) {
      ctx.font = `700 12.5px ${POLICE}`;
      const l = Math.min(190, ctx.measureText(y < g.y + 30 ? 'au-dessus de la normale' : 'en dessous de la normale').width);
      ctx.beginPath();
      ctx.roundRect(lx - l - 22, y - 5, 14, 10, 3);
      ctx.fillStyle = c;
      ctx.fill();
    }
  };

  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(ctx, { cases, pastille: 'TEMPÉRATURES', temperature: b.ecartMoyen >= 0 ? [214, 49, 43] : [43, 111, 214], sansJours: true, deuxLignes: true, graphe: (o) => graphe(o, bloc) }, mise, hab, textes, ratio, instant);
  };
}
