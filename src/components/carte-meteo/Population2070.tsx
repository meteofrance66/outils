'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { useTerres } from './FondStyle';
import type { useZone } from './ChoixZone';
import { ANNEES_POPULATION, bilanPopulation, sourcePopulation, sousPopulation, textePopulation, titrePopulation, type FichierPopulation } from '@/lib/carte-meteo/population-2070';
import { dessinateurPopulation, DUREE_POPULATION } from '@/lib/carte-meteo/population-2070-dessin';

let recu: Promise<FichierPopulation> | null = null;
const charger = () =>
  (recu ??= fetch('/population-2070.json').then((r) => {
    if (!r.ok) throw new Error('Projections de population indisponibles.');
    return r.json() as Promise<FichierPopulation>;
  }).catch((e) => {
    recu = null;
    throw e;
  }));

/** « D'ici 2070 : les départements qui grandissent… ou se vident » : projections Insee par département (JPG, MP4, GIF). */
export default function Population2070({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [f, setF] = useState<FichierPopulation | null>(null);
  const [erreur, setErreur] = useState('');
  const [annee, setAnnee] = useState(2070);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  useEffect(() => {
    let actif = true;
    charger().then((d) => actif && setF(d), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);
  // Un département choisi en haut de page : ses chiffres dans la première case.
  const ici = zone.niveau === 'departement' && zone.departement ? zone.departement : null;
  const b = useMemo(() => (f ? bilanPopulation(f, annee, ici && f.departements[ici] ? ici : null) : null), [f, annee, ici]);
  const dessiner = useMemo(() => {
    if (!f || !b || !contours.length || !terres.anneaux.length) return null;
    return dessinateurPopulation(f, b, { france: contours, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d) });
  }, [f, b, contours, terres]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_POPULATION}
      aJour={!!dessiner}
      titre={b ? titrePopulation(b) : ''}
      sous={b ? sousPopulation(b) : ''}
      source={f ? sourcePopulation(f) : ''}
      nom={`population ${annee} departements`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={b ? textePopulation(b) : ''}
      reglages={
        <div role="group" aria-label="Horizon" className="flex w-full flex-wrap gap-1.5">
          {ANNEES_POPULATION.map((a) => (
            <button key={a} type="button" className={boutonFiche(annee === a)} aria-pressed={annee === a} onClick={() => setAnnee(a)}>
              {a}
            </button>
          ))}
        </div>
      }
    >
      <p className="max-w-3xl text-sm text-muted">
        Ce n’est pas un constat : ce sont des projections. L’Insee prolonge les tendances récentes de naissances, de décès et de migrations à partir du recensement de 2023 (scénario central d’Omphale 2026, publié en novembre 2026). Les écarts sont calculés sur les populations arrondies au millier : ils peuvent différer
        d’un dixième de point de ceux de l’Insee.
      </p>
    </AfficheFiche>
  );
}
