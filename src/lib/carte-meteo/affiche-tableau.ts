import { contraste } from './affiche-controle';
import { avance, encreSur, type Bloc, type TextesFiche } from './affiche-fiche';
import type { Habillage, IdFormat, Mise } from './affiche-style';
import { degPalmares, quandPalmares, type LignePalmares, type SensPalmares } from './palmares';
import { deg, ecartTexte, jourCourt2J, type Ligne2J } from './deux-jours';
import { rvbTemperature } from './palette-affiche';

/** Affiches en tableau (palmarès des températures, deux journées comparées) : en-tête, lignes qui arrivent l'une après l'autre, source en pied. */
const POLICE = `'Inter Meteo', Inter, sans-serif`;
const TITRE = `'Montserrat Meteo', 'Inter Meteo', sans-serif`;
const OR = '#FFC72C', ROUGE = '#C1121F', HAUSSE = '#D23C2A', BAISSE = '#1F66B8';
type Ctx = CanvasRenderingContext2D;
interface Cadre { x: number; y: number; w: number; bas: number; titre: number; sous: number }
const CADRES: Record<Exclude<IdFormat, 'print'>, Cadre> = {
  '4x5': { x: 44, y: 28, w: 712, bas: 18, titre: 42, sous: 19 },
  '16x9': { x: 44, y: 26, w: 1192, bas: 18, titre: 40, sous: 19 },
  '9x16': { x: 36, y: 92, w: 648, bas: 112, titre: 42, sous: 20 },
};
interface Outils2 { ctx: Ctx; t: number; hab: Habillage; carte: string; bord: string; ecrire: (s: string, x: number, y: number, taille: number, graisse: number, couleur: string, max?: number, a?: CanvasTextAlign, police?: string) => number; boite: (b: Bloc, fond: string | CanvasGradient, trait?: string | null, r?: number) => void }

/** Fond, marque, pastille, titre, sous-titre et source ; rend la place laissée au tableau. */
function entete(ctx: Ctx, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, t: number, pastille: string): { o: Outils2; zone: Bloc } {
  const c = CADRES[mise.id === 'print' ? '4x5' : mise.id];
  const { L, H } = mise;
  const sombre = hab.id === 'marine';
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.globalAlpha = 1;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = hab.mer;
  ctx.fillRect(0, 0, L, H);
  if (textes.fond) ctx.drawImage(textes.fond, 0, 0, L, H);
  const ecrire: Outils2['ecrire'] = (s, x, y, taille, graisse, couleur, max = Infinity, a = 'left', police = POLICE) => {
    ctx.textAlign = a;
    ctx.font = `${graisse} ${taille}px ${police}`;
    const w = ctx.measureText(s).width;
    if (w > max) ctx.font = `${graisse} ${(taille * max) / w}px ${police}`;
    ctx.fillStyle = couleur;
    ctx.fillText(s, x, y);
    return Math.min(w, max);
  };
  const boite: Outils2['boite'] = (b, fond, trait = null, r = 12) => {
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, Math.min(r, b.h / 2));
    ctx.fillStyle = fond;
    ctx.fill();
    if (trait) {
      ctx.strokeStyle = trait;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  };
  const couper = (s: string, max: number) => s.split('\n').flatMap((p) => {
    const l: string[] = [];
    for (const mot of p.split(/ +/)) {
      const essai = l.length ? `${l[l.length - 1]} ${mot}` : mot;
      if (l.length && ctx.measureText(essai).width <= max) l[l.length - 1] = essai;
      else l.push(mot);
    }
    return l;
  });
  // Tailles d'abord, pour poser un voile sous le texte quand le fond est animé.
  const maj = textes.titre.toLocaleUpperCase('fr-FR');
  let taille = c.titre;
  ctx.font = `900 ${taille}px ${TITRE}`;
  let l = couper(maj, c.w);
  while (taille > 22 && (l.length > (mise.id === '16x9' ? Math.max(1, maj.split('\n').length) : 2) || l.some((s) => ctx.measureText(s).width > c.w))) {
    taille -= 1;
    ctx.font = `900 ${taille}px ${TITRE}`;
    l = couper(maj, c.w);
  }
  ctx.font = `600 ${c.sous}px ${POLICE}`;
  const sous = textes.sous ? couper(textes.sous, c.w).slice(0, 2) : [];
  const yTitre = c.y + 50 + taille;
  const bas = yTitre + (l.length - 1) * taille * 1.1 + 12 + sous.length * c.sous * 1.3;
  const voile = (b: Bloc) => {
    if (!textes.fond) return;
    ctx.globalAlpha = sombre ? 0.72 : 0.8;
    boite(b, sombre ? '#0b1533' : '#ffffff', null, 16);
    ctx.globalAlpha = 1;
  };
  voile({ x: c.x - 14, y: c.y - 10, w: c.w + 28, h: bas - c.y + 18 });
  if (textes.logo) ctx.drawImage(textes.logo, c.x, c.y - 4, (textes.logo.naturalWidth / textes.logo.naturalHeight) * 44, 44);
  else {
    const a = ecrire('A', c.x, c.y + 28, 25, 900, '#e00020');
    ecrire('lertes-meteo.com', c.x + a, c.y + 28, 25, 900, hab.signature);
  }
  ctx.font = `800 15px ${POLICE}`;
  const lp = Math.min(ctx.measureText(pastille).width + 32, c.w - 250);
  boite({ x: c.x + c.w - lp, y: c.y + 3, w: lp, h: 34 }, hab.date.fond, hab.date.trait, 17);
  ecrire(pastille, c.x + c.w - lp / 2, c.y + 25.5, 15, 800, hab.date.texte, lp - 16, 'center');
  l.forEach((s, i) => ecrire(s, c.x, yTitre + i * taille * 1.1, taille, 900, hab.titre, c.w, 'left', TITRE));
  sous.forEach((s, i) => ecrire(s, c.x, yTitre + (l.length - 1) * taille * 1.1 + 12 + (i + 0.8) * c.sous * 1.3, c.sous, 600, hab.secondaire, c.w));
  // Source.
  ctx.font = `500 12.5px ${POLICE}`;
  const src = couper(textes.source, c.w).slice(0, 3);
  const ySrc = H - c.bas - src.length * 16;
  voile({ x: c.x - 14, y: ySrc - 8, w: c.w + 28, h: src.length * 16 + 14 });
  src.forEach((s, i) => ecrire(s, c.x, ySrc + 12 + i * 16, 12.5, 500, hab.source, c.w));
  return { o: { ctx, t, hab, carte: sombre ? '#16244a' : '#ffffff', bord: sombre ? 'rgba(255,255,255,0.14)' : hab.date.trait, ecrire, boite }, zone: { x: c.x, y: bas + 12, w: c.w, h: ySrc - 14 - (bas + 12) } };
}

/** Apparition d'une ligne : elle glisse de la gauche. */
function entrer(o: Outils2, debut: number, dessin: () => void) {
  const a = avance(o.t, debut, 0.5);
  if (a <= 0) return;
  o.ctx.save();
  o.ctx.globalAlpha = a;
  o.ctx.translate((a - 1) * 40, 0);
  dessin();
  o.ctx.restore();
}
/** Coupe dorée et ses lauriers. */
function coupe(ctx: Ctx, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(r / 50, r / 50);
  ctx.fillStyle = '#E0A100';
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const a = 0.35 + i * 0.36;
    ctx.save();
    ctx.translate(s * Math.sin(a) * 47, Math.cos(a) * 44);
    ctx.rotate(s * (Math.PI / 2 - a) - s * 0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.6, 10.5, 0, 0, 7);
    ctx.fill();
    ctx.restore();
  }
  const g = ctx.createLinearGradient(-24, 0, 24, 0);
  [['#B87900', 0], ['#FFE27A', 0.35], ['#FFC72C', 0.6], ['#A86B00', 1]].forEach(([c, p]) => g.addColorStop(p as number, c as string));
  ctx.strokeStyle = '#D69A00';
  ctx.lineWidth = 5;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 21, -26);
    ctx.bezierCurveTo(s * 42, -28, s * 36, 0, s * 13, 4);
    ctx.stroke();
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-24, -34);
  ctx.lineTo(24, -34);
  ctx.bezierCurveTo(23, -6, 13, 8, 5, 12);
  ctx.lineTo(5, 22);
  ctx.lineTo(15, 30);
  ctx.lineTo(15, 38);
  ctx.lineTo(-15, 38);
  ctx.lineTo(-15, 30);
  ctx.lineTo(-5, 22);
  ctx.lineTo(-5, 12);
  ctx.bezierCurveTo(-13, 8, -23, -6, -24, -34);
  ctx.fill();
  ctx.restore();
}
const css3 = (c: readonly number[]) => `rgb(${c.map(Math.round).join(',')})`;

export function dessinateurPalmares(lignes: LignePalmares[], hors: LignePalmares | null, sens: SensPalmares, pastille: string) {
  return (ctx: Ctx, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, t = Infinity): void => {
    const { o, zone: Z } = entete(ctx, mise, hab, textes, ratio, t, pastille);
    const large = mise.id === '16x9';
    const [premier, ...suite] = lignes;
    const ecart = 7;
    const col = large ? 2 : 1;
    // La première ligne, sur toute la largeur, est plus haute que les autres ; la mesure du moment ferme le tableau.
    const rangs = Math.ceil(suite.length / col) + (hors ? 1 : 0);
    const h = Math.min(large ? 62 : 74, (Z.h - rangs * ecart - 6) / (rangs + 1.45));
    const h1 = Math.min(h * 1.45, 104);
    const haut = Z.y + Math.max(0, (Z.h - h1 - rangs * (h + ecart)) / 3);
    const lieu = (l: LignePalmares) => `${l.nom} (${l.dep})`;
    const debut = (i: number) => 0.9 + i * Math.min(0.32, 4 / lignes.length);

    entrer(o, 0.3, () => {
      const g = ctx.createLinearGradient(Z.x, 0, Z.x + Z.w, 0);
      (sens === 'x' ? [['#7A0A14', 0], [ROUGE, 0.5], ['#E63946', 1]] : [['#0B2A5B', 0], ['#14539A', 0.5], ['#2B7DD1', 1]]).forEach(([c, p]) => g.addColorStop(p as number, c as string));
      o.boite({ x: Z.x, y: haut, w: Z.w, h: h1 }, g, OR, 18);
      const r = h1 * 0.5;
      coupe(ctx, Z.x + 14 + r, haut + h1 / 2, r * 0.92);
      const x = Z.x + 26 + 2 * r;
      const gros = h1 * 0.56;
      const w = o.ecrire(degPalmares(premier.v), x, haut + h1 / 2 + gros * 0.36, gros, 900, '#FFE27A', Z.w * 0.42, 'left', TITRE);
      const reste = Z.x + Z.w - 20 - (x + w + 20);
      o.ecrire(lieu(premier), x + w + 20, haut + h1 * 0.46, h1 * 0.31, 900, '#fff', reste);
      o.ecrire(quandPalmares(premier), x + w + 20, haut + h1 * 0.78, h1 * 0.21, 600, '#fff', reste);
    });

    // La même encre dans toutes les pastilles du classement quand elle se lit bien partout ; sinon, celle qui convient à chaque couleur.
    const fonds = suite.map((l) => rvbTemperature(l.v));
    const encreCommune = fonds.every((c) => contraste([32, 32, 32], c) >= 4.5) ? '#202020' : fonds.every((c) => contraste([255, 255, 255], c) >= 4) ? '#ffffff' : null;
    const ligne = (l: LignePalmares, b: Bloc, d: number, or: boolean) => entrer(o, d, () => {
      const rvb = rvbTemperature(l.v);
      o.boite(b, or ? OR : o.carte, or ? '#B87900' : o.bord, 12);
      const y = b.y + b.h / 2;
      const encre = or ? '#2A1B00' : hab.id === 'marine' ? '#ffffff' : '#202020';
      const [tv, tt] = [Math.min(30, b.h * 0.55), Math.min(23, b.h * 0.42)];
      o.ecrire(l.rang ? String(l.rang) : '➜', b.x + b.h * 0.42, y + tt * 0.36, tt, 800, or ? encre : hab.secondaire, b.h * 0.6, 'center');
      const lv = tv * 4.5;
      const xv = b.x + b.h * 0.8;
      o.boite({ x: xv, y: b.y + b.h * 0.13, w: lv, h: b.h * 0.74 }, css3(rvb), null, 10);
      o.ecrire(degPalmares(l.v), xv + lv / 2, y + tv * 0.36, tv, 900, (l.rang && encreCommune) || encreSur(rvb), lv - 10, 'center');
      const xt = xv + lv + 16;
      const w = o.ecrire(lieu(l), xt, y + tt * 0.36, tt, 800, encre, (b.x + b.w - 14 - xt) * 0.56);
      o.ecrire(quandPalmares(l), b.x + b.w - 14, y + tt * 0.36, tt * 0.86, 600, or ? encre : hab.secondaire, b.x + b.w - 14 - (xt + w + 12), 'right');
    });
    const parCol = Math.ceil(suite.length / col);
    const lc = (Z.w - (col - 1) * 14) / col;
    suite.forEach((l, i) => ligne(l, { x: Z.x + Math.floor(i / parCol) * (lc + 14), y: haut + h1 + ecart + (i % parCol) * (h + ecart), w: lc, h }, debut(i), !!l.recente));
    if (hors) ligne(hors, { x: Z.x, y: haut + h1 + ecart + parCol * (h + ecart), w: Z.w, h }, debut(suite.length) + 0.3, true);
  };
}

/** Visuel d'une idée de post : quelques lignes « lieu, valeur », ou l'appel à répondre en grand. */
export function dessinateurIdee(lignes: { nom: string; valeur: string; detail?: string }[], appel: string, couleur: string, pastille: string) {
  return (ctx: Ctx, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, t = Infinity): void => {
    const { o, zone: Z } = entete(ctx, mise, hab, textes, ratio, t, pastille);
    if (!lignes.length) {
      const h = Math.min(Z.h, 250);
      const y = Z.y + (Z.h - h) / 2;
      entrer(o, 0.4, () => {
        o.boite({ x: Z.x, y, w: Z.w, h }, couleur, OR, 24);
        ctx.font = `900 40px ${TITRE}`;
        const l: string[] = [];
        for (const mot of appel.split(' ')) {
          const essai = l.length ? `${l[l.length - 1]} ${mot}` : mot;
          if (l.length && ctx.measureText(essai).width <= Z.w - 60) l[l.length - 1] = essai;
          else l.push(mot);
        }
        const pas = Math.min(50, (h - 40) / l.length);
        l.forEach((s, i) => o.ecrire(s, Z.x + Z.w / 2, y + h / 2 + (i - (l.length - 1) / 2) * pas + 14, pas * 0.8, 900, '#fff', Z.w - 60, 'center', TITRE));
      });
      return;
    }
    // Deux ou trois lignes : elles remplissent l'affiche.
    const peu = lignes.length <= 3;
    const ecart = peu ? 18 : 10;
    const h = Math.min(peu ? 230 : 104, (Z.h - lignes.length * ecart) / lignes.length);
    const haut = Z.y + Math.max(0, (Z.h - lignes.length * (h + ecart)) / 2);
    lignes.forEach((l, i) => entrer(o, 0.4 + i * 0.35, () => {
      const y = haut + i * (h + ecart);
      const m = y + h / 2;
      const taille = Math.min(peu ? 84 : 38, h * 0.44);
      const degres = /^([−-]?)(\d+(?:,\d+)?)\s*°C$/.exec(l.valeur);
      const v = degres ? (degres[1] ? -1 : 1) * Number(degres[2].replace(',', '.')) : null;
      // La palette des cartes de France finit en noir vers −12°C : bleu glacé pour les grands froids du monde.
      const rvb: readonly [number, number, number] | null = v == null ? null : v < -12 ? [18, 78, 168] : (rvbTemperature(v) as unknown as [number, number, number]);
      const wv = peu ? Math.min(Z.w * 0.42, 460) : Math.min(Z.w * 0.34, 260);
      o.boite({ x: Z.x, y, w: Z.w, h }, o.carte, o.bord, 16);
      o.boite({ x: Z.x + Z.w - wv - 10, y: y + 10, w: wv, h: h - 20 }, rvb ? css3(rvb) : couleur, null, 12);
      o.ecrire(l.valeur, Z.x + Z.w - 10 - wv / 2, m + taille * 0.36, taille, 900, rvb ? encreSur(rvb) : '#fff', wv - 16, 'center');
      const encre = hab.id === 'marine' ? '#ffffff' : '#202020';
      const place = Z.w - wv - 46;
      const tn = Math.min(peu ? 46 : 30, h * 0.34);
      o.ecrire(l.nom, Z.x + 20, l.detail ? m - 2 : m + tn * 0.36, tn, 800, encre, place);
      if (l.detail) o.ecrire(l.detail, Z.x + 20, m + tn * 0.85, tn * 0.62, 600, hab.secondaire, place);
    }));
  };
}

const RANGS_MAX: Record<Exclude<IdFormat, 'print'>, number> = { '4x5': 15, '16x9': 10, '9x16': 20 };
export function dessinateurDeuxJours(lignes: Ligne2J[], jours: [string, string], pastille: string) {
  return (ctx: Ctx, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, t = Infinity): void => {
    const { o, zone: Z } = entete(ctx, mise, hab, textes, ratio, t, pastille);
    const format = mise.id === 'print' ? '4x5' : mise.id;
    const col = Math.ceil(lignes.length / RANGS_MAX[format]);
    const parCol = Math.ceil(lignes.length / col);
    const ecart = 5;
    const lc = (Z.w - (col - 1) * 16) / col;
    const ht = 34;
    const h = Math.min(56, (Z.h - ht - parCol * ecart) / parCol);
    const serre = lc < 480, etroit = lc < 340;
    // « Dim. 27 » quand la colonne manque de place.
    const enTete = (j: string) => jourCourt2J(j).replace(/^./, (l) => l.toUpperCase()).replace(/^(\S{3})\S+/, serre ? '$1.' : '$&');
    // Largeurs : ville, puis les deux journées et l'écart.
    const wj = lc * (serre ? 0.19 : 0.2);
    const we = lc * (serre ? 0.21 : 0.2);
    const wn = lc - 2 * wj - we;
    const haut = Z.y + Math.max(0, (Z.h - ht - parCol * (h + ecart)) / 3);
    for (let c = 0; c < col; c++) {
      const x = Z.x + c * (lc + 16);
      o.boite({ x, y: haut, w: lc, h: ht - 4 }, hab.id === 'marine' ? '#26396a' : '#1B2A4D', null, 10);
      const tete = (s: string, cx: number, w: number) => o.ecrire(s, cx, haut + 21, serre ? 13 : 16, 800, '#fff', w - 6, 'center');
      o.ecrire('Ville', x + 14, haut + 21, serre ? 13 : 16, 800, '#fff', wn - 20);
      jours.forEach((j, i) => tete(enTete(j), x + wn + wj * (i + 0.5), wj));
      tete('Écart', x + wn + 2 * wj + we / 2, we);
    }
    lignes.forEach((l, i) => entrer(o, 0.4 + i * Math.min(0.25, 4 / lignes.length), () => {
      const x = Z.x + Math.floor(i / parCol) * (lc + 16);
      const y = haut + ht + (i % parCol) * (h + ecart);
      o.boite({ x, y, w: lc, h }, o.carte, o.bord, 10);
      const m = y + h / 2;
      const taille = Math.min(serre ? 18 : 24, h * 0.52);
      o.ecrire(l.nom, x + 14, m + taille * 0.36, taille, 800, hab.id === 'marine' ? '#fff' : '#202020', wn - 22);
      [l.a, l.b].forEach((v, k) => {
        const rvb = rvbTemperature(v);
        o.boite({ x: x + wn + k * wj + 4, y: y + h * 0.12, w: wj - 8, h: h * 0.76 }, css3(rvb), null, 9);
        o.ecrire(deg(v), x + wn + (k + 0.5) * wj, m + taille * 0.36, taille, 900, encreSur(rvb), wj - 14, 'center');
      });
      const xe = x + wn + 2 * wj;
      const couleur = l.ecart > 0 ? HAUSSE : l.ecart < 0 ? BAISSE : '#6b7280';
      o.boite({ x: xe + 4, y: y + h * 0.12, w: we - 8, h: h * 0.76 }, couleur, null, 9);
      const fleche = l.ecart && !etroit ? taille * 0.34 : 0;
      if (fleche) {
        const fx = xe + 14 + fleche, s = l.ecart > 0 ? -1 : 1;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.moveTo(fx - fleche, m - s * fleche * 0.75);
        ctx.lineTo(fx + fleche, m - s * fleche * 0.75);
        ctx.lineTo(fx, m + s * fleche * 0.85);
        ctx.fill();
      }
      o.ecrire(ecartTexte(l.ecart), xe + (fleche ? we / 2 + fleche * 0.9 : we / 2), m + taille * 0.36, l.ecart ? taille : taille * 0.85, 900, '#fff', we - (serre ? 16 : 26) - 2 * fleche, 'center');
    }));
  };
}
