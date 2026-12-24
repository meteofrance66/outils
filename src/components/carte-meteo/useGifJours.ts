'use client';

import { useState } from 'react';
import { flushSync } from 'react-dom';
import { encoderGif } from '@/lib/carte-meteo/video-gif';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';

/** GIF « un jour après l'autre » : la page affiche chaque jour à son tour, chacun est capturé, puis tout s'enchaîne en boucle. */
export function useGifJours() {
  const [part, setPart] = useState<number | null>(null);
  const [erreur, setErreur] = useState('');
  const creer = async (jours: string[], montrer: (jour: string) => void, capturer: () => Promise<HTMLCanvasElement>, nomFichier: string, remettre: () => void) => {
    setErreur('');
    setPart(0);
    try {
      const images = [];
      for (let k = 0; k < jours.length; k++) {
        flushSync(() => montrer(jours[k]));
        // Laisse l'aperçu se redessiner et se remettre à l'échelle.
        await new Promise((r) => setTimeout(r, 250));
        images.push({ canevas: await capturer(), duree: k === jours.length - 1 ? 3 : 2 });
        setPart((0.7 * (k + 1)) / jours.length);
      }
      const { width, height } = images[0].canevas;
      telechargerBlob(await encoderGif(images, width, height, { progres: (p) => setPart(0.7 + 0.3 * p) }), nomFichier);
    } catch (e) {
      console.error('GIF jour après jour', e);
      setErreur('Le GIF n’a pas pu être créé. Réessayez dans un instant.');
    } finally {
      remettre();
      setPart(null);
    }
  };
  return { part, erreur, creer };
}
