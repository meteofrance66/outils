import { typographieFr } from './affiche-textes';
import type { EchelleSim } from './carte-sim-dessin';
import type { CasesClimat } from './fiche-climat';
import { hiver, PERIODES } from './jours-sans-degel';

/**
 * Affiche « Les gelées arrivent plus tard et partent plus tôt » : date de la première gelée de l'automne et de la dernière du printemps
 * (minimale de 0°C ou moins), maille par maille de la réanalyse SIM2 de Météo-France, médiane des hivers 1961-1990 et 1996-2025.
 * Fichier public/gelees-evolution.json (scripts/evolutions-sim2), hivers de juillet à juin, 1958-1959 à 2025-2026.
 */
export interface FichierGelees {
  source: string;
  premier: number;
  dernier: number;
  lat: number[];
  lon: number[];
  dep: string[];
  /** Par maille, jour depuis le 1er juillet (médiane) : première gelée 1961-1990, 1996-2025, dernière 1961-1990, 1996-2025 ; nul si moins d'un hiver sur deux gèle. */
  mailles: [number | null, number | null, number | null, number | null][];
  /** Par département et par hiver : moyenne des mailles qui ont gelé (nulle si moins de la moitié). */
  departements: Record<string, { n: number; premier: (number | null)[]; dernier: (number | null)[] }>;
}
export type SorteGelee = 'premier' | 'dernier';

/** Jour depuis le 1er juillet → « 8 novembre ». */
export const dateGelee = (r: number) => new Date(Date.UTC(2001, 6, 1) + Math.round(r) * 86_400_000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/^1 /, '1er ');
/** Rang du jour (depuis le 1er juillet) d'une date de l'année 2001-2002. */
const rang = (mois: number, jour: number) => Math.round((Date.UTC(mois >= 7 ? 2001 : 2002, mois - 1, jour) - Date.UTC(2001, 6, 1)) / 86_400_000);

const BLEUS = ['#123d7a', '#2f6fb8', '#6ba3d9', '#a9cbeb', '#d6e6f5', '#f3f0e6'];
export const ECHELLES_GELEES: Record<SorteGelee, EchelleSim> = {
  premier: { seuils: [0, rang(10, 15), rang(11, 1), rang(11, 15), rang(12, 1), rang(12, 15)], couleurs: BLEUS, libelles: ['avant le 15 oct.', '15 oct.-1er nov.', '1er-15 nov.', '15 nov.-1er déc.', '1er-15 déc.', 'après le 15 déc.'], titre: 'Date de la première gelée', dessous: true },
  dernier: { seuils: [0, rang(3, 1), rang(3, 15), rang(4, 1), rang(4, 15), rang(5, 1)], couleurs: [...BLEUS].reverse(), libelles: ['avant le 1er mars', '1er-15 mars', '15 mars-1er avr.', '1er-15 avr.', '15 avr.-1er mai', 'après le 1er mai'], titre: 'Date de la dernière gelée', dessous: true },
};
export const NOMS_GELEE: Record<SorteGelee, { court: string; long: string }> = {
  premier: { court: 'première gelée', long: 'Date habituelle de la première gelée de l’automne (minimale de 0°C ou moins)' },
  dernier: { court: 'dernière gelée', long: 'Date habituelle de la dernière gelée du printemps (minimale de 0°C ou moins)' },
};

export interface BilanGelees {
  sorte: SorteGelee;
  avant: (number | null)[];
  apres: (number | null)[];
  moyenneAvant: number;
  moyenneApres: number;
  /** Décalage en jours (positif : plus tard). */
  decalage: number;
  /** Autre gelée (pour la saison sans gel) : moyennes des deux périodes. */
  autreAvant: number;
  autreApres: number;
  /** Hiver le plus précoce (première) ou le plus tardif (dernière), et le dernier hiver. */
  record: { hiver: number; jour: number } | null;
  dernierHiver: { hiver: number; jour: number } | null;
  premier: number;
  dernier: number;
}

export function bilanGelees(f: FichierGelees, sorte: SorteGelee, dans: (dep: string) => boolean): BilanGelees | null {
  const k = sorte === 'premier' ? 0 : 2;
  const autre = sorte === 'premier' ? 2 : 0;
  const idx = f.dep.flatMap((d, i) => (dans(d) ? [i] : []));
  // Mailles qui gèlent dans les deux périodes : les moyennes comparent les mêmes carrés.
  const deux = idx.filter((i) => f.mailles[i].every((v) => v != null));
  if (deux.length < 3) return null;
  const garder = new Set(idx);
  const moy = (j: number) => deux.reduce((s, i) => s + f.mailles[i][j]!, 0) / deux.length;
  const deps = Object.entries(f.departements).filter(([d]) => dans(d));
  const hivers = Array.from({ length: f.dernier - f.premier + 1 }, (_, j) => {
    let s = 0;
    let n = 0;
    for (const [, x] of deps) {
      const v = x[sorte][j];
      if (v != null) {
        s += v * x.n;
        n += x.n;
      }
    }
    return n ? s / n : null;
  });
  const connus = hivers.flatMap((v, j) => (v == null ? [] : [{ hiver: f.premier + j, jour: Math.round(v) }]));
  // Première gelée : la plus précoce ; dernière : la plus tardive.
  const record = connus.length ? connus.reduce((a, b) => ((sorte === 'premier' ? b.jour < a.jour : b.jour > a.jour) ? b : a)) : null;
  const [ma, mp] = [moy(k), moy(k + 1)];
  return {
    sorte,
    avant: f.mailles.map((m, i) => (garder.has(i) ? m[k] : null)),
    apres: f.mailles.map((m, i) => (garder.has(i) ? m[k + 1] : null)),
    moyenneAvant: ma,
    moyenneApres: mp,
    decalage: Math.round(mp - ma),
    autreAvant: moy(autre),
    autreApres: moy(autre + 1),
    record,
    dernierHiver: hivers.at(-1) != null ? { hiver: f.dernier, jour: Math.round(hivers.at(-1)!) } : null,
    premier: f.premier,
    dernier: f.dernier,
  };
}

/** Saison sans gel (jours), de la dernière gelée du printemps à la première de l'automne. */
const saison = (premier: number, dernier: number) => Math.round(premier + 365 - dernier);
const joursDe = (n: number) => `${Math.abs(n)} jour${Math.abs(n) > 1 ? 's' : ''}`;

export function titreGelees(b: BilanGelees, sujet: string): string {
  if (b.sorte === 'premier') return typographieFr(b.decalage >= 2 ? `${sujet} : la première gelée\narrive ${joursDe(b.decalage)} plus tard` : b.decalage <= -2 ? `${sujet} : la première gelée\narrive ${joursDe(b.decalage)} plus tôt` : `${sujet} : la première gelée\narrive à la même date`);
  return typographieFr(b.decalage <= -2 ? `${sujet} : la dernière gelée\npart ${joursDe(b.decalage)} plus tôt` : b.decalage >= 2 ? `${sujet} : la dernière gelée\npart ${joursDe(b.decalage)} plus tard` : `${sujet} : la dernière gelée\npart à la même date`);
}
export const sousGelees = (s: SorteGelee) => typographieFr(`${NOMS_GELEE[s].long}, en ${PERIODES[0][0]}-${PERIODES[0][1]} et en ${PERIODES[1][0]}-${PERIODES[1][1]}`);
export const sourceGelees = (b: BilanGelees) =>
  typographieFr(`Source : Météo-France, réanalyse SIM2 (Safran, mailles de 8 km), hivers de ${hiver(b.premier)} à ${hiver(b.dernier)}. Date médiane des hivers de chaque période ; carrés blancs : moins d’un hiver sur deux gèle.`);

export function casesGelees(b: BilanGelees): CasesClimat {
  const [pa, da, pp, dp] = b.sorte === 'premier' ? [b.moyenneAvant, b.autreAvant, b.moyenneApres, b.autreApres] : [b.autreAvant, b.moyenneAvant, b.autreApres, b.moyenneApres];
  const gain = saison(pp, dp) - saison(pa, da);
  const nom = NOMS_GELEE[b.sorte].court;
  return {
    annee: [
      { nom: 'Décalage', valeur: `${b.decalage > 0 ? '+' : b.decalage < 0 ? '−' : ''}${joursDe(b.decalage)}`, detail: b.decalage > 0 ? 'plus tard' : b.decalage < 0 ? 'plus tôt' : 'même date', ton: 'chaleur' },
      { nom: `${PERIODES[0][0]}-${PERIODES[0][1]}`, valeur: dateGelee(b.moyenneAvant), detail: `${nom}, en moyenne`, ton: 'gel' },
      { nom: `${PERIODES[1][0]}-${PERIODES[1][1]}`, valeur: dateGelee(b.moyenneApres), detail: `${nom}, en moyenne`, ton: 'pluie' },
      { nom: 'Saison sans gel', valeur: `${gain > 0 ? '+' : gain < 0 ? '−' : ''}${joursDe(gain)}`, detail: `${saison(pp, dp)} jours au lieu de ${saison(pa, da)}`, ton: 'soleil' },
    ],
    jours: [],
    records: [],
  };
}

export function texteGelees(b: BilanGelees, sujet: string, lieu: string): string {
  const nom = NOMS_GELEE[b.sorte].court;
  const c = casesGelees(b).annee[3];
  return typographieFr([
    titreGelees(b, sujet).replace('\n', ' '),
    '',
    `${lieu.charAt(0).toUpperCase()}${lieu.slice(1)}, la ${nom} survenait en moyenne le ${dateGelee(b.moyenneAvant)} de ${PERIODES[0][0]} à ${PERIODES[0][1]}, contre le ${dateGelee(b.moyenneApres)} de ${PERIODES[1][0]} à ${PERIODES[1][1]}.`,
    `La saison sans gel, de la dernière gelée du printemps à la première de l’automne, compte maintenant ${c.detail} (${c.valeur}).`,
    b.record ? `${b.sorte === 'premier' ? 'Première gelée la plus précoce' : 'Dernière gelée la plus tardive'} : hiver ${hiver(b.record.hiver)}, vers le ${dateGelee(b.record.jour)} en moyenne sur la zone.` : '',
    b.dernierHiver ? `L’hiver dernier, ${hiver(b.dernierHiver.hiver)} : vers le ${dateGelee(b.dernierHiver.jour)}.` : '',
    '',
    'Gelée : minimale de 0°C ou moins. Les moyennes comptent les carrés qui gèlent au moins un hiver sur deux.',
    sourceGelees(b),
  ].filter((x, i, l) => x !== '' || l[i - 1] !== '').join('\n'));
}
