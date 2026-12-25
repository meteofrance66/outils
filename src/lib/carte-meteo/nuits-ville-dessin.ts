import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type TextesFiche } from './affiche-fiche';
import { casesNuits, normaleTexte, pastilleNuits, type NuitsVille } from './nuits-ville';
import { pasRond } from './pluie-manque-dessin';

/** Affiche « Nuits tropicales d'une ville » : une barre par année, la normale en pointillés, l'année choisie en rouge. */
export function dessinerNuits(ctx: CanvasRenderingContext2D, n: NuitsVille, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity): void {
  dessinerCadre(ctx, {
    cases: casesNuits(n),
    pastille: pastilleNuits(n),
    deuxLignes: true,
    temperature: [0, 0, 0],
    graphe({ t, sombre, carte, bord, ecrire, boite }, g) {
      boite(g, carte, bord);
      const [doux, fort, choisie] = sombre ? ['#b98a5a', '#ff9d4d', '#ff5a4a'] : ['#f3c48d', '#f08a24', '#c81e1e'];
      const encre = sombre ? '#dfe6f3' : '#3b4252';
      ecrire(`Nuits tropicales de chaque année${n.enCours ? ', à la même date' : ''}`, g.x + 14, g.y + 25, 16, 800, hab.titre, g.w - 28);
      let lx = g.x + 14;
      const legende = (nom: string, dessin: (x: number, y: number) => void) => {
        dessin(lx, g.y + 47);
        ecrire(nom, lx + 28, g.y + 52, 14, 600, hab.secondaire);
        lx += 28 + ctx.measureText(nom).width + 18;
      };
      const carre = (c: string) => (x: number, y: number) => {
        ctx.fillStyle = c;
        ctx.fillRect(x, y - 7, 22, 14);
      };
      const tirets = () => {
        ctx.strokeStyle = encre;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([8, 5]);
      };
      legende('plus que la normale', carre(fort));
      legende('moins', carre(doux));
      legende(`normale (${normaleTexte(n)})`, (x, y) => {
        tirets();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 22, y);
        ctx.stroke();
        ctx.setLineDash([]);
      });

      const nb = n.barres.length;
      const max = Math.max(4, n.normale, ...n.barres.map((v) => v ?? 0));
      const pas = Math.max(1, pasRond(max));
      const [x0, x1, y0, y1] = [g.x + 46, g.x + g.w - 16, g.y + g.h - 32, g.y + 88];
      const Y = (v: number) => y0 - ((y0 - y1) * v) / max;
      const l = (x1 - x0) / nb;
      ctx.lineWidth = 1;
      for (let v = 0; v <= max; v += pas) {
        if (v % 1) continue;
        ctx.strokeStyle = bord;
        ctx.beginPath();
        ctx.moveTo(x0, Y(v));
        ctx.lineTo(x1, Y(v));
        ctx.stroke();
        ecrire(String(v), x0 - 8, Y(v) + 5, 14, 600, hab.secondaire, 34, 'right');
      }
      const tousLes = nb > 75 ? 20 : 10;
      for (let a = Math.ceil(n.debut / tousLes) * tousLes; a < n.debut + nb; a += tousLes) {
        const x = x0 + (a - n.debut + 0.5) * l;
        if (x > x0 + 14 && x < x1 - 14) ecrire(String(a), x, y0 + 21, 14, 600, hab.secondaire, 60, 'center');
      }
      n.barres.forEach((v, i) => {
        const a = avance(t, 1 + (i / nb) * 2.4, 0.5);
        if (!v || a <= 0) return;
        const ici = n.debut + i === n.annee;
        const h = (y0 - Y(v)) * a;
        ctx.fillStyle = ici ? choisie : v > n.normale ? fort : doux;
        ctx.beginPath();
        ctx.roundRect(x0 + i * l + l * 0.1, y0 - h, l * 0.8, h, [Math.min(3, l * 0.3), Math.min(3, l * 0.3), 0, 0]);
        ctx.fill();
      });
      tirets();
      ctx.beginPath();
      ctx.moveTo(x0, Y(n.normale));
      ctx.lineTo(x1, Y(n.normale));
      ctx.stroke();
      ctx.setLineDash([]);
      // Chiffre de l'année choisie, au-dessus de sa barre.
      const a = avance(t, 3.4, 0.6);
      if (a > 0) {
        ctx.globalAlpha = a;
        const x = Math.max(x0 + 48, Math.min(x1 - 48, x0 + (n.annee - n.debut + 0.5) * l));
        // Au-dessus aussi des barres voisines que le texte recouvrirait.
        const voisines = n.barres.slice(Math.max(0, Math.floor((x - 48 - x0) / l)), Math.ceil((x + 48 - x0) / l));
        ecrire(`${n.annee} : ${n.nuits}`, x, Y(Math.max(n.nuits, ...voisines.map((v) => v ?? 0))) - 8, 18, 900, choisie, Infinity, 'center');
        ctx.globalAlpha = 1;
      }
    },
  }, mise, hab, textes, ratio, instant);
}
