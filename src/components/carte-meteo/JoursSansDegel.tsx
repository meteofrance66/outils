'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche } from './AfficheFiche';
import { BOITE_FRANCE, FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurSansDegel } from '@/lib/carte-meteo/jours-sans-degel-dessin';
import { NOMS_GEL, PERIODES, bilanSansDegel, hiver, sourceSansDegel, sousSansDegel, texteSansDegel, titreSansDegel, type FichierSansDegel, type SorteGel } from '@/lib/carte-meteo/jours-sans-degel';

let promesse: Promise<FichierSansDegel> | null = null;
const charger = () =>
  (promesse ??= lire<FichierSansDegel>('/jours-sans-degel.json').catch((e) => {
    promesse = null;
    throw e;
  }));

/** « Le Grand Est », « La France », « Les Pyrénées-Orientales », « L’Occitanie » : la zone en sujet de phrase, d'après « dans le Grand Est »… */
export function zoneSujet(lieu: string): string {
  const m = /^(?:dans|sur|en) (.*)$/.exec(lieu);
  const reste = m ? m[1] : lieu;
  const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  if (/^(le|la|les|l’|l')\s?/i.test(reste)) return maj(reste.replace(/^l'/i, 'l’'));
  if (/^Centre/.test(reste)) return `Le ${reste}`;
  return /^[AEIOUÂÉÈÊÎÔÛ]/i.test(reste) ? `L’${reste}` : `La ${reste}`;
}

/** « … perd ses jours sans dégel » : deux cartes SIM2 (1961-1990 et 1996-2025), l'évolution, l'hiver record et le dernier. */
export default function JoursSansDegel({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [fichier, setFichier] = useState<FichierSansDegel | null>(null);
  const [erreur, setErreur] = useState('');
  const [sorte, setSorte] = useState<SorteGel>('sd');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    charger().then((f) => actif && setFichier(f), () => actif && setErreur('Données des hivers momentanément indisponibles.'));
    return () => {
      actif = false;
    };
  }, []);
  const dans = useMemo(() => (d: string) => niveau === 'france' || selection.has(d), [niveau, selection]);
  const b = useMemo(() => (fichier ? bilanSansDegel(fichier, sorte, dans) : null), [fichier, sorte, dans]);
  const sujet = zoneSujet(lieu);
  const dessiner = useMemo(() => {
    if (!fichier || !b || !contours.length || !terres.anneaux.length) return null;
    const fond = { france: contours, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite: niveau === 'france' ? BOITE_FRANCE : boite };
    return dessinateurSansDegel(fichier, b, fond, niveau === 'france' ? null : [...selection]);
  }, [fichier, b, contours, terres, boite, niveau, selection]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={b ? titreSansDegel(b, sujet) : ''}
      sous={sousSansDegel(sorte)}
      source={b ? sourceSansDegel(b) : ''}
      nom={`${NOMS_GEL[sorte].court} ${niveau === 'france' ? 'france' : lieu}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (fichier && !b ? 'Zone trop petite : choisissez un département ou une région.' : '')}
      texte={b ? texteSansDegel(b, sujet, lieu) : ''}
      reglages={
        <div className="flex flex-wrap gap-2 self-end pb-1">
          {(['sd', 'gel'] as const).map((s) => (
            <button key={s} type="button" className={boutonFiche(sorte === s)} onClick={() => setSorte(s)}>
              {s === 'sd' ? 'Jours sans dégel' : 'Jours de gel'}
            </button>
          ))}
        </div>
      }
    >
      {b && (
        <p className="max-w-3xl text-sm">
          {PERIODES[0][0]}-{PERIODES[0][1]} : <strong>{b.moyenneAvant.toFixed(1).replace('.', ',')} jours</strong> par hiver ; {PERIODES[1][0]}-{PERIODES[1][1]} : <strong>{b.moyenneApres.toFixed(1).replace('.', ',')} jours</strong> ({b.evolution > 0 ? '+' : ''}
          {b.evolution} %). Hiver record : {hiver(b.record.hiver)} ({b.record.jours} jours) ; l’hiver dernier, {hiver(b.dernier.hiver)} : {b.dernier.jours} jours.
        </p>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Réanalyse SIM2 de Météo-France : une valeur par carré de 8 km, chaque jour depuis 1958, montagnes comprises. Un hiver va du 1er juillet au 30 juin. Jour sans dégel : la maximale ne dépasse pas 0°C ; jour de gel : la minimale descend à 0°C ou moins. Les chiffres de la
        zone sont la moyenne de ses carrés.
      </p>
    </AfficheFiche>
  );
}
