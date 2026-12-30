import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type TextesFiche } from './affiche-fiche';
import type { Bloc, Outils } from './affiche-fiche';
import { casesNouvelAn, casesPression, indicePression, pastilleNouvelAn, type BilanNouvelAn, type BilanPression } from './nouvel-an';

/** Affiche « Le Nouvel An le plus perturbé » : les jours de l'An les mieux classés, une barre par année, découpée en vent, pluie et neige. */
export type VueNouvelAn = 'classement' | 'annees';

export function dessinerNouvelAn(ctx: CanvasRenderingContext2D, b: BilanNouvelAn, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity, vue: VueNouvelAn = 'classement'): void {
  if (vue === 'annees') return dessinerAnnees(ctx, b, mise, hab, textes, ratio, instant);
  dessinerCadre(ctx, {
    cases: casesNouvelAn(b),
    pastille: pastilleNouvelAn(b),
    deuxLignes: true,
    sansJours: true,
    temperature: [0, 0, 0],
    graphe({ t, sombre, carte, bord, ecrire, boite }, g) {
      boite(g, carte, bord);
      const couleurs = sombre ? ['#9aa6b8', '#4f9be8', '#c9b8ff', '#8fe3e0', '#ffb36b'] : ['#5b6472', '#1f66b8', '#7c5cc4', '#1a9e9a', '#d9731a'];
      const noms = b.cinq ? ['vent', 'pluie', 'neige (montagne)', 'neige (plaine)', 'verglas'] : ['vent', 'pluie', 'neige en montagne'];
      const choisie = sombre ? '#ff5a4a' : '#c81e1e';
      ecrire(`Les ${b.tete.length} jours de l’An les plus perturbés depuis ${b.debut}`, g.x + 14, g.y + 25, 16, 800, hab.titre, g.w - 28);
      let lx = g.x + 14;
      noms.forEach((nom, k) => {
        ctx.fillStyle = couleurs[k];
        ctx.fillRect(lx, g.y + 40, 18, 14);
        ecrire(nom, lx + 23, g.y + 52, b.cinq ? 13 : 14, 600, hab.secondaire);
        lx += 23 + ctx.measureText(nom).width + (b.cinq ? 12 : 18);
      });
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
        // Chaque part compte pour un tiers de l'indice (un cinquième avec la neige en plaine et le verglas).
        let x = x0;
        const hb = h * 0.66;
        (b.cinq ? [l.vent, l.pluie, l.neige, l.plaine, l.verglas] : [l.vent, l.pluie, l.neige]).forEach((v, k) => {
          const w = ((x1 - x0) * (v / (b.cinq ? 5 : 3)) * a) / max;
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

interface PointAnnee { a: number; e: number; prevu: boolean }

/**
 * Une barre par 1er janvier, dans l'ordre des années : l'écart à la moyenne (au-dessus : plus perturbé qu'à l'ordinaire).
 * Les quatre plus perturbés mesurés en bleu, la prévision en rouge.
 */
function grapheAnnees({ ctx, t, sombre, carte, bord, ecrire, boite, hab }: Outils, g: Bloc, points: PointAnnee[], titre: string, pas: number, axe: (v: number) => string) {
  boite(g, carte, bord);
  const gris = sombre ? '#8b97a8' : '#8d99ab';
  const bleu = sombre ? '#4f9be8' : '#2a6fb5';
  const rouge = sombre ? '#ff5a4a' : '#c81e1e';
  ecrire(titre, g.x + 14, g.y + 25, 16, 800, hab.titre, g.w - 28);
  const parAnnee = [...points].sort((x, y) => x.a - y.a);
  const tete = new Set(points.filter((l) => !l.prevu).sort((x, y) => y.e - x.e || y.a - x.a).slice(0, 4).map((l) => l.a));
  const ecarts = parAnnee.map((l) => l.e);
  const haut = Math.ceil(Math.max(pas, ...ecarts) / pas) * pas;
  const bas = Math.ceil(Math.max(pas, ...ecarts.map((e) => -e)) / pas) * pas;
  const [x0, x1, y0, y1] = [g.x + 46, g.x + g.w - 14, g.y + 78, g.y + g.h - 34];
  const zero = y0 + ((y1 - y0) * haut) / (haut + bas);
  const y = (v: number) => zero - (v / (haut + bas)) * (y1 - y0);
  ctx.lineWidth = 1;
  for (let k = -Math.round(bas / pas); k <= Math.round(haut / pas); k++) {
    const v = k * pas;
    ctx.strokeStyle = k === 0 ? hab.titre : bord;
    ctx.beginPath();
    ctx.moveTo(x0, y(v));
    ctx.lineTo(x1, y(v));
    ctx.stroke();
    ecrire(axe(v), x0 - 6, y(v) + 5, 13, 600, hab.secondaire, 40, 'right');
  }
  const premier = parAnnee[0].a;
  const n = parAnnee.at(-1)!.a - premier + 1;
  const w = (x1 - x0) / n;
  for (let a = Math.ceil(premier / 10) * 10; a <= premier + n - 1; a += 10) ecrire(String(a), x0 + (a - premier + 0.5) * w, y1 + 22, 13, 600, hab.secondaire, 60, 'center');
  parAnnee.forEach((l, i) => {
    const k = avance(t, 0.6 + i * 0.02, 0.5);
    if (k <= 0) return;
    const e = ecarts[i] * k;
    const x = x0 + (l.a - premier) * w;
    ctx.fillStyle = l.prevu ? rouge : tete.has(l.a) ? bleu : gris;
    ctx.fillRect(x + w * 0.12, Math.min(zero, y(e)), w * 0.76, Math.abs(y(e) - zero));
    if ((l.prevu || tete.has(l.a)) && k >= 1) {
      const c = l.prevu ? rouge : hab.titre;
      const ye = e >= 0 ? y(e) - 8 : y(e) + 20;
      if (l.prevu) ecrire('(prévision)', x + w / 2, ye, 12, 700, c, 90, 'center');
      ecrire(String(l.a), x + w / 2, l.prevu && e >= 0 ? ye - 15 : ye, 14, 800, c, 60, 'center');
    }
  });
}

const axeEntier = (v: number) => (v > 0 ? `+${v}` : String(v).replace('-', '−'));

function dessinerAnnees(ctx: CanvasRenderingContext2D, b: BilanNouvelAn, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant: number): void {
  const mesures = b.lignes.filter((l) => !l.prevu);
  const moyenne = mesures.reduce((s, l) => s + l.indice, 0) / mesures.length;
  const points = b.lignes.map((l) => ({ a: l.a, e: l.indice - moyenne, prevu: l.prevu }));
  const pas = Math.max(...points.map((p) => p.e)) > 40 ? 20 : 10;
  dessinerCadre(ctx, {
    cases: casesNouvelAn(b), pastille: pastilleNouvelAn(b), deuxLignes: true, sansJours: true, temperature: [0, 0, 0],
    graphe: (o, g) => grapheAnnees(o, g, points, `Indice de chaque 1er janvier, écart à la moyenne (${Math.round(moyenne)} sur 100)`, pas, axeEntier),
  }, mise, hab, textes, ratio, instant);
}

/** Indice « cartes de pression » : en années (écart à un jour de l'An moyen) ou en classement. */
export function dessinerPression(ctx: CanvasRenderingContext2D, b: BilanPression, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity, vue: VueNouvelAn = 'classement'): void {
  const axe = (v: number) => (v > 0 ? `+${v}` : String(v).replace('-', '−'));
  dessinerCadre(ctx, {
    cases: casesPression(b),
    pastille: b.prevu ? `1er JANVIER ${b.prevu.a}` : `DEPUIS ${b.debut}`,
    deuxLignes: true,
    sansJours: true,
    temperature: [0, 0, 0],
    graphe(o, g) {
      if (vue === 'annees') return grapheAnnees(o, g, b.lignes.map((l) => ({ a: l.a, e: l.indice, prevu: l.prevu })), 'Indice de chaque 1er janvier (0 = jour de l’An moyen)', 1, axe);
      const { t, sombre, carte, bord, ecrire, boite } = o;
      boite(g, carte, bord);
      const bleu = sombre ? '#4f9be8' : '#2a6fb5';
      const choisie = sombre ? '#ff5a4a' : '#c81e1e';
      ecrire(`Les ${b.tete.length} jours de l’An les plus perturbés depuis ${b.debut}`, g.x + 14, g.y + 25, 16, 800, hab.titre, g.w - 28);
      const max = Math.max(0.5, ...b.tete.map((l) => l.indice));
      const [x0, x1, y0] = [g.x + 74, g.x + g.w - 70, g.y + 46];
      const h = (g.y + g.h - 12 - y0) / b.tete.length;
      b.tete.forEach((l, i) => {
        const y = y0 + i * h;
        const a = avance(t, 0.8 + i * 0.18, 0.6);
        const couleur = l.prevu ? choisie : hab.titre;
        ecrire(String(l.a), x0 - 10, y + h * 0.5 + 6, 18, l.prevu ? 900 : 700, couleur, 64, 'right');
        if (a <= 0) return;
        const hb = h * 0.66;
        const w = Math.max(0, ((x1 - x0) * l.indice * a) / max);
        ctx.fillStyle = l.prevu ? choisie : bleu;
        ctx.fillRect(x0, y + (h - hb) / 2, w, hb);
        ctx.globalAlpha = Math.min(1, a * 1.5);
        ecrire(indicePression(l.indice), x0 + w + 8, y + h * 0.5 + 6, 18, 900, couleur, 70);
        ctx.globalAlpha = 1;
      });
    },
  }, mise, hab, textes, ratio, instant);
}
