import type { Habillage, Mise } from './affiche-style';
import { dessinerCadre, type TextesFiche } from './affiche-fiche';
import { dessinerCarteSim, preparerCarteSim, type FondSim } from './carte-sim-dessin';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { cadreRetro, casesRetro, echelleRetro, faitsRetro, pointsRetro, type DonneesRetro } from './retro';

/** Affiche « Rétrospective » : la carte SIM2 de l'épisode, les valeurs des stations et quatre faits marquants. Animée : les couleurs montent classe par classe, puis les villes. */
export function dessinateurRetro(d: DonneesRetro, fond: FondSim) {
  const carte = preparerCarteSim(d.lat, d.lon, d.v, echelleRetro(d), fond, cadreRetro(d.zone));
  const points = pointsRetro(d);
  const cases = casesRetro(d, faitsRetro(d));
  const couleur: [number, number, number] = d.type === 'chaleur' ? [210, 60, 42] : d.type === 'pluie' ? [31, 102, 184] : [67, 56, 202];
  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(ctx, { cases, pastille: 'RÉTRO', temperature: couleur, sansJours: true, deuxLignes: true, graphe: (o) => dessinerCarteSim(o, bloc, carte, points) }, mise, hab, textes, ratio, instant);
  };
}
