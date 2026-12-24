import type { ReleveTemperature } from './obs-temperature';
import { aLieu, type Propositions } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import { ajouterJours } from './pluie-totale';
import type { Sujet } from './studio-presse';
import { hauteurSoleil } from './verglas';

/**
 * Affiche « Soleil du week-end » : durée de soleil prévue le samedi et le dimanche, d'après les nuages d'ARPEGE (Météo-France) ou, quand le
 * week-end est encore trop loin, du CEP. Estimation : ces modèles ne donnent pas la durée de soleil elle-même.
 */
export interface SoleilWeekEnd {
  /** Jours additionnés (AAAA-MM-JJ) : samedi, dimanche ou les deux. */
  jours: string[];
  /** Jours que l'on peut choisir : ceux du week-end qui restent à venir. */
  choix: string[];
  modele: string;
  source: 'Météo-France' | 'Centre européen';
  /** Passage du modèle (ISO). */
  passage: string;
}

/** Nuages d'une échéance (%) ; les trois étages sont nuls si le modèle ne donne que le total. */
export interface Ciel { t: number; total: number | null; bas: number | null; moyens: number | null; hauts: number | null }

/** Hauteur du soleil (degrés) à partir de laquelle il compte : plus bas, il est trop faible pour les appareils de mesure. */
const HAUTEUR_MIN = 4;
const PAS = 20 * 60_000;
const entre = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Part de soleil d'un ciel, de 0 à 1. Les nuages élevés sont souvent un voile que le soleil traverse. Coefficients calés sur les durées de
 * soleil mesurées par 169 stations le 24 décembre 2026.
 */
export function partSoleil(c: Omit<Ciel, 't'>): number | null {
  if (c.bas != null || c.moyens != null || c.hauts != null) return entre(1 - (0.9 * (c.bas ?? 0)) / 100) * entre(1 - (c.moyens ?? 0) / 100) * entre(1 - 0.3 * ((c.hauts ?? 0) / 100) ** 3);
  return c.total == null ? null : entre(1 - 0.9 * (c.total / 100) ** 3);
}

/** Heures de soleil entre deux instants ; entre deux échéances, le ciel change peu à peu. Nul s'il manque une prévision. */
export function heuresSoleil(ciels: Ciel[], lat: number, lon: number, debut: number, fin: number): number | null {
  let somme = 0;
  let k = 0;
  for (let t = debut + PAS / 2; t < fin; t += PAS) {
    if (hauteurSoleil(t, lat, lon) < HAUTEUR_MIN) continue;
    while (k < ciels.length - 2 && ciels[k + 1].t < t) k++;
    const [a, b] = [ciels[k], ciels[Math.min(k + 1, ciels.length - 1)]];
    const [pa, pb] = [partSoleil(a), partSoleil(b)];
    if (pa == null || pb == null) return null;
    const part = b.t === a.t ? 0 : entre((t - a.t) / (b.t - a.t));
    somme += pa + (pb - pa) * part;
  }
  return (somme * PAS) / 3_600_000;
}

const jourSemaine = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();
/** Samedi et dimanche du week-end en cours ou qui vient ; le dimanche après 16 h, ceux du suivant. `heure` : heure de Paris. */
export function joursWeekEnd(jour: string, heure: number): string[] {
  const n = jourSemaine(jour);
  if (n === 0) return heure < 16 ? [jour] : [ajouterJours(jour, 6), ajouterJours(jour, 7)];
  if (n === 6 && heure >= 16) return [ajouterJours(jour, 1)];
  const samedi = ajouterJours(jour, 6 - n);
  return [samedi, ajouterJours(samedi, 1)];
}

const enClair = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' }).replace(/(^|\s)1(?=\s|$)/, '$11er');
const nomJour = (iso: string) => enClair(iso, { weekday: 'long' });
/** « Samedi 26 et dimanche 27 décembre ». */
export function joursEnClair(jours: string[]): string {
  const t = jours.map((j, i) => enClair(j, { weekday: 'long', day: 'numeric', ...(i === jours.length - 1 || j.slice(0, 7) !== jours[jours.length - 1].slice(0, 7) ? { month: 'long' } : {}) })).join(' et ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
export const boutonSoleil = (jours: string[]) => (jours.length > 1 ? 'Week-end entier' : nomJour(jours[0]).replace(/^./, (c) => c.toUpperCase()));
export const pastilleSoleil = (s: SoleilWeekEnd): [string, string] => [
  'SOLEIL',
  (s.jours.length > 1 ? `${enClair(s.jours[0], { day: 'numeric', ...(s.jours[0].slice(0, 7) === s.jours[1].slice(0, 7) ? {} : { month: 'short' }) })} ET ${enClair(s.jours[1], { day: 'numeric', month: 'short' })}` : enClair(s.jours[0], { weekday: 'short', day: 'numeric', month: 'short' })).toUpperCase(),
];
/** Sous le nom d'une bulle, pour les deux jours : « samedi 3 h, dimanche 8 h ». */
export const detailSoleil = (jours: string[], heures: number[]) => (jours.length < 2 ? '' : jours.map((j, i) => `${nomJour(j)} ${heures[i]} h`).join(', '));

const titreCarte = (s: SoleilWeekEnd) => (s.jours.length > 1 || s.choix.length === 1 ? 'Soleil du week-end' : 'Durée de soleil prévue');

/** Titre : le lieu le plus ensoleillé, puis le moins ensoleillé. */
export function propositionsSoleil(s: SoleilWeekEnd, stations: ReleveTemperature[], altMax: number, lieu: string, avecDep: boolean): Propositions | null {
  const base = stations.filter((x) => (x.alt ?? 0) <= altMax);
  if (base.length < 3) return null;
  const plus = base.reduce((a, b) => (b.v > a.v ? b : a));
  const moins = base.reduce((a, b) => (b.v < a.v ? b : a));
  const ou = (r: ReleveTemperature) => aLieu(`${r.nom}${avecDep && DEPARTEMENTS_FR[r.dep] ? ` (${DEPARTEMENTS_FR[r.dep]})` : ''}`);
  const p = {
    titre: [
      `${titreCarte(s)}${lieu === 'en France' ? '' : ` ${lieu}`}`,
      ...(plus.v < 1 ? ['[Presque pas de soleil] prévu'] : plus.v === moins.v ? [`Partout : [${plus.v} h] de soleil`] : [`Le plus : [${plus.v} h] ${ou(plus)}`, `Le moins : [${moins.v} h] ${ou(moins)}`]),
    ].join('\n'),
    sous: `${joursEnClair(s.jours)}, ${s.jours.length > 1 ? 'total des deux jours' : 'du lever au coucher'}`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'presse', raison: 'le lieu le plus ensoleillé, puis le moins ensoleillé' };
}

/** Pour le Studio Presse : les villes, de la plus ensoleillée à la moins ensoleillée. */
export interface SoleilPresse { soleil: SoleilWeekEnd; points: Pick<ReleveTemperature, 'nom' | 'dep' | 'lat' | 'lon' | 'alt' | 'v' | 'moment'>[] }
/** Sujet proposé quand le week-end est à quatre jours au plus. */
export function sujetSoleil(d: SoleilPresse, points: SoleilPresse['points'], lieu: string, avecDep: boolean, aujourdhui: string): Sujet[] {
  if (points.length < 2 || d.soleil.jours[0] > ajouterJours(aujourdhui, 4)) return [];
  const plus = points.reduce((a, b) => (b.v > a.v ? b : a));
  const moins = points.reduce((a, b) => (b.v < a.v ? b : a));
  const ou = (p: SoleilPresse['points'][number]) => aLieu(`${p.nom}${avecDep && DEPARTEMENTS_FR[p.dep] ? ` (${DEPARTEMENTS_FR[p.dep]})` : ''}`);
  const quand = joursEnClair(d.soleil.jours).replace(/^./, (c) => c.toLowerCase());
  return [{
    id: 'soleil-week-end', note: Math.min(75, 42 + Math.round((plus.v - moins.v) * (d.soleil.jours.length > 1 ? 1.2 : 2.4))), rubrique: 'Soleil', couleur: '#d97706', carte: 'soleil-week-end',
    titre: plus.v < 1 ? `Un week-end presque sans soleil ${lieu}` : `Soleil du week-end ${lieu} : jusqu’à ${plus.v} h ${ou(plus)}`,
    texte: `Durée de soleil prévue ${quand} : ${plus.v} h ${ou(plus)}${plus.moment ? ` (${plus.moment})` : ''}, ${moins.v} h ${ou(moins)}${moins.moment ? ` (${moins.moment})` : ''}. Estimation d’après les nuages prévus par ${d.soleil.source === 'Météo-France' ? 'Météo-France' : 'le Centre européen'}.`,
  }];
}
