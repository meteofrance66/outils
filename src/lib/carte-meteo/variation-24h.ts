import type { ReleveTemperature } from './obs-temperature';
import { aLieu, faitsTemperature, heureParis, type Propositions } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import { ecartMoyen, ecartSigne } from './ecart-normale';
import { nomPropre } from './noms-stations';

/**
 * Affiche de la variation de la température sur 24, 48 ou 72 heures : la dernière heure pleine relevée, comparée à la même heure un, deux ou trois jours plus tôt, station
 * par station. Partagé par le serveur, l'affiche et le Studio Presse.
 */
export interface Variation24h {
  /** Relevé de départ (ISO). */
  de: string;
  /** Relevé d'arrivée (ISO). */
  a: string;
}

export const DUREES_VARIATION = [24, 48, 72] as const;
export type DureeVariation = (typeof DUREES_VARIATION)[number];
export const heuresVariation = (v: Variation24h) => Math.round((Date.parse(v.a) - Date.parse(v.de)) / 3_600_000);

const enParis = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString('fr-FR', { ...o, timeZone: 'Europe/Paris' });
/** « mercredi ». */
export const nomDuJour = (iso: string) => enParis(iso, { weekday: 'long' });
const jourMois = (iso: string) => enParis(iso, { weekday: 'long', day: 'numeric', month: 'long' }).replace(/ 1 /, ' 1er ');
/** « que mercredi à la même heure » ; le jour du changement d'heure, 24 heures plus tôt l'horloge n'affichait pas la même heure. */
export const queLaVeille = (v: Variation24h) => `${nomDuJour(v.de)}${heureParis(v.de) === heureParis(v.a) ? ' à la même heure' : ''}`;

/** « entre mercredi 23 décembre 14h00 et jeudi 24 décembre 14h00 ». */
export const periodeVariation = (v: Variation24h) => `entre ${jourMois(v.de)} ${heureParis(v.de)} et ${jourMois(v.a)} ${heureParis(v.a)}`;

/** Sous-titre court : « de mercredi 23 à jeudi 24 décembre, à 14h00 » ; au changement de mois ou d'heure, les deux dates en entier. */
export function periodeCourte(v: Variation24h): string {
  const mois = (iso: string) => enParis(iso, { month: 'long' });
  if (mois(v.de) !== mois(v.a) || heureParis(v.de) !== heureParis(v.a)) return periodeVariation(v);
  return `de ${jourMois(v.de).replace(` ${mois(v.de)}`, '')} à ${jourMois(v.a)}, à ${heureParis(v.a)}`;
}

export const pastilleVariation = (v: Variation24h): [string, string] => [`EN ${heuresVariation(v)} HEURES`, `${enParis(v.a, { weekday: 'short', day: 'numeric' }).toUpperCase()} À ${heureParis(v.a)}`];

/** Titre : plus chaud ou plus froid que la veille, la variation moyenne, puis la plus forte variation dans ce sens et son lieu. */
export function propositionsVariation(v: Variation24h, stations: ReleveTemperature[], altMax: number, lieu: string, avecDep: boolean): Propositions | null {
  const f = faitsTemperature(stations, altMax);
  const moyenne = ecartMoyen(stations, altMax);
  if (!f || moyenne == null) return null;
  const ou = lieu === 'en France' ? '' : ` ${lieu}`;
  /** Le mot suit la valeur citée : une petite zone peut être toute en baisse avec une moyenne arrondie à zéro. */
  const extreme = (r: ReleveTemperature) => {
    const dep = DEPARTEMENTS_FR[r.dep];
    return `${r.v > 0 ? 'La plus forte hausse' : r.v < 0 ? 'La plus forte baisse' : 'Aucun changement'} : [${ecartSigne(r.v)}°C] ${aLieu(`${nomPropre(r.nom)}${avecDep && dep ? ` (${dep})` : ''}`)}`;
  };
  const enHeures = `en ${heuresVariation(v)} heures`;
  const stable = Math.abs(moyenne) < 0.5;
  /** Moyenne proche de zéro parce que des hausses et des baisses nettes se compensent : « stable » serait trompeur. */
  const partage = stable && f.base.filter((s) => s.v >= 1.5).length >= f.base.length * 0.1 && f.base.filter((s) => s.v <= -1.5).length >= f.base.length * 0.1;
  const p = {
    titre: (partage
      ? [`Hausses et baisses ${enHeures}${ou}`, extreme(f.chaud), extreme(f.froid)]
      : [stable ? `Température presque stable ${enHeures}${ou}` : `${moyenne > 0 ? 'Plus chaud que' : 'Plus froid que'} ${queLaVeille(v)}${ou}`, `En moyenne : [${ecartSigne(moyenne)}°C]`, extreme(moyenne >= 0 ? f.chaud : f.froid)]
    ).join('\n'),
    sous: `Évolution ${periodeCourte(v)}`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: partage ? 'hausses et baisses se compensent : la plus forte de chaque, et leurs lieux' : 'la variation moyenne de la zone, puis la plus forte variation et son lieu' };
}
