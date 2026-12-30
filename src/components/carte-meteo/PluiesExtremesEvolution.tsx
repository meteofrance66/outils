'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche } from './AfficheFiche';
import { BOITE_FRANCE, FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { zoneSujet } from './JoursSansDegel';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurDeuxPeriodes } from '@/lib/carte-meteo/deux-periodes-dessin';
import { PERIODES } from '@/lib/carte-meteo/jours-sans-degel';
import { bilanPluies, casesPluies, ECHELLES_PLUIES, NOMS_PLUIE, sourcePluies, sousPluies, textePluies, titrePluies, valeurPluie, type FichierPluiesExtremes, type SortePluie } from '@/lib/carte-meteo/pluies-extremes-evolution';

let promesse: Promise<FichierPluiesExtremes> | null = null;
const charger = () =>
  (promesse ??= lire<FichierPluiesExtremes>('/pluies-extremes-evolution.json').catch((e) => {
    promesse = null;
    throw e;
  }));

/** « Des pluies extrêmes plus fréquentes ? » : deux cartes SIM2 (1961-1990 et 1996-2025), jours de 50 mm ou plus forte pluie d'un jour. */
export default function PluiesExtremesEvolution({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [fichier, setFichier] = useState<FichierPluiesExtremes | null>(null);
  const [erreur, setErreur] = useState('');
  const [sorte, setSorte] = useState<SortePluie>('n50');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    charger().then((f) => actif && setFichier(f), () => actif && setErreur('Données des pluies momentanément indisponibles.'));
    return () => {
      actif = false;
    };
  }, []);
  const dans = useMemo(() => (d: string) => niveau === 'france' || selection.has(d), [niveau, selection]);
  const b = useMemo(() => (fichier ? bilanPluies(fichier, sorte, dans) : null), [fichier, sorte, dans]);
  const sujet = zoneSujet(lieu);
  const dessiner = useMemo(() => {
    if (!fichier || !b || !contours.length || !terres.anneaux.length) return null;
    const fond = { france: contours, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite: niveau === 'france' ? BOITE_FRANCE : boite };
    const sous = (v: number) => (sorte === 'n50' ? `${valeurPluie(sorte, v)} par an et par carré` : `${valeurPluie(sorte, v)} en moyenne`);
    return dessinateurDeuxPeriodes({
      lat: fichier.lat, lon: fichier.lon, avant: b.avant, apres: b.apres, echelle: ECHELLES_PLUIES[sorte], cases: casesPluies(b),
      sous: [sous(b.moyenneAvant), sous(b.moyenneApres)], fond, departements: niveau === 'france' ? null : [...selection],
    });
  }, [fichier, b, sorte, contours, terres, boite, niveau, selection]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={b ? titrePluies(b, sujet) : ''}
      sous={sousPluies(sorte)}
      source={b ? sourcePluies(b) : ''}
      nom={`pluies extremes ${sorte} ${niveau === 'france' ? 'france' : lieu}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (fichier && !b ? 'Zone trop petite : choisissez un département ou une région.' : '')}
      texte={b ? textePluies(b, sujet, lieu) : ''}
      reglages={
        <div className="flex flex-wrap gap-2 self-end pb-1">
          {(['n50', 'rx'] as const).map((s) => (
            <button key={s} type="button" className={boutonFiche(sorte === s)} onClick={() => setSorte(s)}>
              {s === 'n50' ? 'Jours de 50 mm ou plus' : 'Plus forte pluie d’un jour'}
            </button>
          ))}
        </div>
      }
    >
      {b && (
        <p className="max-w-3xl text-sm">
          {NOMS_PLUIE[sorte].court.charAt(0).toUpperCase() + NOMS_PLUIE[sorte].court.slice(1)} : <strong>{valeurPluie(sorte, b.moyenneAvant)}</strong> en {PERIODES[0][0]}-{PERIODES[0][1]}, <strong>{valeurPluie(sorte, b.moyenneApres)}</strong> en {PERIODES[1][0]}-{PERIODES[1][1]} ({b.evolution > 0 ? '+' : ''}
          {b.evolution} %). Record : {b.record.annee} ({valeurPluie(sorte, b.record.valeur)}) ; en {b.derniere.annee} : {valeurPluie(sorte, b.derniere.valeur)}.
        </p>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Réanalyse SIM2 de Météo-France : la pluie (et la neige fondue) de chaque carré de 8 km, chaque jour depuis 1958 (journée de 6h00 à 6h00 UTC). Une averse très localisée est lissée sur le carré : les stations mesurent parfois bien plus. Jours de 50 mm : nombre moyen par an et par carré ;
        plus forte pluie d’un jour : celle de chaque année, moyennée sur la période. Les chiffres de la zone sont la moyenne de ses carrés ; le record d’une année est le carré le plus arrosé (plus forte pluie) ou la moyenne de la zone (jours de 50 mm).
      </p>
    </AfficheFiche>
  );
}
