'use client';

import { useCallback, useEffect, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche, type Dessin } from './AfficheFiche';
import { lire, useStationVille } from './ChoixStation';
import { ecartPourCent, PERIODES_SOLAIRE, signe, sourceSolaire, sousTitreSolaire, texteSolaire, titreSolaire, type PeriodeSolaire, type Solaire } from '@/lib/carte-meteo/energie-solaire';
import { dessinerSolaire } from '@/lib/carte-meteo/energie-solaire-dessin';
import { milliers, villeDe } from '@/lib/carte-meteo/fiche-climat';
import { total, totalNormal } from '@/lib/carte-meteo/pluie-manque';
import equipees from '@/lib/carte-meteo/rayonnement-stations.json';

const STATIONS: ReadonlySet<string> = new Set(Object.keys(equipees));

interface Props {
  logoId: string;
  /** Départements de la zone choisie au-dessus (Studio Presse) ; nul : la France, avec Perpignan d'abord. */
  departements?: ReadonlySet<string> | null;
  miniature?: boolean;
}

/** « Énergie solaire » : l'énergie du soleil reçue au sol dans une ville, mois par mois, comparée à la moyenne (JPG, MP4, GIF). */
export default function EnergieSolaire({ logoId, departements = null, miniature }: Props) {
  const { id, erreur: erreurStations, reglages } = useStationVille(departements, STATIONS);
  const [periode, setPeriode] = useState<PeriodeSolaire>('janv');
  /** Nulle : la dernière. */
  const [annee, setAnnee] = useState<number | null>(null);
  const [recu, setRecu] = useState<{ cle: string; solaire: Solaire } | null>(null);
  const [erreur, setErreur] = useState('');
  const cle = `station=${id}&periode=${periode}${annee ? `&annee=${annee}` : ''}`;

  // Autre station : elle n'a pas forcément l'année choisie.
  useEffect(() => setAnnee(null), [id]);
  useEffect(() => {
    if (!id) {
      setRecu(null);
      return;
    }
    let actif = true;
    setErreur('');
    lire<{ solaire: Solaire }>(`/api/energie-solaire/?${cle}`).then((j) => actif && setRecu({ cle, solaire: j.solaire }), (e: Error) => {
      if (!actif) return;
      setRecu(null);
      setErreur(e.message);
    });
    return () => {
      actif = false;
    };
  }, [id, cle]);

  const s = recu?.solaire ?? null;
  const dessiner = useCallback<Dessin>((ctx, mise, hab, textes, ratio, t) => dessinerSolaire(ctx, s!, mise, hab, textes, ratio, t), [s]);
  const cellule = 'py-1.5 pr-3';

  return (
    <AfficheFiche
      dessiner={s && dessiner}
      aJour={recu?.cle === cle}
      titre={s ? titreSolaire(s) : ''}
      sous={s ? sousTitreSolaire(s) : ''}
      source={s ? sourceSolaire(s) : ''}
      nom={s ? `energie solaire ${s.nom} ${s.du} ${s.au}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || erreurStations}
      texte={s ? texteSolaire(s) : ''}
      reglages={<>
        {reglages}
        <div role="group" aria-label="Période" className="flex w-full flex-wrap gap-1.5">
          {PERIODES_SOLAIRE.map((p) => (
            <button key={p.id} type="button" className={boutonFiche(periode === p.id)} aria-pressed={periode === p.id} onClick={() => { setPeriode(p.id); setAnnee(null); }}>{p.nom}</button>
          ))}
        </div>
        {s && s.id === id && s.periode === periode && s.annees.length > 1 && (
          <label className="text-sm font-medium">
            <span className="mb-1 block">Année</span>
            <select className={champFiche} value={s.annee ?? ''} onChange={(e) => setAnnee(Number(e.target.value))}>
              {s.annees.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
        )}
      </>}
    >
      {s && (
        <div className="grid gap-6 md:grid-cols-2">
          <table className="w-full self-start text-sm tabular-nums">
            <caption className="mb-2 text-left text-lg font-bold">{villeDe(s)}, mois par mois</caption>
            <thead>
              <tr className="border-b border-border text-left">{['Mois', 'kWh par m²', 'Moyenne', 'Écart'].map((x) => <th key={x} className={cellule}>{x}</th>)}</tr>
            </thead>
            <tbody>
              {[...s.mois, { mois: 'Total', mm: total(s), normale: totalNormal(s) }].map((x) => (
                <tr key={x.mois} className={`border-b border-border ${x.mois === 'Total' ? 'font-bold' : ''}`}>
                  <th scope="row" className={`${cellule} text-left font-semibold first-letter:uppercase`}>{x.mois}</th>
                  <td className={cellule}>{milliers(x.mm)}</td>
                  <td className={cellule}>{milliers(x.normale)}</td>
                  <td className={cellule}>{signe(ecartPourCent(x.mm, x.normale))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <table className="w-full self-start text-sm tabular-nums">
            <caption className="mb-2 text-left text-lg font-bold">Les plus fortes, aux mêmes dates</caption>
            <thead>
              <tr className="border-b border-border text-left">{['Rang', 'Année', 'kWh par m²'].map((x) => <th key={x} className={cellule}>{x}</th>)}</tr>
            </thead>
            <tbody>
              {s.hauts.map((x, i) => (
                <tr key={x.nom} className={`border-b border-border ${x.mm === total(s) && s.rang?.mouilles === i + 1 ? 'font-bold text-[#e00020]' : ''}`}>
                  <td className={cellule}>{i + 1}</td>
                  <td className={cellule}>{x.nom}</td>
                  <td className={cellule}>{milliers(x.mm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        C’est l’énergie mesurée par le capteur de la station, sur une surface à plat. Un panneau solaire en transforme environ un cinquième en électricité ; un panneau incliné vers le sud en reçoit un peu plus, surtout en hiver. Seules les stations équipées depuis assez longtemps sont proposées. Protection contre les fausses
        valeurs : les journées impossibles et les années très éloignées de celles des autres stations sont écartées. Un jour sans mesure est remplacé par la moyenne de sa date, et une année à laquelle il en manque plus d’un sur dix est laissée de côté.
      </p>
    </AfficheFiche>
  );
}
