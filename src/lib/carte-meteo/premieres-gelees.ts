import { aLieu, typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { ajouterJours, joursEntre } from './pluie-totale';
import type { Sujet } from './studio-presse';

/**
 * Affiche « Première gelée de l'hiver » : premier jour à 0°C ou moins depuis le 1er août, station par station, et écart avec la date
 * habituelle (médiane des hivers 1991-1992 à 2020-2021, scripts/premieres-gelees.py).
 */
export interface StationGelee {
  id: string;
  /** Nom affiché : la ville, ou la station. */
  nom: string;
  station: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number;
  /** Premier jour de gel, nul si la station n'a pas encore gelé. */
  premier: string | null;
  /** Date habituelle ; nulle si un hiver habituel n'a pas de gel. */
  habituel: string | null;
  /** Hivers mesurés de 1991 à 2020. */
  etes: number;
}
export interface ReponseGelees { jour: string; saison: string; stations: StationGelee[] }

/** Une saison commence le 1er août. */
export const saisonGelees = (jour: string) => `${Number(jour.slice(0, 4)) - (jour.slice(5) < '08-01' ? 1 : 0)}-08-01`;
/** Jours de retard (positif) ou d'avance (négatif) sur la date habituelle. */
export const ecartGelee = (s: Pick<StationGelee, 'premier' | 'habituel'>) => (s.premier && s.habituel ? (s.premier < s.habituel ? -joursEntre(s.premier, s.habituel) : joursEntre(s.habituel, s.premier)) : null);

/**
 * Protection contre un faux gel : bien plus tôt que le record de précocité de la station (plus de 10 jours), et aucune voisine à moins de
 * 60 km n'avait gelé deux jours après.
 */
export function gelDouteux(s: Pick<StationGelee, 'id' | 'lat' | 'lon' | 'premier'>, plusTot: string | null, toutes: Pick<StationGelee, 'id' | 'lat' | 'lon' | 'premier'>[]): boolean {
  if (!s.premier || !plusTot || s.premier >= ajouterJours(plusTot, -10)) return false;
  const limite = ajouterJours(s.premier, 2);
  return !toutes.some((v) => v.id !== s.id && v.premier && v.premier <= limite && Math.hypot((v.lat - s.lat) * 111, (v.lon - s.lon) * 77) < 60);
}

export const CLASSES_GELEE = [
  { nom: '15 j ou plus en avance', couleur: '#1b3f8f' },
  { nom: '5 à 14 j en avance', couleur: '#3585cf' },
  { nom: 'date habituelle', couleur: '#3f8f62' },
  { nom: '5 à 14 j en retard', couleur: '#e07b1f' },
  { nom: '15 j ou plus en retard', couleur: '#cf2a1c' },
  { nom: 'pas encore de gel', couleur: '#6b7280' },
];
export function couleurGelee(s: Pick<StationGelee, 'premier' | 'habituel'>): string {
  if (!s.premier) return CLASSES_GELEE[5].couleur;
  // Un gel là où l'hiver habituel n'en a pas : bien en avance.
  const e = ecartGelee(s) ?? -99;
  return CLASSES_GELEE[e <= -15 ? 0 : e <= -5 ? 1 : e < 5 ? 2 : e < 15 ? 3 : 4].couleur;
}
const date = (iso: string, month: 'short' | 'long') => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month, timeZone: 'UTC' }).replace(/^1 /, '1er ');
const nj = (n: number) => `${n} jour${n > 1 ? 's' : ''}`;
/** « 2 jours plus tôt que d'habitude ». */
export function ecartEnClair(s: Pick<StationGelee, 'premier' | 'habituel'>): string {
  const e = ecartGelee(s);
  if (!s.premier) return s.habituel ? `date habituelle : ${date(s.habituel, 'long')}` : 'un hiver habituel n’a pas de gel ici';
  return e == null ? 'le gel est rare ici' : e === 0 ? 'à la date habituelle' : `${nj(Math.abs(e))} plus ${e < 0 ? 'tôt' : 'tard'} que d’habitude`;
}
export const pointGelee = (s: StationGelee): PointAnnee => {
  const e = ecartGelee(s);
  return {
    nom: s.nom, lat: s.lat, lon: s.lon, alt: s.alt, couleur: couleurGelee(s),
    grand: s.premier ? date(s.premier, 'short') : 'pas encore',
    petit: !s.premier ? '' : e == null ? 'rare ici' : e === 0 ? 'habituel' : `${Math.abs(e)} j plus ${e < 0 ? 'tôt' : 'tard'}`,
  };
};

export interface BilanGelees {
  jour: string;
  saison: string;
  n: number;
  gelees: number;
  part: number;
  /** Écart moyen (jours) des stations déjà gelées ; nul s'il y en a moins de trois. */
  ecart: number | null;
  ville: StationGelee;
}
export function bilanGelees(r: Pick<ReponseGelees, 'jour' | 'saison'>, stations: StationGelee[], villes: StationGelee[]): BilanGelees | null {
  if (!villes.length) return null;
  const gelees = stations.filter((s) => s.premier).length;
  const e = stations.flatMap((s) => ecartGelee(s) ?? []);
  const part = Math.round((100 * gelees) / stations.length);
  return {
    jour: r.jour, saison: r.saison, n: stations.length, gelees,
    part: gelees === stations.length ? 100 : gelees ? Math.min(99, Math.max(1, part)) : 0,
    ecart: e.length < 3 ? null : Math.round(e.reduce((a, b) => a + b, 0) / e.length) || 0,
    ville: villes.find((v) => v.nom === 'Perpignan') ?? villes[0],
  };
}

const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
export const titreGelees = (b: BilanGelees) => typographieFr(`Première gelée de l’hiver\n${b.ville.nom} : ${b.ville.premier ? `le ${date(b.ville.premier, 'long')}` : 'pas encore'}`);
export const SOUS_GELEES = 'Premier jour à 0°C ou moins, et écart avec la date habituelle';
export const sourceGelees = (b: BilanGelees) => typographieFr(`Source : Météo-France, températures sous abri, au ${date(b.jour, 'long')} ${b.jour.slice(0, 4)}. Date habituelle : médiane des hivers 1991 à 2020. Un point par station.`);
export function casesGelees(b: BilanGelees): CasesClimat {
  const { ville: v, ecart: e } = b;
  const reste = b.n - b.gelees;
  return {
    annee: [
      { nom: 'Ont déjà gelé', valeur: `${b.part} %`, detail: 'des stations', ton: 'gel' },
      { nom: 'En moyenne', valeur: e == null ? '–' : e === 0 ? 'à l’heure' : nj(Math.abs(e)), detail: e == null ? 'trop peu de gels' : e === 0 ? 'date habituelle' : `plus ${e < 0 ? 'tôt' : 'tard'} que d’habitude`, ton: 'vent' },
      { nom: v.nom, valeur: v.premier ? date(v.premier, 'short') : 'pas encore', detail: v.habituel ? `d’habitude : ${date(v.habituel, 'short')}` : 'gel rare ici', ton: 'pluie' },
      { nom: 'Pas encore gelé', valeur: String(reste), detail: `station${reste > 1 ? 's' : ''} sur ${b.n}`, ton: 'chaleur' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanGelees) => [
  b.ville.premier ? `${b.ville.nom} a gelé pour la première fois de la saison le ${date(b.ville.premier, 'long')} : ${ecartEnClair(b.ville)}.` : `${b.ville.nom} n’a pas encore gelé cette saison (${ecartEnClair(b.ville)}).`,
  `${b.part} % des stations ont déjà connu leur première gelée${b.ecart == null ? '' : b.ecart === 0 ? ', en moyenne à la date habituelle' : `, en moyenne ${nj(Math.abs(b.ecart))} plus ${b.ecart < 0 ? 'tôt' : 'tard'} que d’habitude`}.`,
].join(' ');
export const texteGelees = (b: BilanGelees, lieu: string, villes: StationGelee[]) =>
  typographieFr([
    `La première gelée de l’hiver ${ou(lieu)}`, '', phrases(b), '',
    `Ville par ville : ${villes.map((v) => `${v.nom} ${v.premier ? `${date(v.premier, 'long')} (${ecartEnClair(v)})` : 'pas encore de gel'}`).join(' ; ')}.`, '',
    `Gel : 0°C ou moins sous abri, mesures de Météo-France au ${date(b.jour, 'long')} ${b.jour.slice(0, 4)}. Date habituelle : médiane des hivers 1991 à 2020.`,
  ].join('\n'));

/** Studio Presse : sujet de saison, d'octobre à janvier ; plus haut quand la ville du titre vient de geler. */
export function sujetGelees(b: BilanGelees | null, lieu: string): Sujet[] {
  if (!b || !['10', '11', '12', '01'].includes(b.jour.slice(5, 7)) || !b.gelees) return [];
  const { ville: v } = b;
  return [{
    id: 'premieres-gelees', note: v.premier && joursEntre(v.premier, b.jour) <= 3 ? 72 : 47, rubrique: 'Gel', couleur: '#1b3f8f', carte: 'premieres-gelees',
    titre: typographieFr(v.premier ? `Première gelée ${aLieu(v.nom)} : le ${date(v.premier, 'long')}` : `Pas encore de gel ${aLieu(v.nom)} cet hiver`),
    texte: typographieFr(`${phrases(b)} La carte donne la date de chaque ville ${ou(lieu)}.`),
  }];
}
export const carteGelees = (stations: StationGelee[], villes: StationGelee[], b: BilanGelees): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: stations.map(pointGelee), villes: villes.map(pointGelee), cases: casesGelees(b), legende: CLASSES_GELEE, pastille: `HIVER ${b.saison.slice(0, 4)}-${Number(b.saison.slice(0, 4)) + 1}`,
});
