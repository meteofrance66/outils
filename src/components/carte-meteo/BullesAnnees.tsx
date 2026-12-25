'use client';

import { useCallback, useEffect, useState } from 'react';
import AfficheFiche, { champFiche, type Dessin } from './AfficheFiche';
import { lire, useStationVille } from './ChoixStation';
import { sourceBulles, sousTitreBulles, texteBulles, titreBulles, type BullesAnnees as Bulles } from '@/lib/carte-meteo/bulles-annees';
import { dessinerBulles } from '@/lib/carte-meteo/bulles-annees-dessin';
import { degres, milliers, villeDe } from '@/lib/carte-meteo/fiche-climat';

interface Props {
  logoId: string;
  /** Départements de la zone choisie au-dessus (Studio Presse) ; nul : la France, avec Perpignan d'abord. */
  departements?: ReadonlySet<string> | null;
  miniature?: boolean;
}

/** « Une bulle par année » : la température et la pluie de toutes les années d'une ville sur un même graphique (JPG, MP4, GIF). */
export default function BullesAnnees({ logoId, departements = null, miniature }: Props) {
  const { id, erreur: erreurStations, reglages } = useStationVille(departements);
  /** Nulle : la dernière. */
  const [annee, setAnnee] = useState<number | null>(null);
  const [recu, setRecu] = useState<{ cle: string; bulles: Bulles } | null>(null);
  const [erreur, setErreur] = useState('');
  const cle = `station=${id}${annee ? `&annee=${annee}` : ''}`;

  // Autre station : elle n'a pas forcément l'année choisie.
  useEffect(() => setAnnee(null), [id]);
  useEffect(() => {
    if (!id) return;
    let actif = true;
    setErreur('');
    lire<{ bulles: Bulles }>(`/api/bulles-annees/?${cle}`).then((j) => actif && setRecu({ cle, bulles: j.bulles }), (e: Error) => {
      if (!actif) return;
      setRecu(null);
      setErreur(e.message);
    });
    return () => {
      actif = false;
    };
  }, [id, cle]);

  const b = recu?.bulles ?? null;
  const dessiner = useCallback<Dessin>((ctx, mise, hab, textes, ratio, t) => {
    // L'année choisie est retrouvée parmi les bulles : le dessin la compare à elles.
    dessinerBulles(ctx, { ...b!, ici: b!.points.find((p) => p.annee === b!.annee)! }, mise, hab, textes, ratio, t);
  }, [b]);
  const cellule = 'py-1.5 pr-3';

  return (
    <AfficheFiche
      dessiner={b && dessiner}
      aJour={recu?.cle === cle}
      titre={b ? titreBulles(b) : ''}
      sous={b ? sousTitreBulles(b) : ''}
      source={b ? sourceBulles(b) : ''}
      nom={b ? `une bulle par annee ${b.nom} ${b.annee}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || erreurStations}
      texte={b ? texteBulles(b) : ''}
      reglages={<>
        {reglages}
        {b && b.id === id && (
          <label className="text-sm font-medium">
            <span className="mb-1 block">Année mise en avant</span>
            <select className={champFiche} value={annee ?? b.annee} onChange={(e) => setAnnee(Number(e.target.value))}>
              {b.annees.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
        )}
      </>}
    >
      {b && (
        <div className="grid gap-6 md:grid-cols-2">
          {([['Les années les plus chaudes', (x, y) => y.t - x.t], ['Les années les plus sèches', (x, y) => x.mm - y.mm]] as [string, (x: Bulles['ici'], y: Bulles['ici']) => number][]).map(([nom, ordre]) => (
            <table key={nom} className="w-full self-start text-sm tabular-nums">
              <caption className="mb-2 text-left text-lg font-bold">{nom} à {villeDe(b)}</caption>
              <thead>
                <tr className="border-b border-border text-left">{['Année', 'Température', 'Pluie'].map((x) => <th key={x} className={cellule}>{x}</th>)}</tr>
              </thead>
              <tbody>
                {[...b.points].sort(ordre).slice(0, 10).map((p) => (
                  <tr key={p.annee} className={`border-b border-border ${p.annee === b.annee ? 'font-bold text-[#e00020]' : ''}`}>
                    <td className={cellule}>{p.annee}</td>
                    <td className={cellule}>{degres(p.t)}</td>
                    <td className={cellule}>{milliers(p.mm)} mm</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Chaque bulle est une année : plus elle est à droite, plus l’année a été chaude ; plus elle est haute, plus il a plu. Les pointillés montrent la normale, moyenne de 1991 à 2020. Tant que l’année n’est pas finie, toutes les années sont arrêtées à la même date. Une année à laquelle il manque plus de 3 % des jours
        est laissée de côté. Ce sont les mesures brutes de la station : si elle a été déplacée ou si son matériel a changé, les années anciennes ne sont pas exactement comparables.
      </p>
    </AfficheFiche>
  );
}
