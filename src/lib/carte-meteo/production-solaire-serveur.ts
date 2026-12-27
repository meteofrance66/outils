import 'server-only';
import { fichierPrevu } from './fichier-prevu';
import { jourParis } from './obs-pictos';
import type { FichierSolaire } from './production-solaire';

/** Jours encore à venir : dès 15 h, la journée solaire est presque finie. */
export function encoreUtile(f: FichierSolaire, maintenant: number): FichierSolaire | null {
  const debut = jourParis(maintenant + 9 * 3_600_000);
  const garder = f.jours.map((j, k) => [j, k] as const).filter(([j]) => j >= debut).map(([, k]) => k);
  const bon = Array.isArray(f.points) && f.points.length > 1000 && f.points.every((p) => p[5].length === f.jours.length && p[6].length === f.jours.length);
  if (!garder.length || !bon) return null;
  return { ...f, jours: garder.map((k) => f.jours[k]), points: f.points.map(([a, b, c, d, e, sol, kwh]) => [a, b, c, d, e, garder.map((k) => sol[k]), garder.map((k) => kwh[k])]) };
}
const lire = fichierPrevu<FichierSolaire>(process.env.SOLEIL_PREVU_URL || 'https://data.alertes-meteo.com/soleil-prevu/index.json', 'Production solaire');
export const productionPrevue = async (): Promise<FichierSolaire | null> => encoreUtile(await lire(), Date.now());
