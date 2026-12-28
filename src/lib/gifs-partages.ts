import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { appendFile, mkdir, open, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';

/**
 * GIF partagés par un lien (« 🔗 Lien du GIF »), servis par /gif/<nom>-<code>.gif, sans mot de passe. Le navigateur les envoie par morceaux :
 * nginx refuse les requêtes de plus de 1 Mo.
 */
export const MORCEAU_MAX = 700_000;
/** Le morceau voyage en base64, dans du JSON : un tiers plus lourd. */
export const CORPS_MAX = 1_000_000;
export const POIDS_MAX = 25_000_000;
/** Place réservée sur le disque : au-delà, les plus anciens sont effacés. */
const PLACE = 3_000_000_000;
const HEURE = 3_600_000;
const dossier = () => process.env.GIFS_DIR || path.join(process.cwd(), '.cache', 'gifs');

export class ErreurGif extends Error {}
export const nomValide = (nom: string) => /^[a-z0-9-]{1,120}\.gif$/.test(nom);
const nomPropre = (nom: string) => nom.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\.gif$/, '').replace(/[^a-z0-9]+/g, '-').slice(0, 90).replace(/^-+|-+$/g, '') || 'animation';

async function menage(): Promise<void> {
  const d = dossier();
  const fichiers = (await Promise.all((await readdir(d)).map(async (n) => {
    const s = await stat(path.join(d, n)).catch(() => null);
    return s?.isFile() ? [{ n, taille: s.size, a: s.mtimeMs }] : [];
  }))).flat().sort((a, b) => b.a - a.a);
  let total = 0;
  for (const f of fichiers) {
    total += f.taille;
    if (total > PLACE || (f.n.endsWith('.part') && Date.now() - f.a > HEURE)) await rm(path.join(d, f.n), { force: true });
  }
}

/** Octets d'un morceau reçu en texte ; une empreinte différente veut dire qu'il a été modifié en route. */
export function lireCorps(corps: unknown): Uint8Array {
  const { octets, empreinte } = (corps ?? {}) as { octets?: unknown; empreinte?: unknown };
  if (typeof octets !== 'string' || typeof empreinte !== 'string') throw new ErreurGif('Envoi du GIF incorrect.');
  const lus = Buffer.from(octets, 'base64');
  if (createHash('sha256').update(lus).digest('hex') !== empreinte) {
    console.warn(`[gif] morceau modifié en route : ${lus.length} octets, début ${lus.subarray(0, 12).toString('hex')}`);
    throw new ErreurGif('Le GIF a été abîmé pendant l’envoi (antivirus ou module du navigateur ?). Utilisez « GIF animé » pour le télécharger.');
  }
  return lus;
}

export interface Morceau { /** Vide pour le premier morceau. */ code: string; /** Octets déjà envoyés. */ debut: number; total: number; nom: string; octets: Uint8Array }
/** Ajoute un morceau ; rend le code de l'envoi, et le nom public une fois le GIF complet. */
export async function recevoirMorceau({ code, debut, total, nom, octets }: Morceau): Promise<{ code: string; fichier?: string }> {
  if (!Number.isInteger(total) || total < 14 || total > POIDS_MAX) throw new ErreurGif('GIF trop lourd pour un lien.');
  if (!Number.isInteger(debut) || debut < 0 || !octets.length || octets.length > MORCEAU_MAX || debut + octets.length > total) throw new ErreurGif('Envoi du GIF incorrect.');
  const d = dossier();
  if (debut === 0) {
    if (!/^GIF8[79]a/.test(Buffer.from(octets.subarray(0, 6)).toString('latin1'))) throw new ErreurGif('Ce fichier n’est pas un GIF.');
    await mkdir(d, { recursive: true });
    await menage();
    code = randomBytes(8).toString('hex');
  } else if (!/^[0-9a-f]{16}$/.test(code)) throw new ErreurGif('Envoi du GIF incorrect.');
  const part = path.join(d, `${code}.part`);
  const deja = await stat(part).then((s) => s.size, () => 0);
  if (deja !== debut) throw new ErreurGif('Envoi du GIF interrompu. Recommencez.');
  await appendFile(part, octets);
  if (debut + octets.length < total) return { code };
  if (octets[octets.length - 1] !== 0x3b) {
    await rm(part, { force: true });
    throw new ErreurGif('GIF incomplet. Recommencez.');
  }
  const fichier = `${nomPropre(nom)}-${code.slice(0, 10)}.gif`;
  await rename(part, path.join(d, fichier));
  return { code, fichier };
}

/** GIF ouvert en lecture, ou nul s'il n'existe pas (ou plus). */
export async function ouvrirGif(fichier: string) {
  if (!nomValide(fichier)) return null;
  const f = await open(path.join(dossier(), fichier), 'r').catch(() => null);
  return f && { f, taille: (await f.stat()).size };
}
