import { createHmac, randomBytes, randomUUID, scrypt } from 'node:crypto';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { COOKIE_ACCES, DUREE_COOKIE_S, cleAcces, egalSur } from './acces';
import { SITE_URL } from './config';

/**
 * Comptes personnels du site (en plus du mot de passe commun) : inscription, validation par l'administrateur, connexion.
 * Un seul fichier, data/comptes.json du dossier de l'application (hors de Git et du dossier .next remplacé à chaque mise en ligne) :
 * mots de passe hachés (scrypt, sel par compte), et secret qui signe les sessions et les liens, créé au premier compte.
 * Lu par le middleware à chaque page (relu seulement s'il a changé) : un accès retiré ferme la session aussitôt.
 */

export const COOKIE_COMPTE = 'mo_compte';
export const MOT_DE_PASSE_MIN = 10;
/** Inscriptions en attente au plus : une avalanche de robots ne remplit pas le disque. */
const ATTENTE_MAX = 200;

export type EtatCompte = 'attente' | 'accepte' | 'refuse';
export interface Compte {
  id: string;
  nom: string;
  email: string;
  message: string;
  sel: string;
  hash: string;
  etat: EtatCompte;
  cree: string;
  /** Dernière connexion. */
  vu?: string;
  /** Adresse IP et navigateur de l'inscription. */
  inscription?: { ip: string; ua: string };
  /** Nombre de connexions réussies (depuis qu'il est compté). */
  connexions?: number;
  /** Dernières connexions réussies, la plus récente d'abord. */
  traces?: Trace[];
  /** Derniers essais avec un mauvais mot de passe, le plus récent d'abord. */
  echecs?: Trace[];
}
/** Une connexion : date (ISO), adresse IP, navigateur (user-agent). */
export interface Trace {
  quand: string;
  ip: string;
  ua: string;
}
const TRACES_MAX = 10;
const ECHECS_MAX = 5;
const tracer = (liste: Trace[] | undefined, t: Trace, max: number) => [t, ...(liste ?? [])].slice(0, max);
interface Fichier {
  secret: string;
  comptes: Compte[];
}

const chemin = () => join(process.cwd(), 'data', 'comptes.json');
let cache: { cle: string; d: Fichier } | null = null;

async function lire(): Promise<Fichier | null> {
  let cle: string;
  try {
    const s = await stat(chemin());
    cle = `${s.mtimeMs}|${s.size}|${s.ino}`;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
  // Fichier illisible : l'erreur remonte (jamais de fichier vide écrit par-dessus les comptes).
  if (cache?.cle !== cle) cache = { cle, d: JSON.parse(await readFile(chemin(), 'utf8')) as Fichier };
  return cache.d;
}

const file = globalThis as unknown as { comptesFile?: Promise<unknown> };
/** Modifie le fichier : une écriture à la fois, remplacé d'un coup (jamais à moitié écrit). */
function modifier<T>(fn: (d: Fichier) => T): Promise<T> {
  const suite = (file.comptesFile ?? Promise.resolve()).catch(() => {}).then(async () => {
    const d: Fichier = structuredClone((await lire()) ?? { secret: randomBytes(32).toString('hex'), comptes: [] });
    const r = fn(d);
    await mkdir(join(process.cwd(), 'data'), { recursive: true });
    const tmp = `${chemin()}.tmp`;
    await writeFile(tmp, JSON.stringify(d, null, 1), { encoding: 'utf8', mode: 0o600 });
    await rename(tmp, chemin());
    cache = null;
    return r;
  });
  file.comptesFile = suite;
  return suite;
}

const hacher = (motDePasse: string, sel: string) =>
  new Promise<string>((ok, ko) => scrypt(motDePasse.normalize('NFC'), sel, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? ko(e) : ok(k.toString('hex')))));

export const emailNormal = (v: string) => v.trim().toLowerCase();
export const emailValide = (v: string) => v.length <= 200 && /^[^@\s<>",;:]+@[^@\s<>",;:]+\.[^@\s<>",;:]+$/.test(v);

export async function listerComptes(): Promise<Compte[]> {
  return [...((await lire())?.comptes ?? [])].sort((a, b) => b.cree.localeCompare(a.cree));
}
export const compteParId = async (id: string) => (await lire())?.comptes.find((c) => c.id === id) ?? null;
export const compteParEmail = async (email: string) => (await lire())?.comptes.find((c) => c.email === emailNormal(email)) ?? null;

/** Nouveau compte, en attente de validation ; null si l'adresse a déjà un compte (laissé tel quel) ou si trop de demandes attendent. */
export async function creerCompte(v: { nom: string; email: string; message: string; motDePasse: string; ip?: string; ua?: string }): Promise<Compte | null> {
  const sel = randomBytes(16).toString('hex');
  const hash = await hacher(v.motDePasse, sel);
  return modifier((d) => {
    const email = emailNormal(v.email);
    if (d.comptes.some((c) => c.email === email) || d.comptes.filter((c) => c.etat === 'attente').length >= ATTENTE_MAX) return null;
    const c: Compte = {
      id: randomUUID(),
      nom: v.nom,
      email,
      message: v.message,
      sel,
      hash,
      etat: 'attente',
      cree: new Date().toISOString(),
      ...(v.ip != null && { inscription: { ip: v.ip, ua: v.ua ?? '' } }),
    };
    d.comptes.push(c);
    return c;
  });
}

/** Compte dont l'adresse et le mot de passe sont justes, quel que soit son état. */
export async function verifier(email: string, motDePasse: string): Promise<Compte | null> {
  const c = await compteParEmail(email);
  // Adresse inconnue : même calcul, pour que le temps de réponse ne dise pas qui a un compte.
  const h = await hacher(motDePasse, c?.sel ?? '00000000000000000000000000000000');
  return c && egalSur(h, c.hash) ? c : null;
}

export async function changerMotDePasse(id: string, motDePasse: string): Promise<void> {
  const sel = randomBytes(16).toString('hex');
  const hash = await hacher(motDePasse, sel);
  await modifier((d) => {
    const c = d.comptes.find((x) => x.id === id);
    if (c) Object.assign(c, { sel, hash });
  });
}
export const changerEtat = (id: string, etat: EtatCompte) =>
  modifier((d) => {
    const c = d.comptes.find((x) => x.id === id);
    if (c) c.etat = etat;
  });
export const noterConnexion = (id: string, ip: string, ua: string) =>
  modifier((d) => {
    const c = d.comptes.find((x) => x.id === id);
    if (!c) return;
    c.vu = new Date().toISOString();
    c.connexions = (c.connexions ?? 0) + 1;
    c.traces = tracer(c.traces, { quand: c.vu, ip, ua }, TRACES_MAX);
  });
/** Mauvais mot de passe pour un compte existant (les adresses inconnues ne sont pas notées). */
export const noterEchec = (id: string, ip: string, ua: string) =>
  modifier((d) => {
    const c = d.comptes.find((x) => x.id === id);
    if (c) c.echecs = tracer(c.echecs, { quand: new Date().toISOString(), ip, ua }, ECHECS_MAX);
  });
export const supprimerCompte = (id: string) =>
  modifier((d) => {
    d.comptes = d.comptes.filter((c) => c.id !== id);
  });

/** Usages des signatures : session, lien d'acceptation envoyé à l'administrateur, lien de nouveau mot de passe. */
type Usage = 'session' | 'decision' | 'mdp';
/** Le mot de passe haché entre dans la signature : en changer ferme les sessions et annule les liens déjà envoyés. */
const signature = (secret: string, usage: Usage, c: Compte, exp: number) => createHmac('sha256', secret).update(`${usage}|${c.id}|${exp}|${c.hash}`).digest('hex');

async function creerJeton(usage: Usage, c: Compte, dureeS: number): Promise<string> {
  const d = await lire();
  if (!d) throw new Error('Aucun compte');
  const exp = Math.floor(Date.now() / 1000) + dureeS;
  return `${c.id}.${exp}.${signature(d.secret, usage, c, exp)}`;
}
async function lireJeton(usage: Usage, jeton: string | undefined | null): Promise<Compte | null> {
  const [id, e, sig, reste] = (jeton ?? '').split('.');
  const exp = Number(e);
  if (!id || !sig || reste !== undefined || !(exp > Date.now() / 1000)) return null;
  const d = await lire();
  const c = d?.comptes.find((x) => x.id === id);
  return d && c && egalSur(sig, signature(d.secret, usage, c, exp)) ? c : null;
}

export const jetonSession = (c: Compte) => creerJeton('session', c, DUREE_COOKIE_S);
/** Compte de la session, seulement s'il est accepté. */
export async function compteDeSession(jeton: string | undefined | null): Promise<Compte | null> {
  const c = await lireJeton('session', jeton);
  return c?.etat === 'accepte' ? c : null;
}
export const compteDeDecision = (jeton: string) => lireJeton('decision', jeton);
export const compteDeMotDePasse = (jeton: string) => lireJeton('mdp', jeton);
export const lienDecision = async (c: Compte) => `${SITE_URL}/acces/validation/?j=${await creerJeton('decision', c, 30 * 24 * 3600)}`;
export const lienMotDePasse = async (c: Compte) => `${SITE_URL}/acces/mot-de-passe/?j=${await creerJeton('mdp', c, 2 * 24 * 3600)}`;

/** Visiteur autorisé : site ouvert, cookie du mot de passe commun, ou session d'un compte accepté. */
export async function accesAutorise(cookie: (nom: string) => string | undefined): Promise<boolean> {
  const commun = process.env.SITE_PASSWORD;
  if (!commun) return true;
  const c = cookie(COOKIE_ACCES);
  if (c && egalSur(c, await cleAcces(commun))) return true;
  try {
    return !!(await compteDeSession(cookie(COOKIE_COMPTE)));
  } catch (e) {
    console.error('Comptes : fichier illisible', e);
    return false;
  }
}
