'use client';

import { useCallback, useEffect, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche, type Dessin } from './AfficheFiche';
import { lire, useStationVille } from './ChoixStation';
import { ecartTexte, MODES_ENERGIE, sourceEnergie, sousTitreEnergie, texteEnergie, titreEnergie, type Energie, type ModeEnergie } from '@/lib/carte-meteo/chauffage';
import { milliers, villeDe } from '@/lib/carte-meteo/fiche-climat';
import { total, totalNormal } from '@/lib/carte-meteo/pluie-manque';
import { dessinerEnergie } from '@/lib/carte-meteo/pluie-manque-dessin';

interface Props {
  logoId: string;
  /** Départements de la zone choisie au-dessus (Studio Presse) ; nul : la France, avec Perpignan d'abord. */
  departements?: ReadonlySet<string> | null;
  miniature?: boolean;
}

/** « Chauffage et climatisation » : le besoin d'une ville depuis le début de la saison, comparé à la normale et à toutes les années (JPG, MP4, GIF). */
export default function ChauffageVille({ logoId, departements = null, miniature }: Props) {
  const { id, erreur: erreurStations, reglages } = useStationVille(departements);
  const [mode, setMode] = useState<ModeEnergie>('chauffage');
  /** Année du début ; nulle : la dernière. */
  const [annee, setAnnee] = useState<number | null>(null);
  const [recu, setRecu] = useState<{ cle: string; energie: Energie } | null>(null);
  const [erreur, setErreur] = useState('');
  const cle = `station=${id}&mode=${mode}${annee ? `&annee=${annee}` : ''}`;

  // Autre station : elle n'a pas forcément l'année choisie.
  useEffect(() => setAnnee(null), [id]);
  useEffect(() => {
    if (!id) return;
    let actif = true;
    setErreur('');
    lire<{ energie: Energie }>(`/api/chauffage/?${cle}`).then((j) => actif && setRecu({ cle, energie: j.energie }), (e: Error) => {
      if (!actif) return;
      setRecu(null);
      setErreur(e.message);
    });
    return () => {
      actif = false;
    };
  }, [id, cle]);

  const e = recu?.energie ?? null;
  const dessiner = useCallback<Dessin>((ctx, mise, hab, textes, ratio, t) => dessinerEnergie(ctx, e!, mise, hab, textes, ratio, t), [e]);
  const cellule = 'py-1.5 pr-3';

  return (
    <AfficheFiche
      dessiner={e && dessiner}
      aJour={recu?.cle === cle}
      titre={e ? titreEnergie(e) : ''}
      sous={e ? sousTitreEnergie(e) : ''}
      source={e ? sourceEnergie(e) : ''}
      nom={e ? `${e.mode} ${e.nom} ${e.annee}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || erreurStations}
      texte={e ? texteEnergie(e) : ''}
      reglages={<>
        {reglages}
        <div role="group" aria-label="Chauffage ou climatisation" className="flex w-full flex-wrap gap-1.5">
          {MODES_ENERGIE.map((m) => (
            <button key={m.id} type="button" className={boutonFiche(mode === m.id)} aria-pressed={mode === m.id} onClick={() => { setMode(m.id); setAnnee(null); }}>{m.nom}</button>
          ))}
        </div>
        {e && e.id === id && e.mode === mode && (
          <label className="text-sm font-medium">
            <span className="mb-1 block">{mode === 'chauffage' ? 'Saison' : 'Année'}</span>
            <select className={champFiche} value={e.annee ?? ''} onChange={(x) => setAnnee(Number(x.target.value))}>
              {e.annees.map((a) => <option key={a} value={a}>{mode === 'chauffage' ? `${a}-${a + 1}` : a}</option>)}
            </select>
          </label>
        )}
      </>}
    >
      {e && (
        <div className="grid gap-6 md:grid-cols-2">
          <table className="w-full self-start text-sm tabular-nums">
            <caption className="mb-2 text-left text-lg font-bold">{villeDe(e)}, mois par mois</caption>
            <thead>
              <tr className="border-b border-border text-left">{['Mois', 'Degrés additionnés', 'Normale'].map((x) => <th key={x} className={cellule}>{x}</th>)}</tr>
            </thead>
            <tbody>
              {[...e.mois, { mois: 'Total', mm: total(e), normale: totalNormal(e) }].map((x) => (
                <tr key={x.mois} className={`border-b border-border ${x.mois === 'Total' ? 'font-bold' : ''}`}>
                  <th scope="row" className={`${cellule} text-left font-semibold first-letter:uppercase`}>{x.mois}</th>
                  <td className={cellule}>{milliers(x.mm)}°</td>
                  <td className={cellule}>{milliers(x.normale)}°</td>
                </tr>
              ))}
            </tbody>
          </table>
          {([['Les besoins les plus faibles', e.classement], ['Les besoins les plus forts', e.hauts]] as const).slice(mode === 'chauffage' ? 0 : 1, mode === 'chauffage' ? 1 : 2).map(([nom, l]) => (
            <table key={nom} className="w-full self-start text-sm tabular-nums">
              <caption className="mb-2 text-left text-lg font-bold">{nom}, aux mêmes dates</caption>
              <thead>
                <tr className="border-b border-border text-left">{['Rang', 'Année', 'Par rapport à la normale'].map((x) => <th key={x} className={cellule}>{x}</th>)}</tr>
              </thead>
              <tbody>
                {l.map((x, i) => (
                  <tr key={x.nom} className={`border-b border-border ${x.mm === total(e) && (mode === 'chauffage' ? e.rang?.secs : e.rang?.mouilles) === i + 1 ? 'font-bold text-[#e00020]' : ''}`}>
                    <td className={cellule}>{i + 1}</td>
                    <td className={cellule}>{x.nom}</td>
                    <td className={cellule}>{ecartTexte(e, x.mm)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        C’est le calcul des « degrés-jours », celui des professionnels du chauffage : chaque jour, on compte les degrés qui manquent à la température moyenne pour atteindre 18°C (chauffage), ou ceux qui dépassent 21°C (climatisation). Un jour est compté à chauffer ou à climatiser à partir d’un
        degré. Ce chiffre mesure l’effet de la météo : la consommation et la facture dépendent aussi du logement, des réglages et du prix de l’énergie.
      </p>
    </AfficheFiche>
  );
}
