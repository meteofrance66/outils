import 'server-only';
import { fichierPrevu } from './fichier-prevu';
import { jourParis } from './obs-pictos';
import type { FichierVagues } from './vagues-prevues';

const lire = fichierPrevu<FichierVagues>(process.env.VAGUES_PREVUES_URL || 'https://data.alertes-meteo.com/vagues-prevues/index.json', 'Vagues prévues');
/** Jours encore à venir : dès 18 h, on passe au jour suivant. */
export function vaguesUtiles(f: FichierVagues, maintenant: number): FichierVagues | null {
  const debut = jourParis(maintenant + 6 * 3_600_000);
  const garder = f.jours.flatMap((j, k) => (j >= debut ? [k] : []));
  const n = f.jours.length;
  if (!garder.length || !(f.lieux?.length >= 15) || f.grille?.octets?.length !== n) return null;
  if (!f.lieux.every((l) => l[4].length === n && l[4].every((p) => p.length === 7 && p.every(Number.isFinite) && p[0] >= 0 && p[0] <= 15))) return null;
  const choisir = <T,>(l: T[]) => garder.map((k) => l[k]);
  return { ...f, jours: choisir(f.jours), lieux: f.lieux.map(([a, b, c, d, p]) => [a, b, c, d, choisir(p)]), grille: { ...f.grille, octets: choisir(f.grille.octets) } };
}
export const vaguesPrevues = async (): Promise<FichierVagues | null> => vaguesUtiles(await lire(), Date.now());
