import type { SuiteAnimee } from './ecran-fin';
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo } from 'mediabunny';
import { gifAttendu } from './lien-gif';
import { preparerPisteSon, type MusiqueChoisie } from './video-musique';

/**
 * Une image de la vidéo : ce qu'elle montre et pendant combien de secondes. `canevas`, ou `fichier` (l'image en JPEG ou PNG, décodée au
 * moment de l'encodage) pour les longues animations : cent canevas en 1080 × 1350 prendraient 580 Mo.
 */
export interface ImageVideo {
  canevas?: HTMLCanvasElement;
  fichier?: Blob;
  duree: number;
}

/** Lecture des images d'une vidéo dans l'ordre : les fichiers sont décodés à la demande, trois au plus gardés en même temps. */
export function lecteurImagesVideo(images: ImageVideo[]): (k: number) => Promise<CanvasImageSource> {
  const decodees = new Map<number, Promise<ImageBitmap>>();
  return async (k) => {
    const im = images[k];
    if (im.canevas) return im.canevas;
    if (!im.fichier) throw new Error('Image de la vidéo manquante.');
    for (const [j, p] of decodees) {
      if (j < k - 1) {
        decodees.delete(j);
        p.then((b) => b.close(), () => {});
      }
    }
    let p = decodees.get(k);
    if (!p) {
      p = createImageBitmap(im.fichier);
      decodees.set(k, p);
    }
    return p;
  };
}

export interface OptionsVideo {
  fps?: number;
  /** Durée (s) du fondu enchaîné entre deux images. */
  fondu?: number;
  debit?: number;
  /** Musique ajoutée à la vidéo (aucune par défaut). */
  musique?: MusiqueChoisie | null;
  /** Voix off, dès le début de la vidéo : la musique baisse pendant qu'elle parle. */
  voix?: AudioBuffer | null;
  /** Avancement, de 0 à 1. */
  progres?: (part: number) => void;
  /** Dessiné par-dessus chaque image de la vidéo (neige, pluie… qui passent devant l'écran) ; `t` en secondes. */
  surcouche?: (ctx: CanvasRenderingContext2D, t: number) => void;
  /** Fondu au noir (s) à la fin de la vidéo, surcouche comprise (aucun par défaut). */
  fonduNoir?: number;
}

/**
 * Vidéo MP4 (H.264, 30 images par seconde constantes) faite d'une suite d'images fixes : chacune reste affichée `duree` secondes, avec un
 * fondu enchaîné vers la suivante. Les images sont mises à la taille `largeur` × `hauteur` (nombres pairs) sans déformation.
 */
export async function encoderMp4(images: ImageVideo[], largeur: number, hauteur: number, options: OptionsVideo & { suite?: SuiteAnimee } = {}): Promise<Blob> {
  if (images.length === 0) throw new Error('Aucune image pour la vidéo.');
  const total = images.reduce((s, i) => s + i.duree, 0);
  const fondu = Math.min(options.fondu ?? 0.35, Math.min(...images.map((i) => i.duree)) / 2);
  const lire = lecteurImagesVideo(images);
  const dessiner = (ctx: CanvasRenderingContext2D, im: CanvasImageSource, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.drawImage(im, 0, 0, largeur, hauteur);
    ctx.globalAlpha = 1;
  };
  let image = 0;
  let debutImage = 0;
  return encoderMp4Anime(
    total + (options.suite?.duree ?? 0),
    largeur,
    hauteur,
    async (ctx, t) => {
      while (image < images.length - 1 && t >= debutImage + images[image].duree) {
        debutImage += images[image].duree;
        image++;
      }
      const reste = debutImage + images[image].duree - t;
      dessiner(ctx, await lire(image), 1);
      // Fondu vers l'image suivante pendant la fin de celle-ci.
      if (image < images.length - 1 && reste < fondu) dessiner(ctx, await lire(image + 1), 1 - reste / fondu);
      if (t >= total) options.suite?.dessiner(ctx, t - total);
    },
    options,
  );
}

/**
 * Vidéo MP4 (H.264, 30 images par seconde constantes) de `duree` secondes dont chaque image est dessinée par `dessiner(ctx, t)`
 * (t en secondes, croissant) ; la surcouche et la musique des options sont ajoutées.
 */
export async function encoderMp4Anime(
  duree: number,
  largeur: number,
  hauteur: number,
  dessiner: (ctx: CanvasRenderingContext2D, t: number) => void | Promise<void>,
  options: OptionsVideo = {},
): Promise<Blob> {
  const fps = options.fps ?? 30;
  const debit = options.debit ?? 8_000_000;
  if (!(await canEncodeVideo('avc', { width: largeur, height: hauteur, bitrate: debit }).catch(() => false))) {
    throw new Error("Ce navigateur ne sait pas créer de vidéo MP4 (encodage H.264). Essayez avec Chrome ou Edge à jour.");
  }
  const sortie = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const c = document.createElement('canvas');
  c.width = largeur;
  c.height = hauteur;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canevas indisponible.');
  const source = new CanvasSource(c, { codec: 'avc', bitrate: debit, keyFrameInterval: 1 });
  sortie.addVideoTrack(source, { frameRate: fps });
  const envoyerSon = await preparerPisteSon(sortie, options.musique, duree, options.voix);
  await sortie.start();
  await envoyerSon();

  const nb = Math.round(duree * fps);
  for (let n = 0; n < nb; n++) {
    const t = n / fps;
    ctx.save();
    await dessiner(ctx, t);
    ctx.restore();
    options.surcouche?.(ctx, t);
    const noir = options.fonduNoir ? Math.min(1, Math.max(0, 1 - (duree - t - 1 / fps) / options.fonduNoir)) : 0;
    if (noir > 0) {
      ctx.globalAlpha = noir;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, largeur, hauteur);
      ctx.globalAlpha = 1;
    }
    await source.add(t, 1 / fps);
    if (n % 6 === 0) {
      options.progres?.(n / nb);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  source.close();
  await sortie.finalize();
  return new Blob([sortie.target.buffer!], { type: 'video/mp4' });
}

/** Téléchargement d'un fichier (MP4…) par un objet Blob. */
export function telechargerBlob(blob: Blob, nomFichier: string): void {
  // « Lien du GIF » : mis en ligne au lieu d'être téléchargé.
  if (gifAttendu(blob, nomFichier)) return;
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nomFichier;
  lien.style.display = 'none';
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
