/** Vitesses proposées pour l'animation des affiches, en pourcentage de la plus rapide (100 % : 9 secondes pour une affiche). */
export const VITESSES = [
  { nom: '25\u00a0%', v: 0.25 },
  { nom: '50\u00a0%', v: 0.5 },
  { nom: '75\u00a0%', v: 0.75 },
  { nom: '100\u00a0% (rapide)', v: 1 },
] as const;

type Dessiner = (ctx: CanvasRenderingContext2D, t: number) => void | Promise<void>;
/** La même animation, ralentie ou accélérée : durée plus longue ou plus courte, mêmes images. */
export const aVitesse = (duree: number, dessiner: Dessiner, v: number): { duree: number; dessiner: Dessiner } => (v === 1 ? { duree, dessiner } : { duree: duree / v, dessiner: (ctx, t) => dessiner(ctx, t * v) });
