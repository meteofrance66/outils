'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { bilanDuree, carteDuree, duree, hiverEnClair, periodeEnClair, sourceDuree, sousDuree, stationDuree, texteDuree, titreDuree, type FichierDuree, type SaisonDuree } from '@/lib/carte-meteo/duree-saisons';
import { villesDesReperes } from '@/lib/carte-meteo/premier-40';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

let promesse: Promise<FichierDuree> | null = null;
export const chargerDuree = () =>
  (promesse ??= lire<FichierDuree>('/duree-saisons.json').catch((e) => {
    promesse = null;
    throw e;
  }));
/** Stations d'une zone, villes à écrire et chiffres clés. */
export function dureeDeZone(f: FichierDuree, dans: (dep: string) => boolean) {
  const stations = f.stations.map(stationDuree).filter((s) => dans(s.dep));
  const villes = villesDesReperes(stations, VILLES_REPERES, (a, b) => a.alt - b.alt);
  return { stations, villes, bilan: bilanDuree(stations, villes, f.fin) };
}

/** « La durée des étés et des hivers » : jours d'été gagnés et jours d'hiver perdus depuis 1961-1990, station par station (JPG, MP4, GIF). */
export default function DureeSaisons({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [fichier, setFichier] = useState<FichierDuree | null>(null);
  const [erreur, setErreur] = useState('');
  const [saison, setSaison] = useState<SaisonDuree>('ete');
  const [nbVilles, setNbVilles] = useState(20);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    chargerDuree().then((f) => actif && setFichier(f), () => actif && setErreur('Durées des saisons momentanément indisponibles.'));
    return () => {
      actif = false;
    };
  }, []);

  const donnees = useMemo(() => (fichier ? dureeDeZone(fichier, (d) => selection.has(d)) : null), [fichier, selection]);
  const dessiner = useMemo(() => {
    if (!donnees?.bilan || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carteDuree(donnees.stations, donnees.villes, donnees.bilan, saison), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [donnees, contours, terres, selection, boite, nbVilles, saison]);
  const bilan = donnees?.bilan;
  const vide = donnees && !bilan ? 'Aucune station de cette zone n’est suivie depuis les années 1960. Choisissez une zone plus grande.' : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={bilan ? titreDuree(bilan, saison) : ''}
      sous={sousDuree(saison)}
      source={bilan ? sourceDuree(bilan) : ''}
      nom={`duree ${saison === 'ete' ? 'ete' : 'hiver'} ${niveau === 'france' ? 'france' : lieu}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={bilan ? texteDuree(bilan, lieu, donnees.villes.slice(0, 15)) : ''}
      reglages={
        <>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Saison</span>
          <select className={champFiche} value={saison} onChange={(e) => setSaison(e.target.value as SaisonDuree)}>
            <option value="ete">Été : jours gagnés</option>
            <option value="hiver">Hiver : jours perdus</option>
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
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville ou station</th><th className="p-2">Été aujourd’hui</th><th className="p-2">Été en 1961-1990</th><th className="p-2">Hiver aujourd’hui</th></tr></thead>
            <tbody>
              {donnees.villes.map((v) => (
                <tr key={v.id} className="border-t border-border">
                  <td className="p-2">{v.nom} ({v.dep}){v.station !== v.nom ? `, station ${v.station}` : ''}{v.alt >= 700 ? `, ${v.alt} m` : ''}</td>
                  <td className="p-2"><strong>{duree(v.ete)} jours</strong>, {periodeEnClair(v.ete)}</td>
                  <td className="p-2">{duree(v.eteAvant)} jours, {periodeEnClair(v.eteAvant)}</td>
                  <td className="p-2"><strong>{hiverEnClair(v)}</strong>, contre {duree(v.hiverAvant)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Il ne s’agit pas des dates du calendrier, mais de la température. On prend les trois mois les plus chauds des années 1961 à 1990 : c’est l’été d’autrefois. Puis on compte combien de jours de l’année sont aussi chauds aujourd’hui, en moyenne sur les 30 dernières années.
        Même calcul pour l’hiver, avec les trois mois les plus froids. Près de la mer, le froid varie peu d’un mois à l’autre : quelques dixièmes de degré suffisent à raccourcir beaucoup l’hiver. Une station est écartée si elle s’est réchauffée bien plus, ou bien moins, que ses voisines
        (déplacement, ville qui grandit). Pour Lyon et Toulon, la carte utilise donc une autre station, à moins de 25 km : son nom est dans le tableau.
      </p>
    </AfficheFiche>
  );
}
