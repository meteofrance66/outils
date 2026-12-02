import type { PaletteTheme } from './themes-carte';

export const COMPOSITIONS_THEMES = ['fete-peres', 'fete-meres', 'printemps', 'ete', 'automne', 'hiver'] as const;
export type CompositionTheme = typeof COMPOSITIONS_THEMES[number];

/** Palettes éditoriales : six identités, indépendantes des palettes partagées du catalogue. */
const palette = (fond: string, papier: string, encre: string, accent: string, terre: string, hors: string): PaletteTheme => ({
  fond, titreFond: papier, titreBord: accent, date: encre, sousTitre: encre, pied: encre,
  terre, contour: papier, hors, horsContour: accent,
});
export const PALETTES_ILLUSTREES: Record<CompositionTheme, PaletteTheme> = {
  'fete-peres': palette('linear-gradient(145deg, #173249 0%, #0c202f 100%)', '#eee7d8', '#e3ce9e', '#bca371', '#627c88', '#102735'),
  'fete-meres': palette('linear-gradient(145deg, #fcf7f1 0%, #eee1dc 100%)', '#fffaf4', '#694b50', '#ad7b79', '#d2bab4', '#f1e7e1'),
  printemps: palette('linear-gradient(150deg, #f8faf2 0%, #e1ece0 100%)', '#fffff7', '#355b4c', '#7f9e85', '#aec8b0', '#edf2e8'),
  ete: palette('linear-gradient(150deg, #f7f2e5 0%, #dcebee 100%)', '#fffaf0', '#245b66', '#bb8c52', '#d9c99e', '#dcebed'),
  automne: palette('linear-gradient(155deg, #f7eee2 0%, #e3cdb6 100%)', '#fff8ec', '#714a35', '#a16c43', '#c4a07e', '#eee0cf'),
  hiver: palette('linear-gradient(155deg, #eef5f7 0%, #cbdce5 100%)', '#fafdff', '#2a4c65', '#718fa6', '#9cb7c8', '#e1ecf1'),
};
// Sur le cartouche clair du thème bleu nuit, le titre reste bleu nuit (le pied reste doré).
PALETTES_ILLUSTREES['fete-peres'].date = '#173249';
PALETTES_ILLUSTREES['fete-peres'].sousTitre = '#425b6b';
export function compositionTheme(id: string): CompositionTheme | undefined {
  return COMPOSITIONS_THEMES.find((c) => c === id);
}
