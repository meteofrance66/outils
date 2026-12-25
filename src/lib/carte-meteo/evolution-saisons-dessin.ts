import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type TextesFiche } from './affiche-fiche';
import { casesEvolution, changement, DEBUT_SAISONS, pastilleEvolution, periodes, SAISONS, type Evolution } from './evolution-saisons';
import { pasRond } from './pluie-manque-dessin';

/** Affiche « Évolution du climat par saison » : quatre petits graphiques à la même échelle, une barre par année. */
export function dessinerEvolution(ctx: CanvasRenderingContext2D, e: Evolution, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity): void {
  dessinerCadre(ctx, {
    cases: casesEvolution(e),
    pastille: pastilleEvolution(e),
    deuxLignes: true,
    sansJours: true,
    temperature: [0, 0, 0],
    graphe({ t, sombre, carte, bord, ecrire, boite }, g) {
      boite(g, carte, bord);
      const [rouge, bleu, brun, pluie] = sombre ? ['#ff7a66', '#7db8ff', '#e0a36a', '#4f9be6'] : ['#d23c2a', '#1f6fc4', '#b8733a', '#1f66b8'];
      const [plusC, moinsC] = e.mesure === 't' ? [rouge, bleu] : [pluie, brun];
      const encre = sombre ? '#ffd166' : '#202020';
      const [p1, p2] = periodes(e);
      ecrire(`Chaque barre : une année, comparée à la moyenne ${p1} (${e.mesure === 't' ? '°C' : 'mm'})`, g.x + 14, g.y + 25, 16, 800, hab.titre, g.w - 28);
      ctx.strokeStyle = encre;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(g.x + 14, g.y + 44);
      ctx.lineTo(g.x + 38, g.y + 44);
      ctx.stroke();
      ecrire(`moyenne des 30 dernières années (${p2})`, g.x + 46, g.y + 49, 14, 600, hab.secondaire, g.w - 60);

      const nb = Math.max(...e.saisons.map((s) => s.valeurs.findLastIndex((v) => v != null))) + 1;
      const ecarts = e.saisons.flatMap((s) => s.valeurs.flatMap((v) => (v == null ? [] : [v - s.avant])));
      const [haut, bas] = [Math.max(...ecarts), Math.max(0, ...ecarts.map((x) => -x))];
      const pas = pasRond((haut + bas) * 0.8);
      const [gauche, ecartX, ecartY] = [42, 12, 10];
      const [w, h] = [(g.w - 28 - ecartX) / 2, (g.h - 68 - ecartY) / 2];
      e.saisons.forEach((s, i) => {
        const [x, y] = [g.x + 14 + (i % 2) * (w + ecartX), g.y + 62 + Math.floor(i / 2) * (h + ecartY)];
        const [x0, x1, y0, y1] = [x + gauche, x + w, y + 28, y + h - 20];
        const Y = (v: number) => y0 + ((haut - v) / (haut + bas)) * (y1 - y0);
        const l = (x1 - x0) / nb;
        ecrire(SAISONS[i].nom, x0, y + 17, 17, 900, hab.titre);
        ctx.lineWidth = 1;
        for (let v = -Math.floor(bas / pas) * pas; v <= haut; v += pas) {
          ctx.strokeStyle = v === 0 ? hab.secondaire : bord;
          ctx.beginPath();
          ctx.moveTo(x0, Y(v));
          ctx.lineTo(x1, Y(v));
          ctx.stroke();
          ecrire(`${v > 0 ? '+' : v < 0 ? '−' : ''}${String(Math.abs(v)).replace('.', ',')}`, x0 - 6, Y(v) + 4.5, 13, 600, hab.secondaire, gauche - 8, 'right');
        }
        for (let a = 1960; a < DEBUT_SAISONS + nb - 2; a += 20) ecrire(String(a), x0 + (a - DEBUT_SAISONS + 0.5) * l, y + h - 3, 13, 600, hab.secondaire, 60, a === 1960 ? 'left' : 'center');
        // Les années se remplissent l'une après l'autre.
        s.valeurs.forEach((v, k) => {
          const a = avance(t, 1 + (k / nb) * 2.6, 0.4);
          if (v == null || a <= 0) return;
          const d = (v - s.avant) * a;
          ctx.fillStyle = d >= 0 ? plusC : moinsC;
          ctx.fillRect(x0 + k * l + l * 0.1, Math.min(Y(0), Y(d)), l * 0.8, Math.abs(Y(d) - Y(0)));
        });
        const a = avance(t, 3.7, 0.7);
        if (a <= 0) return;
        const yn = Y(s.apres - s.avant);
        const k = e.fin - 29 - DEBUT_SAISONS;
        for (const [couleur, epais] of [[carte, 5], [encre, 3.5]] as const) {
          ctx.strokeStyle = couleur;
          ctx.lineWidth = epais;
          ctx.beginPath();
          ctx.moveTo(x0 + k * l, yn);
          ctx.lineTo(x0 + (k + 30 * a) * l, yn);
          ctx.stroke();
        }
        ctx.globalAlpha = a;
        ecrire(changement(e, s), x1, y + 17, 18, 900, s.apres >= s.avant ? plusC : moinsC, w / 2, 'right');
        ctx.globalAlpha = 1;
      });
    },
  }, mise, hab, textes, ratio, instant);
}
