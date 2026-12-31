'use client';

import { useState } from 'react';
import { bouton } from './styles';

/** Place réservée pendant le chargement (pas de chiffre inventé en attendant). */
export function Chargement({ lignes = 3, hauteur = 'h-16', libelle = 'Chargement…' }: { lignes?: number; hauteur?: string; libelle?: string }) {
  return (
    <div className="grid gap-2" role="status" aria-label={libelle}>
      {Array.from({ length: lignes }, (_, i) => <div key={i} className={`${hauteur} animate-pulse rounded-xl bg-bg`} />)}
    </div>
  );
}

/** Source indisponible : le message dit ce qui manque, et propose de réessayer quand c'est possible. */
export function MessageErreur({ children, reessayer }: { children: React.ReactNode; reessayer?: () => void }) {
  return (
    <p role="alert" className="rounded-xl border border-border border-l-4 border-l-warn bg-surface p-4 text-sm">
      {children}
      {reessayer && (
        <>
          {' '}
          <button type="button" onClick={reessayer} className="font-semibold text-brand underline">Réessayer</button>
        </>
      )}
    </p>
  );
}

/** Copie un texte dans le presse-papiers ; le bouton dit « Copié » deux secondes. */
export function Copier({ texte, nom = 'Copier le texte', className = bouton.secondaire }: { texte: string; nom?: string; className?: string }) {
  const [fait, setFait] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={() =>
        navigator.clipboard?.writeText(texte).then(
          () => {
            setFait(true);
            setTimeout(() => setFait(false), 2000);
          },
          () => {}
        )
      }
    >
      <span aria-live="polite">{fait ? 'Copié' : nom}</span>
    </button>
  );
}
