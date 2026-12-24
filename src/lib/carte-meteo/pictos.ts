import { ICONES_ALERTES } from './icones-alertes';

/** Pictos météo emoji, disponibles en plus des images (voir PICTOS_IMAGES ci-dessous). */
export const PICTOS_METEO = [
  '☀️',
  '🌤️',
  '⛅',
  '🌥️',
  '☁️',
  '🌦️',
  '🌧️',
  '⛈️',
  '🌩️',
  '🌨️',
  '❄️',
  '🌫️',
  '💨',
  '🌪️',
  '🌈',
  '🌙',
] as const;

/** Pictos personnalisés (images), fournis par l'utilisateur — stockés dans public/pictos/. */
export interface PictoImage {
  id: string; // ex. 'img:12'
  fichier: string; // chemin public, ex. '/pictos/12.png'
  label: string;
}

const LABELS_PICTOS_IMAGES: Record<number, string> = {
  1: 'Soleil',
  2: 'Brume',
  3: 'Brouillard',
  4: 'Pluie fine',
  5: 'Pluie faible',
  6: 'Pluie',
  7: 'Averses',
  8: 'Pluie soutenue',
  9: 'Pluie éparse',
  10: 'Pluie forte',
  11: 'Pluie forte (dense)',
  12: 'Orage',
  13: 'Neige faible',
  14: 'Pluie et neige mêlées',
  15: 'Neige',
  16: 'Neige forte',
  17: 'Éclaircies et pluie faible',
  18: 'Éclaircies, pluie et neige',
  19: 'Éclaircies et pluie forte',
  20: 'Éclaircies et neige',
  21: 'Éclaircies et pluie',
  22: 'Éclaircies et neige',
  23: 'Pluie et grêle',
  24: 'Éclaircies et orage',
  25: 'Éclaircies, orage et pluie',
  26: 'Orage et grêle',
  27: 'Orage',
  28: 'Pluie et grêle forte',
  29: 'Éclaircies, orage et grêle',
  30: 'Orage violent',
  31: 'Orage et pluie',
  32: 'Orage',
  99: 'Chaleur',
  100: 'Soleil',
  101: 'Peu nuageux',
  102: 'Nuageux',
  103: 'Couvert',
  104: 'Éclaircies',
  105: 'Peu nuageux',
  106: 'Très nuageux',
  107: 'Ciel voilé',
  109: 'Couvert et pluie faible',
  110: 'Couvert et pluie',
  111: 'Couvert et pluie forte',
};

/** Numéros des images présentes dans public/pictos (jeu fourni par l'utilisateur). */
const NUMEROS_PICTOS = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,99,100,101,102,103,104,105,106,107,109,110,111,201,202,203,204,205,206,207,208,209,210,211,212,213,214,215,216,217,218,219,220,221,222,223,224,225,226,227,228,229,230,231,232,250,251,252,253,254,255,256,257,259,260,261,299];

export const PICTOS_IMAGES: PictoImage[] = NUMEROS_PICTOS.map((n) => ({
  id: `img:${n}`,
  fichier: `/pictos/${n}.png`,
  label: LABELS_PICTOS_IMAGES[n] ?? `Picto ${n}`,
}));

/**
 * Meteocons (Bas Milius, licence MIT) : icônes météo libres de droits, stockées dans public/pictos-meteocons/.
 * « ciel-voile » (soleil derrière un voile de nuages hauts) est dessiné dans le même style à partir de leur soleil :
 * le jeu n'a que des variantes « brume » (haze), qui ne rendent pas un ciel voilé.
 */
const METEOCONS: [string, string][] = [
  ['clear-day', 'Soleil'],
  ['ciel-voile', 'Ciel voilé'],
  ['mostly-clear-day', 'Peu nuageux'],
  ['partly-cloudy-day', 'Éclaircies'],
  ['overcast-day', 'Nuageux'],
  ['overcast-day-gris', 'Nuageux (nuage gris)'],
  ['cloudy', 'Nuages'],
  ['overcast', 'Couvert'],
  ['mist', 'Brume'],
  ['fog', 'Brouillard'],
  ['haze', 'Brume sèche'],
  ['haze-day', 'Soleil et brume'],
  ['partly-cloudy-day-haze', 'Éclaircies et brume'],
  ['fog-day', 'Brouillard et soleil'],
  ['dust', 'Poussières'],
  ['smoke', 'Fumée'],
  ['wind', 'Vent'],
  ['drizzle', 'Bruine'],
  ['partly-cloudy-day-drizzle', 'Éclaircies et bruine'],
  ['rain', 'Pluie'],
  ['partly-cloudy-day-rain', 'Éclaircies et pluie'],
  ['overcast-rain', 'Couvert et pluie'],
  ['extreme-rain', 'Pluie forte'],
  ['extreme-day-rain', 'Pluie forte, éclaircies'],
  ['hail', 'Grêle'],
  ['partly-cloudy-day-hail', 'Éclaircies et grêle'],
  ['sleet', 'Pluie et neige mêlées'],
  ['partly-cloudy-day-sleet', 'Éclaircies, pluie et neige'],
  ['overcast-sleet', 'Couvert, pluie et neige'],
  ['snow', 'Neige'],
  ['partly-cloudy-day-snow', 'Éclaircies et neige'],
  ['overcast-snow', 'Couvert et neige'],
  ['extreme-snow', 'Neige forte'],
  ['thunderstorms', 'Orage'],
  ['thunderstorms-day', 'Orage, éclaircies'],
  ['thunderstorms-rain', 'Orage et pluie'],
  ['thunderstorms-day-rain', 'Orage et pluie, éclaircies'],
  ['thunderstorms-overcast', 'Orage, ciel couvert'],
  ['thunderstorms-hail', 'Orage et grêle'],
  ['thunderstorms-extreme', 'Orage violent'],
  ['tornado', 'Tornade'],
  ['clear-night', 'Nuit claire'],
  ['partly-cloudy-night', 'Nuit, nuages'],
  ['rainbow', 'Arc-en-ciel'],
  ['rainbow-clear', 'Arc-en-ciel et soleil'],
];

export const PICTOS_METEOCONS: PictoImage[] = METEOCONS.map(([nom, label]) => ({
  id: `mc:${nom}`,
  fichier: `/pictos-meteocons/${nom}.svg`,
  label,
}));

/** Icônes Alertes Météo (jeu maison, voir icones-alertes.ts), rangées par catégorie. */
export interface PictoAlertes extends PictoImage {
  categorie: string;
  motsCles: string;
}
export const PICTOS_ALERTES: PictoAlertes[] = ICONES_ALERTES.map(([nom, label, categorie, motsCles]) => ({
  id: `am:${nom}`,
  // ?v= : à augmenter quand un SVG change, pour passer outre le cache des navigateurs (1 h + 1 jour).
  fichier: `/pictos-alertes/${nom}.svg?v=7`,
  label,
  categorie,
  motsCles,
}));

/** Pictos propres au jeu Pro, absents du jeu classique (voir scripts/pictos-pro-extra.py) : [fichier, libellé, catégorie, mots-clés]. */
const EXTRAS_PRO: [string, string, string, string][] = [
  ['danger-glissante.png', 'Danger : route glissante', 'Dangers', 'verglas panneau triangle'],
  ['danger-neige.png', 'Danger : neige', 'Dangers', 'verglas flocon panneau triangle'],
  ['danger-inondation.png', 'Danger : route inondée', 'Dangers', 'inondation crue panneau triangle'],
  ['danger-orages.png', 'Danger : orages', 'Dangers', 'foudre éclair panneau triangle'],
  ['danger-vent.png', 'Danger : vent', 'Dangers', 'rafales manche à air panneau triangle'],
  ['danger-chaleur.png', 'Danger : température', 'Dangers', 'chaleur canicule froid thermomètre panneau triangle'],
  ['danger-attention.png', 'Danger : attention', 'Dangers', 'exclamation panneau triangle'],
  ['danger-brouillard.svg', 'Danger : brouillard', 'Dangers', 'brume visibilité panneau triangle'],
  ['danger-verglas.svg', 'Danger : verglas', 'Dangers', 'glace gel route panneau triangle'],
  ['danger-pluie.svg', 'Danger : fortes pluies', 'Dangers', 'pluie averse cumul panneau triangle'],
  ['danger-grele.svg', 'Danger : grêle', 'Dangers', 'grêlons orage panneau triangle'],
  ['danger-crue.svg', 'Danger : crue', 'Dangers', 'inondation maison rivière débordement panneau triangle'],
  ['danger-vagues.svg', 'Danger : vagues-submersion', 'Dangers', 'mer houle littoral submersion panneau triangle'],
  ['danger-avalanche.svg', 'Danger : avalanche', 'Dangers', 'neige montagne panneau triangle'],
  ['danger-eboulement.svg', 'Danger : éboulement', 'Dangers', 'chute de pierres rochers glissement de terrain panneau triangle'],
  ['danger-tornade.svg', 'Danger : tornade', 'Dangers', 'trombe tourbillon vent panneau triangle'],
  ['danger-feux.svg', 'Danger : feux de forêt', 'Dangers', 'incendie feu flamme panneau triangle'],
  ['danger-canicule.svg', 'Danger : canicule', 'Dangers', 'chaleur soleil thermomètre panneau triangle'],
  ['danger-froid.svg', 'Danger : grand froid', 'Dangers', 'gel thermomètre flocon panneau triangle'],
  ['danger-arbre.svg', 'Danger : chute d’arbres', 'Dangers', 'vent tempête arbre panneau triangle'],
  ['goutte.svg', 'Goutte', 'Gouttes', 'pluie eau'],
  ['gouttes-2.svg', 'Deux gouttes', 'Gouttes', 'pluie eau'],
  ['gouttes-3.svg', 'Trois gouttes', 'Gouttes', 'pluie eau'],
  ['flocon.svg', 'Petit flocon', 'Petits flocons', 'neige'],
  ['flocons-2.svg', 'Deux petits flocons', 'Petits flocons', 'neige'],
  ['flocons-3.svg', 'Trois petits flocons', 'Petits flocons', 'neige'],
  ['fleche-n.svg', 'Flèche blanche vers le nord', 'Flèches blanches', 'direction vent haut'],
  ['fleche-ne.svg', 'Flèche blanche vers le nord-est', 'Flèches blanches', 'direction vent haut droite'],
  ['fleche-e.svg', 'Flèche blanche vers l’est', 'Flèches blanches', 'direction vent droite'],
  ['fleche-se.svg', 'Flèche blanche vers le sud-est', 'Flèches blanches', 'direction vent bas droite'],
  ['fleche-s.svg', 'Flèche blanche vers le sud', 'Flèches blanches', 'direction vent bas'],
  ['fleche-so.svg', 'Flèche blanche vers le sud-ouest', 'Flèches blanches', 'direction vent bas gauche'],
  ['fleche-o.svg', 'Flèche blanche vers l’ouest', 'Flèches blanches', 'direction vent gauche'],
  ['fleche-no.svg', 'Flèche blanche vers le nord-ouest', 'Flèches blanches', 'direction vent haut gauche'],
];
export const PICTOS_PRO_EXTRAS: PictoAlertes[] = EXTRAS_PRO.map(([fichier, label, categorie, motsCles]) => ({
  id: `ap:${fichier.replace(/\.\w+$/, '')}`,
  fichier: `/pictos-alertes-pro/${fichier}?v=2`,
  label,
  categorie,
  motsCles,
}));

/** Icônes Alertes-meteo-Pro : les mêmes icônes, contour sombre épais et couleurs franches (voir scripts/pictos-pro.mjs). */
export const PICTOS_ALERTES_PRO: PictoAlertes[] = [
  ...PICTOS_PRO_EXTRAS,
  ...ICONES_ALERTES.map(([nom, label, categorie, motsCles]) => ({
    id: `ap:${nom}`,
    fichier: `/pictos-alertes-pro/${nom}.svg?v=2`,
    label,
    categorie,
    motsCles,
  })),
];

/** Libellés des emojis, pour l'infobulle et la recherche. */
export const LIBELLES_EMOJIS: Record<string, string> = {
  '☀️': 'Soleil',
  '🌤️': 'Peu nuageux',
  '⛅': 'Éclaircies',
  '🌥️': 'Nuageux',
  '☁️': 'Couvert',
  '🌦️': 'Averses',
  '🌧️': 'Pluie',
  '⛈️': 'Orage et pluie',
  '🌩️': 'Orage',
  '🌨️': 'Neige',
  '❄️': 'Flocon, froid',
  '🌫️': 'Brouillard',
  '💨': 'Vent',
  '🌪️': 'Tornade',
  '🌈': 'Arc-en-ciel',
  '🌙': 'Nuit',
};

export type PictoMeteo = (typeof PICTOS_METEO)[number] | PictoImage['id'];

/** Pictos proposés avec les emojis par défaut, qui n'ont pas d'équivalent emoji (ciel voilé). */
export const PICTOS_DEFAUT_IMAGES: PictoImage[] = PICTOS_METEOCONS.filter((p) => p.id === 'mc:ciel-voile');
/** Ciel voilé : picto utilisé aussi avec les emojis (aucun emoji n'en donne l'idée). */
export const PICTO_VOILE: PictoMeteo = 'mc:ciel-voile';

export const PICTO_DEFAUT: PictoMeteo = '☀️';

/** Thèmes de cartes (Halloween, Noël, Pâques…) : chacun a son jeu de pictos (SVG du site, public/<dossier>/) et son décor (voir CarteRendu). */
export type ThemeCarte = 'halloween' | 'noel' | 'paques';
export const THEMES_CARTE: { id: ThemeCarte; prefixe: string; libelle: string; dossier: string }[] = [
  { id: 'halloween', prefixe: 'ha', libelle: '🎃 Halloween', dossier: 'pictos-halloween' },
  { id: 'noel', prefixe: 'no', libelle: '🎄 Noël', dossier: 'pictos-noel' },
  { id: 'paques', prefixe: 'pa', libelle: '🐰 Pâques', dossier: 'pictos-paques' },
];
const PREFIXES_THEMES = THEMES_CARTE.map((t) => `${t.prefixe}:`);
export const estPictoTheme = (picto: string) => PREFIXES_THEMES.some((p) => picto.startsWith(p));
/** Situations météo illustrées dans chaque thème (même nom de fichier dans chaque dossier). */
const SITUATIONS_THEME: [string, string][] = [
  ['clair', 'Ensoleillé'], ['eclaircies', 'Éclaircies'], ['nuage', 'Nuageux, couvert'], ['brouillard', 'Brouillard, brume'],
  ['pluie', 'Pluie'], ['forte-pluie', 'Forte pluie'], ['averses', 'Averses'], ['orage', 'Orage'], ['neige', 'Neige'], ['grele', 'Grêle'],
  ['vent', 'Vent'], ['nuit-claire', 'Nuit claire'], ['nuit-peu-nuageuse', 'Nuit peu nuageuse'], ['nuit-nuageuse', 'Nuit nuageuse'],
  ['nuit-brouillard', 'Nuit de brouillard'], ['gel', 'Gel, givre'], ['tempete', 'Tempête'], ['tornade', 'Tornade'],
];
export const PICTOS_PAR_THEME: Record<ThemeCarte, PictoImage[]> = Object.fromEntries(
  THEMES_CARTE.map((t) => [t.id, SITUATIONS_THEME.map(([nom, label]) => ({ id: `${t.prefixe}:${nom}`, fichier: `/${t.dossier}/${nom}.svg?v=2`, label: `${label} (${t.libelle.slice(3)})` }))])
) as Record<ThemeCarte, PictoImage[]>;
const TOUS_PICTOS_THEMES = Object.values(PICTOS_PAR_THEME).flat();

/** Icône Alertes Météo → situation illustrée du thème (les autres icônes restent telles quelles). */
const VERS_THEME: Record<string, string> = {
  soleil: 'clair', 'ciel-voile': 'eclaircies', 'peu-nuageux': 'eclaircies', eclaircies: 'eclaircies', nuageux: 'nuage', couvert: 'nuage',
  brume: 'brouillard', brouillard: 'brouillard', 'brouillard-givrant': 'brouillard',
  'nuit-claire': 'nuit-claire', 'nuit-peu-nuageuse': 'nuit-peu-nuageuse', 'nuit-nuageuse': 'nuit-nuageuse', 'nuit-brouillard': 'nuit-brouillard',
  bruine: 'pluie', 'pluie-faible': 'pluie', pluie: 'pluie', 'pluie-faible-gris': 'pluie', 'forte-pluie': 'forte-pluie', averses: 'averses', 'averses-gris': 'averses', 'averses-nuit': 'averses',
  'pluie-verglacante': 'gel', verglas: 'gel', gel: 'gel', givre: 'gel', 'pluie-neige': 'neige',
  orage: 'orage', 'orage-pluie': 'orage', 'averse-orageuse': 'orage', foudre: 'orage',
  grele: 'grele', 'forte-grele': 'grele', 'orage-grele': 'grele', 'averse-grele': 'grele', 'pluie-grele': 'grele', gresil: 'grele',
  'neige-faible': 'neige', neige: 'neige', 'forte-neige': 'neige', 'averses-neige': 'neige', 'tempete-neige': 'neige',
  vent: 'vent', rafales: 'vent', tempete: 'tempete', tornade: 'tornade',
};
export function enTheme(picto: string, theme: ThemeCarte): PictoMeteo {
  const nom = VERS_THEME[picto.replace(/^a[mp]:/, '')];
  const prefixe = THEMES_CARTE.find((t) => t.id === theme)!.prefixe;
  return nom ? `${prefixe}:${nom}` : picto;
}

export function estPictoImage(picto: string): boolean {
  return picto.startsWith('img:') || picto.startsWith('mc:') || picto.startsWith('am:') || picto.startsWith('ap:') || estPictoTheme(picto);
}

/** Picto de neige (emojis, images ou Meteocons) : on peut y afficher une altitude (ex. « 2000 m »). */
export function estPictoNeige(picto: string): boolean {
  if (picto === '🌨️' || picto === '❄️' || picto === '☃️') return true;
  if (picto.startsWith('mc:')) return /snow|sleet/.test(picto);
  if (picto.startsWith('am:') || picto.startsWith('ap:')) return /neige|blizzard/.test(picto);
  if (estPictoTheme(picto)) return /:neige$/.test(picto);
  if (picto.startsWith('img:')) return /neige/i.test(PICTOS_IMAGES.find((p) => p.id === picto)?.label ?? '');
  return false;
}

/** Altitude écrite dans les flocons « 800 », « 1000 »… (am:neige-flocon-1200 → « 1200 ») ; undefined pour les autres pictos. */
export function altitudeDuPicto(picto: string | undefined): string | undefined {
  return picto ? /neige-flocon-(\d+)$/.exec(picto)?.[1] : undefined;
}

/** `altitudeAffichee` : une altitude est déjà écrite sous le picto ; les flocons « 800 », « 1000 »… passent alors au flocon sans nombre, pour ne pas en montrer deux. */
export function cheminPictoImage(picto: string, altitudeAffichee = false): string | undefined {
  const jeu = picto.startsWith('mc:') ? PICTOS_METEOCONS : picto.startsWith('am:') ? PICTOS_ALERTES : picto.startsWith('ap:') ? PICTOS_ALERTES_PRO : estPictoTheme(picto) ? TOUS_PICTOS_THEMES : PICTOS_IMAGES;
  const fichier = jeu.find((p) => p.id === picto)?.fichier;
  return altitudeAffichee ? fichier?.replace(/neige-flocon-\d+\.svg/, 'neige-flocon-seul.svg') : fichier;
}

/** Jeu de pictos appliqué automatiquement à toute la carte : emojis, ou les images fournies (public/pictos). */
export type JeuPictos = 'emoji' | 'images' | 'meteocons' | 'alertes' | 'alertes-pro' | ThemeCarte;

/**
 * Code météo WMO → image du jeu fourni : ciel peu nuageux → soleil et petit nuage (101), nuageux → soleil et nuages (102),
 * couvert → nuages gris (103) ; le détail des variantes est modifiable picto par picto sur la carte.
 */
function pictoImageDepuisCode(code: number | null | undefined): PictoMeteo {
  if (code == null || code === 0 || code === 1) return 'img:1';
  if (code === 2) return 'img:102';
  if (code === 3) return 'img:103';
  if (code === 45 || code === 48) return 'img:3';
  if ([51, 53, 55, 56, 57].includes(code)) return 'img:4';
  if (code === 61 || code === 80) return 'img:5';
  if (code === 63 || code === 81) return 'img:6';
  if (code === 65 || code === 82) return 'img:10';
  if (code === 66 || code === 67) return 'img:14';
  if (code === 71 || code === 85) return 'img:13';
  if (code === 73) return 'img:15';
  if ([75, 77, 86].includes(code)) return 'img:16';
  if (code === 95) return 'img:12';
  if (code === 96 || code === 99) return 'img:26';
  return 'img:6';
}

/**
 * Code météo de type WMO → picto suggéré (emoji par défaut).
 * Table volontairement groupée par familles (WMO Weather interpretation codes).
 */
function meteoconsDepuisCode(code: number | null | undefined): PictoMeteo {
  if (code == null || code <= 1) return 'mc:clear-day';
  if (code === 2) return 'mc:partly-cloudy-day';
  if (code === 3) return 'mc:overcast';
  if (code === 45 || code === 48) return 'mc:fog';
  if (code >= 51 && code <= 57) return 'mc:drizzle';
  if (code === 65 || code === 82) return 'mc:extreme-day-rain';
  if (code === 66 || code === 67) return 'mc:sleet';
  if ([71, 73, 77, 85].includes(code)) return 'mc:snow';
  if (code === 75 || code === 86) return 'mc:extreme-snow';
  if (code === 95) return 'mc:thunderstorms-day';
  if (code === 96 || code === 99) return 'mc:thunderstorms-hail';
  return 'mc:rain';
}

/** Code météo WMO → icône Alertes Météo. */
function alertesDepuisCode(code: number | null | undefined): PictoMeteo {
  if (code == null || code <= 1) return 'am:soleil';
  if (code === 2) return 'am:eclaircies';
  if (code === 3) return 'am:couvert';
  if (code === 45 || code === 48) return 'am:brouillard';
  if (code >= 51 && code <= 55) return 'am:bruine';
  if (code === 56 || code === 57 || code === 66 || code === 67) return 'am:pluie-verglacante';
  if (code === 61) return 'am:pluie-faible';
  if (code === 65) return 'am:forte-pluie';
  if (code >= 80 && code <= 82) return code === 82 ? 'am:forte-pluie' : 'am:averses';
  if (code === 71 || code === 85) return 'am:neige-faible';
  if (code === 75 || code === 86) return 'am:forte-neige';
  if (code === 73 || code === 77) return 'am:neige';
  if (code === 95) return 'am:orage-pluie';
  if (code === 96 || code === 99) return 'am:orage-grele';
  return 'am:pluie';
}

/** Icône Alertes Météo → la même dans le jeu Alertes-meteo-Pro. */
const versPro = (picto: PictoMeteo): PictoMeteo => picto.replace(/^am:/, 'ap:');

export function pictoDepuisCodeMeteo(code: number | null | undefined, jeu: JeuPictos = 'emoji'): PictoMeteo {
  if (jeu === 'alertes-pro') return versPro(alertesDepuisCode(code));
  if (jeu === 'halloween' || jeu === 'noel' || jeu === 'paques') return enTheme(alertesDepuisCode(code), jeu);
  if (jeu === 'meteocons') return meteoconsDepuisCode(code);
  if (jeu === 'alertes') return alertesDepuisCode(code);
  if (jeu === 'images') return pictoImageDepuisCode(code);
  if (code == null) return '☀️';
  if (code === 0) return '☀️';
  if (code === 1) return '🌤️';
  if (code === 2) return '⛅';
  if (code === 3) return '☁️';
  if ([45, 48].includes(code)) return '🌫️';
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return '🌧️';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return '🌨️';
  if ([95, 96, 99].includes(code)) return '⛈️';
  return '🌦️';
}

/** Ce qui détermine le picto d'une période : ciel (%), cumul de pluie (mm), température (°C) et code météo du modèle. */
/**
 * Carte avec pictos : le picto « averses » du jeu Alertes (soleil, nuage et pluie) prend le nuage gris (« am:averses-gris »).
 * Les autres usages (vidéo, planches) gardent le nuage blanc ; les autres jeux et les autres pictos ne changent pas.
 */
export function averseNuageGris(picto: PictoMeteo, jeu: JeuPictos): PictoMeteo {
  if (jeu === 'alertes-pro' && picto === 'ap:averses') return 'ap:averses-gris';
  return jeu === 'alertes' && picto === 'am:averses' ? 'am:averses-gris' : picto;
}

/** Cumul minimal (mm) pour un picto de pluie ; en dessous, le picto suit la nébulosité (la neige garde son seuil de 0,3 mm). */
const SEUIL_PLUIE_MM = 1;

export interface EntreePicto {
  code: number | null;
  nuages: number | null;
  pluie: number | null;
  temperature: number | null;
  /** Ciel voilé : nuages hauts (cirrus) en nombre, peu de nuages bas et moyens (voir pointDepuisSerie). */
  voile?: boolean;
  /** Période de nuit (soirée, nuit) : lune et nuages de nuit au lieu du soleil. */
  nuit?: boolean;
}

const CODES_NEIGE = [71, 73, 75, 77, 85, 86];
/**
 * Le code météo d'une heure ne suffit pas : un code de neige (un seul pas de la série, le plus fort retenu sur la période) avec 10°C de maximale
 * donnait un picto de neige. Au-delà de 3°C de température (maximale du jour, de la période…), le code de neige est ignoré.
 */
const codeNeigeVraisemblable = (code: number | null, temperature: number | null) => code != null && CODES_NEIGE.includes(code) && (temperature == null || temperature <= 3);

/**
 * Picto d'une période d'après la nébulosité moyenne et les précipitations cumulées sur toute la période,
 * plutôt que le seul code météo d'une heure (trop instable : un picto « nuage » au milieu d'un après-midi dégagé).
 * Ordre : orage, neige, brouillard, pluie (selon le cumul), puis ciel (selon la nébulosité).
 * Sans nébulosité (données absentes), on retombe sur le code météo du modèle.
 */
export function pictoDepuisPrevision(e: EntreePicto, jeu: JeuPictos = 'emoji'): PictoMeteo {
  if (jeu === 'alertes-pro') return versPro(pictoDepuisPrevision(e, 'alertes'));
  if (jeu === 'halloween' || jeu === 'noel' || jeu === 'paques') return enTheme(pictoDepuisPrevision(e, 'alertes'), jeu);
  const { code, nuages, pluie, temperature } = e;
  const images = jeu === 'images';
  if (nuages == null && pluie == null) return pictoDepuisCodeMeteo(code != null && CODES_NEIGE.includes(code) && !codeNeigeVraisemblable(code, temperature) ? null : code, jeu);
  if (jeu === 'alertes') {
    const mm = pluie ?? 0;
    const ciel = nuages ?? 50;
    if (code != null && code >= 95) return code >= 96 ? 'am:orage-grele' : mm >= 2 ? 'am:orage-pluie' : ciel < 75 ? 'am:averse-orageuse' : 'am:orage';
    const precipite = mm >= 0.3;
    const neige = codeNeigeVraisemblable(code, temperature) || (precipite && temperature != null && temperature <= 1.5);
    if (neige && precipite) return mm >= 3 ? 'am:forte-neige' : ciel < 75 ? 'am:averses-neige' : 'am:neige';
    if ((code === 45 || code === 48) && !precipite) return e.nuit ? 'am:nuit-brouillard' : 'am:brouillard';
    if (precipite && mm >= SEUIL_PLUIE_MM) {
      if (mm >= 8) return 'am:forte-pluie';
      const averses = e.nuit ? 'am:averses-nuit' : 'am:averses';
      if (mm >= 2) return ciel < 75 ? averses : 'am:pluie';
      return ciel < 75 ? averses : 'am:pluie-faible';
    }
    if (e.nuit) return ciel < 20 ? 'am:nuit-claire' : ciel < 75 ? 'am:nuit-peu-nuageuse' : 'am:nuit-nuageuse';
    if (e.voile) return 'am:ciel-voile';
    if (ciel < 20) return 'am:soleil';
    if (ciel < 45) return 'am:peu-nuageux';
    if (ciel < 75) return 'am:eclaircies';
    return 'am:couvert';
  }
  if (jeu === 'meteocons') {
    const mm = pluie ?? 0;
    const ciel = nuages ?? 50;
    if (code != null && code >= 95) return code >= 96 ? 'mc:thunderstorms-hail' : mm >= 2 ? 'mc:thunderstorms-rain' : 'mc:thunderstorms-day';
    const precipite = mm >= 0.3;
    const neige = codeNeigeVraisemblable(code, temperature) || (precipite && temperature != null && temperature <= 1.5);
    if (neige && precipite) return mm >= 3 ? 'mc:extreme-snow' : ciel < 75 ? 'mc:partly-cloudy-day-snow' : 'mc:overcast-snow';
    if ((code === 45 || code === 48) && !precipite) return 'mc:fog';
    if (precipite && mm >= SEUIL_PLUIE_MM) {
      if (mm >= 8) return 'mc:extreme-day-rain';
      if (mm >= 2) return ciel < 75 ? 'mc:partly-cloudy-day-rain' : 'mc:rain';
      return ciel < 75 ? 'mc:partly-cloudy-day-drizzle' : 'mc:drizzle';
    }
    if (e.nuit) return ciel < 20 ? 'mc:clear-night' : ciel < 75 ? 'mc:partly-cloudy-night' : 'mc:overcast';
    if (e.voile) return PICTO_VOILE;
    if (ciel < 20) return 'mc:clear-day';
    if (ciel < 45) return 'mc:partly-cloudy-day';
    if (ciel < 75) return 'mc:overcast-day';
    return 'mc:overcast';
  }

  if (code != null && code >= 95) return images ? (code >= 96 ? 'img:26' : 'img:12') : '⛈️';
  const precipite = (pluie ?? 0) >= 0.3;
  const neige = codeNeigeVraisemblable(code, temperature) || (precipite && temperature != null && temperature <= 1.5);
  if (neige && precipite) return images ? ((pluie ?? 0) >= 3 ? 'img:16' : 'img:13') : '🌨️';
  if ((code === 45 || code === 48) && !precipite) return images ? 'img:3' : '🌫️';

  const ciel = nuages ?? 50;
  if (precipite && (pluie ?? 0) >= SEUIL_PLUIE_MM) {
    const mm = pluie ?? 0;
    if (mm >= 8) return images ? 'img:10' : '🌧️';
    if (mm >= 2) return images ? 'img:6' : '🌧️';
    // Faibles précipitations : ondées entre éclaircies si le ciel est en partie dégagé, sinon pluie faible.
    return ciel < 75 ? (images ? 'img:17' : '🌦️') : images ? 'img:4' : '🌧️';
  }

  // Voile de nuages hauts : le soleil passe, mais le ciel n'est ni dégagé ni nuageux (pas d'équivalent dans le jeu d'images).
  if (e.nuit && !images) return ciel < 45 ? '🌙' : '☁️';
  if (e.voile && !images) return PICTO_VOILE;
  if (ciel < 20) return images ? 'img:1' : '☀️';
  if (ciel < 45) return images ? 'img:101' : '🌤️';
  if (ciel < 75) return images ? 'img:102' : '⛅';
  // Couvert : nuages gris (103) ; les images 2 et 3 sont de la brume et du brouillard.
  return images ? 'img:103' : '☁️';
}
