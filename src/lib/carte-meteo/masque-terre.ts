/**
 * Masque « sur terre » d'une carte : les contours (chemins SVG en coordonnées « monde ») sont dessinés une seule fois dans une image
 * de la taille de la carte, puis chaque position se lit en un accès mémoire. Le test `isPointInPath` sur les chemins eux-mêmes coûte
 * plusieurs dizaines de microsecondes par point (contours de centaines de milliers de points) : le placement des pictos, qui l'appelle
 * des dizaines de milliers de fois, bloquait la page plusieurs secondes.
 */
export interface VueMasque {
  tx: number;
  ty: number;
  echelle: number;
}

/** Fonction (x, y) → « cette position de la carte (pixels) est sur un des chemins » ; nulle hors navigateur. */
export function masqueTerre(chemins: string[], vue: VueMasque, largeur: number, hauteur: number): ((x: number, y: number) => boolean) | null {
  if (typeof document === 'undefined' || chemins.length === 0) return null;
  const w = Math.ceil(largeur);
  const h = Math.ceil(hauteur);
  const canevas = document.createElement('canvas');
  canevas.width = w;
  canevas.height = h;
  const ctx = canevas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.setTransform(vue.echelle, 0, 0, vue.echelle, vue.tx, vue.ty);
  ctx.fillStyle = '#000';
  for (const d of chemins) ctx.fill(new Path2D(d));
  const pixels = ctx.getImageData(0, 0, w, h).data;
  return (x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    return i >= 0 && j >= 0 && i < w && j < h && pixels[(j * w + i) * 4 + 3] >= 128;
  };
}
