import 'server-only';
import type { ObsSnapshot, SixObs } from '@/lib/obs/types';
import type { BilanTemperature } from './bilans-temperature';
import type { SansGel } from './dernier-gel';
import type { SansPluie } from './sans-pluie';
import type { HeuresFroid } from './froid';
import type { JourPasse } from './jour-passe';
import type { EtatNappes } from './nappes';
import type { SolaireFrance } from './solaire-france';
import type { RapportCroise } from './croise';
import type { SoleilWeekEnd } from './soleil-week-end';
import type { NuitVerglas } from './verglas';
import type { EcartNormale } from './ecart-normale';
import type { RapportJamais } from './jamais-vu';
import type { CumulPluie } from './pluie-totale';
import type { RapportPluie } from './pluie-normale';
import type { RapportSols } from './sols';
import type { Variation24h } from './variation-24h';
import { depStation } from './stations-bilan';
import { instantParis, jourParis, temperatureDuMoment } from './obs-pictos';
import { retirerAberrantes, type MesureEcartee } from './valeurs-aberrantes';

/**
 * Affiche des températures observées : pour chaque station Météo-France, la température du moment, ou la plus haute / la plus basse
 * de la journée (de 0 h à maintenant, ou la journée d'hier entière ; pour les maximales, aussi de 6 h UTC à 6 h UTC). Les relevés horaires donnent l'extrême de chaque heure ; les relevés
 * de 6 minutes (2 dernières heures) précisent l'heure exacte quand l'extrême est récent.
 */
export type ModeTemperature = 'direct' | 'maxi' | 'mini';
export const MODES_TEMPERATURE: ModeTemperature[] = ['direct', 'maxi', 'mini'];
/**
 * Journée des extrêmes : civile (0 h à 24 h, heure de Paris) ou climatologique de Météo-France pour les maximales (de 6 h UTC le jour J
 * à 6 h UTC le lendemain, soit 7 h à 7 h en hiver et 8 h à 8 h en été, heure de Paris).
 */
export type JourneeTemperature = '0-24' | '6-6';
/** Affiche de la veille pour d'autres grandeurs que la température (journée climatologique close, 6 h UTC → 6 h UTC) : voir obs-veille.ts. */
export type GrandeurVeille = 'pluie' | 'rafales' | 'soleil';
export const GRANDEURS_VEILLE: GrandeurVeille[] = ['pluie', 'rafales', 'soleil'];
const H = 3600_000;

export interface ReleveTemperature {
  id: string;
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number | null;
  /** Température (°C) : du moment, la plus haute ou la plus basse de la période. */
  v: number;
  /** Instant de la valeur (ISO) : celui du relevé, ou la fin de l'heure de l'extrême. Nul si inconnu. */
  h: string | null;
  /** L'heure est exacte (relevé de 6 minutes) et non la fin de l'heure de l'extrême. */
  exacte: boolean;
  /** Date de la valeur sur une longue période, en clair (« le 14 », « en 1987 »), au lieu de l'heure. */
  moment?: string;
  /** Station secondaire (réseau « étendu » de Météo-France). */
  secondaire?: boolean;
  /**
   * Journée en cours heure par heure (`&heures=1`) : chaque fois que la valeur change, [indice de l'heure dans `heures`, valeur, instant].
   * La valeur d'une heure est celle du dernier pas à cette heure ou avant ; aucune avant le premier pas.
   * Avec `&heures=chaque` : un pas par heure relevée, la valeur de cette heure seule (aucune pour une heure sans relevé).
   */
  pas?: [number, number, string | null][];
  /** Écart à la normale : les températures mesurées, maxi et mini (moyennes sur un mois). */
  mesures?: { tx?: number; tn?: number };
}

export interface ReponseTemperature {
  majA: string | null;
  mode: ModeTemperature;
  /** Jour (AAAA-MM-JJ, heure de Paris) des valeurs. */
  jour: string;
  /** Début de la période (ISO) ; vide en direct. */
  debut: string;
  /** Fin de la période, ou du dernier relevé si elle n'est pas terminée (ISO). */
  jusqua: string;
  complete: boolean;
  /** Journée en cours heure par heure (`&heures=1`) : fin de chaque heure depuis minuit (ISO), la dernière étant celle en cours. */
  heures?: string[];
  /** Image d'une seule heure de la vidéo (« la rafale de chaque heure ») : `debut` et `jusqua` bornent cette heure. */
  heureSeule?: boolean;
  /** Journée des extrêmes (absente en direct). */
  journee?: JourneeTemperature;
  /** Pluie (mm), rafale maximale (km/h) ou ensoleillement (h) de la veille au lieu de la température : `v` est cette grandeur. */
  grandeur?: GrandeurVeille;
  /** Extrêmes d'un mois, ou records de climatologie, au lieu de ceux d'une journée. */
  bilan?: BilanTemperature;
  /** Pluie additionnée entre deux dates (grandeur « pluie »). */
  cumul?: CumulPluie;
  /** Écart à la normale 1991-2020 (°C) au lieu de la température : `v` est cet écart. */
  ecart?: EcartNormale;
  /** Variation sur 24 heures (°C) au lieu de la température : `v` est cette variation. */
  variation?: Variation24h;
  /** Jours depuis le dernier gel au lieu de la température : `v` est ce nombre de jours. */
  sansGel?: SansGel;
  /** Jours depuis la dernière pluie au lieu de la température : `v` est ce nombre de jours. */
  sansPluie?: SansPluie;
  /** Heures à moins de 7,2°C au lieu de la température : `v` est ce nombre d'heures. */
  froid?: HeuresFroid;
  /** Niveau des nappes au lieu de la température : `v` est la place parmi les autres années (−1 à 101). */
  nappes?: EtatNappes;
  /** Énergie solaire reçue au lieu de la température : `v` est l'écart à la moyenne (%). */
  solaire?: SolaireFrance;
  /** Relevés quotidiens d'un jour passé (maximales, minimales, pluie ou soleil). */
  passe?: JourPasse;
  /** Deux mesures croisées, sur la grille SIM : même principe que `rapport`. */
  croise?: RapportCroise;
  /** Risque de verglas de la nuit au lieu de la température (prévision) : `v` est le niveau, de 0 à 4, `moment` les heures à risque. */
  verglas?: NuitVerglas;
  /** Soleil prévu le week-end au lieu de la température : `v` est un nombre d'heures, `moment` le détail des deux jours. */
  soleil?: SoleilWeekEnd;
  /** Pluie par rapport à la normale, sur la grille SIM : les villes et leurs valeurs (%) sont calculées par l'affiche. */
  rapport?: RapportPluie;
  /** Humidité des sols d'un jour, sur la même grille : même principe. */
  sols?: RapportSols;
  /** Pluie ou température d'une période, comparée aux mêmes dates depuis 1959, sur la même grille. */
  jamais?: RapportJamais;
  stations: ReleveTemperature[];
  /** Stations dont la mesure, très éloignée de celle des voisines (capteur défaillant), a été exclue. */
  ecartees: MesureEcartee[];
}

const arrondi = (v: number) => Math.round(v * 10) / 10;
/** Valeurs hors de ce que la France a connu : capteur défaillant, écartée. */
const plausible = (t: number) => t > -45 && t < 56;
/** Les stations sans la mesure aberrante (capteur défaillant), et celles qui ont été exclues. */
const nettoyer = (stations: ReleveTemperature[]) => {
  const { gardees, ecartees } = retirerAberrantes(stations);
  return { stations: gardees, ecartees };
};

export function temperaturesObservees(snap: ObsSnapshot, six: Record<string, SixObs[]>, mode: ModeTemperature, jourDemande: 0 | -1, journee: JourneeTemperature = '0-24'): ReponseTemperature | null {
  let dernier = 0;
  for (const liste of Object.values(snap.obs)) dernier = Math.max(dernier, Date.parse(liste[liste.length - 1]?.time ?? '') || 0);
  for (const liste of Object.values(six)) dernier = Math.max(dernier, Date.parse(liste[liste.length - 1]?.time ?? '') || 0);
  if (!dernier) return null;
  const stations: ReleveTemperature[] = [];
  const base = (s: ObsSnapshot['stations'][number]) => ({ id: s.id, nom: s.name, dep: depStation(s.dept, s.lat!), lat: s.lat!, lon: s.lon!, alt: s.alt ?? null, secondaire: s.kind === 'secondaire' });

  if (mode === 'direct') {
    for (const s of snap.stations) {
      if (s.lat == null || s.lon == null || s.kind === 'amateur') continue;
      const actuelle = temperatureDuMoment(snap.obs[s.id] ?? [], six[s.id] ?? [], dernier);
      if (!actuelle || !plausible(actuelle.t)) continue;
      stations.push({ ...base(s), v: arrondi(actuelle.t), h: new Date(actuelle.instant).toISOString(), exacte: true });
    }
    return { majA: snap.updatedAt, mode, jour: jourParis(dernier), debut: '', jusqua: new Date(dernier).toISOString(), complete: false, ...nettoyer(stations) };
  }

  let jour: string;
  let debut: number;
  let finJour: number;
  if (journee === '6-6') {
    // Journée climatologique : celle qui contient le dernier relevé (commencée à 6 h UTC), ou la précédente. Elle porte la date de son début.
    const j = new Date(dernier - 6 * H).toISOString().slice(0, 10);
    debut = Date.parse(`${j}T06:00:00Z`) + jourDemande * 24 * H;
    finJour = debut + 24 * H;
    jour = new Date(debut).toISOString().slice(0, 10);
  } else {
    const aujourdhui = jourParis(dernier);
    jour = jourDemande === 0 ? aujourdhui : jourParis(instantParis(aujourdhui, 12) - 24 * H);
    debut = instantParis(jour, 0);
    finJour = instantParis(jourParis(instantParis(jour, 12) + 24 * H), 0);
  }
  const fin = Math.min(finJour, dernier);
  if (fin <= debut) return null;
  const signe = mode === 'maxi' ? 1 : -1;
  for (const s of snap.stations) {
    if (s.lat == null || s.lon == null || s.kind === 'amateur') continue;
    let meilleur: number | null = null;
    let quand = 0;
    let exacte = false;
    const retenir = (valeur: number | undefined, instant: number, precis: boolean) => {
      if (valeur == null || !plausible(valeur)) return;
      if (meilleur == null || signe * valeur > signe * meilleur) {
        meilleur = valeur;
        quand = instant;
        exacte = precis;
      }
    };
    for (const o of snap.obs[s.id] ?? []) {
      const t = Date.parse(o.time);
      // L'heure d'un relevé se termine à `time` : elle compte si elle est entièrement dans la période.
      if (!(t - H >= debut && t <= fin)) continue;
      retenir(mode === 'maxi' ? o.tx ?? o.t : o.tn ?? o.t, t, false);
    }
    // Les relevés de 6 minutes comblent le retard des relevés horaires et donnent l'heure exacte d'un extrême récent.
    for (const r of six[s.id] ?? []) {
      const t = Date.parse(r.time);
      if (t > debut && t <= fin) retenir(r.t, t, true);
    }
    if (meilleur == null) continue;
    stations.push({ ...base(s), v: arrondi(meilleur), h: new Date(quand).toISOString(), exacte });
  }
  return { majA: snap.updatedAt, mode, jour, debut: new Date(debut).toISOString(), jusqua: new Date(fin).toISOString(), complete: dernier >= finJour, journee, ...nettoyer(stations) };
}
