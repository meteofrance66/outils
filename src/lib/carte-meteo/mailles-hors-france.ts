import HORS from './mailles-hors-france.json';

/** Carrés de la grille SIM entièrement à l'étranger (scripts/mailles-hors-france.mjs), par ligne de la grille. */
const lignes = new Map(Object.entries(HORS as Record<string, number[]>).map(([y, xs]) => [Number(y), new Set(xs)]));

/** Départements d'une maille du fichier de la grille, séparés par une espace ; vide à l'étranger : elle ne compte dans aucune moyenne. */
export const departementsMaille = (p: readonly [number, number, number, number, string[] | null]): string => (lignes.get(p[1])?.has(p[0]) ? '' : (p[4] ?? []).join(' '));
