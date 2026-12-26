'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { bilanNoel, carteNoel, sourceNoel, sousNoel, stationNoel, texteNoel, titreNoel, villesNoel, type FichierNoel } from '@/lib/carte-meteo/noel-blanc';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

let promesse: Promise<FichierNoel> | null = null;
export const chargerNoel = () =>
  (promesse ??= lire<FichierNoel>('/noel-blanc.json').catch((e) => {
    promesse = null;
    throw e;
  }));
/** Stations d'une zone, villes à écrire et chiffres clés. */
export function noelDeZone(f: FichierNoel, dans: (dep: string) => boolean) {
  const brutes = f.stations.filter((s) => dans(s[2]));
  const stations = brutes.map(stationNoel);
  const villes = villesNoel(stations, VILLES_REPERES);
  return { stations, villes, bilan: bilanNoel(brutes, villes, f.fin) };
}

/** « Le dernier Noël blanc » : l'année et la hauteur de neige, station par station (JPG, MP4, GIF). */
export default function NoelBlanc({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [fichier, setFichier] = useState<FichierNoel | null>(null);
  const [erreur, setErreur] = useState('');
  const [nbVilles, setNbVilles] = useState(20);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    chargerNoel().then((f) => actif && setFichier(f), () => actif && setErreur('Mesures de neige momentanément indisponibles.'));
    return () => {
      actif = false;
    };
  }, []);

  const donnees = useMemo(() => (fichier ? noelDeZone(fichier, (d) => selection.has(d)) : null), [fichier, selection]);
  const dessiner = useMemo(() => {
    if (!donnees?.bilan || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carteNoel(donnees.stations, donnees.villes, donnees.bilan), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [donnees, contours, terres, selection, boite, nbVilles]);
  const bilan = donnees?.bilan;
  const vide = donnees && !bilan ? 'Aucune station de cette zone ne mesure la neige au sol assez régulièrement. Choisissez une zone plus grande.' : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={bilan ? titreNoel(bilan) : ''}
      sous={sousNoel}
      source={bilan ? sourceNoel(bilan.fin) : ''}
      nom={`dernier noel blanc ${niveau === 'france' ? 'france' : lieu}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={bilan ? texteNoel(bilan, lieu, donnees.villes.slice(0, 15)) : ''}
      reglages={
        <label className="text-sm font-medium">
          <span className="mb-1 block">Villes sur la carte</span>
          <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} villes</option>)}
          </select>
        </label>
      }
    >
      {bilan && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville ou station</th><th className="p-2">Dernier Noël blanc</th><th className="p-2">Noëls blancs mesurés</th></tr></thead>
            <tbody>
              {donnees.villes.map((v) => (
                <tr key={`${v.lat}|${v.lon}|${v.nom}`} className="border-t border-border">
                  <td className="p-2">{v.nom} ({v.dep}){v.alt >= 700 ? `, ${v.alt} m` : ''}</td>
                  <td className="p-2 font-semibold">{v.annee ? `${v.annee} (${v.cm} cm)` : `aucun depuis ${v.debut}`}</td>
                  <td className="p-2">{v.blancs} sur {v.mesures}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Noël blanc : au moins 1 cm de neige au sol mesuré à un moment de la journée du 25 décembre. Peu de stations mesurent la neige au sol, et beaucoup ont des années sans mesure, surtout de 1950 à 1979 et de 1993 à 2004. Quand une année manque et que la station ou une voisine
        signale de la neige, nous ne pouvons pas être sûrs de la dernière année : la station n’est pas montrée. C’est pourquoi il manque des villes comme Lille, Brest, Rennes ou Marseille.
      </p>
    </AfficheFiche>
  );
}
