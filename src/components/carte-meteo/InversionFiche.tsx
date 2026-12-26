'use client';

import type { ReactNode } from 'react';
import AfficheFiche from './AfficheFiche';
import { dessinerInversion, ETAPES_INVERSION, RESULTAT_INVERSION, SOURCE_INVERSION, SOUS_INVERSION, TEXTE_INVERSION, TITRE_INVERSION } from '@/lib/carte-meteo/inversion-dessin';

/** « Pourquoi fait-il gris sous un anticyclone ? » : l'inversion de température en trois étapes (JPG, MP4, GIF). Même affiche pour toutes les zones. */
export default function InversionFiche({ logoId, miniature, reglages = null }: { logoId: string; miniature?: boolean; reglages?: ReactNode }) {
  return (
    <AfficheFiche
      dessiner={dessinerInversion}
      aJour
      titre={TITRE_INVERSION}
      sous={SOUS_INVERSION}
      source={SOURCE_INVERSION}
      nom="pourquoi gris sous un anticyclone"
      logoId={logoId}
      miniature={miniature}
      erreur=""
      texte={TEXTE_INVERSION}
      reglages={reglages}
    >
      <ol className="max-w-3xl list-decimal space-y-1 pl-5 text-sm">
        {ETAPES_INVERSION.map((e) => <li key={e.nom}><strong>{e.nom}.</strong> {e.texte}</li>)}
      </ol>
      <p className="max-w-3xl text-sm"><strong>{RESULTAT_INVERSION.nom}.</strong> {RESULTAT_INVERSION.texte} {RESULTAT_INVERSION.retenir}</p>
    </AfficheFiche>
  );
}
