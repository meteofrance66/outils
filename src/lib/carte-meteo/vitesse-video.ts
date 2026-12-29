/** Vitesse des animations des affiches, en part de la plus rapide (1 = 100 % : 9 secondes pour une affiche) ; réglée au curseur. */
export const VITESSE_MIN = 0.1;
export const VITESSE_MAX = 1;
export const PAS_VITESSE = 0.05;
export const vitesseValide = (v: number) => Number.isFinite(v) && v >= VITESSE_MIN - 1e-9 && v <= VITESSE_MAX + 1e-9;

type Dessiner = (ctx: CanvasRenderingContext2D, t: number) => void | Promise<void>;
/** La même animation, ralentie ou accélérée : durée plus longue ou plus courte, mêmes images. */
export const aVitesse = (duree: number, dessiner: Dessiner, v: number): { duree: number; dessiner: Dessiner } => (v === 1 ? { duree, dessiner } : { duree: duree / v, dessiner: (ctx, t) => dessiner(ctx, t * v) });
