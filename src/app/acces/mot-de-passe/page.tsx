import Link from 'next/link';
import { MOT_DE_PASSE_MIN, compteDeMotDePasse } from '@/lib/comptes';
import { choisirMotDePasse } from '../actions';
import { boutonAcces, carteAcces, champAcces } from '../styles';

export const dynamic = 'force-dynamic';

export default async function PageMotDePasse({ searchParams }: { searchParams: Promise<{ j?: string; erreur?: string }> }) {
  const { j, erreur } = await searchParams;
  const compte = typeof j === 'string' ? await compteDeMotDePasse(j) : null;
  return (
    <div className={carteAcces}>
      <h1 className="text-center text-2xl font-extrabold tracking-wide">Nouveau mot de passe</h1>
      {!compte ? (
        <p className="mt-5 text-center">
          Ce lien n&apos;est plus valable.{' '}
          <Link href="/acces/oubli/" className="underline">
            En demander un autre
          </Link>
        </p>
      ) : (
        <form action={choisirMotDePasse} className="mt-5 grid gap-3">
          <p className="text-center text-sm text-white/80">{compte.email}</p>
          <input type="hidden" name="j" value={j} />
          <input type="hidden" name="username" autoComplete="username" value={compte.email} readOnly />
          <label className="text-sm font-medium">
            <span className="mb-1 block text-white/90">Nouveau mot de passe ({MOT_DE_PASSE_MIN} caractères au moins)</span>
            <input type="password" name="motdepasse" required minLength={MOT_DE_PASSE_MIN} maxLength={200} autoComplete="new-password" className={champAcces} />
          </label>
          <label className="text-sm font-medium">
            <span className="mb-1 block text-white/90">Le même mot de passe</span>
            <input type="password" name="confirmation" required minLength={MOT_DE_PASSE_MIN} maxLength={200} autoComplete="new-password" className={champAcces} />
          </label>
          {erreur && (
            <p role="alert" className="text-center text-sm text-red-300">
              Mot de passe refusé : les deux doivent être identiques, avec {MOT_DE_PASSE_MIN} caractères au moins, et pas trop simples.
            </p>
          )}
          <button type="submit" className={boutonAcces}>
            Enregistrer
          </button>
        </form>
      )}
    </div>
  );
}
