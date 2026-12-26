import { aLieu, typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import { DEPARTEMENTS_FR } from './departements-fr';
import { degres, nomStation, type CasesClimat } from './fiche-climat';
import type { Sujet } from './studio-presse';

/**
 * Affiche « Le premier 40°C » : la première année où une station de Météo-France a mesuré 40°C ou plus, et le nombre de jours à 40°C en tout.
 * Données préparées une fois par an par scripts/premier-40.py (au moins 30 étés mesurés ; valeurs non confirmées par une voisine écartées).
 */
export type Station40Brute = [id: string, nom: string, dep: string, lat: number, lon: number, alt: number, debut: number, etes: number, annees: [annee: number, jours: number, max: number][], premier: string];
export interface Fichier40 { fin: number; stations: Station40Brute[] }
export interface Station40 {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number;
  debut: number;
  etes: number;
  /** Date du premier 40°C ; vide s'il n'y en a jamais eu. */
  premier: string;
  annee: number | null;
  jours: number;
  max: number | null;
  annees: Station40Brute[8];
}
export const station40 = ([, nom, dep, lat, lon, alt, debut, etes, annees, premier]: Station40Brute): Station40 => ({
  nom: nomStation(nom.replace(/ (Sapc|Sa|Dfci|Onf)$/i, '').replace(/-(Onf|Stna|Inrae)$/i, '')), dep, lat, lon, alt, debut, etes, premier, annees,
  annee: annees[0]?.[0] ?? null, jours: annees.reduce((n, a) => n + a[1], 0), max: annees.length ? Math.max(...annees.map((a) => a[2])) : null,
});

/** Couleur d'un point, du plus ancien au plus récent. */
export const classes40 = (fin: number) => [
  { nom: 'avant 1970', couleur: '#7a1022', test: (a: number | null) => a != null && a < 1970 },
  { nom: '1970-2002', couleur: '#d2261b', test: (a: number | null) => a != null && a >= 1970 && a < 2003 },
  { nom: '2003-2018', couleur: '#e8731c', test: (a: number | null) => a != null && a >= 2003 && a < 2019 },
  { nom: `2019-${fin - 1}`, couleur: '#c79200', test: (a: number | null) => a != null && a >= 2019 && a < fin },
  { nom: String(fin), couleur: '#8a3ab9', test: (a: number | null) => a === fin },
  { nom: 'jamais', couleur: '#5b7f95', test: (a: number | null) => a == null },
];
export const couleur40 = (a: number | null, fin: number) => classes40(fin).find((c) => c.test(a))!.couleur;
const nbJours = (n: number) => `${n} jour${n > 1 ? 's' : ''}`;
const jourLong = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^1 /, '1er ');

export const point40 = (s: Station40, fin: number): PointAnnee => ({
  nom: s.nom, lat: s.lat, lon: s.lon, alt: s.alt, couleur: couleur40(s.annee, fin), grand: s.annee ? String(s.annee) : 'jamais', petit: s.annee ? nbJours(s.jours) : `depuis ${s.debut}`,
});

export interface Bilan40 {
  fin: number;
  n: number;
  /** Part (%) des stations qui avaient déjà connu 40°C avant 2003, et à la fin de la dernière année. */
  avant: number;
  maintenant: number;
  /** Stations dont le premier 40°C date de la dernière année. */
  nouvelles: number;
  ville: Station40;
  /** Station qui compte le plus de jours à 40°C. */
  championne: Station40 | null;
  /** Toutes les stations sont dans le même département. */
  unDep: boolean;
}
export function bilan40(stations: Station40[], villes: Station40[], fin: number): Bilan40 | null {
  if (!villes.length) return null;
  const part = (f: (s: Station40) => boolean) => Math.round((100 * stations.filter(f).length) / stations.length);
  const championne = [...stations].sort((a, b) => b.jours - a.jours)[0];
  return {
    fin, n: stations.length, avant: part((s) => s.annee != null && s.annee < 2003), maintenant: part((s) => s.annee != null),
    nouvelles: stations.filter((s) => s.annee === fin).length,
    ville: villes.find((v) => v.nom === 'Perpignan') ?? villes.find((v) => v.annee) ?? villes[0],
    championne: championne?.jours ? championne : null,
    unDep: new Set(stations.map((s) => s.dep)).size === 1,
  };
}

type Reperes = readonly (readonly [string, number, number, string])[];
/** Une ville par repère (Perpignan d'abord) : la station la plus longtemps suivie à moins de 25 km, à basse altitude ; puis les autres stations, dans l'ordre voulu. */
export function villesDesReperes<T extends { nom: string; dep: string; lat: number; lon: number; alt: number; etes: number }>(stations: T[], reperes: Reperes, autres: (a: T, b: T) => number): T[] {
  const prises = new Set<T>();
  const ordre = [...reperes].sort((a, b) => Number(b[0] === 'Perpignan') - Number(a[0] === 'Perpignan'));
  const villes = ordre.flatMap(([nom, lat, lon, dep]) => {
    const km = (s: T) => Math.hypot((s.lat - lat) * 111, (s.lon - lon) * 77);
    const proches = stations.filter((s) => s.dep === dep && !prises.has(s) && km(s) < 25);
    const bas = Math.min(...proches.map((s) => s.alt));
    const s = proches.filter((x) => x.alt < bas + 200 && x.alt < 700).sort((a, b) => b.etes - a.etes || km(a) - km(b))[0];
    if (!s) return [];
    prises.add(s);
    // Le point sur la ville, pas sur la station (jusqu'à 25 km).
    return [{ ...s, nom, lat, lon }];
  });
  return [...villes, ...stations.filter((s) => !prises.has(s)).sort(autres)];
}
/** Après les villes, les stations qui ont connu 40°C, les plus longues séries d'abord. */
export const villes40 = (stations: Station40[], reperes: Reperes) => villesDesReperes(stations, reperes, (a, b) => Number(!!b.annee) - Number(!!a.annee) || b.etes - a.etes);

const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
export const enClair40 = (s: Station40) => (s.annee ? `${jourLong(s.premier)} (${nbJours(s.jours)} à 40°C en tout)` : `jamais depuis ${s.debut}`);
export const titre40 = (b: Bilan40) => typographieFr(`Le premier 40°C\n${b.ville.nom} : ${b.ville.annee ? `en ${b.ville.annee}` : `jamais depuis ${b.ville.debut}`}`);
export const sous40 = 'Première année à 40°C ou plus, et nombre de jours à 40°C en tout';
export const source40 = (fin: number) => typographieFr(`Source : Météo-France, températures maximales mesurées jusqu’à fin ${fin}. Un point par station suivie depuis au moins 30 étés ; valeurs douteuses écartées.`);
export function cases40(b: Bilan40): CasesClimat {
  const v = b.ville;
  return {
    annee: [
      { nom: 'Avant 2003', valeur: `${b.avant} %`, detail: 'des stations l’avaient eu', ton: 'vent' },
      { nom: `Fin ${b.fin}`, valeur: `${b.maintenant} %`, detail: 'des stations l’ont eu', ton: 'chaleur' },
      { nom: v.nom, valeur: v.annee ? nbJours(v.jours) : 'jamais', detail: v.annee ? 'à 40°C en tout' : `depuis ${v.debut}`, ton: 'chaleur' },
      b.championne ? { nom: 'Le plus souvent', valeur: nbJours(b.championne.jours), detail: b.unDep ? b.championne.nom : `${b.championne.nom}, ${DEPARTEMENTS_FR[b.championne.dep] ?? b.championne.dep}`, ton: 'soleil' } : { nom: '40°C', valeur: 'jamais', detail: 'dans la zone', ton: 'temperature' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: Bilan40) => [
  `${b.ville.nom} : ${enClair40(b.ville)}.`,
  b.maintenant ? `Avant 2003, ${b.avant} % des stations avaient déjà atteint 40°C ; fin ${b.fin}, elles sont ${b.maintenant} %.` : `Aucune station n’a encore atteint 40°C.`,
  b.nouvelles ? `En ${b.fin}, ${b.nouvelles} station${b.nouvelles > 1 ? 's l’ont' : ' l’a'} atteint pour la première fois.` : '',
].filter(Boolean).join(' ');
export const texte40 = (b: Bilan40, lieu: string, villes: Station40[]) =>
  typographieFr([
    `Le premier 40°C ${ou(lieu)}`, '', phrases(b), '',
    `Ville par ville : ${villes.map((v) => `${v.nom} ${v.annee ? `${v.annee} (${nbJours(v.jours)}${v.max != null ? `, record ${degres(v.max)}` : ''})` : `jamais depuis ${v.debut}`}`).join(' ; ')}.`, '',
    `Mesures de Météo-France, stations suivies depuis au moins 30 étés, jusqu’à fin ${b.fin}.`,
  ].join('\n'));

/** Studio Presse : sujet de saison, de juin à août. */
export function sujet40(jour: string, b: Bilan40 | null, lieu: string): Sujet[] {
  if (!b || !/-0[678]-/.test(jour)) return [];
  return [{
    id: 'premier-40', note: 46, rubrique: 'Chaleur', couleur: '#d2261b', carte: 'premier-40',
    titre: typographieFr(b.ville.annee ? `Le premier 40°C ${aLieu(b.ville.nom)} : ${b.ville.annee}` : `Jamais 40°C ${aLieu(b.ville.nom)} depuis ${b.ville.debut}`),
    texte: typographieFr(`${phrases(b)} La carte donne la première année de chaque ville ${ou(lieu)}.`),
  }];
}

export const carte40 = (stations: Station40[], villes: Station40[], bilan: Bilan40): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  // Les plus anciens par-dessus : ce sont les plus rares.
  points: [...stations].sort((a, b) => (b.annee ?? 9999) - (a.annee ?? 9999)).map((s) => point40(s, bilan.fin)),
  villes: villes.map((s) => point40(s, bilan.fin)), cases: cases40(bilan), legende: classes40(bilan.fin), pastille: 'PREMIER 40°C',
});
