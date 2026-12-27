import type { Chiffre, IdCarte, Sujet } from './studio-presse';

/** Studio Presse : les thèmes, pour n'afficher que les sujets, chiffres et cartes d'un même sujet météo. */
export const THEMES_PRESSE = [
  ['temperatures', '🌡️', 'Températures'],
  ['chaleur', '🔥', 'Chaleur'],
  ['froid', '❄️', 'Froid et gel'],
  ['neige', '🌨️', 'Neige'],
  ['pluie', '🌧️', 'Pluie'],
  ['secheresse', '🏜️', 'Sécheresse et eau'],
  ['vent', '💨', 'Vent et tempêtes'],
  ['soleil', '☀️', 'Soleil et ciel'],
  ['records', '🏆', 'Records'],
  ['routes', '🚗', 'Routes'],
  ['previsions', '🔭', 'Prévisions'],
  ['climat', '📅', 'Climat et bilans'],
  ['ville', '🏙️', 'Une ville'],
  ['mer', '🌊', 'Mer'],
] as const;
export type ThemePresse = (typeof THEMES_PRESSE)[number][0];

/** Une carte peut répondre à plusieurs thèmes ; une nouvelle carte sans thème ne compile pas. */
export const THEMES_DES_CARTES: Record<IdCarte, ThemePresse[]> = {
  palmares: ['temperatures', 'chaleur', 'records', 'climat'],
  'palmares-froid': ['temperatures', 'froid', 'records', 'climat'],
  'deux-jours': ['temperatures', 'previsions'],
  'tableau-j1-j0': ['temperatures'],
  'tableau-j2-j1': ['temperatures'],
  direct: ['temperatures'],
  maxi: ['temperatures', 'chaleur'],
  mini: ['temperatures', 'froid'],
  tx: ['temperatures', 'chaleur'],
  tn: ['temperatures', 'froid'],
  variation: ['temperatures'],
  ecart: ['temperatures', 'climat'],
  'ecart-mois': ['temperatures', 'climat'],
  'record-maxi-jour': ['temperatures', 'chaleur', 'records'],
  'record-mini-jour': ['temperatures', 'froid', 'records'],
  'jour-passe': ['temperatures', 'climat'],
  'premier-40': ['chaleur', 'records', 'climat'],
  'jours-chaud': ['chaleur', 'climat'],
  'nuits-ville': ['chaleur', 'climat', 'ville'],
  'premieres-gelees': ['froid'],
  'gelee-blanche': ['froid', 'routes', 'previsions'],
  'sans-gel': ['froid'],
  'jours-gel': ['froid', 'climat'],
  froid: ['froid'],
  verglas: ['froid', 'routes', 'previsions'],
  chauffage: ['froid', 'chaleur', 'ville'],
  'derniere-neige': ['neige', 'climat'],
  'noel-blanc': ['neige', 'climat'],
  'pluie-neige': ['neige', 'pluie', 'previsions'],
  'pluie-jour': ['pluie'],
  pluie: ['pluie'],
  'pluie-totale': ['pluie', 'secheresse'],
  'pluie-normale': ['pluie', 'secheresse', 'climat'],
  aquaplanage: ['pluie', 'routes', 'previsions'],
  'jamais-pluie': ['pluie', 'secheresse', 'climat', 'records'],
  'jamais-pluie-annee': ['pluie', 'secheresse', 'climat', 'records'],
  'sans-pluie': ['secheresse', 'pluie'],
  sols: ['secheresse'],
  eau: ['secheresse', 'climat'],
  nappes: ['secheresse'],
  'croise-sols': ['secheresse', 'pluie', 'previsions'],
  'pluie-manque': ['secheresse', 'pluie', 'ville'],
  'croise-temps': ['temperatures', 'pluie', 'climat'],
  'rafales-jour': ['vent'],
  rafales: ['vent'],
  'vent-routes': ['vent', 'routes', 'previsions'],
  'risque-tempete': ['vent', 'previsions'],
  tempetes: ['vent', 'records', 'climat'],
  soleil: ['soleil'],
  'soleil-week-end': ['soleil', 'previsions'],
  'gris-anticyclone': ['soleil'],
  'ciel-gris': ['soleil', 'previsions'],
  'solaire-france': ['soleil', 'records'],
  'energie-solaire': ['soleil', 'ville'],
  reveillon: ['previsions'],
  'bilan-annee': ['climat', 'records'],
  'mois-annee': ['climat'],
  'bilan-passe': ['climat', 'temperatures', 'pluie'],
  'bilan-departement': ['climat'],
  'evolution-saisons': ['climat', 'temperatures'],
  'duree-saisons': ['climat', 'chaleur', 'froid'],
  'jamais-temperature': ['temperatures', 'climat', 'records'],
  'jamais-temperature-annee': ['temperatures', 'climat', 'records'],
  'histoire-station': ['climat', 'ville', 'records'],
  'bulles-annees': ['climat', 'ville'],
  'fiche-climat': ['climat', 'ville'],
};

/** Thèmes d'un sujet : ceux de sa carte, sauf un record (douceur ou froid) et une grande marée, reconnus à leur identifiant. */
export function themesDuSujet(s: Pick<Sujet, 'id' | 'carte'>): readonly ThemePresse[] {
  const record = /^records-(battus|prevus)-(\w+)-/.exec(s.id);
  if (record) return ['records', 'temperatures', record[2] === 'cold' ? 'froid' : 'chaleur', ...(record[1] === 'prevus' ? ['previsions' as const] : [])];
  if (s.id.startsWith('maree-')) return ['mer', 'previsions'];
  return s.carte ? THEMES_DES_CARTES[s.carte] : [];
}
export const themesDuChiffre = (c: Pick<Chiffre, 'id' | 'carte'>): readonly ThemePresse[] => (c.id === 'records' ? ['records'] : c.carte ? THEMES_DES_CARTES[c.carte] : []);
