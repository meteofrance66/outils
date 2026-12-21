'use client';

import { useEffect, useState } from 'react';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { decoderAudio } from '@/lib/carte-meteo/studio-medias';
import { musiqueEntiere, type MusiqueChoisie } from '@/lib/carte-meteo/video-musique';
import { ZONES_SURES } from '@/lib/climat-video/config';

/** Morceaux communs aux vidéos climatologiques. */

/** Image d'un logo du site, prête à dessiner (null : aucun, ou pas encore chargée). */
export function useLogo(id: string): HTMLImageElement | null {
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    const fichier = LOGOS_PRESETS.find((l) => l.id === id)?.fichier;
    if (!fichier) return setLogo(null);
    const im = new Image();
    im.onload = () => setLogo(im);
    im.src = fichier;
    return () => {
      im.onload = null;
    };
  }, [id]);
  return logo;
}

/** Pendant l'aperçu, joue exactement le son de la future vidéo (musique sur toute la durée, voix off). */
export function useSonApercu(actif: boolean, musique: MusiqueChoisie | null, voix: Voix | null, duree: number) {
  const buffer = musique?.buffer ?? null;
  const volume = musique?.volume ?? 0;
  useEffect(() => {
    if (!actif || !duree || (!buffer && !voix)) return;
    const ctx = new AudioContext();
    const debut = performance.now();
    let fini = false;
    musiqueEntiere(buffer && { buffer, volume }, duree, voix?.buffer).then(
      (son) => {
        if (fini) return;
        const src = ctx.createBufferSource();
        src.buffer = son;
        src.connect(ctx.destination);
        // Le mixage a pris un instant : le son rejoint l'image où elle en est.
        src.start(0, (performance.now() - debut) / 1000);
      },
      () => {},
    );
    return () => {
      fini = true;
      void ctx.close();
    };
    // Un réglage changé pendant l'aperçu vaudra au suivant : le son ne repart pas du début.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actif]);
}

export interface Voix {
  nom: string;
  buffer: AudioBuffer;
}
/** Voix off facultative ; `duree` : celle de la vidéo, pour prévenir d'une voix coupée. */
export function ChoixVoix({ voix, onChange, duree }: { voix: Voix | null; onChange: (v: Voix | null) => void; duree: number }) {
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <label className="cursor-pointer rounded-lg border border-border px-3 py-1.5 font-semibold focus-within:border-[#e00020] hover:border-[#e00020]">
        🎙️ {voix ? 'Changer la voix off' : 'Ajouter une voix off (fichier audio)'}
        <input
          type="file"
          accept="audio/*"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            setErreur(null);
            decoderAudio(f).then((buffer) => onChange({ nom: f.name, buffer }), (x: Error) => setErreur(x.message));
          }}
        />
      </label>
      {voix && (
        <>
          <span>
            {voix.nom} ({Math.round(voix.buffer.duration)} s)
          </span>
          <button type="button" onClick={() => onChange(null)} className="text-muted underline">
            Retirer
          </button>
          {voix.buffer.duration + 0.4 > duree && <span className="text-danger">La voix est plus longue que la vidéo : elle sera coupée.</span>}
        </>
      )}
      {erreur && (
        <span role="alert" className="text-danger">
          {erreur}
        </span>
      )}
    </div>
  );
}

/** Voile rouge sur ce que TikTok recouvre, à poser sur un aperçu 1080 × 1920. */
export function ZonesTikTok() {
  const h = (v: number) => `${(v / 1920) * 100}%`;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 text-center text-xs font-semibold text-white">
      <div className="absolute inset-x-0 top-0 bg-red-600/40" style={{ height: h(ZONES_SURES.haut) }}>barre du haut</div>
      <div className="absolute inset-x-0 bottom-0 bg-red-600/40" style={{ height: h(ZONES_SURES.bas) }}>description et navigation</div>
      <div className="absolute right-0 bg-red-600/40" style={{ width: `${(ZONES_SURES.droite / 1080) * 100}%`, top: '42%', bottom: h(ZONES_SURES.bas) }}>boutons</div>
    </div>
  );
}
