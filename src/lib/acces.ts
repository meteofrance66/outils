/**
 * Accès au site par mot de passe commun (SITE_PASSWORD dans le .env du serveur ; vide = site ouvert).
 * Le cookie d'accès est une empreinte HMAC du mot de passe : changer le mot de passe déconnecte tout le monde.
 * Comptes personnels : voir comptes.ts.
 */
import { SITE_URL } from './config';

export const COOKIE_ACCES = 'mo_acces';
export const DUREE_COOKIE_S = 30 * 24 * 3600;

export async function cleAcces(motDePasse: string): Promise<string> {
  const enc = new TextEncoder();
  const cle = await crypto.subtle.importKey('raw', enc.encode(motDePasse), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', cle, enc.encode('meteo-outils:acces:v1'));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function egalSur(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** En-tête « Authorization: Basic » de l'administration (ADMIN_USER / ADMIN_PASSWORD, 12 caractères minimum). */
export function adminAutorise(entete: string | null): boolean {
  const pass = process.env.ADMIN_PASSWORD;
  if (!pass || pass.length < 12 || !entete?.startsWith('Basic ')) return false;
  try {
    const [u, ...rest] = atob(entete.slice(6)).split(':');
    return egalSur(u, process.env.ADMIN_USER || 'admin') && egalSur(rest.join(':'), pass);
  } catch {
    return false;
  }
}

/** Messages déjà rédigés, ouverts dans la messagerie de l'administrateur quand le site ne peut pas écrire lui-même à la personne. */
const mailto = (email: string, sujet: string, corps: string) => `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps.replace(/\n/g, '\r\n'))}`;
export const messageOuverture = (nom: string, email: string) =>
  mailto(email, 'Votre compte Météo Outils est ouvert', `Bonjour ${nom},\n\nVotre compte est validé. Connectez-vous avec votre adresse e-mail et votre mot de passe :\n${SITE_URL}/acces/`);
export const messageMotDePasse = (nom: string, email: string, lien: string) =>
  mailto(email, 'Nouveau mot de passe', `Bonjour ${nom},\n\nPour choisir un nouveau mot de passe (lien valable 2 jours) :\n${lien}`);

/** Chemin de retour après connexion : uniquement un chemin du site (jamais une adresse externe). */
export function suiteSure(valeur: unknown): string {
  const s = typeof valeur === 'string' ? valeur : '';
  return s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/acces') ? s : '/';
}
