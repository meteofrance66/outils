/** Neige ou pluie selon la température : mêmes règles pour les vidéos de montagne et la neige en 3D (1 mm d'eau = 1 cm de neige). */
/** Baisse de la température avec l'altitude (°C par m). */
export const GRADIENT = 0.006;
const PLUIE_DES = 2;
const NEIGE_SOUS = 0.5;
export const fractionNeige = (t: number) => (t <= NEIGE_SOUS ? 1 : t >= PLUIE_DES ? 0 : (PLUIE_DES - t) / (PLUIE_DES - NEIGE_SOUS));
/** Fonte et tassement (cm par heure et par degré au-dessus de 0 °C). */
export const FONTE = 0.055;
