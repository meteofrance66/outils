import LIEUX from './lieux-stations.json';

/** Communes qui ont donné leur nom à une station, par département : nom bien écrit et position du bourg (scripts/generer-lieux-stations.mjs). */
const lieux = LIEUX as unknown as Record<string, Record<string, [nom: string, lat: number, lon: number]>>;
const cle = (s: string) =>
  s.replace(/[_ ]sapc$/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\bst\b/g, 'saint').replace(/\bste\b/g, 'sainte');
/** Nom bien écrit d'une commune, quand il est le même dans tous les départements où il existe. */
let ecritures: Map<string, string | null> | null = null;
function ecriture(n: string): string | null {
  if (!ecritures) {
    ecritures = new Map();
    for (const dep of Object.values(lieux)) for (const [k, [nom]] of Object.entries(dep)) ecritures.set(k, ecritures.has(k) && ecritures.get(k) !== nom ? null : nom);
  }
  return ecritures.get(cle(n)) ?? null;
}

/**
 * Point où poser une station sur une carte : le bourg de la commune dont elle porte le nom (la station « PERPIGNAN » est à l'aéroport de
 * Rivesaltes, « BASTIA » à 18 km de la ville), ou la station elle-même si son nom n'est pas celui d'une commune proche.
 */
export function pointDuNom(s: { nom: string; dep: string; lat: number; lon: number }): { lat: number; lon: number } {
  const l = lieux[s.dep]?.[cle(s.nom)];
  if (!l) return { lat: s.lat, lon: s.lon };
  const km = Math.hypot((l[1] - s.lat) * 111.2, (l[2] - s.lon) * 111.2 * Math.cos((s.lat * Math.PI) / 180));
  return km <= 20 ? { lat: l[1], lon: l[2] } : { lat: s.lat, lon: s.lon };
}

/** Mots qui restent en minuscules dans un nom de lieu (« Saint-Martin-de-la-Porte », « Lyon Tete d'Or »). */
const PETITS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'sur', 'sous', 'en', 'et', 'au', 'aux', 'lès', 'd', 'l']);
const ABREVIATIONS: Record<string, string> = { st: 'Saint', ste: 'Sainte', pte: 'Pointe' };
/** Mots courants que la source écrit sans accent (« AERO », « ILE », « ST ETIENNE »). */
const ACCENTS: Record<string, string> = {
  aero: 'Aéro', aerodrome: 'Aérodrome', aeroport: 'Aéroport', ile: 'Île', iles: 'Îles', eglise: 'Église', etang: 'Étang', ecole: 'École',
  chateau: 'Château', cote: 'Côte', cotes: 'Côtes', foret: 'Forêt', etienne: 'Étienne', tete: 'Tête', radome: 'Radôme', orleans: 'Orléans',
  nimes: 'Nîmes', beziers: 'Béziers', perigueux: 'Périgueux', montelimar: 'Montélimar', angouleme: 'Angoulême', chalons: 'Châlons',
  macon: 'Mâcon', creteil: 'Créteil', crete: 'Crête', vallee: 'Vallée', evreux: 'Évreux', etretat: 'Étretat', remy: 'Rémy', hopital: 'Hôpital', vinca: 'Vinça', bear: 'Béar', ceret: 'Céret', dels: 'dels',
};

/**
 * Nom d'une station Météo-France pour l'affichage : « BALAN_AERO » → « Balan Aero », « ST-MARTIN-DE-LA-PORTE » → « Saint-Martin-de-la-Porte »,
 * « LYON TETE D'OR » → « Lyon Tete d'Or ».
 */
export function nomPropre(n: string): string {
  const connu = ecriture(n);
  if (connu) return connu;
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
