/**
 * Palettes des affiches d'observations : la température (palette-affiche.ts) et, pour la veille, la pluie, les rafales et l'ensoleillement.
 * Chaque palette donne la couleur d'une valeur, le dégradé et les repères de la légende, et une table pour colorier le fond pixel par pixel.
 * Comme pour la température, chaque repère de la légende occupe la même largeur : les valeurs courantes sont détaillées, les extrêmes resserrés.
 */
import { DEGRADE_LEGENDE, REPERES, T_TABLE_MIN, T_TABLE_PAS, rvbTemperature, tableCouleurs } from './palette-affiche';
import type { MesureJamais, VueJamais } from './jamais-vu';
import type { GrandeurVeille } from './obs-temperature';
import { classeSols, type VueSols } from './sols';

export interface PaletteAffiche {
  rvb: (v: number) => [number, number, number];
  /** Dégradé CSS de la barre de légende. */
  degrade: string;
  /** Repères de la légende : valeur et position (0 = bord gauche, 1 = bord droit). */
  reperes: { t: number; pos: number; /** Écrit à la place de la valeur. */ texte?: string }[];
  /** Repères courts : tous tiennent, même sur une légende étroite. */
  serres?: boolean;
  /** Grandeur étalée de 1 à plusieurs centaines (des jours) : le fond est interpolé et coloré après cette conversion ; `rvb` et `reperes` restent en valeurs. */
  convertir?: (v: number) => number;
  /** Table des couleurs, de `tableMin` au pas de `tablePas`. */
  tableMin: number;
  tablePas: number;
  table: () => Uint8Array;
}

export const PALETTE_TEMPERATURE: PaletteAffiche = { rvb: rvbTemperature, degrade: DEGRADE_LEGENDE, reperes: REPERES, tableMin: T_TABLE_MIN, tablePas: T_TABLE_PAS, table: tableCouleurs };

const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

/** Palette à paliers : chaque palier (valeur, couleur) est un repère de la légende, à intervalles égaux. */
function paliers(arrets: [number, string][], pas: number): PaletteAffiche {
  const n = arrets.length;
  const couleurs = arrets.map(([, c]) => hex(c));
  const rvb = (v: number): [number, number, number] => {
    if (v <= arrets[0][0]) return couleurs[0];
    for (let i = 1; i < n; i++) {
      if (v <= arrets[i][0]) {
        const f = (v - arrets[i - 1][0]) / (arrets[i][0] - arrets[i - 1][0]);
        const a = couleurs[i - 1];
        const b = couleurs[i];
        return [Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f), Math.round(a[2] + (b[2] - a[2]) * f)];
      }
    }
    return couleurs[n - 1];
  };
  // Les repères sont centrés dans des cases égales ; la barre va du milieu de la première case à celui de la dernière, prolongée d'une demi-case.
  const pos = (i: number) => (i + 0.5) / n;
  const degrade = `linear-gradient(90deg, ${arrets.map(([, c], i) => `${c} ${(pos(i) * 100).toFixed(1)}%`).join(', ')})`;
  const min = arrets[0][0];
  const max = arrets[n - 1][0];
  return {
    rvb,
    degrade,
    reperes: arrets.map(([t], i) => ({ t, pos: pos(i) })),
    tableMin: min,
    tablePas: pas,
    table: () => {
      const taille = Math.round((max - min) / pas) + 1;
      const table = new Uint8Array(taille * 3);
      for (let i = 0; i < taille; i++) table.set(rvb(min + i * pas), i * 3);
      return table;
    },
  };
}

/** Pluie (mm) : du sable clair (sec) au bleu, puis au violet et au rose pour les fortes pluies. */
const PLUIE = paliers(
  [
    [0, '#f3efe4'],
    [1, '#cfe6f2'],
    [2, '#9fd0ea'],
    [5, '#5fa8de'],
    [10, '#2f7fd0'],
    [20, '#2850b5'],
    [30, '#3a2c9c'],
    [50, '#6b1f9a'],
    [100, '#b0187a'],
    [200, '#e0115f'],
  ],
  0.05,
);

/** Pluie totale : 16 couleurs douces qui se fondent l'une dans l'autre (lilas, bleu, vert, jaune, orange, rouge, violet). */
const COULEURS_CUMUL = ['#e6d8f8', '#b99ae6', '#93cdf2', '#55abe8', '#286cc6', '#2b9db8', '#3fb68c', '#66c75f', '#a3d64c', '#f0e95a', '#fdca3e', '#f99a38', '#ee663e', '#d6323c', '#c23a94', '#86289a'];
const cumuls = new Map<string, PaletteAffiche>();
/** Palette fondue : 15 seuils à intervalles égaux dans la légende ; chaque couleur est pure au milieu de sa case, puis passe à la suivante. */
export function paletteCumul(seuils: number[]): PaletteAffiche {
  const cle = seuils.join();
  const connue = cumuls.get(cle);
  if (connue) return connue;
  const couleurs = COULEURS_CUMUL.map(hex);
  const n = couleurs.length;
  /** Place d'une valeur dans la légende, en cases (0 à n) : même calcul pour les bulles, le fond et la barre. */
  const place = (v: number) => {
    if (v <= 0) return 0;
    const i = seuils.findIndex((s) => v < s);
    if (i < 0) return Math.min(n, n - 1 + (v - seuils[n - 2]) / (seuils[n - 2] - seuils[n - 3]));
    const bas = i ? seuils[i - 1] : 0;
    return i + (v - bas) / (seuils[i] - bas);
  };
  const rvb = (v: number): [number, number, number] => {
    const x = Math.max(0, Math.min(n - 1, place(v) - 0.5));
    const i = Math.min(n - 2, Math.floor(x));
    const f = x - i;
    const [a, b] = [couleurs[i], couleurs[i + 1]];
    return [Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f), Math.round(a[2] + (b[2] - a[2]) * f)];
  };
  const pas = seuils[0] / 20;
  const p: PaletteAffiche = {
    rvb,
    degrade: `linear-gradient(90deg, ${COULEURS_CUMUL.map((c, i) => `${c} ${((i + 0.5) / n) * 100}%`).join(', ')})`,
    reperes: seuils.map((t, i) => ({ t, pos: (i + 1) / n })),
    tableMin: 0,
    tablePas: pas,
    table: () => {
      const taille = Math.round((2 * seuils[n - 2] - seuils[n - 3]) / pas) + 1;
      const table = new Uint8Array(taille * 3);
      for (let i = 0; i < taille; i++) table.set(rvb(i * pas), i * 3);
      return table;
    },
  };
  cumuls.set(cle, p);
  return p;
}

/** Rafales (km/h) : du vert pâle (vent faible) au jaune, à l'orange, au rouge, puis au violet pour les tempêtes. */
const RAFALES = paliers(
  [
    [0, '#eef3e6'],
    [30, '#cbe8b8'],
    [50, '#8fd08a'],
    [60, '#e6e25a'],
    [70, '#f7bf3a'],
    [80, '#f08a24'],
    [90, '#e2531c'],
    [100, '#c92a1f'],
    [120, '#99133a'],
    [150, '#6a1b6e'],
  ],
  0.25,
);

/** Ensoleillement (heures) : du gris (ciel couvert) au jaune, puis à l'orange pour les journées très ensoleillées. */
const SOLEIL = paliers(
  [
    [0, '#9aa3ad'],
    [1, '#c3c3b3'],
    [2, '#e3dcae'],
    [4, '#f3e18a'],
    [6, '#f8cf55'],
    [8, '#f6b22c'],
    [10, '#ef8f1a'],
    [12, '#dd6912'],
  ],
  0.02,
);

/** Soleil de deux jours additionnés : mêmes couleurs, deux fois plus d'heures. */
export const PALETTE_SOLEIL_2J: PaletteAffiche = paliers([[0, '#9aa3ad'], [2, '#c3c3b3'], [4, '#e3dcae'], [8, '#f3e18a'], [12, '#f8cf55'], [16, '#f6b22c'], [20, '#ef8f1a'], [24, '#dd6912']], 0.04);

/** Palette de durées (jours), étalée du jour même à plusieurs mois ou années : [jours, couleur, légende]. */
const paletteJours = (arrets: [number, string, string][]): PaletteAffiche => {
  const convertir = (v: number) => Math.log1p(Math.max(0, v));
  const p = paliers(arrets.map(([v, c]) => [convertir(v), c]), 0.02);
  return { ...p, rvb: (v) => p.rvb(convertir(v)), convertir, reperes: p.reperes.map((r, i) => ({ t: arrets[i][0], pos: r.pos, texte: arrets[i][2] })) };
};

/** Jours sans gel : bleu quand le gel est récent, crème vers un mois, orange vers un an, puis rouge. */
export const PALETTE_GEL = paletteJours([
  [0, '#1d4f9c', 'gel'],
  [3, '#3f86cf', '3 j'],
  [7, '#86bfe6', '7 j'],
  [15, '#c3e0ef', '15 j'],
  [30, '#f6f1df', '1 mois'],
  [90, '#fbdf96', '3 mois'],
  [180, '#f8b758', '6 mois'],
  [365, '#ea7a36', '1 an'],
  [730, '#cc4430', '2 ans'],
  [1825, '#a01d31', '5 ans'],
  [3650, '#5f0f2e', '10 ans'],
]);

/** Jours sans pluie : bleu quand il vient de pleuvoir, crème vers une semaine, ocre puis brun quand la sécheresse dure. */
export const PALETTE_SEC = paletteJours([
  [0, '#1d4f9c', 'pluie'],
  [1, '#3f86cf', '1 j'],
  [3, '#9fcdea', '3 j'],
  [7, '#f6f1df', '7 j'],
  [15, '#fbdc8a', '15 j'],
  [30, '#f0a848', '1 mois'],
  [60, '#cf6a2c', '2 mois'],
  [90, '#9c3d1e', '3 mois'],
  [180, '#5a2214', '6 mois'],
]);

/** Risque de verglas, de 0 (aucun) à 4 (sévère) : mêmes couleurs que les cartes de risque. */
const VERGLAS = paliers([[0, '#eef1f4'], [1, '#f5c400'], [2, '#ff8c1a'], [3, '#e5191e'], [4, '#7b2cbf']], 0.02);
export const PALETTE_VERGLAS: PaletteAffiche = { ...VERGLAS, serres: true, reperes: VERGLAS.reperes.map((r, i) => ({ ...r, texte: ['aucun', 'faible', 'modéré', 'fort', 'sévère'][i] })) };

/** Écart à la normale (°C) : bleu au-dessous, blanc autour de zéro, rouge au-dessus ; symétrique. */
export const PALETTE_ECART = paliers(
  [
    [-10, '#08306b'],
    [-6, '#1f5fb0'],
    [-4, '#4a90d0'],
    [-2, '#93c4e6'],
    [-1, '#cfe3f0'],
    [0, '#f8f5ee'],
    [1, '#fbdcc0'],
    [2, '#f7b088'],
    [4, '#e5694a'],
    [6, '#c3252b'],
    [10, '#6b0a1e'],
  ],
  0.05,
);

/** Classes franches : une couleur entre deux seuils (inclus dans la classe au-dessus), un repère à chaque seuil, ou un texte par classe. */
/** `classe` : rang de la couleur d'une valeur, quand des seuils ne suffisent pas à le dire (bornes comprises d'un seul côté) ; les seuils placent alors la légende. */
function classes(seuils: number[], couleurs: string[], [tableMin, tableMax, pas]: [number, number, number], textes?: string[], classe?: (v: number) => number): PaletteAffiche {
  const teintes = couleurs.map(hex);
  const n = teintes.length;
  const rvb = (v: number) => teintes[classe ? classe(v) : seuils.filter((s) => v >= s).length];
  return {
    rvb,
    degrade: `linear-gradient(90deg, ${couleurs.map((c, i) => `${c} ${(i / n) * 100}% ${((i + 1) / n) * 100}%`).join(', ')})`,
    reperes: textes ? textes.map((texte, i) => ({ t: i, pos: (i + 0.5) / n, texte })) : seuils.map((t, i) => ({ t, pos: (i + 1) / n })),
    tableMin,
    tablePas: pas,
    table: () => {
      const taille = Math.round((tableMax - tableMin) / pas) + 1;
      const table = new Uint8Array(taille * 3);
      for (let i = 0; i < taille; i++) table.set(rvb(tableMin + i * pas), i * 3);
      return table;
    },
  };
}

/** Pluie par rapport à la normale (écart en %) : 8 couleurs franches, du brun-rouge (sec) au bleu nuit (très arrosé), sable autour de la normale. */
export const PALETTE_RAPPORT = classes([-50, -25, -10, 10, 25, 50, 100], ['#8c2413', '#c24c28', '#f2b27c', '#f4eedd', '#b5dbea', '#63add9', '#2668b3', '#152f6e'], [-100, 300, 1]);

/** Place parmi toutes les années (0 : la plus basse, 100 : la plus haute) ; record : rang 1 sur 65 années ou plus. */
function palettePlace(couleurs: string[]): PaletteAffiche {
  return classes([1.5, 5, 10, 20, 80, 90, 95, 98.5], couleurs, [0, 100, 0.25], ['record', '1/20', '1/10', '1/5', 'habituel', '1/5', '1/10', '1/20', 'record']);
}

/**
 * Sécheresse des sols : l'humidité (%), l'écart à la normale (%), la place parmi toutes les années (0 : jamais aussi sec, 100 : jamais aussi humide)
 * et les classes de Météo-France, d'après la place parmi les années de la normale (une année sur 25, 10, 5 au plus ; `classeSols`).
 */
export const PALETTES_SOLS: Record<VueSols, PaletteAffiche> = {
  humidite: classes([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], ['#6f1d10', '#a5371b', '#dd7a3e', '#e9a15c', '#f5cf8c', '#f5edc6', '#d2e4b4', '#9acb9f', '#5fb0ab', '#2a74a8', '#1b417f'], [0, 200, 1]),
  ecart: classes([-60, -40, -20, -10, 10, 20, 40, 60], ['#6f1d10', '#a5371b', '#dd7a3e', '#f2b27c', '#f4eedd', '#b5dbea', '#63add9', '#2668b3', '#152f6e'], [-100, 300, 1]),
  rarete: palettePlace(['#4a0f07', '#a5371b', '#dd7a3e', '#f2b27c', '#f4eedd', '#b5dbea', '#63add9', '#2668b3', '#152f6e']),
  // Sept repères courts : tous tiennent, même sur la légende étroite du 16:9.
  classes: { ...classes([4, 10, 20, 80, 90, 96], ['#a1170f', '#e8601c', '#f5bd3d', '#f4eedd', '#93c6e4', '#4a8bc9', '#1c447f'], [0, 100, 0.25], ['1/25', '1/10', '1/5', 'normale', '1/5', '1/10', '1/25'], classeSols), serres: true },
};

/** Du jamais vu : position des années sur l'échelle de `echelleAge` (un cran à 5, 10, 20 et 30 ans, record aux deux bouts). */
function paletteDepuis(couleurs: string[]): PaletteAffiche {
  const n = couleurs.length;
  const ages = [30, 20, 10, 5, 5, 10, 20, 30];
  return {
    ...classes([-4.999, -3.999, -2.999, -1.999, -0.999, 1, 2, 3, 4, 4.999], couleurs, [-5, 5, 0.02]),
    // Les années se lisent à la limite de deux couleurs, le record au milieu de la sienne.
    reperes: [{ t: 0, pos: 0.5 / n, texte: 'record' }, ...ages.map((t, i) => ({ t, pos: (i + 2) / n })), { t: 0, pos: 1 - 0.5 / n, texte: 'record' }],
    serres: true,
  };
}
/** Du jamais vu : pluie (brun : sec, bleu : arrosé) et température (bleu : froid, rouge : chaud), pour chaque vue. */
export const PALETTES_JAMAIS: Record<'pluie' | 'temperature', Record<Exclude<VueJamais, 'nombre'>, PaletteAffiche>> = {
  pluie: { depuis: paletteDepuis(['#4a0f07', '#7f2413', '#b5431f', '#e08a50', '#f5c79c', '#f4eedd', '#c3e0ec', '#83bfe0', '#3a77ba', '#24559c', '#13264f']), place: PALETTES_SOLS.rarete, ecart: PALETTE_RAPPORT },
  temperature: {
    depuis: paletteDepuis(['#0c1f4f', '#1f4f9a', '#3874b5', '#86bfe0', '#c8e2ee', '#f5f0e2', '#fbd5b4', '#f2a272', '#c8472d', '#971a1d', '#560912']),
    place: palettePlace(['#0c1f4f', '#2a62ad', '#63a6d6', '#b9dcea', '#f5f0e2', '#fbd0aa', '#ef9562', '#c93f2f', '#560912']),
    ecart: PALETTE_ECART,
  },
};

/** Jours de gel : crème sans gel, puis bleus et violet ; écart en jours et rangs, rouge quand il gèle moins, bleu quand il gèle plus. */
export const PALETTES_JOURS_GEL: Record<VueJamais, PaletteAffiche> = {
  nombre: paliers([[0, '#fbf0d5'], [2, '#e6eee9'], [5, '#c6e0ed'], [10, '#9ccbe8'], [20, '#6aa9db'], [30, '#3f83c8'], [50, '#2560ab'], [80, '#1d4388'], [120, '#3c2c7c'], [200, '#5f1a6d']], 0.25),
  ecart: paliers([[-40, '#6b0a1e'], [-20, '#c3252b'], [-10, '#e5694a'], [-5, '#f7b088'], [-2, '#fbdcc0'], [0, '#f8f5ee'], [2, '#cfe3f0'], [5, '#93c4e6'], [10, '#4a90d0'], [20, '#1f5fb0'], [40, '#08306b']], 0.25),
  place: palettePlace(['#560912', '#c93f2f', '#ef9562', '#fbd0aa', '#f5f0e2', '#b9dcea', '#63a6d6', '#2a62ad', '#0c1f4f']),
  depuis: paletteDepuis(['#560912', '#971a1d', '#c8472d', '#f2a272', '#fbd5b4', '#f5f0e2', '#c8e2ee', '#86bfe0', '#3874b5', '#1f4f9a', '#0c1f4f']),
};
/** Jours de chaleur : crème sans chaleur, puis jaune, orange, rouge et violet sombre ; écart et rangs, bleu quand il y en a moins, rouge quand il y en a plus. */
export const PALETTES_JOURS_CHAUD: Record<VueJamais, PaletteAffiche> = {
  nombre: paliers([[0, '#f6f3ea'], [2, '#fdf0c0'], [5, '#fde08a'], [10, '#fcc257'], [20, '#f79a3c'], [30, '#ec6a2c'], [50, '#cf3a24'], [80, '#9c1b22'], [120, '#5c0f2b']], 0.25),
  // Jusqu'à 70 jours : l'année 2026 dépasse la normale de plus de 40 jours presque partout.
  ecart: paliers([[-70, '#08306b'], [-50, '#1f5fb0'], [-30, '#4a90d0'], [-15, '#93c4e6'], [-5, '#cfe3f0'], [0, '#f8f5ee'], [5, '#fbdcc0'], [15, '#f7b088'], [30, '#e5694a'], [50, '#b81f2a'], [70, '#560817']], 0.25),
  place: PALETTES_JAMAIS.temperature.place,
  depuis: PALETTES_JAMAIS.temperature.depuis,
};
/** Heures de froid des vergers : crème sans froid, puis bleus et violet ; écart rouge quand le froid manque, bleu quand il abonde. */
export const PALETTES_FROID: Record<'nombre' | 'ecart', PaletteAffiche> = {
  nombre: paliers([[0, '#fbf0d5'], [100, '#eef0df'], [200, '#cfe4ec'], [300, '#aed4ea'], [400, '#8cc0e4'], [600, '#5b9fd6'], [800, '#3a7fc4'], [1000, '#2560ab'], [1300, '#1d4388'], [1700, '#3c2c7c'], [2200, '#5f1a6d']], 2),
  ecart: paliers([[-400, '#6b0a1e'], [-300, '#a81826'], [-200, '#d1402f'], [-100, '#ef8a62'], [-50, '#fbcfae'], [0, '#f8f5ee'], [50, '#c3def0'], [100, '#7fb8e2'], [200, '#3a80c6'], [300, '#1f5aa8'], [400, '#08306b']], 2),
};
/** Énergie solaire : écart à la moyenne (%), gris-bleu quand il y en a moins, crème à la moyenne, du jaune au rouge quand il y en a plus ; énergie (kWh par m²), selon les valeurs de la carte. */
const SOLAIRE_ECART = paliers([[-20, '#2f3e63'], [-15, '#5a6d95'], [-10, '#93a3c2'], [-5, '#cdd5e3'], [0, '#f8f5ee'], [5, '#fde08a'], [10, '#fbb52f'], [15, '#ef7d1a'], [20, '#c23b0e']], 0.25);
export function paletteSolaire(vue: 'ecart' | 'kwh', valeurs: number[]): PaletteAffiche {
  if (vue === 'ecart' || !valeurs.length) return SOLAIRE_ECART;
  const couleurs = ['#5a6d95', '#93a3c2', '#d9dde3', '#fdf3c8', '#fde08a', '#fbb52f', '#ef7d1a', '#c23b0e'];
  const [min, max] = [Math.min(...valeurs), Math.max(...valeurs)];
  const pas = [5, 10, 20, 25, 50, 100, 200, 250].find((p) => Math.ceil(max / p) - Math.floor(min / p) < couleurs.length) ?? 500;
  const debut = Math.floor(min / pas) * pas;
  const n = Math.max(3, Math.ceil(max / pas) - Math.floor(min / pas) + 1);
  return paliers(Array.from({ length: n }, (_, i) => [debut + i * pas, couleurs[Math.round((i * (couleurs.length - 1)) / (n - 1))]]), pas / 40);
}
/** Pluie moins évaporation (mm) : brun quand il manque de l'eau, crème à l'équilibre, bleu quand il en reste ; resserrée vers zéro, pour un mois comme pour une année. */
export const PALETTES_EAU: Record<VueJamais, PaletteAffiche> = {
  nombre: paliers([[-800, '#4a0f07'], [-500, '#8c2413'], [-300, '#c24c28'], [-150, '#e59a5e'], [-50, '#f6d6ab'], [0, '#f6f1e2'], [50, '#cde5ef'], [150, '#8cc4e3'], [300, '#4a92cd'], [600, '#2560ab'], [1200, '#13264f']], 2),
  ecart: paliers([[-600, '#4a0f07'], [-400, '#8c2413'], [-200, '#c24c28'], [-100, '#e59a5e'], [-50, '#f6d6ab'], [0, '#f6f1e2'], [50, '#cde5ef'], [100, '#8cc4e3'], [200, '#4a92cd'], [400, '#2560ab'], [600, '#13264f']], 2),
  place: PALETTES_JAMAIS.pluie.place,
  depuis: PALETTES_JAMAIS.pluie.depuis,
};
/** Niveau des nappes : place parmi les autres années (0 : la plus basse, 100 : la plus haute), et évolution en un mois (cm), resserrée vers zéro. */
const NIVEAU_NAPPES = paliers([[0, '#4a0f07'], [10, '#a83a1f'], [25, '#e8a263'], [50, '#f6f1e2'], [75, '#8cc4e3'], [90, '#2f72bd'], [100, '#13264f']], 0.5);
const convertirMois = (v: number) => Math.sign(v) * Math.log1p(Math.abs(v) / 10);
const MOIS_NAPPES: [number, string, string][] = [[-500, '#4a0f07', '−5 m'], [-100, '#a83a1f', '−1 m'], [-50, '#d9743f', '−50 cm'], [-20, '#f2c48e', '−20 cm'], [0, '#f6f1e2', '0'], [20, '#b5daea', '+20 cm'], [50, '#6fb0da', '+50 cm'], [100, '#2f72bd', '+1 m'], [500, '#13264f', '+5 m']];
const EVOLUTION_NAPPES = paliers(MOIS_NAPPES.map(([v, c]) => [convertirMois(v), c]), 0.02);
export const PALETTES_NAPPES: Record<'niveau' | 'mois', PaletteAffiche> = {
  niveau: { ...NIVEAU_NAPPES, serres: true, reperes: NIVEAU_NAPPES.reperes.map((r, i) => ({ ...r, texte: ['record', 'très bas', 'bas', 'normal', 'haut', 'très haut', 'record'][i] })) },
  mois: { ...EVOLUTION_NAPPES, serres: true, rvb: (v) => EVOLUTION_NAPPES.rvb(convertirMois(v)), convertir: convertirMois, reperes: EVOLUTION_NAPPES.reperes.map((r, i) => ({ t: MOIS_NAPPES[i][0], pos: r.pos, texte: MOIS_NAPPES[i][2] })) },
};
export const paletteJamais = (mesure: MesureJamais, vue: VueJamais): PaletteAffiche =>
  mesure === 'gel' ? PALETTES_JOURS_GEL[vue] : mesure === 'chaud' ? PALETTES_JOURS_CHAUD[vue] : mesure === 'eau' ? PALETTES_EAU[vue] : PALETTES_JAMAIS[mesure === 'pluie' ? 'pluie' : 'temperature'][vue === 'nombre' ? 'ecart' : vue];

export const PALETTES_VEILLE: Record<GrandeurVeille, PaletteAffiche> = { pluie: PLUIE, rafales: RAFALES, soleil: SOLEIL };

/** Unité, légende et textes de chaque grandeur de la veille. */
export const INFOS_VEILLE: Record<GrandeurVeille, { unite: string; legende: string; nom: string; decimales: number }> = {
  pluie: { unite: 'mm', legende: 'CUMUL DE PLUIE', nom: 'Cumuls de pluie relevés', decimales: 1 },
  rafales: { unite: 'km/h', legende: 'RAFALES MAXIMALES', nom: 'Rafales maximales relevées', decimales: 0 },
  soleil: { unite: 'h', legende: 'ENSOLEILLEMENT', nom: 'Durées d’ensoleillement relevées', decimales: 1 },
};
