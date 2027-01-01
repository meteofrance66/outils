import type { Normals } from '@/lib/obs/types';
import type { ReleveTemperature } from './obs-temperature';
import { aLieu, faitsTemperature, nombre, type Propositions } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import { nomPropre } from './noms-stations';
import { MOIS_FR } from './bilans-temperature';

/**
 * Affiche des écarts à la normale 1991-2020 : la dernière journée complète, ou un mois. Partagé par le serveur, l'affiche et le Studio Presse.
 * Météo-France publie une normale par mois : celle d'un jour est lue sur la droite qui relie les milieux de mois (début mars n'est pas fin mars).
 */
export type MesureEcart = 'moy' | 'maxi' | 'mini';
export const MESURES_ECART: { id: MesureEcart; nom: string; legende: string }[] = [
  { id: 'moy', nom: 'Moyenne (maxi et mini)', legende: 'ÉCART À LA NORMALE' },
  { id: 'maxi', nom: 'Maxi', legende: 'MAXI : ÉCART À LA NORMALE' },
  { id: 'mini', nom: 'Mini', legende: 'MINI : ÉCART À LA NORMALE' },
];

export interface EcartNormale {
  mesure: MesureEcart;
  type: 'jour' | 'mois';
  /** Premier et dernier jours comptés (AAAA-MM-JJ). */
  du: string;
  au: string;
  /** Le mois compté va du premier au dernier jour. */
  entier: boolean;
}

type Normales = Record<string, Normals> | undefined;

/** Normale d'un jour (AAAA-MM-JJ), entre les milieux des deux mois qui l'entourent. */
export function normaleDuJour(normales: Normales, iso: string, champ: 'tx' | 'tn'): number | null {
  const [a, m, j] = iso.split('-').map(Number);
  const milieu = (k: number) => (Date.UTC(a, k - 1, 1) + Date.UTC(a, k, 1)) / 2;
  const t = Date.UTC(a, m - 1, j, 12);
  const m0 = t < milieu(m) ? m - 1 : m;
  const v = (k: number) => normales?.[String(((k + 11) % 12) + 1)]?.[champ];
  const [v0, v1] = [v(m0), v(m0 + 1)];
  if (v0 == null || v1 == null) return null;
  return v0 + ((v1 - v0) * (t - milieu(m0))) / (milieu(m0 + 1) - milieu(m0));
}

/** Tous les jours du mois sont là. */
export const moisEntier = (dates: string[]) => {
  const [a, m] = dates[0].split('-').map(Number);
  return dates.length === new Date(Date.UTC(a, m, 0)).getUTCDate();
};

/** Normale de plusieurs jours d'un même mois : celle de Météo-France pour un mois entier, sinon la moyenne des normales de ces jours. */
export function normalePeriode(normales: Normales, dates: string[], champ: 'tx' | 'tn'): number | null {
  if (moisEntier(dates)) return normales?.[String(Number(dates[0].slice(5, 7)))]?.[champ] ?? null;
  const v = dates.map((d) => normaleDuJour(normales, d, champ));
  return v.some((x) => x == null) ? null : (v as number[]).reduce((a, b) => a + b, 0) / v.length;
}

/** « +2,1 », « −0,4 » ou « 0,0 ». */
export const ecartSigne = (v: number) => `${v >= 0.05 ? '+' : ''}${nombre(v)}`;

/** Températures mesurées derrière un écart : « maxi 19,3°C, mini 6,0°C » ; en court, sous le nom d'une ville : « 19° / 6° ». */
export function mesuresEcart(m: ReleveTemperature['mesures'], court = false): string {
  const [x, n] = [m?.tx, m?.tn];
  if (court) return [x, n].filter((v): v is number => v != null).map((v) => `${nombre(Math.round(v) + 0).replace(/,0$/, '')}°`).join(' / ');
  return [x != null ? `maxi ${nombre(x)}°C` : '', n != null ? `mini ${nombre(n)}°C` : ''].filter(Boolean).join(', ');
}

/** Écart moyen des stations retenues sur l'affiche (celles de montagne écartées selon le réglage). */
export function ecartMoyen(stations: ReleveTemperature[], altMax: number): number | null {
  const v = stations.filter((s) => (s.alt ?? 0) <= altMax).map((s) => s.v);
  return v.length < 3 ? null : Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10;
}

const q = (iso: string) => (iso.endsWith('-01') ? '1er' : String(Number(iso.slice(8))));
const mois = (iso: string) => MOIS_FR[Number(iso.slice(5, 7)) - 1];
/** « du mercredi 23 décembre 2026 », « du 1er au 23 décembre 2026 », « de novembre 2026 ». */
export function periodeEcart(e: EcartNormale): string {
  const an = e.du.slice(0, 4);
  if (e.type === 'jour' || e.du === e.au) return `du ${new Date(`${e.au}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'UTC' })} ${q(e.au)} ${mois(e.au)} ${an}`;
  if (e.entier) return `${/^[aeiouh]/.test(mois(e.du)) ? 'd’' : 'de '}${mois(e.du)} ${an}`;
  return `du ${q(e.du)} au ${q(e.au)} ${mois(e.du)} ${an}`;
}

export function pastilleEcart(e: EcartNormale): [string, string] {
  if (e.type === 'jour') return [new Date(`${e.au}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').toUpperCase(), 'ÉCART'];
  return [`${mois(e.du).toUpperCase()} ${e.du.slice(0, 4)}`, e.entier ? 'MOIS ENTIER' : `DU ${q(e.du)} AU ${q(e.au)}`];
}

/** Titre : au-dessus, au-dessous ou proche de la normale, l'écart moyen, puis le plus fort écart dans ce sens et son lieu. */
export function propositionsEcart(e: EcartNormale, stations: ReleveTemperature[], altMax: number, lieu: string, avecDep: boolean): Propositions | null {
  const f = faitsTemperature(stations, altMax);
  const moyenne = ecartMoyen(stations, altMax);
  if (!f || moyenne == null) return null;
  const quoi = e.mesure === 'moy' ? 'Températures' : e.mesure === 'maxi' ? 'Maximales' : 'Minimales';
  const sens = moyenne >= 0.5 ? 'au-dessus' : moyenne <= -0.5 ? 'au-dessous' : 'proches';
  const r = moyenne >= 0 ? f.chaud : f.froid;
  const dep = DEPARTEMENTS_FR[r.dep];
  const p = {
    titre: [
      `${quoi} ${sens} de la normale${lieu === 'en France' ? '' : ` ${lieu}`}`,
      `En moyenne : [${ecartSigne(moyenne)}°C]`,
      `Le plus fort écart : [${ecartSigne(r.v)}°C] ${aLieu(`${nomPropre(r.nom)}${avecDep && dep ? ` (${dep})` : ''}`)}`,
    ].join('\n'),
    sous: `${e.type === 'jour' ? 'Journée ' : 'Relevés '}${periodeEcart(e)}, par rapport à la période 1991-2020`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'l’écart moyen de la zone, puis le plus fort écart et son lieu' };
}
