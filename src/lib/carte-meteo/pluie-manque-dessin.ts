import type { Habillage, Mise } from './affiche-style';
import { casesEnergie, pastilleEnergie, sensEnergie, type Energie } from './chauffage';
import { avance, dessinerCadre, MOIS_COURTS, TONS, type TextesFiche } from './affiche-fiche';
import { milliers, type CasesClimat } from './fiche-climat';
import { casesManque, ecartPluie, pastilleManque, total, totalNormal, type ManquePluie } from './pluie-manque';

/** Graduation ronde (1, 2, 2,5 ou 5 fois une puissance de 10), pour quatre lignes environ. */
export function pasRond(max: number): number {
  const brut = Math.max(1, max) / 4;
  const p = 10 ** Math.floor(Math.log10(brut));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= brut) ?? 10 * p;
}

/** Ce qui change d'une courbe cumulée à l'autre. Couleurs : [fond clair, fond sombre]. */
interface Courbe {
  cases: CasesClimat;
  pastille: string;
  titre: string;
  moins: string;
  plus: string;
  unite: string;
  proche: boolean;
  couleurs: { moins: [string, string]; plus: [string, string]; ligne: [string, string] };
}
const EAU: [string, string] = [TONS.pluie, '#6db3f5'];

/** Affiche « Manque de pluie » : la courbe de la pluie tombée, la normale, et l'écart en couleur. */
export function dessinerManque(ctx: CanvasRenderingContext2D, m: ManquePluie, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity): void {
  dessinerCourbe(ctx, m, {
    cases: casesManque(m), pastille: pastilleManque(m), titre: 'Pluie tombée depuis le début (mm)', moins: 'pluie qui manque', plus: 'pluie en plus', unite: ' mm',
    proche: ecartPluie(m).sens === 'proche', couleurs: { moins: ['#c2410c', '#ff9d6b'], plus: EAU, ligne: EAU },
  }, mise, hab, textes, ratio, instant);
}

/** Affiche « Chauffage et climatisation » : les degrés de froid, ou de chaleur, additionnés jour après jour. */
export function dessinerEnergie(ctx: CanvasRenderingContext2D, e: Energie, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity): void {
  const froid = e.mode === 'chauffage';
  dessinerCourbe(ctx, e, {
    cases: casesEnergie(e), pastille: pastilleEnergie(e), titre: froid ? 'Degrés sous 18°C, additionnés chaque jour' : 'Degrés au-dessus de 21°C, additionnés chaque jour',
    moins: `${e.mode} en moins`, plus: `${e.mode} en plus`, unite: '°', proche: sensEnergie(e) === 'proche',
    couleurs: { moins: ['#2f8f5b', '#6fd39b'], plus: ['#e8772e', '#ffa466'], ligne: froid ? ['#c5281c', '#ff7d6e'] : ['#0e7490', '#5cc8e0'] },
  }, mise, hab, textes, ratio, instant);
}

function dessinerCourbe(ctx: CanvasRenderingContext2D, m: ManquePluie, o: Courbe, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant: number): void {
  dessinerCadre(ctx, {
    cases: o.cases,
    pastille: o.pastille,
    temperature: [0, 0, 0],
    sansJours: true,
    deuxLignes: true,
    graphe({ t, sombre, carte, bord, ecrire, boite }, g) {
      boite(g, carte, bord);
      const n = m.cumul.length;
      const manque = total(m) < totalNormal(m);
      const [sec, plus, ligneC] = [o.couleurs.moins, o.couleurs.plus, o.couleurs.ligne].map((c) => c[sombre ? 1 : 0]);
      const teinte = manque ? sec : plus;
      // Année la plus sèche ou la plus arrosée, du côté de l'écart ; inutile si c'est celle-ci.
      const repere = manque ? m.sec : m.mouille;
      const avecRepere = !o.proche && Math.abs(repere.mm - total(m)) > 0.05;
      const max = Math.max(total(m), totalNormal(m), m.haut[n - 1], manque || !avecRepere ? 0 : repere.mm, 5);
      const pas = pasRond(max);
      const droite = 118;
      const [x0, x1, y0, y1] = [g.x + 54, g.x + g.w - droite, g.y + g.h - 36, g.y + 74];
      const X = (i: number) => x0 + ((x1 - x0) * i) / Math.max(1, n - 1);
      const Y = (v: number) => y0 - ((y0 - y1) * v) / (max * 1.04);

      ecrire(o.titre, g.x + 14, g.y + 25, 16, 800, hab.titre, g.w - 28);
      // Légende.
      let lx = g.x + 14;
      const legende = (nom: string, dessin: (x: number, y: number) => void) => {
        dessin(lx, g.y + 47);
        ecrire(nom, lx + 28, g.y + 52, 14, 600, hab.secondaire);
        lx += 28 + ctx.measureText(nom).width + 18;
      };
      const bande = sombre ? 'rgba(255,255,255,0.13)' : 'rgba(60,72,90,0.13)';
      legende('8 années sur 10', (x, y) => {
        ctx.fillStyle = bande;
        ctx.fillRect(x, y - 7, 22, 14);
      });
      legende(manque ? o.moins : o.plus, (x, y) => {
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = teinte;
        ctx.fillRect(x, y - 7, 22, 14);
        ctx.globalAlpha = 1;
      });

      // Graduations et mois.
      ctx.lineWidth = 1;
      for (let v = 0; v <= max * 1.04; v += pas) {
        ctx.strokeStyle = bord;
        ctx.beginPath();
        ctx.moveTo(x0, Y(v));
        ctx.lineTo(x1, Y(v));
        ctx.stroke();
        ecrire(milliers(v), x0 - 8, Y(v) + 5, 14, 600, hab.secondaire, 44, 'right');
      }
      const debuts: { i: number; mois: number }[] = [];
      const depart = Number(m.du.slice(5, 7)) - 1;
      m.mois.reduce((i, _, k) => {
        debuts.push({ i, mois: (depart + k) % 12 });
        const jours = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][(depart + k) % 12];
        return i + (k ? jours : jours - Number(m.du.slice(8)) + 1);
      }, 0);
      debuts.forEach(({ i, mois }, k) => {
        const fin = debuts[k + 1]?.i ?? n - 1;
        const large = X(fin) - X(i);
        if (k) {
          ctx.strokeStyle = bord;
          ctx.beginPath();
          ctx.moveTo(X(i), y0);
          ctx.lineTo(X(i), y0 + 6);
          ctx.stroke();
        }
        if (large > 22) ecrire(MOIS_COURTS[mois], X(i) + large / 2, y0 + 22, 14.5, 700, hab.secondaire, large - 4, 'center');
      });

      // La courbe avance avec la vidéo.
      const a = avance(t, 1, 3.6);
      const k = Math.max(0, Math.min(n - 1, Math.round(a * (n - 1))));
      const ligne = (l: number[], jusqua: number, depuis = 0) => {
        for (let i = depuis; i <= jusqua; i++) ctx.lineTo(X(i), Y(l[i]));
      };
      const surface = (haut: number[], bas: number[], jusqua: number) => {
        ctx.beginPath();
        ctx.moveTo(X(0), Y(haut[0]));
        ligne(haut, jusqua);
        for (let i = jusqua; i >= 0; i--) ctx.lineTo(X(i), Y(bas[i]));
        ctx.closePath();
        ctx.fill();
      };
      ctx.lineJoin = 'round';
      ctx.fillStyle = bande;
      surface(m.haut, m.bas, n - 1);
      // Écart entre la courbe et la normale : ce qui manque d'un côté, ce qu'il y a en plus de l'autre.
      if (k > 0) {
        ctx.globalAlpha = 0.42;
        for (const [couleur, haut, bas] of [[sec, m.normale, m.cumul], [plus, m.cumul, m.normale]] as const) {
          ctx.fillStyle = couleur;
          surface(haut.map((v, i) => Math.max(v, bas[i])), bas, k);
        }
        ctx.globalAlpha = 1;
      }
      const tracer = (l: number[], jusqua: number, couleur: string, epais: number, tirets: number[]) => {
        ctx.beginPath();
        ligne(l, jusqua);
        ctx.setLineDash(tirets);
        ctx.strokeStyle = couleur;
        ctx.lineWidth = epais;
        ctx.stroke();
        ctx.setLineDash([]);
      };
      const encre = sombre ? '#dfe6f3' : '#3b4252';
      if (avecRepere) tracer(repere.courbe, n - 1, encre, 1.6, [2, 4]);
      tracer(m.normale, n - 1, encre, 2.6, [9, 5]);
      tracer(m.cumul, k, ligneC, 4.5, []);
      ctx.beginPath();
      ctx.arc(X(k), Y(m.cumul[k]), 6.5, 0, 2 * Math.PI);
      ctx.fillStyle = ligneC;
      ctx.fill();
      ctx.strokeStyle = carte;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Étiquettes au bout des courbes, écartées pour ne pas se toucher.
      const etiquettes = [
        { v: totalNormal(m), haut: 'Normale', valeur: milliers(totalNormal(m)), couleur: encre, a: 1 },
        { v: total(m), haut: m.enCours ? 'Cette année' : m.du.slice(0, 4) === m.au.slice(0, 4) ? m.du.slice(0, 4) : `${m.du.slice(0, 4)}-${m.au.slice(0, 4)}`, valeur: milliers(total(m)), couleur: ligneC, a: avance(t, 4, 0.6) },
        ...(avecRepere ? [{ v: repere.mm, haut: repere.nom, valeur: milliers(repere.mm), couleur: hab.secondaire, a: 1 }] : []),
      ].sort((p, q) => q.v - p.v).map((e) => ({ ...e, y: Y(e.v) }));
      const H = 40;
      for (let i = 1; i < etiquettes.length; i++) etiquettes[i].y = Math.max(etiquettes[i].y, etiquettes[i - 1].y + H);
      const depasse = etiquettes[etiquettes.length - 1].y - (y0 - 6);
      if (depasse > 0) {
        etiquettes[etiquettes.length - 1].y -= depasse;
        for (let i = etiquettes.length - 2; i >= 0; i--) etiquettes[i].y = Math.min(etiquettes[i].y, etiquettes[i + 1].y - H);
      }
      for (const e of etiquettes) {
        ctx.globalAlpha = e.a;
        ecrire(e.haut, x1 + 14, e.y - 6, 14, 700, e.couleur, droite - 20);
        ecrire(`${e.valeur}${o.unite}`, x1 + 14, e.y + 13, 19, 900, e.couleur, droite - 20);
      }
      ctx.globalAlpha = 1;
    },
  }, mise, hab, textes, ratio, instant);
}
