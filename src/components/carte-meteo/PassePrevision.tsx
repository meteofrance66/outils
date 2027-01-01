'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche } from './AfficheFiche';
import { BOITE_FRANCE, FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import { useTerres } from './FondStyle';
import { chargerIndicateur } from './IndicateurThermique';
import { lireRelief, RELIEFS } from './Retrospective';
import type { Indicateur } from '@/lib/carte-meteo/indicateur-thermique';
import { bilanPasse, casesPasse, EPISODES_PASSE, episodeDuMoment, sourcePasse, sousPasse, textePasse, titrePasse } from '@/lib/carte-meteo/passe-prevision';
import { faitsRetro, type DonneesRetro } from '@/lib/carte-meteo/retro';
import { dessinateurRetro, dureeRetro } from '@/lib/carte-meteo/retro-dessin';
import type { Relief } from '@/lib/carte-meteo/video-neige';

const GROUPES: [string, string][] = [['froid', 'Vagues de froid'], ['neige', 'Neige'], ['chaleur', 'Canicules']];
/** « 9 janv. 1960 ». */
const dateCourte = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ');

/** « Le passé face à la prévision » : un épisode célèbre en France, et « Est-ce possible ces prochains jours ? » (JPG, MP4, GIF). */
export default function PassePrevision({ logoId, miniature }: { logoId: string; miniature?: boolean }) {
  const aujourdhui = useMemo(() => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), []);
  const [id, setId] = useState(() => episodeDuMoment(aujourdhui).id);
  const e = EPISODES_PASSE.find((x) => x.id === id) ?? EPISODES_PASSE[0];
  const [donnees, setDonnees] = useState<Record<string, DonneesRetro>>({});
  const [prevision, setPrevision] = useState<Indicateur | null>(null);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    let actif = true;
    chargerIndicateur().then((i) => actif && setPrevision(i), (x: Error) => actif && setErreur(x.message));
    return () => {
      actif = false;
    };
  }, []);
  useEffect(() => {
    if (donnees[e.id]) return;
    let actif = true;
    setErreur('');
    lire<DonneesRetro>(`/api/retro/?type=${e.type}&du=${e.du}&au=${e.au}&zone=${e.zone}`).then(
      (d) => actif && setDonnees((x) => ({ ...x, [e.id]: d })),
      (x: Error) => actif && setErreur(x.message || 'Données de l’épisode momentanément indisponibles.')
    );
    return () => {
      actif = false;
    };
  }, [e, donnees]);
  const d = donnees[e.id] ?? null;
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const avecRelief = d?.type === 'neige' && !!d.neigeH;
  const [reliefs, setReliefs] = useState<Relief[] | null | undefined>(undefined);
  useEffect(() => {
    if (!avecRelief || reliefs !== undefined) return;
    let actif = true;
    Promise.all(RELIEFS.france.map(lireRelief)).then(
      (r) => actif && setReliefs(r),
      () => actif && setReliefs(null)
    );
    return () => {
      actif = false;
    };
  }, [avecRelief, reliefs]);
  const faits = useMemo(() => (d ? faitsRetro(d) : null), [d]);
  const bilan = useMemo(() => (d && faits && prevision ? bilanPasse(d, faits, prevision) : null), [d, faits, prevision]);
  const pret = !avecRelief || reliefs !== undefined;
  const dessiner = useMemo(
    () =>
      d && bilan && pret && contours.length && terres.anneaux.length
        ? dessinateurRetro(d, { france: contours, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite: BOITE_FRANCE, reliefs: avecRelief ? (reliefs ?? undefined) : undefined }, { cases: casesPasse(bilan), pastille: `${bilan.annee} / PRÉVU` })
        : null,
    [d, bilan, pret, avecRelief, reliefs, contours, terres]
  );
  const titre = d && bilan ? titrePasse(bilan, d) : 'Le passé face à la prévision';

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={dureeRetro(d)}
      aJour={!!dessiner}
      titre={titre}
      sous={bilan ? sousPasse(bilan) : ''}
      source={d ? sourcePasse(d) : ''}
      nom={`passe-prevision ${e.id}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={bilan ? textePasse(bilan, titre) : ''}
      reglages={
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-sm">
          Épisode du passé
          <select className={`${champFiche} max-w-full`} value={e.id} onChange={(ev) => setId(ev.target.value)}>
            {GROUPES.map(([t, nom]) => (
              <optgroup key={t} label={nom}>
                {EPISODES_PASSE.filter((x) => x.type === t)
                  .sort((a, b) => a.du.localeCompare(b.du))
                  .map((x) => (
                    <option key={x.id} value={x.id}>{`${x.nom.charAt(0).toUpperCase()}${x.nom.slice(1)} (${dateCourte(x.du)} au ${dateCourte(x.au)})`}</option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
      }
    >
      <p className="max-w-3xl text-sm text-muted">
        Un épisode célèbre en France face à la prévision des 10 prochains jours. Carte et valeurs du passé : réanalyse SIM2 et relevés des stations de Météo-France (comme la Rétrospective). Prévision : Open-Meteo au centre de chaque département, calée sur ses stations ; les minimales et maximales moyennes sont celles des départements, comparées à la moyenne des stations de l’épisode. La réponse (oui, pas tout à fait, non) suit l’écart entre la journée prévue la plus marquée et celle de l’épisode : 1°C ou moins, 4°C ou moins, au-delà ; pour la neige, le plus fort cumul prévu face à la ville la plus enneigée. Le premier chargement d’un épisode peut prendre une vingtaine de secondes.
      </p>
    </AfficheFiche>
  );
}
