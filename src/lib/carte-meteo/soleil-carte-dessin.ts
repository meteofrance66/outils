/** Affiche « Le soleil sur la carte » : la carte de France par département (dessin commun) dans le cadre des fiches. */
import type { Habillage, Mise } from './affiche-style';
import { dessinerCadre, type TextesFiche } from './affiche-fiche';
import { dessinerCarteDepartements, FIN_CARTE, type FondDepartements } from './carte-departements-dessin';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { carteSoleil, casesSoleilCarte, type CarteSoleil } from './soleil-carte';

export const DUREE_SOLEIL_CARTE = FIN_CARTE + 2.6;

export function dessinateurSoleilCarte(c: CarteSoleil, fond: FondDepartements) {
  const carte = carteSoleil(c);
  const cases = casesSoleilCarte(c);
  const cache = new Map();
  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const format = mise.id === 'print' ? '4x5' : mise.id;
    const bloc = CARTES_CIEL[format];
    dessinerCadre(ctx, { cases, pastille: 'SOLEIL', temperature: [241, 105, 19], sansJours: true, deuxLignes: true, graphe: (o) => dessinerCarteDepartements(o, bloc, format, carte, fond, cache) }, mise, hab, textes, ratio, instant);
  };
}
