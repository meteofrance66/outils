/**
 * Thèmes du « Dossier complet » d'Une carte au choix, dans l'ordre des boutons, et le lien qui ouvre directement un dossier
 * (liens en haut du Studio Presse) : /outils/carte-meteo/carte-au-choix/?vue=dossier&theme=tempete.
 */
export const THEMES_DOSSIER_NOMS = [
  ['tempete', '🌪️ Tempête'],
  ['orages', '⛈️ Orages'],
  ['canicules', '🔥 Canicules'],
  ['pluies', '🌧️ Fortes pluies'],
  ['froid', '🥶 Vagues de froid'],
  ['neige', '🌨️ Neige'],
] as const;
export type ThemeDossier = (typeof THEMES_DOSSIER_NOMS)[number][0];

export const nomDossier = (id: ThemeDossier) => THEMES_DOSSIER_NOMS.find((t) => t[0] === id)![1];
export const lienDossier = (id: ThemeDossier) => `/outils/carte-meteo/carte-au-choix/?vue=dossier&theme=${id}`;
