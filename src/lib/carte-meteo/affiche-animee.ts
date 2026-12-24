/**
 * Affiche d'Actu ou de Studio Presse en GIF : la carte complète, puis les couleurs se déroulent d'ouest en est, les villes apparaissent et les
 * bulles arrivent une par une (la plus marquante en dernier). La première et la dernière image sont l'affiche complète : une messagerie ou un
 * site qui n'anime pas les GIF montre toute la carte.
 */

export interface Rectangle { x: number; y: number; w: number; h: number }
export interface PointXY { x: number; y: number }
/** Une bulle : sa pastille, son nom, son point et le trait qui les relie, en pixels de l'affiche. */
export interface BulleAnimee { bulle: Rectangle; etiquette: Rectangle; pos: PointXY; ancre: PointXY; role: string }

const DEBUT = 1.5;
const EFFACEMENT = 0.4;
const COULEURS = 1.8;
const VILLES = 0.6;
const BULLE = 0.5;
const FIN = 3;

export interface Etapes { duree: number; couleurs: number; villes: number; bulles: number[] }

/** Instant de départ de chaque étape (s) ; les bulles tiennent en 4,5 s au plus, quel que soit leur nombre. */
export function etapesAffiche(nbBulles: number, avecVilles: boolean): Etapes {
  const couleurs = DEBUT + EFFACEMENT;
  const villes = couleurs + COULEURS;
  const premiere = villes + (avecVilles ? VILLES : 0.1);
  const ecart = nbBulles > 1 ? Math.min(0.5, (4.5 - BULLE) / (nbBulles - 1)) : 0;
  const bulles = Array.from({ length: nbBulles }, (_, i) => premiere + i * ecart);
  return { duree: (nbBulles ? bulles[nbBulles - 1] + BULLE : premiere) + FIN, couleurs, villes, bulles };
}

/** Les villes d'abord, puis les extrêmes, du moins au plus marquant (l'affiche les range du plus au moins marquant). */
export const ordreBulles = <T extends { role: string }>(bulles: T[]): T[] => [...bulles.filter((b) => b.role === 'ville'), ...bulles.filter((b) => b.role !== 'ville').reverse()];

const borner = (v: number) => Math.max(0, Math.min(1, v));
const doux = (v: number) => v * v * (3 - 2 * v);
/** Arrivée d'une bulle : elle dépasse un peu sa taille, puis s'y pose. */
export const rebond = (v: number) => (v >= 1 ? 1 : 1 + 2.4 * (v - 1) ** 3 + 1.4 * (v - 1) ** 2);

/** Quatre captures de la même affiche, de plus en plus complètes. */
export interface CalquesAffiche { fond: HTMLCanvasElement; couleurs: HTMLCanvasElement; villes: HTMLCanvasElement; complet: HTMLCanvasElement }

/** Bord gauche et bord droit de ce qui change entre deux images (colonnes de pixels RVBA) ; toute la largeur si rien ne change. */
export function etendueCouleurs(a: Uint8ClampedArray, b: Uint8ClampedArray, largeur: number): [number, number] {
  let gauche = largeur;
  let droite = 0;
  for (let p = 0; p < a.length; p += 4) {
    if (Math.abs(a[p] - b[p]) + Math.abs(a[p + 1] - b[p + 1]) + Math.abs(a[p + 2] - b[p + 2]) < 24) continue;
    const x = (p / 4) % largeur;
    if (x < gauche) gauche = x;
    if (x > droite) droite = x;
  }
  return droite > gauche ? [gauche, droite + 1] : [0, largeur];
}

/** Dessin d'une image de l'animation. `ratio` : pixels des captures par pixel de l'affiche. */
export function dessinateurAffiche(calques: CalquesAffiche, bulles: BulleAnimee[], ratio: number, avecVilles: boolean): { duree: number; dessiner: (ctx: CanvasRenderingContext2D, t: number) => void } {
  const { fond, couleurs, villes, complet } = calques;
  const suite = ordreBulles(bulles);
  const etapes = etapesAffiche(suite.length, avecVilles);
  const l = complet.width;
  const h = complet.height;
  const voile = document.createElement('canvas');
  voile.width = l;
  voile.height = h;
  const vctx = voile.getContext('2d')!;
  const pixels = (c: HTMLCanvasElement) => {
    vctx.globalCompositeOperation = 'copy';
    vctx.drawImage(c, 0, 0);
    return vctx.getImageData(0, 0, l, h).data;
  };
  const [gauche, droite] = etendueCouleurs(pixels(fond), pixels(couleurs), l);
  const dernier = suite.length ? etapes.bulles[suite.length - 1] + BULLE : etapes.villes + VILLES;

  /** Découpe dans l'affiche complète, à opacité donnée. */
  const decouper = (ctx: CanvasRenderingContext2D, opacite: number, chemin: () => void) => {
    ctx.save();
    ctx.globalAlpha = opacite;
    ctx.beginPath();
    chemin();
    ctx.clip();
    ctx.drawImage(complet, 0, 0);
    ctx.restore();
  };

  const dessiner = (ctx: CanvasRenderingContext2D, t: number) => {
    if (t < DEBUT || t >= dernier) {
      ctx.drawImage(complet, 0, 0);
      return;
    }
    if (t < etapes.couleurs) {
      ctx.drawImage(complet, 0, 0);
      ctx.globalAlpha = borner((t - DEBUT) / EFFACEMENT);
      ctx.drawImage(fond, 0, 0);
      return;
    }
    if (t < etapes.villes) {
      // Les couleurs se déroulent, avec un bord fondu.
      const flou = 0.18 * (droite - gauche);
      const front = gauche + doux(borner((t - etapes.couleurs) / COULEURS)) * (droite - gauche + flou);
      ctx.drawImage(fond, 0, 0);
      vctx.globalCompositeOperation = 'copy';
      vctx.drawImage(couleurs, 0, 0);
      vctx.globalCompositeOperation = 'destination-in';
      const degrade = vctx.createLinearGradient(front - flou, 0, front, 0);
      degrade.addColorStop(0, '#000');
      degrade.addColorStop(1, 'rgba(0,0,0,0)');
      vctx.fillStyle = degrade;
      vctx.fillRect(0, 0, l, h);
      ctx.drawImage(voile, 0, 0);
      return;
    }
    ctx.drawImage(couleurs, 0, 0);
    ctx.globalAlpha = borner((t - etapes.villes) / (VILLES * 0.7));
    ctx.drawImage(villes, 0, 0);
    ctx.globalAlpha = 1;
    suite.forEach((b, i) => {
      const v = borner((t - etapes.bulles[i]) / BULLE);
      if (v <= 0) return;
      const net = borner(v * 2);
      const m = 2 * ratio;
      // Trait et point, puis nom, à leur place.
      decouper(ctx, net, () => {
        const [ax, ay, px, py] = [b.ancre.x * ratio, b.ancre.y * ratio, b.pos.x * ratio, b.pos.y * ratio];
        const longueur = Math.hypot(px - ax, py - ay) || 1;
        const nx = (-(py - ay) / longueur) * m;
        const ny = ((px - ax) / longueur) * m;
        ctx.moveTo(ax + nx, ay + ny);
        ctx.lineTo(px + nx, py + ny);
        ctx.lineTo(px - nx, py - ny);
        ctx.lineTo(ax - nx, ay - ny);
        ctx.closePath();
      });
      decouper(ctx, net, () => ctx.arc(b.pos.x * ratio, b.pos.y * ratio, 6 * ratio, 0, Math.PI * 2));
      const e = b.etiquette;
      decouper(ctx, net, () => ctx.rect((e.x - 3) * ratio, e.y * ratio, (e.w + 6) * ratio, (e.h + 2) * ratio));
      // Pastille, qui grandit autour de son centre.
      const p = b.bulle;
      const cx = (p.x + p.w / 2) * ratio;
      const cy = (p.y + p.h / 2) * ratio;
      const taille = 0.45 + 0.55 * rebond(v);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(taille, taille);
      ctx.translate(-cx, -cy);
      decouper(ctx, net, () => ctx.roundRect((p.x - 1) * ratio, (p.y - 1) * ratio, (p.w + 2) * ratio, (p.h + 2) * ratio, (p.h / 2 + 1) * ratio));
      ctx.restore();
    });
  };
  return { duree: etapes.duree, dessiner };
}
