import { accord, aVilleMaj, jourMois, type DonneesTheme } from '@/lib/temperatures/themes';
import { nombre } from '@/lib/vagues/donnees';
import type { IndicateursPluie } from './donnees';

/** Thèmes de l'outil des précipitations et sécheresses : mêmes barres annuelles que les gelées et canicules (src/lib/temperatures/dessin.ts). */
export type ThemePluie = 'cumul' | 'fortes' | 'record' | 'sec' | 'sols';

export const THEMES_PLUIE: { id: ThemePluie; nom: string; emoji: string }[] = [
  { id: 'cumul', nom: 'Pluie de l’année', emoji: '🌧️' },
  { id: 'fortes', nom: 'Fortes pluies', emoji: '⛈️' },
  { id: 'record', nom: 'Jour le plus arrosé', emoji: '💧' },
  { id: 'sec', nom: 'Jours sans pluie', emoji: '☀️' },
  { id: 'sols', nom: 'Sécheresse des sols', emoji: '🌵' },
];

const SOURCES = ['Météo-France, réanalyse SIM2 (Safran-Isba), grille de 8 km, Licence Ouverte. Pluie et neige de la journée, 1959 à aujourd’hui.'];
/** « 1 234 mm » (entier), « 287,4 mm » (une décimale). */
export const mm = (v: number, decimales = 0) => `${decimales ? nombre(v, decimales) : Math.round(v).toLocaleString('fr-FR')} mm`;
const moyenne = (l: (number | null)[]) => {
  const v = l.filter((x): x is number => x !== null);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};

export function donneesPluie(id: ThemePluie, lieu: IndicateursPluie, ville: { nom: string; dep: string }, a0: number, fin: string, reference: string): DonneesTheme {
  const n = lieu.rr.length;
  const annees = Array.from({ length: n }, (_, i) => a0 + i);
  const derniere = annees[n - 1];
  const partielle = !fin.endsWith('-12-31');
  const complete = partielle ? derniere - 1 : derniere;
  const recent: [number, number] = [complete - 9, complete];
  const ancien: [number, number] = [1961, 1990];
  const ici = aVilleMaj(ville.nom);
  const note = partielle ? [`${derniere} : jusqu’au ${fin.slice(8, 10)}/${fin.slice(5, 7)}.`] : [];
  const surPeriode = (valeurs: (number | null)[], [a, b]: [number, number]) => moyenne(valeurs.filter((_, i) => annees[i] >= a && annees[i] <= b));
  /** Avant / maintenant : moyennes des deux périodes, écrites par `f`. */
  const bilan = (valeurs: (number | null)[], f: (v: number) => string) =>
    [ancien, recent].map((p) => {
      const v = surPeriode(valeurs, p);
      return `${p[0]}-${p[1]} : ${v === null ? '–' : f(v)}`;
    });
  const jours = (u: [string, string]) => (v: number) => `${nombre(v)} ${accord(v, u)} par an`;
  /** Années les plus marquées. L'année en cours compte quand sa valeur ne peut plus que monter (cumul, nombre de jours). */
  const plusFortes = (valeurs: (number | null)[], k = 3, sansPartielle = false, departage?: (number | null)[]) =>
    annees
      .map((a, i) => ({ a, v: valeurs[i], f: departage?.[i] ?? 0 }))
      .filter((x): x is { a: number; v: number; f: number } => x.v !== null && x.v > 0 && !(sansPartielle && partielle && x.a === derniere))
      .sort((p, q) => q.v - p.v || q.f - p.f)
      .slice(0, k);
  const commun = { id, annees, partielle, fin };

  if (id === 'cumul') {
    const top = plusFortes(lieu.rr, 2);
    const sec = annees
      .map((a, i) => ({ a, v: lieu.rr[i] }))
      .filter((x): x is { a: number; v: number } => x.v !== null && !(partielle && x.a === derniere))
      .sort((p, q) => p.v - q.v)[0];
    const [avant, apres] = [surPeriode(lieu.rr, ancien), surPeriode(lieu.rr, recent)];
    const question =
      avant && apres && apres < avant * 0.93 ? 'Il pleut [moins qu’avant] chez vous ?' : avant && apres && apres > avant * 1.07 ? 'Il pleut {plus qu’avant} chez vous ?' : sec ? `Vous souvenez-vous de l’année sèche [${sec.a}] ?` : 'Il pleut plus ou moins qu’avant chez vous ?';
    return {
      ...commun,
      panneaux: [{ nom: 'PLUIE DE L’ANNÉE', court: 'MM DE PLUIE', precision: 'pluie et neige, cumul de l’année', unite: ['mm', 'mm'], sens: 'haut', base: 0, valeurs: lieu.rr, couleurs: ['#bfe6ff', '#2f6fd0'], degres: false }],
      fiches: [
        ...top.map((x, k) => ({ annee: x.a, froid: true, lignes: [k ? '2e ANNÉE LA PLUS ARROSÉE' : 'ANNÉE LA PLUS ARROSÉE', String(x.a), `${mm(x.v)} de pluie dans l’année`] as [string, string, string] })),
        ...(sec ? [{ annee: sec.a, froid: false, lignes: ['ANNÉE LA PLUS SÈCHE', String(sec.a), `${mm(sec.v)} seulement`] as [string, string, string] }] : []),
      ],
      titre: `{LA PLUIE} ${ici}`,
      sousTitre: `Cumul de chaque année depuis ${a0}, pluie et neige`,
      question,
      bilan: bilan(lieu.rr, (v) => `${mm(v)} par an`),
      sources: [...SOURCES, ...note],
      froid: true,
    };
  }
  if (id === 'fortes') {
    const u: [string, string] = ['jour', 'jours'];
    const top = plusFortes(lieu.j20, 3, false, lieu.j50);
    return {
      ...commun,
      panneaux: [{ nom: 'JOURS DE FORTES PLUIES', court: 'JOURS À 20 MM', precision: '20 mm ou plus dans la journée', unite: u, sens: 'haut', base: 0, valeurs: lieu.j20, fort: lieu.j50, nomFort: 'dont 50 mm ou plus', couleurs: ['#9fd3ff', '#2f6fd0'], couleurFort: '#6673ee', degres: false }],
      fiches: top.map((x, k) => ({
        annee: x.a,
        froid: true,
        lignes: [k ? `${k + 1}e PLACE` : 'RECORD DE FORTES PLUIES', String(x.a), `${x.v} jours à 20 mm ou plus, dont ${lieu.j50[x.a - a0] ?? 0} à 50 mm ou plus`] as [string, string, string],
      })),
      titre: `{FORTES PLUIES} ${ici}`,
      sousTitre: `Jours de 20 mm de pluie ou plus, chaque année depuis ${a0}`,
      question: top[0] ? `Vous souvenez-vous des pluies de {${top[0].a}} ?` : 'Les fortes pluies sont-elles plus fréquentes chez vous ?',
      bilan: bilan(lieu.j20, jours(u)),
      vide: lieu.j20.every((v) => !v) ? `Aucun jour à 20 mm depuis ${a0}` : undefined,
      sources: [...SOURCES, 'Forte pluie : 20 mm ou plus en une journée (de 6h00 UTC à 6h00 UTC le lendemain).', ...note],
      froid: true,
    };
  }
  if (id === 'record') {
    const valeurs = lieu.rx.map((e) => e?.valeur ?? null);
    const top = plusFortes(valeurs, 2);
    const date = (a: number) => {
      const e = lieu.rx[a - a0];
      return e ? `${jourMois(a, e.jour)} ${a}` : String(a);
    };
    return {
      ...commun,
      panneaux: [{ nom: 'JOUR LE PLUS ARROSÉ', court: 'MM EN UN JOUR', precision: 'le plus gros cumul de l’année en une journée', unite: ['mm', 'mm'], sens: 'haut', base: 0, valeurs, couleurs: ['#9fd3ff', '#3b4fd8'], dates: lieu.rx.map((e, i) => (e ? jourMois(annees[i], e.jour) : null)), degres: false, decimales: 1, titreDecennies: 'MM EN UNE JOURNÉE' }],
      fiches: top.map((x, k) => ({ annee: x.a, froid: true, lignes: [k ? '2e PLUS FORTE PLUIE' : 'PLUIE RECORD', date(x.a), `${mm(x.v, 1)} en une journée`] as [string, string, string] })),
      titre: `{PLUIES RECORDS} ${ici}`,
      sousTitre: `Le jour le plus arrosé de chaque année depuis ${a0}`,
      question: top[0] ? `Où étiez-vous le {${date(top[0].a)}} ?` : 'Vous souvenez-vous de la plus forte pluie ?',
      bilan: bilan(valeurs, (v) => `${mm(v)} en moyenne`),
      sources: [...SOURCES, 'Journée de 6h00 UTC à 6h00 UTC le lendemain ; cumul moyen sur la maille, souvent plus faible qu’au pluviomètre le plus arrosé.', ...note],
      froid: true,
    };
  }
  if (id === 'sec') {
    const u: [string, string] = ['jour', 'jours'];
    const valeurs = lieu.sec.map((e) => e?.duree ?? null);
    const top = plusFortes(valeurs, 2);
    const periode = (a: number) => {
      const e = lieu.sec[a - a0];
      return e ? `du ${jourMois(a, e.jour - e.duree + 1)} au ${jourMois(a, e.jour)} ${a}` : String(a);
    };
    return {
      ...commun,
      panneaux: [{ nom: 'PLUS LONGUE PÉRIODE SANS PLUIE', court: 'JOURS SANS PLUIE', precision: 'jours de suite à moins de 1 mm', unite: u, sens: 'haut', base: 0, valeurs, couleurs: ['#ffe0a3', '#e0782b'], degres: false, titreDecennies: 'JOURS DE SUITE' }],
      fiches: top.map((x, k) => ({ annee: x.a, froid: false, lignes: [k ? '2e PLUS LONGUE' : 'RECORD SANS PLUIE', String(x.a), `${x.v} jours de suite, ${periode(x.a)}`] as [string, string, string] })),
      titre: `[SANS PLUIE] ${ici}`,
      sousTitre: `La plus longue suite de jours sans pluie de chaque année depuis ${a0}`,
      question: top[0] ? `Vous souvenez-vous de l’année [${top[0].a}] ?` : 'Les périodes sèches s’allongent-elles chez vous ?',
      bilan: bilan(valeurs, (v) => `${nombre(v)} jours de suite en moyenne`),
      sources: [...SOURCES, 'Jour sans pluie : moins de 1 mm. Une période à cheval sur deux années compte dans chacune pour sa partie.', ...note],
      froid: false,
    };
  }
  const u: [string, string] = ['jour', 'jours'];
  const top = plusFortes(lieu.ss, 3, false, lieu.ssl);
  return {
    ...commun,
    panneaux: [{ nom: 'JOURS DE SOLS TRÈS SECS', court: 'JOURS DE SOLS SECS', precision: `plus secs que 9 jours sur 10 du même mois en ${reference}`, unite: u, sens: 'haut', base: 0, valeurs: lieu.ss, couleurs: ['#f5d08a', '#b8561c'], degres: false }],
    fiches: top.map((x, k) => ({
      annee: x.a,
      froid: false,
      lignes: [k ? `${k + 1}e PLACE` : 'RECORD DE SÉCHERESSE', String(x.a), `${x.v} jours de sols très secs, dont ${lieu.ssl[x.a - a0] ?? 0} de suite`] as [string, string, string],
    })),
    titre: `[SÉCHERESSE DES SOLS] ${ici}`,
    sousTitre: `Jours où les sols sont très secs pour la saison, chaque année depuis ${a0}`,
    question: top[0] ? `Vous souvenez-vous de la sécheresse de [${top[0].a}] ?` : 'Les sols sont-ils plus secs qu’avant chez vous ?',
    bilan: bilan(lieu.ss, jours(u)),
    sources: [
      ...SOURCES,
      `Sol très sec : humidité (indice SWI du modèle Isba) sous le seuil dépassé 9 jours sur 10 du même mois en ${reference}.`,
      ...note,
    ],
    froid: false,
  };
}
