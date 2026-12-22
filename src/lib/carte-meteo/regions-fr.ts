import { DEPARTEMENTS_FR } from './departements-fr';

/**
 * Région administrative de chaque département métropolitain (découpage 2016), déterminée par
 * intersection géographique avec `public/geo/departements.geojson` / regions-version-simplifiee
 * (IGN Admin Express, Licence Ouverte Etalab, via le projet « france-geojson »).
 */
export const REGION_PAR_DEPARTEMENT: Record<string, string> = {
  '01': 'Auvergne-Rhône-Alpes',
  '02': 'Hauts-de-France',
  '03': 'Auvergne-Rhône-Alpes',
  '04': 'Provence-Alpes-Côte d’Azur',
  '05': 'Provence-Alpes-Côte d’Azur',
  '06': 'Provence-Alpes-Côte d’Azur',
  '07': 'Auvergne-Rhône-Alpes',
  '08': 'Grand Est',
  '09': 'Occitanie',
  '10': 'Grand Est',
  '11': 'Occitanie',
  '12': 'Occitanie',
  '13': 'Provence-Alpes-Côte d’Azur',
  '14': 'Normandie',
  '15': 'Auvergne-Rhône-Alpes',
  '16': 'Nouvelle-Aquitaine',
  '17': 'Nouvelle-Aquitaine',
  '18': 'Centre-Val de Loire',
  '19': 'Nouvelle-Aquitaine',
  '2A': 'Corse',
  '2B': 'Corse',
  '21': 'Bourgogne-Franche-Comté',
  '22': 'Bretagne',
  '23': 'Nouvelle-Aquitaine',
  '24': 'Nouvelle-Aquitaine',
  '25': 'Bourgogne-Franche-Comté',
  '26': 'Auvergne-Rhône-Alpes',
  '27': 'Normandie',
  '28': 'Centre-Val de Loire',
  '29': 'Bretagne',
  '30': 'Occitanie',
  '31': 'Occitanie',
  '32': 'Occitanie',
  '33': 'Nouvelle-Aquitaine',
  '34': 'Occitanie',
  '35': 'Bretagne',
  '36': 'Centre-Val de Loire',
  '37': 'Centre-Val de Loire',
  '38': 'Auvergne-Rhône-Alpes',
  '39': 'Bourgogne-Franche-Comté',
  '40': 'Nouvelle-Aquitaine',
  '41': 'Centre-Val de Loire',
  '42': 'Auvergne-Rhône-Alpes',
  '43': 'Auvergne-Rhône-Alpes',
  '44': 'Pays de la Loire',
  '45': 'Centre-Val de Loire',
  '46': 'Occitanie',
  '47': 'Nouvelle-Aquitaine',
  '48': 'Occitanie',
  '49': 'Pays de la Loire',
  '50': 'Normandie',
  '51': 'Grand Est',
  '52': 'Grand Est',
  '53': 'Pays de la Loire',
  '54': 'Grand Est',
  '55': 'Grand Est',
  '56': 'Bretagne',
  '57': 'Grand Est',
  '58': 'Bourgogne-Franche-Comté',
  '59': 'Hauts-de-France',
  '60': 'Hauts-de-France',
  '61': 'Normandie',
  '62': 'Hauts-de-France',
  '63': 'Auvergne-Rhône-Alpes',
  '64': 'Nouvelle-Aquitaine',
  '65': 'Occitanie',
  '66': 'Occitanie',
  '67': 'Grand Est',
  '68': 'Grand Est',
  '69': 'Auvergne-Rhône-Alpes',
  '70': 'Bourgogne-Franche-Comté',
  '71': 'Bourgogne-Franche-Comté',
  '72': 'Pays de la Loire',
  '73': 'Auvergne-Rhône-Alpes',
  '74': 'Auvergne-Rhône-Alpes',
  '75': 'Île-de-France',
  '76': 'Normandie',
  '77': 'Île-de-France',
  '78': 'Île-de-France',
  '79': 'Nouvelle-Aquitaine',
  '80': 'Hauts-de-France',
  '81': 'Occitanie',
  '82': 'Occitanie',
  '83': 'Provence-Alpes-Côte d’Azur',
  '84': 'Provence-Alpes-Côte d’Azur',
  '85': 'Pays de la Loire',
  '86': 'Nouvelle-Aquitaine',
  '87': 'Nouvelle-Aquitaine',
  '88': 'Grand Est',
  '89': 'Bourgogne-Franche-Comté',
  '90': 'Bourgogne-Franche-Comté',
  '91': 'Île-de-France',
  '92': 'Île-de-France',
  '93': 'Île-de-France',
  '94': 'Île-de-France',
  '95': 'Île-de-France',
};

export const REGIONS_FR: string[] = [...new Set(Object.values(REGION_PAR_DEPARTEMENT))].sort((a, b) =>
  a.localeCompare(b, 'fr')
);

/**
 * Anciennes régions (avant la réforme de 2016), dans le même format de nom que `REGIONS_FR`. Seules celles dont le périmètre a changé sont
 * listées : Bretagne, Centre-Val de Loire, Corse, Île-de-France, Pays de la Loire et Provence-Alpes-Côte d’Azur n'ont pas bougé.
 */
export const ANCIENNES_REGIONS_DEPARTEMENTS: Record<string, string[]> = {
  Alsace: ['67', '68'],
  Aquitaine: ['24', '33', '40', '47', '64'],
  Auvergne: ['03', '15', '43', '63'],
  'Basse-Normandie': ['14', '50', '61'],
  Bourgogne: ['21', '58', '71', '89'],
  'Champagne-Ardenne': ['08', '10', '51', '52'],
  'Franche-Comté': ['25', '39', '70', '90'],
  'Haute-Normandie': ['27', '76'],
  'Languedoc-Roussillon': ['11', '30', '34', '48', '66'],
  Limousin: ['19', '23', '87'],
  Lorraine: ['54', '55', '57', '88'],
  'Midi-Pyrénées': ['09', '12', '31', '32', '46', '65', '81', '82'],
  'Nord-Pas-de-Calais': ['59', '62'],
  Picardie: ['02', '60', '80'],
  'Poitou-Charentes': ['16', '17', '79', '86'],
  'Rhône-Alpes': ['01', '07', '26', '38', '42', '69', '73', '74'],
};
/** Zone qui se choisit comme une région dans tous les menus : le littoral méditerranéen de la France et la Corse. */
export const NOM_ZONE_MEDITERRANEE = 'Pourtour méditerranéen (avec la Corse)';
/**
 * Massifs, proposés dans les menus de zone comme une région : les départements qui les portent, en tout ou en partie (plaines comprises :
 * Toulouse est dans la zone des Pyrénées). L'Ardèche et la Lozère sont à la fois dans les Cévennes et dans le Massif central.
 */
export const MASSIFS_DEPARTEMENTS: Record<string, string[]> = {
  Alpes: ['04', '05', '06', '38', '73', '74'],
  Pyrénées: ['09', '11', '31', '64', '65', '66'],
  Cévennes: ['07', '30', '48'],
  'Massif central': ['03', '07', '12', '15', '19', '23', '42', '43', '48', '63', '87'],
};
/** « dans les Alpes », « dans le Massif central ». */
export const DANS_LE_MASSIF: Record<string, string> = { Alpes: 'dans les Alpes', Pyrénées: 'dans les Pyrénées', Cévennes: 'dans les Cévennes', 'Massif central': 'dans le Massif central' };
const ZONES_HORS_REGION: Record<string, string[]> = {
  ...ANCIENNES_REGIONS_DEPARTEMENTS,
  [NOM_ZONE_MEDITERRANEE]: ['66', '11', '34', '30', '13', '83', '06', '2A', '2B'],
  ...MASSIFS_DEPARTEMENTS,
};
export const ANCIENNES_REGIONS: string[] = Object.keys(ANCIENNES_REGIONS_DEPARTEMENTS).sort((a, b) => a.localeCompare(b, 'fr'));

/** Codes des départements d'une région (actuelle ou ancienne), dans l'ordre de `DEPARTEMENTS_FR`. */
export function departementsDeLaRegion(region: string): string[] {
  const ancienne = ZONES_HORS_REGION[region];
  if (ancienne) return Object.keys(DEPARTEMENTS_FR).filter((code) => ancienne.includes(code));
  return Object.keys(DEPARTEMENTS_FR).filter((code) => REGION_PAR_DEPARTEMENT[code] === region);
}

/** Le département appartient-il à la région (actuelle ou ancienne) ? */
export function appartientARegion(code: string, region: string): boolean {
  const ancienne = ZONES_HORS_REGION[region];
  return ancienne ? ancienne.includes(code) : REGION_PAR_DEPARTEMENT[code] === region;
}

/** Nom d'une région actuelle ou ancienne reconnu par `departementsDeLaRegion`. */
export const estRegionConnue = (region: string) => REGIONS_FR.includes(region) || region in ZONES_HORS_REGION;

/**
 * Déclare une zone nommée (grande zone : Nord, Sud, NO, NE, SO, SE…) que les menus de zone proposent comme une région : sa valeur est
 * alors son nom, comme celle d'une région, et `departementsDeLaRegion` / `appartientARegion` la comprennent.
 */
export function enregistrerZoneNommee(nom: string, departements: string[]): void {
  ZONES_HORS_REGION[nom] = departements;
}
