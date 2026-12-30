import { typographieFr } from './affiche-textes';
import type { EchelleSim } from './carte-sim-dessin';
import type { CasesClimat } from './fiche-climat';
import { PERIODES } from './jours-sans-degel';

/**
 * Affiche « Pluies extrêmes : plus fréquentes ? » : nombre de jours par an avec 50 mm ou plus, ou plus forte pluie d'un jour de l'année,
 * maille par maille de la réanalyse SIM2 de Météo-France (pluie et neige fondue), moyenne des années 1961-1990 et 1996-2025.
 * Fichier public/pluies-extremes-evolution.json (scripts/evolutions-sim2), années 1958 à 2025.
 */
export interface FichierPluiesExtremes {
  source: string;
  premier: number;
  dernier: number;
  lat: number[];
  lon: number[];
  dep: string[];
  /** Par maille : plus forte pluie d'un jour (moyenne des années, dixièmes de mm) 1961-1990, 1996-2025, puis jours de 50 mm par an (centièmes) 1961-1990, 1996-2025. */
  mailles: [number, number, number, number][];
  /** Par département et par année : plus forte pluie d'un jour du département (dixièmes de mm) et jours de 50 mm par maille (centièmes). */
  departements: Record<string, { n: number; rx: number[]; n50: number[] }>;
}
export type SortePluie = 'n50' | 'rx';

export const ECHELLES_PLUIES: Record<SortePluie, EchelleSim> = {
  n50: { seuils: [0, 0.1, 0.3, 0.6, 1, 2], couleurs: ['#eef5fb', '#bcd9ef', '#7fb4e0', '#3d84c6', '#1b4f9c', '#4b1d8c'], libelles: ['moins de 0,1', '0,1 à 0,3', '0,3 à 0,6', '0,6 à 1', '1 à 2', '2 et plus'], titre: 'Jours de 50 mm ou plus, par an', dessous: true },
  rx: { seuils: [0, 30, 40, 50, 70, 100], couleurs: ['#eef5fb', '#bcd9ef', '#7fb4e0', '#3d84c6', '#1b4f9c', '#4b1d8c'], libelles: ['moins de 30 mm', '30 à 40', '40 à 50', '50 à 70', '70 à 100', '100 mm et plus'], titre: 'Plus forte pluie d’un jour, moyenne des années', dessous: true },
};
export const NOMS_PLUIE: Record<SortePluie, { court: string; long: string }> = {
  n50: { court: 'jours de pluie de 50 mm ou plus', long: 'Nombre moyen de jours par an avec 50 mm de pluie ou plus' },
  rx: { court: 'plus forte pluie d’un jour', long: 'Plus forte pluie tombée en un jour dans l’année, en moyenne' },
};

export interface BilanPluies {
  sorte: SortePluie;
  avant: (number | null)[];
  apres: (number | null)[];
  moyenneAvant: number;
  moyenneApres: number;
  evolution: number;
  /** Année record de la zone : le plus de jours de 50 mm, ou la plus forte pluie d'un jour. */
  record: { annee: number; valeur: number };
  derniere: { annee: number; valeur: number };
  premier: number;
  dernier: number;
}

export function bilanPluies(f: FichierPluiesExtremes, sorte: SortePluie, dans: (dep: string) => boolean): BilanPluies | null {
  const [k, div] = sorte === 'rx' ? [0, 10] : [2, 100];
  const idx = f.dep.flatMap((d, i) => (dans(d) ? [i] : []));
  if (idx.length < 3) return null;
  const garder = new Set(idx);
  const moy = (j: number) => idx.reduce((s, i) => s + f.mailles[i][j] / div, 0) / idx.length;
  const deps = Object.entries(f.departements).filter(([d]) => dans(d));
  const total = deps.reduce((s, [, x]) => s + x.n, 0);
  // Par année : jours de 50 mm, moyenne des départements pondérée ; plus forte pluie d'un jour, la plus forte des départements.
  const annees = Array.from({ length: f.dernier - f.premier + 1 }, (_, j) =>
    sorte === 'rx' ? Math.max(...deps.map(([, x]) => x.rx[j] / 10)) : deps.reduce((s, [, x]) => s + (x.n50[j] / 100) * x.n, 0) / total
  );
  const j = annees.indexOf(Math.max(...annees));
  const [ma, mp] = [moy(k), moy(k + 1)];
  return {
    sorte,
    avant: f.mailles.map((m, i) => (garder.has(i) ? m[k] / div : null)),
    apres: f.mailles.map((m, i) => (garder.has(i) ? m[k + 1] / div : null)),
    moyenneAvant: ma,
    moyenneApres: mp,
    evolution: ma > 0 ? Math.round((100 * (mp - ma)) / ma) : 0,
    record: { annee: f.premier + j, valeur: annees[j] },
    derniere: { annee: f.dernier, valeur: annees.at(-1)! },
    premier: f.premier,
    dernier: f.dernier,
  };
}

const virgule = (v: number, d = 1) => v.toFixed(d).replace('.', ',');
export const valeurPluie = (s: SortePluie, v: number) => (s === 'rx' ? `${virgule(v)} mm` : `${virgule(v, 2)} j`);
const signe = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} %`;

export function titrePluies(b: BilanPluies, sujet: string): string {
  const quoi = b.sorte === 'n50' ? 'des pluies de 50 mm\nplus fréquentes' : 'des pluies extrêmes\nplus fortes';
  const quoiMoins = b.sorte === 'n50' ? 'des pluies de 50 mm\nmoins fréquentes' : 'des pluies extrêmes\nmoins fortes';
  return typographieFr(b.evolution >= 3 ? `${sujet} : ${quoi}` : b.evolution <= -3 ? `${sujet} : ${quoiMoins}` : `${sujet} : des pluies extrêmes\nstables depuis 1961`);
}
export const sousPluies = (s: SortePluie) => typographieFr(`${NOMS_PLUIE[s].long}, en ${PERIODES[0][0]}-${PERIODES[0][1]} et en ${PERIODES[1][0]}-${PERIODES[1][1]}`);
export const sourcePluies = (b: BilanPluies) =>
  typographieFr(`Source : Météo-France, réanalyse SIM2 (Safran, mailles de 8 km), pluie et neige fondue, années ${b.premier} à ${b.dernier}. Une valeur par carré de 8 km : une averse très localisée peut y être lissée.`);

export function casesPluies(b: BilanPluies): CasesClimat {
  const v = (x: number) => valeurPluie(b.sorte, x);
  return {
    annee: [
      { nom: 'Entre les deux périodes', valeur: signe(b.evolution), detail: b.sorte === 'n50' ? 'de jours de 50 mm' : 'sur la plus forte pluie', ton: 'chaleur' },
      { nom: `${PERIODES[0][0]}-${PERIODES[0][1]}`, valeur: v(b.moyenneAvant), detail: b.sorte === 'n50' ? 'par an et par carré' : 'en moyenne', ton: 'gel' },
      { nom: `${PERIODES[1][0]}-${PERIODES[1][1]}`, valeur: v(b.moyenneApres), detail: b.sorte === 'n50' ? 'par an et par carré' : 'en moyenne', ton: 'pluie' },
      { nom: `Record : ${b.record.annee}`, valeur: v(b.record.valeur), detail: `en ${b.derniere.annee} : ${v(b.derniere.valeur)}`, ton: 'vent' },
    ],
    jours: [],
    records: [],
  };
}

export function textePluies(b: BilanPluies, sujet: string, lieu: string): string {
  const v = (x: number) => valeurPluie(b.sorte, x);
  return typographieFr([
    titrePluies(b, sujet).replace('\n', ' '),
    '',
    b.sorte === 'n50'
      ? `${lieu.charAt(0).toUpperCase()}${lieu.slice(1)}, chaque carré de 8 km recevait en moyenne ${virgule(b.moyenneAvant, 2)} jour de pluie de 50 mm ou plus par an de ${PERIODES[0][0]} à ${PERIODES[0][1]}, contre ${virgule(b.moyenneApres, 2)} de ${PERIODES[1][0]} à ${PERIODES[1][1]} : ${signe(b.evolution)}.`
      : `${lieu.charAt(0).toUpperCase()}${lieu.slice(1)}, la plus forte pluie d’un jour de l’année atteignait en moyenne ${v(b.moyenneAvant)} de ${PERIODES[0][0]} à ${PERIODES[0][1]}, contre ${v(b.moyenneApres)} de ${PERIODES[1][0]} à ${PERIODES[1][1]} : ${signe(b.evolution)}.`,
    b.sorte === 'n50' ? `Année record : ${b.record.annee}, avec ${v(b.record.valeur)} par carré. En ${b.derniere.annee} : ${v(b.derniere.valeur)}.` : `Plus forte pluie d’un jour sur la zone : ${v(b.record.valeur)} en ${b.record.annee}. En ${b.derniere.annee} : ${v(b.derniere.valeur)}.`,
    '',
    'Les pluies extrêmes varient beaucoup d’une année à l’autre : une seule tempête peut faire une année record.',
    sourcePluies(b),
  ].filter((x, i, l) => x !== '' || l[i - 1] !== '').join('\n'));
}
