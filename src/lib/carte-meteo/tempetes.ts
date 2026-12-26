import { aLieu, typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import { nomSansSuffixe } from './derniere-neige';
import type { CasesClimat } from './fiche-climat';
import { joursEntre } from './pluie-totale';
import { depStation } from './stations-bilan';
import type { Sujet } from './studio-presse';

/**
 * Affiche « Les tempêtes depuis 1950 » : la plus forte rafale de chaque station de Météo-France, sa date et le nom de la tempête.
 * Calculée chaque matin sur le VPS (scripts/tempetes/tempetes.py), qui écarte les rafales qu'aucune station voisine ne confirme.
 */
export type Rafale = [jour: string, kmh: number];
export type StationTempeteBrute = [id: string, nom: string, dep: string, lat: number, lon: number, alt: number, debut: number, top: Rafale[]];
export interface FichierTempetes { fin: string; stations: StationTempeteBrute[] }
export interface StationTempete {
  id: string;
  nom: string;
  station: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number;
  debut: number;
  /** Ses trois plus fortes rafales, dans trois tempêtes différentes. */
  top: Rafale[];
  etes: number;
}
export const stationTempete = ([id, nom, dep, lat, lon, alt, debut, top]: StationTempeteBrute, fin: string): StationTempete => ({
  id, nom: nomSansSuffixe(nom), station: nomSansSuffixe(nom), dep: depStation(dep, lat), lat, lon, alt, debut, top, etes: Number(fin.slice(0, 4)) - debut,
});

/** Tempêtes nommées : premier et dernier jour en France. */
const TEMPETES: [nom: string, debut: string, fin: string][] = [
  ['Daria', '1990-01-25', '1990-01-26'], ['Herta', '1990-02-03', '1990-02-04'], ['Viviane', '1990-02-26', '1990-02-27'], ['Wiebke', '1990-02-28', '1990-03-01'], ['Lothar', '1999-12-26', '1999-12-26'], ['Martin', '1999-12-27', '1999-12-28'],
  ['Kyrill', '2007-01-18', '2007-01-19'], ['Johanna', '2008-03-10', '2008-03-10'], ['Klaus', '2009-01-23', '2009-01-25'], ['Quinten', '2009-02-09', '2009-02-10'], ['Xynthia', '2010-02-27', '2010-02-28'], ['Joachim', '2011-12-15', '2011-12-16'],
  ['Andrea', '2012-01-05', '2012-01-05'], ['Christian', '2013-10-27', '2013-10-28'], ['Dirk', '2013-12-23', '2013-12-24'], ['Ulla', '2014-02-14', '2014-02-14'], ['Egon', '2017-01-12', '2017-01-13'], ['Leiv', '2017-02-04', '2017-02-04'],
  ['Zeus', '2017-03-06', '2017-03-07'], ['Ana', '2017-12-10', '2017-12-11'], ['Carmen', '2018-01-01', '2018-01-01'], ['Eleanor', '2018-01-02', '2018-01-04'], ['Adrian', '2018-10-29', '2018-10-30'], ['Amélie', '2019-11-02', '2019-11-03'],
  ['Elsa', '2019-12-19', '2019-12-20'], ['Fabien', '2019-12-21', '2019-12-22'], ['Ciara', '2020-02-09', '2020-02-11'], ['Dennis', '2020-02-15', '2020-02-16'], ['Alex', '2020-10-01', '2020-10-02'], ['Bella', '2020-12-27', '2020-12-28'],
  ['Aurore', '2021-10-20', '2021-10-21'], ['Eunice', '2022-02-18', '2022-02-18'], ['Franklin', '2022-02-20', '2022-02-21'], ['Ciarán', '2023-11-01', '2023-11-02'], ['Domingos', '2023-11-04', '2023-11-05'], ['Louis', '2024-02-22', '2024-02-22'],
  ['Kirk', '2024-10-09', '2024-10-10'], ['Caetano', '2024-11-21', '2024-11-21'], ['Darragh', '2024-12-07', '2024-12-08'], ['Benjamin', '2025-10-23', '2025-10-23'], ['Goretti', '2026-01-08', '2026-01-09'], ['Nils', '2026-02-11', '2026-02-12'],
  ['Pedro', '2026-02-18', '2026-02-19'], ['Austen', '2026-10-22', '2026-10-23'],
];
export const nomTempete = (jour: string) => TEMPETES.find(([, a, b]) => jour >= a && jour <= b)?.[0] ?? null;
const jourLong = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^1 /, '1er ');
/** « 24 janvier 2009, tempête Klaus ». */
export const quandEnClair = (jour: string) => `${jourLong(jour)}${nomTempete(jour) ? `, tempête ${nomTempete(jour)}` : ''}`;

const VITESSES = [
  { nom: 'moins de 110 km/h', couleur: '#7a9e3f', max: 110 },
  { nom: '110 à 124 km/h', couleur: '#d0a100', max: 125 },
  { nom: '125 à 139 km/h', couleur: '#e58a1c', max: 140 },
  { nom: '140 à 159 km/h', couleur: '#cf2a1c', max: 160 },
  { nom: '160 à 179 km/h', couleur: '#a01260', max: 180 },
  { nom: '180 km/h ou plus', couleur: '#5a1f73', max: Infinity },
];
const COULEURS_TEMPETES = ['#1c5fa8', '#cf2a1c', '#2e8b57', '#e07b1f', '#7d3fa6'];
export type CouleurTempete = 'tempete' | 'vitesse';
export interface ClasseTempete { nom: string; couleur: string; tempete?: string }
/** Les cinq tempêtes qui détiennent le plus de records en France : toujours les mêmes couleurs, quelle que soit la zone. */
export function classesTempetes(f: FichierTempetes): ClasseTempete[] {
  const n = new Map<string, { n: number; annee: string }>();
  for (const s of f.stations) {
    const t = nomTempete(s[7][0][0]);
    if (t) n.set(t, { n: (n.get(t)?.n ?? 0) + 1, annee: s[7][0][0].slice(0, 4) });
  }
  return [
    ...[...n].sort((a, b) => b[1].n - a[1].n).slice(0, 5).map(([tempete, { annee }], i) => ({ nom: `${tempete}, ${annee}`, couleur: COULEURS_TEMPETES[i], tempete })),
    { nom: 'autre coup de vent', couleur: '#6b7280' },
  ];
}
export const couleurTempete = (s: StationTempete, mode: CouleurTempete, classes: ClasseTempete[]) =>
  mode === 'vitesse' ? VITESSES.find((c) => s.top[0][1] < c.max)!.couleur : (classes.find((c) => c.tempete && c.tempete === nomTempete(s.top[0][0])) ?? classes.at(-1)!).couleur;

const PLAINE = 500;
export interface BilanTempetes {
  fin: string;
  n: number;
  /** Part (%) des stations dont la plus forte rafale date de Lothar ou Martin. */
  decembre1999: number;
  ville: StationTempete;
  /** Plus forte rafale de la zone, en plaine si possible. */
  record: StationTempete;
  plaine: boolean;
}
export function bilanTempetes(stations: StationTempete[], villes: StationTempete[], fin: string): BilanTempetes | null {
  if (!villes.length) return null;
  const bas = stations.filter((s) => s.alt < PLAINE);
  const base = bas.length ? bas : stations;
  const de = (noms: string[]) => stations.filter((s) => noms.includes(nomTempete(s.top[0][0]) ?? '')).length;
  return {
    fin, n: stations.length, plaine: !!bas.length, decembre1999: Math.round((100 * de(['Lothar', 'Martin'])) / stations.length),
    ville: villes.find((v) => v.nom === 'Perpignan') ?? villes[0],
    record: base.reduce((m, s) => (s.top[0][1] > m.top[0][1] ? s : m)),
  };
}

const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
const court = (jour: string) => (nomTempete(jour) ? `${nomTempete(jour)} ${jour.slice(0, 4)}` : jour.slice(0, 4));
export const titreTempetes = (b: BilanTempetes) => typographieFr(`La plus forte rafale depuis ${b.ville.debut}\n${b.ville.nom} : ${b.ville.top[0][1]} km/h en ${b.ville.top[0][0].slice(0, 4)}`);
export const SOUS_TEMPETES = 'Plus forte rafale mesurée, année et nom de la tempête';
export const sourceTempetes = (b: BilanTempetes) => typographieFr(`Source : Météo-France, rafales mesurées de 1950 au ${jourLong(b.fin)} (depuis au moins 20 ans par station). Rafales non confirmées par une station voisine écartées.`);
export function casesTempetes(b: BilanTempetes): CasesClimat {
  const [[jour, kmh], suivante] = b.ville.top;
  // Zone sans record de Lothar ni Martin, ou presque : la deuxième rafale de la ville parle davantage que « 0 % ».
  const deuxieme = suivante && (b.n <= 3 || !b.decembre1999);
  return {
    annee: [
      { nom: b.ville.nom, valeur: `${kmh} km/h`, detail: court(jour), ton: 'chaleur' },
      { nom: 'Mesures', valeur: `depuis ${b.ville.debut}`, detail: `à ${b.ville.nom}`, ton: 'vent' },
      deuxieme ? { nom: 'Deuxième rafale', valeur: `${suivante[1]} km/h`, detail: court(suivante[0]), ton: 'pluie' } : { nom: 'Lothar et Martin, 1999', valeur: `${b.decembre1999} %`, detail: `des records, ${b.n} station${b.n > 1 ? 's' : ''}`, ton: 'pluie' },
      { nom: b.plaine ? 'Record sous 500 m' : 'Record', valeur: `${b.record.top[0][1]} km/h`, detail: `${b.record.nom}, ${b.record.top[0][0].slice(0, 4)}`, ton: 'gel' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanTempetes) => {
  const [premiere, ...suite] = b.ville.top;
  return [
    `${b.ville.nom} : la plus forte rafale mesurée depuis ${b.ville.debut} est de ${premiere[1]} km/h, le ${quandEnClair(premiere[0])}.`,
    suite.length ? `Ensuite : ${suite.map(([j, v]) => `${v} km/h le ${quandEnClair(j)}`).join(' ; ')}.` : '',
    b.n > 3 && b.decembre1999 > 0 ? `Les tempêtes Lothar et Martin, du 26 au 28 décembre 1999, détiennent encore le record de ${b.decembre1999} % des stations.` : '',
  ].filter(Boolean).join(' ');
};
export const texteTempetes = (b: BilanTempetes, lieu: string, villes: StationTempete[]) =>
  typographieFr([
    `Les plus fortes rafales depuis 1950 ${ou(lieu)}`, '', phrases(b), '',
    `Ville par ville : ${villes.map((v) => `${v.nom} ${v.top[0][1]} km/h (${quandEnClair(v.top[0][0])} ; mesures depuis ${v.debut})`).join(', ')}.`, '',
    `Rafales mesurées par Météo-France jusqu’au ${jourLong(b.fin)}, confirmées par une autre station à moins de 100 km.`,
  ].join('\n'));

/** Studio Presse : d'octobre à mars ; en tête quand la ville du titre vient de battre son record ; plus haut aux dates anniversaires de Lothar et Martin. */
export function sujetTempetes(jour: string, b: BilanTempetes | null, lieu: string): Sujet[] {
  if (!b) return [];
  const [date, kmh] = b.ville.top[0];
  const neuf = date <= jour && joursEntre(date, jour) <= 5;
  if (!neuf && !['10', '11', '12', '01', '02', '03'].includes(jour.slice(5, 7))) return [];
  const anniversaire = /-12-2[678]$/.test(jour);
  return [{
    id: 'tempetes', note: neuf ? 90 : anniversaire ? 64 : 44, rubrique: 'Vent', couleur: '#5a1f73', carte: 'tempetes',
    titre: typographieFr(neuf ? `Rafale record ${aLieu(b.ville.nom)} : ${kmh} km/h` : anniversaire && b.decembre1999 ? `Il y a ${Number(jour.slice(0, 4)) - 1999} ans, les tempêtes Lothar et Martin` : `La plus forte rafale ${aLieu(b.ville.nom)} : ${kmh} km/h en ${date.slice(0, 4)}`),
    texte: typographieFr(`${phrases(b)} La carte donne la plus forte rafale de chaque ville ${ou(lieu)}.`),
  }];
}

const pointTempete = (s: StationTempete, mode: CouleurTempete, classes: ClasseTempete[]): PointAnnee => ({
  nom: s.nom, lat: s.lat, lon: s.lon, alt: s.alt, couleur: couleurTempete(s, mode, classes), grand: `${s.top[0][1]}`, petit: `km/h ${court(s.top[0][0])}`,
});
export const carteTempetes = (stations: StationTempete[], villes: StationTempete[], b: BilanTempetes, mode: CouleurTempete, classes: ClasseTempete[]): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: stations.map((s) => pointTempete(s, mode, classes)), villes: villes.map((s) => pointTempete(s, mode, classes)), cases: casesTempetes(b), legende: mode === 'vitesse' ? VITESSES : classes, pastille: 'DEPUIS 1950',
});
