/**
 * Affiche « Vrai ou faux ? » : l'affirmation en grand, deux boutons VRAI et FAUX ; animée, un compte à rebours de 3 secondes puis
 * la réponse (le bon bouton s'allume, l'autre s'efface) avec le chiffre et l'explication. Image fixe : la question, ou la réponse.
 */
import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type Outils, type TextesFiche } from './affiche-fiche';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { casesVraiFaux, type Affirmation, type VraiFaux } from './vrai-faux';

type Bloc = { x: number; y: number; w: number; h: number };
const POLICE = "'Inter Meteo', Inter, sans-serif";
const TITRE = "'Montserrat Meteo', Montserrat, sans-serif";
/** L'affirmation arrive, le compte à rebours (3 s), la réponse, puis elle reste. */
const ARRIVEE = 0.3;
const COMPTE = 1.6;
const REPONSE = COMPTE + 3;
export const DUREE_VRAI_FAUX = REPONSE + 5;
const VERT = '#16a34a';
const ROUGE = '#dc2626';

/** Lignes d'un texte dans une largeur donnée (police déjà réglée sur le contexte). */
function lignes(ctx: CanvasRenderingContext2D, texte: string, largeur: number): string[] {
  const mots = texte.split(' ');
  const out: string[] = [];
  let l = '';
  for (const m of mots) {
    const essai = l ? `${l} ${m}` : m;
    if (ctx.measureText(essai).width > largeur && l) {
      out.push(l);
      l = m;
    } else l = essai;
  }
  if (l) out.push(l);
  return out;
}
/** La plus grande taille (px) où le texte tient en `maxLignes` lignes. */
function taillePour(ctx: CanvasRenderingContext2D, texte: string, largeur: number, maxLignes: number, grande: number, petite: number, police: string, graisse: number): number {
  for (let t = grande; t > petite; t -= 2) {
    ctx.font = `${graisse} ${t}px ${police}`;
    if (lignes(ctx, texte, largeur).length <= maxLignes) return t;
  }
  return petite;
}

export function dessinateurVraiFaux(v: VraiFaux, a: Affirmation, reponseFixe: boolean) {
  const casesQ = casesVraiFaux(a, v, false);
  const casesR = casesVraiFaux(a, v, true);

  const graphe = (o: Outils, g: Bloc) => {
    const { ctx, t, sombre, ecrire } = o;
    const fixe = !Number.isFinite(t);
    const montre = fixe ? 1 : avance(t, ARRIVEE, 0.8);
    const revele = fixe ? (reponseFixe ? 1 : 0) : avance(t, REPONSE, 0.6);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 16);
    ctx.clip();
    const fond = ctx.createLinearGradient(g.x, g.y, g.x, g.y + g.h);
    fond.addColorStop(0, sombre ? '#0b1533' : '#13233d');
    fond.addColorStop(1, sombre ? '#1c2f66' : '#24427a');
    ctx.fillStyle = fond;
    ctx.fillRect(g.x, g.y, g.w, g.h);
    // Grand point d'interrogation en filigrane.
    ctx.globalAlpha = 0.07;
    ecrire('?', g.x + g.w * 0.82, g.y + g.h * 0.62, g.h * 0.75, 900, '#ffffff', g.w, 'center', TITRE);
    ctx.globalAlpha = 1;

    const marge = Math.max(24, g.w * 0.06);
    const large = g.w - 2 * marge;
    // L'affirmation, entre guillemets.
    const texte = `« ${a.texte} »`;
    const taille = taillePour(ctx, texte, large, 4, Math.min(54, g.w / 15), 22, TITRE, 900);
    ctx.font = `900 ${taille}px ${TITRE}`;
    const ls = lignes(ctx, texte, large);
    const haut = g.y + g.h * 0.08;
    ctx.globalAlpha = montre;
    ls.forEach((l, i) => ecrire(l, g.x + g.w / 2, haut + taille * (i + 1) * 1.12 + (1 - montre) * 20, taille, 900, '#ffffff', large, 'center', TITRE));
    ctx.globalAlpha = 1;
    const basTexte = haut + taille * ls.length * 1.12 + taille * 0.6;

    // Les deux boutons.
    const bh = Math.min(96, g.h * 0.14);
    const bw = Math.min(300, (large - 24) / 2);
    const by = basTexte + 10;
    const boutons: [string, boolean, number][] = [['VRAI', true, g.x + g.w / 2 - bw - 12], ['FAUX', false, g.x + g.w / 2 + 12]];
    for (const [nom, valeur, bx] of boutons) {
      const bon = valeur === a.vrai;
      const echelle = 1 + (bon ? 0.12 : -0.08) * revele;
      const alpha = montre * (bon ? 1 : 1 - 0.65 * revele);
      const cx = bx + bw / 2;
      const cy = by + bh / 2;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.scale(echelle, echelle);
      if (bon && revele > 0) {
        ctx.shadowColor = valeur ? VERT : ROUGE;
        ctx.shadowBlur = 30 * revele;
      }
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
      ctx.fillStyle = valeur ? VERT : ROUGE;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 4;
      ctx.strokeStyle = bon && revele > 0.5 ? '#ffffff' : 'rgba(255,255,255,0.35)';
      ctx.stroke();
      ecrire(`${bon && revele > 0.5 ? (valeur ? '✓ ' : '✗ ') : ''}${nom}`, 0, bh * 0.17, bh * 0.46, 900, '#ffffff', bw - 20, 'center', TITRE);
      ctx.restore();
    }

    const bas = by + bh + 26;
    // Compte à rebours, sous les boutons, jusqu'à la réponse.
    if (!fixe && t >= COMPTE && t < REPONSE) {
      const reste = REPONSE - t;
      const n = Math.ceil(reste);
      const part = reste - Math.floor(reste);
      const r = Math.min(56, (g.y + g.h - bas) / 3);
      const cx = g.x + g.w / 2;
      const cy = bas + r + 10;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * part);
      ctx.strokeStyle = '#f4c430';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.stroke();
      ecrire(String(n), cx, cy + r * 0.36, r * 1.05, 900, '#ffffff', r * 2, 'center', TITRE);
    } else if (fixe && !reponseFixe) {
      ecrire('Votre réponse en commentaire !', g.x + g.w / 2, bas + 40, Math.min(30, g.w / 26), 800, '#f4c430', large, 'center', POLICE);
    }

    // La réponse : le chiffre et l'explication.
    if (revele > 0) {
      ctx.globalAlpha = revele;
      const place = g.y + g.h - bas - 16;
      const tc = Math.min(64, place * 0.34);
      ecrire(a.chiffre, g.x + g.w / 2, bas + tc, tc, 900, '#f4c430', large, 'center', TITRE);
      ecrire(a.legende, g.x + g.w / 2, bas + tc + tc * 0.5, Math.max(14, tc * 0.3), 700, '#cfd9ef', large, 'center', POLICE);
      const te = taillePour(ctx, a.explication, large, 3, Math.min(28, g.w / 30), 14, POLICE, 700);
      ctx.font = `700 ${te}px ${POLICE}`;
      const le = lignes(ctx, a.explication, large);
      const y0 = bas + tc + tc * 0.5 + te * 1.8;
      le.forEach((l, i) => ecrire(l, g.x + g.w / 2, y0 + i * te * 1.3, te, 700, '#ffffff', large, 'center', POLICE));
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    const reponse = !Number.isFinite(instant) && reponseFixe;
    dessinerCadre(ctx, { cases: reponse ? casesR : casesQ, pastille: 'QUIZ', temperature: [31, 102, 184], sansJours: true, deuxLignes: true, graphe: (o) => graphe(o, bloc) }, mise, hab, textes, ratio, instant);
  };
}
