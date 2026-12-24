import { toCanvas, toJpeg } from 'html-to-image';

/** Pixel transparent, pour les tuiles absentes. */
const VIDE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const versDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resolve(String(lecteur.result));
    lecteur.onerror = () => reject(lecteur.error);
    lecteur.readAsDataURL(blob);
  });

/**
 * Les tuiles du fond (éléments SVG <image> pointant vers l'IGN) ne sont pas recopiées par html-to-image : on les
 * remplace temporairement par des données locales (data:) le temps de l'export. Retourne la fonction de remise en état.
 */
async function integrerTuiles(noeud: HTMLElement): Promise<() => void> {
  const images = Array.from(noeud.querySelectorAll<SVGImageElement>('image')).filter((i) => (i.getAttribute('href') ?? '').startsWith('http'));
  const originaux = new Map<SVGImageElement, string>();
  await Promise.all(
    images.map(async (image) => {
      const url = image.getAttribute('href') as string;
      try {
        const reponse = await fetch(url, { mode: 'cors', signal: AbortSignal.timeout(15_000) });
        const data = reponse.ok ? await versDataUrl(await reponse.blob()) : VIDE;
        originaux.set(image, url);
        image.setAttribute('href', data);
      } catch {
        // Tuile indisponible (hors couverture, réseau) : on met une image vide pour ne pas faire échouer l'export.
        originaux.set(image, url);
        image.setAttribute('href', VIDE);
      }
    })
  );
  return () => originaux.forEach((url, image) => image.setAttribute('href', url));
}

/** Résolution (points par pouce) dans l'en-tête JFIF d'un JPG : FF D8 FF E0 · longueur · « JFIF » 00 · version · unité · densités X et Y. */
function fixerResolution(octets: Uint8Array, dpi: number): void {
  const jfif = octets[0] === 0xff && octets[1] === 0xd8 && octets[2] === 0xff && octets[3] === 0xe0 && octets[6] === 0x4a && octets[7] === 0x46 && octets[8] === 0x49 && octets[9] === 0x46;
  if (!jfif) return;
  octets[13] = 1;
  octets[14] = dpi >> 8;
  octets[15] = dpi & 255;
  octets[16] = dpi >> 8;
  octets[17] = dpi & 255;
}

/**
 * Exporte la carte en JPG (1,5 × la taille logique : 1280 × 720 → 1920 × 1080). La carte est affichée
 * réduite par une transformation CSS selon la largeur d'écran : on la neutralise sur le clone exporté. `ratio` : taille exportée / taille
 * logique ; `dpi` : résolution inscrite dans le fichier (impression).
 */
export async function exporterEnJpg(noeud: HTMLElement, nomFichier: string, largeur: number, hauteur: number, fond = '#0b2a4a', ratio = 1.5, dpi?: number): Promise<void> {
  document.documentElement.classList.add('cmap-export-en-cours');
  const remettre = await integrerTuiles(noeud);
  let dataUrl: string;
  try {
    dataUrl = await Promise.race([
      toJpeg(noeud, {
        quality: 0.93,
        pixelRatio: ratio,
        width: largeur,
        height: hauteur,
        // Couleur du fond de l'image : html-to-image l'applique à la planche et remplace donc un fond uni de la planche (un dégradé, lui, reste dessus).
        backgroundColor: fond,
        // Boutons d'édition (suppression d'un picto ajouté…) : jamais sur l'image.
        filter: (n) => !(n instanceof Element && n.classList.contains('cmap-sans-export')),
        style: { transform: 'none', transformOrigin: 'top left' },
      }),
      new Promise<never>((_, rejeter) => setTimeout(() => rejeter(new Error("Délai dépassé pendant l'export")), 60_000)),
    ]);
  } finally {
    document.documentElement.classList.remove('cmap-export-en-cours');
    remettre();
  }
  telecharger(Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0)), nomFichier, dpi);
}

/**
 * Image de la carte sous forme de canevas (pour une vidéo, image par image) : mêmes réglages que l'export JPG. `ratio` : taille du canevas /
 * taille logique de la carte.
 */
export async function capturerCanevas(noeud: HTMLElement, largeur: number, hauteur: number, ratio: number, fond: string): Promise<HTMLCanvasElement> {
  document.documentElement.classList.add('cmap-export-en-cours');
  const remettre = await integrerTuiles(noeud);
  try {
    return await Promise.race([
      toCanvas(noeud, {
        pixelRatio: ratio,
        width: largeur,
        height: hauteur,
        backgroundColor: fond,
        filter: (n) => !(n instanceof Element && n.classList.contains('cmap-sans-export')),
        style: { transform: 'none', transformOrigin: 'top left' },
      }),
      new Promise<never>((_, rejeter) => setTimeout(() => rejeter(new Error("Délai dépassé pendant la capture d'une image")), 60_000)),
    ]);
  } finally {
    document.documentElement.classList.remove('cmap-export-en-cours');
    remettre();
  }
}

/**
 * Texte libre posé sur une carte dessinée dans un canevas (vidéo) : la seule couche de texte, sur fond transparent, à recopier sur chaque
 * image. `noeud` : le conteneur du canevas, à la taille logique de l'affiche ; null s'il n'y a aucun texte posé.
 */
export async function capturerCalqueTexte(noeud: HTMLElement, largeur: number, hauteur: number, ratio: number): Promise<HTMLCanvasElement | null> {
  if (!noeud.querySelector('.cmap-annotation')) return null;
  document.documentElement.classList.add('cmap-export-en-cours');
  try {
    return await toCanvas(noeud, {
      pixelRatio: ratio,
      width: largeur,
      height: hauteur,
      filter: (n) => !(n instanceof HTMLCanvasElement) && !(n instanceof Element && n.classList.contains('cmap-sans-export')),
      style: { transform: 'none', transformOrigin: 'top left' },
    });
  } finally {
    document.documentElement.classList.remove('cmap-export-en-cours');
  }
}

/** Téléchargement d'un JPG par un objet Blob (et non un gros lien « data: ») : le navigateur garde le nom du fichier et son extension .jpg
 *  (avec un lien data:, Edge enregistrait parfois un fichier « <identifiant>.tmp »). */
function telecharger(octets: Uint8Array, nomFichier: string, dpi?: number): void {
  if (dpi) fixerResolution(octets, dpi);
  const blob = new Blob([octets as BlobPart], { type: 'image/jpeg' });
  const adresse = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = adresse;
  lien.download = nomFichier.endsWith('.jpg') ? nomFichier : `${nomFichier}.jpg`;
  lien.style.display = 'none';
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(adresse), 60_000);
}

/** Couleur de fond d'un élément (la sienne, ou celle d'un parent) ; `defaut` si rien d'opaque. */
function fondDe(noeud: HTMLElement, defaut: string): string {
  for (let n: HTMLElement | null = noeud; n; n = n.parentElement) {
    const c = getComputedStyle(n).backgroundColor;
    const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(c);
    if (m && (m[4] === undefined || Number(m[4]) > 0.98)) return `rgb(${m[1]}, ${m[2]}, ${m[3]})`;
  }
  return defaut;
}

/** Couleur d'un bord de l'image si elle y est uniforme (cinq points échantillonnés à 3 px du bord), sinon null. */
function couleurDeBord(image: HTMLCanvasElement, bord: 'haut' | 'bas' | 'gauche' | 'droite'): string | null {
  const ctx = image.getContext('2d');
  if (!ctx || image.width < 12 || image.height < 12) return null;
  const points = [0.15, 0.3, 0.5, 0.7, 0.85].map((t) => {
    const x = bord === 'gauche' ? 3 : bord === 'droite' ? image.width - 4 : Math.round(t * image.width);
    const y = bord === 'haut' ? 3 : bord === 'bas' ? image.height - 4 : Math.round(t * image.height);
    return ctx.getImageData(x, y, 1, 1).data;
  });
  const canal = (i: number) => points.map((p) => p[i]);
  const ecart = Math.max(...[0, 1, 2].map((i) => Math.max(...canal(i)) - Math.min(...canal(i))));
  if (ecart > 20 || points.some((p) => p[3] < 250)) return null;
  const moyenne = [0, 1, 2].map((i) => Math.round(canal(i).reduce((a, b) => a + b, 0) / points.length));
  return `rgb(${moyenne.join(', ')})`;
}

export interface SortieJpg {
  /** Taille de l'image exportée, en pixels. */
  largeur: number;
  hauteur: number;
  /** Résolution inscrite dans le fichier (presse imprimée). */
  dpi?: number;
}

/**
 * Exporte l'image dans un cadre de taille exacte (`sortie`), quelle que soit la proportion de l'image : si elle diffère de celle du cadre,
 * l'image est mise à l'échelle sans déformation ni rognage (toutes les données restent visibles) et centrée sur un fond uni de sa couleur,
 * avec une marge. L'image est dessinée directement à la taille finale (pas d'agrandissement après coup, donc pas de flou).
 */
export async function exporterAuFormat(noeud: HTMLElement, nomFichier: string, largeur: number, hauteur: number, sortie: SortieJpg, fond?: string): Promise<void> {
  const cadre = await cadrerAuFormat(noeud, largeur, hauteur, sortie, fond);
  const blob = await new Promise<Blob | null>((resolve) => cadre.toBlob(resolve, 'image/jpeg', 0.93));
  if (!blob) throw new Error("L'image n'a pas pu être encodée");
  telecharger(new Uint8Array(await blob.arrayBuffer()), nomFichier, sortie.dpi);
}

/** La même image dans son cadre, sous forme de canevas (GIF jour après jour). */
export async function cadrerAuFormat(noeud: HTMLElement, largeur: number, hauteur: number, sortie: SortieJpg, fond?: string): Promise<HTMLCanvasElement> {
  const couleur = fond ?? fondDe(noeud, '#0b2a4a');
  const memeProportion = Math.abs(largeur / hauteur - sortie.largeur / sortie.hauteur) < 0.02;
  const marge = memeProportion ? 0 : Math.round(Math.min(sortie.largeur, sortie.hauteur) * 0.04);
  const echelle = Math.min((sortie.largeur - 2 * marge) / largeur, (sortie.hauteur - 2 * marge) / hauteur);
  const lw = Math.round(largeur * echelle);
  const lh = Math.round(hauteur * echelle);

  document.documentElement.classList.add('cmap-export-en-cours');
  const remettre = await integrerTuiles(noeud);
  let image: HTMLCanvasElement;
  try {
    image = await Promise.race([
      toCanvas(noeud, {
        pixelRatio: echelle,
        width: largeur,
        height: hauteur,
        backgroundColor: couleur,
        filter: (n) => !(n instanceof Element && n.classList.contains('cmap-sans-export')),
        style: { transform: 'none', transformOrigin: 'top left' },
      }),
      new Promise<never>((_, rejeter) => setTimeout(() => rejeter(new Error("Délai dépassé pendant l'export")), 60_000)),
    ]);
  } finally {
    document.documentElement.classList.remove('cmap-export-en-cours');
    remettre();
  }

  const cadre = document.createElement('canvas');
  cadre.width = sortie.largeur;
  cadre.height = sortie.hauteur;
  const ctx = cadre.getContext('2d');
  if (!ctx) throw new Error("Le navigateur ne sait pas fabriquer l'image");
  ctx.fillStyle = couleur;
  ctx.fillRect(0, 0, cadre.width, cadre.height);
  const x0 = Math.round((sortie.largeur - lw) / 2);
  const y0 = Math.round((sortie.hauteur - lh) / 2);
  // Marges : si le bord de l'image est d'une seule couleur (planche à fond uni ou dégradé), la marge la prolonge, sans couture ; sinon, fond uni.
  const bandes: [string, number, number, number, number][] = [
    ['haut', 0, 0, sortie.largeur, y0],
    ['bas', 0, y0 + lh, sortie.largeur, sortie.hauteur - y0 - lh],
    ['gauche', 0, y0, x0, lh],
    ['droite', x0 + lw, y0, sortie.largeur - x0 - lw, lh],
  ];
  for (const [bord, bx, by, bw, bh] of bandes) {
    const c = bw > 0 && bh > 0 ? couleurDeBord(image, bord as 'haut' | 'bas' | 'gauche' | 'droite') : null;
    if (!c) continue;
    ctx.fillStyle = c;
    ctx.fillRect(bx, by, bw, bh);
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, x0, y0, lw, lh);
  return cadre;
}

const TABLE_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(octets: Uint8Array): number {
  let c = 0xffffffff;
  for (const o of octets) c = TABLE_CRC[(c ^ o) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Résolution (points par pouce) d'un PNG : bloc « pHYs » inséré après l'en-tête IHDR (33 premiers octets). */
function pngAvecResolution(octets: Uint8Array, dpi: number): Uint8Array<ArrayBuffer> {
  const png = octets[0] === 0x89 && octets[1] === 0x50 && octets[2] === 0x4e && octets[3] === 0x47;
  if (!png) return new Uint8Array(octets);
  const parMetre = Math.round(dpi / 0.0254);
  const bloc = new Uint8Array(21);
  const vue = new DataView(bloc.buffer);
  vue.setUint32(0, 9);
  bloc.set([0x70, 0x48, 0x59, 0x73], 4); // « pHYs »
  vue.setUint32(8, parMetre);
  vue.setUint32(12, parMetre);
  bloc[16] = 1; // unité : le mètre
  vue.setUint32(17, crc32(bloc.subarray(4, 17)));
  const sortie = new Uint8Array(octets.length + bloc.length);
  sortie.set(octets.subarray(0, 33), 0);
  sortie.set(bloc, 33);
  sortie.set(octets.subarray(33), 33 + bloc.length);
  return sortie;
}

/** Télécharge un canevas déjà dessiné (images tracées directement, sans passer par une capture de la page), en PNG ou en JPG. */
export async function exporterCanevas(canevas: HTMLCanvasElement, nomFichier: string, type: 'png' | 'jpg' = 'jpg', dpi?: number): Promise<void> {
  const blob = await new Promise<Blob | null>((resolve) => canevas.toBlob(resolve, type === 'png' ? 'image/png' : 'image/jpeg', type === 'png' ? undefined : 0.95));
  if (!blob) throw new Error("L'image n'a pas pu être encodée");
  let octets = new Uint8Array(await blob.arrayBuffer());
  if (type === 'jpg') {
    telecharger(octets, nomFichier, dpi);
    return;
  }
  if (dpi) octets = pngAvecResolution(octets, dpi);
  const adresse = URL.createObjectURL(new Blob([octets as BlobPart], { type: 'image/png' }));
  const lien = document.createElement('a');
  lien.href = adresse;
  lien.download = nomFichier.endsWith('.png') ? nomFichier : `${nomFichier}.png`;
  lien.style.display = 'none';
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(adresse), 60_000);
}
