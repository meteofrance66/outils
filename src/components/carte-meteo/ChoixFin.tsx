'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { POLICES_FICHE } from '@/lib/carte-meteo/affiche-fiche';
import type { Mise } from '@/lib/carte-meteo/affiche-style';
import { DUREE_FIN, annonces, dessinerFin, suiteProposee, type EcranFin } from '@/lib/carte-meteo/ecran-fin';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';

const champ = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
const puce = (actif: boolean) => `rounded-full border px-3 py-1 text-sm font-semibold ${actif ? 'border-brand bg-brand text-white' : 'border-border bg-surface hover:border-brand'}`;

/** Texte de fin d'une vidéo : le sujet suivant, proposé d'après le titre de l'affiche (ou donné par la page). */
export function useEcranFin(titre: string, logoId: string, proposition?: string) {
  const [actif, setActif] = useState(false);
  const [annonce, setAnnonce] = useState('Demain');
  const [saisi, setSaisi] = useState<string | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const propose = proposition ?? suiteProposee(titre);
  const texte = saisi ?? propose;
  useEffect(() => {
    setLogo(null);
    const fichier = actif ? LOGOS_PRESETS.find((l) => l.id === logoId)?.fichier : '';
    if (!fichier) return;
    const im = new Image();
    im.onload = () => setLogo(im);
    im.src = fichier;
    return () => {
      im.onload = null;
    };
  }, [actif, logoId]);
  const fin = useMemo<EcranFin | null>(() => (actif && texte.trim() ? { annonce, texte, logo } : null), [actif, annonce, texte, logo]);
  return { actif, setActif, annonce, setAnnonce, texte, setSaisi, saisi, propose, fin };
}

/** À attendre avant de créer la vidéo : les lettres de l'écran de fin. */
export const policesFin = () => Promise.all(POLICES_FICHE.map((p) => document.fonts.load(p).catch(() => [])));

/** Bloc « Texte de fin » : case à cocher, annonce, texte et aperçu animé. */
export default function ChoixFin({ etat, mise }: { etat: ReturnType<typeof useEcranFin>; mise: Pick<Mise, 'L' | 'H'> }) {
  const { actif, annonce, texte, fin, propose, saisi } = etat;
  const toile = useRef<HTMLCanvasElement>(null);
  const { L, H } = mise;
  const ratio = 360 / Math.max(L, H);
  useEffect(() => {
    const ctx = toile.current?.getContext('2d');
    if (!ctx || !fin) return;
    let image = 0;
    let vivant = true;
    // Animation réduite demandée par le système : l'écran terminé, sans mouvement.
    const fixe = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t0 = performance.now();
    const boucle = () => {
      const t = fixe ? DUREE_FIN : ((performance.now() - t0) / 1000) % (DUREE_FIN + 0.5);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#cfd6e2';
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      dessinerFin(ctx, L, H, ratio * 2, fin, t);
      if (!fixe) image = requestAnimationFrame(boucle);
    };
    void policesFin().then(() => {
      if (vivant) boucle();
    });
    return () => {
      vivant = false;
      cancelAnimationFrame(image);
    };
  }, [fin, L, H, ratio]);

  return (
    <fieldset className="w-full rounded-xl border border-border bg-surface p-3">
      <legend className="px-1 text-sm font-bold">🎬 Texte de fin de la vidéo</legend>
      <label className="flex w-fit items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={actif} onChange={(e) => etat.setActif(e.target.checked)} />
        Ajouter un texte animé à la fin de la vidéo et du GIF ({DUREE_FIN} secondes)
      </label>
      {actif && (
        <div className="mt-3 flex flex-wrap items-start gap-5">
          <div className="grid min-w-0 flex-1 basis-72 gap-3">
            <div>
              <div role="group" aria-label="Annonce proposée" className="mb-1.5 flex flex-wrap gap-1.5">
                {annonces().map((a) => (
                  <button key={a} type="button" className={puce(annonce === a)} aria-pressed={annonce === a} onClick={() => etat.setAnnonce(a)}>{a}</button>
                ))}
              </div>
              <label className="block text-sm font-medium">
                <span className="mb-1 block">Annonce</span>
                <input className={`${champ} w-full`} maxLength={40} value={annonce} onChange={(e) => etat.setAnnonce(e.target.value)} />
              </label>
            </div>
            <label className="block text-sm font-medium">
              <span className="mb-1 block">Texte de fin</span>
              <textarea rows={3} lang="fr" spellCheck maxLength={220} className={`${champ} w-full`} value={texte} placeholder="Exemple : Les températures les plus basses en décembre" onChange={(e) => etat.setSaisi(e.target.value)} />
            </label>
            {saisi !== null && propose && saisi !== propose && <button type="button" className={`${puce(false)} w-fit`} onClick={() => etat.setSaisi(null)}>↺ Reprendre le texte proposé</button>}
            {!fin && <p role="status" className="text-sm font-medium text-danger">Écrivez le texte de fin : sans lui, rien n’est ajouté à la vidéo.</p>}
          </div>
          {fin && <canvas ref={toile} width={Math.round(L * ratio * 2)} height={Math.round(H * ratio * 2)} role="img" aria-label={`Aperçu de la fin : ${annonce} ${texte}`} className="block max-w-full rounded-lg border border-border" style={{ width: L * ratio }} />}
        </div>
      )}
    </fieldset>
  );
}
