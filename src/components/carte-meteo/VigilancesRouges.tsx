'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche } from './AfficheFiche';
import { BOITE_FRANCE, FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import {
  bilanVigilances, datesEpisode, nomPhenomene, PHENOMENES_ROUGES, sourceVigilances, sousVigilances, texteVigilances, titreVigilances,
  type PhenomeneRouge, type ReponseVigilancesRouges,
} from '@/lib/carte-meteo/vigilances-rouges';
import { dessinateurVigilancesRouges, DUREE_VIGILANCES_ROUGES } from '@/lib/carte-meteo/vigilances-rouges-dessin';

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** « Vigilances rouges par département » : combien de fois chaque département a été placé en rouge depuis 2001 (JPG, MP4, GIF). */
export default function VigilancesRouges({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [phenomene, setPhenomene] = useState<PhenomeneRouge | ''>('');
  const [r, setR] = useState<ReponseVigilancesRouges | null>(null);
  const [erreur, setErreur] = useState('');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, niveau, nomZone } = useZoneAffiche(zone, contours);

  useEffect(() => {
    let actif = true;
    lire<ReponseVigilancesRouges>('/api/vigilances-rouges/').then((x) => actif && setR(x), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);

  const o = useMemo(() => ({ phenomene, zone: niveau === 'france' ? [] : [...selection], nomZone: niveau === 'france' ? '' : nomZone }), [phenomene, niveau, selection, nomZone]);
  const b = useMemo(() => (r ? bilanVigilances(r, o) : null), [r, o]);
  const dessiner = useMemo(() => {
    if (!b || !contours.length || !terres.anneaux.length) return null;
    return dessinateurVigilancesRouges(b, { departements: contours, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite: BOITE_FRANCE });
  }, [b, contours, terres]);
  const source = r ? sourceVigilances(r) : '';
  // Seuls les phénomènes qui ont déjà connu le rouge.
  const presents = PHENOMENES_ROUGES.filter(([p]) => r?.episodes.some((e) => e.phenomene === p));
  const dansZone = (deps: string[]) => o.zone.length > 0 && deps.some((d) => o.zone.includes(d));

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_VIGILANCES_ROUGES}
      aJour={!!dessiner}
      titre={b ? titreVigilances(b) : ''}
      sous={b ? sousVigilances(b) : ''}
      source={source}
      nom={`vigilances rouges par departement${phenomene ? ` ${phenomene}` : ''}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={b ? texteVigilances(b, source) : ''}
      reglages={
        <div role="group" aria-label="Phénomène" className="flex flex-wrap gap-1.5">
          <button type="button" className={boutonFiche(phenomene === '')} aria-pressed={phenomene === ''} onClick={() => setPhenomene('')}>🔴 Tous les phénomènes</button>
          {presents.map(([p, nom, icone]) => (
            <button key={p} type="button" className={boutonFiche(phenomene === p)} aria-pressed={phenomene === p} onClick={() => setPhenomene(p)}>{icone} {majuscule(nom)}</button>
          ))}
        </div>
      }
    >
      {r?.incomplet && (
        <p role="status" className="max-w-3xl rounded-lg border-2 border-orange-500 bg-surface p-3 text-sm">
          Les cartes de vigilance les plus récentes n’ont pas pu être lues : un épisode des derniers jours peut manquer. Vérifiez sur <a href="https://vigilance.meteofrance.fr/" target="_blank" rel="noopener noreferrer" className="underline">vigilance.meteofrance.fr</a>.
        </p>
      )}
      {b && (
        <div className="max-h-[28rem] max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr>{['Dates', 'Phénomène', 'Départements en rouge'].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
            <tbody>
              {[...b.episodes].reverse().map((e) => (
                <tr key={`${e.debut}-${e.phenomene}`} className={`border-t border-border ${dansZone(e.departements) ? 'bg-red-50 dark:bg-red-950/40' : ''}`}>
                  <td className="whitespace-nowrap p-2">{majuscule(datesEpisode(e))}{e.enCours ? ' (en cours)' : ''}</td>
                  <td className="p-2">{majuscule(nomPhenomene(e.phenomene))}</td>
                  <td className="p-2">{e.departements.map((d) => `${DEPARTEMENTS_FR[d] ?? d} (${d})`).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Un épisode compte une fois pour chaque département placé en rouge, même s’il dure plusieurs jours. Les épisodes viennent des bulletins nationaux de suivi de Météo-France jusqu’en novembre 2022, puis de toutes ses cartes de vigilance archivées sur data.gouv.fr. Les crues, suivies par Vigicrues, ne sont pas comptées, comme dans les bilans de Météo-France, avec lesquels ces décomptes ont été vérifiés : 46 épisodes au 31 décembre 2024, dix dans le Gard et dans l’Hérault de 2001 à 2025.
      </p>
    </AfficheFiche>
  );
}
