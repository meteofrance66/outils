import { typographieFr } from './affiche-textes';
import type { EchelleSim } from './carte-sim-dessin';
import type { CasesClimat } from './fiche-climat';

/**
 * Affiche « … perd ses jours sans dégel » : nombre moyen de jours par hiver (juillet à juin) où la maximale ne dépasse pas 0°C
 * (ou, au choix, de jours de gel : minimale de 0°C ou moins), maille par maille de la réanalyse SIM2 de Météo-France, en 1961-1990
 * et en 1996-2025 ; l'hiver record et le dernier hiver de la zone. Fichier public/jours-sans-degel.json (hivers 1958-1959 à 2025-2026).
 */
export interface FichierSansDegel {
  source: string;
  /** Premier et dernier hiver complets (année de leur début). */
  premier: number;
  dernier: number;
  lat: number[];
  lon: number[];
  /** Département de chaque maille. */
  dep: string[];
  /** Par maille, en dixièmes de jour : sans dégel 1961-1990, 1996-2025, puis gel 1961-1990, 1996-2025. */
  mailles: [number, number, number, number][];
  /** Par département : nombre de mailles et moyenne de chaque hiver, en dixièmes de jour. */
  departements: Record<string, { n: number; sd: number[]; gel: number[] }>;
}
export type SorteGel = 'sd' | 'gel';
export const PERIODES = [[1961, 1990], [1996, 2025]] as const;

export const ECHELLES_GEL: Record<SorteGel, EchelleSim> = {
  sd: { seuils: [0, 10, 15, 20, 30], couleurs: ['#e6eef8', '#a9cbeb', '#6ba3d9', '#2f6fb8', '#123d7a'], libelles: ['moins de 10 j', '10 à 15', '15 à 20', '20 à 30', 'plus de 30 j'], titre: 'Jours sans dégel par hiver', dessous: true },
  gel: { seuils: [0, 30, 50, 70, 90], couleurs: ['#e6eef8', '#a9cbeb', '#6ba3d9', '#2f6fb8', '#123d7a'], libelles: ['moins de 30 j', '30 à 50', '50 à 70', '70 à 90', 'plus de 90 j'], titre: 'Jours de gel par hiver', dessous: true },
};
export const NOMS_GEL: Record<SorteGel, { court: string; long: string; definition: string }> = {
  sd: { court: 'jours sans dégel', long: 'Nombre moyen de jours par hiver où la température ne dépasse pas 0°C de toute la journée', definition: 'jour sans dégel : maximale de 0°C ou moins' },
  gel: { court: 'jours de gel', long: 'Nombre moyen de jours par hiver où la température descend à 0°C ou moins', definition: 'jour de gel : minimale de 0°C ou moins' },
};

export interface BilanSansDegel {
  sorte: SorteGel;
  /** Mailles de la zone. */
  idx: number[];
  /** Valeur de chaque maille (jours), pour chaque période. */
  avant: (number | null)[];
  apres: (number | null)[];
  moyenneAvant: number;
  moyenneApres: number;
  /** Évolution en % (négative : moins de jours). */
  evolution: number;
  record: { hiver: number; jours: number };
  dernier: { hiver: number; jours: number };
  premier: number;
}

export function bilanSansDegel(f: FichierSansDegel, sorte: SorteGel, dans: (dep: string) => boolean): BilanSansDegel | null {
  const k = sorte === 'sd' ? 0 : 2;
  const idx = f.dep.flatMap((d, i) => (dans(d) ? [i] : []));
  if (idx.length < 3) return null;
  const garder = new Set(idx);
  const valeur = (i: number, p: 0 | 1) => (garder.has(i) ? f.mailles[i][k + p] / 10 : null);
  const moyenne = (p: 0 | 1) => idx.reduce((s, i) => s + f.mailles[i][k + p] / 10, 0) / idx.length;
  // Chaque hiver de la zone : moyenne des départements, pondérée par leur nombre de mailles.
  const deps = Object.entries(f.departements).filter(([d]) => dans(d));
  const total = deps.reduce((s, [, x]) => s + x.n, 0);
  const hivers = Array.from({ length: f.dernier - f.premier + 1 }, (_, j) => deps.reduce((s, [, x]) => s + (x[sorte][j] / 10) * x.n, 0) / total);
  const j = hivers.indexOf(Math.max(...hivers));
  const [ma, mp] = [moyenne(0), moyenne(1)];
  return {
    sorte, idx,
    avant: f.mailles.map((_, i) => valeur(i, 0)),
    apres: f.mailles.map((_, i) => valeur(i, 1)),
    moyenneAvant: ma, moyenneApres: mp,
    evolution: ma > 0 ? Math.round((100 * (mp - ma)) / ma) : 0,
    record: { hiver: f.premier + j, jours: Math.round(hivers[j]) },
    dernier: { hiver: f.dernier, jours: Math.round(hivers.at(-1)!) },
    premier: f.premier,
  };
}

const virgule = (v: number) => v.toFixed(1).replace('.', ',');
export const hiver = (a: number) => `${a}-${a + 1}`;
const jours = (n: number) => `${n} jour${n > 1 ? 's' : ''}`;
/** « Le Grand Est perd ses jours sans dégel », « La France gagne… » (rare) ; `sujet` : la zone avec son article (« Le Grand Est »). */
export function titreSansDegel(b: BilanSansDegel, sujet: string): string {
  const verbe = b.evolution <= -5 ? 'perd' : b.evolution >= 5 ? 'gagne' : 'garde';
  return typographieFr(`${sujet} ${verbe} ses ${NOMS_GEL[b.sorte].court}`);
}
export const sousSansDegel = (s: SorteGel) => typographieFr(NOMS_GEL[s].long);
export const sourceSansDegel = (b: BilanSansDegel) =>
  typographieFr(`Source : Météo-France, réanalyse SIM2 (Safran, mailles de 8 km), hivers de juillet à juin, de ${hiver(b.premier)} à ${hiver(b.dernier.hiver)}. ${NOMS_GEL[b.sorte].definition.charAt(0).toUpperCase()}${NOMS_GEL[b.sorte].definition.slice(1)}.`);

export function casesSansDegel(b: BilanSansDegel): CasesClimat {
  return {
    annee: [
      { nom: 'Entre les deux périodes', valeur: `${b.evolution > 0 ? '+' : b.evolution < 0 ? '−' : ''}${Math.abs(b.evolution)} %`, detail: `de ${NOMS_GEL[b.sorte].court}`, ton: 'chaleur' },
      { nom: `${PERIODES[0][0]}-${PERIODES[0][1]}`, valeur: `${virgule(b.moyenneAvant)} j`, detail: 'par hiver en moyenne', ton: 'gel' },
      { nom: `${PERIODES[1][0]}-${PERIODES[1][1]}`, valeur: `${virgule(b.moyenneApres)} j`, detail: 'par hiver en moyenne', ton: 'pluie' },
      { nom: `Record : ${hiver(b.record.hiver)}`, valeur: jours(b.record.jours), detail: `l’hiver dernier, ${hiver(b.dernier.hiver)} : ${jours(b.dernier.jours)}`, ton: 'vent' },
    ],
    jours: [],
    records: [],
  };
}

export function texteSansDegel(b: BilanSansDegel, sujet: string, lieu: string): string {
  const nom = NOMS_GEL[b.sorte].court;
  return typographieFr([
    titreSansDegel(b, sujet),
    '',
    `${lieu.charAt(0).toUpperCase()}${lieu.slice(1)}, on comptait ${virgule(b.moyenneAvant)} ${nom} par hiver en moyenne de ${PERIODES[0][0]} à ${PERIODES[0][1]}, contre ${virgule(b.moyenneApres)} de ${PERIODES[1][0]} à ${PERIODES[1][1]} : ${b.evolution > 0 ? '+' : b.evolution < 0 ? '−' : ''}${Math.abs(b.evolution)} %.`,
    `L’hiver record est ${hiver(b.record.hiver)}, avec ${jours(b.record.jours)} en moyenne sur la zone. L’hiver dernier, ${hiver(b.dernier.hiver)}, en a compté ${jours(b.dernier.jours)}.`,
    '',
    `${NOMS_GEL[b.sorte].definition.charAt(0).toUpperCase()}${NOMS_GEL[b.sorte].definition.slice(1)}, hivers de juillet à juin.`,
    sourceSansDegel(b),
  ].join('\n'));
}
