/** Villes et zones de la carte des ombres, par ordre d'importance ; Perpignan est toujours affichée quand elle est dans la zone. */
export interface VilleOmbre { nom: string; lat: number; lon: number }
const V = (nom: string, lat: number, lon: number): VilleOmbre => ({ nom, lat, lon });
const EUROPE = [
  V('Perpignan', 42.7, 2.9), V('Paris', 48.86, 2.35), V('Londres', 51.51, -0.13), V('Madrid', 40.42, -3.7), V('Rome', 41.9, 12.5), V('Berlin', 52.52, 13.4),
  V('Athènes', 37.98, 23.73), V('Stockholm', 59.33, 18.07), V('Tromsø', 69.65, 18.96), V('Reykjavik', 64.15, -21.94), V('Lisbonne', 38.72, -9.14), V('Istanbul', 41.01, 28.98),
  V('Varsovie', 52.23, 21.01), V('Oslo', 59.91, 10.75), V('Helsinki', 60.17, 24.94), V('Dublin', 53.35, -6.26), V('Kiev', 50.45, 30.52), V('Bucarest', 44.43, 26.1),
  V('Vienne', 48.21, 16.37), V('Moscou', 55.76, 37.62), V('Alger', 36.75, 3.06), V('Copenhague', 55.68, 12.57), V('Belgrade', 44.79, 20.45), V('Rovaniemi', 66.5, 25.73),
  V('Tunis', 36.81, 10.18), V('Édimbourg', 55.95, -3.19), V('Bruxelles', 50.85, 4.35), V('Zurich', 47.37, 8.54), V('Séville', 37.39, -5.98), V('Riga', 56.95, 24.11),
];
const FRANCE = [
  V('Perpignan', 42.7, 2.9), V('Paris', 48.86, 2.35), V('Marseille', 43.3, 5.37), V('Lyon', 45.76, 4.84), V('Brest', 48.39, -4.49), V('Strasbourg', 48.57, 7.75),
  V('Lille', 50.63, 3.06), V('Bordeaux', 44.84, -0.58), V('Toulouse', 43.6, 1.44), V('Nantes', 47.22, -1.55), V('Nice', 43.71, 7.26), V('Ajaccio', 41.92, 8.74),
  V('Clermont-Ferrand', 45.78, 3.09), V('Cherbourg', 49.64, -1.62), V('Dijon', 47.32, 5.04), V('Biarritz', 43.48, -1.56), V('Tours', 47.39, 0.69), V('Reims', 49.26, 4.03),
  V('Limoges', 45.83, 1.26), V('Grenoble', 45.19, 5.72), V('Rennes', 48.11, -1.68), V('Montpellier', 43.61, 3.88), V('Nancy', 48.69, 6.18), V('Rouen', 49.44, 1.1),
  V('La Rochelle', 46.16, -1.15), V('Bourges', 47.08, 2.4), V('Besançon', 47.24, 6.02), V('Aurillac', 44.93, 2.44), V('Bastia', 42.7, 9.45), V('Le Mans', 48.0, 0.2),
];
export type IdZoneOmbre = 'europe' | 'ouest' | 'nord' | 'sud' | 'france';
export interface ZoneOmbre {
  id: IdZoneOmbre;
  nom: string;
  /** Écrit dans le titre. */
  ou: string;
  /** Points extrêmes à faire tenir dans l'image. */
  cadre: [number, number][];
  villes: VilleOmbre[];
}
export const ZONES_OMBRE: ZoneOmbre[] = [
  { id: 'europe', nom: 'Europe', ou: 'en Europe', cadre: [[35.5, -9], [36, 28], [64, -22], [70.5, 22], [55, 36]], villes: EUROPE },
  { id: 'france', nom: 'France', ou: 'en France', cadre: [[51.2, 2.5], [48.4, -5], [48.8, 8.3], [41.3, 9.3], [42.2, 0]], villes: FRANCE },
  { id: 'ouest', nom: 'Europe de l’Ouest', ou: 'en Europe de l’Ouest', cadre: [[36, -9.5], [58.5, -5], [54, 14], [37, 15]], villes: EUROPE },
  { id: 'nord', nom: 'Europe du Nord', ou: 'en Europe du Nord', cadre: [[54, 5], [54, 28], [71, 18], [70, 30], [60, 4]], villes: EUROPE },
  { id: 'sud', nom: 'Méditerranée', ou: 'autour de la Méditerranée', cadre: [[35, -9.5], [35, 29], [46.5, -2], [46.5, 26]], villes: EUROPE },
];
export const zoneOmbre = (id: IdZoneOmbre) => ZONES_OMBRE.find((z) => z.id === id) ?? ZONES_OMBRE[0];
