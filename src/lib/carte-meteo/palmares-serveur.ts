import 'server-only';
import { ALTITUDES_PALMARES, DEBUTS_PALMARES, type FichierPalmares } from './palmares';

/** Fichiers du palmarès préparés chaque matin sur le VPS (scripts/palmares) : un par mois, altitude au plus et première année. */
const SOURCE = process.env.PALMARES_URL || 'https://data.alertes-meteo.com/palmares';

/** Réglages connus des fichiers. */
export const reglagePalmares = (alt: number, depuis: number) => ALTITUDES_PALMARES.some(([a]) => a === alt) && DEBUTS_PALMARES.includes(depuis);

/** « 01 » pour janvier avec les réglages par défaut, sinon « 01-800-1980 ». */
export const nomFichierPalmares = (mois: number, alt: number, depuis: number) => `${String(mois).padStart(2, '0')}${alt === ALTITUDES_PALMARES[0][0] && !depuis ? '' : `-${alt}-${depuis}`}`;

/** Lit un fichier du palmarès ; erreur si le fichier manque ou paraît incomplet. */
export async function telechargerPalmares(nom: string): Promise<FichierPalmares> {
  const r = await fetch(`${SOURCE}/${nom}.json`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const { fin, stations, x, n, xs, ns } = (await r.json()) as FichierPalmares;
  if (!fin || !(Object.keys(x ?? {}).length > 80) || !n) throw new Error('fichier incomplet');
  return { fin, stations, x, n, xs, ns };
}
