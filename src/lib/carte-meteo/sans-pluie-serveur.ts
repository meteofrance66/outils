import 'server-only';
import type { ObsSnapshot } from '@/lib/obs/types';
import type { ReleveTemperature, ReponseTemperature } from './obs-temperature';
import { lireBase, pluieJournee, type StationPeriode } from './pluie-periode';
import { ajouterJours, joursEntre } from './pluie-totale';
import { distanceKm } from './radar';
import { momentPluie, SEUIL_PLUIE, type SansPluie } from './sans-pluie';

/**
 * Jours depuis la dernière pluie : pluies quotidiennes de l'affiche « Pluie totale » (400 jours), puis relevés horaires jusqu'à maintenant.
 * Journée de pluie : 6 h UTC à 6 h UTC le lendemain.
 */
const H = 3_600_000;
/** Pluie (mm) tombée chez les voisines pendant la durée sans pluie d'une station : au-delà, son pluviomètre est bouché ou en panne. */
const PLUIE_VOISINES = 15;

export function joursSansPluie(b: { debut: string; fin: string; stations: StationPeriode[] }, snap: ObsSnapshot, maintenant: number) {
  const jour = new Date(maintenant - 6 * H).toISOString().slice(0, 10);
  const n = joursEntre(b.debut, jour) + 1;
  const iFin = joursEntre(b.debut, b.fin);
  const debutJour = Date.parse(`${jour}T06:00:00Z`);
  const principales = new Set(snap.stations.filter((s) => s.kind === 'principale').map((s) => s.id));
  let dernier = 0;
  const lues = b.stations.flatMap(({ rr, ...s }) => {
    const obs = snap.obs[s.id];
    // Une station sans relevé horaire récent (relevé à la main, panne) ne dit pas s'il a plu ces derniers jours.
    const fraiche = (obs ?? []).filter((o) => o.rr1 != null && o.rr1 >= 0 && o.rr1 <= 150);
    const t = fraiche.length ? Date.parse(fraiche[fraiche.length - 1].time) : 0;
    if (maintenant - t > 3 * H) return [];
    dernier = Math.max(dernier, t);
    const jours = rr.slice(0, Math.min(iFin + 1, n));
    for (let i = jours.length; i < n - 1; i++) jours.push(pluieJournee(obs, ajouterJours(b.debut, i)));
    jours[n - 1] = fraiche.reduce((x, o) => (Date.parse(o.time) > debutJour ? x + o.rr1! : x), 0);
    let i = n - 1;
    let trous = 0;
    let trousRecents = 0;
    while (i >= 0 && !((jours[i] ?? 0) >= SEUIL_PLUIE - 0.001)) {
      if (jours[i] == null) {
        trous++;
        if (i > iFin) trousRecents++;
      }
      i--;
    }
    const v = i < 0 ? n - 1 : n - 1 - i;
    // Un jour sans mesure a pu être pluvieux : aucun parmi les derniers, 3 % au plus avant.
    if (trousRecents || trous > v * 0.03) return [];
    return [{ ...s, jours, i, v }];
  });
  const gardees = lues.filter((s) => {
    if (s.v < 5) return true;
    const cumuls = lues
      .filter((x) => x !== s && Math.abs(x.lat - s.lat) < 0.4 && Math.abs(x.lon - s.lon) < 0.6)
      .map((x) => ({ x, km: distanceKm(s.lat, s.lon, x.lat, x.lon) }))
      .filter((x) => x.km <= 40)
      .sort((a, c) => a.km - c.km)
      .slice(0, 5)
      .map(({ x }) => x.jours.slice(s.i + 1).reduce<number>((a, c) => a + (c ?? 0), 0))
      .sort((a, c) => a - c);
    return cumuls.length < 3 || cumuls[Math.floor((cumuls.length - 1) / 2)] < PLUIE_VOISINES;
  });
  const stations: ReleveTemperature[] = gardees.map(({ jours: _j, i, v, ...s }) => ({
    ...s, v, h: null, exacte: false, moment: momentPluie(i < 0 ? null : ajouterJours(b.debut, i), b.debut, jour), secondaire: !principales.has(s.id),
  }));
  return { info: { jour } satisfies SansPluie, stations, bouches: lues.filter((s) => !gardees.includes(s)).map((s) => ({ id: s.id, nom: s.nom, dep: s.dep, v: s.v })), dernier };
}

/** Réponse de l'affiche « Depuis combien de jours il n'a pas plu ». */
export async function depuisDernierePluie(snap: ObsSnapshot): Promise<ReponseTemperature | null> {
  // Situation au dernier relevé reçu : si Météo-France a du retard, la carte reste juste, à cette heure-là (l'affiche signale les données périmées).
  let recent = 0;
  for (const l of Object.values(snap.obs)) for (const o of l) if (o.rr1 != null) recent = Math.max(recent, Date.parse(o.time));
  const { info, stations, dernier } = joursSansPluie(await lireBase(snap), snap, Math.min(Date.now(), recent));
  if (stations.length < 200) return null;
  return { majA: snap.updatedAt, mode: 'direct', jour: info.jour, debut: '', jusqua: new Date(dernier).toISOString(), complete: false, sansPluie: info, stations, ecartees: [] };
}
