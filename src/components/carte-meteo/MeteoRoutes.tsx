'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { bilanRoutes, carteRoutes, conditionEnClair, lieuxRoutes, PERIODES, pointsMeteoRoutes, sourceRoutes, sousRoutes, tendance, texteRoutes, titreRoutes, type Periode, type PointMeteoRoute, type RoutesPrevues } from '@/lib/carte-meteo/meteo-routes';
import { joursEnClair } from '@/lib/carte-meteo/soleil-week-end';
import { ancienNumero, dansLaZone, type Troncon } from '@/lib/carte-meteo/vent-routes';

interface Recu { prevues: RoutesPrevues; points: PointMeteoRoute[] }
let traces: Promise<Troncon[]> | null = null;
/** Une période ne se charge qu'une fois par page ; relue au bout de dix minutes. */
const recus = new Map<string, { a: number; p: Promise<Recu> }>();
export function chargerRoutes(jour: string, periode: Periode = 'journee', vacances = false): Promise<Recu> {
  const cle = `${jour}|${periode}|${vacances}`;
  const connu = recus.get(cle);
  if (connu && Date.now() - connu.a < 600_000) return connu.p;
  traces ??= lire<Troncon[]>('/autoroutes.json').catch((e) => {
    traces = null;
    throw e;
  });
  const p = Promise.all([traces, lire<RoutesPrevues>(`/api/meteo-routes/?periode=${periode}${jour ? `&jour=${jour}` : ''}${vacances ? '&vacances=1' : ''}`)]).then(([t, prevues]) => ({ prevues, points: pointsMeteoRoutes(t, prevues) }));
  recus.set(cle, { a: Date.now(), p });
  p.catch(() => recus.delete(cle));
  return p;
}
export const routesDeZone = (r: Recu, dans: (dep: string) => boolean, france = false) => {
  const points = r.points.filter(dansLaZone(dans, france));
  return { points, bilan: bilanRoutes(points) };
};

/** « Météo des routes » : verglas, neige, brouillard, vent de côté et forte pluie sur une seule carte (JPG, MP4, GIF). `vacances` : grands départs et retours seulement. */
export default function MeteoRoutes({ zone, logoId, miniature, vacances = false }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean; vacances?: boolean }) {
  const [jour, setJour] = useState('');
  const [periode, setPeriode] = useState<Periode>('journee');
  const [recu, setRecu] = useState<(Recu & { cle: string }) | null>(null);
  const [erreur, setErreur] = useState('');
  const [nbVilles, setNbVilles] = useState(15);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  const cle = `${jour}|${periode}`;
  useEffect(() => {
    let actif = true;
    setErreur('');
    chargerRoutes(jour, periode, vacances).then((r) => actif && setRecu({ cle: `${jour}|${periode}`, ...r }), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [jour, periode, vacances]);

  const donnees = useMemo(() => {
    if (!recu) return null;
    const z = routesDeZone(recu, (d) => selection.has(d), niveau === 'france');
    return { ...z, lieux: lieuxRoutes(z.points, niveau === 'france' ? 0.5 : niveau === 'region' ? 0.2 : 0.06) };
  }, [recu, selection, niveau]);
  const bilan = donnees?.bilan;
  const enTendance = !!recu && tendance(recu.prevues);
  const dessiner = useMemo(() => {
    if (!donnees?.bilan || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carteRoutes(donnees.points, donnees.lieux, donnees.bilan, enTendance ? 'TENDANCE' : 'ROUTES'), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [donnees, contours, terres, selection, boite, nbVilles, enTendance]);
  const prevues = recu?.prevues;
  const vide = donnees && !bilan ? 'Aucune autoroute ni voie express dans cette zone. Choisissez une zone plus grande.' : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner && recu?.cle === cle}
      titre={bilan ? titreRoutes(bilan, prevues?.vacances) : ''}
      sous={prevues ? sousRoutes(prevues, lieu) : ''}
      source={prevues ? sourceRoutes(prevues) + ancienNumero(donnees?.points ?? []) : ''}
      nom={prevues ? `${vacances ? 'vacances routes' : 'meteo des routes'} ${niveau === 'france' ? 'france' : lieu} ${prevues.jour} ${prevues.periode}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={prevues && bilan ? texteRoutes(prevues, bilan, lieu, donnees.lieux.slice(0, 12)) : ''}
      reglages={prevues && <>
        <div role="group" aria-label="Jour" className="flex w-full flex-wrap gap-1.5">
          {prevues.jours.map((j) => <button key={j} type="button" className={boutonFiche(prevues.jour === j)} aria-pressed={prevues.jour === j} onClick={() => setJour(j)}>{joursEnClair([j])}</button>)}
        </div>
        <div role="group" aria-label="Moment de la journée" className="flex w-full flex-wrap gap-1.5">
          {PERIODES.filter(([p]) => prevues.periodes.includes(p)).map(([p, nom]) => <button key={p} type="button" className={boutonFiche(prevues.periode === p)} aria-pressed={prevues.periode === p} onClick={() => setPeriode(p)}>{nom}</button>)}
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
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Route</th><th className="p-2">Vers</th><th className="p-2">Ce qui est prévu</th></tr></thead>
            <tbody>
              {donnees.lieux.map((p) => (
                <tr key={`${p.route}${p.lieu}`} className="border-t border-border">
                  <td className="p-2 font-semibold">{p.route}</td>
                  <td className="p-2">{p.lieu} ({p.dep})</td>
                  <td className="p-2">{conditionEnClair(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {vacances && (
        <p className="max-w-3xl text-sm text-muted">
          Quand la carte paraît : dès sept jours avant un grand départ ou un grand retour (samedis, dimanches et veilles de rentrée du calendrier scolaire officiel, hors Corse). Jusqu’à quatre jours, la prévision est celle de Météo-France ; au-delà, celle du Centre européen,
          marquée « Tendance » : elle donne une valeur toutes les trois à six heures, donc une averse brève ou un verglas très local peuvent lui échapper. Le verglas n’y est annoncé que si le gel est net. La carte parle de la météo, pas du trafic : pour les bouchons, voir Bison Futé.
        </p>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Comment lire la carte : chaque tronçon d’environ 4 km prend la couleur du danger le plus gênant prévu dans la période, à son heure la plus défavorable. Le jaune veut dire « prudence », les autres couleurs un vrai risque : verglas au moins modéré, 0,5 cm de neige ou plus en une heure par 1°C ou moins, moins de 500 m de visibilité, 65 km/h ou plus
        de vent de côté, 4 mm de pluie ou plus en une heure. Ce sont des repères de la carte, pas des seuils officiels. Le verglas est estimé : la température de la chaussée n’est pas mesurée. Le brouillard vient du modèle européen HARMONIE, qui s’arrête à deux jours et demi : au-delà, il n’est pas compté. La carte ne montre ni les bouchons ni les travaux. La Corse n’a pas d’autoroute. Dans les Pyrénées-Orientales, la carte suit aussi la D66 (l’ancienne N116, jusqu’à Bourg-Madame) et la D914 (jusqu’à Cerbère), sauf sur la carte de France. En montagne, la prévision est celle du village le plus proche : la route peut être plus froide sur un col.
      </p>
    </AfficheFiche>
  );
}
