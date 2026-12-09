import 'server-only';
import type { ObsSnapshot, SixObs } from '@/lib/obs/types';
import { depStation } from './stations-bilan';
import { instantParis, jourParis, temperatureDuMoment } from './obs-pictos';
import { retirerAberrantes, type MesureEcartee } from './valeurs-aberrantes';

/**
 * Affiche des températures observées : pour chaque station Météo-France, la température du moment, ou la plus haute / la plus basse
 * de la journée (de 0 h à maintenant, ou la journée d'hier entière). Les relevés horaires donnent l'extrême de chaque heure ; les relevés
 * de 6 minutes (2 dernières heures) précisent l'heure exacte quand l'extrême est récent.
 */
export type ModeTemperature = 'direct' | 'maxi' | 'mini';
export const MODES_TEMPERATURE: ModeTemperature[] = ['direct', 'maxi', 'mini'];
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

export function temperaturesObservees(snap: ObsSnapshot, six: Record<string, SixObs[]>, mode: ModeTemperature, jourDemande: 0 | -1): ReponseTemperature | null {
  let dernier = 0;
  for (const liste of Object.values(snap.obs)) dernier = Math.max(dernier, Date.parse(liste[liste.length - 1]?.time ?? '') || 0);
  for (const liste of Object.values(six)) dernier = Math.max(dernier, Date.parse(liste[liste.length - 1]?.time ?? '') || 0);
  if (!dernier) return null;
  const stations: ReleveTemperature[] = [];
  const base = (s: ObsSnapshot['stations'][number]) => ({ id: s.id, nom: s.name, dep: depStation(s.dept, s.lat!), lat: s.lat!, lon: s.lon!, alt: s.alt ?? null });

  if (mode === 'direct') {
    for (const s of snap.stations) {
      if (s.lat == null || s.lon == null || s.kind === 'amateur') continue;
      const actuelle = temperatureDuMoment(snap.obs[s.id] ?? [], six[s.id] ?? [], dernier);
      if (!actuelle || !plausible(actuelle.t)) continue;
      stations.push({ ...base(s), v: arrondi(actuelle.t), h: new Date(actuelle.instant).toISOString(), exacte: true });
    }
    return { majA: snap.updatedAt, mode, jour: jourParis(dernier), debut: '', jusqua: new Date(dernier).toISOString(), complete: false, ...nettoyer(stations) };
  }

  const aujourdhui = jourParis(dernier);
  const jour = jourDemande === 0 ? aujourdhui : jourParis(instantParis(aujourdhui, 12) - 24 * H);
  const debut = instantParis(jour, 0);
  const finJour = instantParis(jourParis(instantParis(jour, 12) + 24 * H), 0);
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
  return { majA: snap.updatedAt, mode, jour, debut: new Date(debut).toISOString(), jusqua: new Date(fin).toISOString(), complete: dernier >= finJour, ...nettoyer(stations) };
}
