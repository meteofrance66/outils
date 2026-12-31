/** Zones de la rétrospective : cadre et départements (à part de retro.ts, pour être lus aussi par retro-archives.ts sans import circulaire). */
export type ZoneRetro = 'france' | 'sud' | 'mediterranee' | 'occitanie' | 'po';

/** Cadre de chaque zone (degrés) : sud, nord, ouest, est ; null : toute la France. */
const CADRES_RETRO: Record<ZoneRetro, [number, number, number, number] | null> = {
  po: [42.32, 42.98, 1.68, 3.22],
  occitanie: [42.3, 45.1, -0.35, 4.9],
  sud: [42.3, 45.5, -1.85, 7.75],
  mediterranee: [42.3, 45.4, 1.65, 7.75],
  france: null,
};
/** Départements de la zone (toute la France : null). */
const DEPS_RETRO: Record<ZoneRetro, Set<string> | null> = {
  po: new Set(['66']),
  occitanie: new Set(['09', '11', '12', '30', '31', '32', '34', '46', '48', '65', '66', '81', '82']),
  // Sud : Occitanie, Provence-Alpes-Côte d'Azur, Ardèche et Drôme, Lot-et-Garonne, Landes et Pyrénées-Atlantiques.
  sud: new Set(['09', '11', '12', '30', '31', '32', '34', '46', '48', '65', '66', '81', '82', '04', '05', '06', '13', '83', '84', '07', '26', '47', '40', '64']),
  // Pourtour méditerranéen : les départements des épisodes méditerranéens, du Roussillon aux Alpes-Maritimes (sans la Corse).
  mediterranee: new Set(['66', '11', '34', '30', '48', '07', '26', '84', '13', '04', '83', '06']),
  france: null,
};

export const dansZoneRetro = (z: ZoneRetro, dep: string) => {
  const d = DEPS_RETRO[z];
  return !d || d.has(dep);
};
export const cadreRetro = (z: ZoneRetro) => CADRES_RETRO[z];
/** Départements de la zone (toute la France : null). */
export const departementsRetro = (z: ZoneRetro): string[] | null => (DEPS_RETRO[z] ? [...DEPS_RETRO[z]!] : null);
