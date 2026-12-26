'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { degres } from '@/lib/carte-meteo/fiche-climat';
import { bilan40, carte40, source40, sous40, station40, texte40, titre40, villes40, type Fichier40 } from '@/lib/carte-meteo/premier-40';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

let promesse: Promise<Fichier40> | null = null;
export const charger40 = () =>
  (promesse ??= lire<Fichier40>('/premier-40.json').catch((e) => {
    promesse = null;
    throw e;
  }));
/** Stations d'une zone, villes à écrire et chiffres clés. */
export function zone40(f: Fichier40, dans: (dep: string) => boolean) {
  const stations = f.stations.filter((s) => dans(s[2])).map(station40);
  const villes = villes40(stations, VILLES_REPERES);
  return { stations, villes, bilan: bilan40(stations, villes, f.fin) };
}

/** « Le premier 40°C » : première année et nombre de jours à 40°C, station par station (JPG, MP4, GIF). */
export default function Premier40({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [fichier, setFichier] = useState<Fichier40 | null>(null);
  const [erreur, setErreur] = useState('');
  const [nbVilles, setNbVilles] = useState(20);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    charger40().then((f) => actif && setFichier(f), () => actif && setErreur('Températures momentanément indisponibles.'));
    return () => {
      actif = false;
    };
  }, []);

  const donnees = useMemo(() => (fichier ? zone40(fichier, (d) => selection.has(d)) : null), [fichier, selection]);
  const dessiner = useMemo(() => {
    if (!donnees?.bilan || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carte40(donnees.stations, donnees.villes, donnees.bilan), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [donnees, contours, terres, selection, boite, nbVilles]);
  const bilan = donnees?.bilan;
  const vide = donnees && !bilan ? 'Aucune station de cette zone n’est suivie depuis assez longtemps. Choisissez une zone plus grande.' : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={bilan ? titre40(bilan) : ''}
      sous={sous40}
      source={bilan ? source40(bilan.fin) : ''}
      nom={`premier 40 degres ${niveau === 'france' ? 'france' : lieu}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={bilan ? texte40(bilan, lieu, donnees.villes.slice(0, 15)) : ''}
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
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville ou station</th><th className="p-2">Premier 40°C</th><th className="p-2">Jours à 40°C</th><th className="p-2">Le plus chaud</th></tr></thead>
            <tbody>
              {donnees.villes.map((v) => (
                <tr key={`${v.lat}|${v.lon}|${v.nom}`} className="border-t border-border">
                  <td className="p-2">{v.nom} ({v.dep})</td>
                  <td className="p-2 font-semibold">{v.premier ? v.premier.split('-').reverse().join('/') : `jamais depuis ${v.debut}`}</td>
                  <td className="p-2">{v.jours}</td>
                  <td className="p-2">{v.max != null ? degres(v.max) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Une valeur de 40°C n’est retenue que si une autre station, à moins de 100 km, a eu presque aussi chaud le même jour. Une station est écartée quand une valeur ancienne n’est pas confirmée, ou quand un été manque alors qu’une voisine a dépassé 40°C cette année-là.
        Le nom d’une ville désigne sa station la plus longtemps suivie, souvent à l’aéroport : le centre-ville a pu avoir 40°C plus tôt.
      </p>
    </AfficheFiche>
  );
}
