import { encoderMp4Anime, lecteurImagesVideo, type ImageVideo, type OptionsVideo } from './video-mp4';
import type { SuiteAnimee } from './ecran-fin';
import { COULEURS_GIF, FichierGif, reglageSuivant, type ReglageGif } from './gif-images';

export interface OptionsGif {
  /** Avancement, de 0 à 1. */
  progres?: (part: number) => void;
}

/** Taille d'un GIF : le grand côté ne dépasse pas 960 px (un GIF en 1920 × 1080 serait trop lourd à publier), mêmes proportions que le format. */
export function tailleGif(largeur: number, hauteur: number, grandCote = 960): { largeur: number; hauteur: number } {
  const k = Math.min(1, grandCote / Math.max(largeur, hauteur));
  return { largeur: Math.round(largeur * k), hauteur: Math.round(hauteur * k) };
}

const souffler = () => new Promise((r) => setTimeout(r, 0));

function toile(largeur: number, hauteur: number, relue: boolean): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = largeur;
  c.height = hauteur;
  const ctx = c.getContext('2d', { willReadFrequently: relue });
  if (!ctx) throw new Error('Canevas indisponible.');
  return ctx;
}

/**
 * GIF animé (boucle sans fin) fait d'une suite d'images fixes ; chacune reste affichée `duree` secondes.
 * Une seule palette pour toutes les images, calculée sur un échantillon de chacune : les couleurs ne scintillent pas d'une image à l'autre.
 */
export async function encoderGif(images: ImageVideo[], largeur: number, hauteur: number, options: OptionsGif & { suite?: SuiteAnimee } = {}): Promise<Blob> {
  if (images.length === 0) throw new Error('Aucune image pour le GIF.');
  const { GIFEncoder, quantize } = await import('gifenc');
  const ctx = toile(largeur, hauteur, true);
  const lire = lecteurImagesVideo(images);
  const pixelsDe = (im: CanvasImageSource) => {
    ctx.drawImage(im, 0, 0, largeur, hauteur);
    return ctx.getImageData(0, 0, largeur, hauteur).data;
  };

  // Écran de fin, par-dessus la dernière image : dix images par seconde, puis une seule quand plus rien ne bouge.
  const { suite } = options;
  const instants = suite ? Array.from({ length: Math.round(suite.immobile * 10) }, (_, k) => k / 10) : [];
  const pixelsSuite = async (t: number) => {
    ctx.drawImage(await lire(images.length - 1), 0, 0, largeur, hauteur);
    suite!.dessiner(ctx, t);
    return ctx.getImageData(0, 0, largeur, hauteur).data;
  };

  // 1) Palette commune : un pixel sur trois de chaque image.
  const pas = 3;
  const part = Math.ceil((largeur * hauteur) / pas);
  const vues = images.length + (suite ? 1 : 0);
  const echantillon = new Uint8Array(part * 4 * vues);
  let ecrit = 0;
  for (let k = 0; k < vues; k++) {
    const d = k < images.length ? pixelsDe(await lire(k)) : await pixelsSuite(suite!.immobile);
    for (let p = 0; p < largeur * hauteur; p += pas) {
      echantillon[ecrit++] = d[p * 4];
      echantillon[ecrit++] = d[p * 4 + 1];
      echantillon[ecrit++] = d[p * 4 + 2];
      echantillon[ecrit++] = 255;
    }
    options.progres?.((k + 1) / vues / 3);
    await souffler();
  }
  const palette = quantize(echantillon.subarray(0, ecrit), COULEURS_GIF);

  // 2) Les images, chacune avec sa durée d'affichage.
  const gif = new FichierGif(GIFEncoder, palette, largeur, hauteur);
  for (let k = 0; k < images.length; k++) {
    gif.ajouter(pixelsDe(await lire(k)), images[k].duree);
    options.progres?.(1 / 3 + ((k + 1) / (images.length + instants.length)) * (2 / 3));
    await souffler();
  }
  for (let k = 0; k < instants.length; k++) {
    gif.ajouter(await pixelsSuite(instants[k]), 0.1);
    options.progres?.(1 / 3 + ((images.length + k + 1) / (images.length + instants.length)) * (2 / 3));
    await souffler();
  }
  if (suite) gif.ajouter(await pixelsSuite(suite.immobile), suite.duree - suite.immobile);
  return new Blob([gif.finir() as BlobPart], { type: 'image/gif' });
}

/** Durée (s) au-delà de laquelle un GIF serait trop lourd ou trop saccadé. */
export const DUREE_MAX_GIF = 90;

export interface OptionsGifAnime extends OptionsGif {
  /** Poids visé (octets) : 15 Mo, la limite de X. Au-delà, le GIF est refait avec moins d'images et plus petit. */
  poidsMax?: number;
  /** Dessiné par-dessus chaque image (neige, pluie…), comme pour le MP4. */
  surcouche?: (ctx: CanvasRenderingContext2D, t: number) => void;
}

/**
 * GIF animé (sans son, boucle sans fin) d'une vidéo dont chaque image est dessinée par `dessiner(ctx, t)`, comme `encoderMp4Anime` : les mêmes
 * arguments donnent l'un ou l'autre. La vidéo est parcourue deux fois (quelques images pour choisir les couleurs, puis toutes) : l'image ne doit
 * dépendre que de `t`.
 */
export async function encoderGifAnime(
  duree: number,
  largeur: number,
  hauteur: number,
  dessiner: (ctx: CanvasRenderingContext2D, t: number) => void | Promise<void>,
  options: OptionsGifAnime = {},
): Promise<Blob> {
  if (duree > DUREE_MAX_GIF) throw new Error(`Vidéo trop longue pour un GIF : ${DUREE_MAX_GIF} secondes au plus. Raccourcissez-la, ou choisissez le MP4.`);
  const { GIFEncoder, quantize } = await import('gifenc');
  const poidsMax = options.poidsMax ?? 15_000_000;
  // Dix images par seconde et 960 px au départ ; 90 images et 480 px au moins, s'il faut alléger.
  let reglage: ReglageGif = { nombre: Math.max(2, Math.min(300, Math.round(duree * 10))), cote: Math.min(960, Math.max(largeur, hauteur)) };
  const minimum: ReglageGif = { nombre: Math.min(90, reglage.nombre), cote: Math.min(480, reglage.cote) };
  // Dessin à la taille de la vidéo, puis réduction : les textes gardent leur netteté.
  const plein = toile(largeur, hauteur, false);
  const image = async (t: number) => {
    plein.save();
    await dessiner(plein, t);
    plein.restore();
    options.surcouche?.(plein, t);
  };
  // 1) Couleurs : une douzaine d'images réparties sur la vidéo, réduites.
  const vues = Math.min(12, reglage.nombre);
  const pl = Math.max(2, Math.round((largeur * 420) / Math.max(largeur, hauteur)));
  const ph = Math.max(2, Math.round((hauteur * 420) / Math.max(largeur, hauteur)));
  const petit = toile(pl, ph, true);
  petit.imageSmoothingQuality = 'medium';
  const echantillon = new Uint8Array(pl * ph * 4 * vues);
  for (let q = 0; q < vues; q++) {
    await image((q * Math.max(0, duree - 0.02)) / Math.max(1, vues - 1));
    petit.drawImage(plein.canvas, 0, 0, pl, ph);
    const d = petit.getImageData(0, 0, pl, ph).data;
    for (let o = 3; o < d.length; o += 4) d[o] = 255;
    echantillon.set(d, q * pl * ph * 4);
    options.progres?.(((q + 1) / vues) * 0.1);
    await souffler();
  }
  const palette = quantize(echantillon, COULEURS_GIF);

  // 2) Toutes les images ; si le fichier s'annonce trop lourd, on recommence plus petit.
  for (;;) {
    const { nombre, cote } = reglage;
    const pas = duree / nombre;
    const taille = tailleGif(largeur, hauteur, cote);
    const ctx = toile(taille.largeur, taille.hauteur, true);
    ctx.imageSmoothingQuality = 'high';
    const gif = new FichierGif(GIFEncoder, palette, taille.largeur, taille.hauteur);
    let suivant: ReglageGif | null = null;
    for (let k = 0; k < nombre; k++) {
      // La dernière image montre la toute fin de la vidéo.
      await image(k === nombre - 1 ? Math.max(0, duree - 0.02) : k * pas);
      ctx.drawImage(plein.canvas, 0, 0, taille.largeur, taille.hauteur);
      gif.ajouter(ctx.getImageData(0, 0, taille.largeur, taille.hauteur).data, pas);
      // Déjà trop lourd avant la fin : inutile de continuer avec ce réglage.
      if (gif.poids > poidsMax * 1.1) {
        suivant = reglageSuivant(reglage, (gif.poids * nombre) / (k + 1), poidsMax, minimum);
        if (suivant) break;
      }
      options.progres?.(0.1 + ((k + 1) / nombre) * 0.9);
      await souffler();
    }
    if (!suivant) {
      const octets = gif.finir();
      suivant = reglageSuivant(reglage, octets.length, poidsMax, minimum);
      if (!suivant) return new Blob([octets as BlobPart], { type: 'image/gif' });
    }
    reglage = suivant;
  }
}

export type SortieVideo = 'mp4' | 'gif';

/** La même animation en vidéo MP4 (avec son) ou en GIF animé (sans son, ni fondu au noir). */
export function encoderAnime(sortie: SortieVideo, duree: number, largeur: number, hauteur: number, dessiner: (ctx: CanvasRenderingContext2D, t: number) => void | Promise<void>, options: OptionsVideo = {}): Promise<Blob> {
  if (sortie === 'gif') return encoderGifAnime(duree, largeur, hauteur, dessiner, { surcouche: options.surcouche, progres: options.progres });
  return encoderMp4Anime(duree, largeur, hauteur, dessiner, options);
}

/** « Encodage de la vidéo… 42 % » ou « Création du GIF… 42 % ». */
export const avancementVideo = (sortie: SortieVideo, part: number) => `${sortie === 'gif' ? 'Création du GIF' : 'Encodage de la vidéo'}… ${Math.round(part * 100)} %`;
