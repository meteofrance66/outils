import type { Bloc } from './affiche-fiche';
import type { CielSoir } from './reveillon';

type Ctx = CanvasRenderingContext2D;
/** Petit picto de nuit, d'environ 2 r de large, centré en (x, y), sur le fond coloré d'une étiquette. */
export function pictoSoir(ctx: Ctx, ciel: CielSoir, x: number, y: number, r: number) {
  ctx.save();
  const lune = (cx: number, cy: number, s: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, s, 0.15 * Math.PI, 1.35 * Math.PI);
    ctx.quadraticCurveTo(cx - s * 0.35, cy + s * 0.35, cx + s * Math.cos(0.15 * Math.PI), cy + s * Math.sin(0.15 * Math.PI));
    ctx.fillStyle = '#ffd95a';
    ctx.fill();
  };
  const etoile = (cx: number, cy: number, s: number) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const [a, d] = [(i * Math.PI) / 4, i % 2 ? s * 0.32 : s];
      ctx.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  };
  const nuage = (cx: number, cy: number, s: number) => {
    ctx.beginPath();
    for (const [dx, dy, d] of [[-0.55, 0.15, 0.38], [-0.05, -0.12, 0.52], [0.52, 0.12, 0.4]]) {
      ctx.moveTo(cx + (dx + d) * s, cy + dy * s);
      ctx.arc(cx + dx * s, cy + dy * s, d * s, 0, 2 * Math.PI);
    }
    ctx.rect(cx - s * 0.55, cy + s * 0.05, s * 1.07, s * 0.48);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  };
  if (ciel === 'clair') {
    lune(x - r * 0.1, y, r * 0.85);
    etoile(x + r * 0.6, y - r * 0.55, r * 0.36);
    etoile(x + r * 0.25, y - r * 0.05, r * 0.24);
  } else if (ciel === 'nuages') {
    lune(x + r * 0.25, y - r * 0.2, r * 0.75);
    nuage(x - r * 0.05, y + r * 0.35, r * 0.75);
  } else if (ciel === 'couvert') nuage(x, y, r);
  else {
    nuage(x, y - r * 0.28, r * 0.88);
    ctx.lineWidth = r * 0.2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    for (const dx of [-0.48, 0, 0.48]) {
      ctx.beginPath();
      if (ciel === 'pluie') {
        ctx.moveTo(x + (dx + 0.08) * r, y + r * 0.48);
        ctx.lineTo(x + (dx - 0.1) * r, y + r * 0.88);
        ctx.stroke();
      } else {
        ctx.arc(x + dx * r, y + r * (dx ? 0.55 : 0.8), r * 0.16, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

/** Feux d'artifice dans les coins de la carte : ils éclosent dans la vidéo, sont ouverts sur l'image (`t` nul). */
const FEUX: [number, number, number, string][] = [[0.1, 0.13, 0.085, '#ff5d73'], [0.09, 0.48, 0.07, '#ffb703'], [0.2, 0.3, 0.05, '#37c8ab'], [0.93, 0.52, 0.06, '#4c8dff'], [0.9, 0.1, 0.06, '#b06cff'], [0.6, 0.83, 0.045, '#ffb703']];
export function feuxArtifice(ctx: Ctx, b: Bloc, t: number | null, sombre: boolean) {
  ctx.save();
  ctx.lineCap = 'round';
  FEUX.forEach(([fx, fy, taille, couleur], i) => {
    const p = t == null ? 0.62 : ((t + i * 0.55) % 3.3) / 2.4;
    if (p > 1) return;
    const [x, y, R] = [b.x + fx * b.w, b.y + fy * b.h, taille * b.w * (1 - (1 - p) ** 3)];
    ctx.globalAlpha = (sombre ? 0.95 : 0.8) * Math.min(1, (1 - p) * 2.6);
    ctx.strokeStyle = couleur;
    ctx.fillStyle = couleur;
    ctx.lineWidth = 1.8;
    for (let k = 0; k < 14; k++) {
      const a = (k * Math.PI) / 7 + i;
      const d = k % 2 ? 0.72 : 1;
      const chute = R * 0.12 * p;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * R * d * 0.45, y + Math.sin(a) * R * d * 0.45 + chute * 0.4);
      ctx.lineTo(x + Math.cos(a) * R * d * 0.86, y + Math.sin(a) * R * d * 0.86 + chute);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * R * d, y + Math.sin(a) * R * d + chute * 1.3, 2.1, 0, 2 * Math.PI);
      ctx.fill();
    }
  });
  ctx.restore();
}
