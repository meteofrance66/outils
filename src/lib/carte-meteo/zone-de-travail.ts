import { CODES_DEPARTEMENTS } from './previsions-modeles';
import { DEPARTEMENTS_FR } from './departements-fr';
import { grandeZone } from './grandes-zones';
import { DANS_LE_MASSIF, NOM_ZONE_MEDITERRANEE, departementsDeLaRegion } from './regions-fr';
import { surZone } from './texte-voix';

/**
 * Zone de travail (« france », « reg:Occitanie », « gz:quart-se », « dep:66 ») : départements, nom et tournure « en Occitanie ».
 * Calcul pur, sans les contours des départements : utile aux pages qui filtrent par numéro de département.
 */
export type NiveauZone = 'france' | 'region' | 'departement';

export function codesDeLaZone(zone: string): string[] {
  if (zone === 'france') return CODES_DEPARTEMENTS;
  if (zone.startsWith('reg:')) return departementsDeLaRegion(zone.slice(4));
  if (zone.startsWith('gz:')) return grandeZone(zone.slice(3))?.departements ?? CODES_DEPARTEMENTS;
  return [zone.slice(4)];
}

/** « France », « Occitanie », « Pyrénées-Orientales », nom d'une grande zone… */
export function nomDeLaZone(niveau: NiveauZone, region: string, departement: string): string {
  if (niveau === 'france') return 'France';
  if (niveau === 'departement') return DEPARTEMENTS_FR[departement] ?? departement;
  return region.startsWith('gz:') ? (grandeZone(region.slice(3))?.nom ?? region) : region;
}

/** « en Occitanie », « dans les Hauts-de-France », « sur les Pyrénées-Orientales », « en France »… */
export function dansLaZone(niveau: NiveauZone, nom: string): string {
  if (niveau === 'france') return 'en France';
  if (niveau === 'departement') return surZone(nom);
  if (nom === 'Hauts-de-France' || nom === 'Pays de la Loire') return `dans les ${nom}`;
  if (nom === 'Grand Est') return 'dans le Grand Est';
  if (DANS_LE_MASSIF[nom]) return DANS_LE_MASSIF[nom];
  if (nom === NOM_ZONE_MEDITERRANEE) return 'sur le pourtour méditerranéen';
  if (/^(Nord|Sud|Moitié|Quart)/i.test(nom)) return `sur le ${nom.toLowerCase()}`;
  return `en ${nom}`;
}
