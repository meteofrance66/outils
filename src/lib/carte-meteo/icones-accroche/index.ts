/**
 * Jeux d'icônes de l'écran d'accroche (« QUEL TEMPS / CHEZ NOUS ? ») : quinze jeux dessinés et quarante-huit jeux à images 3D, chacun avec deux icônes animées (une au-dessus du texte,
 * une dessous) et une ambiance plein écran. Voir `commun.ts` pour le cadre (autocollant, composition) et `set-*.ts` pour les jeux.
 */
import type { JeuAccroche } from './commun';
import { jeu as soleil } from './set-soleil';
import { jeu as orage } from './set-orage';
import { jeu as pluie } from './set-pluie';
import { jeu as neige } from './set-neige';
import { jeu as vent } from './set-vent';
import { jeu as chaleur } from './set-chaleur';
import { jeu as froid } from './set-froid';
import { jeu as nuit } from './set-nuit';
import { jeu as arcenciel } from './set-arcenciel';
import { jeu as mer } from './set-mer';
import { jeu as couvert } from './set-couvert';
import { jeu as alerte } from './set-alerte';
import { jeu as tempete } from './set-tempete';
import { jeu as radar } from './set-radar';
import { jeu as matin } from './set-matin';
import { JEUX_3D as TOUS_3D, remplacerIcones } from './set-3d';

export { dessinerAmbianceAccroche, dessinerIconesAccroche } from './commun';
export type { JeuAccroche } from './commun';
export { ICONES_3D, prechargerJeuAccroche } from './set-3d';

/** Les jeux dessinés en code. */
export const JEUX_DESSINES: readonly JeuAccroche[] = [soleil, orage, pluie, neige, vent, chaleur, froid, nuit, arcenciel, mer, couvert, alerte, tempete, radar, matin];
/** Les jeux de l’âne : en tête du menu, le premier est le choix par défaut. */
export const JEUX_ANES: readonly JeuAccroche[] = TOUS_3D.filter((j) => j.id.startsWith('3d-ane'));
/** Les autres jeux à images 3D (PNG de public/accroche-3d, emoji en attendant). */
export const JEUX_3D: readonly JeuAccroche[] = TOUS_3D.filter((j) => !JEUX_ANES.includes(j));

/** Les jeux, dans l'ordre du menu. */
export const JEUX_ACCROCHE: readonly JeuAccroche[] = [...JEUX_ANES, ...JEUX_DESSINES, ...JEUX_3D];

/** Identifiant d'un jeu dont l'icône du haut et celle du bas sont choisies à part (« jeu|haut|bas », vide : celle du jeu). */
export const composerJeu = (id: string, haut: string, bas: string): string => (haut || bas ? `${id}|${haut}|${bas}` : id);

/** Le jeu d'identifiant `id` (éventuellement composé) ; le premier si l'identifiant est inconnu ou absent (anciens réglages mémorisés). */
export function jeuAccroche(id?: string | null): JeuAccroche {
  const [base, haut, bas] = (id ?? '').split('|');
  return remplacerIcones(JEUX_ACCROCHE.find((j) => j.id === base) ?? JEUX_ACCROCHE[0], haut, bas);
}
