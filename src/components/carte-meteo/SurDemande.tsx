'use client';

import { useState, type ReactNode } from 'react';

/** Emplacement cliquable d'un bloc lourd de la page : rien n'est chargé avant le clic. */
export function EmplacementSurDemande({ libelle, onClick, hauteur = 260, enCours = false, erreur = null }: { libelle: string; onClick: () => void; hauteur?: number; enCours?: boolean; erreur?: string | null }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={enCours}
      style={{ minHeight: hauteur }}
      className="mt-4 flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-surface p-6 text-center transition-colors hover:border-primary hover:bg-primary/5 disabled:cursor-wait"
    >
      <span className="text-lg font-bold text-primary">{enCours ? '⏳ Chargement des prévisions…' : `🗺️ ${libelle}`}</span>
      {erreur ? (
        <span className="text-sm text-danger">{erreur} Cliquez pour réessayer.</span>
      ) : (
        <span className="text-sm text-muted">{enCours ? 'La première lecture peut prendre une dizaine de secondes.' : 'Chargé seulement à la demande, pour que la page s’ouvre plus vite.'}</span>
      )}
    </button>
  );
}

/** Affiche `children` seulement après un clic sur l'emplacement (le composant et ses prévisions ne sont chargés qu'à ce moment). */
export default function SurDemande({ libelle, hauteur, children }: { libelle: string; hauteur?: number; children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  return ouvert ? <>{children}</> : <EmplacementSurDemande libelle={libelle} hauteur={hauteur} onClick={() => setOuvert(true)} />;
}
