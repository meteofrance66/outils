/**
 * Palettes des affiches d'observations : la température (palette-affiche.ts) et, pour la veille, la pluie, les rafales et l'ensoleillement.
 * Chaque palette donne la couleur d'une valeur, le dégradé et les repères de la légende, et une table pour colorier le fond pixel par pixel.
 * Comme pour la température, chaque repère de la légende occupe la même largeur : les valeurs courantes sont détaillées, les extrêmes resserrés.
 */
import { DEGRADE_LEGENDE, REPERES, T_TABLE_MIN, T_TABLE_PAS, rvbTemperature, tableCouleurs } from './palette-affiche';
import type { GrandeurVeille } from './obs-temperature';

export interface PaletteAffiche {
  rvb: (v: number) => [number, number, number];
  /** Dégradé CSS de la barre de légende. */
  degrade: string;
  /** Repères de la légende : valeur et position (0 = bord gauche, 1 = bord droit). */
  reperes: { t: number; pos: number }[];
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

/** Paliers de la pluie (mm) : du sable clair (sec) au bleu, puis au violet et au rose pour les fortes pluies. */
const PALIERS_PLUIE: [number, string][] = [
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
];
const PLUIE = paliers(PALIERS_PLUIE, 0.05);
const pluies = new Map([[1, PLUIE]]);
/** Palette de la pluie d'une longue période : les mêmes couleurs, paliers multipliés par `k`. */
export function palettePluie(k: number): PaletteAffiche {
  if (!pluies.has(k)) pluies.set(k, paliers(PALIERS_PLUIE.map(([v, c]) => [v * k, c]), 0.05 * k));
  return pluies.get(k)!;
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

export const PALETTES_VEILLE: Record<GrandeurVeille, PaletteAffiche> = { pluie: PLUIE, rafales: RAFALES, soleil: SOLEIL };

/** Unité, légende et textes de chaque grandeur de la veille. */
export const INFOS_VEILLE: Record<GrandeurVeille, { unite: string; legende: string; nom: string; decimales: number }> = {
  pluie: { unite: 'mm', legende: 'CUMUL DE PLUIE', nom: 'Cumuls de pluie relevés', decimales: 1 },
  rafales: { unite: 'km/h', legende: 'RAFALES MAXIMALES', nom: 'Rafales maximales relevées', decimales: 0 },
  soleil: { unite: 'h', legende: 'ENSOLEILLEMENT', nom: 'Durées d’ensoleillement relevées', decimales: 1 },
};
