import { avance, type TextesFiche } from './affiche-fiche';
import type { Habillage, Mise } from './affiche-style';
import { heureLocale, NIVEAUX_VIGILANCE, type AfficheVigilance } from './vigilance-officielle';

/** Affiche d'alerte du 66 : la couleur officielle en grand, les heures, la frise du bulletin et trois conseils. */
const COULEURS = ['', '#4fa86b', '#ffe03d', '#ff9d1c', '#d3182a'];
const NUIT = '#10263b', CREME = '#fff6e6';
const TITRE = `'Montserrat Meteo', sans-serif`, TEXTE = `'Inter Meteo', sans-serif`;
interface Boite { x: number; y: number; w: number; h: number }
/** `a` : partie en couleur ; `b` : partie sombre avec la frise et les conseils ; `haut` et `bas` : marges. */
const PLANS: Record<'4x5' | '16x9' | '9x16', { a: Boite; b: Boite; haut: number; bas: number; m: number; conseil: number }> = {
  '4x5': { a: { x: 0, y: 0, w: 800, h: 560 }, b: { x: 0, y: 560, w: 800, h: 440 }, haut: 30, bas: 24, m: 44, conseil: 31 },
  '16x9': { a: { x: 0, y: 0, w: 640, h: 720 }, b: { x: 640, y: 0, w: 640, h: 720 }, haut: 34, bas: 30, m: 40, conseil: 28 },
  '9x16': { a: { x: 0, y: 0, w: 720, h: 690 }, b: { x: 0, y: 690, w: 720, h: 590 }, haut: 96, bas: 116, m: 36, conseil: 30 },
};

export function dessinateurVigilance(v: AfficheVigilance) {
  return (ctx: CanvasRenderingContext2D, mise: Mise, _hab: Habillage, textes: TextesFiche, ratio: number, t = Infinity): void => {
    const P = PLANS[mise.id === 'print' ? '4x5' : mise.id];
    const { a: A, b: B, m } = P;
    const large = mise.id === '16x9';
    const fond = COULEURS[v.niveau];
    const encre = v.niveau === 4 ? CREME : NUIT;
    const temps = Number.isFinite(t) ? t : 3;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'alphabetic';
    const ecrire = (s: string, x: number, y: number, taille: number, couleur: string, o: { g?: number; max?: number; al?: CanvasTextAlign; p?: string } = {}) => {
      const { g = 700, max = Infinity, al = 'left', p = TEXTE } = o;
      ctx.textAlign = al;
      ctx.font = `${g} ${taille}px ${p}`;
      const w = ctx.measureText(s).width;
      if (w > max) ctx.font = `${g} ${(taille * max) / w}px ${p}`;
      ctx.fillStyle = couleur;
      ctx.fillText(s, x, y);
      return Math.min(w, max);
    };
    const entrer = (debut: number, dessin: () => void) => {
      const k = avance(t, debut, 0.5);
      if (k <= 0) return;
      ctx.save();
      ctx.globalAlpha = k;
      ctx.translate((k - 1) * 30, 0);
      dessin();
      ctx.restore();
    };
    ctx.fillStyle = NUIT;
    ctx.fillRect(0, 0, mise.L, mise.H);
    ctx.fillStyle = fond;
    ctx.fillRect(A.x, A.y, A.w, A.h);

    // Signature et heure du bulletin.
    const x = A.x + m, w = A.w - 2 * m;
    let y = P.haut + 22;
    ecrire('MÉTÉO PAYS CATALAN', x, y, 22, encre, { g: 900, p: TITRE, max: w * 0.46 });
    ecrire(v.bulletin, x + w, y, 17, encre, { g: 700, al: 'right', max: w * 0.5 });
    y += 14;
    ctx.fillStyle = encre;
    ctx.fillRect(x, y, w, 3);
    y += 58;
    ecrire(`VIGILANCE ${NIVEAUX_VIGILANCE[v.niveau].toLocaleUpperCase('fr-FR')}`, x, y, 50, encre, { g: 900, p: TITRE, max: w });
    // Le phénomène, aussi grand que la largeur le permet.
    ctx.font = `900 100px ${TITRE}`;
    const titre = textes.titre.replace(/\n/g, ' ') || ' ';
    const taille = Math.min(122, (100 * w) / Math.max(1, ctx.measureText(titre).width));
    y += taille * 0.98;
    ecrire(titre, x, y, taille, encre, { g: 900, p: TITRE, max: w });
    ctx.font = `800 29px ${TEXTE}`;
    const l: string[] = [];
    for (const mot of textes.sous.split(/ +/)) {
      const essai = l.length ? `${l[l.length - 1]} ${mot}` : mot;
      if (l.length && ctx.measureText(essai).width <= w) l[l.length - 1] = essai;
      else l.push(mot);
    }
    y += 18;
    l.forEach((s) => { y += 37; ecrire(s, x, y, 29, encre, { g: 800, max: w }); });

    // Le massif, et le temps qu'il fait au-dessus.
    const base = A.y + A.h;
    const hm = Math.min(large ? 220 : 170, Math.max(90, base - y - 40));
    const ciel = { y0: y + 26, y1: base - hm * 0.35 };
    ctx.save();
    ctx.beginPath();
    ctx.rect(A.x, ciel.y0 - 8, A.w, base - ciel.y0 + 8);
    ctx.clip();
    ctx.strokeStyle = encre;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.85;
    const hc = Math.max(30, ciel.y1 - ciel.y0);
    if (v.dessin === 'vent') {
      ctx.lineWidth = 6;
      for (let i = 0; i < 6; i++) {
        const long = A.w * (0.22 + ((i * 3) % 4) * 0.07);
        const px = A.x + ((i * 0.37 * A.w + temps * (70 + i * 14)) % (A.w + long)) - long * 0.7;
        const py = ciel.y0 + 34 + (((i * 5) % 6) / 6) * hc;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + long, py);
        ctx.arc(px + long, py - 15, 15, Math.PI / 2, -Math.PI * 0.85, true);
        ctx.stroke();
      }
    } else if (v.dessin === 'pluie') {
      ctx.lineWidth = 5;
      for (let i = 0; i < 60; i++) {
        // Nombre d'or : gouttes bien réparties, sans rayures.
        const px = A.x + ((i * 0.618034) % 1) * (A.w + 40);
        const py = ciel.y0 + (((i * 0.754878) % 1) * (hc + 60) + temps * 210) % (hc + 60) - 20;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - 10, py + 26);
        ctx.stroke();
      }
    } else {
      ctx.lineWidth = 4;
      for (let i = 0; i < 26; i++) {
        const r = 8 + (i * 5) % 8;
        const px = A.x + ((i * 151) % A.w) + Math.sin(temps + i) * 8;
        const py = ciel.y0 + (((i * 97) % 200) / 200 * (hc + 50) + temps * 28) % (hc + 50) - 10;
        for (let k = 0; k < 3; k++) {
          const g = (k * Math.PI) / 3 + 0.3;
          ctx.beginPath();
          ctx.moveTo(px - Math.cos(g) * r, py - Math.sin(g) * r);
          ctx.lineTo(px + Math.cos(g) * r, py + Math.sin(g) * r);
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
    const M = [0, 0.18, 0.08, 0.13, 0.16, 0.16, 0.27, 0.42, 0.37, 0.8, 0.4, 0.98, 0.435, 0.82, 0.49, 0.55, 0.57, 0.24, 0.65, 0.12, 0.74, 0.16, 0.83, 0.08, 1, 0.04];
    ctx.beginPath();
    ctx.moveTo(A.x, base + 1);
    for (let i = 0; i < M.length; i += 2) ctx.lineTo(A.x + M[i] * A.w, base - M[i + 1] * hm);
    ctx.lineTo(A.x + A.w, base + 1);
    ctx.fillStyle = NUIT;
    ctx.fill();
    // Sommet enneigé.
    const s = (u: number, k: number) => [A.x + u * A.w, base - k * hm] as const;
    ctx.beginPath();
    [s(0.4, 0.98), s(0.37, 0.8), s(0.352, 0.73), s(0.375, 0.7), s(0.392, 0.62), s(0.412, 0.72), s(0.43, 0.64), s(0.447, 0.75), s(0.435, 0.82)].forEach(([u, k], i) => (i ? ctx.lineTo(u, k) : ctx.moveTo(u, k)));
    ctx.fillStyle = CREME;
    ctx.fill();
    ctx.restore();

    // Frise : la couleur officielle, heure par heure, jusqu'à la fin du bulletin.
    const bx = B.x + m, bw = B.w - 2 * m;
    const [d, f] = [Date.parse(v.debut), Date.parse(v.fin)];
    const place = (q: number) => bx + (bw * (q - d)) / Math.max(1, f - d);
    const yf = B.y + (large ? 74 : 42);
    const hf = 36;
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, yf, bw * avance(t, 0.8, 1.4), hf);
    ctx.clip();
    for (const c of v.creneaux) {
      const [u, z] = [place(Date.parse(c.de)), place(Date.parse(c.a))];
      ctx.fillStyle = COULEURS[c.niveau];
      ctx.fillRect(u, yf, Math.max(3, z - u), hf);
      if (z - u > 72) ecrire(NIVEAUX_VIGILANCE[c.niveau], (u + z) / 2, yf + 24, 17, c.niveau === 4 ? CREME : NUIT, { g: 800, al: 'center' });
    }
    ctx.restore();
    // Un repère toutes les six heures ; le nom du jour à chaque minuit.
    let dernier = -99, nomme = bx;
    const premier = heureLocale(d);
    const nomJour = (q: { semaine: string }) => q.semaine.charAt(0).toUpperCase() + q.semaine.slice(1);
    let minuit = Infinity;
    for (let q = Math.ceil(d / 3_600_000) * 3_600_000; q <= f; q += 3_600_000) {
      const h = heureLocale(q);
      if (h.min || h.h % 6) continue;
      const px = place(q);
      ctx.fillStyle = CREME;
      ctx.fillRect(px - 1, yf + hf, 2.5, 8);
      if (!h.h) ctx.fillRect(px - 1, yf - 26, 2.5, 26);
      if (!h.h) {
        minuit = Math.min(minuit, px);
        if (q < f && bx + bw - px > 90) { ecrire(nomJour(h), px + 7, yf - 11, 20, CREME, { g: 800 }); nomme = px; }
      }
      if (px - dernier > 58 && px > bx + 14 && px < bx + bw - 22) { ecrire(h.heure, px, yf + hf + 28, 17, CREME, { g: 600, al: 'center' }); dernier = px; }
    }
    if (minuit - bx > 110 || nomme === bx) ecrire(nomJour(premier), bx, yf - 11, 20, CREME, { g: 800 });

    // Trois conseils, les autres dangers, puis où suivre la suite.
    const pied = mise.H - P.bas;
    let yc = yf + hf + (large ? 104 : 84);
    const espace = Math.min(large ? 92 : 62, (pied - 78 - (v.aussi ? 40 : 0) - yc) / 2.4);
    v.conseils.forEach((c, i) => entrer(1.4 + i * 0.4, () => {
      ctx.fillStyle = v.niveau === 4 ? '#ff6b73' : fond;
      ctx.beginPath();
      ctx.arc(bx + 9, yc + i * espace - P.conseil * 0.34, 8, 0, 7);
      ctx.fill();
      ecrire(c, bx + 32, yc + i * espace, P.conseil, CREME, { g: 700, max: bw - 32 });
    }));
    yc += 2 * espace;
    if (v.aussi) entrer(2.8, () => { ecrire(`Aussi en vigilance : ${v.aussi}`, bx, yc + Math.min(52, espace), 22, CREME, { g: 700, max: bw }); });
    ecrire('Suivez l’évolution : vigilance.meteofrance.fr. Urgence : 112', bx, pied - 26, 24, CREME, { g: 800, max: bw });
    ecrire(textes.source, bx, pied, 15, CREME, { g: 500, max: bw });
  };
}
