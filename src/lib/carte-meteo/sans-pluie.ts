import type { ReleveTemperature } from './obs-temperature';
import { aLieu, type Propositions } from './affiche-textes';
import { jourLong, partStations } from './dernier-gel';
import { DEPARTEMENTS_FR } from './departements-fr';
import { nomPropre } from './noms-stations';

/**
 * Affiche « Depuis combien de jours il n'a pas plu » : nombre de jours depuis le dernier jour de pluie, station par station (0 : il a plu ce
 * jour). Partagé par le serveur, l'affiche et le Studio Presse.
 */
export interface SansPluie {
  /** Jour de la situation (AAAA-MM-JJ) : journée de pluie en cours, de 6 h UTC à 6 h UTC. */
  jour: string;
}
/** Un jour de pluie, pour Météo-France : 1 mm ou plus. */
export const SEUIL_PLUIE = 1;

const enClair = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' }).replace(/^1 /, '1er ');

/** Valeur d'une bulle ou d'une ville et ce qui la suit : « 24 jours », « pluie ce jour ». */
export const ecrireSec = (v: number): [string, string] => (v <= 0 ? ['pluie', 'ce jour'] : [String(Math.round(v)), v === 1 ? 'jour' : 'jours']);

const AU_MOINS = 'au moins : ';
/** Écrit sous le nom de la station : la date de la dernière pluie, ou le début des mesures lues si elles n'en contiennent aucune. */
export const momentPluie = (pluie: string | null, debut: string, jour: string) =>
  pluie === jour ? '' : pluie ? `depuis le ${enClair(pluie, { day: 'numeric', month: 'long', ...(pluie.slice(0, 4) === jour.slice(0, 4) ? {} : { year: 'numeric' }) })}` : `${AU_MOINS}mesures depuis ${enClair(debut, { month: 'long', year: 'numeric' })}`;

/** « 24 jours », « au moins 400 jours ». */
export const dureeSansPluie = (v: number, moment?: string) => `${moment?.startsWith(AU_MOINS) ? 'au moins ' : ''}${v} jour${v > 1 ? 's' : ''}`;

export const pastilleSec = (s: SansPluie): [string, string] => ['SANS PLUIE', `AU ${enClair(s.jour, { day: 'numeric', month: 'short' }).toUpperCase()}`];

/** Titre : la plus longue durée sans pluie et son lieu, puis la part des stations où il a plu ces sept derniers jours. */
export function propositionsSec(s: SansPluie, stations: ReleveTemperature[], altMax: number, lieu: string, avecDep: boolean): Propositions | null {
  const base = stations.filter((x) => (x.alt ?? 0) <= altMax).sort((a, b) => b.v - a.v);
  if (base.length < 3) return null;
  const r = base[0];
  const dep = DEPARTEMENTS_FR[r.dep];
  const part = partStations(base.filter((x) => x.v < 7).length, base.length);
  const longue = dureeSansPluie(r.v, r.moment);
  const p = {
    titre: [
      `Depuis combien de jours il n’a pas plu${lieu === 'en France' ? '' : ` ${lieu}`}`,
      r.v <= 0 ? 'Il a plu [partout] ce jour' : `[${longue.charAt(0).toUpperCase()}${longue.slice(1)}] sans pluie ${aLieu(`${nomPropre(r.nom)}${avecDep && dep ? ` (${dep})` : ''}`)}`,
      ...(r.v <= 0 ? [] : [part === 0 ? 'Pluie ces 7 derniers jours : [aucune]' : `Pluie ces 7 derniers jours : [${part} %] des stations`]),
    ].join('\n'),
    sous: `Dernier jour avec 1 mm de pluie ou plus, au ${jourLong(s.jour)}`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'la plus longue durée sans pluie et son lieu, puis la part des stations où il a plu ces sept derniers jours' };
}
