/**
 * Projections de population de l'Insee (Omphale 2026, scénario central) : écart entre 2023 et une année au choix, par département.
 * Données : public/population-2070.json (scripts/population-insee/generer.py), population en milliers.
 */
import type { CasesClimat } from './fiche-climat';

export interface FichierPopulation {
  source: string;
  adresse: string;
  unite: string;
  debut: number;
  departements: Record<string, { nom: string; pop: number[]; age: [number, number] | null }>;
}

export const ANNEES_POPULATION = [2030, 2040, 2050, 2060, 2070] as const;
export const OUTRE_MER = ['971', '972', '973', '974', '976'] as const;
export const PETITE_COURONNE = ['75', '92', '93', '94'] as const;

/** Les quatre classes de la carte. */
export const CLASSES_POPULATION = [
  { nom: 'Forte baisse (moins de −10 %)', couleur: '#c0262d', encre: '#ffffff', min: -Infinity },
  { nom: 'Baisse (−10 % à 0 %)', couleur: '#f3a6ab', encre: '#3b1015', min: -10 },
  { nom: 'Hausse (0 % à +10 %)', couleur: '#94e0b8', encre: '#0d3a24', min: 0 },
  { nom: 'Forte hausse (+10 % ou plus)', couleur: '#1d7a4b', encre: '#ffffff', min: 10 },
] as const;
export const classePopulation = (v: number) => CLASSES_POPULATION[v >= 10 ? 3 : v >= 0 ? 2 : v >= -10 ? 1 : 0];

/** Écart (%) entre 2023 et l'année, pour un département ; null s'il manque. */
export function ecartPopulation(f: FichierPopulation, code: string, annee: number): number | null {
  const d = f.departements[code];
  const k = annee - f.debut;
  if (!d || k < 0 || k >= d.pop.length || !d.pop[0]) return null;
  return (d.pop[k] / d.pop[0] - 1) * 100;
}
/** Écart à une année fractionnaire (animation), interpolé entre deux années. */
export function ecartPopulationA(f: FichierPopulation, code: string, annee: number): number | null {
  const a = Math.floor(annee);
  const x = ecartPopulation(f, code, a);
  const y = ecartPopulation(f, code, Math.min(a + 1, f.debut + 47));
  if (x == null || y == null) return x;
  return x + (y - x) * (annee - a);
}

/** « −22,3 % », « +7,7 % ». */
export const pourcent = (v: number) => `${v >= 0.05 ? '+' : v <= -0.05 ? '−' : ''}${Math.abs(Math.round(v * 10) / 10).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
/** « 1,6 million d’habitants », « 553 000 habitants ». */
const habitants = (milliers: number) => (milliers >= 1000 ? `${(Math.round(milliers / 100) / 10).toLocaleString('fr-FR')} million${milliers >= 2000 ? 's' : ''} d’habitants` : `${(milliers * 1000).toLocaleString('fr-FR')} habitants`);

export interface BilanPopulation {
  annee: number;
  /** France métropolitaine et France entière (milliers). */
  metropole: { avant: number; apres: number; ecart: number };
  france: { avant: number; apres: number; ecart: number };
  baisse: number;
  hausse: number;
  pire: { code: string; nom: string; ecart: number };
  mieux: { code: string; nom: string; ecart: number };
  /** Département choisi (territoire du Studio), s'il y en a un. */
  ici: { code: string; nom: string; ecart: number; avant: number; apres: number } | null;
}

export function bilanPopulation(f: FichierPopulation, annee: number, ici: string | null): BilanPopulation {
  const k = annee - f.debut;
  const somme = (codes: string[], i: number) => codes.reduce((s, c) => s + f.departements[c].pop[i], 0);
  const tous = Object.keys(f.departements);
  const metro = tous.filter((c) => !(OUTRE_MER as readonly string[]).includes(c));
  const ecarts = metro.map((c) => ({ code: c, nom: f.departements[c].nom, ecart: ecartPopulation(f, c, annee)! }));
  const tri = [...ecarts].sort((a, b) => a.ecart - b.ecart);
  const bloc = (codes: string[]) => {
    const [avant, apres] = [somme(codes, 0), somme(codes, k)];
    return { avant, apres, ecart: (apres / avant - 1) * 100 };
  };
  const d = ici ? f.departements[ici] : null;
  return {
    annee,
    metropole: bloc(metro),
    france: bloc(tous),
    baisse: ecarts.filter((e) => e.ecart < 0).length,
    hausse: ecarts.filter((e) => e.ecart >= 0).length,
    pire: tri[0],
    mieux: tri[tri.length - 1],
    ici: d && ici ? { code: ici, nom: d.nom, ecart: ecartPopulation(f, ici, annee)!, avant: d.pop[0], apres: d.pop[k] } : null,
  };
}

export const titrePopulation = (b: BilanPopulation) => `D’ici ${b.annee} : les départements qui grandissent… ou se vident`;
export const sousPopulation = (b: BilanPopulation) => `Évolution de la population entre 2023 et ${b.annee}, d’après les projections de l’Insee`;
export const sourcePopulation = (f: FichierPopulation) => `${f.source}. Écarts calculés sur les populations en milliers. Projection : si les tendances récentes de naissances, de décès et de migrations se prolongent.`;

export function casesPopulation(b: BilanPopulation): CasesClimat {
  return {
    annee: [
      b.ici ? { nom: b.ici.nom, valeur: pourcent(b.ici.ecart), detail: `${habitants(b.ici.apres)} en ${b.annee}`, ton: b.ici.ecart >= 0 ? 'vent' : 'chaleur' } : { nom: 'France métropolitaine', valeur: pourcent(b.metropole.ecart), detail: habitants(b.metropole.apres), ton: 'vent' },
      { nom: 'Départements en baisse', valeur: `${b.baisse} sur ${b.baisse + b.hausse}`, detail: 'en métropole', ton: 'chaleur' },
      { nom: 'Plus forte baisse', valeur: pourcent(b.pire.ecart), detail: b.pire.nom, ton: 'pluie' },
      { nom: 'Plus forte hausse', valeur: pourcent(b.mieux.ecart), detail: b.mieux.nom, ton: 'soleil' },
    ],
    jours: [],
    records: [],
  };
}

export function textePopulation(b: BilanPopulation): string {
  return [
    `🏘️ ${titrePopulation(b)}`,
    '',
    `D’après les projections de l’Insee publiées en novembre 2026, ${b.baisse} départements de métropole sur ${b.baisse + b.hausse} perdraient des habitants entre 2023 et ${b.annee}.`,
    `La plus forte baisse : ${b.pire.nom} (${pourcent(b.pire.ecart)}). La plus forte hausse : ${b.mieux.nom} (${pourcent(b.mieux.ecart)}).`,
    b.ici ? `${b.ici.nom} : ${pourcent(b.ici.ecart)}, de ${habitants(b.ici.avant)} à ${habitants(b.ici.apres)}.` : '',
    `France métropolitaine : ${pourcent(b.metropole.ecart)} (${habitants(b.metropole.avant)} en 2023, ${habitants(b.metropole.apres)} en ${b.annee}).`,
    '',
    'Ce n’est pas un constat mais une projection : le scénario central prolonge les tendances récentes de naissances, de décès et de migrations.',
  ].filter((l, i, t) => l || (i > 0 && t[i - 1])).join('\n');
}
