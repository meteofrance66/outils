import 'server-only';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { COOKIE_ACCES, cleAcces, egalSur } from '@/lib/acces';
import { COOKIE_COMPTE, compteDeSession } from '@/lib/comptes';
import { MODELES_MAX, ajouterProduction, idValide, modeleValide, productionValide, type Modele, type Production } from './modeles';

/**
 * Modèles et historique des productions, rangés sur le serveur dans data/studio-modeles.json (hors de Git et du dossier
 * .next remplacé à chaque mise en ligne, comme les comptes). Un espace par compte personnel ; les personnes entrées avec le
 * mot de passe commun partagent l'espace « commun ».
 */

interface Espace {
  modeles: Modele[];
  productions: Production[];
}
type Fichier = Record<string, Espace>;

const chemin = () => join(process.cwd(), 'data', 'studio-modeles.json');

async function lire(): Promise<Fichier> {
  try {
    return JSON.parse(await readFile(chemin(), 'utf8')) as Fichier;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return {};
    // Fichier illisible : l'erreur remonte (jamais de fichier vide écrit par-dessus les modèles).
    throw e;
  }
}

const file = globalThis as unknown as { studioModelesFile?: Promise<unknown> };
/** Modifie le fichier : une écriture à la fois, remplacé d'un coup (jamais à moitié écrit). */
function modifier<T>(fn: (d: Fichier) => T): Promise<T> {
  const suite = (file.studioModelesFile ?? Promise.resolve())
    .catch(() => {})
    .then(async () => {
      const d = await lire();
      const r = fn(d);
      await mkdir(join(process.cwd(), 'data'), { recursive: true });
      const tmp = `${chemin()}.tmp`;
      await writeFile(tmp, JSON.stringify(d, null, 1), { encoding: 'utf8', mode: 0o600 });
      await rename(tmp, chemin());
      return r;
    });
  file.studioModelesFile = suite;
  return suite;
}

export interface Qui {
  /** Clé de l'espace : « compte:<id> » ou « commun ». */
  cle: string;
  /** Prénom ou nom du compte ; null pour l'espace commun. */
  nom: string | null;
}

/** Espace du visiteur d'après ses cookies ; null s'il n'est pas entré sur le site (même règle que le middleware). */
export async function quiEst(cookie: (nom: string) => string | undefined): Promise<Qui | null> {
  const compte = await compteDeSession(cookie(COOKIE_COMPTE)).catch(() => null);
  if (compte) return { cle: `compte:${compte.id}`, nom: compte.nom };
  const commun = process.env.SITE_PASSWORD;
  if (!commun) return { cle: 'commun', nom: null };
  const c = cookie(COOKIE_ACCES);
  return c && egalSur(c, await cleAcces(commun)) ? { cle: 'commun', nom: null } : null;
}

const vide = (): Espace => ({ modeles: [], productions: [] });

export async function lireEspace(cle: string): Promise<Espace> {
  const e = (await lire())[cle];
  return { modeles: Array.isArray(e?.modeles) ? e.modeles : [], productions: Array.isArray(e?.productions) ? e.productions : [] };
}

export class ErreurModele extends Error {}

/** Crée ou remplace un modèle (même id, ou même nom). */
export function enregistrerModele(cle: string, recu: unknown, id?: unknown): Promise<Modele> {
  const m = modeleValide(recu);
  if (!m) return Promise.reject(new ErreurModele('Donnez un nom au modèle et au moins un réglage.'));
  return modifier((d) => {
    const e = (d[cle] ??= vide());
    const ancien = e.modeles.find((x) => (idValide(id) && x.id === id) || x.nom.toLowerCase() === m.nom.toLowerCase());
    const modele: Modele = { id: ancien?.id ?? randomBytes(6).toString('hex'), ...m, maj: new Date().toISOString() };
    if (!ancien && e.modeles.length >= MODELES_MAX) throw new ErreurModele(`${MODELES_MAX} modèles au plus : supprimez-en un.`);
    e.modeles = ancien ? e.modeles.map((x) => (x === ancien ? modele : x)) : [...e.modeles, modele];
    return modele;
  });
}

export const supprimerModele = (cle: string, id: unknown) =>
  modifier((d) => {
    const e = d[cle];
    if (e && idValide(id)) e.modeles = e.modeles.filter((m) => m.id !== id);
  });

export function noterProduction(cle: string, recu: unknown): Promise<void> {
  const p = productionValide(recu);
  if (!p) return Promise.reject(new ErreurModele('Production incorrecte.'));
  return modifier((d) => {
    const e = (d[cle] ??= vide());
    e.productions = ajouterProduction(e.productions, { quand: new Date().toISOString(), ...p });
  });
}

export const viderHistorique = (cle: string) =>
  modifier((d) => {
    if (d[cle]) d[cle].productions = [];
  });
