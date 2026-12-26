'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { bilanNeige, carteNeige, grosEnClair, neigeEnClair, SOUS_NEIGE, sourceNeige, stationNeige, texteNeige, titreNeige, type FichierNeige } from '@/lib/carte-meteo/derniere-neige';
import { villesDesReperes } from '@/lib/carte-meteo/premier-40';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

let promesse: Promise<FichierNeige> | null = null;
let lueA = 0;
/** Gardée un quart d'heure : la page peut rester ouverte toute la journée. */
export function chargerNeige(): Promise<FichierNeige> {
  if (!promesse || Date.now() - lueA > 15 * 60_000) {
    lueA = Date.now();
    promesse = lire<FichierNeige>('/api/derniere-neige/').catch((e) => {
      promesse = null;
      throw e;
    });
  }
  return promesse;
}
/** Stations d'une zone, villes à écrire et chiffres clés. */
export function neigeDeZone(f: FichierNeige, dans: (dep: string) => boolean) {
  const stations = f.stations.map((s) => stationNeige(s, f.fin)).filter((s) => dans(s.dep));
  const villes = villesDesReperes(stations, VILLES_REPERES, (a, b) => a.alt - b.alt);
  return { stations, villes, bilan: bilanNeige(stations, villes, f.fin) };
}

/** « La dernière neige » : date et épaisseur de la dernière neige au sol, station par station (JPG, MP4, GIF). */
export default function DerniereNeige({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [reponse, setReponse] = useState<FichierNeige | null>(null);
  const [erreur, setErreur] = useState('');
  const [nbVilles, setNbVilles] = useState(20);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    chargerNeige().then((r) => actif && setReponse(r), () => actif && setErreur('Mesures de neige momentanément indisponibles.'));
    return () => {
      actif = false;
    };
  }, []);

  const donnees = useMemo(() => (reponse ? neigeDeZone(reponse, (d) => selection.has(d)) : null), [reponse, selection]);
  const dessiner = useMemo(() => {
    if (!donnees?.bilan || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carteNeige(donnees.stations, donnees.villes, donnees.bilan), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [donnees, contours, terres, selection, boite, nbVilles]);
  const bilan = donnees?.bilan;
  const vide = donnees && !bilan ? 'Aucune station de cette zone ne mesure la neige au sol assez régulièrement. Choisissez une zone plus grande.' : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={bilan ? titreNeige(bilan) : ''}
      sous={SOUS_NEIGE}
      source={bilan ? sourceNeige(bilan) : ''}
      nom={`derniere neige ${niveau === 'france' ? 'france' : lieu}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={bilan ? texteNeige(bilan, lieu, donnees.villes.slice(0, 15)) : ''}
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
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville ou station</th><th className="p-2">Dernière neige au sol</th><th className="p-2">Dernière neige de 10 cm ou plus</th></tr></thead>
            <tbody>
              {donnees.villes.map((v) => (
                <tr key={v.id} className="border-t border-border">
                  <td className="p-2">{v.nom} ({v.dep}){v.alt >= 700 ? `, ${v.alt} m` : ''}</td>
                  <td className="p-2 font-semibold">{neigeEnClair(v)}</td>
                  <td className="p-2">{grosEnClair(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Neige au sol : au moins 1 cm mesuré à la station. L’épaisseur est la plus grande de cet épisode de neige. Les capteurs automatiques signalent parfois 1 cm sans qu’il ait neigé : un jour ne compte que s’il faisait assez froid, qu’il y a eu de quoi neiger, et qu’un observateur ou une
        station voisine confirme. Une station qui a trop de jours sans mesure, ou trop de faux signaux, n’est pas montrée : c’est pourquoi il manque des villes comme Montpellier ou La Rochelle. Mise à jour chaque matin, avec un à deux jours de décalage.
      </p>
    </AfficheFiche>
  );
}
