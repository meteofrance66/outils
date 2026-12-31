'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche from './AfficheFiche';
import { bilanIndicateur, sourceIndicateur, sousIndicateur, texteIndicateur, titreIndicateur, type Indicateur } from '@/lib/carte-meteo/indicateur-thermique';
import { dessinateurIndicateur, DUREE_INDICATEUR } from '@/lib/carte-meteo/indicateur-thermique-dessin';

/** Lu une fois pour la page (le serveur le refait toutes les 3 heures) ; partagé avec les alertes du tableau de bord. */
let recu: { a: number; p: Promise<Indicateur> } | null = null;
export function chargerIndicateur(): Promise<Indicateur> {
  if (recu && Date.now() - recu.a < 30 * 60_000) return recu.p;
  const p = fetch('/api/indicateur-thermique/').then(async (r) => {
    const j = (await r.json().catch(() => ({}))) as { indicateur?: Indicateur; erreur?: string };
    if (!r.ok || !j.indicateur) throw new Error(j.erreur ?? 'Indicateur thermique momentanément indisponible.');
    return j.indicateur;
  });
  recu = { a: Date.now(), p };
  p.catch(() => (recu = null));
  return p;
}

/** « Indicateur thermique national » : la température moyenne de la France sur 10 jours face à la normale (JPG, MP4, GIF). */
export default function IndicateurThermique({ logoId, miniature }: { logoId: string; miniature?: boolean }) {
  const [i, setI] = useState<Indicateur | null>(null);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    let actif = true;
    chargerIndicateur().then((d) => actif && setI(d), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);
  const b = useMemo(() => (i ? bilanIndicateur(i) : null), [i]);
  const dessiner = useMemo(() => (i && b ? dessinateurIndicateur(i, b) : null), [i, b]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_INDICATEUR}
      aJour={!!dessiner}
      titre={b ? titreIndicateur(b) : ''}
      sous={i ? sousIndicateur(i) : ''}
      source={i ? sourceIndicateur(i) : ''}
      nom={i ? `indicateur thermique ${i.jours[0].d}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={i && b ? texteIndicateur(i, b) : ''}
      reglages={null}
    >
      <p className="max-w-3xl text-sm text-muted">
        Comment lire la courbe : c’est la température moyenne de la journée (entre la maximale et la minimale), en moyenne sur les départements de métropole. Le pointillé est la normale 1991-2020 du même jour. La prévision du modèle est calée, département par département, sur les relevés des stations de
        Météo-France des 30 jours précédents. Au-delà de 5 jours, c’est une tendance.
      </p>
    </AfficheFiche>
  );
}
