/**
 * Affiche « Pleine Lune » : ciel de nuit étoilé, la Lune (à sa taille apparente : 13 % d'écart entre la plus proche et la plus
 * lointaine), la date et son nom ; dessous, l'heure de son lever dans les villes de la zone et le ciel prévu. Animée, la Lune se lève
 * orangée puis blanchit, et les villes arrivent une à une.
 */
import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type Outils, type TextesFiche } from './affiche-fiche';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { casesPleineLune, cielLune, type PleineLune } from './pleine-lune';

type Bloc = { x: number; y: number; w: number; h: number };
const POLICE = "'Inter Meteo', Inter, sans-serif";
const TITRE = "'Montserrat Meteo', Montserrat, sans-serif";
const JAUNE = '#ffd27a';
const LEVER = 0.2;
const VILLES = 1.6;
export const DUREE_PLEINE_LUNE = 8;

/** Étoiles fixes (tirage déterministe) : position relative, taille, phase du scintillement. */
const ETOILES = (() => {
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: 90 }, () => ({ x: r(), y: r() * r(), t: 0.6 + r() * 1.6, p: r() * 6.28 }));
})();

function dessinerLune(ctx: CanvasRenderingContext2D, image: HTMLImageElement | null, cx: number, cy: number, d: number, chaud: number, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  // Halo.
  const halo = ctx.createRadialGradient(cx, cy, d * 0.45, cx, cy, d * 1.05);
  halo.addColorStop(0, `rgba(223,233,255,${0.35 * (1 - chaud * 0.4)})`);
  halo.addColorStop(1, 'rgba(223,233,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(cx - d * 1.1, cy - d * 1.1, d * 2.2, d * 2.2);
  ctx.beginPath();
  ctx.arc(cx, cy, d / 2, 0, Math.PI * 2);
  ctx.clip();
  if (image?.complete && image.naturalWidth) {
    ctx.translate(cx, cy);
    ctx.rotate(-Math.PI / 4);
    const c = d * 1.015;
    ctx.drawImage(image, -c / 2, -c / 2, c, c);
  } else {
    ctx.fillStyle = '#e8e6df';
    ctx.fillRect(cx - d / 2, cy - d / 2, d, d);
  }
  ctx.restore();
  if (chaud > 0) {
    // Près de l'horizon, la Lune est orangée.
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(cx, cy, d / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgba(255,${Math.round(150 + 60 * (1 - chaud))},${Math.round(80 + 100 * (1 - chaud))},1)`;
    ctx.globalAlpha = alpha * chaud;
    ctx.fillRect(cx - d / 2, cy - d / 2, d, d);
    ctx.restore();
  }
}

export function dessinateurPleineLune(l: PleineLune, image: HTMLImageElement | null) {
  const cases = casesPleineLune(l);
  const soir = new Date(`${l.soir}T12:00:00Z`);
  const [jourSemaine, ...reste] = l.soirTexte.split(' ');
  const dateTexte = `${reste.join(' ')}`;

  const graphe = (o: Outils, g: Bloc) => {
    const { ctx, t, ecrire } = o;
    const fixe = !Number.isFinite(t);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 16);
    ctx.clip();
    const fond = ctx.createLinearGradient(g.x, g.y, g.x, g.y + g.h);
    fond.addColorStop(0, '#071226');
    fond.addColorStop(0.55, '#16315a');
    fond.addColorStop(1, '#1f3d6b');
    ctx.fillStyle = fond;
    ctx.fillRect(g.x, g.y, g.w, g.h);
    for (const e of ETOILES) {
      const a = fixe ? 0.7 : 0.45 + 0.35 * Math.sin(t * 2.2 * e.t + e.p);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(g.x + e.x * g.w, g.y + e.y * g.h * 0.55, e.t * Math.max(1, g.w / 900), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const m = Math.max(24, g.w * 0.055);
    // La Lune, en haut à droite, à sa taille apparente.
    const d = Math.min(g.w * 0.42, g.h * 0.42) * Math.min(1, 357_000 / l.km);
    const cx = g.x + g.w - m - Math.min(g.w * 0.42, g.h * 0.42) / 2;
    const cyFin = g.y + m * 0.8 + Math.min(g.w * 0.42, g.h * 0.42) / 2;
    const monte = fixe ? 1 : avance(t, LEVER, 2.4);
    const cy = cyFin + (1 - monte) * g.h * 0.22;
    dessinerLune(ctx, image, cx, cy, d, fixe ? 0 : 1 - avance(t, LEVER + 0.8, 2.6), fixe ? 1 : Math.min(1, (t - LEVER) / 0.5 + 0.05));

    // La date et le nom, à gauche.
    const apparait = fixe ? 1 : avance(t, 0.5, 0.8);
    const largeTexte = cx - Math.min(g.w * 0.42, g.h * 0.42) / 2 - g.x - m * 1.4;
    const tDate = Math.min(g.h * 0.085, g.w / 11);
    ctx.globalAlpha = apparait;
    let y = g.y + m + tDate * 0.6;
    ecrire(jourSemaine.replace(/^./, (c) => c.toUpperCase()), g.x + m, y, tDate * 0.62, 700, '#cfd9ef', largeTexte, 'left', POLICE);
    y += tDate * 1.08;
    ecrire(dateTexte, g.x + m, y, tDate, 900, '#ffffff', largeTexte, 'left', TITRE);
    y += tDate * 0.9;
    ecrire(String(soir.getUTCFullYear()), g.x + m, y, tDate * 0.62, 700, '#cfd9ef', largeTexte, 'left', POLICE);
    y += tDate * 1.2;
    ecrire(l.nom, g.x + m, y, tDate * 0.72, 800, JAUNE, largeTexte, 'left', TITRE);
    ctx.globalAlpha = 1;

    // Les villes : l'heure du lever et le ciel prévu.
    const haut = Math.max(y + tDate * 0.9, cyFin + Math.min(g.w * 0.42, g.h * 0.42) / 2 + m * 0.5);
    const bas = g.y + g.h - m * 0.8;
    const n = l.villes.length;
    const entete = Math.min(30, g.w / 34);
    const arrivee = (k: number) => (fixe ? 1 : avance(t, VILLES + k * 0.12, 0.5));
    ctx.globalAlpha = fixe ? 1 : avance(t, VILLES - 0.3, 0.5);
    ecrire(n > 1 ? 'Heure de son lever, si l’horizon est dégagé' : 'Elle se lève à', g.x + m, haut + entete, entete, 700, '#cfd9ef', g.w - 2 * m, 'left', POLICE);
    if (l.meteo && n > 1) ecrire('ciel prévu', g.x + g.w - m, haut + entete, entete * 0.8, 600, '#8fa3c7', g.w * 0.3, 'right', POLICE);
    ctx.globalAlpha = 1;
    const y0 = haut + entete * 1.7;
    if (n === 1) {
      // Une seule ville : l'heure en très grand.
      const v = l.villes[0];
      const a = arrivee(0);
      const tg = Math.min((bas - y0) * 0.62, g.w / 4.2);
      ctx.globalAlpha = a;
      ecrire(v.heure, g.x + m - tg * 0.04, y0 + tg * 0.86, tg, 900, JAUNE, g.w - 2 * m, 'left', TITRE);
      const tl = Math.min(tg * 0.2, g.w / 26);
      ecrire(`à ${v.nom}, vers ${v.direction}`, g.x + m, y0 + tg * 0.86 + tl * 1.6, tl, 700, '#ffffff', g.w - 2 * m, 'left', POLICE);
      const c = cielLune(v.nuages);
      if (c) ecrire(`Ciel prévu : ${c.mot.toLowerCase()}`, g.x + m, y0 + tg * 0.86 + tl * 3, tl, 800, c.couleur, g.w - 2 * m, 'left', POLICE);
      ctx.globalAlpha = 1;
    } else {
      const cols = n > 5 ? 2 : 1;
      const lignes = Math.ceil(n / cols);
      const ecart = m * 0.8;
      const cw = (g.w - 2 * m - ecart * (cols - 1)) / cols;
      const rh = Math.min((bas - y0) / lignes, g.h * 0.11);
      const tl = rh * 0.46;
      l.villes.forEach((v, k) => {
        const col = Math.floor(k / lignes);
        const lig = k % lignes;
        const x = g.x + m + col * (cw + ecart);
        const yl = y0 + lig * rh;
        const a = arrivee(k);
        ctx.globalAlpha = a;
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.fillRect(x, yl, cw, Math.max(1, rh * 0.03));
        const base = yl + rh * 0.5 + tl * 0.36 + (1 - a) * 10;
        const c = cielLune(v.nuages);
        const xHeure = c ? x + cw * (cols > 1 ? 0.6 : 0.62) : x + cw;
        ecrire(v.nom, x, base, tl, 600, '#ffffff', xHeure - x - tl * 3.2, 'left', POLICE);
        ecrire(v.heure, xHeure, base, tl * 1.05, 900, JAUNE, tl * 3.4, 'right', TITRE);
        if (c) ecrire(c.mot, x + cw, base, tl * 0.78, 700, c.couleur, cw - (xHeure - x) - tl * 0.5, 'right', POLICE);
      });
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(ctx, { cases, pastille: 'LUNE', temperature: [31, 102, 184], sansJours: true, deuxLignes: true, graphe: (o) => graphe(o, bloc) }, mise, hab, textes, ratio, instant);
  };
}
