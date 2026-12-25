'use client';

import { useCallback, useEffect, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche, type Dessin } from './AfficheFiche';
import { lire, useStationVille } from './ChoixStation';
import { milliers, villeDe } from '@/lib/carte-meteo/fiche-climat';
import { PERIODES_PLUIE, sourceManque, sousTitreManque, texteManque, titreManque, total, totalNormal, type ManquePluie, type PeriodePluie } from '@/lib/carte-meteo/pluie-manque';
import { dessinerManque } from '@/lib/carte-meteo/pluie-manque-dessin';

interface Props {
  logoId: string;
  /** Départements de la zone choisie au-dessus (Studio Presse) ; nul : la France, avec Perpignan d'abord. */
  departements?: ReadonlySet<string> | null;
  /** Miniature du Studio Presse : l'affiche seule. */
  miniature?: boolean;
}
const ecart = (v: number) => `${Math.round(v) > 0 ? '+' : Math.round(v) < 0 ? '−' : ''}${milliers(Math.abs(v))} mm`;

/** Manque de pluie d'une ville : la pluie tombée jour après jour, la normale, l'écart et le rang parmi toutes les années (JPG, MP4, GIF). */
export default function ManquePluieVille({ logoId, departements = null, miniature }: Props) {
  const { id, erreur: erreurStations, reglages } = useStationVille(departements);
  const [periode, setPeriode] = useState<PeriodePluie>('sept');
  /** Année du début ; nulle : la dernière. */
  const [annee, setAnnee] = useState<number | null>(null);
  const [recu, setRecu] = useState<{ cle: string; manque: ManquePluie } | null>(null);
  const [erreur, setErreur] = useState('');
  const cle = `station=${id}&periode=${periode}${annee ? `&annee=${annee}` : ''}`;

  useEffect(() => {
    if (!id) return;
    let actif = true;
    setErreur('');
    lire<{ manque: ManquePluie }>(`/api/pluie-manque/?${cle}`).then((j) => actif && setRecu({ cle, manque: j.manque }), (e: Error) => {
      if (!actif) return;
      setRecu(null);
      setErreur(e.message);
    });
    return () => {
      actif = false;
    };
  }, [id, cle]);

  const m = recu?.manque ?? null;
  const dessiner = useCallback<Dessin>((ctx, mise, hab, textes, ratio, t) => dessinerManque(ctx, m!, mise, hab, textes, ratio, t), [m]);

  return (
    <AfficheFiche
      dessiner={m && dessiner}
      aJour={recu?.cle === cle}
      titre={m ? titreManque(m) : ''}
      sous={m ? sousTitreManque(m) : ''}
      source={m ? sourceManque(m) : ''}
      nom={m ? `pluie ${m.nom} ${m.du} ${m.au}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || erreurStations}
      texte={m ? texteManque(m) : ''}
      reglages={<>
        {reglages}
        <div role="group" aria-label="Période" className="flex w-full flex-wrap gap-1.5">
          {PERIODES_PLUIE.map((p) => (
            <button key={p.id} type="button" className={boutonFiche(periode === p.id)} aria-pressed={periode === p.id} onClick={() => { setPeriode(p.id); setAnnee(null); }}>{p.nom}</button>
          ))}
        </div>
        {m && m.periode === periode && m.annees.length > 1 && (
          <label className="text-sm font-medium">
            <span className="mb-1 block">Année</span>
            <select className={champFiche} value={m.annee ?? ''} onChange={(e) => setAnnee(Number(e.target.value))}>
              {m.annees.map((a) => <option key={a} value={a}>{periode === 'sept' ? `${a}-${a + 1}` : a}</option>)}
            </select>
          </label>
        )}
      </>}
    >
      {m && (
        <div className="grid gap-6 md:grid-cols-2">
          <table className="w-full text-sm tabular-nums">
            <caption className="mb-2 text-left text-lg font-bold">{villeDe(m)}, mois par mois</caption>
            <thead>
              <tr className="border-b border-border text-left">{['Mois', 'Pluie', 'Normale', 'Écart'].map((x) => <th key={x} className="py-1.5 pr-3">{x}</th>)}</tr>
            </thead>
            <tbody>
              {[...m.mois, { mois: 'Total', mm: total(m), normale: totalNormal(m) }].map((x) => (
                <tr key={x.mois} className={`border-b border-border ${x.mois === 'Total' ? 'font-bold' : ''}`}>
                  <th scope="row" className="py-1.5 pr-3 text-left font-semibold first-letter:uppercase">{x.mois}</th>
                  <td className="py-1.5 pr-3">{milliers(x.mm)} mm</td>
                  <td className="py-1.5 pr-3">{milliers(x.normale)} mm</td>
                  <td className="py-1.5 pr-3">{ecart(Math.round(x.mm) - Math.round(x.normale))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <table className="w-full self-start text-sm tabular-nums">
            <caption className="mb-2 text-left text-lg font-bold">Les plus secs, aux mêmes dates</caption>
            <thead>
              <tr className="border-b border-border text-left">{['Rang', 'Année', 'Pluie'].map((x) => <th key={x} className="py-1.5 pr-3">{x}</th>)}</tr>
            </thead>
            <tbody>
              {m.classement.map((x, i) => (
                <tr key={x.nom} className={`border-b border-border ${x.mm === total(m) && m.rang?.secs === i + 1 ? 'font-bold text-[#e00020]' : ''}`}>
                  <td className="py-1.5 pr-3">{i + 1}</td>
                  <td className="py-1.5 pr-3">{x.nom}</td>
                  <td className="py-1.5 pr-3">{milliers(x.mm)} mm</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Relevés quotidiens de Météo-France, mis à jour chaque nuit. La normale est la moyenne de 1991 à 2020 aux mêmes dates. La bande grise montre où tombent 8 années sur 10 : au-dessous, la période est nettement sèche. Le classement compare les mêmes dates de toutes
        les années de la station ; une année à laquelle il manque plus de 3 % des jours est laissée de côté. Une pluie proche de la normale ne veut pas dire que les sols ou les nappes sont pleins : voyez les cartes « Sécheresse des sols » et « Niveau des nappes ».
      </p>
    </AfficheFiche>
  );
}
