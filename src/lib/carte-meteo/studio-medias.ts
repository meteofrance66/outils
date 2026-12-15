import { ALL_FORMATS, BlobSource, CanvasSink, Input, type WrappedCanvas } from 'mediabunny';
import type { Dessinable } from './studio-video';

/** Fichier importé dans le studio vidéo : image fixe (PNG, JPEG, WebP, SVG), GIF animé ou vidéo (MP4, WebM). */
export interface MediaStudio {
  nom: string;
  type: 'image' | 'gif' | 'video';
  fichier: File;
  w: number;
  h: number;
  /** Durée (s) des GIF et vidéos, 0 pour une image. */
  duree: number;
  image?: CanvasImageSource;
  gif?: { images: ImageBitmap[]; fins: number[] };
  video?: HTMLVideoElement;
  url?: string;
  /** Petite vignette (data:) pour la frise. */
  vignette: string;
}

export const TAILLE_MAX_IMAGE = 40_000_000;
export const TAILLE_MAX_VIDEO = 400_000_000;

function vignette(source: CanvasImageSource, w: number, h: number): string {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 108;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0b1a3a';
  ctx.fillRect(0, 0, c.width, c.height);
  const e = Math.min(c.width / w, c.height / h);
  ctx.drawImage(source, (c.width - w * e) / 2, (c.height - h * e) / 2, w * e, h * e);
  return c.toDataURL('image/jpeg', 0.7);
}

function lireDataUrl(f: File): Promise<string> {
  return new Promise((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => ko(new Error(`Lecture impossible : ${f.name}`));
    r.readAsDataURL(f);
  });
}

interface DecodeurImage {
  tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null };
  decode(o: { frameIndex: number }): Promise<{ image: VideoFrame }>;
  close(): void;
}

async function chargerGif(f: File): Promise<{ images: ImageBitmap[]; fins: number[] } | null> {
  const Decodeur = (globalThis as unknown as { ImageDecoder?: new (o: { data: ArrayBuffer; type: string }) => DecodeurImage }).ImageDecoder;
  if (!Decodeur) return null;
  const dec = new Decodeur({ data: await f.arrayBuffer(), type: 'image/gif' });
  try {
    await dec.tracks.ready;
    const n = Math.min(dec.tracks.selectedTrack?.frameCount ?? 1, 600);
    if (n < 2) return null;
    const images: ImageBitmap[] = [];
    const fins: number[] = [];
    let t = 0;
    for (let i = 0; i < n; i++) {
      const { image } = await dec.decode({ frameIndex: i });
      images.push(await createImageBitmap(image));
      t += Math.max(0.02, (image.duration ?? 100_000) / 1e6);
      fins.push(t);
      image.close();
    }
    return { images, fins };
  } finally {
    dec.close();
  }
}

/** Charge un fichier importé ; lève une erreur claire si le format n'est pas pris en charge ou si le fichier est trop lourd. */
export async function chargerMedia(f: File, nom = f.name): Promise<MediaStudio> {
  const type = f.type || (/\.svg$/i.test(f.name) ? 'image/svg+xml' : '');
  if (type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(f.name)) {
    if (f.size > TAILLE_MAX_VIDEO) throw new Error(`${f.name} : vidéo trop lourde (400 Mo au plus).`);
    const url = URL.createObjectURL(f);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;
    await new Promise<void>((ok, ko) => {
      video.onloadeddata = () => ok();
      video.onerror = () => ko(new Error(`${f.name} : vidéo illisible par ce navigateur.`));
    });
    const w = video.videoWidth || 1920;
    const h = video.videoHeight || 1080;
    return { nom, type: 'video', fichier: f, w, h, duree: Number.isFinite(video.duration) ? video.duration : 10, video, url, vignette: vignette(video, w, h) };
  }
  if (!type.startsWith('image/')) throw new Error(`${f.name} : format non pris en charge (images PNG, JPEG, WebP, SVG, GIF ; vidéos MP4, WebM).`);
  if (f.size > TAILLE_MAX_IMAGE) throw new Error(`${f.name} : image trop lourde (40 Mo au plus).`);
  if (type === 'image/gif') {
    const gif = await chargerGif(f).catch(() => null);
    if (gif) {
      const { width: w, height: h } = gif.images[0];
      return { nom, type: 'gif', fichier: f, w, h, duree: gif.fins[gif.fins.length - 1], gif, vignette: vignette(gif.images[0], w, h) };
    }
  }
  if (type === 'image/svg+xml') {
    const img = new Image();
    img.src = await lireDataUrl(f);
    await img.decode().catch(() => {
      throw new Error(`${f.name} : SVG illisible.`);
    });
    const w = img.naturalWidth || 1600;
    const h = img.naturalHeight || 900;
    return { nom, type: 'image', fichier: f, w, h, duree: 0, image: img, vignette: vignette(img, w, h) };
  }
  const bitmap = await createImageBitmap(f).catch(() => {
    throw new Error(`${f.name} : image illisible.`);
  });
  return { nom, type: 'image', fichier: f, w: bitmap.width, h: bitmap.height, duree: 0, image: bitmap, vignette: vignette(bitmap, bitmap.width, bitmap.height) };
}

export function liberer(m: MediaStudio) {
  if (m.url) URL.revokeObjectURL(m.url);
  m.video?.removeAttribute('src');
  for (const b of m.gif?.images ?? []) b.close();
  if (m.image instanceof ImageBitmap) m.image.close();
}

/** Position (s) dans un GIF ou une vidéo de `duree` s, au temps `tau` de la séquence. */
export function tempsMedia(tau: number, duree: number, vitesse: number, boucle: boolean): number {
  const ts = Math.max(0, tau * vitesse);
  if (duree <= 0) return 0;
  return boucle ? ts % duree : Math.min(ts, Math.max(0, duree - 0.05));
}

/** Image fixe ou image d'un GIF à l'instant `ts`. Pour une vidéo, l'élément <video> (aperçu). */
export function imageApercu(m: MediaStudio, ts: number): Dessinable | null {
  if (m.type === 'image' && m.image) return { source: m.image, w: m.w, h: m.h };
  if (m.type === 'gif' && m.gif) {
    const i = m.gif.fins.findIndex((f) => ts < f);
    return { source: m.gif.images[i < 0 ? m.gif.images.length - 1 : i], w: m.w, h: m.h };
  }
  if (m.video && m.video.readyState >= 2) return { source: m.video, w: m.w, h: m.h };
  return null;
}

/** Lecture image par image d'une vidéo pour l'export (décodage par mediabunny, indépendant de la lecture à l'écran). */
export class LecteurVideo {
  private sink: CanvasSink | null = null;
  private it: AsyncGenerator<WrappedCanvas, void, unknown> | null = null;
  private courant: WrappedCanvas | null = null;
  private suivant: WrappedCanvas | null = null;
  private input: Input | null = null;

  constructor(private fichier: File) {}

  private async ouvrir() {
    this.input = new Input({ source: new BlobSource(this.fichier), formats: ALL_FORMATS });
    const piste = await this.input.getPrimaryVideoTrack();
    if (!piste) throw new Error(`${this.fichier.name} : aucune piste vidéo.`);
    if (!(await piste.canDecode())) throw new Error(`${this.fichier.name} : vidéo non décodable par ce navigateur.`);
    this.sink = new CanvasSink(piste);
  }

  async image(ts: number): Promise<Dessinable | null> {
    if (!this.sink) await this.ouvrir();
    if (!this.it || (this.courant && (ts < this.courant.timestamp - 0.5 || ts > this.courant.timestamp + 2))) {
      await this.it?.return();
      this.it = this.sink!.canvases(ts);
      this.suivant = null;
      const r = await this.it.next();
      this.courant = r.done ? this.courant : r.value;
    }
    for (;;) {
      if (!this.suivant) {
        const r = await this.it.next();
        if (r.done) break;
        this.suivant = r.value;
      }
      if (this.suivant.timestamp <= ts + 1e-4) {
        this.courant = this.suivant;
        this.suivant = null;
      } else break;
    }
    if (!this.courant) return null;
    const c = this.courant.canvas;
    return { source: c as CanvasImageSource, w: c.width, h: c.height };
  }

  async fermer() {
    await this.it?.return().catch(() => undefined);
    this.input?.dispose();
  }
}

export async function decoderAudio(f: File): Promise<AudioBuffer> {
  if (f.size > 40_000_000) throw new Error(`${f.name} : fichier trop lourd (40 Mo au plus).`);
  const ac = new AudioContext();
  try {
    return await ac.decodeAudioData(await f.arrayBuffer());
  } catch {
    throw new Error(`${f.name} : son illisible (MP3, WAV, OGG, M4A).`);
  } finally {
    void ac.close();
  }
}

/** Média image fait d'un canevas ou d'une image déjà décodée (fonds et photos de la bibliothèque). */
export function mediaImage(nom: string, source: CanvasImageSource, w: number, h: number, fichier?: File): MediaStudio {
  return { nom, type: 'image', fichier: fichier ?? new File([], nom), w, h, duree: 0, image: source, vignette: vignette(source, w, h) };
}

/** Image d'un média (première image d'un GIF, image courante d'une vidéo) en JPEG base64 sans préfixe, pour la rédaction du texte par l'IA. */
export function imagePourIA(m: MediaStudio, cote = 1280, qualite = 0.78): string | null {
  const source: CanvasImageSource | undefined = m.image ?? m.gif?.images[0] ?? m.video;
  if (!source || m.w < 2 || m.h < 2) return null;
  const e = Math.min(1, cote / Math.max(m.w, m.h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(m.w * e));
  c.height = Math.max(1, Math.round(m.h * e));
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  try {
    ctx.drawImage(source, 0, 0, c.width, c.height);
  } catch {
    return null;
  }
  return c.toDataURL('image/jpeg', qualite).split(',')[1] ?? null;
}
