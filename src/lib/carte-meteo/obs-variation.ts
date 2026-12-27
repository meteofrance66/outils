import 'server-only';
import type { ObsSnapshot, SixObs } from '@/lib/obs/types';
import { jourParis } from './obs-pictos';
import type { ReleveTemperature, ReponseTemperature } from './obs-temperature';
import type { DureeVariation } from './variation-24h';
import { depStation } from './stations-bilan';
import { retirerAberrantes } from './valeurs-aberrantes';

const H = 3600_000;
/** Une heure est retenue si au moins cette part des stations habituelles l'a déjà envoyée : toute la carte compare les deux mêmes instants. */
const COUVERTURE = 0.75;
const arrondi = (v: number) => Math.round(v * 10) / 10;
const plausible = (t: number | undefined): t is number => t != null && t > -45 && t < 56;

/** Températures de toutes les stations à une heure pleine : relevé horaire, sinon relevé de 6 minutes du même instant. */
function aLHeure(snap: ObsSnapshot, six: Record<string, SixObs[]>, instant: number): ReleveTemperature[] {
  return snap.stations.flatMap((s): ReleveTemperature[] => {
    if (s.lat == null || s.lon == null || s.kind === 'amateur') return [];
    const lire = (l: { time: string; t?: number }[] | undefined) => l?.find((o) => Date.parse(o.time) === instant)?.t;
    const t = lire(snap.obs[s.id]) ?? lire(six[s.id]);
    if (!plausible(t)) return [];
    return [{ id: s.id, nom: s.name, dep: depStation(s.dept, s.lat), lat: s.lat, lon: s.lon, alt: s.alt ?? null, secondaire: s.kind === 'secondaire', h: null, exacte: false, v: t }];
  });
}

/** Variation de la température de chaque station entre la dernière heure pleine bien couverte et 24, 48 ou 72 heures plus tôt ; nul sans relevés suffisants. */
export function variation24h(snap: ObsSnapshot, six: Record<string, SixObs[]>, duree: DureeVariation = 24): ReponseTemperature | null {
  let dernier = 0;
  for (const source of [snap.obs, six]) for (const l of Object.values(source)) dernier = Math.max(dernier, Date.parse(l[l.length - 1]?.time ?? '') || 0);
  if (!dernier) return null;
  const heures = Array.from({ length: 5 }, (_, i) => Math.floor(dernier / H) * H - i * H).map((instant) => ({ instant, releves: aLHeure(snap, six, instant) }));
  const plein = Math.max(...heures.map((h) => h.releves.length));
  const fin = heures.find((h) => h.releves.length && h.releves.length >= plein * COUVERTURE);
  if (!fin) return null;
  const debut = fin.instant - duree * H;
  // Un capteur défaillant à l'un des deux instants fausse la différence : écarté sur chacune des deux cartes de température.
  const apres = retirerAberrantes(fin.releves);
  const avant = retirerAberrantes(aLHeure(snap, six, debut));
  const ref = new Map(avant.gardees.map((s) => [s.id, s.v]));
  // La différence elle-même, comparée à celle des voisines (sans effet d'altitude).
  const { gardees: stations, ecartees } = retirerAberrantes(apres.gardees.filter((s) => ref.has(s.id)).map((s) => ({ ...s, v: arrondi(s.v - ref.get(s.id)!), altitude: s.alt, alt: null })));
  if (stations.length < 50) return null;
  const [de, a] = [debut, fin.instant].map((t) => new Date(t).toISOString());
  return {
    majA: snap.updatedAt, mode: 'direct', jour: jourParis(fin.instant), debut: de, jusqua: a, complete: false, variation: { de, a },
    stations: stations.map(({ altitude, ...s }) => ({ ...s, alt: altitude })),
    ecartees: [...apres.ecartees, ...avant.ecartees, ...ecartees],
  };
}
