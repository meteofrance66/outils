import type { Habillage, Mise } from './affiche-style';
import { dessinerCadre, type TextesFiche } from './affiche-fiche';
import { dessinerCarteSim, preparerCarteSim, type FondSim } from './carte-sim-dessin';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { DEMI_ARCHIVES } from './retro-archives';
import { preparerCarresNeige } from './retro-neige-relief';
import { cadreRetro, casesRetro, echelleRetro, faitsRetro, pointsRetro, type DonneesRetro } from './retro';

/** Affiche « Rétrospective » : la carte SIM2 de l'épisode, les valeurs des stations et quatre faits marquants. Animée : les couleurs montent classe par classe (la neige, jour par jour), puis les villes. */
export function dessinateurRetro(d: DonneesRetro, fond: FondSim) {
  // Neige : la hauteur au sol jour par jour, sur le relief (des flocons tombent là où elle augmente), puis au plus fort de l'épisode.
  // Froid, chaleur, pluie : l'écart à la normale de chaque jour (ou le cumul de pluie qui monte), des flocons là où la neige tombe, puis la carte de l'épisode.
  // Pluie d'après une carte Météo-France : le cumul monte jour par jour, sur une grille de 600 m coupée au département.
  const film = d.type === 'neige' && d.neigeH ? { ...d.neigeH, titreFin: 'Au plus fort de l’épisode', flocons: true, relief: fond.reliefs?.length ? preparerCarresNeige(d.lat, d.lon, cadreRetro(d.zone), d.neigeH.idx, fond.reliefs) : null } : d.archive ? { ...d.archive.film, titreFin: 'Cumul de l’épisode' } : d.film ? { idx: d.film.idx, jours: d.film.jours, titreFin: d.type === 'pluie' ? 'Cumul de l’épisode' : d.type === 'verglas' ? 'Sur tout l’épisode' : 'Écart moyen de l’épisode', flocons: !!d.film.neige, neige: d.film.neige } : null;
  const carte = preparerCarteSim(d.lat, d.lon, d.v, echelleRetro(d), fond, cadreRetro(d.zone), film, d.archive ? { demi: DEMI_ARCHIVES, departements: ['66'] } : { lisse: true });
  const points = pointsRetro(d);
  const cases = casesRetro(d, faitsRetro(d));
  const couleur: [number, number, number] = d.type === 'chaleur' ? [210, 60, 42] : d.type === 'pluie' ? [31, 102, 184] : [67, 56, 202];
  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(ctx, { cases, pastille: 'RÉTRO', temperature: couleur, sansJours: true, deuxLignes: true, graphe: (o) => dessinerCarteSim(o, bloc, carte, points) }, mise, hab, textes, ratio, instant);
  };
}
