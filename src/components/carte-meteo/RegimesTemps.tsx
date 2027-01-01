'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche from './AfficheFiche';
import { casesRegimes, sourceRegimes, sousRegimes, texteRegimes, titreRegimes, type DonneesRegimes } from '@/lib/carte-meteo/regimes-temps';
import { dessinateurRegimes, DUREE_REGIMES } from '@/lib/carte-meteo/regimes-temps-dessin';

/** « Régimes de temps » : le régime de temps de chaque jour sur l'Atlantique et l'Europe, 14 jours analysés et 15 jours prévus en part des 51 scénarios de l'ensemble ECMWF (JPG, MP4, GIF). */
export default function RegimesTemps({ logoId, miniature }: { logoId: string; miniature?: boolean }) {
  const [donnees, setDonnees] = useState<DonneesRegimes | null>(null);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    let actif = true;
    fetch('/api/regimes-temps/')
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as { regimes?: DonneesRegimes; erreur?: string };
        if (!r.ok || !j.regimes) throw new Error(j.erreur ?? 'Régimes de temps momentanément indisponibles.');
        if (actif) setDonnees(j.regimes);
      })
      .catch((e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);
  const dessiner = useMemo(() => (donnees ? dessinateurRegimes(donnees) : null), [donnees]);
  const cases = useMemo(() => (donnees ? casesRegimes(donnees) : null), [donnees]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_REGIMES}
      aJour={!!dessiner}
      titre={donnees ? titreRegimes(donnees) : 'Régimes de temps'}
      sous={donnees ? sousRegimes(donnees) : ''}
      source={donnees ? sourceRegimes(donnees) : ''}
      nom={donnees ? `regimes de temps ${donnees.aujourdhui}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={donnees ? texteRegimes(donnees) : ''}
      reglages={null}
    >
      <p className="max-w-3xl text-sm text-muted">
        Chaque jour, la circulation vers 5 500 m d’altitude sur l’Atlantique et l’Europe est rangée dans l’un des sept grands régimes de temps de l’ECMWF, d’après l’écart du géopotentiel à 500 hPa aux normales 1991-2020. À gauche les 14 derniers jours (un régime par jour), à droite les 15 prochains : chaque barre se partage entre les régimes selon les 51 scénarios de l’ensemble ECMWF. Les régimes ont été tirés des hivers 2021 à 2026 (octobre à avril) : l’été, la lecture est moins parlante.
        {cases && cases.annee.length === 0 && ' Aucune valeur récente.'}
      </p>
    </AfficheFiche>
  );
}
