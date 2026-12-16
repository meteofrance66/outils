import { AudioBufferSource, canEncodeAudio, type Output } from 'mediabunny';
import { mixerAudio } from './studio-video';

/** Musique choisie pour une vidéo : le son décodé et son volume (0 à 1). */
export interface MusiqueChoisie {
  buffer: AudioBuffer;
  volume: number;
}

/**
 * Piste son d'un MP4 : la musique, en boucle si elle est plus courte que la vidéo, avec un fondu au début et à la fin.
 * À appeler avant `sortie.start()` ; la fonction rendue envoie le son et s'appelle après. Sans musique, rien n'est ajouté.
 */
export async function preparerPisteSon(sortie: Output, musique: MusiqueChoisie | null | undefined, duree: number): Promise<() => Promise<void>> {
  if (!musique) return async () => {};
  const son = await mixerAudio(duree, { voix: [], musique });
  if (!son) return async () => {};
  const codec = (await canEncodeAudio('aac').catch(() => false)) ? 'aac' : 'opus';
  const source = new AudioBufferSource({ codec, bitrate: 192_000 });
  sortie.addAudioTrack(source);
  return async () => {
    await source.add(son);
    source.close();
  };
}
