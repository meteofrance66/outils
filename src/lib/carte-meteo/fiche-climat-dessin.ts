import type { Habillage, Mise } from './affiche-style';
import { avance, couleurDuTon, css, dessinerCadre, MOIS_COURTS, TONS, type TextesFiche } from './affiche-fiche';
import { rvbTemperature } from './palette-affiche';
import { casesClimat, type FicheClimat, type TonClimat } from './fiche-climat';

export const couleurTon = (ton: TonClimat, f: FicheClimat) => couleurDuTon(ton, rvbTemperature(f.an.tm));

/** Affiche « Fiche climat d'une ville ». */
export function dessinerFiche(ctx: CanvasRenderingContext2D, f: FicheClimat, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity): void {
  dessinerCadre(ctx, {
    cases: casesClimat(f),
    pastille: 'NORMALES 1991-2020',
    temperature: rvbTemperature(f.an.tm),
    graphe({ t, sombre, carte, bord, ecrire, boite }, g) {
      // Graphique : maxi et mini moyennes de chaque mois en haut, pluie en bas.
      boite(g, carte, bord);
      const pasX = (g.w - 24) / 12;
      const hPluie = g.h * 0.27;
      const yMois = g.y + g.h - 13;
      const basPluie = yMois - 19;
      const yTitrePluie = basPluie - hPluie - 13;
      const [hautT, basT] = [g.y + 58, yTitrePluie - 40];
      const t1 = Math.max(...f.mois.map((m) => m.tx));
      const t0 = Math.min(...f.mois.map((m) => m.tn));
      const yT = (v: number) => basT - ((v - t0) / Math.max(1, t1 - t0)) * (basT - hautT);
      const pMax = Math.max(1, ...f.mois.map((m) => m.rr));
      ecrire('Températures (°C) : l’après-midi et la nuit', g.x + 14, g.y + 25, 16, 800, hab.titre, g.w - 28);
      ecrire('Pluie (mm)', g.x + 14, yTitrePluie, 16, 800, hab.titre);
      ctx.strokeStyle = bord;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(g.x + 12, basPluie);
      ctx.lineTo(g.x + g.w - 12, basPluie);
      // Ligne du 0°C quand il gèle en moyenne.
      if (t0 < 0 && t1 > 0) {
        ctx.moveTo(g.x + 12, yT(0));
        ctx.lineTo(g.x + g.w - 12, yT(0));
      }
      ctx.stroke();
      f.mois.forEach((m, i) => {
        const cx = g.x + 12 + pasX * (i + 0.5);
        const a = avance(t, 1.1 + i * 0.17, 0.6);
        ecrire(MOIS_COURTS[i], cx, yMois, 15, 700, hab.secondaire, pasX - 4, 'center');
        if (a <= 0) return;
        const large = Math.min(30, pasX * 0.52);
        const [bas, haut] = [yT(m.tn), yT(m.tx)];
        const sommet = bas - Math.max(large * 0.6, (bas - haut) * a);
        const d = ctx.createLinearGradient(0, bas, 0, haut);
        for (let k = 0; k <= 6; k++) d.addColorStop(k / 6, css(rvbTemperature(m.tn + ((m.tx - m.tn) * k) / 6)));
        ctx.beginPath();
        ctx.roundRect(cx - large / 2, sommet, large, bas - sommet, large / 2);
        ctx.fillStyle = d;
        ctx.fill();
        ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.35)' : 'rgba(32,32,32,0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();
        const hp = (m.rr / pMax) * (hPluie - 18) * a;
        ctx.beginPath();
        ctx.roundRect(cx - pasX * 0.36, basPluie - hp, pasX * 0.72, hp, [5, 5, 0, 0]);
        ctx.fillStyle = sombre ? '#4f9be6' : TONS.pluie;
        ctx.fill();
        ctx.globalAlpha = a;
        ecrire(`${entier(m.tx)}°`, cx, sommet - 7, 18, 800, hab.titre, pasX, 'center');
        ecrire(`${entier(m.tn)}°`, cx, bas + 19, 18, 800, sombre ? '#a9cdf5' : '#1d4f9c', pasX, 'center');
        ecrire(String(Math.round(m.rr)), cx, basPluie - hp - 5, 16, 800, sombre ? '#a9cdf5' : '#174f91', pasX, 'center');
        ctx.globalAlpha = 1;
      });
    },
  }, mise, hab, textes, ratio, instant);
}
const entier = (v: number) => String(Math.round(v) || 0).replace('-', '−');
