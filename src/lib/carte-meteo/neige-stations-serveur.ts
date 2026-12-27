import 'server-only';
import { fichierPrevu } from './fichier-prevu';
import type { FichierStations } from './neige-stations';
import { jourParis } from './obs-pictos';
import { joursEntre } from './pluie-totale';

const lire = fichierPrevu<FichierStations>(process.env.NEIGE_STATIONS_URL || 'https://data.alertes-meteo.com/neige-stations/index.json', 'Neige des stations');
/** Relevés de moins de cinq jours, et seulement des hauteurs plausibles ; hors saison, plus rien. */
export function stationsUtiles(f: FichierStations, maintenant: number): FichierStations | null {
  const age = joursEntre(f.jour, jourParis(maintenant));
  if (!(age >= 0 && age <= 4)) return null;
  const ou = (x: number | null) => x === null || Number.isFinite(x);
  const postes = (f.postes ?? []).filter((p) => p.length === 11 && Number.isFinite(p[5]) && p[5] >= 0 && p[5] <= 800 && p[4] >= 500 && p.slice(7).every((x) => ou(x as number | null)));
  return postes.length >= 3 ? { ...f, postes } : null;
}
export const neigeStations = async (): Promise<FichierStations | null> => stationsUtiles(await lire(), Date.now());
