'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import { chargerCommunes } from './ChoixVilles';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { joursEnClair } from '@/lib/carte-meteo/soleil-week-end';
import { bilanLimite, carteLimite, ciel, lieuxLimite, sourceLimite, sousLimite, texteLimite, titreLimite, type LimitePrevue } from '@/lib/carte-meteo/pluie-neige';
import { villesCiel } from '@/lib/carte-meteo/ciel-gris';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

interface Recu { prevue: LimitePrevue; altitudes: ReadonlyMap<string, number> }
/** Un jour ne se charge qu'une fois par page ; relu au bout de dix minutes. */
const recus = new Map<string, { a: number; p: Promise<Recu> }>();
export function chargerLimite(jour: string): Promise<Recu> {
  const connu = recus.get(jour);
  if (connu && Date.now() - connu.a < 600_000) return connu.p;
  const p = Promise.all([lire<LimitePrevue>(`/api/pluie-neige/${jour ? `?jour=${jour}` : ''}`), chargerCommunes()]).then(([prevue, c]) => ({ prevue, altitudes: new Map(Object.entries(c).flatMap(([dep, l]) => l.map((v): [string, number] => [`${dep}|${v[0]}`, v[3]]))) }));
  recus.set(jour, { a: Date.now(), p });
  p.catch(() => recus.delete(jour));
  return p;
}
export function limiteDeZone(r: Recu, dans: (dep: string) => boolean, france: boolean, lieu: string) {
  const points = r.prevue.points.filter((p) => dans(p.dep));
  const lieux = lieuxLimite(points, villesCiel(points, VILLES_REPERES, r.altitudes), france);
  return { points, lieux, bilan: bilanLimite(points, lieux, lieu) };
}

/** « Limite pluie-neige » : altitude à partir de laquelle il neige, massif par massif (JPG, MP4, GIF). */
export default function PluieNeige({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [jour, setJour] = useState('');
  const [recu, setRecu] = useState<(Recu & { cle: string }) | null>(null);
  const [erreur, setErreur] = useState('');
  const [nbVilles, setNbVilles] = useState(15);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    setErreur('');
    chargerLimite(jour).then((r) => actif && setRecu({ cle: jour, ...r }), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [jour]);

  const donnees = useMemo(() => {
    if (!recu) return null;
    return limiteDeZone(recu, (d) => selection.has(d), niveau === 'france', lieu);
  }, [recu, selection, niveau, lieu]);
  const bilan = donnees?.bilan;
  const dessiner = useMemo(() => {
    if (!donnees?.bilan || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carteLimite(donnees.points, donnees.lieux, donnees.bilan), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [donnees, contours, terres, selection, boite, nbVilles]);
  const prevue = recu?.prevue;
  const vide = donnees && !bilan ? 'Pas de prévision dans cette zone. Choisissez une zone plus grande.' : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner && recu?.cle === jour}
      titre={bilan ? titreLimite(bilan) : ''}
      sous={prevue ? sousLimite(prevue, lieu) : ''}
      source={prevue ? sourceLimite(prevue) : ''}
      nom={prevue ? `limite pluie neige ${niveau === 'france' ? 'france' : lieu} ${prevue.jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={prevue && bilan ? texteLimite(prevue, bilan, lieu, donnees.lieux.slice(0, nbVilles)) : ''}
      reglages={prevue && <>
        <div role="group" aria-label="Jour" className="flex w-full flex-wrap gap-1.5">
          {prevue.jours.map((j) => <button key={j} type="button" className={boutonFiche(prevue.jour === j)} aria-pressed={prevue.jour === j} onClick={() => setJour(j)}>{joursEnClair([j])}</button>)}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Lieux sur la carte</span>
          <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} lieux</option>)}
          </select>
        </label>
      </>}
    >
      {bilan && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Lieu</th><th className="p-2">Limite pluie-neige</th></tr></thead>
            <tbody>
              {donnees.lieux.slice(0, 40).map((l) => (
                <tr key={`${l.nom}${l.lat}`} className="border-t border-border">
                  <td className="p-2">{l.nom}{l.alt >= 700 ? `, ${l.alt} m` : ''}</td>
                  <td className="p-2 font-semibold">{ciel(l)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Comment lire la carte : au-dessus de la limite, il neige ; en dessous, il pleut. « 900 m ou plus haut » veut dire que la neige tombe à partir de 900 m d’altitude, au moment le plus froid de la journée parmi les heures arrosées. La neige fond en tombant sous l’altitude du 0°C, mais il lui faut environ
        300 m pour devenir de la pluie : c’est la règle utilisée ici, sauf si ARPEGE prévoit déjà de la neige plus bas. Quand il neige fort, ou dans une vallée fermée, la limite peut descendre de 200 à 300 m de plus. Pour un massif, le chiffre est la valeur du milieu de ses communes en altitude. En gris : ni pluie ni neige prévue. La carte ne dit pas si la neige tiendra au sol.
      </p>
    </AfficheFiche>
  );
}
