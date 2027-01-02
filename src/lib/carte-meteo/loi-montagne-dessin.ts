/** Affiche « Pneus hiver ou chaînes obligatoires » : la carte de France par département (dessin commun), avec les communes en zones. */
import type { Habillage, Mise } from './affiche-style';
import { dessinerCadre, type TextesFiche } from './affiche-fiche';
import { dessinerCarteDepartements, FIN_CARTE, type FondDepartements } from './carte-departements-dessin';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { carteLoiMontagne, casesLoiMontagne, pastilleLoiMontagne, type BilanLoiMontagne, type ZoneChemin } from './loi-montagne';

export const DUREE_LOI_MONTAGNE = FIN_CARTE + 2.6;

export function dessinateurLoiMontagne(b: BilanLoiMontagne, zones: ZoneChemin[], fond: FondDepartements) {
  // Couleurs propres à l'habillage sombre ; les chemins des zones (cache) restent les mêmes.
  const cartes = { clair: carteLoiMontagne(b, zones), sombre: carteLoiMontagne(b, zones, true) };
  const cases = casesLoiMontagne(b);
  const cache = new Map();
  const pastille = pastilleLoiMontagne(b);
  const bleu: [number, number, number] = [31, 95, 191];
  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const format = mise.id === 'print' ? '4x5' : mise.id;
    const bloc = CARTES_CIEL[format];
    dessinerCadre(ctx, { cases, pastille, temperature: bleu, sansJours: true, deuxLignes: true, graphe: (o) => dessinerCarteDepartements(o, bloc, format, o.sombre ? cartes.sombre : cartes.clair, fond, cache) }, mise, hab, textes, ratio, instant);
  };
}
