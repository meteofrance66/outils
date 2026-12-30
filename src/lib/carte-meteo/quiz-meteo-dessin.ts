import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type TextesFiche } from './affiche-fiche';
import { casesQuiz, type MomentQuiz, type QuizMeteo } from './quiz-meteo';

const LETTRES = ['A', 'B', 'C'] as const;

/** Affiche « Quiz météo » : les questions et leurs trois choix ; en réponse, le bon choix en vert et l'explication. */
export function dessinerQuiz(ctx: CanvasRenderingContext2D, q: QuizMeteo, moment: MomentQuiz, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity): void {
  dessinerCadre(ctx, {
    cases: casesQuiz(q, moment),
    pastille: moment === 'question' ? 'QUIZ' : 'RÉPONSES',
    deuxLignes: true,
    sansJours: true,
    temperature: [0, 0, 0],
    graphe({ t, sombre, carte, bord, ecrire, boite }, g) {
      boite(g, carte, bord);
      const vert = sombre ? '#3ecf7a' : '#15803d';
      const n = q.questions.length;
      const h = (g.h - 16) / n;
      const reponse = moment === 'reponse';
      q.questions.forEach((x, i) => {
        const a = avance(t, 0.5 + i * 0.35, 0.5);
        if (a <= 0) return;
        ctx.globalAlpha = Math.min(1, a * 1.4);
        const y = g.y + 8 + i * h;
        const taille = Math.min(18, h * 0.2);
        ecrire(`${i + 1}. ${x.q}`, g.x + 16, y + taille + 6, taille, 800, hab.titre, g.w - 32);
        const yc = y + taille + 16;
        const hc = Math.min(40, h - taille - (reponse ? 46 : 26));
        const w = (g.w - 32 - 2 * 10) / 3;
        x.choix.forEach((c, j) => {
          const xc = g.x + 16 + j * (w + 10);
          const bon = reponse && j === x.bonne;
          boite({ x: xc, y: yc, w, h: hc }, bon ? vert : sombre ? 'rgba(255,255,255,0.08)' : '#f2f4f7', bon ? vert : bord, 10);
          const encre = bon ? '#ffffff' : reponse ? hab.secondaire : hab.titre;
          ecrire(LETTRES[j], xc + 12, yc + hc / 2 + 6, Math.min(17, hc * 0.45), 900, bon ? '#ffffff' : hab.secondaire);
          ecrire(c, xc + 32, yc + hc / 2 + 6, Math.min(16, hc * 0.42), bon ? 800 : 700, encre, w - 42);
        });
        if (reponse) ecrire(x.detail, g.x + 16, yc + hc + 22, Math.min(15, h * 0.16), 600, hab.secondaire, g.w - 32);
        ctx.globalAlpha = 1;
      });
    },
  }, mise, hab, textes, ratio, instant);
}
