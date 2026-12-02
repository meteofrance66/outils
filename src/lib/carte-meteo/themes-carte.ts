import type { ThemeCarte } from './pictos';
import { PALETTES_ILLUSTREES, compositionTheme, type CompositionTheme } from './themes-illustres';

/**
 * Thèmes de carte au choix (150) : fêtes, saisons et mois, météo, nature, régions, sports, loisirs, animaux, ambiances.
 * Halloween, Noël et Pâques ont leurs pictos et leurs décors dessinés (voir pictos.ts et CarteRendu) ; les autres apportent
 * leurs couleurs (fond, titre, territoire) et leurs motifs (emojis posés autour de la France), avec les pictos habituels.
 */

/** Couleurs d'un thème : fond de la carte (CSS), cartouche du titre, territoire et départements voisins. */
export interface PaletteTheme {
  fond: string;
  titreFond: string;
  titreBord: string;
  date: string;
  sousTitre: string;
  pied: string;
  terre: string;
  contour: string;
  hors: string;
  horsContour: string;
}

const lineaire = (a: string, b: string, angle = 170) => `linear-gradient(${angle}deg, ${a} 0%, ${b} 100%)`;
const radial = (a: string, b: string, c: string) => `radial-gradient(ellipse at 70% 15%, ${a} 0%, ${b} 50%, ${c} 100%)`;
const BLANC = 'rgba(255, 255, 255, 0.95)';

const PALETTES = {
  nuit: { fond: radial('#1d3a6e', '#10244a', '#0a1530'), titreFond: 'rgba(10, 20, 45, 0.92)', titreBord: '#ffd84a', date: '#ffd84a', sousTitre: '#dbe8ff', pied: '#dbe8ff', terre: '#2f5d9e', contour: '#ffd84a', hors: '#0a1530', horsContour: '#6f8fc8' },
  hiver: { fond: lineaire('#e3f3ff', '#b5d8f2'), titreFond: BLANC, titreBord: '#6fb6e8', date: '#1e5f9a', sousTitre: '#3a7fb8', pied: '#1e4a72', terre: '#7fb3dc', contour: '#ffffff', hors: '#cfe6f7', horsContour: '#ffffff' },
  printemps: { fond: lineaire('#e3f6dc', '#fde6ef'), titreFond: BLANC, titreBord: '#7cc46a', date: '#3f8a35', sousTitre: '#c0527c', pied: '#3f5a35', terre: '#8fd17c', contour: '#ffffff', hors: '#cfe9c6', horsContour: '#ffffff' },
  ete: { fond: lineaire('#8fd3ff', '#ffe8a3'), titreFond: BLANC, titreBord: '#ffb020', date: '#e0611a', sousTitre: '#1f78b4', pied: '#5a3a10', terre: '#f2c14e', contour: '#ffffff', hors: '#bfe6ff', horsContour: '#ffffff' },
  automne: { fond: lineaire('#f7d9a8', '#d9895a'), titreFond: 'rgba(70, 30, 10, 0.9)', titreBord: '#ff9a2e', date: '#ffb347', sousTitre: '#ffe1b5', pied: '#3a1d08', terre: '#c8682c', contour: '#ffd59a', hors: '#e9b27c', horsContour: '#fff3e0' },
  rose: { fond: lineaire('#ffe6f0', '#ffc2d6'), titreFond: BLANC, titreBord: '#ff5c8a', date: '#d6336c', sousTitre: '#a61e4d', pied: '#7a1f3d', terre: '#ff8fb1', contour: '#ffffff', hors: '#ffd6e4', horsContour: '#ffffff' },
  rouge: { fond: radial('#b3123a', '#7a0d28', '#4a0818'), titreFond: 'rgba(60, 5, 20, 0.92)', titreBord: '#ffb3c6', date: '#ffffff', sousTitre: '#ffd6e0', pied: '#ffe4ea', terre: '#e03a5f', contour: '#ffd6e0', hors: '#4a0818', horsContour: '#ff9fb5' },
  tricolore: { fond: lineaire('#dce6ff', '#ffe0e0', 90), titreFond: BLANC, titreBord: '#0055a4', date: '#0055a4', sousTitre: '#ef4135', pied: '#1a2a5a', terre: '#6f93d6', contour: '#ffffff', hors: '#eef2fb', horsContour: '#c9d6f0' },
  or: { fond: radial('#2a2140', '#17122a', '#0d0a16'), titreFond: 'rgba(15, 10, 25, 0.92)', titreBord: '#e6c35c', date: '#f5d77a', sousTitre: '#fff3cf', pied: '#f5e6b8', terre: '#3d335c', contour: '#e6c35c', hors: '#0d0a16', horsContour: '#8c7a3c' },
  mer: { fond: lineaire('#6fcdf3', '#e6f7ff'), titreFond: BLANC, titreBord: '#1f9bd1', date: '#0d6e9a', sousTitre: '#e07a1a', pied: '#0b4a68', terre: '#e8c98a', contour: '#ffffff', hors: '#5cc3ec', horsContour: '#ffffff' },
  foret: { fond: lineaire('#2f5d3a', '#152e1c'), titreFond: 'rgba(15, 35, 20, 0.92)', titreBord: '#9ed36a', date: '#c9f29b', sousTitre: '#e8f5d6', pied: '#e8f5d6', terre: '#3f7d4a', contour: '#c9f29b', hors: '#11261a', horsContour: '#6fa86f' },
  montagne: { fond: lineaire('#a9d4f2', '#eef6fb'), titreFond: BLANC, titreBord: '#4a7ab0', date: '#2c5282', sousTitre: '#3f7d4a', pied: '#22384f', terre: '#8fbf8a', contour: '#ffffff', hors: '#d6e6f2', horsContour: '#ffffff' },
  lavande: { fond: lineaire('#ece2fb', '#c9b6ee'), titreFond: BLANC, titreBord: '#8a63c4', date: '#6b46a8', sousTitre: '#8a63c4', pied: '#3d2a66', terre: '#a98bdc', contour: '#ffffff', hors: '#ddd0f3', horsContour: '#ffffff' },
  soleil: { fond: radial('#fff6c0', '#ffd27a', '#ffad42'), titreFond: BLANC, titreBord: '#ff7a00', date: '#e0400a', sousTitre: '#a63d00', pied: '#5a2400', terre: '#ffcf5c', contour: '#ffffff', hors: '#ffe39a', horsContour: '#ffffff' },
  orage: { fond: lineaire('#3a3f58', '#1b1e2e'), titreFond: 'rgba(20, 22, 35, 0.92)', titreBord: '#ffe14d', date: '#ffe14d', sousTitre: '#d8dcef', pied: '#d8dcef', terre: '#4b5478', contour: '#ffe14d', hors: '#151826', horsContour: '#7a82a8' },
  pastel: { fond: lineaire('#e0f4ff', '#fde2ff'), titreFond: BLANC, titreBord: '#b48cf2', date: '#7c5cc4', sousTitre: '#e05fa8', pied: '#4a3a6a', terre: '#b9d8ff', contour: '#ffffff', hors: '#f0e8ff', horsContour: '#ffffff' },
  pelouse: { fond: 'repeating-linear-gradient(90deg, #3c9c48 0 60px, #348c40 60px 120px)', titreFond: BLANC, titreBord: '#1b5e20', date: '#1b5e20', sousTitre: '#2e7d32', pied: '#ffffff', terre: '#5cbf6a', contour: '#ffffff', hors: '#2f8a3b', horsContour: '#e8f5e9' },
  vintage: { fond: lineaire('#f3e6c8', '#e2cfa0'), titreFond: 'rgba(250, 243, 225, 0.95)', titreBord: '#8a6a3a', date: '#6b4a1f', sousTitre: '#8a6a3a', pied: '#4a3418', terre: '#c9a86a', contour: '#fff8e6', hors: '#eadbb8', horsContour: '#fff8e6' },
  neon: { fond: lineaire('#2b0a4a', '#0a0a2a'), titreFond: 'rgba(10, 5, 30, 0.92)', titreBord: '#ff2fd0', date: '#2ff5ff', sousTitre: '#ff9cf0', pied: '#c9f7ff', terre: '#3a1670', contour: '#2ff5ff', hors: '#0a0a2a', horsContour: '#ff2fd0' },
  espace: { fond: radial('#1a1450', '#0c0930', '#05030f'), titreFond: 'rgba(8, 6, 25, 0.92)', titreBord: '#8fa8ff', date: '#c9d6ff', sousTitre: '#ffd84a', pied: '#c9d6ff', terre: '#2c2a6e', contour: '#8fa8ff', hors: '#05030f', horsContour: '#4a4a8f' },
  aurore: { fond: 'linear-gradient(170deg, #0b2a3a 0%, #13604f 45%, #4a2a72 100%)', titreFond: 'rgba(5, 20, 28, 0.92)', titreBord: '#6cf2b4', date: '#6cf2b4', sousTitre: '#d4b8ff', pied: '#d8fff0', terre: '#1f4f63', contour: '#6cf2b4', hors: '#071a24', horsContour: '#5aa88f' },
  brume: { fond: lineaire('#e4e8ec', '#c7ced6'), titreFond: 'rgba(255, 255, 255, 0.92)', titreBord: '#8a96a3', date: '#4a5562', sousTitre: '#6b7785', pied: '#3a434d', terre: '#aab4bf', contour: '#ffffff', hors: '#d9dee3', horsContour: '#ffffff' },
  desert: { fond: lineaire('#ffe2a8', '#f0b866'), titreFond: BLANC, titreBord: '#d98a2b', date: '#b0601a', sousTitre: '#7a4a12', pied: '#5a3a10', terre: '#e9c27a', contour: '#ffffff', hors: '#f6d79a', horsContour: '#ffffff' },
  tropical: { fond: lineaire('#24c6b0', '#0e8a7a'), titreFond: BLANC, titreBord: '#ff7f50', date: '#e0602a', sousTitre: '#0e8a7a', pied: '#ffffff', terre: '#4fd18b', contour: '#ffffff', hors: '#1aa892', horsContour: '#c8fff3' },
  chocolat: { fond: lineaire('#8a5a3a', '#4a2c1a'), titreFond: 'rgba(50, 28, 15, 0.92)', titreBord: '#f2c58a', date: '#f2c58a', sousTitre: '#ffe9cc', pied: '#ffe9cc', terre: '#a8714a', contour: '#f2c58a', hors: '#3a2214', horsContour: '#c89a6a' },
  bleu: { fond: lineaire('#1f5fa8', '#0d3a70'), titreFond: BLANC, titreBord: '#1f5fa8', date: '#1f5fa8', sousTitre: '#2e2e2e', pied: '#ffffff', terre: '#4a86c8', contour: '#ffffff', hors: '#0d3a70', horsContour: '#8fb6e8' },
  catalan: { fond: lineaire('#ffe082', '#ffc93c'), titreFond: 'rgba(200, 16, 46, 0.94)', titreBord: '#ffd700', date: '#ffffff', sousTitre: '#ffe9a8', pied: '#7a0a1e', terre: '#e8b82e', contour: '#c8102e', hors: '#ffe9a8', horsContour: '#ffffff' },
  blanc: { fond: lineaire('#ffffff', '#f1ece3'), titreFond: BLANC, titreBord: '#d4b483', date: '#8a6a3a', sousTitre: '#b08a5a', pied: '#4a3a2a', terre: '#e3d5c0', contour: '#ffffff', hors: '#f6f2ec', horsContour: '#ffffff' },
} satisfies Record<string, PaletteTheme>;

type NomPalette = keyof typeof PALETTES;

export const CATEGORIES_THEMES = [
  'Fêtes et événements',
  'Saisons et mois',
  'Météo et ciel',
  'Nature',
  'Régions de France',
  'Sports',
  'Loisirs et gourmandises',
  'Animaux',
  'Ambiances',
] as const;
export type CategorieTheme = (typeof CATEGORIES_THEMES)[number];

export interface DefThemeCarte {
  id: string;
  /** Nom dans les menus, précédé de son emoji. */
  libelle: string;
  categorie: CategorieTheme;
  palette: PaletteTheme;
  /** Motifs (emojis) posés autour de la France ; vide pour les thèmes aux décors dessinés. */
  motifs: string[];
  /** Thèmes aux pictos dessinés (citrouilles, bonshommes de neige, poussins…) : leur jeu de pictos. */
  pictos?: ThemeCarte;
  /** Composition illustrée dédiée, indépendante des pictos météo. */
  composition?: CompositionTheme;
}

/** [id, libellé, palette, motifs séparés par des espaces] */
type Ligne = [string, string, NomPalette, string];

const LISTE: Record<CategorieTheme, Ligne[]> = {
  'Fêtes et événements': [
    ['nouvel-an', '🎆 Nouvel An', 'or', '🎆 🥂 🎉 ✨'],
    ['epiphanie', '👑 Épiphanie (galette des rois)', 'vintage', '👑 🥧 ✨'],
    ['chandeleur', '🥞 Chandeleur', 'vintage', '🥞 🍯 🍓'],
    ['saint-valentin', '💘 Saint-Valentin', 'rouge', '❤️ 💘 🌹 💌'],
    ['mardi-gras', '🎭 Mardi gras', 'neon', '🎭 🎊 🍩'],
    ['carnaval', '🎉 Carnaval', 'tropical', '🎉 🎭 🎊 🎈'],
    ['fete-grands-meres', '👵 Fête des grands-mères', 'rose', '👵 💐 ☕ 🧶'],
    ['journee-femmes', '💜 Journée des droits des femmes', 'lavande', '💜 🌷 ✊'],
    ['saint-patrick', '☘️ Saint-Patrick', 'foret', '☘️ 🍀 🎩'],
    ['poisson-avril', "🐟 Poisson d'avril", 'mer', '🐟 🐠 🎣'],
    ['premier-mai', '🌼 1er mai (muguet)', 'printemps', '🌼 🌿 💐'],
    ['fete-meres', '💐 Fête des mères', 'rose', '💐 🌸 💝 🌷'],
    ['fete-peres', '👔 Fête des pères', 'bleu', '👔 🏆 ☕ 🎁'],
    ['fete-voisins', '🏘️ Fête des voisins', 'ete', '🏘️ 🥗 🍹'],
    ['fete-musique', '🎶 Fête de la musique', 'neon', '🎸 🎶 🥁 🎤'],
    ['saint-jean', '🔥 Feux de la Saint-Jean', 'nuit', '🔥 ✨ 🌙'],
    ['quatorze-juillet', '🎆 14 Juillet', 'tricolore', '🎆 🎇 🥁 ✨'],
    ['rentree', '🎒 Rentrée scolaire', 'vintage', '🎒 ✏️ 📚 🍎'],
    ['fete-vendanges', '🍇 Fête des vendanges', 'automne', '🍇 🍷 🧺'],
    ['toussaint', '🕯️ Toussaint', 'brume', '🕯️ 🍂 🌼'],
    ['armistice', '🕊️ 11 Novembre', 'tricolore', '🕊️ 🎖️ 💐'],
    ['beaujolais', '🍷 Beaujolais nouveau', 'rouge', '🍷 🍇 🧀'],
    ['saint-nicolas', '🎅 Saint-Nicolas', 'hiver', '🎅 🍬 🎁'],
    ['fete-lumieres', '🕯️ Fête des lumières', 'nuit', '🕯️ ✨ 💡'],
    ['avent', "⭐ Calendrier de l'Avent", 'or', '🎁 🕯️ ⭐'],
    ['reveillon', '🥂 Réveillon', 'or', '🥂 🍾 ✨'],
    ['nouvel-an-chinois', '🐉 Nouvel An chinois', 'rouge', '🐉 🧧 🏮'],
    ['anniversaire', '🎂 Anniversaire', 'pastel', '🎂 🎈 🎁 🎉'],
    ['mariage', '💍 Mariage', 'blanc', '💍 💐 🕊️ 🥂'],
    ['naissance', '🍼 Naissance', 'pastel', '🍼 👶 🧸 ⭐'],
    ['jour-terre', '🌍 Jour de la Terre', 'foret', '🌍 🌱 ♻️'],
    ['fete-nature', '🌿 Fête de la nature', 'printemps', '🌿 🦋 🌳'],
  ],
  'Saisons et mois': [
    ['printemps', '🌷 Printemps', 'printemps', '🌷 🌸 🐝'],
    ['ete', '☀️ Été', 'ete', '☀️ 🏖️ 🍉'],
    ['automne', '🍂 Automne', 'automne', '🍂 🍁 🌰'],
    ['hiver', '❄️ Hiver', 'hiver', '❄️ ⛄ 🧣'],
    ['janvier', '🧣 Janvier', 'hiver', '❄️ 🧣 ☕'],
    ['fevrier', '💌 Février', 'hiver', '💌 ❄️ 🥞'],
    ['mars', '🌱 Mars', 'printemps', '🌱 🌦️ 🐣'],
    ['avril', '🌸 Avril', 'printemps', '🌸 🌦️ 🐟'],
    ['mai', '🌼 Mai', 'printemps', '🌼 🐝 🌿'],
    ['juin', '🍓 Juin', 'ete', '🍓 🌻 ☀️'],
    ['juillet', '🏖️ Juillet', 'mer', '🏖️ 🍦 ☀️'],
    ['aout', '🌻 Août', 'soleil', '🌻 🍉 😎'],
    ['septembre', '🍎 Septembre', 'automne', '🍎 🍇 🎒'],
    ['octobre', '🍄 Octobre', 'automne', '🍄 🍂 🌰'],
    ['novembre', '🌧️ Novembre', 'brume', '🌧️ 🍂 ☕'],
    ['decembre', '🎁 Décembre', 'hiver', '🎁 ❄️ ✨'],
    ['solstice-ete', "🌞 Solstice d'été", 'soleil', '🌞 ✨ 🔥'],
    ['vacances-ete', '🏝️ Grandes vacances', 'mer', '🏝️ ⛱️ 🕶️'],
    ['vacances-ski', '🎿 Vacances au ski', 'montagne', '🎿 ⛷️ 🏔️'],
  ],
  'Météo et ciel': [
    ['grand-soleil', '☀️ Grand soleil', 'soleil', '☀️ 😎 🌤️'],
    ['arc-en-ciel', '🌈 Arc-en-ciel', 'pastel', '🌈 ☁️ ✨'],
    ['orages', '⛈️ Orages', 'orage', '⚡ ⛈️ 🌩️'],
    ['pluie', '☔ Jour de pluie', 'brume', '☔ 🌧️ 💧'],
    ['neige', '🌨️ Neige', 'hiver', '❄️ 🌨️ ⛄'],
    ['grand-froid', '🥶 Grand froid', 'hiver', '🥶 🧊 ❄️'],
    ['canicule', '🥵 Canicule', 'soleil', '🥵 🔥 🌡️'],
    ['tempete', '🌪️ Tempête', 'orage', '🌬️ 🌊 🌪️'],
    ['brouillard', '🌫️ Brouillard', 'brume', '🌫️ 🌁 🦉'],
    ['grand-vent', '💨 Grand vent', 'montagne', '🍃 💨 🪁'],
    ['nuit-etoilee', '🌌 Nuit étoilée', 'espace', '✨ 🌟 🌙'],
    ['pleine-lune', '🌕 Pleine lune', 'nuit', '🌕 🦉 ✨'],
    ['etoiles-filantes', '🌠 Étoiles filantes', 'espace', '🌠 ✨ 🔭'],
    ['aurore', '🌌 Aurore boréale', 'aurore', '🌌 ✨ ❄️'],
    ['secheresse', '🏜️ Sécheresse', 'desert', '🏜️ 🌵 ☀️'],
    ['premieres-neiges', '⛄ Premières neiges', 'hiver', '⛄ ❄️ 🧤'],
  ],
  Nature: [
    ['foret', '🌲 Forêt', 'foret', '🌲 🍄 🦌'],
    ['montagne', '🏔️ Montagne', 'montagne', '🏔️ 🌲 🐐'],
    ['plage', '🏖️ Plage', 'mer', '🏖️ 🐚 ⛱️'],
    ['lavande', '💜 Champs de lavande', 'lavande', '💜 🐝 🌾'],
    ['tournesols', '🌻 Tournesols', 'ete', '🌻 🐝 ☀️'],
    ['vignes', '🍇 Vignobles', 'automne', '🍇 🍷 🌿'],
    ['champignons', '🍄 Champignons', 'foret', '🍄 🍂 🌰'],
    ['cerisiers', '🌸 Cerisiers en fleur', 'pastel', '🌸 🐦 ✨'],
    ['jardin', '🌷 Jardin', 'printemps', '🌷 🥕 🐌'],
    ['abeilles', '🐝 Abeilles et miel', 'soleil', '🐝 🍯 🌼'],
    ['papillons', '🦋 Papillons', 'pastel', '🦋 🌺 🌼'],
    ['fonds-marins', '🐠 Fonds marins', 'mer', '🐠 🐙 🐋'],
    ['prairie', '🐄 Prairie', 'printemps', '🐄 🌼 🌾'],
    ['desert', '🌵 Désert', 'desert', '🌵 🐪 ☀️'],
    ['jungle', '🌴 Jungle', 'tropical', '🌴 🦜 🐒'],
  ],
  'Régions de France': [
    ['bretagne', '⚓ Bretagne', 'bleu', '⚓ 🦞 🥞'],
    ['normandie', '🍏 Normandie', 'brume', '🐄 🍏 🧀'],
    ['provence', '🦗 Provence', 'lavande', '🦗 🌾 ☀️'],
    ['cote-azur', "🌴 Côte d'Azur", 'mer', '🌴 ⛵ 🌞'],
    ['corse', '⛰️ Corse', 'mer', '⛰️ 🐗 🌊'],
    ['pays-basque', '🌶️ Pays basque', 'rouge', '🌶️ 🏉 ⛰️'],
    ['pays-catalan', '☀️ Pays catalan', 'catalan', '☀️ 🍑 🌊'],
    ['alsace', '🥨 Alsace', 'vintage', '🥨 🏡 🍷'],
    ['savoie', '🧀 Savoie', 'montagne', '🧀 ⛷️ 🏔️'],
    ['pyrenees', '🐻 Pyrénées', 'montagne', '⛰️ 🐻 🌲'],
    ['paris', '🗼 Paris', 'nuit', '🗼 🥐 🎨'],
    ['loire', '🏰 Châteaux de la Loire', 'vintage', '🏰 🍷 🌿'],
    ['champagne', '🍾 Champagne', 'or', '🍾 🥂 🍇'],
    ['camargue', '🦩 Camargue', 'mer', '🐎 🦩 🌾'],
    ['auvergne', '🌋 Auvergne', 'foret', '🌋 🧀 🐄'],
    ['outre-mer', '🌺 Outre-mer', 'tropical', '🌺 🥥 🐢'],
  ],
  Sports: [
    ['football', '⚽ Football', 'pelouse', '⚽ 🏆 🥅'],
    ['rugby', '🏉 Rugby', 'pelouse', '🏉 🏆 💪'],
    ['cyclisme', '🚴 Cyclisme', 'ete', '🚴 🏔️ 🏁'],
    ['tennis', '🎾 Tennis', 'desert', '🎾 🏆 ✨'],
    ['ski', '⛷️ Ski', 'montagne', '⛷️ 🎿 🏂'],
    ['surf', '🏄 Surf', 'mer', '🏄 🌊 🌴'],
    ['voile', '⛵ Voile', 'bleu', '⛵ ⚓ 🌊'],
    ['basket', '🏀 Basket', 'soleil', '🏀 🏆 ✨'],
    ['petanque', '🎯 Pétanque', 'ete', '🎯 ☀️ 🍹'],
    ['randonnee', '🥾 Randonnée', 'montagne', '🥾 🗺️ 🏔️'],
    ['course-a-pied', '🏃 Course à pied', 'ete', '🏃 👟 🏅'],
    ['peche', '🎣 Pêche', 'bleu', '🎣 🐟 🛶'],
    ['equitation', '🏇 Équitation', 'vintage', '🏇 🐴 🏆'],
  ],
  'Loisirs et gourmandises': [
    ['vacances', '✈️ Vacances', 'mer', '✈️ 🧳 🌴'],
    ['camping', '⛺ Camping', 'foret', '⛺ 🔥 🌲'],
    ['pique-nique', '🧺 Pique-nique', 'printemps', '🧺 🥪 🍓'],
    ['barbecue', '🍖 Barbecue', 'automne', '🍖 🔥 🌭'],
    ['fromages', '🧀 Fromages', 'vintage', '🧀 🍇 🥖'],
    ['chocolat', '🍫 Chocolat', 'chocolat', '🍫 🍬 ☕'],
    ['glaces', '🍦 Glaces', 'pastel', '🍦 🍨 🍧'],
    ['cafe', '☕ Pause café', 'chocolat', '☕ 🥐 📰'],
    ['patisseries', '🧁 Pâtisseries', 'rose', '🧁 🍰 🍪'],
    ['cinema', '🎬 Cinéma', 'or', '🎬 🍿 🎞️'],
    ['jeux-video', '🎮 Jeux vidéo', 'neon', '🎮 👾 🕹️'],
    ['annees-80', '📼 Années 80', 'neon', '📼 🕹️ 📻'],
    ['cirque', '🎪 Cirque', 'rouge', '🎪 🤹 🎈'],
    ['fete-foraine', '🎡 Fête foraine', 'pastel', '🎡 🎠 🍭'],
  ],
  Animaux: [
    ['chats', '🐱 Chats', 'pastel', '🐱 🧶 🐾'],
    ['chiens', '🐶 Chiens', 'ete', '🐶 🦴 🐾'],
    ['ferme', '🐔 Animaux de la ferme', 'printemps', '🐔 🐷 🐮'],
    ['animaux-foret', '🦊 Animaux de la forêt', 'automne', '🦊 🦔 🦉'],
    ['banquise', '🐧 Banquise', 'hiver', '🐧 ❄️ 🐟'],
    ['dauphins', '🐬 Dauphins', 'mer', '🐬 🌊 🐚'],
    ['oiseaux', '🐦 Oiseaux', 'printemps', '🐦 🌳 🎶'],
    ['petites-betes', '🐞 Petites bêtes', 'printemps', '🐞 🐛 🐌'],
    ['chouettes', '🦉 Chouettes', 'nuit', '🦉 🌙 🍂'],
    ['savane', '🦁 Savane', 'desert', '🦁 🦒 🐘'],
  ],
  Ambiances: [
    ['romantique', '💕 Romantique', 'rose', '💕 🌹 ✨'],
    ['zen', '🧘 Zen', 'blanc', '🧘 🎋 🍵'],
    ['pirates', '⚓ Pirates', 'bleu', '⚓ 🦜 💰 🗺️'],
    ['espace', '🚀 Espace', 'espace', '🚀 🪐 👽'],
    ['far-west', '🤠 Far West', 'desert', '🤠 🌵 🐎'],
    ['moyen-age', '🏰 Moyen Âge', 'vintage', '🏰 🛡️ ⚔️'],
    ['magie', '🔮 Magie', 'lavande', '✨ 🔮 🪄'],
    ['contes-fees', '🧚 Contes de fées', 'pastel', '🧚 🏰 ⭐'],
    ['ecologie', '♻️ Écologie', 'foret', '♻️ 🌱 🚲'],
    ['ville-nuit', '🏙️ Ville la nuit', 'nuit', '🏙️ 🌃 ✨'],
    ['licornes', '🦄 Licornes', 'pastel', '🦄 🌈 ✨'],
    ['dinosaures', '🦕 Dinosaures', 'foret', '🦕 🦖 🌋'],
  ],
};

/** Halloween, Noël et Pâques : couleurs et décors dessinés (CarteRendu, globals.css), pictos à eux. */
const THEMES_DESSINES: DefThemeCarte[] = [
  { id: 'halloween', libelle: '🎃 Halloween', categorie: 'Fêtes et événements', palette: PALETTES.nuit, motifs: [], pictos: 'halloween' },
  { id: 'noel', libelle: '🎄 Noël', categorie: 'Fêtes et événements', palette: PALETTES.nuit, motifs: [], pictos: 'noel' },
  { id: 'paques', libelle: '🐰 Pâques', categorie: 'Fêtes et événements', palette: PALETTES.printemps, motifs: [], pictos: 'paques' },
];

export const THEMES: DefThemeCarte[] = [
  ...THEMES_DESSINES,
  ...CATEGORIES_THEMES.flatMap((categorie) =>
    LISTE[categorie].map(([id, libelle, palette, motifs]): DefThemeCarte => {
      const composition = compositionTheme(id);
      return { id, libelle, categorie, composition, palette: composition ? PALETTES_ILLUSTREES[composition] : PALETTES[palette], motifs: motifs.split(' ') };
    })
  ),
];

const PAR_ID = new Map(THEMES.map((t) => [t.id, t]));
export const themeCarte = (id: string | null | undefined): DefThemeCarte | null => (id ? PAR_ID.get(id) ?? null : null);
/** Thème aux décors dessinés (Halloween, Noël, Pâques). */
export const estThemeDessine = (id: string): id is ThemeCarte => id === 'halloween' || id === 'noel' || id === 'paques';
