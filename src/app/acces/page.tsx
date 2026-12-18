import Link from 'next/link';
import { suiteSure } from '@/lib/acces';
import { connexion } from './actions';
import { boutonAcces, carteAcces, champAcces } from './styles';

export const dynamic = 'force-dynamic';

const ERREURS: Record<string, string> = {
  attente: 'Votre compte attend encore sa validation : réessayez plus tard.',
  refuse: 'Ce compte n’a pas accès au site.',
};

export default async function PageAcces({ searchParams }: { searchParams: Promise<{ erreur?: string; suite?: string; change?: string }> }) {
  const { erreur, suite, change } = await searchParams;
  const ouvert = !process.env.SITE_PASSWORD;
  return (
    <div className={carteAcces}>
      <h1 className="text-center text-3xl font-extrabold tracking-wide">Météo Outils</h1>
      <p className="mt-2 text-center text-sm text-white/80">Accès réservé — identifiez-vous</p>
      {ouvert ? (
        <p className="mt-6 rounded-xl border border-white/20 p-3 text-sm">
          Aucun mot de passe n&apos;est défini sur le serveur : le site est ouvert.{' '}
          <Link href="/" className="underline">
            Aller au site
          </Link>
        </p>
      ) : (
        <form action={connexion} className="mt-7 grid gap-4">
          <input type="hidden" name="suite" value={suiteSure(suite)} />
          <input name="identifiant" aria-label="Adresse e-mail ou identifiant" placeholder="Adresse e-mail ou identifiant" autoFocus autoComplete="username" autoCapitalize="none" maxLength={200} className={champAcces} />
          <input type="password" name="motdepasse" aria-label="Mot de passe" placeholder="Mot de passe" required autoComplete="current-password" maxLength={200} className={champAcces} />
          {change && (
            <p role="status" className="text-center text-sm text-green-300">
              Nouveau mot de passe enregistré : connectez-vous.
            </p>
          )}
          {erreur && (
            <p role="alert" className="text-center text-sm text-red-300">
              {ERREURS[erreur] ?? 'Identifiant ou mot de passe incorrect, ou trop d’essais : réessayez dans quelques minutes.'}
            </p>
          )}
          <button type="submit" className={boutonAcces}>
            Se connecter
          </button>
          <Link href="/acces/oubli/" className="text-center text-sm text-white/80 underline">
            Mot de passe oublié ?
          </Link>
        </form>
      )}
      <div className="mt-7 border-t border-white/15 pt-5 text-center">
        <p className="text-sm text-white/80">Pas encore de compte ?</p>
        <Link href="/acces/inscription/" className="mt-3 block w-full rounded-xl border border-white/40 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/10">
          Créer un compte
        </Link>
      </div>
    </div>
  );
}
