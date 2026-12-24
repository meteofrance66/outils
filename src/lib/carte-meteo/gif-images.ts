/**
 * Écriture d'un GIF animé, image par image, à partir de pixels déjà lus : une seule palette pour tout le fichier, une trame fixe qui adoucit
 * les dégradés, et seuls les pixels qui changent sont réécrits (les autres sont transparents et laissent voir l'image précédente). Un titre ou
 * un fond de carte immobile ne coûte ainsi presque rien. Aucun accès au navigateur : testé dans scripts/selftest-gif.ts.
 */
type Encodeur = typeof import('gifenc').GIFEncoder;

/** Couleurs de la palette : la 256e place sert à la transparence. */
export const COULEURS_GIF = 255;
/** Un pixel dont la couleur s'écarte de moins que cela (somme des carrés des trois écarts) de celle déjà affichée n'est pas réécrit. */
const ECART_INVISIBLE = 90;
/** Écart à la palette (somme des carrés) à partir duquel la trame mélange deux couleurs voisines. */
const ECART_TRAME = 7;
/** Trame de Bayer 8 × 8 : décalages de -5 à +5 niveaux, toujours les mêmes au même endroit (rien ne scintille). */
const TRAME = (() => {
  let m = [0];
  for (let n = 1; n < 8; n *= 2) {
    const g = new Array<number>(4 * n * n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const v = 4 * m[y * n + x];
        g[y * 2 * n + x] = v;
        g[y * 2 * n + x + n] = v + 2;
        g[(y + n) * 2 * n + x] = v + 3;
        g[(y + n) * 2 * n + x + n] = v + 1;
      }
    m = g;
  }
  return Int8Array.from(m, (v) => Math.round(((v + 0.5) / 64 - 0.5) * 10));
})();
const octet = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

export class FichierGif {
  private readonly gif: ReturnType<Encodeur>;
  private readonly palette: number[][];
  /** Couleur de la palette la plus proche, par couleur arrondie à 6 bits : remplie au fur et à mesure, valable pour tout le fichier. */
  private readonly proches = new Int16Array(1 << 18).fill(-1);
  /** Indice affiché à l'écran en chaque pixel, une fois l'image en attente dessinée. */
  private affiche: Uint8Array | null = null;
  /** Image prête, écrite quand la suivante est différente : une image identique ne fait qu'allonger son temps d'affichage. */
  private attente: { index: Uint8Array; centiemes: number; premiere: boolean } | null = null;
  /** Temps demandé et temps écrit (centièmes de seconde) : l'arrondi d'une image est rattrapé par la suivante. */
  private demande = 0;
  private ecrit = 0;
  images = 0;

  constructor(
    encodeur: Encodeur,
    palette: number[][],
    readonly largeur: number,
    readonly hauteur: number,
  ) {
    this.gif = encodeur();
    this.palette = palette.slice(0, COULEURS_GIF);
    // Cases vides et case transparente : noires, jamais vues.
    while (this.palette.length <= COULEURS_GIF) this.palette.push([0, 0, 0]);
  }

  /** Octets déjà écrits (sans l'image en attente). */
  get poids(): number {
    return this.gif.bytesView().length;
  }

  private proche(r: number, v: number, b: number): number {
    const cle = ((r >> 2) << 12) | ((v >> 2) << 6) | (b >> 2);
    let i = this.proches[cle];
    if (i >= 0) return i;
    const [cr, cv, cb] = [(r & ~3) + 1.5, (v & ~3) + 1.5, (b & ~3) + 1.5];
    let mieux = Infinity;
    for (let k = 0; k < COULEURS_GIF; k++) {
      const p = this.palette[k];
      const e = (p[0] - cr) ** 2 + (p[1] - cv) ** 2 + (p[2] - cb) ** 2;
      if (e < mieux) {
        mieux = e;
        i = k;
      }
    }
    this.proches[cle] = i;
    return i;
  }

  /** Ajoute une image (pixels RVBA, largeur × hauteur) affichée `secondes`. */
  ajouter(rvba: Uint8ClampedArray | Uint8Array, secondes: number): void {
    this.demande += secondes * 100;
    const centiemes = Math.max(2, Math.round(this.demande) - this.ecrit);
    this.ecrit += centiemes;
    const { palette, largeur, hauteur } = this;
    const premiere = !this.affiche;
    const affiche = (this.affiche ??= new Uint8Array(largeur * hauteur));
    const index = new Uint8Array(largeur * hauteur);
    let changes = 0;
    for (let y = 0, p = 0, o = 0; y < hauteur; y++) {
      const ligne = (y & 7) << 3;
      for (let x = 0; x < largeur; x++, p++, o += 4) {
        const r = rvba[o];
        const v = rvba[o + 1];
        const b = rvba[o + 2];
        if (!premiere) {
          const c = palette[affiche[p]];
          if ((r - c[0]) * (r - c[0]) + (v - c[1]) * (v - c[1]) + (b - c[2]) * (b - c[2]) < ECART_INVISIBLE) {
            index[p] = COULEURS_GIF;
            continue;
          }
        }
        let i = this.proche(r, v, b);
        const c = palette[i];
        if ((r - c[0]) * (r - c[0]) + (v - c[1]) * (v - c[1]) + (b - c[2]) * (b - c[2]) > ECART_TRAME) {
          const d = TRAME[ligne | (x & 7)];
          i = this.proche(octet(r + d), octet(v + d), octet(b + d));
        }
        if (!premiere && i === affiche[p]) {
          index[p] = COULEURS_GIF;
          continue;
        }
        index[p] = affiche[p] = i;
        changes++;
      }
    }
    if (!changes) {
      this.attente!.centiemes += centiemes;
      return;
    }
    this.ecrire();
    this.attente = { index, centiemes, premiere };
  }

  private ecrire(): void {
    const a = this.attente;
    if (!a) return;
    const delay = a.centiemes * 10;
    this.gif.writeFrame(a.index, this.largeur, this.hauteur, a.premiere ? { palette: this.palette, delay, repeat: 0, dispose: 1 } : { delay, transparent: true, transparentIndex: COULEURS_GIF, dispose: 1 });
    this.images++;
    this.attente = null;
  }

  finir(): Uint8Array {
    this.ecrire();
    this.gif.finish();
    return this.gif.bytes();
  }
}

/** Réglages d'un GIF : nombre d'images et grand côté (px). */
export interface ReglageGif {
  nombre: number;
  cote: number;
}

/**
 * Réglage à essayer ensuite quand le GIF s'annonce trop lourd : le poids suit à peu près le nombre d'images et la surface, on prend un peu sur
 * les deux, sans descendre sous le minimum. null s'il convient (10 % de marge) ou si l'on ne peut plus réduire.
 */
export function reglageSuivant(actuel: ReglageGif, poidsPrevu: number, poidsMax: number, minimum: ReglageGif): ReglageGif | null {
  if (poidsPrevu <= poidsMax * 1.1) return null;
  const voulu = (poidsMax / poidsPrevu) * 0.92;
  const nombre = Math.min(actuel.nombre, Math.max(minimum.nombre, Math.round(actuel.nombre * Math.sqrt(voulu))));
  const surface = Math.min(1, (voulu * actuel.nombre) / nombre);
  const cote = Math.min(actuel.cote, Math.max(minimum.cote, Math.floor((actuel.cote * Math.sqrt(surface)) / 20) * 20));
  return nombre === actuel.nombre && cote === actuel.cote ? null : { nombre, cote };
}
