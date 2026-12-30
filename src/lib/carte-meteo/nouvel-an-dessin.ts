import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type TextesFiche } from './affiche-fiche';
import { casesNouvelAn, pastilleNouvelAn, type BilanNouvelAn } from './nouvel-an';

/** Affiche « Le Nouvel An le plus perturbé » : les jours de l'An les mieux classés, une barre par année, découpée en vent, pluie et neige. */
export function dessinerNouvelAn(ctx: CanvasRenderingContext2D, b: BilanNouvelAn, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity): void {
  dessinerCadre(ctx, {
    cases: casesNouvelAn(b),
    pastille: pastilleNouvelAn(b),
    deuxLignes: true,
    sansJours: true,
    temperature: [0, 0, 0],
    graphe({ t, sombre, carte, bord, ecrire, boite }, g) {
      boite(g, carte, bord);
      const couleurs = sombre ? ['#9aa6b8', '#4f9be8', '#c9b8ff'] : ['#5b6472', '#1f66b8', '#7c5cc4'];
      const choisie = sombre ? '#ff5a4a' : '#c81e1e';
      ecrire(`Les ${b.tete.length} jours de l’An les plus perturbés depuis ${b.debut}`, g.x + 14, g.y + 25, 16, 800, hab.titre, g.w - 28);
      let lx = g.x + 14;
      for (const [nom, c] of [['vent', couleurs[0]], ['pluie', couleurs[1]], ['neige en montagne', couleurs[2]]] as const) {
        ctx.fillStyle = c;
        ctx.fillRect(lx, g.y + 40, 22, 14);
        ecrire(nom, lx + 28, g.y + 52, 14, 600, hab.secondaire);
        lx += 28 + ctx.measureText(nom).width + 18;
      }
      if (b.prevu) {
        ctx.strokeStyle = choisie;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(lx, g.y + 40, 22, 14);
        ecrire('prévision', lx + 28, g.y + 52, 14, 700, choisie);
      }
      const max = Math.max(1, ...b.tete.map((l) => l.indice));
      const [x0, x1, y0] = [g.x + 74, g.x + g.w - 62, g.y + 72];
      const h = (g.y + g.h - 12 - y0) / b.tete.length;
      b.tete.forEach((l, i) => {
        const y = y0 + i * h;
        const a = avance(t, 0.8 + i * 0.18, 0.6);
        const couleurTexte = l.prevu ? choisie : hab.titre;
        ecrire(String(l.a), x0 - 10, y + h * 0.5 + 6, 18, l.prevu ? 900 : 700, couleurTexte, 64, 'right');
        if (a <= 0) return;
        // Chaque part compte pour un tiers de l'indice.
        let x = x0;
        const hb = h * 0.66;
        [l.vent, l.pluie, l.neige].forEach((v, k) => {
          const w = ((x1 - x0) * (v / 3) * a) / max;
          if (w <= 0) return;
          ctx.fillStyle = couleurs[k];
          ctx.fillRect(x, y + (h - hb) / 2, w, hb);
          x += w;
        });
        if (l.prevu) {
          ctx.strokeStyle = choisie;
          ctx.lineWidth = 3;
          ctx.strokeRect(x0 - 1.5, y + (h - hb) / 2 - 1.5, x - x0 + 3, hb + 3);
        }
        ctx.globalAlpha = Math.min(1, a * 1.5);
        ecrire(String(l.indice), x + 8, y + h * 0.5 + 6, 18, 900, couleurTexte, 60);
        ctx.globalAlpha = 1;
      });
    },
  }, mise, hab, textes, ratio, instant);
}
