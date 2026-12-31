'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE_ACCES, DUREE_COOKIE_S, adminAutorise, cleAcces, egalSur, suiteSure } from '@/lib/acces';
import {
  COOKIE_COMPTE,
  MOT_DE_PASSE_MIN,
  changerEtat,
  changerMotDePasse,
  compteDeDecision,
  compteDeMotDePasse,
  compteDeSession,
  compteParEmail,
  compteParId,
  creerCompte,
  emailNormal,
  emailValide,
  jetonSession,
  lienDecision,
  lienMotDePasse,
  noterConnexion,
  noterEchec,
  supprimerCompte,
  verifier,
  type Compte,
} from '@/lib/comptes';
import { SITE_URL } from '@/lib/config';
import { ecrireA, prevenirAdmin } from '@/lib/mail';
import { noterConnexionCommune } from '@/lib/connexions-communes';
import { rateLimit } from '@/lib/rate-limit';

async function adresseIp(): Promise<string> {
  const h = await headers();
  return (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || h.get('x-real-ip') || 'inconnue';
}
const navigateur = async () => ((await headers()).get('user-agent') ?? '').replace(/[\r\n]+/g, ' ').slice(0, 300);
const nettoyer = (v: FormDataEntryValue | null, max: number) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
const optionsCookie = () => ({ httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/', maxAge: DUREE_COOKIE_S });
const ouvrirSession = async (c: Compte) => (await cookies()).set(COOKIE_COMPTE, await jetonSession(c), optionsCookie());
const compteConnecte = async () => compteDeSession((await cookies()).get(COOKIE_COMPTE)?.value);

/** Connexion : un compte personnel (adresse e-mail et mot de passe), sinon le mot de passe commun du site. */
export async function connexion(formData: FormData) {
  const suite = suiteSure(formData.get('suite'));
  const echec = (code: string) => redirect(`/acces/?erreur=${code}&suite=${encodeURIComponent(suite)}`);
  const commun = process.env.SITE_PASSWORD;
  const saisi = String(formData.get('motdepasse') ?? '').slice(0, 200);
  const identifiant = nettoyer(formData.get('identifiant'), 200);
  // 8 essais par 10 minutes et par adresse IP, 20 par compte visé : pas de devinette en série.
  if (!commun || !rateLimit(`acces:${await adresseIp()}`, 8, 10 * 60_000)) return echec('1');

  if (emailValide(identifiant) && rateLimit(`compte:${emailNormal(identifiant)}`, 20, 10 * 60_000)) {
    const c = await verifier(identifiant, saisi);
    if (c && c.etat !== 'accepte') return echec(c.etat);
    if (c) {
      await ouvrirSession(c);
      await noterConnexion(c.id, await adresseIp(), await navigateur());
      await alerterConnexion(`${c.nom} <${c.email}>`, c.nom);
      redirect(suite);
    }
  }
  // Identifiant exigé seulement si SITE_IDENTIFIANT est défini dans le .env du serveur ; sinon, tout identifiant est accepté.
  const attendu = process.env.SITE_IDENTIFIANT;
  if ((attendu && !egalSur(identifiant, attendu)) || !egalSur(saisi, commun)) {
    // Mauvais mot de passe pour un compte qui existe : noté pour la page d'administration.
    const vise = emailValide(identifiant) ? await compteParEmail(identifiant) : null;
    if (vise) await noterEchec(vise.id, await adresseIp(), await navigateur());
    return echec('1');
  }
  (await cookies()).set(COOKIE_ACCES, await cleAcces(commun), optionsCookie());
  await noterConnexionCommune(identifiant, await adresseIp(), await navigateur());
  await alerterConnexion(`${identifiant || '(aucun identifiant)'}, avec le mot de passe commun`, 'mot de passe commun');
  redirect(suite);
}

/** Alerte à chaque connexion réussie ; un échec d'envoi n'empêche jamais la connexion. */
async function alerterConnexion(qui: string, bref: string) {
  const ua = (await navigateur()).slice(0, 160);
  const quand = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });
  await prevenirAdmin(
    'Connexion au site outils',
    `Connexion réussie le ${quand}\nIdentifiant : ${qui}\nAdresse IP : ${await adresseIp()}\nNavigateur : ${ua}`,
    `Connexion au site outils le ${quand} (${bref})`
  );
}

export interface EtatInscription {
  fait?: boolean;
  erreur?: string;
  nom?: string;
  email?: string;
  message?: string;
}
export async function inscrire(_: EtatInscription, formData: FormData): Promise<EtatInscription> {
  // Champ piège « site » : invisible pour une personne, rempli par les robots.
  if (nettoyer(formData.get('site'), 200)) return { fait: true };
  const nom = nettoyer(formData.get('nom'), 120);
  const email = emailNormal(nettoyer(formData.get('email'), 200));
  const message = nettoyer(formData.get('message'), 1500);
  const motDePasse = String(formData.get('motdepasse') ?? '');
  const refus = (erreur: string): EtatInscription => ({ erreur, nom, email, message });
  if (!nom || !emailValide(email)) return refus('Indiquez votre nom et une adresse e-mail valide.');
  const faute = motDePasseRefuse(motDePasse, String(formData.get('confirmation') ?? ''), email);
  if (faute) return refus(faute);
  if (!rateLimit(`inscription:${await adresseIp()}`, 5, 3600_000)) return refus('Trop d’inscriptions depuis cette connexion : réessayez dans une heure.');
  const c = await creerCompte({ nom, email, message, motDePasse, ip: await adresseIp(), ua: await navigateur() });
  if (c) {
    await prevenirAdmin(
      `Compte à valider : ${nom}`,
      `${nom} <${email}> demande un compte sur le site outils.\n${message ? `\nMessage : ${message}\n` : ''}\nAccepter ou refuser :\n${await lienDecision(c)}\n\nTous les comptes : ${SITE_URL}/admin/comptes/`,
      'Un nouveau compte attend ta validation.'
    );
  }
  // Même réponse si l'adresse a déjà un compte : la page ne dit pas qui est inscrit.
  return { fait: true };
}

function motDePasseRefuse(m: string, confirmation: string, email: string): string | null {
  if (m.length < MOT_DE_PASSE_MIN) return `Le mot de passe doit avoir au moins ${MOT_DE_PASSE_MIN} caractères.`;
  if (m.length > 200) return 'Le mot de passe est trop long (200 caractères au plus).';
  if (m !== confirmation) return 'Les deux mots de passe ne sont pas identiques.';
  if (m.toLowerCase() === email || new Set(m).size < 4) return 'Ce mot de passe est trop facile à deviner.';
  return null;
}

/** Mot de passe oublié : lien envoyé à la personne, ou à défaut (envoi impossible) à l'administrateur, qui le transmet. */
export async function motDePasseOublie(formData: FormData) {
  const email = emailNormal(nettoyer(formData.get('email'), 200));
  if (emailValide(email) && rateLimit(`oubli:${await adresseIp()}`, 5, 3600_000) && rateLimit(`oubli:${email}`, 3, 3600_000)) {
    const c = await compteParEmail(email);
    if (c?.etat === 'accepte') {
      const lien = await lienMotDePasse(c);
      const envoye = await ecrireA(c.email, 'Nouveau mot de passe', `Bonjour,\n\nPour choisir un nouveau mot de passe sur Météo Outils (lien valable 2 jours) :\n${lien}\n\nSi vous n’avez rien demandé, ignorez ce message.`);
      if (!envoye) {
        await prevenirAdmin(
          `Mot de passe oublié : ${c.nom}`,
          `${c.nom} <${c.email}> a oublié son mot de passe.\nLien à lui transmettre, à cette adresse seulement (valable 2 jours) :\n${lien}`,
          'Un mot de passe oublié : lien à transmettre.'
        );
      }
    }
  }
  redirect('/acces/oubli/?envoyee=1');
}

export async function choisirMotDePasse(formData: FormData) {
  const jeton = String(formData.get('j') ?? '');
  const c = await compteDeMotDePasse(jeton);
  const m = String(formData.get('motdepasse') ?? '');
  if (!c) redirect('/acces/mot-de-passe/');
  if (motDePasseRefuse(m, String(formData.get('confirmation') ?? ''), c.email)) redirect(`/acces/mot-de-passe/?erreur=1&j=${encodeURIComponent(jeton)}`);
  await changerMotDePasse(c.id, m);
  redirect('/acces/?change=1');
}

export async function deconnexion() {
  const k = await cookies();
  k.delete(COOKIE_COMPTE);
  k.delete(COOKIE_ACCES);
  redirect('/acces/');
}

/** Mot de passe actuel juste (8 essais par 10 minutes) : demandé avant de changer le mot de passe ou de supprimer le compte. */
async function confirmerIdentite(c: Compte, formData: FormData) {
  const saisi = String(formData.get('actuel') ?? '').slice(0, 200);
  if (!rateLimit(`modif:${c.id}`, 8, 10 * 60_000) || !(await verifier(c.email, saisi))) redirect('/acces/compte/?erreur=actuel');
}
export async function modifierMotDePasse(formData: FormData) {
  const c = await compteConnecte();
  if (!c) redirect('/acces/');
  await confirmerIdentite(c, formData);
  const m = String(formData.get('motdepasse') ?? '');
  if (motDePasseRefuse(m, String(formData.get('confirmation') ?? ''), c.email)) redirect('/acces/compte/?erreur=nouveau');
  await changerMotDePasse(c.id, m);
  // Les autres appareils sont déconnectés ; celui-ci garde sa session.
  const maj = await compteParId(c.id);
  if (maj) await ouvrirSession(maj);
  redirect('/acces/compte/?change=1');
}
export async function supprimerMonCompte(formData: FormData) {
  const c = await compteConnecte();
  if (!c) redirect('/acces/');
  await confirmerIdentite(c, formData);
  await supprimerCompte(c.id);
  (await cookies()).delete(COOKIE_COMPTE);
  redirect('/acces/');
}

/** Accepter, refuser ou supprimer un compte : depuis /admin/comptes/ (identifiants d'administration) ou par le lien signé reçu par mail. */
export async function decider(formData: FormData) {
  const decision = String(formData.get('decision') ?? '');
  const jeton = String(formData.get('j') ?? '');
  // Une action serveur peut être appelée depuis n'importe quelle page : l'autorisation est vérifiée ici, pas seulement par le middleware.
  const parLien = jeton ? await compteDeDecision(jeton) : null;
  const admin = !jeton && adminAutorise((await headers()).get('authorization'));
  const c = parLien ?? (admin ? await compteParId(String(formData.get('id') ?? '')) : null);
  const page = jeton ? `/acces/validation/?j=${encodeURIComponent(jeton)}&` : '/admin/comptes/?';
  if (!c) redirect(`${page}erreur=1`);
  if (decision === 'supprimer' && admin) {
    await supprimerCompte(c.id);
    redirect(`${page}fait=supprime`);
  }
  if (decision !== 'accepte' && decision !== 'refuse') redirect(`${page}erreur=1`);
  await changerEtat(c.id, decision);
  const prevenu =
    decision === 'accepte' &&
    c.etat !== 'accepte' &&
    (await ecrireA(c.email, 'Votre compte Météo Outils est ouvert', `Bonjour ${c.nom},\n\nVotre compte est validé. Connectez-vous avec votre adresse e-mail et votre mot de passe :\n${SITE_URL}/acces/`));
  redirect(`${page}fait=${decision}&pour=${c.id}${prevenu ? '&prevenu=1' : ''}`);
}
