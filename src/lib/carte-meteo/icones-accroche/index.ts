/**
 * Jeux d'icônes de l'écran d'accroche (« QUEL TEMPS / CHEZ NOUS ? ») : quinze jeux dessinés et vingt-huit jeux à images 3D, chacun avec deux icônes animées (une au-dessus du texte,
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
import { JEUX_3D } from './set-3d';

export { dessinerAmbianceAccroche, dessinerIconesAccroche } from './commun';
export type { JeuAccroche } from './commun';
export { prechargerJeuAccroche } from './set-3d';

/** Les jeux dessinés en code (les quinze premiers du menu). */
export const JEUX_DESSINES: readonly JeuAccroche[] = [soleil, orage, pluie, neige, vent, chaleur, froid, nuit, arcenciel, mer, couvert, alerte, tempete, radar, matin];
/** Les jeux à images 3D (PNG de public/accroche-3d, emoji en attendant). */
export { JEUX_3D };

/** Les jeux, dans l'ordre du menu. */
export const JEUX_ACCROCHE: readonly JeuAccroche[] = [...JEUX_DESSINES, ...JEUX_3D];

/** Le jeu d'identifiant `id` ; le premier si l'identifiant est inconnu ou absent (anciens réglages mémorisés). */
export const jeuAccroche = (id?: string | null): JeuAccroche => JEUX_ACCROCHE.find((j) => j.id === id) ?? JEUX_ACCROCHE[0];
