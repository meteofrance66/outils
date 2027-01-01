/**
 * Affiche « Lever et coucher du soleil » : en haut, la course du soleil dans la ville de référence (lever, coucher, durée du jour,
 * gain depuis le solstice) ; en bas, une barre jour-nuit par ville, d'ouest en est. Animée, le soleil monte sur son arc et les barres
 * s'ouvrent l'une après l'autre.
 */
import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type Outils, type TextesFiche } from './affiche-fiche';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { casesSoleil, dureeSoleil, ecartMin, heureSoleil, type BilanSoleil, type SoleilVille } from './soleil-lever';

type Bloc = { x: number; y: number; w: number; h: number };
const POLICE = "'Inter Meteo', Inter, sans-serif";
const TITRE = "'Montserrat Meteo', Montserrat, sans-serif";
const JAUNE = '#ffc93c';
const ORANGE = '#ff8a3d';
export const DUREE_SOLEIL = 7;

export function dessinateurSoleil(b: BilanSoleil, ref: SoleilVille) {
  const cases = casesSoleil(b, ref);
  // Échelle des barres : de l'heure pleine avant le premier lever à celle après le dernier coucher.
  const h0 = Math.floor(Math.min(...b.villes.map((v) => v.lever)) / 60) * 60 - 60;
  const h1 = Math.ceil(Math.max(...b.villes.map((v) => v.coucher)) / 60) * 60 + 60;

  const graphe = (o: Outils, g: Bloc) => {
    const { ctx, t, ecrire } = o;
    const fixe = !Number.isFinite(t);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 16);
    ctx.clip();
    const ciel = ctx.createLinearGradient(0, g.y, 0, g.y + g.h);
    ciel.addColorStop(0, '#0f1f3d');
    ciel.addColorStop(0.42, '#27427a');
    ciel.addColorStop(0.43, '#0f1b33');
    ciel.addColorStop(1, '#16274a');
    ctx.fillStyle = ciel;
    ctx.fillRect(g.x, g.y, g.w, g.h);
    const m = Math.max(18, g.w * 0.04);
    const tl = Math.max(12, g.w / 48);

    // La course du soleil dans la ville de référence.
    const hArc = g.h * 0.42;
    const sol = g.y + hArc - tl * 2.2;
    const xa = g.x + m + g.w * 0.08;
    const xb = g.x + g.w - m - g.w * 0.08;
    const cx = (xa + xb) / 2;
    const rx = (xb - xa) / 2;
    const ry = hArc * 0.56;
    // Lueur au-dessus de l'horizon.
    const lueur = ctx.createRadialGradient(cx, sol, 0, cx, sol, rx * 1.1);
    lueur.addColorStop(0, 'rgba(255,201,60,0.28)');
    lueur.addColorStop(1, 'rgba(255,201,60,0)');
    ctx.fillStyle = lueur;
    ctx.fillRect(g.x, g.y, g.w, sol - g.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, sol, rx, ry, 0, Math.PI, 2 * Math.PI);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(g.x + m * 0.5, sol, g.w - m, 2);
    // Le soleil avance sur l'arc (à midi sur l'image fixe).
    const p = fixe ? 0.5 : 0.04 + 0.92 * avance(t, 0.4, 3.2);
    const ang = Math.PI + p * Math.PI;
    const sx = cx + rx * Math.cos(ang);
    const sy = sol + ry * Math.sin(ang);
    const rs = Math.max(14, g.w * 0.035);
    const halo = ctx.createRadialGradient(sx, sy, rs * 0.4, sx, sy, rs * 2.6);
    halo.addColorStop(0, 'rgba(255,220,120,0.9)');
    halo.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sx, sy, rs * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = JAUNE;
    ctx.beginPath();
    ctx.arc(sx, sy, rs, 0, Math.PI * 2);
    ctx.fill();
    ecrire(`Lever ${heureSoleil(ref.lever)}`, xa, sol + tl * 1.5, tl, 800, '#ffe2a0', g.w * 0.3, 'center', POLICE);
    ecrire(`Coucher ${heureSoleil(ref.coucher)}`, xb, sol + tl * 1.5, tl, 800, '#ffc08a', g.w * 0.3, 'center', POLICE);
    const tg = Math.min(g.w / 11, hArc * 0.24);
    ecrire(dureeSoleil(ref.duree), cx, sol - ry * 0.34, tg, 900, '#ffffff', g.w * 0.4, 'center', TITRE);
    ecrire(`de jour à ${ref.nom}`, cx, sol - ry * 0.34 + tl * 1.4, tl, 700, '#c8d3ea', g.w * 0.5, 'center', POLICE);
    const gain = `${ecartMin(ref.gain)} depuis le ${b.dateSolstice}`;
    ecrire(gain, cx, sol - ry * 0.34 + tl * 2.9, tl * 1.05, 900, b.hiver ? JAUNE : ORANGE, g.w * 0.6, 'center', POLICE);

    // Les villes, d'ouest en est.
    const y0 = g.y + hArc + tl * 0.8;
    const bas = g.y + g.h - tl * 2.2;
    const n = b.villes.length;
    const rh = Math.min((bas - y0) / n, tl * 4.6);
    const xNom = g.x + m;
    const lNom = g.w * 0.24;
    const xb0 = xNom + lNom;
    const xb1 = g.x + g.w - m - g.w * 0.14;
    const X = (min: number) => xb0 + ((min - h0) / (h1 - h0)) * (xb1 - xb0);
    // Heures repères.
    for (let h = h0; h <= h1; h += 120) {
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(X(h), y0, 1, n * rh);
      ecrire(`${h / 60}h`, X(h), y0 + n * rh + tl * 1.2, tl * 0.8, 700, '#8d9ab3', tl * 3, 'center', POLICE);
    }
    b.villes.forEach((v, i) => {
      const vu = fixe ? 1 : avance(t, 0.9 + i * 0.35, 0.6);
      if (vu <= 0) return;
      const y = y0 + i * rh;
      const hb = rh * 0.48;
      const yb = y + (rh - hb) / 2;
      ctx.globalAlpha = vu;
      ecrire(v.nom, xNom, yb + hb * 0.55, Math.min(tl * 1.05, rh * 0.32), 800, v.nom === ref.nom ? JAUNE : '#ffffff', lNom - tl * 0.6, 'left', POLICE);
      ctx.fillStyle = '#0a1326';
      ctx.beginPath();
      ctx.roundRect(xb0, yb, xb1 - xb0, hb, hb / 2);
      ctx.fill();
      // Le jour s'ouvre depuis midi solaire.
      const milieu = (v.lever + v.coucher) / 2;
      const a = milieu - ((milieu - v.lever) * vu);
      const z = milieu + ((v.coucher - milieu) * vu);
      const jour = ctx.createLinearGradient(X(v.lever), 0, X(v.coucher), 0);
      jour.addColorStop(0, ORANGE);
      jour.addColorStop(0.18, JAUNE);
      jour.addColorStop(0.82, JAUNE);
      jour.addColorStop(1, ORANGE);
      ctx.fillStyle = jour;
      ctx.beginPath();
      ctx.roundRect(X(a), yb, X(z) - X(a), hb, hb / 2);
      ctx.fill();
      const tv = Math.min(tl * 0.95, hb * 0.62);
      ecrire(heureSoleil(v.lever), X(v.lever) + tv * 0.4, yb + hb / 2 + tv * 0.36, tv, 900, '#3b2200', g.w * 0.12, 'left', POLICE);
      ecrire(heureSoleil(v.coucher), X(v.coucher) - tv * 0.4, yb + hb / 2 + tv * 0.36, tv, 900, '#3b2200', g.w * 0.12, 'right', POLICE);
      ecrire(dureeSoleil(v.duree), (X(v.lever) + X(v.coucher)) / 2, yb + hb / 2 + tv * 0.36, tv * 0.9, 700, '#6b4a00', g.w * 0.12, 'center', POLICE);
      ecrire(ecartMin(v.gain), g.x + g.w - m, yb + hb / 2 + tv * 0.36, tv, 900, b.hiver ? JAUNE : ORANGE, g.w * 0.13, 'right', POLICE);
      ctx.globalAlpha = 1;
    });
    ecrire(`depuis le ${b.dateSolstice}`, g.x + g.w - m, y0 - tl * 0.3, tl * 0.75, 700, '#8d9ab3', g.w * 0.2, 'right', POLICE);
    ctx.restore();
  };

  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(ctx, { cases, pastille: 'SOLEIL', temperature: [255, 170, 40], sansJours: true, deuxLignes: true, graphe: (o) => graphe(o, bloc) }, mise, hab, textes, ratio, instant);
  };
}
