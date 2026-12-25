import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, MOIS_COURTS, type TextesFiche } from './affiche-fiche';
import { casesBilan, pastilleBilan, type BilanDepartement, type MoisBilan } from './bilan-departement';
import { rvbTemperature } from './palette-affiche';

/** Affiche « Bilan d'un département » : les douze mois, température comparée à la normale en haut, pluie en bas. */
export function dessinerBilan(ctx: CanvasRenderingContext2D, b: BilanDepartement, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity): void {
  dessinerCadre(ctx, {
    cases: casesBilan(b),
    pastille: pastilleBilan(b),
    deuxLignes: true,
    temperature: rvbTemperature(b.temperature.v),
    graphe({ t, sombre, carte, bord, ecrire, boite }, g) {
      boite(g, carte, bord);
      const [rouge, bleu, pluie] = sombre ? ['#ff7a66', '#7db8ff', '#4f9be6'] : ['#d23c2a', '#1f6fc4', '#1f66b8'];
      const pasX = (g.w - 24) / 12;
      const hPluie = g.h * 0.38;
      const yMois = g.y + g.h - 13;
      const basPluie = yMois - 19;
      const yTitrePluie = basPluie - hPluie - 12;
      const [hautT, basT] = [g.y + 56, yTitrePluie - 40];
      const connus = b.douze.filter((m): m is MoisBilan => !!m);
      const ecarts = connus.map((m) => Math.round((m.t - m.tN) * 10) / 10);
      const [plus, moins] = [Math.max(0.5, ...ecarts), Math.max(0.5, ...ecarts.map((e) => -e))];
      const zero = hautT + ((basT - hautT) * plus) / (plus + moins);
      const parDegre = (basT - hautT) / (plus + moins);
      // Le record de pluie laisse la place de son chiffre.
      const parMm = (hPluie - 18) / Math.max(10, ...connus.flatMap((m) => [m.rr, m.rrN]));
      const seul = b.mois != null;
      ecrire('Température de chaque mois : écart à la normale (°C)', g.x + 14, g.y + 25, 16, 800, hab.titre, g.w - 28);
      ecrire('Pluie de chaque mois (mm)', g.x + 14, yTitrePluie, 16, 800, hab.titre);
      const trait = sombre ? '#ffd166' : '#202020';
      ecrire('normale', g.x + g.w - 14, yTitrePluie, 14, 700, hab.secondaire, Infinity, 'right');
      ctx.strokeStyle = trait;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(g.x + g.w - 106, yTitrePluie - 5);
      ctx.lineTo(g.x + g.w - 78, yTitrePluie - 5);
      ctx.stroke();
      ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.45)' : 'rgba(32,32,32,0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const y of [zero, basPluie]) {
        ctx.moveTo(g.x + 12, y);
        ctx.lineTo(g.x + g.w - 12, y);
      }
      ctx.stroke();
      b.douze.forEach((m, i) => {
        const cx = g.x + 12 + pasX * (i + 0.5);
        const choisi = !seul || b.mois === i + 1;
        ecrire(MOIS_COURTS[i], cx, yMois, 15, seul && choisi ? 900 : 700, seul && choisi ? hab.titre : hab.secondaire, pasX - 4, 'center');
        const a = avance(t, 1.1 + i * 0.17, 0.6);
        if (!m || a <= 0) return;
        const w = pasX * 0.66;
        const e = Math.round((m.t - m.tN) * 10) / 10;
        ctx.globalAlpha = choisi ? 1 : 0.32;
        const h = Math.max(2, Math.abs(e) * parDegre * a);
        ctx.beginPath();
        ctx.roundRect(cx - w / 2, e >= 0 ? zero - h : zero, w, h, e >= 0 ? [5, 5, 0, 0] : [0, 0, 5, 5]);
        ctx.fillStyle = e >= 0 ? rouge : bleu;
        ctx.fill();
        const hp = m.rr * parMm * a;
        ctx.beginPath();
        ctx.roundRect(cx - w / 2, basPluie - hp, w, hp, [5, 5, 0, 0]);
        ctx.fillStyle = pluie;
        ctx.fill();
        // Normale : un trait par-dessus la barre, bordé de clair pour rester lisible.
        const yn = basPluie - m.rrN * parMm;
        for (const [couleur, epaisseur] of [[carte, 5.5], [trait, 2.5]] as const) {
          ctx.strokeStyle = couleur;
          ctx.lineWidth = epaisseur;
          ctx.beginPath();
          ctx.moveTo(cx - w / 2 - 3, yn);
          ctx.lineTo(cx + w / 2 + 3, yn);
          ctx.stroke();
        }
        ctx.globalAlpha = a * (choisi ? 1 : 0.55);
        ecrire(`${e > 0 ? '+' : e < 0 ? '−' : ''}${Math.abs(e).toFixed(1).replace('.', ',')}`, cx, e >= 0 ? zero - h - 6 : zero + h + 17, 16.5, 800, hab.titre, pasX, 'center');
        // Le chiffre passe au-dessus du trait de la normale s'ils se touchent.
        const yp = basPluie - hp - 5;
        ecrire(String(Math.round(m.rr)), cx, yn > yp - 17 && yn < yp + 4 ? Math.min(yp, yn - 6) : yp, 16, 800, sombre ? '#a9cdf5' : '#174f91', pasX, 'center');
        ctx.globalAlpha = 1;
      });
    },
  }, mise, hab, textes, ratio, instant);
}
