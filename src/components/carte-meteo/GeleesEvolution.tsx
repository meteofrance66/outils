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
import { bilanGelees, casesGelees, dateGelee, ECHELLES_GELEES, NOMS_GELEE, sourceGelees, sousGelees, texteGelees, titreGelees, type FichierGelees, type SorteGelee } from '@/lib/carte-meteo/gelees-evolution';
import { hiver, PERIODES } from '@/lib/carte-meteo/jours-sans-degel';

let promesse: Promise<FichierGelees> | null = null;
const charger = () =>
  (promesse ??= lire<FichierGelees>('/gelees-evolution.json').catch((e) => {
    promesse = null;
    throw e;
  }));

/** « La première gelée arrive plus tard » : deux cartes SIM2 (1961-1990 et 1996-2025) de la date de la première ou de la dernière gelée. */
export default function GeleesEvolution({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [fichier, setFichier] = useState<FichierGelees | null>(null);
  const [erreur, setErreur] = useState('');
  const [sorte, setSorte] = useState<SorteGelee>('premier');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    charger().then((f) => actif && setFichier(f), () => actif && setErreur('Données des gelées momentanément indisponibles.'));
    return () => {
      actif = false;
    };
  }, []);
  const dans = useMemo(() => (d: string) => niveau === 'france' || selection.has(d), [niveau, selection]);
  const b = useMemo(() => (fichier ? bilanGelees(fichier, sorte, dans) : null), [fichier, sorte, dans]);
  const sujet = zoneSujet(lieu);
  const dessiner = useMemo(() => {
    if (!fichier || !b || !contours.length || !terres.anneaux.length) return null;
    const fond = { france: contours, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite: niveau === 'france' ? BOITE_FRANCE : boite };
    return dessinateurDeuxPeriodes({
      lat: fichier.lat, lon: fichier.lon, avant: b.avant, apres: b.apres, echelle: ECHELLES_GELEES[sorte], cases: casesGelees(b),
      sous: [`vers le ${dateGelee(b.moyenneAvant)} en moyenne`, `vers le ${dateGelee(b.moyenneApres)} en moyenne`],
      fond, departements: niveau === 'france' ? null : [...selection],
    });
  }, [fichier, b, sorte, contours, terres, boite, niveau, selection]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={b ? titreGelees(b, sujet) : ''}
      sous={sousGelees(sorte)}
      source={b ? sourceGelees(b) : ''}
      nom={`${NOMS_GELEE[sorte].court} ${niveau === 'france' ? 'france' : lieu}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (fichier && !b ? 'Pas assez de carrés qui gèlent dans cette zone : choisissez un autre département ou une région.' : '')}
      texte={b ? texteGelees(b, sujet, lieu) : ''}
      reglages={
        <div className="flex flex-wrap gap-2 self-end pb-1">
          {(['premier', 'dernier'] as const).map((s) => (
            <button key={s} type="button" className={boutonFiche(sorte === s)} onClick={() => setSorte(s)}>
              {s === 'premier' ? 'Première gelée (automne)' : 'Dernière gelée (printemps)'}
            </button>
          ))}
        </div>
      }
    >
      {b && (
        <p className="max-w-3xl text-sm">
          {NOMS_GELEE[sorte].court.charAt(0).toUpperCase() + NOMS_GELEE[sorte].court.slice(1)} : vers le <strong>{dateGelee(b.moyenneAvant)}</strong> en {PERIODES[0][0]}-{PERIODES[0][1]}, vers le <strong>{dateGelee(b.moyenneApres)}</strong> en {PERIODES[1][0]}-{PERIODES[1][1]} ({b.decalage > 0 ? '+' : ''}
          {b.decalage} jours).
          {b.record && ` ${sorte === 'premier' ? 'La plus précoce' : 'La plus tardive'} : hiver ${hiver(b.record.hiver)} (vers le ${dateGelee(b.record.jour)}).`}
          {b.dernierHiver && ` L’hiver dernier, ${hiver(b.dernierHiver.hiver)} : vers le ${dateGelee(b.dernierHiver.jour)}.`}
        </p>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Réanalyse SIM2 de Météo-France : une valeur par carré de 8 km, chaque jour depuis 1958, montagnes comprises. Gelée : minimale de 0°C ou moins. Pour chaque carré, date médiane des hivers de la période (de juillet à juin) ; carrés blancs : moins d’un hiver sur deux y gèle. Les
        chiffres de la zone sont la moyenne des carrés qui gèlent dans les deux périodes.
      </p>
    </AfficheFiche>
  );
}
