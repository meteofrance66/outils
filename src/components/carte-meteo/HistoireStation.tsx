'use client';

import { useCallback, useEffect, useState } from 'react';
import AfficheFiche, { type Dessin } from './AfficheFiche';
import { lire, useStationVille } from './ChoixStation';
import { milliers } from '@/lib/carte-meteo/fiche-climat';
import { deplacementTexte, NOMS_MESURES, periodesTexte, sourceHistoire, sousTitreHistoire, texteHistoire, titreHistoire, type HistoireStation as Histoire } from '@/lib/carte-meteo/histoire-station';
import { dessinerHistoire } from '@/lib/carte-meteo/histoire-station-dessin';

interface Props {
  logoId: string;
  /** Départements de la zone choisie au-dessus (Studio Presse) ; nul : la France, avec Perpignan d'abord. */
  departements?: ReadonlySet<string> | null;
  miniature?: boolean;
}

/** « Histoire d'une station » : depuis quand elle mesure, ses déplacements, ses records et la température de chaque année sur une frise (JPG, MP4, GIF). */
export default function HistoireStation({ logoId, departements = null, miniature }: Props) {
  const { id, erreur: erreurStations, reglages } = useStationVille(departements);
  const [h, setH] = useState<Histoire | null>(null);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    if (!id) return;
    let actif = true;
    setErreur('');
    lire<{ histoire: Histoire }>(`/api/histoire-station/?station=${id}`).then((j) => actif && setH(j.histoire), (e: Error) => {
      if (!actif) return;
      setH(null);
      setErreur(e.message);
    });
    return () => {
      actif = false;
    };
  }, [id]);

  const dessiner = useCallback<Dessin>((ctx, mise, hab, textes, ratio, t) => dessinerHistoire(ctx, h!, mise, hab, textes, ratio, t), [h]);
  const cellule = 'py-1.5 pr-3';

  return (
    <AfficheFiche
      dessiner={h && dessiner}
      aJour={h?.id === id}
      titre={h ? titreHistoire(h) : ''}
      sous={h ? sousTitreHistoire(h) : ''}
      source={h ? sourceHistoire(h) : ''}
      nom={h ? `histoire station ${h.nom}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || erreurStations}
      texte={h ? texteHistoire(h) : ''}
      reglages={reglages}
    >
      {h && (
        <div className="grid gap-6 md:grid-cols-2">
          <table className="w-full self-start text-sm tabular-nums">
            <caption className="mb-2 text-left text-lg font-bold">Ce que la station mesure</caption>
            <tbody>
              {h.mesures.map((m) => (
                <tr key={m.mesure} className="border-b border-border">
                  <th className={`${cellule} text-left`}>{NOMS_MESURES[m.mesure]}</th>
                  <td className={cellule}>{periodesTexte(m.periodes)}</td>
                </tr>
              ))}
            </tbody>
            {h.avant && <tfoot><tr><td colSpan={2} className={cellule}>De premières mesures, isolées, ont été faites de {h.avant[0]} à {h.avant[1]}.</td></tr></tfoot>}
          </table>
          <div className="text-sm">
            <h3 className="mb-2 text-lg font-bold">Ses déplacements</h3>
            {h.deplacements.length ? <ul className="space-y-1">{h.deplacements.map((d) => <li key={d[0]}>{deplacementTexte(d)}</li>)}</ul> : <p>Aucun : la station est à {milliers(h.alt)} m d’altitude, au même endroit depuis le début.</p>}
          </div>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Dates et emplacements viennent des fiches de Météo-France ; pour les années anciennes, l’endroit exact est parfois approché. Une année à laquelle il manque plus de 3 % des jours n’a pas de barre de température ; l’année en cours a la sienne quand elle est presque finie. Les totaux comptent
        seulement les jours mesurés. Un déplacement ou un nouvel appareil peut changer un peu les valeurs d’une période à l’autre.
      </p>
    </AfficheFiche>
  );
}
