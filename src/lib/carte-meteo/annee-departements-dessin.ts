/** Affiche « Maxi et mini de l'année par département » : la carte de France par département (dessin commun) dans le cadre des fiches. */
import type { Habillage, Mise } from './affiche-style';
import { dessinerCadre, type TextesFiche } from './affiche-fiche';
import { carteAnneeDepartements, casesAnneeDepartements, pastilleAnnee, type BilanAnneeDepartements } from './annee-departements';
import { dessinerCarteDepartements, FIN_CARTE, type FondDepartements } from './carte-departements-dessin';
import { CARTES_CIEL } from './ciel-gris-dessin';
import type { RecordDepartement } from './palmares';

export const DUREE_ANNEE_DEPARTEMENTS = FIN_CARTE + 2.6;

export function dessinateurAnneeDepartements(b: BilanAnneeDepartements, nom: (r: RecordDepartement) => string, fond: FondDepartements) {
  // Couleurs propres à l'habillage sombre ; les places des valeurs et des étiquettes (cache) restent les mêmes.
  const cartes = { clair: carteAnneeDepartements(b, nom), sombre: carteAnneeDepartements(b, nom, true) };
  const cases = casesAnneeDepartements(b, nom);
  const cache = new Map();
  const temperature: [number, number, number] = b.sens === 'x' ? [214, 60, 30] : [36, 100, 168];
  const pastille = pastilleAnnee(b);
  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const format = mise.id === 'print' ? '4x5' : mise.id;
    const bloc = CARTES_CIEL[format];
    dessinerCadre(ctx, { cases, pastille, temperature, sansJours: true, deuxLignes: true, graphe: (o) => dessinerCarteDepartements(o, bloc, format, o.sombre ? cartes.sombre : cartes.clair, fond, cache) }, mise, hab, textes, ratio, instant);
  };
}
