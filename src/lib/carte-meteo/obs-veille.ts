import 'server-only';
import type { ObsSnapshot, SixObs } from '@/lib/obs/types';
import { buildRanking, getRanking, windows } from '@/lib/obs/rankings';
import { depStation } from './stations-bilan';
import { jourParis } from './obs-pictos';
import { GRANDEURS_VEILLE, type GrandeurVeille, type ReleveTemperature, type ReponseTemperature } from './obs-temperature';

/** Classement des stations de chaque grandeur (src/lib/obs/rankings.ts) : journée climatologique de la veille, 6 h UTC → 6 h UTC. */
const CLASSEMENTS: Record<GrandeurVeille, string> = { pluie: 'rr24c', rafales: 'raf-veille', soleil: 'insol-veille' };
/** Valeurs hors de ce que la France a connu : capteur défaillant, écartée. */
const PLAUSIBLE: Record<GrandeurVeille, [number, number]> = { pluie: [0, 600], rafales: [0, 320], soleil: [0, 16] };

/**
 * Affiche de la veille : pluie, rafale maximale ou ensoleillement de chaque station Météo-France sur la dernière journée climatologique
 * close (6 h UTC → 6 h UTC), aux mêmes valeurs que les cartes « Hier » des observations en direct. Même forme de réponse que les
 * températures, pour la même affiche.
 */
export function veilleObservee(snap: ObsSnapshot, six: Record<string, SixObs[]>, grandeur: GrandeurVeille): ReponseTemperature | null {
  if (!GRANDEURS_VEILLE.includes(grandeur)) return null;
  let now = 0;
  for (const liste of Object.values(snap.obs)) now = Math.max(now, Date.parse(liste[liste.length - 1]?.time ?? '') || 0);
  if (!now) return null;
  const fenetre = windows(now).clim;
  const stations = snap.stations.filter((s) => s.lat != null && s.lon != null && s.kind !== 'amateur');
  const lignes = buildRanking(getRanking(CLASSEMENTS[grandeur]), stations, snap.obs, now, { secondaires: true, amateurs: false, byDept: false }, {}, { six, rafH: snap.rafH });
  const [min, max] = PLAUSIBLE[grandeur];
  const releves: ReleveTemperature[] = [];
  for (const l of lignes) {
    const s = l.station;
    if (!(l.value >= min && l.value <= max)) continue;
    const v = grandeur === 'rafales' ? Math.round(l.value) : Math.round(l.value * 10) / 10;
    releves.push({ id: s.id, nom: s.name, dep: depStation(s.dept, s.lat!), lat: s.lat!, lon: s.lon!, alt: s.alt ?? null, v, h: grandeur === 'rafales' && l.at ? new Date(l.at).toISOString() : null, exacte: false, secondaire: s.kind === 'secondaire' });
  }
  return {
    majA: snap.updatedAt,
    mode: 'maxi',
    grandeur,
    jour: jourParis(fenetre.start + 3600_000),
    debut: new Date(fenetre.start).toISOString(),
    jusqua: new Date(fenetre.end).toISOString(),
    complete: true,
    stations: releves,
    ecartees: [],
  };
}
