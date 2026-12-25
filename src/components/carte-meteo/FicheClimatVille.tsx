'use client';

import { useCallback, useEffect, useState } from 'react';
import AfficheFiche, { type Dessin } from './AfficheFiche';
import { lire, useStationVille } from './ChoixStation';
import { sourceFiche, sousTitreFiche, texteFiche, titreFiche, type FicheClimat } from '@/lib/carte-meteo/fiche-climat';
import { dessinerFiche } from '@/lib/carte-meteo/fiche-climat-dessin';

interface Props {
  logoId: string;
  /** Départements de la zone choisie au-dessus (Studio Presse) ; nul : la France, avec Perpignan d'abord. */
  departements?: ReadonlySet<string> | null;
  /** Miniature du Studio Presse : l'affiche seule. */
  miniature?: boolean;
}

/** Fiche climat d'une ville : normales 1991-2020, jours de gel, de chaleur et de pluie, records, en une affiche (JPG, MP4, GIF). */
export default function FicheClimatVille({ logoId, departements = null, miniature }: Props) {
  const { id, erreur: erreurStations, reglages } = useStationVille(departements);
  const [fiche, setFiche] = useState<FicheClimat | null>(null);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    if (!id) return;
    let actif = true;
    setErreur('');
    lire<{ fiche: FicheClimat }>(`/api/fiche-climat/?station=${id}`).then((j) => actif && setFiche(j.fiche), (e: Error) => {
      if (!actif) return;
      setFiche(null);
      setErreur(e.message);
    });
    return () => {
      actif = false;
    };
  }, [id]);

  const dessiner = useCallback<Dessin>((ctx, mise, hab, textes, ratio, t) => dessinerFiche(ctx, fiche!, mise, hab, textes, ratio, t), [fiche]);
  return (
    <AfficheFiche
      dessiner={fiche && dessiner}
      aJour={fiche?.id === id}
      titre={fiche ? titreFiche(fiche) : ''}
      sous={fiche ? sousTitreFiche(fiche) : ''}
      source={fiche ? sourceFiche(fiche) : ''}
      nom={fiche ? `fiche climat ${fiche.nom} ${fiche.dep}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || erreurStations}
      texte={fiche ? texteFiche(fiche) : ''}
      reglages={reglages}
    >
      {fiche && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm tabular-nums">
            <caption className="mb-2 text-left text-lg font-bold">{fiche.nom}, mois par mois (moyennes 1991-2020)</caption>
            <thead>
              <tr className="border-b border-border text-left">
                {['Mois', 'Mini', 'Maxi', 'Moyenne', 'Pluie', ...(fiche.an.soleil != null ? ['Soleil'] : [])].map((x) => <th key={x} className="py-1.5 pr-3">{x}</th>)}
              </tr>
            </thead>
            <tbody>
              {fiche.mois.map((m, i) => (
                <tr key={i} className="border-b border-border">
                  <th scope="row" className="py-1.5 pr-3 text-left font-semibold">{new Date(Date.UTC(2020, i, 1)).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' })}</th>
                  {[m.tn, m.tx, m.tm].map((v, k) => <td key={k} className="py-1.5 pr-3">{v.toFixed(1).replace('.', ',').replace('-', '−')}°C</td>)}
                  <td className="py-1.5 pr-3">{Math.round(m.rr)} mm</td>
                  {fiche.an.soleil != null && <td className="py-1.5 pr-3">{Math.round(m.soleil!)} h</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Chiffres de la fiche climatologique officielle de Météo-France. La station est parfois à l’aéroport ou hors du centre : en ville, les nuits sont souvent plus douces. Jour de gel : mini de 0°C ou moins. Jour de pluie : 1 mm ou plus. Vent fort : rafale de 58 km/h ou plus, compté seulement
        dans certaines stations. Les records commencent avec les mesures de la station : une station récente a des records moins marquants.
      </p>
    </AfficheFiche>
  );
}
