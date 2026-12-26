import { aLieu, typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import { nomSansSuffixe } from './derniere-neige';
import type { CasesClimat } from './fiche-climat';
import { depStation } from './stations-bilan';
import type { Sujet } from './studio-presse';

/**
 * Affiche « La durée des étés et des hivers » : combien de jours de l'année sont aussi chauds que les trois mois d'été de 1961-1990, et aussi froids que
 * ses trois mois d'hiver, en moyenne sur les 30 dernières années. Préparé une fois par an par scripts/duree-saisons.py.
 */
type Periode = [premier: number, dernier: number];
export type StationDureeBrute = [id: string, nom: string, dep: string, lat: number, lon: number, alt: number, eteAvant: Periode, ete: Periode, hiverAvant: Periode, hiver: Periode | null];
export interface FichierDuree { fin: number; stations: StationDureeBrute[] }
export type SaisonDuree = 'ete' | 'hiver';
export interface StationDuree {
  id: string;
  /** Nom affiché : la ville, ou la station. */
  nom: string;
  station: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number;
  eteAvant: Periode;
  ete: Periode;
  hiverAvant: Periode;
  hiver: Periode | null;
  /** Jours d'été gagnés, jours d'hiver perdus (positifs). */
  gain: number;
  perte: number;
  etes: number;
}
export const duree = (p: Periode | null) => (p ? ((p[1] - p[0] + 365) % 365) + 1 : 0);
export const stationDuree = ([id, nom, dep, lat, lon, alt, eteAvant, ete, hiverAvant, hiver]: StationDureeBrute): StationDuree => ({
  id, nom: nomSansSuffixe(nom), station: nomSansSuffixe(nom), dep: depStation(dep, lat), lat, lon, alt, eteAvant, ete, hiverAvant, hiver, gain: duree(ete) - duree(eteAvant), perte: duree(hiverAvant) - duree(hiver), etes: 60,
});

const classes = (couleurs: string[], bornes: number[]) => couleurs.map((couleur, i) => ({
  couleur, max: bornes[i] ?? Infinity, nom: i === 0 ? `moins de ${bornes[0]} j` : i === bornes.length ? `${bornes[i - 1]} j ou plus` : `${bornes[i - 1]} à ${bornes[i] - 1} j`,
}));
export const CLASSES_DUREE = {
  ete: classes(['#c99a00', '#e58a1c', '#df6420', '#cf2a1c', '#a01230', '#63102f'], [22, 25, 28, 31, 34]),
  hiver: classes(['#4c9ed9', '#2f7fc4', '#1c5fa8', '#5b57b8', '#7d3fa6', '#5a1f73'], [30, 35, 40, 45, 55]),
};
const valeur = (s: StationDuree, saison: SaisonDuree) => (saison === 'ete' ? s.gain : s.perte);
export const couleurDuree = (s: StationDuree, saison: SaisonDuree) => CLASSES_DUREE[saison].find((c) => valeur(s, saison) < c.max)!.couleur;

export interface BilanDuree { fin: number; n: number; gain: number; perte: number; ville: StationDuree }
export function bilanDuree(stations: StationDuree[], villes: StationDuree[], fin: number): BilanDuree | null {
  if (!villes.length) return null;
  const moyenne = (l: number[]) => Math.round(l.reduce((a, b) => a + b, 0) / l.length);
  return { fin, n: stations.length, gain: moyenne(stations.map((s) => s.gain)), perte: moyenne(stations.map((s) => s.perte)), ville: villes.find((v) => v.nom === 'Perpignan') ?? villes[0] };
}

const jourMois = (rang: number) => new Date(Date.UTC(2001, 0, 1 + rang)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/^1 /, '1er ');
export const periodeEnClair = (p: Periode) => `du ${jourMois(p[0])} au ${jourMois(p[1])}`;
const signe = (n: number, positif: boolean) => `${n === 0 ? '' : positif ? '+' : '−'}${n} j`;
const recentes = (b: { fin: number }) => `${b.fin - 29}-${b.fin}`;
/** Hiver devenu trop court pour donner un nombre de jours sérieux : la courbe des températures frôle à peine le niveau d'autrefois. */
const COURT = 15;
export const hiverEnClair = (s: StationDuree) => (duree(s.hiver) < COURT ? `moins de ${COURT} jours` : `${duree(s.hiver)} jours`);

const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
export const titreDuree = (b: BilanDuree, saison: SaisonDuree) =>
  typographieFr(saison === 'ete' ? `Des étés plus longs\n${b.ville.nom} : ${b.ville.gain} jours de plus` : `Des hivers plus courts\n${b.ville.nom} : ${duree(b.ville.hiver) < COURT ? 'presque disparu' : `${b.ville.perte} jours de moins`}`);
export const sousDuree = (saison: SaisonDuree) => (saison === 'ete' ? 'Jours d’été gagnés depuis 1961-1990, et jours d’hiver perdus' : 'Jours d’hiver perdus depuis 1961-1990, et jours d’été gagnés');
export const sourceDuree = (b: BilanDuree) =>
  typographieFr(`Source : Météo-France, températures ${recentes(b)} comparées à 1961-1990. Été : jours aussi chauds que les trois mois d’été d’autrefois ; hiver : aussi froids que ses trois mois d’hiver.`);
export function casesDuree(b: BilanDuree): CasesClimat {
  const { ville: v } = b;
  return {
    annee: [
      { nom: 'Été aujourd’hui', valeur: `${duree(v.ete)} jours`, detail: `${duree(v.eteAvant)} autrefois à ${v.nom}`, ton: 'chaleur' },
      { nom: 'Hiver aujourd’hui', valeur: duree(v.hiver) < COURT ? `< ${COURT} jours` : `${duree(v.hiver)} jours`, detail: `${duree(v.hiverAvant)} autrefois à ${v.nom}`, ton: 'gel' },
      { nom: 'Été, en moyenne', valeur: signe(b.gain, true), detail: b.n > 1 ? `sur ${b.n} stations` : 'une seule station', ton: 'soleil' },
      { nom: 'Hiver, en moyenne', valeur: signe(b.perte, false), detail: b.n > 1 ? `sur ${b.n} stations` : 'une seule station', ton: 'pluie' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanDuree) => {
  const { ville: v } = b;
  return [
    `${v.nom} : l’été dure maintenant ${duree(v.ete)} jours, ${periodeEnClair(v.ete)}, contre ${duree(v.eteAvant)} jours dans les années 1961-1990 (${periodeEnClair(v.eteAvant)}).`,
    duree(v.hiver) < COURT ? 'La période aussi froide que les hivers d’autrefois a presque disparu.' : `L’hiver, lui, est passé de ${duree(v.hiverAvant)} à ${duree(v.hiver)} jours (${periodeEnClair(v.hiver!)}).`,
    b.n > 1 ? `En moyenne sur ${b.n} stations, l’été a gagné ${b.gain} jours et l’hiver en a perdu ${b.perte}.` : '',
  ].filter(Boolean).join(' ');
};
export const texteDuree = (b: BilanDuree, lieu: string, villes: StationDuree[]) =>
  typographieFr([
    `La durée des étés et des hivers ${ou(lieu)}`, '', phrases(b), '',
    `Ville par ville : ${villes.map((v) => `${v.nom} ${v.gain} jours d’été de plus, ${v.perte} jours d’hiver de moins`).join(' ; ')}.`, '',
    `Été : jours de l’année aussi chauds, en moyenne, que les trois mois les plus chauds de 1961-1990. Hiver : aussi froids que ses trois mois les plus froids. Mesures de Météo-France, ${recentes(b)} comparées à 1961-1990.`,
  ].join('\n'));

/** Studio Presse : aux changements de saison (juin, septembre, seconde moitié de décembre). */
export function sujetDuree(jour: string, b: BilanDuree | null, lieu: string): Sujet[] {
  if (!b || !/-(06|09)-|-12-(1[5-9]|2\d|3\d)/.test(jour)) return [];
  return [{
    id: 'duree-saisons', note: 45, rubrique: 'Climat', couleur: '#cf2a1c', carte: 'duree-saisons',
    titre: typographieFr(`L’été dure ${b.ville.gain} jours de plus qu’autrefois ${aLieu(b.ville.nom)}`),
    texte: typographieFr(`${phrases(b)} La carte donne le nombre de jours de chaque ville ${ou(lieu)}.`),
  }];
}

const pointDuree = (s: StationDuree, saison: SaisonDuree): PointAnnee => {
  const [ete, hiver] = [signe(s.gain, true), duree(s.hiver) < COURT ? 'très court' : signe(s.perte, false)];
  return { nom: s.nom, lat: s.lat, lon: s.lon, alt: s.alt, couleur: couleurDuree(s, saison), grand: saison === 'ete' ? ete : hiver, petit: saison === 'ete' ? `hiver ${hiver}` : `été ${ete}` };
};
export const carteDuree = (stations: StationDuree[], villes: StationDuree[], b: BilanDuree, saison: SaisonDuree): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: stations.map((s) => pointDuree(s, saison)), villes: villes.map((s) => pointDuree(s, saison)), cases: casesDuree(b), legende: CLASSES_DUREE[saison], pastille: saison === 'ete' ? 'DURÉE DE L’ÉTÉ' : 'DURÉE DE L’HIVER',
});
