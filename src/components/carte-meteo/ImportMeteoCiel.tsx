'use client';

import { useEffect, useState } from 'react';
import type { ReponseComplements } from '@/app/api/carte-meteo/complements/route';
import type { ReponseBilans } from '@/lib/carte-meteo/cartes-info';

type EtatImport = 'attente' | 'ok' | 'erreur';

/**
 * Valeurs complémentaires lues sur Météo-Ciel (/api/carte-meteo/complements/) : importées d'elles-mêmes une fois les relevés
 * chargés ; `importer` relance l'import (bouton « Importer les valeurs manquantes »).
 */
export function useComplements(bilans: ReponseBilans | null) {
  const [complements, setComplements] = useState<ReponseComplements | null>(null);
  const [etat, setEtat] = useState<EtatImport>('ok');
  const importer = async () => {
    setEtat('attente');
    try {
      const r = await fetch('/api/carte-meteo/complements/');
      if (!r.ok) throw new Error('indisponible');
      setComplements((await r.json()) as ReponseComplements);
      setEtat('ok');
    } catch {
      setEtat('erreur');
    }
  };

  useEffect(() => {
    if (bilans && !complements) importer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bilans]);

  return { complements, etat, importer };
}

interface Props {
  complements: ReponseComplements | null;
  etat: EtatImport;
  importer: () => void;
  /** Valeurs ajoutées (stations sans valeur Météo-France) et rafales sur 24 h mises à jour. */
  ajoutees: number;
  misesAJour: number;
}

/** Bouton « Importer les valeurs manquantes » et bilan de l'import (valeurs ajoutées, rafales mises à jour d'après Météo-Ciel). */
export default function ImportMeteoCiel({ complements, etat, importer, ajoutees, misesAJour }: Props) {
  return (
    <div className="text-sm">
      <button
        type="button"
        onClick={importer}
        disabled={etat === 'attente'}
        className="rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold disabled:opacity-60"
        title="Ajoute les rafales et la pluie sur 24 h manquantes, met à jour les rafales sur 24 h d'après le classement Météo-Ciel, et ajoute les températures de Perpignan - El Vernet et Cabestany"
      >
        {etat === 'attente' ? 'Import en cours…' : 'Importer les valeurs manquantes'}
      </button>
      {complements && etat === 'ok' && (
        <span className="ml-2 text-muted">
          {ajoutees} valeur{ajoutees > 1 ? 's' : ''} ajoutée{ajoutees > 1 ? 's' : ''} (rafales et pluie sur 24 h, températures) ; {misesAJour} rafale
          {misesAJour > 1 ? 's' : ''} sur 24 h mise{misesAJour > 1 ? 's' : ''} à jour d&apos;après le classement Météo-Ciel.
        </span>
      )}
      {etat === 'erreur' && <span className="ml-2 text-danger">Import momentanément indisponible.</span>}
    </div>
  );
}
