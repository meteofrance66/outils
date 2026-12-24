import type { ReleveTemperature } from './obs-temperature';
import { aLieu, type Propositions } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import { nomPropre } from './noms-stations';
import { joursEntre } from './pluie-totale';

/**
 * Affiche « Depuis quand il n'a pas gelé » : nombre de jours depuis la dernière minimale de 0°C ou moins, station par station (0 : il a gelé
 * ce jour). Partagé par le serveur, l'affiche et le Studio Presse.
 */
export interface SansGel {
  /** Jour de la situation (AAAA-MM-JJ). */
  jour: string;
}

const enClair = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' }).replace(/^1 | 1 /, (m) => m.replace('1', '1er'));
export const jourLong = (iso: string) => enClair(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const date = (iso: string) => enClair(iso, { day: 'numeric', month: 'long', year: 'numeric' });

/** À partir de deux ans, la durée s'écrit en années. */
const ANS = 730;
const ans = (v: number) => Math.floor(v / 365.25 + 0.003);
/** Valeur d'une bulle ou d'une ville et ce qui la suit : « 351 jours », « 8 ans », « gel ce jour ». */
export const ecrireGel = (v: number): [string, string] => (v >= ANS ? [String(ans(v)), 'ans'] : v <= 0 ? ['gel', 'ce jour'] : [String(Math.round(v)), v === 1 ? 'jour' : 'jours']);

const AU_MOINS = 'au moins : ';
/** Écrit sous le nom de la station : la date du dernier gel, ou le début des mesures si elles n'en contiennent aucun. */
export const momentGel = (gel: string | null, debut: string, jour: string) => (gel === jour ? '' : gel ? `depuis le ${date(gel)}` : `${AU_MOINS}mesures depuis ${enClair(debut, { month: 'long', year: 'numeric' })}`);

/** « 351 jours », « 8 ans et 9 mois », « au moins 6 ans ». */
export function dureeSansGel(v: number, moment?: string): string {
  const mois = Math.floor((v - ans(v) * 365.25) / 30.44);
  const duree = v < ANS ? `${v} jour${v > 1 ? 's' : ''}` : `${ans(v)} ans${mois > 0 ? ` et ${mois} mois` : ''}`;
  return `${moment?.startsWith(AU_MOINS) ? 'au moins ' : ''}${duree}`;
}

export const pastilleGel = (g: SansGel): [string, string] => ['SANS GEL', `AU ${enClair(g.jour, { day: 'numeric', month: 'short' }).toUpperCase()}`];

/** Premier jour de la saison froide en cours (1er juillet). */
export const debutSaison = (jour: string) => `${Number(jour.slice(0, 4)) - (jour.slice(5) < '07-01' ? 1 : 0)}-07-01`;
/** La station n'a pas encore gelé depuis le 1er juillet. */
export const pasEncoreGele = (v: number, jour: string) => v > joursEntre(debutSaison(jour), jour);

/** Part (%) arrondie, sans jamais écrire 0 ou 100 % quand ce n'est pas exactement le cas. */
export const partStations = (n: number, total: number) => (n === 0 ? 0 : n === total ? 100 : Math.min(99, Math.max(1, Math.round((n / total) * 100))));

/** Titre : la plus longue durée sans gel et son lieu, puis la part des stations où il a gelé ces sept derniers jours. */
export function propositionsGel(g: SansGel, stations: ReleveTemperature[], altMax: number, lieu: string, avecDep: boolean): Propositions | null {
  const base = stations.filter((s) => (s.alt ?? 0) <= altMax).sort((a, b) => b.v - a.v);
  if (base.length < 3) return null;
  const r = base[0];
  const dep = DEPARTEMENTS_FR[r.dep];
  const part = partStations(base.filter((s) => s.v < 7).length, base.length);
  const longue = dureeSansGel(r.v, r.moment);
  const p = {
    titre: [
      `Depuis quand il n’a pas gelé${lieu === 'en France' ? '' : ` ${lieu}`}`,
      r.v <= 0 ? 'Il a gelé [partout] ce jour' : `[${longue.charAt(0).toUpperCase()}${longue.slice(1)}] sans gel ${aLieu(`${nomPropre(r.nom)}${avecDep && dep ? ` (${dep})` : ''}`)}`,
      ...(r.v <= 0 ? [] : [part === 0 ? 'Gel ces 7 derniers jours : [aucun]' : `Gel ces 7 derniers jours : [${part} %] des stations`]),
    ].join('\n'),
    sous: `Dernière température de 0°C ou moins, au ${jourLong(g.jour)}`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'la plus longue durée sans gel et son lieu, puis la part des stations où il a gelé ces sept derniers jours' };
}
