'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import AfficheFiche, { champFiche, type Dessin } from './AfficheFiche';
import { lire, useStationVille } from './ChoixStation';
import { MOIS_FR } from '@/lib/carte-meteo/bilans-temperature';
import { jours, villeDe } from '@/lib/carte-meteo/fiche-climat';
import { normaleTexte, sourceNuits, sousTitreNuits, texteNuits, titreNuits, type NuitsVille as Nuits } from '@/lib/carte-meteo/nuits-ville';
import { dessinerNuits } from '@/lib/carte-meteo/nuits-ville-dessin';

interface Props {
  logoId: string;
  /** Départements de la zone choisie au-dessus (Studio Presse) ; nul : la France, avec Perpignan d'abord. */
  departements?: ReadonlySet<string> | null;
  miniature?: boolean;
}

/** Nuits tropicales d'une ville : une année, sa normale et son rang parmi toutes les années mesurées (JPG, MP4, GIF). */
export default function NuitsVille({ logoId, departements = null, miniature }: Props) {
  const { id, erreur: erreurStations, reglages } = useStationVille(departements);
  /** Nulle : la dernière. */
  const [annee, setAnnee] = useState<number | null>(null);
  const [recu, setRecu] = useState<{ cle: string; nuits: Nuits } | null>(null);
  const [erreur, setErreur] = useState('');
  const cle = `station=${id}${annee ? `&annee=${annee}` : ''}`;

  // Autre station : elle n'a pas forcément l'année choisie.
  useEffect(() => setAnnee(null), [id]);
  useEffect(() => {
    if (!id) return;
    let actif = true;
    setErreur('');
    lire<{ nuits: Nuits }>(`/api/nuits-ville/?${cle}`).then((j) => actif && setRecu({ cle, nuits: j.nuits }), (e: Error) => {
      if (!actif) return;
      setRecu(null);
      setErreur(e.message);
    });
    return () => {
      actif = false;
    };
  }, [id, cle]);

  const n = recu?.nuits ?? null;
  const dessiner = useCallback<Dessin>((ctx, mise, hab, textes, ratio, t) => dessinerNuits(ctx, n!, mise, hab, textes, ratio, t), [n]);
  const cellule = 'py-1.5 pr-3';

  return (
    <AfficheFiche
      dessiner={n && dessiner}
      aJour={recu?.cle === cle}
      titre={n ? titreNuits(n) : ''}
      sous={n ? sousTitreNuits(n) : ''}
      source={n ? sourceNuits(n) : ''}
      nom={n ? `nuits tropicales ${n.nom} ${n.annee}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || erreurStations}
      texte={n ? texteNuits(n) : ''}
      reglages={<>
        {reglages}
        {n && n.id === id && (
          <label className="text-sm font-medium">
            <span className="mb-1 block">Année</span>
            <select className={champFiche} value={annee ?? n.annee} onChange={(e) => setAnnee(Number(e.target.value))}>
              {n.annees.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
        )}
      </>}
    >
      {n && (
        <div className="grid gap-6 md:grid-cols-2">
          <table className="w-full self-start text-sm tabular-nums">
            <caption className="mb-2 text-left text-lg font-bold">{villeDe(n)}, {n.annee} mois par mois</caption>
            <thead>
              <tr className="border-b border-border text-left">{['Mois', 'Nuits', 'Normale'].map((x) => <th key={x} className={cellule}>{x}</th>)}</tr>
            </thead>
            <tbody>
              {n.mois.filter((m) => m.nuits > 0 || m.normale >= 0.05).map((m) => (
                <tr key={m.mois} className="border-b border-border">
                  <th scope="row" className={`${cellule} text-left font-semibold first-letter:uppercase`}>{MOIS_FR[m.mois]}</th>
                  <td className={cellule}>{m.nuits}</td>
                  <td className={cellule}>{jours(m.normale)}</td>
                </tr>
              ))}
              <tr className="border-b border-border font-bold">
                <th scope="row" className={`${cellule} text-left`}>Total</th>
                <td className={cellule}>{n.nuits}</td>
                <td className={cellule}>{normaleTexte(n)}</td>
              </tr>
            </tbody>
          </table>
          <table className="w-full self-start text-sm tabular-nums">
            <caption className="mb-2 text-left text-lg font-bold">Les années avec le plus de nuits tropicales</caption>
            <thead>
              <tr className="border-b border-border text-left">{['Année', 'Nuits'].map((x) => <th key={x} className={cellule}>{x}</th>)}</tr>
            </thead>
            <tbody>
              {n.classement.map((x) => (
                <tr key={x.annee} className={`border-b border-border ${x.annee === n.annee ? 'font-bold text-[#e00020]' : ''}`}>
                  <td className={cellule}>{x.annee}</td>
                  <td className={cellule}>{x.nuits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Une nuit est tropicale quand la température ne descend pas sous 20°C à la station de Météo-France. La normale est la moyenne de 1991 à 2020. Tant que l’année n’est pas finie, toutes les années sont arrêtées à la même date. Une année à laquelle il manque plus de 15 % des
        jours est laissée de côté. La carte de France et le classement des stations sont sur la page <Link href="/outils/nuits-tropicales/" className="underline">Nuits tropicales</Link>.
      </p>
    </AfficheFiche>
  );
}
