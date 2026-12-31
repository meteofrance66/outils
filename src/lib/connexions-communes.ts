import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Trace } from './comptes';

/**
 * Entrées avec le mot de passe commun (sans compte personnel) : identifiant saisi, adresse IP, navigateur.
 * Les 50 dernières, dans data/connexions-communes.json (hors de Git), pour la page /admin/comptes/.
 */
export interface ConnexionCommune extends Trace {
  identifiant: string;
}
const MAX = 50;
const chemin = () => join(process.cwd(), 'data', 'connexions-communes.json');

export async function lireConnexionsCommunes(): Promise<ConnexionCommune[]> {
  try {
    return JSON.parse(await readFile(chemin(), 'utf8')) as ConnexionCommune[];
  } catch {
    return [];
  }
}

const file = globalThis as unknown as { connexionsCommunesFile?: Promise<unknown> };
/** Ajoute une entrée ; un échec d'écriture n'empêche jamais la connexion. */
export function noterConnexionCommune(identifiant: string, ip: string, ua: string): Promise<void> {
  const suite = (file.connexionsCommunesFile ?? Promise.resolve())
    .catch(() => {})
    .then(async () => {
      const liste = [{ quand: new Date().toISOString(), identifiant, ip, ua }, ...(await lireConnexionsCommunes())].slice(0, MAX);
      await mkdir(join(process.cwd(), 'data'), { recursive: true });
      const tmp = `${chemin()}.tmp`;
      await writeFile(tmp, JSON.stringify(liste, null, 1), { encoding: 'utf8', mode: 0o600 });
      await rename(tmp, chemin());
    })
    .catch(() => {});
  file.connexionsCommunesFile = suite;
  return suite;
}
