'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche from './AfficheFiche';
import { casesNao, sourceNao, sousNao, texteNao, titreNao, type DonneesNao } from '@/lib/carte-meteo/nao-zonal';
import { dessinateurNao, DUREE_NAO } from '@/lib/carte-meteo/nao-zonal-dessin';

/** « NAO et flux zonal » : l'indice NAO et le vent d'ouest en altitude sur un même graphique, 30 jours passés et 15 jours prévus (JPG, MP4, GIF). */
export default function NaoZonal({ logoId, miniature }: { logoId: string; miniature?: boolean }) {
  const [donnees, setDonnees] = useState<DonneesNao | null>(null);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    let actif = true;
    fetch('/api/nao-zonal/')
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as { nao?: DonneesNao; erreur?: string };
        if (!r.ok || !j.nao) throw new Error(j.erreur ?? 'Indice NAO momentanément indisponible.');
        if (actif) setDonnees(j.nao);
      })
      .catch((e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);
  const dessiner = useMemo(() => (donnees ? dessinateurNao(donnees) : null), [donnees]);
  const cases = useMemo(() => (donnees ? casesNao(donnees) : null), [donnees]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_NAO}
      aJour={!!dessiner}
      titre={donnees ? titreNao(donnees) : 'NAO et flux d’ouest'}
      sous={donnees ? sousNao(donnees) : ''}
      source={donnees ? sourceNao(donnees) : ''}
      nom={donnees ? `nao flux zonal ${donnees.depart || donnees.aujourdhui}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={donnees ? texteNao(donnees) : ''}
      reglages={null}
    >
      <p className="max-w-3xl text-sm text-muted">
        L’indice NAO (oscillation nord-atlantique) mesure l’écart de pression entre l’anticyclone des Açores et la dépression d’Islande : positif, le flux d’ouest est actif (douceur, pluie, tempêtes) ; négatif, il se bloque et l’air froid peut descendre sur l’Europe. En trait plein l’observé (NOAA), en tirets la moyenne des 31 membres de l’ensemble américain GEFS, et en bleu clair l’éventail de 80 % des membres. La courbe orange donne le vent d’ouest moyen vers 5 500 m d’altitude entre 45°N et 55°N, de l’Atlantique (20°W) à l’Europe centrale (10°E), d’après le modèle ECMWF.
        {cases && cases.annee.length === 0 && ' Aucune valeur récente.'}
      </p>
    </AfficheFiche>
  );
}
