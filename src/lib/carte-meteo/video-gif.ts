import { lecteurImagesVideo, type ImageVideo } from './video-mp4';

export interface OptionsGif {
  /** Avancement, de 0 à 1. */
  progres?: (part: number) => void;
}

/** Taille d'un GIF : le grand côté ne dépasse pas 960 px (un GIF en 1920 × 1080 serait trop lourd à publier), mêmes proportions que le format. */
export function tailleGif(largeur: number, hauteur: number, grandCote = 960): { largeur: number; hauteur: number } {
  const k = Math.min(1, grandCote / Math.max(largeur, hauteur));
  return { largeur: Math.round(largeur * k), hauteur: Math.round(hauteur * k) };
}

/**
 * GIF animé (boucle sans fin) fait d'une suite d'images fixes ; chacune reste affichée `duree` secondes.
 * Une seule palette de 256 couleurs pour toutes les images, calculée sur un échantillon de chacune : les couleurs ne scintillent pas d'une image à l'autre.
 */
export async function encoderGif(images: ImageVideo[], largeur: number, hauteur: number, options: OptionsGif = {}): Promise<Blob> {
  if (images.length === 0) throw new Error('Aucune image pour le GIF.');
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
  const c = document.createElement('canvas');
  c.width = largeur;
  c.height = hauteur;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canevas indisponible.');
  const lire = lecteurImagesVideo(images);
  const pixelsDe = (im: CanvasImageSource) => {
    ctx.drawImage(im, 0, 0, largeur, hauteur);
    return ctx.getImageData(0, 0, largeur, hauteur).data;
  };

  // 1) Palette commune : un pixel sur trois de chaque image.
  const pas = 3;
  const part = Math.ceil((largeur * hauteur) / pas);
  const echantillon = new Uint8Array(part * 4 * images.length);
  let ecrit = 0;
  for (let k = 0; k < images.length; k++) {
    const d = pixelsDe(await lire(k));
    for (let p = 0; p < largeur * hauteur; p += pas) {
      echantillon[ecrit++] = d[p * 4];
      echantillon[ecrit++] = d[p * 4 + 1];
      echantillon[ecrit++] = d[p * 4 + 2];
      echantillon[ecrit++] = 255;
    }
    options.progres?.((k + 1) / images.length / 3);
    await new Promise((r) => setTimeout(r, 0));
  }
  const palette = quantize(echantillon.subarray(0, ecrit), 256);

  // 2) Les images, chacune avec sa durée d'affichage.
  const gif = GIFEncoder();
  for (let k = 0; k < images.length; k++) {
    const index = applyPalette(pixelsDe(await lire(k)), palette);
    gif.writeFrame(index, largeur, hauteur, { ...(k === 0 ? { palette } : {}), delay: Math.round(images[k].duree * 1000), repeat: 0 });
    options.progres?.(1 / 3 + ((k + 1) / images.length) * (2 / 3));
    await new Promise((r) => setTimeout(r, 0));
  }
  gif.finish();
  return new Blob([gif.bytes() as BlobPart], { type: 'image/gif' });
}
