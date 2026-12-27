'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { joursEnClair } from '@/lib/carte-meteo/soleil-week-end';
import { ancienNumero, dansLaZone, type Troncon } from '@/lib/carte-meteo/vent-routes';
import { bilanEau, carteEau, ecrireMm, lieuxEau, niveauEau, pointsEau, quandEau, sourceEau, sousEau, texteEau, titreEau, type AquaplanagePrevu, type PointEau } from '@/lib/carte-meteo/aquaplanage';

interface Recu { prevue: AquaplanagePrevu; points: PointEau[] }
let routes: Promise<Troncon[]> | null = null;
/** Un jour ne se charge qu'une fois par page ; relu au bout de dix minutes. */
const recus = new Map<string, { a: number; p: Promise<Recu> }>();
export function chargerEau(jour: string): Promise<Recu> {
  const connu = recus.get(jour);
  if (connu && Date.now() - connu.a < 600_000) return connu.p;
  routes ??= lire<Troncon[]>('/autoroutes.json').catch((e) => {
    routes = null;
    throw e;
  });
  const p = Promise.all([routes, lire<AquaplanagePrevu>(`/api/aquaplanage/${jour ? `?jour=${jour}` : ''}`)]).then(([t, prevue]) => ({ prevue, points: pointsEau(t, prevue) }));
  recus.set(jour, { a: Date.now(), p });
  p.catch(() => recus.delete(jour));
  return p;
}
export function eauDeZone(r: Recu, dans: (dep: string) => boolean, france = false) {
  const points = r.points.filter(dansLaZone(dans, france));
  return { points, bilan: bilanEau(points) };
}

/** « Aquaplanage : où lever le pied ? » : pluie la plus forte et ses heures, tronçon par tronçon (JPG, MP4, GIF). */
export default function Aquaplanage({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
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
    chargerEau(jour).then((r) => actif && setRecu({ cle: jour, ...r }), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [jour]);

  const donnees = useMemo(() => {
    if (!recu) return null;
    const z = eauDeZone(recu, (d) => selection.has(d), niveau === 'france');
    return { ...z, lieux: lieuxEau(z.points, niveau === 'france' ? 0.5 : niveau === 'region' ? 0.2 : 0.06) };
  }, [recu, selection, niveau]);
  const bilan = donnees?.bilan;
  const dessiner = useMemo(() => {
    if (!donnees?.bilan || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carteEau(donnees.points, donnees.lieux, donnees.bilan), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [donnees, contours, terres, selection, boite, nbVilles]);
  const prevue = recu?.prevue;
  const vide = donnees && !bilan ? 'Aucune autoroute ni voie express dans cette zone. Choisissez une zone plus grande.' : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner && recu?.cle === jour}
      titre={bilan ? titreEau(bilan) : ''}
      sous={prevue ? sousEau(prevue, lieu) : ''}
      source={prevue ? sourceEau(prevue) + ancienNumero(donnees?.points ?? []) : ''}
      nom={prevue ? `aquaplanage ${niveau === 'france' ? 'france' : lieu} ${prevue.jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={prevue && bilan ? texteEau(prevue, bilan, lieu, donnees.lieux.slice(0, 12)) : ''}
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
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Route</th><th className="p-2">Vers</th><th className="p-2">Pluie la plus forte</th><th className="p-2">Quand</th><th className="p-2">Risque</th></tr></thead>
            <tbody>
              {donnees.lieux.map((p) => (
                <tr key={`${p.route}${p.lieu}`} className="border-t border-border">
                  <td className="p-2 font-semibold">{p.route}</td>
                  <td className="p-2">{p.lieu} ({p.dep})</td>
                  <td className="p-2 font-semibold">{p.mm < 0.2 ? 'sec' : `${ecrireMm(p.mm)} mm/h`}</td>
                  <td className="p-2">{quandEau(p) || '–'}</td>
                  <td className="p-2">{niveauEau(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Comment lire la carte : l’aquaplanage arrive quand le pneu n’évacue plus l’eau et flotte. Ce qui compte, c’est la force de la pluie, pas le total de la journée : 10 mm en une heure sont bien plus dangereux que 10 mm en dix heures. Pour chaque tronçon d’environ 4 km, la carte garde l’heure où il pleut
        le plus fort, et indique les heures de pluie soutenue. Le risque augmente avec la vitesse, les pneus usés, les ornières et les creux où l’eau stagne : la carte ne peut pas les connaître. Sous un orage, il peut pleuvoir bien plus fort pendant quelques minutes. À partir du troisième jour, la prévision est moins
        fine et peut lisser les averses. La neige n’est pas comptée. Les couleurs sont des repères de la carte, pas des seuils officiels. La Corse n’a pas d’autoroute. Dans les Pyrénées-Orientales, la carte suit aussi la D66 (l’ancienne N116, jusqu’à Bourg-Madame) et la D914 (jusqu’à Cerbère), sauf sur la carte de France. En montagne, la prévision est celle du village le plus proche : la route peut être plus froide sur un col.
      </p>
    </AfficheFiche>
  );
}
