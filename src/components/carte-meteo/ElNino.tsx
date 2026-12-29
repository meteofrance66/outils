'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche } from './AfficheFiche';
import { lire } from './ChoixStation';
import { sourceElNino, sousElNino, texteElNino, titreElNino, type DonneesElNino, type VueElNino } from '@/lib/carte-meteo/el-nino';
import { dessinateurElNino } from '@/lib/carte-meteo/el-nino-dessin';

const VUES: [VueElNino, string][] = [
  ['carte', '🌊 Carte du Pacifique'],
  ['prevision', '🔭 État et prévision'],
  ['histoire', '📈 Depuis 1950'],
];

/** Affiche El Niño : carte de la mer dans le Pacifique, prévision de la NOAA ou indice depuis 1950 (JPG, MP4, GIF). */
export default function ElNino({ logoId, miniature, vueInitiale = 'carte' }: { logoId: string; miniature?: boolean; vueInitiale?: VueElNino }) {
  const [d, setD] = useState<DonneesElNino | null>(null);
  const [erreur, setErreur] = useState('');
  const [vue, setVue] = useState<VueElNino>(vueInitiale);
  useEffect(() => {
    let actif = true;
    lire<DonneesElNino>('/api/el-nino/').then(
      (x) => actif && setD(x),
      (e: Error) => actif && setErreur(e.message || 'Données El Niño momentanément indisponibles.')
    );
    return () => {
      actif = false;
    };
  }, []);
  const dessiner = useMemo(() => (d ? dessinateurElNino(d, vue) : null), [d, vue]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={d ? titreElNino(d, vue) : ''}
      sous={d ? sousElNino(d, vue) : ''}
      source={d ? sourceElNino(d, vue) : ''}
      nom={`el nino ${vue}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={d ? texteElNino(d) : ''}
      reglages={
        <div role="group" aria-label="Vue" className="flex w-full flex-wrap gap-1.5">
          {VUES.map(([v, nom]) => (
            <button key={v} type="button" className={boutonFiche(vue === v)} aria-pressed={vue === v} onClick={() => setVue(v)}>
              {nom}
            </button>
          ))}
        </div>
      }
    >
      <p className="max-w-3xl text-sm text-muted">
        Données de la NOAA, relues toutes les six heures. Carte : écart à la normale de la température de la mer mesurée par satellite (Coral Reef Watch, un point tous les 0,5°). Zone Niño 3.4 : moyenne de la semaine au centre du Pacifique, là où se mesure El Niño. Indice RONI : écart de cette zone au reste des tropiques, en moyenne sur trois mois ; El Niño à partir de +0,5°C, très fort à partir de +2°C. Prévision : chances d’El Niño, d’un Pacifique neutre ou de La Niña, publiées chaque mois par la NOAA.
        {d && !d.carte && ' Carte de la mer pas disponible pour le moment.'}
        {d && !d.probas.length && ' Prévision de la NOAA pas disponible pour le moment.'}
      </p>
    </AfficheFiche>
  );
}
