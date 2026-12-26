'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { bilanGelees, carteGelees, ecartEnClair, SOUS_GELEES, sourceGelees, texteGelees, titreGelees, type ReponseGelees } from '@/lib/carte-meteo/premieres-gelees';
import { villesDesReperes } from '@/lib/carte-meteo/premier-40';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

let promesse: Promise<ReponseGelees> | null = null;
let lueA = 0;
/** Gardée un quart d'heure : la page peut rester ouverte toute la journée. */
export function chargerGelees(): Promise<ReponseGelees> {
  if (!promesse || Date.now() - lueA > 15 * 60_000) {
    lueA = Date.now();
    promesse = lire<ReponseGelees>('/api/premieres-gelees/').catch((e) => {
      promesse = null;
      throw e;
    });
  }
  return promesse;
}
/** Stations d'une zone, villes à écrire et chiffres clés. */
export function geleesDeZone(r: ReponseGelees, dans: (dep: string) => boolean) {
  const stations = r.stations.filter((s) => dans(s.dep));
  const villes = villesDesReperes(stations, VILLES_REPERES, (a, b) => Number(a.alt >= 700) - Number(b.alt >= 700) || b.etes - a.etes);
  return { stations, villes, bilan: bilanGelees(r, stations, villes) };
}

/** « Première gelée de l'hiver » : date et écart avec l'habitude, station par station (JPG, MP4, GIF). */
export default function PremieresGelees({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [reponse, setReponse] = useState<ReponseGelees | null>(null);
  const [erreur, setErreur] = useState('');
  const [nbVilles, setNbVilles] = useState(20);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    chargerGelees().then((r) => actif && setReponse(r), () => actif && setErreur('Dates de gel momentanément indisponibles.'));
    return () => {
      actif = false;
    };
  }, []);

  const donnees = useMemo(() => (reponse ? geleesDeZone(reponse, (d) => selection.has(d)) : null), [reponse, selection]);
  const dessiner = useMemo(() => {
    if (!donnees?.bilan || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carteGelees(donnees.stations, donnees.villes, donnees.bilan), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [donnees, contours, terres, selection, boite, nbVilles]);
  const bilan = donnees?.bilan;
  const vide = donnees && !bilan ? 'Aucune station de cette zone n’est suivie depuis assez longtemps. Choisissez une zone plus grande.' : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={bilan ? titreGelees(bilan) : ''}
      sous={SOUS_GELEES}
      source={bilan ? sourceGelees(bilan) : ''}
      nom={`premiere gelee ${niveau === 'france' ? 'france' : lieu}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={bilan ? texteGelees(bilan, lieu, donnees.villes.slice(0, 15)) : ''}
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
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville ou station</th><th className="p-2">Première gelée</th><th className="p-2">Par rapport à l’habitude</th></tr></thead>
            <tbody>
              {donnees.villes.map((v) => (
                <tr key={v.id} className="border-t border-border">
                  <td className="p-2">{v.nom} ({v.dep}){v.station !== v.nom ? `, station ${v.station}` : ''}{v.alt >= 700 ? `, ${v.alt} m` : ''}</td>
                  <td className="p-2 font-semibold">{v.premier ? v.premier.split('-').reverse().join('/') : 'pas encore'}</td>
                  <td className="p-2">{ecartEnClair(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Gel : 0°C ou moins mesuré sous abri, à 1,50 m du sol ; l’herbe a pu geler plus tôt. La saison commence le 1er août. La date habituelle est celle qui partage les hivers 1991 à 2020 en deux : un hiver sur deux gèle plus tôt, un sur deux plus tard.
        Une station est écartée s’il lui manque plus de trois jours de mesures avant son premier gel, ou si son gel est bien trop précoce et qu’aucune voisine n’a gelé.
      </p>
    </AfficheFiche>
  );
}
