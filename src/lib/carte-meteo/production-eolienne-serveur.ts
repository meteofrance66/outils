import 'server-only';
import { fichierPrevu } from './fichier-prevu';
import { jourParis } from './obs-pictos';
import type { FichierEolien } from './production-eolienne';

const lire = fichierPrevu<FichierEolien>(process.env.EOLIEN_PREVU_URL || 'https://data.alertes-meteo.com/eolien-prevu/index.json', 'Production éolienne');
/** Jours encore à venir : dès 18 h, on passe au jour suivant. */
export function eolienUtile(f: FichierEolien, maintenant: number): FichierEolien | null {
  const debut = jourParis(maintenant + 6 * 3_600_000);
  const garder = f.jours.flatMap((j, k) => (j >= debut ? [k] : []));
  const n = f.jours.length;
  if (!garder.length || !(f.parcs?.length > 500) || !(f.fond?.length > 1000) || !f.parcs.every((p) => p[4] > 0 && p[5].length === n) || !f.fond.every((p) => p[3].length === n)) return null;
  const choisir = (l: number[]) => garder.map((k) => l[k]);
  return { ...f, jours: garder.map((k) => f.jours[k]), parcs: f.parcs.map(([a, b, c, d, e, p]) => [a, b, c, d, e, choisir(p)]), fond: f.fond.map(([a, b, c, p]) => [a, b, c, choisir(p)]) };
}
export const eolienPrevu = async (): Promise<FichierEolien | null> => eolienUtile(await lire(), Date.now());
