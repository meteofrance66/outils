'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { bilanTempetes, carteTempetes, classesTempetes, quandEnClair, SOUS_TEMPETES, sourceTempetes, stationTempete, texteTempetes, titreTempetes, type CouleurTempete, type FichierTempetes } from '@/lib/carte-meteo/tempetes';
import { villesDesReperes } from '@/lib/carte-meteo/premier-40';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

let promesse: Promise<FichierTempetes> | null = null;
let lueA = 0;
/** Gardée un quart d'heure : la page peut rester ouverte toute la journée. */
export function chargerTempetes(): Promise<FichierTempetes> {
  if (!promesse || Date.now() - lueA > 15 * 60_000) {
    lueA = Date.now();
    promesse = lire<FichierTempetes>('/api/tempetes/').catch((e) => {
      promesse = null;
      throw e;
    });
  }
  return promesse;
}
/** Stations d'une zone, villes à écrire et chiffres clés. */
export function tempetesDeZone(f: FichierTempetes, dans: (dep: string) => boolean) {
  const stations = f.stations.map((s) => stationTempete(s, f.fin)).filter((s) => dans(s.dep));
  const villes = villesDesReperes(stations, VILLES_REPERES, (a, b) => Number(a.alt >= 700) - Number(b.alt >= 700) || b.etes - a.etes);
  return { stations, villes, bilan: bilanTempetes(stations, villes, f.fin) };
}

/** « Les tempêtes depuis 1950 » : plus forte rafale, date et nom de la tempête, station par station (JPG, MP4, GIF). */
export default function Tempetes({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [reponse, setReponse] = useState<FichierTempetes | null>(null);
  const [erreur, setErreur] = useState('');
  const [mode, setMode] = useState<CouleurTempete>('tempete');
  const [nbVilles, setNbVilles] = useState(20);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    chargerTempetes().then((r) => actif && setReponse(r), () => actif && setErreur('Rafales momentanément indisponibles.'));
    return () => {
      actif = false;
    };
  }, []);

  const donnees = useMemo(() => (reponse ? tempetesDeZone(reponse, (d) => selection.has(d)) : null), [reponse, selection]);
  const dessiner = useMemo(() => {
    if (!reponse || !donnees?.bilan || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carteTempetes(donnees.stations, donnees.villes, donnees.bilan, mode, classesTempetes(reponse)), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [reponse, donnees, contours, terres, selection, boite, nbVilles, mode]);
  const bilan = donnees?.bilan;
  const vide = donnees && !bilan ? 'Aucune station de cette zone ne mesure le vent depuis au moins 20 ans. Choisissez une zone plus grande.' : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={bilan ? titreTempetes(bilan) : ''}
      sous={SOUS_TEMPETES}
      source={bilan ? sourceTempetes(bilan) : ''}
      nom={`tempetes ${niveau === 'france' ? 'france' : lieu}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={bilan ? texteTempetes(bilan, lieu, donnees.villes.slice(0, 15)) : ''}
      reglages={
        <>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Couleurs</span>
          <select className={champFiche} value={mode} onChange={(e) => setMode(e.target.value as CouleurTempete)}>
            <option value="tempete">Par tempête</option>
            <option value="vitesse">Par vitesse du vent</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Villes sur la carte</span>
          <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} villes</option>)}
          </select>
        </label>
        </>
      }
    >
      {bilan && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville ou station</th><th className="p-2">Plus forte rafale</th><th className="p-2">Les deux suivantes</th><th className="p-2">Mesures</th></tr></thead>
            <tbody>
              {donnees.villes.map((v) => (
                <tr key={v.id} className="border-t border-border">
                  <td className="p-2">{v.nom} ({v.dep}){v.station !== v.nom ? `, station ${v.station}` : ''}{v.alt >= 700 ? `, ${v.alt} m` : ''}</td>
                  <td className="p-2"><strong>{v.top[0][1]} km/h</strong>, {quandEnClair(v.top[0][0])}</td>
                  <td className="p-2">{v.top.slice(1).map(([j, k]) => `${k} km/h, ${quandEnClair(j)}`).join(' ; ') || '–'}</td>
                  <td className="p-2">depuis {v.debut}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Une rafale ne compte que si une autre station, à moins de 100 km, a mesuré au moins les trois quarts de sa force à un jour près : les erreurs de capteur sont écartées, mais aussi quelques rafales d’orage très locales. Beaucoup de stations ne mesurent le vent que depuis les années 1990 :
        la date de début est dans le tableau, et une tempête plus ancienne a pu être plus forte. Avant 1980, les appareils étaient moins précis. Seules les stations suivies depuis au moins 20 ans sont montrées. Les tempêtes d’avant 1990 n’avaient pas de nom. Mise à jour chaque matin.
      </p>
    </AfficheFiche>
  );
}
