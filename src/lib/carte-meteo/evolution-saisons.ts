import type { MoisZone } from '@/lib/graph/types';
import { typographieFr } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import { degres, milliers, type CaseClimat, type CasesClimat, type TonClimat } from './fiche-climat';

/**
 * Évolution du climat par saison (Actu, Studio Presse) : chaque hiver, printemps, été et automne depuis 1959, et la moyenne des 30 dernières années
 * comparée à celle des 30 premières. Valeurs mensuelles des stations de Météo-France, raccordées entre elles (module Graph, lib/graph/annees.ts) :
 * l'analyse SIM, sur grille, sous-estime le réchauffement (0,3 à 0,5°C de moins que les stations d'une période à l'autre), elle ne sert pas ici.
 */
export type MesureSaisons = 't' | 'r';
export type IdSaison = 'hiver' | 'printemps' | 'ete' | 'automne';
export const SAISONS: { id: IdSaison; nom: string; pluriel: string; ton: TonClimat; mois: number[] }[] = [
  { id: 'hiver', nom: 'Hiver', pluriel: 'hivers', ton: 'gel', mois: [-1, 0, 1] },
  { id: 'printemps', nom: 'Printemps', pluriel: 'printemps', ton: 'soleil', mois: [2, 3, 4] },
  { id: 'ete', nom: 'Été', pluriel: 'étés', ton: 'chaleur', mois: [5, 6, 7] },
  { id: 'automne', nom: 'Automne', pluriel: 'automnes', ton: 'vent', mois: [8, 9, 10] },
];
export const DEBUT_SAISONS = 1959;
const DUREE = 30;
const MIN_ANNEES = 26;

export interface EvolutionSaison {
  id: IdSaison;
  /** Une valeur par année depuis 1959 (°C ou mm) ; l'hiver porte l'année de son mois de janvier. */
  valeurs: (number | null)[];
  /** Moyenne des 30 premières et des 30 dernières années. */
  avant: number;
  apres: number;
  /** L'écart dépasse ce que donne le hasard d'une année à l'autre (deux erreurs types). */
  net: boolean;
  /** Année la plus chaude, ou la plus sèche. */
  record: { annee: number; v: number };
}
export interface Evolution {
  zone: string;
  mesure: MesureSaisons;
  /** Dernière année entière (automne fini) : fin des 30 dernières années. */
  fin: number;
  saisons: EvolutionSaison[];
  /** Les quatre saisons ensemble. */
  annee: { avant: number; apres: number };
}

const moyenne = (l: number[]) => l.reduce((s, x) => s + x, 0) / l.length;
const variance = (l: number[]) => {
  const m = moyenne(l);
  return l.reduce((s, x) => s + (x - m) ** 2, 0) / (l.length - 1);
};
const jours = (a: number, m: number) => new Date(Date.UTC(a, m + 1, 0)).getUTCDate();

/** Une saison : température moyenne (chaque mois selon ses jours) ou pluie totale ; nulle s'il manque un mois. */
export function valeurSaison(z: MoisZone, mesure: MesureSaisons, mois: number[], annee: number): number | null {
  let [somme, poids] = [0, 0];
  for (const m of mois) {
    const [a, k] = m < 0 ? [annee - 1, 11] : [annee, m];
    const v = z[mesure][a - z.debut]?.[k];
    if (v == null) return null;
    const p = mesure === 't' ? jours(a, k) : 1;
    somme += v * p;
    poids += p;
  }
  return mesure === 't' ? somme / poids : somme;
}

/** Nulle si trop d'années manquent pour comparer les deux périodes. */
export function calculerEvolution(z: MoisZone, zone: string, mesure: MesureSaisons): Evolution | null {
  const derniere = z.debut + z[mesure].length - 1;
  const series = SAISONS.map((s) => Array.from({ length: derniere - DEBUT_SAISONS + 1 }, (_, i) => valeurSaison(z, mesure, s.mois, DEBUT_SAISONS + i)));
  const nb = series[3].findLastIndex((v) => v != null) + 1;
  if (nb < 2 * DUREE) return null;
  const saisons: EvolutionSaison[] = [];
  for (const [i, valeurs] of series.entries()) {
    const connues = (l: (number | null)[]) => l.filter((v): v is number => v != null);
    const [a, b] = [connues(valeurs.slice(0, DUREE)), connues(valeurs.slice(nb - DUREE, nb))];
    if (a.length < MIN_ANNEES || b.length < MIN_ANNEES) return null;
    const [avant, apres] = [moyenne(a), moyenne(b)];
    let record = { annee: 0, v: mesure === 't' ? -Infinity : Infinity };
    valeurs.forEach((v, k) => {
      if (v != null && (mesure === 't' ? v > record.v : v < record.v)) record = { annee: DEBUT_SAISONS + k, v };
    });
    saisons.push({ id: SAISONS[i].id, valeurs, avant, apres, net: Math.abs(apres - avant) > 2 * Math.sqrt(variance(a) / a.length + variance(b) / b.length), record });
  }
  const annee = (c: 'avant' | 'apres') => (mesure === 't' ? moyenne(saisons.map((s) => s[c])) : saisons.reduce((s, x) => s + x[c], 0));
  return { zone, mesure, fin: DEBUT_SAISONS + nb - 1, saisons, annee: { avant: annee('avant'), apres: annee('apres') } };
}

/** « FR », « reg:Occitanie », « dep:66 ». */
export const nomZone = (zone: string) => (zone === 'FR' ? 'France' : zone.startsWith('reg:') ? zone.slice(4) : (DEPARTEMENTS_FR[zone.slice(4)] ?? zone.slice(4)));
const saison = (id: IdSaison) => SAISONS.find((s) => s.id === id)!;
/** « 2022 » ; l'hiver est à cheval sur deux années : « 2019-2020 ». */
export const anneeSaison = (id: IdSaison, a: number) => (id === 'hiver' ? `${a - 1}-${a}` : String(a));
export const periodes = (e: Evolution) => [`${DEBUT_SAISONS}-${DEBUT_SAISONS + DUREE - 1}`, `${e.fin - DUREE + 1}-${e.fin}`] as const;
const signe = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '');
const ecartDegres = (v: number) => {
  const r = Math.round(v * 10) / 10;
  return `${signe(r)}${degres(Math.abs(r))}`;
};
const ecartPourcent = (avant: number, apres: number) => {
  const p = Math.round((apres / avant - 1) * 100);
  return `${signe(p)}${Math.abs(p)}\u00a0%`;
};
/** Changement d'une période à l'autre : « +1,3°C », « −12 % ». */
export const changement = (e: Evolution, s: { avant: number; apres: number }) => (e.mesure === 't' ? ecartDegres(s.apres - s.avant) : ecartPourcent(s.avant, s.apres));
export const valeurTexte = (e: Pick<Evolution, 'mesure'>, v: number) => (e.mesure === 't' ? degres(v) : `${milliers(v)}\u00a0mm`);

/** Saison qui a le plus changé ; pour la pluie, seulement parmi les changements nets. */
export function saisonForte(e: Evolution): EvolutionSaison | null {
  const force = (s: EvolutionSaison) => Math.abs(e.mesure === 't' ? s.apres - s.avant : s.apres / s.avant - 1);
  return e.saisons.filter((s) => s.net).sort((a, b) => force(b) - force(a))[0] ?? null;
}
export function titreEvolution(e: Evolution): string {
  const s = saisonForte(e);
  const quoi = !s
    ? e.mesure === 't' ? 'des saisons qui changent peu' : 'pluie, pas de tendance nette'
    : e.mesure === 't'
      ? `les ${saison(s.id).pluriel} ont ${s.apres > s.avant ? 'gagné' : 'perdu'} ${degres(Math.abs(Math.round((s.apres - s.avant) * 10) / 10))}`
      : `${Math.abs(Math.round((s.apres / s.avant - 1) * 100))}\u00a0% de pluie en ${s.apres > s.avant ? 'plus' : 'moins'} ${s.id === 'printemps' ? 'au printemps' : `en ${saison(s.id).nom.toLocaleLowerCase('fr-FR')}`}`;
  return typographieFr(`${nomZone(e.zone)} :\n${quoi}`);
}
export const sousTitreEvolution = (e: Evolution) => typographieFr(`Années ${periodes(e)[1]} comparées à ${periodes(e)[0]} (année entière : ${changement(e, e.annee)})`);
export const pastilleEvolution = (e: Evolution) => `${e.mesure === 't' ? 'TEMPÉRATURE' : 'PLUIE'} 1959 → ${e.fin}`;
export const sourceEvolution = (e: Evolution) =>
  typographieFr(`Source : Météo-France, relevés mensuels des stations à moins de 800 m d’altitude, raccordés entre eux.${e.zone === 'FR' && e.mesure === 't' ? ' Niveau calé sur l’indicateur thermique national.' : ''} Hiver : décembre à février.`);

export function casesEvolution(e: Evolution): CasesClimat {
  const records: Record<IdSaison, string> = e.mesure === 't'
    ? { hiver: 'Hiver le plus doux', printemps: 'Printemps le + chaud', ete: 'Été le plus chaud', automne: 'Automne le + chaud' }
    : { hiver: 'Hiver le plus sec', printemps: 'Printemps le + sec', ete: 'Été le plus sec', automne: 'Automne le + sec' };
  const nombre = (v: number) => (e.mesure === 't' ? v.toFixed(1).replace('.', ',') : milliers(v));
  return {
    annee: e.saisons.map((s): CaseClimat => ({ nom: saison(s.id).nom, valeur: changement(e, s), detail: `${nombre(s.avant)} → ${valeurTexte(e, s.apres)}`, ton: saison(s.id).ton })),
    jours: [],
    records: e.saisons.map((s): CaseClimat => ({ nom: records[s.id], valeur: valeurTexte(e, s.record.v), detail: anneeSaison(s.id, s.record.annee), ton: saison(s.id).ton })),
  };
}

/** Moyenne de chaque décennie (la dernière s'arrête à l'année en cours) ; nulle s'il manque plus de deux années. */
export function decennies(e: Evolution): { nom: string; valeurs: (number | null)[] }[] {
  const l: { nom: string; valeurs: (number | null)[] }[] = [];
  for (let a = 1960; a <= e.fin; a += 10) {
    const fin = Math.min(a + 9, e.fin);
    l.push({
      nom: `${a}-${fin}`,
      valeurs: e.saisons.map((s) => {
        const v = s.valeurs.slice(a - DEBUT_SAISONS, fin - DEBUT_SAISONS + 1).filter((x): x is number => x != null);
        return v.length && v.length >= fin - a - 1 ? moyenne(v) : null;
      }),
    });
  }
  return l;
}

/** Texte prêt à publier. */
export function texteEvolution(e: Evolution): string {
  const [p1, p2] = periodes(e);
  const flous = e.saisons.filter((s) => !s.net).map((s) => saison(s.id).nom.toLocaleLowerCase('fr-FR'));
  return typographieFr(
    [
      titreEvolution(e).replace('\n', ' '),
      `${e.mesure === 't' ? 'Température moyenne' : 'Pluie'} des années ${p2}, comparée à ${p1} :`,
      ...e.saisons.map((s) => `- ${saison(s.id).nom} : ${changement(e, s)} (${valeurTexte(e, s.avant)} → ${valeurTexte(e, s.apres)})`),
      `Sur l’année entière : ${changement(e, e.annee)}.`,
      flous.length > 0 && `Changement trop petit pour conclure, d’une année à l’autre tout varie beaucoup : ${flous.join(', ')}.`,
      `Records depuis 1959 : ${e.saisons.map((s) => `${saison(s.id).nom.toLocaleLowerCase('fr-FR')} le plus ${e.mesure === 't' ? (s.id === 'hiver' ? 'doux' : 'chaud') : 'sec'} en ${anneeSaison(s.id, s.record.annee)} (${valeurTexte(e, s.record.v)})`).join(', ')}.`,
      'Source : Météo-France, relevés mensuels des stations.',
    ].filter(Boolean).join('\n'),
  );
}
