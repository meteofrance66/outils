import { toJpeg } from 'html-to-image';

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
  // Téléchargement par un objet Blob (et non un gros lien « data: ») : le navigateur garde le nom du fichier et son extension .jpg
  // (avec un lien data:, Edge enregistrait parfois un fichier « <identifiant>.tmp »).
  // (décodage à la main : fetch(data:) serait refusé par la politique de sécurité du site, connect-src.)
  const octets = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  if (dpi) fixerResolution(octets, dpi);
  const blob = new Blob([octets], { type: 'image/jpeg' });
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
