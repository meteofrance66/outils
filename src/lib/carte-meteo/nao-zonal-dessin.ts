/**
 * Affiche « NAO et flux zonal » : l'indice NAO (observé, puis prévu avec l'éventail des membres) et le vent d'ouest en altitude sur
 * un même graphique, deux axes aux zéros alignés. Animée, les courbes se tracent de gauche à droite.
 */
import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type Outils, type TextesFiche } from './affiche-fiche';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { casesNao, signe, type DonneesNao } from './nao-zonal';

type Bloc = { x: number; y: number; w: number; h: number };
const POLICE = "'Inter Meteo', Inter, sans-serif";
const NAO = '#1f4fd1';
const VENT = '#f07f1a';
export const DUREE_NAO = 7;
const MOIS_COURTS = 'janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.'.split(' ');
const dateCourte = (j: string) => `${Number(j.slice(8, 10)) === 1 ? '1er' : Number(j.slice(8, 10))} ${MOIS_COURTS[Number(j.slice(5, 7)) - 1]}`;

export function dessinateurNao(d: DonneesNao) {
  const cases = casesNao(d);
  const jours = d.jours;
  const n = jours.length;
  const valeursNao = jours.flatMap((j) => [j.obs, j.bas, j.haut, j.moyenne]).filter((v): v is number => v != null);
  const naoMax = Math.max(2, Math.ceil(Math.max(...valeursNao.map(Math.abs)) * 2 + 0.2) / 2);
  const valeursVent = jours.map((j) => j.zonal).filter((v): v is number => v != null);
  const ventMax = Math.max(40, Math.ceil((Math.max(...valeursVent.map(Math.abs), 0) * 1.08) / 20) * 20);
  const iAujourdhui = jours.findIndex((j) => j.jour > d.aujourdhui);
  // Une source en panne : sa courbe, sa légende et son axe ne sont pas montrés.
  const [avecNao, avecVent] = [valeursNao.length > 0, valeursVent.length > 0];

  const graphe = (o: Outils, g: Bloc) => {
    const { ctx, t, sombre, ecrire } = o;
    const fixe = !Number.isFinite(t);
    const texte = sombre ? '#e6ecf5' : '#1d2433';
    const doux = sombre ? '#9fb0cf' : '#5b6577';
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 14);
    ctx.fillStyle = sombre ? '#142340' : '#ffffff';
    ctx.fill();
    ctx.clip();

    const tl = Math.max(12, g.w / 50);
    // Légende en haut.
    const yl = g.y + tl * 1.9;
    const legende = ([[NAO, 'Indice NAO (gauche)', avecNao], [VENT, 'Vent d’ouest à 5 500 m (droite)', avecVent]] as const).filter(([, , oui]) => oui);
    let xl = g.x + tl * 1.4;
    for (const [c, lib] of legende) {
      ctx.fillStyle = c;
      ctx.fillRect(xl, yl - tl * 0.45, tl * 1.6, tl * 0.32);
      ecrire(lib, xl + tl * 2, yl, tl, 700, texte, g.w * 0.45, 'left', POLICE);
      ctx.font = `700 ${tl}px ${POLICE}`;
      xl += tl * 2 + ctx.measureText(lib).width + tl * 1.6;
    }

    const p = { x: g.x + tl * 3.2, y: g.y + tl * 3.4, w: g.w - tl * 7, h: g.h - tl * 6.2 };
    const X = (i: number) => p.x + (n <= 1 ? 0 : (i / (n - 1)) * p.w);
    const Y = (v: number) => p.y + p.h / 2 - (v / naoMax) * (p.h / 2);
    const Yv = (v: number) => Y((v / ventMax) * naoMax);

    // Moitiés : NAO+ (flux d'ouest) et NAO− (blocage).
    ctx.fillStyle = sombre ? 'rgba(80,140,255,0.08)' : 'rgba(31,79,209,0.05)';
    ctx.fillRect(p.x, p.y, p.w, p.h / 2);
    ctx.fillStyle = sombre ? 'rgba(120,200,255,0.05)' : 'rgba(0,150,200,0.04)';
    ctx.fillRect(p.x, p.y + p.h / 2, p.w, p.h / 2);
    ecrire('NAO+ : flux d’ouest, doux et perturbé', p.x + tl * 0.6, p.y + tl * 1.3, tl * 0.9, 700, doux, p.w * 0.6, 'left', POLICE);
    ecrire('NAO− : blocage, froid possible', p.x + tl * 0.6, p.y + p.h - tl * 0.6, tl * 0.9, 700, doux, p.w * 0.6, 'left', POLICE);

    // Prévision : fond grisé.
    if (iAujourdhui > 0) {
      const xa = (X(iAujourdhui - 1) + X(iAujourdhui)) / 2;
      ctx.fillStyle = sombre ? 'rgba(255,255,255,0.05)' : 'rgba(20,30,50,0.05)';
      ctx.fillRect(xa, p.y, p.x + p.w - xa, p.h);
      ctx.strokeStyle = doux;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(xa, p.y);
      ctx.lineTo(xa, p.y + p.h);
      ctx.stroke();
      ctx.setLineDash([]);
      ecrire('PRÉVISION', xa + tl * 0.5, p.y + tl * 2.6, tl * 0.85, 800, doux, p.w * 0.3, 'left', POLICE);
    }

    // Grille et axes.
    ctx.lineWidth = 1;
    for (let v = -naoMax; v <= naoMax + 1e-9; v += naoMax / 2) {
      ctx.strokeStyle = v === 0 ? (sombre ? 'rgba(255,255,255,0.55)' : 'rgba(20,30,50,0.55)') : sombre ? 'rgba(255,255,255,0.1)' : 'rgba(20,30,50,0.1)';
      ctx.lineWidth = v === 0 ? 1.6 : 1;
      ctx.beginPath();
      ctx.moveTo(p.x, Y(v));
      ctx.lineTo(p.x + p.w, Y(v));
      ctx.stroke();
      const lib = v === 0 ? '0' : `${v > 0 ? '+' : '−'}${String(Math.abs(v)).replace('.', ',')}`;
      if (avecNao) ecrire(lib, p.x - tl * 0.5, Y(v) + tl * 0.35, tl * 0.9, 800, NAO, tl * 3, 'right', POLICE);
      const kmh = Math.round((v / naoMax) * ventMax);
      if (avecVent) ecrire(String(kmh).replace('-', '−'), p.x + p.w + tl * 0.5, Y(v) + tl * 0.35, tl * 0.9, 800, VENT, tl * 3, 'left', POLICE);
    }
    if (avecVent) ecrire('km/h', p.x + p.w + tl * 0.5, p.y - tl * 0.6, tl * 0.8, 700, VENT, tl * 3, 'left', POLICE);

    // Dates.
    const pasDate = n > 40 ? 7 : 5;
    jours.forEach((j, i) => {
      if (i % pasDate !== 0 && i !== n - 1) return;
      if (i === n - 1 && i % pasDate !== 0 && i % pasDate < pasDate / 2) return;
      ctx.fillStyle = doux;
      ctx.fillRect(X(i) - 0.5, p.y + p.h, 1, tl * 0.4);
      ecrire(dateCourte(j.jour), X(i), p.y + p.h + tl * 1.5, tl * 0.85, 700, doux, tl * 6, 'center', POLICE);
    });

    // Les courbes se tracent de gauche à droite.
    const part = fixe ? 1 : avance(t, 0.4, 3.6);
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x - 4, p.y - tl, p.w * part + 8, p.h + 2 * tl);
    ctx.clip();
    // Éventail des membres GEFS (10 % à 90 %).
    const ev = jours.map((j, i) => [i, j] as const).filter(([, j]) => j.bas != null && j.haut != null);
    if (ev.length > 1) {
      ctx.beginPath();
      ev.forEach(([i, j], k) => (k ? ctx.lineTo(X(i), Y(j.haut!)) : ctx.moveTo(X(i), Y(j.haut!))));
      [...ev].reverse().forEach(([i, j]) => ctx.lineTo(X(i), Y(j.bas!)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(31,79,209,0.16)';
      ctx.fill();
    }
    const trace = (pts: [number, number][], couleur: string, largeur: number, tirets: boolean) => {
      if (pts.length < 2) return;
      ctx.beginPath();
      pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.strokeStyle = couleur;
      ctx.lineWidth = largeur;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.setLineDash(tirets ? [largeur * 2.2, largeur * 1.6] : []);
      ctx.stroke();
      ctx.setLineDash([]);
    };
    const lw = Math.max(3, g.w / 190);
    // Vent : analysé en trait plein, prévu en tirets.
    const vent = jours.map((j, i) => [i, j] as const).filter(([, j]) => j.zonal != null);
    trace(vent.filter(([, j]) => !j.zonalPrevu).map(([i, j]) => [X(i), Yv(j.zonal!)]), VENT, lw, false);
    const ventPrevu = vent.filter(([, j]) => j.zonalPrevu);
    const raccord = vent.filter(([, j]) => !j.zonalPrevu).slice(-1);
    trace([...raccord, ...ventPrevu].map(([i, j]) => [X(i), Yv(j.zonal!)]), VENT, lw, true);
    // NAO : observée en trait plein, moyenne prévue en tirets (raccordée à la dernière observation).
    const obs = jours.map((j, i) => [i, j] as const).filter(([, j]) => j.obs != null);
    trace(obs.map(([i, j]) => [X(i), Y(j.obs!)]), NAO, lw * 1.25, false);
    const prevue = jours.map((j, i) => [i, j] as const).filter(([, j]) => j.moyenne != null && j.obs == null);
    trace([...obs.slice(-1).map(([i, j]) => [X(i), Y(j.obs!)] as [number, number]), ...prevue.map(([i, j]) => [X(i), Y(j.moyenne!)] as [number, number])], NAO, lw * 1.25, true);
    ctx.restore();

    // Valeur de fin de chaque courbe.
    if (part >= 1) {
      const a = fixe ? 1 : avance(t, 4.1, 0.5);
      ctx.globalAlpha = a;
      const derNao = [...jours].reverse().find((j) => j.moyenne != null || j.obs != null);
      const iN = derNao ? jours.indexOf(derNao) : -1;
      if (derNao) {
        const v = derNao.obs ?? derNao.moyenne!;
        const lib = signe(v).replace('-', '−');
        ctx.font = `900 ${tl * 1.1}px ${POLICE}`;
        const w = ctx.measureText(lib).width + tl;
        ctx.fillStyle = NAO;
        ctx.beginPath();
        ctx.roundRect(X(iN) - w - tl * 0.4, Y(v) - tl * 0.85, w, tl * 1.5, tl * 0.5);
        ctx.fill();
        ecrire(lib, X(iN) - w / 2 - tl * 0.4, Y(v) + tl * 0.35, tl * 1.1, 900, '#ffffff', w, 'center', POLICE);
      }
      const derV = vent[vent.length - 1];
      if (derV) {
        const lib = `${Math.round(derV[1].zonal!)} km/h`;
        ctx.font = `900 ${tl * 1.1}px ${POLICE}`;
        const w = ctx.measureText(lib).width + tl;
        ctx.fillStyle = VENT;
        ctx.beginPath();
        ctx.roundRect(X(derV[0]) - w - tl * 0.4, Yv(derV[1].zonal!) - tl * 0.85, w, tl * 1.5, tl * 0.5);
        ctx.fill();
        ecrire(lib, X(derV[0]) - w / 2 - tl * 0.4, Yv(derV[1].zonal!) + tl * 0.35, tl * 1.1, 900, '#ffffff', w, 'center', POLICE);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(ctx, { cases, pastille: 'NAO', temperature: [31, 79, 209], sansJours: true, deuxLignes: true, graphe: (o) => graphe(o, bloc) }, mise, hab, textes, ratio, instant);
  };
}
