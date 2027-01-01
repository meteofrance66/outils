'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import type { useZone } from './ChoixZone';
import { sourceVraiFaux, sousVraiFaux, texteVraiFaux, titreVraiFaux, type VraiFaux as Donnees } from '@/lib/carte-meteo/vrai-faux';
import { dessinateurVraiFaux, DUREE_VRAI_FAUX } from '@/lib/carte-meteo/vrai-faux-dessin';

/** Clé des séries de Graph pour la zone du Studio : France, région, ou département (la Corse est le « 20 »). */
function cleGraph(zone: ReturnType<typeof useZone>): string {
  if (zone.niveau === 'departement' && zone.departement) return `dep:${/^2[AB]$/.test(zone.departement) ? '20' : zone.departement}`;
  if (zone.niveau === 'region' && zone.region && !zone.region.startsWith('gz:')) return `reg:${zone.region}`;
  return 'FR';
}

/** « Vrai ou faux ? » : une affirmation sur le climat de la zone, le compte à rebours, puis la réponse (JPG, MP4, GIF). */
export default function VraiFaux({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const cle = cleGraph(zone);
  const [donnees, setDonnees] = useState<Record<string, Donnees>>({});
  const [erreur, setErreur] = useState('');
  const [rang, setRang] = useState(0);
  const [reponse, setReponse] = useState(false);
  useEffect(() => {
    if (donnees[cle]) return;
    let actif = true;
    setErreur('');
    fetch(`/api/vrai-faux/?zone=${encodeURIComponent(cle)}`)
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as { vraiFaux?: Donnees; erreur?: string };
        if (!r.ok || !j.vraiFaux) throw new Error(j.erreur ?? 'Quiz momentanément indisponible.');
        if (actif) setDonnees((x) => ({ ...x, [cle]: j.vraiFaux! }));
      })
      .catch((e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [cle, donnees]);
  const v = donnees[cle] ?? null;
  const a = v ? (v.affirmations[Math.min(rang, v.affirmations.length - 1)] ?? null) : null;
  const dessiner = useMemo(() => (v && a ? dessinateurVraiFaux(v, a, reponse) : null), [v, a, reponse]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_VRAI_FAUX}
      aJour={!!dessiner}
      titre={titreVraiFaux()}
      sous={v ? sousVraiFaux(v) : ''}
      source={v ? sourceVraiFaux(v) : ''}
      nom={a ? `vrai-faux ${cle} ${a.id}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={v && a ? texteVraiFaux(a, v) : ''}
      reglages={
        v && (
          <div className="flex w-full flex-col gap-2">
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-sm">
              Affirmation
              <select className={`${champFiche} max-w-full`} value={rang} onChange={(e) => setRang(Number(e.target.value))}>
                {v.affirmations.map((x, k) => (
                  <option key={x.id} value={k}>{`${k === 0 ? 'Du jour : ' : ''}${x.texte} (${x.vrai ? 'vrai' : 'faux'})`}</option>
                ))}
              </select>
            </label>
            <div role="group" aria-label="Image fixe" className="flex flex-wrap items-center gap-1.5 text-sm">
              <span className="font-medium">Image fixe (JPG) :</span>
              <button type="button" className={boutonFiche(!reponse)} aria-pressed={!reponse} onClick={() => setReponse(false)}>
                La question
              </button>
              <button type="button" className={boutonFiche(reponse)} aria-pressed={reponse} onClick={() => setReponse(true)}>
                La réponse
              </button>
            </div>
          </div>
        )
      }
    >
      <p className="max-w-3xl text-sm text-muted">
        Une affirmation sur le climat du territoire choisi en haut de la page, tantôt vraie, tantôt fausse : la fausse cite le deuxième du classement, pour rester crédible. La vidéo pose la question, laisse 3 secondes pour répondre, puis donne la réponse avec le chiffre. Pour les réseaux : publiez l’image de la question, puis celle de la réponse le lendemain, ou la vidéo seule. Valeurs : moyennes mensuelles des stations de Météo-France de basse altitude depuis 1958 (Graph), normales 1991-2020. Nouvelles affirmations chaque jour.
      </p>
    </AfficheFiche>
  );
}
