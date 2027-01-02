/** Affiche « Vigilances rouges par département » : la carte de France par département (dessin commun) dans le cadre des fiches. */
import type { Habillage, Mise } from './affiche-style';
import { dessinerCadre, type TextesFiche } from './affiche-fiche';
import { dessinerCarteDepartements, FIN_CARTE, type FondDepartements } from './carte-departements-dessin';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { carteVigilances, casesVigilances, type BilanVigilances } from './vigilances-rouges';

export const DUREE_VIGILANCES_ROUGES = FIN_CARTE + 2.6;

export function dessinateurVigilancesRouges(b: BilanVigilances, fond: FondDepartements) {
  // Couleurs propres à l'habillage sombre ; les places des nombres (cache) restent les mêmes.
  const cartes = { clair: carteVigilances(b), sombre: carteVigilances(b, true) };
  const cases = casesVigilances(b);
  const cache = new Map();
  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const format = mise.id === 'print' ? '4x5' : mise.id;
    const bloc = CARTES_CIEL[format];
    dessinerCadre(ctx, { cases, pastille: 'VIGILANCE ROUGE', temperature: [200, 32, 40], sansJours: true, deuxLignes: true, graphe: (o) => dessinerCarteDepartements(o, bloc, format, o.sombre ? cartes.sombre : cartes.clair, fond, cache) }, mise, hab, textes, ratio, instant);
  };
}
