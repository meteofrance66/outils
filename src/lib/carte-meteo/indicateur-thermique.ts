/**
 * Indicateur thermique national prévu : température moyenne de la France (moyenne des départements, comme dans Graph),
 * jour par jour sur 10 jours, face à la normale 1991-2020. Partagé par le serveur, l'affiche et le tableau de bord.
 */
import type { CasesClimat } from './fiche-climat';

export interface JourIndicateur {
  /** AAAA-MM-JJ (heure de Paris). */
  d: string;
  /** Moyenne nationale de la journée : (maxi + mini) / 2, °C. */
  tm: number;
  tx: number;
  tn: number;
  normale: number;
}

export interface Indicateur {
  genere: string;
  /** Écart moyen retiré au modèle pour le caler sur les stations (°C), et nombre de départements calés. */
  calage: { tx: number; tn: number; departements: number } | null;
  source: string;
  jours: JourIndicateur[];
  /**
   * Extrêmes prévus au centre des départements (calés sur leurs stations) : mini la plus basse, maxi la plus haute (°C, département, jour),
   * et la plus forte neige cumulée sur la période (cm, prévision brute, centres sous 400 m seulement).
   */
  extremes?: { tn: { v: number; dep: string; d: string }; tx: { v: number; dep: string; d: string }; neige: { cm: number; dep: string } | null } | null;
}

/** Normale du jour, interpolée entre les normales mensuelles (prises au milieu de chaque mois). */
export function normaleDuJour(mensuelles: number[], d: string): number {
  const [a, m, j] = d.split('-').map(Number);
  const dans = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const position = m - 1 + (j - 0.5) / dans - 0.5;
  const i = Math.floor(position);
  const r = position - i;
  const v = (k: number) => mensuelles[((k % 12) + 12) % 12];
  return v(i) + (v(i + 1) - v(i)) * r;
}

const arrondi = (v: number) => Math.round(v * 10) / 10;
export const degres = (v: number) => `${arrondi(v).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}°C`;
export const ecartSigne = (v: number) => `${v >= 0.05 ? '+' : v <= -0.05 ? '−' : ''}${Math.abs(arrondi(v)).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}°C`;
const jourCourt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', timeZone: 'UTC' }).replace(/^(\S+) 1$/, '$1 1er');
/** « samedi 9 janvier ». */
const jourLong = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/^(\S+) 1 /, '$1 1er ');
export const jourEtiquette = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).replace('.', '');

export interface BilanIndicateur {
  moyenne: number;
  normale: number;
  ecartMoyen: number;
  froid: JourIndicateur & { ecart: number };
  doux: JourIndicateur & { ecart: number };
  /** Variation marquante : écart d'au moins 3°C à la normale, ou 5°C entre le jour le plus froid et le plus doux. */
  fort: boolean;
  /** Jours à 2°C ou plus sous / au-dessus de la normale. */
  joursFroids: number;
  joursDoux: number;
  /** « Un bref coup de froid », « Une douceur remarquable »… */
  titre: string;
}

export function bilanIndicateur(i: Indicateur): BilanIndicateur | null {
  const j = i.jours.map((x) => ({ ...x, ecart: x.tm - x.normale }));
  if (j.length < 5) return null;
  const moyenne = j.reduce((s, x) => s + x.tm, 0) / j.length;
  const normale = j.reduce((s, x) => s + x.normale, 0) / j.length;
  const froid = j.reduce((a, b) => (b.ecart < a.ecart ? b : a));
  const doux = j.reduce((a, b) => (b.ecart > a.ecart ? b : a));
  const joursFroids = j.filter((x) => x.ecart <= -2).length;
  const joursDoux = j.filter((x) => x.ecart >= 2).length;
  const amplitude = Math.max(...j.map((x) => x.tm)) - Math.min(...j.map((x) => x.tm));
  const fort = froid.ecart <= -3 || doux.ecart >= 3 || amplitude >= 5;
  const mois = Number(j[0].d.slice(5, 7));
  const ete = mois >= 5 && mois <= 9;
  // Le plus marquant des deux côtés donne le titre.
  const cote = -froid.ecart >= doux.ecart ? 'froid' : 'doux';
  const nb = cote === 'froid' ? joursFroids : joursDoux;
  // Froid et douceur marqués tous les deux : dans l'ordre où ils arrivent.
  const premierFroid = j.find((x) => x.ecart <= -3)?.d;
  const premierDoux = j.find((x) => x.ecart >= 3)?.d;
  const lesDeux = premierFroid && premierDoux ? (premierFroid < premierDoux ? (ete ? 'De la fraîcheur, puis de la chaleur' : 'Un coup de froid, puis un redoux') : ete ? 'De la chaleur, puis de la fraîcheur' : 'Un redoux, puis un coup de froid') : null;
  const titre = lesDeux ?? (!fort
    ? Math.abs(moyenne - normale) < 1
      ? 'Des températures proches des normales'
      : moyenne > normale ? 'Un peu plus doux que la normale' : 'Un peu plus frais que la normale'
    : cote === 'froid'
      ? nb <= 3 ? 'Un bref coup de froid' : ete ? 'Une fraîcheur inhabituelle' : 'Un coup de froid qui dure'
      : ete ? (nb <= 3 ? 'Un pic de chaleur' : 'Une chaleur qui s’installe') : nb <= 3 ? 'Un bref redoux' : 'Une douceur qui dure');
  return { moyenne, normale, ecartMoyen: moyenne - normale, froid, doux, fort, joursFroids, joursDoux, titre };
}

export const titreIndicateur = (b: BilanIndicateur) => `Indicateur thermique national : ${b.titre.charAt(0).toLowerCase()}${b.titre.slice(1)}`;
export const sousIndicateur = (i: Indicateur) => `Température moyenne de la France du ${jourLong(i.jours[0].d)} au ${jourLong(i.jours[i.jours.length - 1].d)}, face à la normale 1991-2020`;
export const sourceIndicateur = (i: Indicateur) => `${i.source}. Moyenne des départements, normale 1991-2020 des stations de Météo-France.`;

export function casesIndicateur(b: BilanIndicateur): CasesClimat {
  return {
    annee: [
      { nom: 'Moyenne sur 10 jours', valeur: degres(b.moyenne), detail: `normale ${degres(b.normale)}`, ton: 'temperature' },
      { nom: 'Jour le plus froid', valeur: degres(b.froid.tm), detail: `${jourCourt(b.froid.d)} (${ecartSigne(b.froid.ecart)})`, ton: 'gel' },
      { nom: 'Jour le plus doux', valeur: degres(b.doux.tm), detail: `${jourCourt(b.doux.d)} (${ecartSigne(b.doux.ecart)})`, ton: 'chaleur' },
      { nom: 'Écart à la normale', valeur: ecartSigne(b.ecartMoyen), detail: 'en moyenne sur 10 jours', ton: b.ecartMoyen >= 0 ? 'chaleur' : 'pluie' },
    ],
    jours: [],
    records: [],
  };
}

export function texteIndicateur(i: Indicateur, b: BilanIndicateur): string {
  return [
    `🌡️ ${b.titre}`,
    '',
    `L’indicateur thermique national (la température moyenne de la France) atteindrait ${degres(b.moyenne)} en moyenne sur les 10 prochains jours, pour une normale de ${degres(b.normale)}.`,
    `Le jour le plus froid : ${jourLong(b.froid.d)}, avec ${degres(b.froid.tm)} (${ecartSigne(b.froid.ecart)} par rapport à la normale).`,
    `Le jour le plus doux : ${jourLong(b.doux.d)}, avec ${degres(b.doux.tm)} (${ecartSigne(b.doux.ecart)}).`,
    '',
    `Prévision du ${new Date(i.genere).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ')} : au-delà de 5 jours, c’est une tendance.`,
  ].join('\n');
}
