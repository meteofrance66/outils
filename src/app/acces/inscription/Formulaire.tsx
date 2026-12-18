'use client';

import { useActionState } from 'react';
import { inscrire, type EtatInscription } from '../actions';
import { boutonAcces, champAcces } from '../styles';

export default function Formulaire({ minimum }: { minimum: number }) {
  const [etat, envoyer, enCours] = useActionState<EtatInscription, FormData>(inscrire, {});
  if (etat.fait) {
    return (
      <div role="status" className="mt-5 grid gap-3 text-center">
        <p className="text-lg font-bold">Votre demande est enregistrée.</p>
        <p className="text-white/80">Votre compte doit d’abord être validé. Vous pourrez ensuite vous connecter avec votre adresse e-mail et le mot de passe que vous venez de choisir.</p>
        <p className="text-sm text-white/60">Si cette adresse avait déjà un compte, il n’a pas changé.</p>
      </div>
    );
  }
  return (
    <>
      <p className="mt-2 text-center text-sm text-white/80">Votre compte sera ouvert après validation.</p>
      <form action={envoyer} className="mt-5 grid gap-3">
        <label className="text-sm font-medium">
          <span className="mb-1 block text-white/90">Nom (et organisation)</span>
          <input name="nom" required maxLength={120} autoComplete="name" defaultValue={etat.nom} className={champAcces} />
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block text-white/90">Adresse e-mail</span>
          <input type="email" name="email" required maxLength={200} autoComplete="email" defaultValue={etat.email} className={champAcces} />
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block text-white/90">Mot de passe ({minimum} caractères au moins)</span>
          <input type="password" name="motdepasse" required minLength={minimum} maxLength={200} autoComplete="new-password" className={champAcces} />
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block text-white/90">Le même mot de passe</span>
          <input type="password" name="confirmation" required minLength={minimum} maxLength={200} autoComplete="new-password" className={champAcces} />
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block text-white/90">Pourquoi souhaitez-vous un accès ? (facultatif)</span>
          <textarea name="message" rows={3} maxLength={1500} defaultValue={etat.message} className={champAcces} />
        </label>
        {/* Champ piège pour les robots : caché aux personnes. */}
        <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Ne pas remplir <input name="site" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        {etat.erreur && (
          <p role="alert" className="text-center text-sm text-red-300">
            {etat.erreur}
          </p>
        )}
        <button type="submit" disabled={enCours} className={`${boutonAcces} disabled:opacity-60`}>
          {enCours ? 'Envoi…' : 'Créer mon compte'}
        </button>
        <p className="text-center text-xs text-white/60">Votre nom, votre adresse et votre message servent seulement à gérer votre accès. Vous pouvez supprimer votre compte à tout moment.</p>
      </form>
    </>
  );
}
