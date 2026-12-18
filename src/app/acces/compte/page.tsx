import Link from 'next/link';
import { cookies } from 'next/headers';
import { COOKIE_COMPTE, MOT_DE_PASSE_MIN, accesAutorise, compteDeSession } from '@/lib/comptes';
import { deconnexion, modifierMotDePasse, supprimerMonCompte } from '../actions';
import { boutonAcces, carteAcces, champAcces } from '../styles';

export const dynamic = 'force-dynamic';

const discret = 'w-full rounded-xl border border-white/40 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/10';

export default async function PageCompte({ searchParams }: { searchParams: Promise<{ erreur?: string; change?: string }> }) {
  const { erreur, change } = await searchParams;
  const k = await cookies();
  const compte = await compteDeSession(k.get(COOKIE_COMPTE)?.value);
  const entre = compte ? true : await accesAutorise((n) => k.get(n)?.value);
  return (
    <div className={carteAcces}>
      <h1 className="text-center text-2xl font-extrabold tracking-wide">Mon compte</h1>
      {compte ? (
        <>
          <p className="mt-3 text-center">
            <strong>{compte.nom}</strong>
            <br />
            <span className="text-sm text-white/80">{compte.email}</span>
          </p>
          {change && (
            <p role="status" className="mt-3 text-center text-sm text-green-300">
              Mot de passe changé. Vos autres appareils sont déconnectés.
            </p>
          )}
          {erreur && (
            <p role="alert" className="mt-3 text-center text-sm text-red-300">
              {erreur === 'actuel' ? 'Le mot de passe actuel n’est pas le bon.' : `Nouveau mot de passe refusé : les deux doivent être identiques, avec ${MOT_DE_PASSE_MIN} caractères au moins, et pas trop simples.`}
            </p>
          )}
          <details className="mt-5 rounded-xl border border-white/20 p-4" open={erreur === 'nouveau'}>
            <summary className="cursor-pointer font-semibold">Changer mon mot de passe</summary>
            <form action={modifierMotDePasse} className="mt-4 grid gap-3">
              <input type="password" name="actuel" aria-label="Mot de passe actuel" placeholder="Mot de passe actuel" required autoComplete="current-password" className={champAcces} />
              <input type="password" name="motdepasse" aria-label="Nouveau mot de passe" placeholder={`Nouveau (${MOT_DE_PASSE_MIN} caractères au moins)`} required minLength={MOT_DE_PASSE_MIN} maxLength={200} autoComplete="new-password" className={champAcces} />
              <input type="password" name="confirmation" aria-label="Le nouveau mot de passe, encore une fois" placeholder="Le nouveau, encore une fois" required minLength={MOT_DE_PASSE_MIN} maxLength={200} autoComplete="new-password" className={champAcces} />
              <button type="submit" className={boutonAcces}>
                Enregistrer
              </button>
            </form>
          </details>
          <details className="mt-3 rounded-xl border border-white/20 p-4">
            <summary className="cursor-pointer font-semibold">Supprimer mon compte</summary>
            <form action={supprimerMonCompte} className="mt-4 grid gap-3">
              <p className="text-sm text-white/80">Votre compte et vos informations seront effacés tout de suite, sans retour possible.</p>
              <input type="password" name="actuel" aria-label="Mot de passe" placeholder="Mot de passe" required autoComplete="current-password" className={champAcces} />
              <button type="submit" className="w-full rounded-xl bg-red-700 px-4 py-3 text-sm font-bold text-white hover:bg-red-600">
                Supprimer définitivement
              </button>
            </form>
          </details>
        </>
      ) : (
        <p className="mt-4 text-center text-white/90">
          {entre ? 'Vous êtes entré avec le mot de passe commun du site.' : 'Vous n’êtes pas connecté.'}{' '}
          <Link href="/acces/inscription/" className="underline">
            Créer un compte
          </Link>{' '}
          ou{' '}
          <Link href="/acces/" className="underline">
            se connecter
          </Link>
          .
        </p>
      )}
      {entre && (
        <div className="mt-7 grid gap-3 border-t border-white/15 pt-5 text-center">
          <form action={deconnexion}>
            <button type="submit" className={discret}>
              Se déconnecter
            </button>
          </form>
          <Link href="/" className="text-sm text-white/80 underline">
            ← Retour au site
          </Link>
        </div>
      )}
    </div>
  );
}
