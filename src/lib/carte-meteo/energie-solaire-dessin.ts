import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, MOIS_COURTS, type TextesFiche } from './affiche-fiche';
import { casesSolaire, ecartPourCent, pastilleSolaire, signe, type Solaire } from './energie-solaire';
import { milliers } from './fiche-climat';
import { pasRond } from './pluie-manque-dessin';

/** Affiche « Énergie solaire » : une barre par mois, jaune au-dessus de la moyenne, grise au-dessous ; la moyenne est le cadre en pointillé. */
export function dessinerSolaire(ctx: CanvasRenderingContext2D, s: Solaire, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity): void {
  dessinerCadre(ctx, {
    cases: casesSolaire(s),
    pastille: pastilleSolaire(s),
    temperature: [0, 0, 0],
    sansJours: true,
    deuxLignes: true,
    graphe({ t, sombre, carte, bord, ecrire, boite }, g) {
      boite(g, carte, bord);
      const encre = sombre ? '#dfe6f3' : '#3b4252';
      const [plus, moins] = [sombre ? '#ffc53d' : '#f4b41c', sombre ? '#8794b3' : '#9aa5b8'];
      ecrire('Énergie reçue chaque mois (kWh par m²)', g.x + 14, g.y + 25, 16, 800, hab.titre, g.w - 28);
      let lx = g.x + 14;
      const cle = (nom: string, dessin: (x: number, y: number) => void) => {
        dessin(lx, g.y + 47);
        ecrire(nom, lx + 24, g.y + 52, 14, 600, hab.secondaire);
        lx += 24 + ctx.measureText(nom).width + 16;
      };
      const pave = (c: string) => (x: number, y: number) => boite({ x, y: y - 7, w: 17, h: 14 }, c, null, 3);
      cle('plus que la moyenne', pave(plus));
      cle('moins', pave(moins));
      const cadre = (x: number, y: number, w: number, h: number) => {
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = encre;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.lineTo(x, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w, y + h);
        ctx.stroke();
        ctx.setLineDash([]);
      };
      cle('moyenne', (x, y) => cadre(x, y - 7, 17, 14));

      const n = s.mois.length;
      const max = Math.max(...s.mois.map((m) => Math.max(m.mm, m.normale)), 1);
      const [x0, x1, y0, y1] = [g.x + 52, g.x + g.w - 14, g.y + g.h - 34, g.y + 92];
      const Y = (v: number) => y0 - ((y0 - y1) * v) / max;
      const pas = pasRond(max);
      for (let v = 0; v <= max; v += pas) {
        ctx.strokeStyle = bord;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0, Y(v));
        ctx.lineTo(x1, Y(v));
        ctx.stroke();
        ecrire(milliers(v), x0 - 8, Y(v) + 5, 14, 600, hab.secondaire, 40, 'right');
      }
      const place = (x1 - x0) / n;
      const w = Math.min(90, place * 0.74);
      s.mois.forEach((m, i) => {
        const cx = x0 + place * (i + 0.5);
        const debut = 0.9 + (i / n) * 2.6;
        const a = avance(t, debut, 0.6);
        const k = (Number(s.du.slice(5, 7)) - 1 + i) % 12;
        ecrire(MOIS_COURTS[k], cx, y0 + 22, 14.5, 700, hab.secondaire, place - 3, 'center');
        if (a > 0) {
          const h = (y0 - Y(m.mm)) * a;
          ctx.beginPath();
          ctx.roundRect(cx - w / 2, y0 - h, w, h, [Math.min(6, h), Math.min(6, h), 0, 0]);
          ctx.fillStyle = m.mm >= m.normale ? plus : moins;
          ctx.fill();
        }
        cadre(cx - w / 2 - 2, Y(m.normale), w + 4, y0 - Y(m.normale));
        // Un mois à peine entamé ne se juge pas.
        const b = avance(t, debut + 0.4, 0.4);
        if (b > 0 && m.normale >= 5) {
          ctx.globalAlpha = b;
          ecrire(signe(ecartPourCent(m.mm, m.normale)), cx, Math.min(Y(m.mm), Y(m.normale)) - 9, 15, 800, encre, place - 4, 'center');
          ctx.globalAlpha = 1;
        }
      });
    },
  }, mise, hab, textes, ratio, instant);
}
