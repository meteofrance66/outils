import { compteDeDecision } from '@/lib/comptes';
import { messageOuverture } from '@/lib/acces';
import { decider } from '../actions';
import { boutonAcces, carteAcces } from '../styles';

export const dynamic = 'force-dynamic';

/** Page de l'administrateur, ouverte par le lien signé du mail « Compte à valider ». Rien ne change sans clic sur un bouton. */
export default async function PageValidation({ searchParams }: { searchParams: Promise<{ j?: string; fait?: string; prevenu?: string }> }) {
  const { j, fait, prevenu } = await searchParams;
  const c = typeof j === 'string' ? await compteDeDecision(j) : null;
  return (
    <div className={carteAcces}>
      <h1 className="text-center text-2xl font-extrabold tracking-wide">Compte à valider</h1>
      {!c ? (
        <p className="mt-5 text-center">Ce lien n&apos;est plus valable. Les comptes se gèrent aussi dans l&apos;administration du site.</p>
      ) : (
        <>
          <p className="mt-4 text-center">
            <strong>{c.nom}</strong>
            <br />
            <span className="text-sm text-white/80">{c.email}</span>
          </p>
          {c.message && <p className="mt-3 rounded-xl border border-white/20 p-3 text-sm">{c.message}</p>}
          <p role="status" className={`mt-4 text-center font-semibold ${c.etat === 'accepte' ? 'text-green-300' : c.etat === 'refuse' ? 'text-red-300' : 'text-amber-200'}`}>
            {c.etat === 'accepte' ? 'Compte ouvert' : c.etat === 'refuse' ? 'Accès refusé' : 'En attente de ta décision'}
          </p>
          {fait === 'accepte' && c.etat === 'accepte' && (
            <p className="mt-3 text-center text-sm">
              {prevenu ? (
                'Un mail vient de lui être envoyé.'
              ) : (
                <a className="underline" href={messageOuverture(c.nom, c.email)}>
                  Préviens la personne par mail (message déjà rédigé)
                </a>
              )}
            </p>
          )}
          {/* Un formulaire par bouton : la valeur d'un bouton n'est pas toujours transmise à une action serveur. */}
          {c.etat !== 'accepte' && (
            <form action={decider} className="mt-5">
              <input type="hidden" name="j" value={j} />
              <input type="hidden" name="decision" value="accepte" />
              <button type="submit" className={boutonAcces}>
                Accepter
              </button>
            </form>
          )}
          {c.etat !== 'refuse' && (
            <form action={decider} className="mt-3">
              <input type="hidden" name="j" value={j} />
              <input type="hidden" name="decision" value="refuse" />
              <button type="submit" className="w-full rounded-xl border border-white/40 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/10">
                {c.etat === 'accepte' ? 'Retirer l’accès' : 'Refuser'}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
