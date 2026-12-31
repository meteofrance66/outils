'use client';

import type { ReactNode } from 'react';
import Icone from '@/components/studio/Icone';
import { usePreference } from '@/components/studio/memoire';
import { bouton } from './styles';

/**
 * Espace de production : navigation à gauche, l'outil (aperçu et réglages propres) au centre, publication à droite.
 * Les deux panneaux se masquent (choix gardé dans le navigateur). Côte à côte à partir de 1280 px ; en dessous, ils passent
 * au-dessus de l'outil, repliables, pour que l'aperçu garde toute la largeur.
 */
export default function EspaceProduction({
  titre,
  actions,
  gauche,
  titreGauche = 'Cartes',
  droite,
  titreDroite = 'Publication',
  children,
}: {
  titre: ReactNode;
  /** Boutons de l'en-tête (Fermer…). */
  actions?: ReactNode;
  gauche?: ReactNode;
  titreGauche?: string;
  droite?: ReactNode;
  titreDroite?: string;
  children: ReactNode;
}) {
  const [voirGauche, setVoirGauche] = usePreference('mo:production-gauche', true);
  const [voirDroite, setVoirDroite] = usePreference('mo:production-droite', true);
  const bascule = (nom: string, visible: boolean, changer: (v: boolean) => void) => (
    <button type="button" aria-pressed={visible} onClick={() => changer(!visible)} className={`${bouton.secondaire} hidden xl:inline-flex`} title={`${visible ? 'Masquer' : 'Afficher'} le panneau ${nom}`}>
      <Icone nom="panneau" className="h-4 w-4" />
      {nom}
    </button>
  );
  const cle = `${gauche && voirGauche ? 'g' : ''}${droite && voirDroite ? 'd' : ''}`;
  // La publication se met à droite dès 1280 px ; la navigation ne prend sa colonne qu'à partir de 1536 px (en dessous, l'outil serait trop étroit).
  const panneau = (nom: string, contenu: ReactNode, cote: 'gauche' | 'droite') => {
    const c = COTES[cote];
    return (
      <aside aria-label={nom} className={`min-w-0 ${c.aside} ${cote === 'gauche' && cle === 'gd' ? 'xl:col-span-2 2xl:col-span-1' : ''}`}>
        {/* Sans colonne : repliable, fermé pour laisser l'outil en haut de l'écran. */}
        <details className={`rounded-xl border border-border bg-surface ${c.replie}`}>
          <summary className="cursor-pointer px-3 py-2 text-sm font-bold">{nom}</summary>
          <div className="border-t border-border p-3">{contenu}</div>
        </details>
        <div className={`hidden rounded-xl border border-border bg-surface p-3 ${c.colonne}`}>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{nom}</p>
          {contenu}
        </div>
      </aside>
    );
  };
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-bold">{titre}</h2>
        <div className="flex flex-wrap items-center gap-2">
          {gauche && bascule(titreGauche, voirGauche, setVoirGauche)}
          {droite && bascule(titreDroite, voirDroite, setVoirDroite)}
          {actions}
        </div>
      </div>
      <div className={`grid gap-4 ${GRILLES[cle] ?? ''}`}>
        {gauche && voirGauche && panneau(titreGauche, gauche, 'gauche')}
        {droite && voirDroite && panneau(titreDroite, droite, 'droite')}
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

// Classes écrites en entier : Tailwind ne voit que les noms complets.
const COTES = {
  gauche: {
    aside: '2xl:order-first 2xl:sticky 2xl:top-20 2xl:max-h-[calc(100vh-6rem)] 2xl:overflow-y-auto',
    replie: '2xl:hidden',
    colonne: '2xl:block',
  },
  droite: {
    aside: 'xl:order-last xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto',
    replie: 'xl:hidden',
    colonne: 'xl:block',
  },
} as const;
const GRILLES: Record<string, string> = {
  gd: 'xl:grid-cols-[minmax(0,1fr)_300px] 2xl:grid-cols-[220px_minmax(0,1fr)_300px]',
  g: '2xl:grid-cols-[220px_minmax(0,1fr)]',
  d: 'xl:grid-cols-[minmax(0,1fr)_300px]',
};
