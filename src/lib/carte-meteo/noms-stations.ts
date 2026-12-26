/** Mots qui restent en minuscules dans un nom de lieu (« Saint-Martin-de-la-Porte », « Lyon Tete d'Or »). */
const PETITS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'sur', 'sous', 'en', 'et', 'au', 'aux', 'lès', 'd', 'l']);
const ABREVIATIONS: Record<string, string> = { st: 'Saint', ste: 'Sainte', pte: 'Pointe' };
/** Mots courants que la source écrit sans accent (« AERO », « ILE », « ST ETIENNE »). */
const ACCENTS: Record<string, string> = {
  aero: 'Aéro', aerodrome: 'Aérodrome', aeroport: 'Aéroport', ile: 'Île', iles: 'Îles', eglise: 'Église', etang: 'Étang', ecole: 'École',
  chateau: 'Château', cote: 'Côte', cotes: 'Côtes', foret: 'Forêt', etienne: 'Étienne', tete: 'Tête', radome: 'Radôme', orleans: 'Orléans',
  nimes: 'Nîmes', beziers: 'Béziers', perigueux: 'Périgueux', montelimar: 'Montélimar', angouleme: 'Angoulême', chalons: 'Châlons',
  macon: 'Mâcon', creteil: 'Créteil', evreux: 'Évreux', etretat: 'Étretat', remy: 'Rémy', hopital: 'Hôpital', vinca: 'Vinça', bear: 'Béar', ceret: 'Céret', dels: 'dels',
};

/**
 * Nom d'une station Météo-France pour l'affichage : « BALAN_AERO » → « Balan Aero », « ST-MARTIN-DE-LA-PORTE » → « Saint-Martin-de-la-Porte »,
 * « LYON TETE D'OR » → « Lyon Tete d'Or ».
 */
export function nomPropre(n: string): string {
  const mots = n
    .trim()
    .replace(/[_ ]sapc$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s*-\s+|\s+-\s*/g, '-')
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
      if (ACCENTS[m]) return ACCENTS[m];
      return m.charAt(0).toUpperCase() + m.slice(1);
    })
    .join('');
}
