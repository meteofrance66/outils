'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { carteRisque, jourLong, niveauRisque, risqueDeZone, sourceRisque, sousRisque, sousRisqueZone, texteRisque, titreRisque, villesRisque, type FichierRisque, type VilleGps } from '@/lib/carte-meteo/risque-tempete';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

const REPERES = VILLES_REPERES.map((v) => v[0]);
interface Recu { fichier: FichierRisque; gps: VilleGps[] }
let recu: { a: number; p: Promise<Recu> } | null = null;
/** Chargé une fois par page ; relu au bout de vingt minutes. */
export function chargerRisque(): Promise<Recu> {
  if (recu && Date.now() - recu.a < 1_200_000) return recu.p;
  const p = Promise.all([lire<FichierRisque>('/api/risque-tempete/'), lire<VilleGps[]>('/villes-gps.json')]).then(([fichier, gps]) => ({ fichier, gps }));
  recu = { a: Date.now(), p };
  p.catch(() => (recu = null));
  return p;
}

/** « Risque de tempête sur 3, 5, 7 et 10 jours » : part des simulations où la rafale atteint le seuil (JPG, MP4, GIF). */
export default function RisqueTempete({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [donnees, setDonnees] = useState<Recu | null>(null);
  const [erreur, setErreur] = useState('');
  const [jours, setJours] = useState(3);
  const [seuil, setSeuil] = useState(100);
  const [nbVilles, setNbVilles] = useState(15);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau, dansZone, nomZone } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    chargerRisque().then((r) => actif && setDonnees(r), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);

  const r = useMemo(() => (donnees && dansZone ? risqueDeZone(donnees.fichier, donnees.gps, jours, seuil, niveau === 'france' ? null : selection, dansZone) : null), [donnees, jours, seuil, niveau, selection, dansZone]);
  const villes = useMemo(() => (r ? villesRisque(r, REPERES) : []), [r]);
  const dessiner = useMemo(() => {
    if (!r || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carteRisque(r, villes), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [r, villes, contours, terres, selection, boite, nbVilles]);
  const b = r?.bilan;
  const lignes = useMemo(() => [...villes.slice(0, 40)].sort((x, y) => y.risque - x.risque || y.mediane - x.mediane), [villes]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={b ? titreRisque(b) : ''}
      sous={b ? (niveau === 'france' ? sousRisque(b, lieu) : sousRisqueZone(b, nomZone)) : ''}
      source={donnees ? sourceRisque(donnees.fichier) : ''}
      nom={b ? `risque tempete ${jours} jours ${niveau === 'france' ? 'france' : lieu} ${b.du}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={b ? texteRisque(b, lieu, villes.slice(0, 12)) : ''}
      reglages={donnees && <>
        <div role="group" aria-label="Période" className="flex w-full flex-wrap gap-1.5">
          {[3, 5, 7, 10].map((n) => <button key={n} type="button" className={boutonFiche(jours === n)} aria-pressed={jours === n} onClick={() => setJours(n)}>{n} jours</button>)}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Rafales d’au moins</span>
          <select className={champFiche} value={seuil} onChange={(e) => setSeuil(Number(e.target.value))}>
            <option value={80}>80 km/h (coup de vent)</option>
            <option value={100}>100 km/h (tempête)</option>
            <option value={120}>120 km/h (forte tempête)</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Villes sur la carte</span>
          <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} villes</option>)}
          </select>
        </label>
      </>}
    >
      {r && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville</th><th className="p-2">Risque</th><th className="p-2">Rafale la plus probable</th><th className="p-2">Une chance sur dix de dépasser</th><th className="p-2">Jour le plus exposé</th></tr></thead>
            <tbody>
              {lignes.map((v) => (
                <tr key={`${v.dep}${v.nom}`} className="border-t border-border">
                  <td className="p-2 font-semibold">{v.nom} ({v.dep})</td>
                  <td className="p-2">{v.risque < 2 ? 'moins de 2 %' : `${v.risque} %`} ({niveauRisque(v.risque)})</td>
                  <td className="p-2 font-semibold">{v.mediane} km/h</td>
                  <td className="p-2">{v.haute} km/h</td>
                  <td className="p-2">{v.jour ? jourLong(v.jour) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Comment lire la carte : le Centre européen calcule 50 fois la météo des prochains jours, avec de petites différences au départ. Si 15 calculs sur 50 donnent au moins une rafale de 100 km/h sur la période, le risque est de 30 %. Sous chaque pourcentage, les km/h indiquent la rafale la plus forte dans le calcul
        du milieu : la moitié des calculs donnent plus, l’autre moitié moins. Le risque augmente avec la durée, car il y a plus de jours où une tempête peut passer. Au-delà de cinq jours, c’est une tendance. Les caps, les crêtes et les couloirs de tramontane ou de mistral peuvent connaître des rafales plus fortes que la
        carte. Les rafales d’orage ne sont pas toutes prévues. Les couleurs sont des repères de la carte, pas les niveaux de la vigilance.
      </p>
    </AfficheFiche>
  );
}
