/** Mots qui restent en minuscules dans un nom de lieu (« Saint-Martin-de-la-Porte », « Lyon Tete d'Or »). */
const PETITS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'sur', 'sous', 'en', 'et', 'au', 'aux', 'lès', 'd', 'l']);
const ABREVIATIONS: Record<string, string> = { st: 'Saint', ste: 'Sainte' };

/**
 * Nom d'une station Météo-France pour l'affichage : « BALAN_AERO » → « Balan Aero », « ST-MARTIN-DE-LA-PORTE » → « Saint-Martin-de-la-Porte »,
 * « LYON TETE D'OR » → « Lyon Tete d'Or ».
 */
export function nomPropre(n: string): string {
  const mots = n
    .trim()
    .replace(/[_ ]sapc$/i, '')
    .replace(/_/g, ' ')
    .toLowerCase()
    .split(/([\s\-'’(]+)/);
  let premier = true;
  return mots
    .map((m) => {
      if (!/\p{L}/u.test(m)) return m;
      const debut = premier;
      premier = false;
      if (ABREVIATIONS[m]) return ABREVIATIONS[m];
      if (!debut && PETITS.has(m)) return m;
      return m.charAt(0).toUpperCase() + m.slice(1);
    })
    .join('');
}
