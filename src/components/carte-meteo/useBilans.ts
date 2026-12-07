'use client';

import { useEffect, useState } from 'react';
import type { ReponseBilans } from '@/lib/carte-meteo/cartes-info';

/** Relevés jugés périmés au-delà de ce délai : la page les redemande seule, toutes les 2 minutes. */
export const SEUIL_RETARD_MIN = 60;

/** Bilans des stations (/api/carte-meteo/bilans/), relus s'ils sont périmés ; `reessayer` relance après une erreur. */
export function useBilans() {
  const [bilans, setBilans] = useState<ReponseBilans | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (bilans || erreur) return;
    const controleur = new AbortController();
    fetch('/api/carte-meteo/bilans/', { signal: controleur.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { erreur?: string } | null)?.erreur ?? 'Observations momentanément indisponibles.');
        return r.json() as Promise<ReponseBilans>;
      })
      .then(setBilans)
      .catch((e: Error) => e.name !== 'AbortError' && setErreur(e.message));
    return () => controleur.abort();
  }, [bilans, erreur]);

  useEffect(() => {
    if (!bilans?.majA) return;
    const majA = Date.parse(bilans.majA);
    const id = setInterval(() => {
      if (Date.now() - majA <= SEUIL_RETARD_MIN * 60_000) return;
      // « no-cache » : sans lui, le navigateur ressert sa copie pendant 5 minutes. Un échec garde les cartes affichées.
      fetch('/api/carte-meteo/bilans/', { cache: 'no-cache' })
        .then((r) => (r.ok ? (r.json() as Promise<ReponseBilans>) : null))
        .then((nouveaux) => nouveaux?.majA && Date.parse(nouveaux.majA) > majA && setBilans(nouveaux))
        .catch(() => {});
    }, 120_000);
    return () => clearInterval(id);
  }, [bilans]);

  return { bilans, erreur, reessayer: () => setErreur(null) };
}
