'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, type Dessin } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useZoneAffiche } from './useZoneAffiche';
import type { FichierGelees } from '@/lib/carte-meteo/gelees-evolution';
import type { ReponseTemperature } from '@/lib/carte-meteo/obs-temperature';
import { quizMeteo, sourceQuiz, sousQuiz, texteQuiz, titreQuiz, type MomentQuiz } from '@/lib/carte-meteo/quiz-meteo';
import { dessinerQuiz } from '@/lib/carte-meteo/quiz-meteo-dessin';

type Donnees = { maxi: ReponseTemperature; mini: ReponseTemperature; pluie: ReponseTemperature | null; gelees: FichierGelees | null };
let promesse: Promise<Donnees> | null = null;
const api = (m: string) => lire<ReponseTemperature>(`/api/carte-meteo/observations-temperature/?mode=${m}&jour=-1`);
/** Maxi, mini et pluie d'hier, et les dates de gelée (la pluie et les gelées peuvent manquer : leurs questions sont alors remplacées ou retirées). */
const charger = () =>
  (promesse ??= Promise.all([api('maxi'), api('mini'), api('pluie').catch(() => null), lire<FichierGelees>('/gelees-evolution.json').catch(() => null)])
    .then(([maxi, mini, pluie, gelees]) => ({ maxi, mini, pluie, gelees }))
    .catch((e) => {
      promesse = null;
      throw e;
    }));

/** « Quiz météo » : quatre questions à trois choix sur le temps d'hier et le climat de la zone, puis l'affiche des réponses. */
export default function QuizMeteo({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState('');
  const [moment, setMoment] = useState<MomentQuiz>('question');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const { selection, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    charger().then((d) => actif && setDonnees(d), () => actif && setErreur('Relevés d’hier momentanément indisponibles.'));
    return () => {
      actif = false;
    };
  }, []);
  const cle = niveau === 'france' ? 'france' : [...selection].sort().join(',');
  const q = useMemo(() => (donnees ? quizMeteo(donnees.maxi, donnees.mini, donnees.pluie, donnees.gelees, (d) => niveau === 'france' || selection.has(d), lieu, cle) : null), [donnees, niveau, selection, lieu, cle]);
  const dessiner = useCallback<Dessin>((ctx, mise, hab, textes, ratio, t) => dessinerQuiz(ctx, q!, moment, mise, hab, textes, ratio, t), [q, moment]);

  return (
    <AfficheFiche
      dessiner={q && dessiner}
      aJour={!!q}
      titre={titreQuiz(moment)}
      sous={q ? sousQuiz(q, moment, lieu) : ''}
      source={q ? sourceQuiz(q) : ''}
      nom={`quiz meteo ${moment} ${q?.jour ?? ''} ${niveau === 'france' ? 'france' : lieu}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (donnees && !q ? 'Pas assez de stations dans cette zone pour un quiz : choisissez une zone plus grande.' : '')}
      texte={q ? texteQuiz(q, moment, lieu) : ''}
      reglages={
        <div className="flex flex-wrap gap-2 self-end pb-1">
          {(['question', 'reponse'] as const).map((m) => (
            <button key={m} type="button" className={boutonFiche(moment === m)} onClick={() => setMoment(m)}>
              {m === 'question' ? '❓ Les questions' : '✅ Les réponses'}
            </button>
          ))}
        </div>
      }
    >
      <p className="max-w-3xl text-sm text-muted">
        Publiez d’abord l’affiche des questions, puis celle des réponses (mêmes choix, dans le même ordre, pour le même jour et la même zone). Questions tirées des relevés d’hier des stations de Météo-France (de 0h00 à 24h00, heure de Paris ; la pluie de 6h00 à 6h00 UTC) et
        de la réanalyse SIM2 pour la question de climat. S’il n’a pas plu, la question de pluie est remplacée par l’écart entre la mini et la maxi.
      </p>
    </AfficheFiche>
  );
}
