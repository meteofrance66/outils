'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { bilanEcart, carteEcart, degres, sourceEcart, sousEcart, texteEcart, titreEcart, type SorteEcart } from '@/lib/carte-meteo/amplitude-contraste';
import type { ReponseTemperature } from '@/lib/carte-meteo/obs-temperature';

let promesse: Promise<[ReponseTemperature, ReponseTemperature]> | null = null;
/** Maxi et mini d'hier de chaque station (mêmes relevés que les cartes « Maxi d'hier » et « Mini d'hier »). */
const charger = () =>
  (promesse ??= Promise.all((['maxi', 'mini'] as const).map((m) => lire<ReponseTemperature>(`/api/carte-meteo/observations-temperature/?mode=${m}&jour=-1`))).then(([a, b]) => [a, b] as [ReponseTemperature, ReponseTemperature]).catch((e) => {
    promesse = null;
    throw e;
  }));

/** « Amplitude thermique d'hier » ou « Contrastes de température d'hier », station par station. */
export default function AmplitudeContraste({ sorte, zone, logoId, miniature }: { sorte: SorteEcart; zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [donnees, setDonnees] = useState<[ReponseTemperature, ReponseTemperature] | null>(null);
  const [erreur, setErreur] = useState('');
  const [nbVilles, setNbVilles] = useState(15);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    charger().then((d) => actif && setDonnees(d), () => actif && setErreur('Relevés d’hier momentanément indisponibles.'));
    return () => {
      actif = false;
    };
  }, []);
  const b = useMemo(() => (donnees ? bilanEcart(donnees[0], donnees[1], sorte, (d) => niveau === 'france' || selection.has(d)) : null), [donnees, sorte, niveau, selection]);
  const dessiner = useMemo(() => {
    if (!b || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carteEcart(b), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [b, contours, terres, selection, boite, nbVilles]);
  const cellule = 'px-2 py-1';
  const lignes = useMemo(() => (b ? [...b.stations].sort((x, y) => (sorte === 'amplitude' ? y.tx - y.tn - (x.tx - x.tn) : y.tx - x.tx)) : []), [b, sorte]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={b ? titreEcart(b) : ''}
      sous={b ? sousEcart(b) : ''}
      source={b ? sourceEcart(b) : ''}
      nom={`${sorte} ${b?.jour ?? ''} ${niveau === 'france' ? 'france' : lieu}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (donnees && !b ? 'Pas assez de stations dans cette zone.' : '')}
      texte={b ? texteEcart(b, lieu) : ''}
      reglages={
        <label className="text-sm font-medium">
          <span className="mb-1 block">Villes sur la carte</span>
          <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} villes</option>)}
          </select>
        </label>
      }
    >
      {b && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm tabular-nums">
            <thead className="sticky top-0 bg-surface text-left">
              <tr>{['', 'Station', 'Altitude', 'Mini', 'Maxi', ...(sorte === 'amplitude' ? ['Amplitude'] : [])].map((x, i) => <th key={i} className={cellule}>{x}</th>)}</tr>
            </thead>
            <tbody>
              {lignes.map((s, i) => (
                <tr key={s.id} className="border-t border-border">
                  <td className={`${cellule} text-muted`}>{i + 1}</td>
                  <td className={cellule}>{s.nom}</td>
                  <td className={cellule}>{s.alt.toLocaleString('fr-FR')} m</td>
                  <td className={cellule}>{degres(s.tn)}</td>
                  <td className={cellule}>{degres(s.tx)}</td>
                  {sorte === 'amplitude' && <td className={`${cellule} font-semibold`}>{degres(s.tx - s.tn)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        {sorte === 'amplitude'
          ? 'Amplitude thermique : écart entre la température la plus haute et la plus basse de la journée d’hier (de 0h00 à 24h00, heure de Paris), station par station. Elle est forte par temps sec et clair (nuit froide, après-midi ensoleillé), faible sous les nuages ou en bord de mer.'
          : `Contraste : la température la plus haute d’hier (de 0h00 à 24h00, heure de Paris) de chaque station, sans celles au-dessus de 1 000 m, et l’écart entre la plus chaude et la plus froide de la zone.`}{' '}
        Relevés des stations de Météo-France ; les mesures très éloignées de celles des voisines (capteur défaillant) sont écartées.
      </p>
    </AfficheFiche>
  );
}
