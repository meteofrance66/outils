/** Vitesses proposées pour l'animation des affiches ; 1 = normale. */
export const VITESSES = [
  { nom: 'Très lente', v: 0.5 },
  { nom: 'Lente', v: 0.75 },
  { nom: 'Normale', v: 1 },
  { nom: 'Rapide', v: 1.5 },
] as const;

type Dessiner = (ctx: CanvasRenderingContext2D, t: number) => void | Promise<void>;
/** La même animation, ralentie ou accélérée : durée plus longue ou plus courte, mêmes images. */
export const aVitesse = (duree: number, dessiner: Dessiner, v: number): { duree: number; dessiner: Dessiner } => (v === 1 ? { duree, dessiner } : { duree: duree / v, dessiner: (ctx, t) => dessiner(ctx, t * v) });
