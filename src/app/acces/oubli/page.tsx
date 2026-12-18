import Link from 'next/link';
import { motDePasseOublie } from '../actions';
import { boutonAcces, carteAcces, champAcces } from '../styles';

export const dynamic = 'force-dynamic';

export default async function PageOubli({ searchParams }: { searchParams: Promise<{ envoyee?: string }> }) {
  const { envoyee } = await searchParams;
  return (
    <div className={carteAcces}>
      <h1 className="text-center text-2xl font-extrabold tracking-wide">Mot de passe oublié</h1>
      {envoyee ? (
        <p role="status" className="mt-5 text-center">
          Si cette adresse a un compte ouvert, vous recevrez un lien pour choisir un nouveau mot de passe. Il peut arriver un peu plus tard.
        </p>
      ) : (
        <form action={motDePasseOublie} className="mt-5 grid gap-3">
          <label className="text-sm font-medium">
            <span className="mb-1 block text-white/90">Adresse e-mail de votre compte</span>
            <input type="email" name="email" required maxLength={200} autoComplete="email" className={champAcces} />
          </label>
          <button type="submit" className={boutonAcces}>
            Demander un lien
          </button>
        </form>
      )}
      <p className="mt-7 border-t border-white/15 pt-5 text-center text-sm text-white/80">
        <Link href="/acces/" className="underline">
          ← Retour à la connexion
        </Link>
      </p>
    </div>
  );
}
