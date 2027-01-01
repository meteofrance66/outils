/**
 * Affiche « Duel météo » : deux villes face à face (bleu contre orange), « VS » au centre, les manches l'une sous l'autre
 * (le gagnant surligné à sa couleur), puis le score. Animée, les manches tombent une à une et le score monte.
 */
import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type Outils, type TextesFiche } from './affiche-fiche';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { casesDuel, type Duel } from './duel-villes';

type Bloc = { x: number; y: number; w: number; h: number };
const POLICE = "'Inter Meteo', Inter, sans-serif";
const TITRE = "'Montserrat Meteo', Montserrat, sans-serif";
const COULEUR = { a: '#7cc4ee', b: '#ffad5a' } as const;
const JAUNE = '#ffd27a';
const DEBUT = 1.1;
const PAS = 0.8;

export const dureeDuel = (d: Duel) => DEBUT + d.manches.length * PAS + 4;

export function dessinateurDuel(d: Duel) {
  const cases = casesDuel(d);
  const fin = DEBUT + d.manches.length * PAS;

  const graphe = (o: Outils, g: Bloc) => {
    const { ctx, t, ecrire } = o;
    const fixe = !Number.isFinite(t);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 16);
    ctx.clip();
    const fond = ctx.createLinearGradient(g.x, g.y, g.x, g.y + g.h);
    fond.addColorStop(0, '#0f1b33');
    fond.addColorStop(1, '#1b2d52');
    ctx.fillStyle = fond;
    ctx.fillRect(g.x, g.y, g.w, g.h);
    // Chaque moitié teintée à la couleur de sa ville.
    for (const [cote, x0] of [['a', g.x], ['b', g.x + g.w / 2]] as const) {
      const teinte = ctx.createLinearGradient(x0, 0, x0 + g.w / 2, 0);
      teinte.addColorStop(cote === 'a' ? 0 : 1, `${COULEUR[cote]}33`);
      teinte.addColorStop(cote === 'a' ? 1 : 0, `${COULEUR[cote]}00`);
      ctx.fillStyle = teinte;
      ctx.fillRect(x0, g.y, g.w / 2, g.h);
    }

    const m = Math.max(20, g.w * 0.045);
    const cx = g.x + g.w / 2;
    const demi = g.w / 2 - m - g.w * 0.07;
    // En-tête : les deux noms, « VS » au milieu.
    const entree = fixe ? 1 : avance(t, 0.1, 0.8);
    const hEntete = g.h * 0.2;
    const tNom = Math.min(g.w / 14, hEntete * 0.36);
    ctx.globalAlpha = entree;
    ecrire(d.a.nom, g.x + m - (1 - entree) * 40, g.y + hEntete * 0.52, tNom, 900, COULEUR.a, demi, 'left', TITRE);
    ecrire(d.b.nom, g.x + g.w - m + (1 - entree) * 40, g.y + hEntete * 0.52, tNom, 900, COULEUR.b, demi, 'right', TITRE);
    ecrire(`(${d.a.dep})`, g.x + m, g.y + hEntete * 0.52 + tNom * 0.85, tNom * 0.42, 600, '#b8c4dc', demi, 'left', POLICE);
    ecrire(`(${d.b.dep})`, g.x + g.w - m, g.y + hEntete * 0.52 + tNom * 0.85, tNom * 0.42, 600, '#b8c4dc', demi, 'right', POLICE);
    const rVs = Math.min(g.w * 0.06, hEntete * 0.32) * (fixe ? 1 : 0.6 + 0.4 * avance(t, 0.5, 0.5));
    ctx.beginPath();
    ctx.arc(cx, g.y + hEntete * 0.5, rVs, 0, Math.PI * 2);
    ctx.fillStyle = JAUNE;
    ctx.fill();
    ecrire('VS', cx, g.y + hEntete * 0.5 + rVs * 0.34, rVs * 0.95, 900, '#1b2d52', rVs * 1.8, 'center', TITRE);
    ctx.globalAlpha = 1;

    // Les manches.
    const hScore = g.h * 0.2;
    const y0 = g.y + hEntete;
    const rh = (g.h - hEntete - hScore) / d.manches.length;
    const tVal = Math.min(rh * 0.42, g.w / 17);
    let sa = 0;
    let sb = 0;
    d.manches.forEach((mc, k) => {
      const debut = DEBUT + k * PAS;
      const vu = fixe ? 1 : avance(t, debut, 0.4);
      const verdict = fixe ? 1 : avance(t, debut + 0.35, 0.35);
      if (vu <= 0) return;
      if (verdict > 0.5) {
        if (mc.gagnant === 'a') sa++;
        if (mc.gagnant === 'b') sb++;
      }
      const y = y0 + k * rh;
      ctx.globalAlpha = vu;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(g.x + m, y, g.w - 2 * m, Math.max(1, rh * 0.02));
      // Au centre : la manche et ce qui est comparé.
      ecrire(`${mc.icone} ${mc.nom}`, cx, y + rh * 0.42, Math.min(rh * 0.2, g.w / 36), 800, '#ffffff', g.w * 0.36, 'center', POLICE);
      ecrire(mc.mesure, cx, y + rh * 0.42 + Math.min(rh * 0.2, g.w / 36) * 1.2, Math.min(rh * 0.15, g.w / 48), 600, '#9fb0cf', g.w * 0.34, 'center', POLICE);
      for (const cote of ['a', 'b'] as const) {
        const val = cote === 'a' ? mc.a : mc.b;
        const gagne = mc.gagnant === cote;
        const xv = cote === 'a' ? g.x + m + g.w * 0.15 : g.x + g.w - m - g.w * 0.15;
        const yv = y + rh * 0.5;
        ctx.font = `900 ${tVal}px ${TITRE}`;
        const lw = ctx.measureText(val).width + tVal * 0.9;
        if (gagne && verdict > 0) {
          const e = 0.85 + 0.15 * verdict;
          ctx.save();
          ctx.globalAlpha = vu * verdict;
          ctx.translate(xv, yv);
          ctx.scale(e, e);
          ctx.beginPath();
          ctx.roundRect(-lw / 2, -tVal * 0.78, lw, tVal * 1.56, tVal * 0.78);
          ctx.fillStyle = COULEUR[cote];
          ctx.shadowColor = COULEUR[cote];
          ctx.shadowBlur = 18 * verdict;
          ctx.fill();
          ctx.restore();
          ctx.globalAlpha = vu;
        }
        const couleur = gagne && verdict > 0.5 ? '#0f1b33' : mc.gagnant === 'nul' || verdict < 0.5 ? '#ffffff' : '#8d9ab3';
        ecrire(val, xv, yv + tVal * 0.36, tVal, 900, couleur, g.w * 0.28, 'center', TITRE);
      }
      if (mc.gagnant === 'nul' && verdict > 0.5) ecrire('égalité', cx, y + rh * 0.9, Math.min(rh * 0.14, g.w / 50), 700, JAUNE, g.w * 0.3, 'center', POLICE);
      ctx.globalAlpha = 1;
    });

    // Le score, puis le vainqueur.
    const ys = g.y + g.h - hScore;
    const tS = Math.min(hScore * 0.48, g.w / 9);
    const montre = fixe ? 1 : avance(t, DEBUT - 0.3, 0.4);
    ctx.globalAlpha = montre;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(g.x + m, ys, g.w - 2 * m, Math.max(1, hScore * 0.012));
    ecrire(String(sa), cx - tS * 0.55, ys + hScore * 0.1 + tS, tS, 900, COULEUR.a, tS * 2, 'right', TITRE);
    ecrire('–', cx, ys + hScore * 0.1 + tS * 0.92, tS * 0.8, 900, '#ffffff', tS, 'center', TITRE);
    ecrire(String(sb), cx + tS * 0.55, ys + hScore * 0.1 + tS, tS, 900, COULEUR.b, tS * 2, 'left', TITRE);
    const bandeau = fixe ? 1 : avance(t, fin + 0.2, 0.6);
    if (bandeau > 0) {
      const vainqueur = d.gagnant === 'nul' ? 'Match nul !' : `${d.gagnant === 'a' ? d.a.nom : d.b.nom} gagne le duel !`;
      ctx.globalAlpha = bandeau;
      ecrire(`🏆 ${vainqueur}`, cx, ys + hScore * 0.1 + tS + tS * 0.62 + (1 - bandeau) * 12, Math.min(tS * 0.42, g.w / 24), 900, d.gagnant === 'nul' ? JAUNE : COULEUR[d.gagnant], g.w - 2 * m, 'center', TITRE);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  };

  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(ctx, { cases, pastille: 'DUEL', temperature: [31, 102, 184], sansJours: true, deuxLignes: true, graphe: (o) => graphe(o, bloc) }, mise, hab, textes, ratio, instant);
  };
}
