/**
 * Affiche « Régimes de temps » : une barre par jour, les jours passés d'une seule couleur (le régime analysé), les jours prévus
 * partagés entre les régimes selon les 51 membres de l'ensemble ECMWF. Une accolade par semaine nomme le régime dominant.
 * Animée, les barres montent de gauche à droite.
 */
import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type Outils, type TextesFiche } from './affiche-fiche';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { bilanRegimes, casesRegimes, REGIMES, SANS_REGIME, type DonneesRegimes, type Tendance } from './regimes-temps';

type Bloc = { x: number; y: number; w: number; h: number };
const POLICE = "'Inter Meteo', Inter, sans-serif";
export const DUREE_REGIMES = 7;
const MOIS_COURTS = 'janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.'.split(' ');
const dateCourte = (j: string) => `${Number(j.slice(8, 10)) === 1 ? '1er' : Number(j.slice(8, 10))} ${MOIS_COURTS[Number(j.slice(5, 7)) - 1]}`;

export function dessinateurRegimes(d: DonneesRegimes) {
  const cases = casesRegimes(d);
  const bilan = bilanRegimes(d);
  const jours = d.jours;
  const n = jours.length;
  const iAujourdhui = jours.findIndex((j) => j.jour >= d.aujourdhui);

  const graphe = (o: Outils, g: Bloc) => {
    const { ctx, t, sombre, ecrire } = o;
    const fixe = !Number.isFinite(t);
    const texte = sombre ? '#e6ecf5' : '#1d2433';
    const doux = sombre ? '#9fb0cf' : '#5b6577';
    const fond = sombre ? '#142340' : '#ffffff';
    const couleur = (k: number) => (k < REGIMES.length ? (sombre ? REGIMES[k].sombre : REGIMES[k].clair) : sombre ? SANS_REGIME.sombre : SANS_REGIME.clair);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 14);
    ctx.fillStyle = fond;
    ctx.fill();
    ctx.clip();

    const tl = Math.max(12, g.w / 50);
    // Légende : deux lignes de quatre.
    const libelles = [...REGIMES.map((r) => r.court), SANS_REGIME.court];
    const colW = (g.w - tl * 2.4) / 4;
    libelles.forEach((lib, k) => {
      const x = g.x + tl * 1.2 + (k % 4) * colW;
      const y = g.y + tl * 1.7 + Math.floor(k / 4) * tl * 1.55;
      ctx.fillStyle = couleur(k);
      ctx.beginPath();
      ctx.roundRect(x, y - tl * 0.72, tl * 0.9, tl * 0.9, 3);
      ctx.fill();
      ecrire(lib, x + tl * 1.25, y, tl * 0.82, 700, texte, colW - tl * 1.4, 'left', POLICE);
    });

    const p = { x: g.x + tl * 1.2, y: g.y + tl * 6.6, w: g.w - tl * 2.4, h: g.h - tl * 11.4 };
    const pas = p.w / n;
    const ecartBarres = Math.max(2, pas * 0.12);
    const X = (i: number) => p.x + i * pas;

    // Prévision : fond grisé et repère d'aujourd'hui.
    if (iAujourdhui > 0) {
      const xa = X(iAujourdhui) - ecartBarres / 2;
      ctx.fillStyle = sombre ? 'rgba(255,255,255,0.05)' : 'rgba(20,30,50,0.05)';
      ctx.fillRect(xa, p.y - tl * 1.9, p.x + p.w - xa, p.h + tl * 1.9);
      ctx.strokeStyle = doux;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(xa, p.y - tl * 1.9);
      ctx.lineTo(xa, p.y + p.h);
      ctx.stroke();
      ctx.setLineDash([]);
      ecrire('ANALYSE', xa - tl * 0.5, p.y - tl * 0.9, tl * 0.8, 800, doux, xa - p.x, 'right', POLICE);
      ecrire('PRÉVISION (51 SCÉNARIOS)', xa + tl * 0.5, p.y - tl * 0.9, tl * 0.8, 800, doux, p.x + p.w - xa, 'left', POLICE);
    }
    // Repères 50 % et 100 %, discrets.
    ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.12)' : 'rgba(20,30,50,0.12)';
    ctx.lineWidth = 1;
    for (const f of [0.5]) {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + p.h * (1 - f));
      ctx.lineTo(p.x + p.w, p.y + p.h * (1 - f));
      ctx.stroke();
    }

    // Barres : empilées du bas (flux d'ouest) vers le haut (blocages, puis sans régime).
    jours.forEach((j, i) => {
      const part = fixe ? 1 : avance(t, 0.3 + (i / n) * 3, 0.45);
      if (part <= 0) return;
      const x = X(i) + ecartBarres / 2;
      const w = pas - ecartBarres;
      let y = p.y + p.h;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, p.y + p.h * (1 - part), w, p.h * part, Math.min(4, w / 3));
      ctx.clip();
      j.parts.forEach((v, k) => {
        if (v <= 0) return;
        const h = (v / 100) * p.h;
        ctx.fillStyle = couleur(k);
        ctx.fillRect(x, y - h, w, h);
        // Fine séparation couleur du fond entre deux parts.
        ctx.fillStyle = fond;
        ctx.fillRect(x, y - h, w, Math.min(2, h));
        y -= h;
      });
      ctx.restore();
    });

    // Dates.
    const pasDate = n > 24 ? 4 : 3;
    jours.forEach((j, i) => {
      const cle = iAujourdhui >= 0 ? i - iAujourdhui : i;
      if (((cle % pasDate) + pasDate) % pasDate !== 0) return;
      ecrire(dateCourte(j.jour), X(i) + pas / 2, p.y + p.h + tl * 1.35, tl * 0.8, i === iAujourdhui ? 900 : 700, i === iAujourdhui ? texte : doux, pas * pasDate, 'center', POLICE);
    });

    // Accolades des deux semaines à venir, avec le régime dominant.
    const a = fixe ? 1 : avance(t, 3.7, 0.6);
    if (a > 0) {
      ctx.globalAlpha = a;
      const accolade = (s: Tendance | null) => {
        if (!s) return;
        const i0 = jours.findIndex((j) => j.jour === s.debut);
        const i1 = jours.findIndex((j) => j.jour === s.fin);
        if (i0 < 0 || i1 < 0) return;
        const x0 = X(i0) + ecartBarres;
        const x1 = X(i1 + 1) - ecartBarres;
        const y = p.y + p.h + tl * 2.2;
        ctx.strokeStyle = doux;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x0, y + tl * 0.35);
        ctx.lineTo(x1, y + tl * 0.35);
        ctx.lineTo(x1, y);
        ctx.stroke();
        const lib = s.regime < 0 ? 'Sans régime net' : REGIMES[s.regime].court.replace(' (flux d’ouest)', '');
        const xc = (x0 + x1) / 2;
        ctx.font = `800 ${tl * 0.85}px ${POLICE}`;
        const larg = Math.min(x1 - x0, ctx.measureText(`${lib} ${s.part} %`).width + tl * 1.4);
        ctx.fillStyle = couleur(s.regime < 0 ? REGIMES.length : s.regime);
        ctx.beginPath();
        ctx.roundRect(xc - larg / 2, y + tl * 0.55, tl * 0.75, tl * 0.75, 3);
        ctx.fill();
        ecrire(`${lib} ${s.part} %`, xc - larg / 2 + tl * 1.05, y + tl * 1.2, tl * 0.85, 800, texte, larg - tl, 'left', POLICE);
      };
      accolade(bilan.semaine1);
      accolade(bilan.semaine2);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(ctx, { cases, pastille: 'RÉGIMES', temperature: [0, 184, 148], sansJours: true, deuxLignes: true, graphe: (o) => graphe(o, bloc) }, mise, hab, textes, ratio, instant);
  };
}
