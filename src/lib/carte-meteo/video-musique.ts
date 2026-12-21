import { AudioBufferSource, canEncodeAudio, type Output } from 'mediabunny';

/** Musique choisie pour une vidéo : le son décodé et son volume (0 à 1). */
export interface MusiqueChoisie {
  buffer: AudioBuffer;
  volume: number;
}

/**
 * Partie utile d'un morceau (secondes) : sans le silence du début ni la fin qui s'éteint, pour que la reprise s'enchaîne sans trou.
 */
function partieUtile(b: AudioBuffer): { debut: number; fin: number } {
  const pas = Math.max(1, Math.round(b.sampleRate * 0.1));
  const niveaux: number[] = [];
  const canaux = Array.from({ length: b.numberOfChannels }, (_, k) => b.getChannelData(k));
  for (let i = 0; i + pas <= b.length; i += pas) {
    let somme = 0;
    for (const c of canaux) for (let j = i; j < i + pas; j += 4) somme += c[j] * c[j];
    niveaux.push(Math.sqrt((somme * 4) / (pas * canaux.length)));
  }
  // Niveau habituel du morceau, sans compter ses silences : un fichier à moitié vide est rejoué au lieu de laisser un trou.
  const plein = Math.max(0, ...niveaux);
  const sonores = niveaux.filter((n) => n > plein * 0.05).sort((a, c) => a - c);
  const median = sonores[Math.floor(sonores.length / 2)] ?? 0;
  if (!median) return { debut: 0, fin: b.duration };
  const premier = niveaux.findIndex((n) => n > median * 0.1);
  let dernier = niveaux.length - 1;
  while (dernier > 0 && niveaux[dernier] < median * 0.4) dernier--;
  const debut = (premier * pas) / b.sampleRate;
  const fin = Math.min(b.duration, ((dernier + 1) * pas) / b.sampleRate);
  return fin - debut > 1 ? { debut, fin } : { debut: 0, fin: b.duration };
}

/** Musique d'une vidéo : pleine dès la première image, coupée en douceur sur les derniers dixièmes (s), pour ne pas claquer. */
export const MONTEE = 0.03;
export const DESCENTE = 0.4;

/** Joue le morceau de 0 à `duree` vers `sortie`, au volume 1 : rejoué autant de fois qu'il faut, chaque reprise fondue dans la précédente. */
export function jouerEnBoucle(ctx: BaseAudioContext, buffer: AudioBuffer, duree: number, sortie: AudioNode) {
  const { debut, fin } = partieUtile(buffer);
  const long = fin - debut;
  const croise = Math.min(1.2, long / 4);
  // Fondu enchaîné à puissance constante.
  const monte = Float32Array.from({ length: 33 }, (_, k) => Math.sin((k / 32) * (Math.PI / 2)));
  const descend = Float32Array.from(monte).reverse();
  for (let t = 0, k = 0; t < duree; t += long - croise, k++) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    if (k) gain.gain.setValueCurveAtTime(monte, t, croise);
    // La dernière reprise continue jusqu'au bout de la vidéo.
    if (t + long - croise < duree) gain.gain.setValueCurveAtTime(descend, t + long - croise, croise);
    src.connect(gain).connect(sortie);
    src.start(t, debut, long);
  }
}

/** Début de la voix off dans la vidéo (s). */
const DEBUT_VOIX = 0.4;

/**
 * Musique sur toute la vidéo : au volume choisi dès la première image et jusqu'à la dernière (0,4 s de fondu, pour ne pas claquer). Un
 * morceau plus court que la vidéo est rejoué, chaque reprise fondue dans la précédente.
 */
export async function musiqueEntiere(musique: MusiqueChoisie | null, duree: number, voix?: AudioBuffer | null): Promise<AudioBuffer> {
  const SR = 48_000;
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(duree * SR)), SR);
  if (voix) {
    const src = ctx.createBufferSource();
    src.buffer = voix;
    src.connect(ctx.destination);
    src.start(DEBUT_VOIX);
  }
  if (!musique) return ctx.startRendering();
  const { buffer, volume } = musique;
  const general = ctx.createGain();
  general.gain.setValueAtTime(0, 0);
  general.gain.linearRampToValueAtTime(volume, Math.min(MONTEE, duree / 4));
  general.gain.setValueAtTime(volume, Math.max(MONTEE, duree - Math.min(DESCENTE, duree / 4)));
  general.gain.linearRampToValueAtTime(0, duree);
  // Musique baissée pendant la voix, puis remontée.
  const sousVoix = ctx.createGain();
  if (voix) {
    const finVoix = DEBUT_VOIX + voix.duration;
    sousVoix.gain.setValueAtTime(1, 0);
    sousVoix.gain.linearRampToValueAtTime(0.35, DEBUT_VOIX);
    if (finVoix < duree) {
      sousVoix.gain.setValueAtTime(0.35, finVoix);
      sousVoix.gain.linearRampToValueAtTime(1, Math.min(duree, finVoix + 0.6));
    }
  }
  general.connect(sousVoix).connect(ctx.destination);
  jouerEnBoucle(ctx, buffer, duree, general);
  return ctx.startRendering();
}

/**
 * Piste son d'un MP4 : la musique, sur toute la durée de la vidéo.
 * À appeler avant `sortie.start()` ; la fonction rendue envoie le son et s'appelle après. Sans musique ni voix, rien n'est ajouté.
 */
export async function preparerPisteSon(sortie: Output, musique: MusiqueChoisie | null | undefined, duree: number, voix?: AudioBuffer | null): Promise<() => Promise<void>> {
  if (!musique && !voix) return async () => {};
  const son = await musiqueEntiere(musique ?? null, duree, voix);
  const codec = (await canEncodeAudio('aac').catch(() => false)) ? 'aac' : 'opus';
  const source = new AudioBufferSource({ codec, bitrate: 192_000 });
  sortie.addAudioTrack(source);
  return async () => {
    await source.add(son);
    source.close();
  };
}
