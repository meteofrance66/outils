import { aLieu, typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import { nomStation, type CasesClimat } from './fiche-climat';
import { joursEntre } from './pluie-totale';
import { depStation } from './stations-bilan';
import type { Sujet } from './studio-presse';

/**
 * Affiche « La dernière neige » : dernier jour où une station de Météo-France a mesuré au moins 1 cm de neige au sol.
 * Calculée chaque matin sur le VPS (scripts/derniere-neige/derniere-neige.py), qui écarte les faux signaux des capteurs et les stations aux mesures trop trouées.
 */
export type StationNeigeBrute = [id: string, nom: string, dep: string, lat: number, lon: number, alt: number, dernier: string | null, cm: number, gros: string | null, grosCm: number, debut: string];
export interface FichierNeige { fin: string; stations: StationNeigeBrute[] }
export interface StationNeige {
  id: string;
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number;
  /** Dernier jour avec de la neige au sol ; nul si la station n'en a jamais mesuré. */
  dernier: string | null;
  /** Plus grande hauteur de cet épisode. */
  cm: number;
  /** Dernier épisode de 10 cm ou plus : jour et hauteur du maximum. */
  gros: string | null;
  grosCm: number;
  debut: number;
  /** Années de mesures. */
  etes: number;
}
/** Nom d'une station sans son suffixe technique (« SELESTAT SA », « LA_BRESSE_SAPC »). */
export const nomSansSuffixe = (nom: string) => nomStation(nom.replace(/[ _-]+(SAPC|NIVO|NIVOSE|SA|RAD|RADOME|CLIM|\(.*\))$/i, '').replace(/_/g, ' ').replace(/^(L[AE])-/i, '$1 '));
export const stationNeige = ([id, nom, dep, lat, lon, alt, dernier, cm, gros, grosCm, debut]: StationNeigeBrute, fin: string): StationNeige => ({
  id, nom: nomSansSuffixe(nom), dep: depStation(dep, lat), lat, lon, alt, dernier, cm, gros, grosCm, debut: Number(debut.slice(0, 4)), etes: Number(fin.slice(0, 4)) - Number(debut.slice(0, 4)),
});

const PLAINE = 500;
/** Un hiver porte l'année de son mois d'août. */
const hiver = (iso: string) => Number(iso.slice(0, 4)) - (iso.slice(5) < '08-01' ? 1 : 0);
export const CLASSES_NEIGE = [
  { nom: 'cet hiver', couleur: '#1c5fa8' },
  { nom: 'l’hiver dernier', couleur: '#4c9ed9' },
  { nom: 'il y a 2 à 4 hivers', couleur: '#9b6dd0' },
  { nom: 'il y a 5 à 9 hivers', couleur: '#e07b1f' },
  { nom: '10 hivers ou plus', couleur: '#d2261b' },
  { nom: 'aucune mesurée', couleur: '#6b7280' },
];
export function couleurNeige(dernier: string | null, fin: string): string {
  if (!dernier) return CLASSES_NEIGE[5].couleur;
  const n = hiver(fin) - hiver(dernier);
  return CLASSES_NEIGE[n <= 0 ? 0 : n === 1 ? 1 : n < 5 ? 2 : n < 10 ? 3 : 4].couleur;
}
const date = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { ...options, timeZone: 'UTC' }).replace(/^1 /, '1er ');
const jourLong = (iso: string) => date(iso, { day: 'numeric', month: 'long', year: 'numeric' });
const moisLong = (iso: string) => date(iso, { month: 'long', year: 'numeric' });
const moisCourt = (iso: string) => date(iso, { month: 'short', year: 'numeric' });
/** « il y a 14 ans », « cet hiver ». */
export function ilYA(dernier: string, fin: string): string {
  const n = hiver(fin) - hiver(dernier);
  if (n <= 0) return joursEntre(dernier, fin) <= 2 ? 'en ce moment' : 'cet hiver';
  const ans = Number(fin.slice(0, 4)) - Number(dernier.slice(0, 4)) - (fin.slice(5) < dernier.slice(5) ? 1 : 0);
  return n === 1 ? 'l’hiver dernier' : `il y a ${ans} an${ans > 1 ? 's' : ''}`;
}

export interface BilanNeige {
  fin: string;
  n: number;
  /** Les parts portent sur les stations de plaine, sauf dans une zone de montagne. */
  plaine: boolean;
  /** Part (%) des stations blanches au moins un jour depuis le 1er août ; et depuis plus de cinq hivers sans neige. */
  cetHiver: number | null;
  longtemps: number;
  base: number;
  ville: StationNeige;
}
export function bilanNeige(stations: StationNeige[], villes: StationNeige[], fin: string): BilanNeige | null {
  if (!villes.length) return null;
  const bas = stations.filter((s) => s.alt < PLAINE);
  const plaine = bas.length >= 3;
  const base = plaine ? bas : stations;
  const blanches = base.filter((s) => s.dernier && hiver(s.dernier) === hiver(fin)).length;
  const candidates = villes.filter((v) => v.alt < PLAINE);
  return {
    fin, n: stations.length, plaine, base: base.length,
    cetHiver: base.length < 3 ? null : Math.round((100 * blanches) / base.length),
    longtemps: base.filter((s) => !s.dernier || hiver(fin) - hiver(s.dernier) >= 5).length,
    // Perpignan d'abord ; ailleurs, la neige la plus lointaine.
    ville: villes.find((v) => v.nom === 'Perpignan') ?? [...(candidates.length ? candidates : villes)].sort((a, b) => (a.dernier ?? '0').localeCompare(b.dernier ?? '0'))[0],
  };
}

const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
export const neigeEnClair = (s: StationNeige) => (s.dernier ? `${jourLong(s.dernier)}, ${s.cm} cm` : `aucune depuis ${s.debut}`);
export const grosEnClair = (s: StationNeige) => (s.gros ? `${jourLong(s.gros)}, ${s.grosCm} cm` : `aucune depuis ${s.debut}`);
export const titreNeige = (b: BilanNeige) => typographieFr(`La dernière neige au sol\n${b.ville.nom} : ${b.ville.dernier ? moisLong(b.ville.dernier) : `aucune depuis ${b.ville.debut}`}`);
export const SOUS_NEIGE = 'Dernière fois avec au moins 1 cm au sol, et épaisseur maximale';
export const sourceNeige = (b: BilanNeige) => typographieFr(`Source : Météo-France, neige au sol mesurée jusqu’au ${jourLong(b.fin)}. Un point par station ; faux signaux des capteurs et stations aux mesures trop incomplètes écartés.`);
export function casesNeige(b: BilanNeige): CasesClimat {
  const { ville: v } = b;
  const stations = b.plaine ? 'des stations de plaine' : 'des stations';
  return {
    annee: [
      { nom: 'Neige cet hiver', valeur: b.cetHiver == null ? '–' : `${b.cetHiver} %`, detail: stations, ton: 'pluie' },
      { nom: v.nom, valeur: v.dernier ? moisCourt(v.dernier) : 'aucune', detail: v.dernier ? `${v.cm} cm, ${ilYA(v.dernier, b.fin)}` : `depuis ${v.debut}`, ton: 'chaleur' },
      { nom: '10 cm ou plus', valeur: v.gros ? moisCourt(v.gros) : 'aucune', detail: v.gros ? `${v.grosCm} cm à ${v.nom}` : `depuis ${v.debut}`, ton: 'gel' },
      { nom: 'Rien depuis 5 hivers', valeur: String(b.longtemps), detail: `station${b.longtemps > 1 ? 's' : ''} sur ${b.base}${b.plaine ? ' en plaine' : ''}`, ton: 'vent' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanNeige) => {
  const { ville: v } = b;
  return [
    v.dernier ? `${v.nom} : la dernière neige au sol date du ${jourLong(v.dernier)} (${v.cm} cm, ${ilYA(v.dernier, b.fin)}).` : `${v.nom} : aucune neige au sol mesurée depuis ${v.debut}.`,
    v.gros && v.gros !== v.dernier && v.grosCm > v.cm ? `La dernière fois avec 10 cm ou plus, c’était le ${jourLong(v.gros)} : ${v.grosCm} cm.` : '',
    b.cetHiver == null ? '' : `Cet hiver, ${b.cetHiver} % des stations${b.plaine ? ' de plaine' : ''} ont déjà eu de la neige au sol.`,
  ].filter(Boolean).join(' ');
};
export const texteNeige = (b: BilanNeige, lieu: string, villes: StationNeige[]) =>
  typographieFr([
    `La dernière neige ${ou(lieu)}`, '', phrases(b), '',
    `Ville par ville : ${villes.map((v) => `${v.nom} ${v.dernier ? `${jourLong(v.dernier)} (${v.cm} cm)` : `aucune depuis ${v.debut}`}`).join(' ; ')}.`, '',
    `Neige au sol : au moins 1 cm mesuré par Météo-France, données jusqu’au ${jourLong(b.fin)}.`,
  ].join('\n'));

/** Studio Presse : sujet de saison, de novembre à mars ; plus haut quand la ville du titre vient d'être blanche. */
export function sujetNeige(jour: string, b: BilanNeige | null, lieu: string): Sujet[] {
  if (!b || !['11', '12', '01', '02', '03'].includes(jour.slice(5, 7))) return [];
  const { ville: v } = b;
  return [{
    id: 'derniere-neige', note: v.dernier && v.alt < PLAINE && joursEntre(v.dernier, jour) <= 4 ? 74 : 46, rubrique: 'Neige', couleur: '#1c5fa8', carte: 'derniere-neige',
    titre: typographieFr(v.dernier ? `La dernière neige ${aLieu(v.nom)} : ${moisLong(v.dernier)}` : `Aucune neige au sol ${aLieu(v.nom)} depuis ${v.debut}`),
    texte: typographieFr(`${phrases(b)} La carte donne la date de chaque ville ${ou(lieu)}.`),
  }];
}

const pointNeige = (s: StationNeige, fin: string): PointAnnee => ({ nom: s.nom, lat: s.lat, lon: s.lon, alt: s.alt, couleur: couleurNeige(s.dernier, fin), grand: s.dernier ? moisCourt(s.dernier) : 'aucune', petit: s.dernier ? `${s.cm} cm` : `depuis ${s.debut}` });
export const carteNeige = (stations: StationNeige[], villes: StationNeige[], b: BilanNeige): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: stations.map((s) => pointNeige(s, b.fin)), villes: villes.map((s) => pointNeige(s, b.fin)), cases: casesNeige(b), legende: CLASSES_NEIGE, pastille: 'DERNIÈRE NEIGE', flocons: true,
});
