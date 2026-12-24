import { ALT_MAX, decoderRelief, NX, NY, NZ, type CadreRelief } from './calcul';
import type { Vue3D } from './secteurs';

/**
 * Dessin du relief en 3D (WebGL 2) : photo aérienne drapée, lumière d'hiver avec ombres portées, neige d'après l'épaisseur à chaque point et à
 * chaque altitude. Le dessin se fait dans un canevas caché, recopié sur l'affiche : aperçu, JPG, MP4 et GIF montrent la même image.
 */
export interface Relief3D {
  cadre: CadreRelief;
  alt: Int16Array;
  /** Pixels du relief par mètre, exagération comprise. */
  echelle: number;
}
export type Rendu = 'realiste' | 'epaisseur';

export async function chargerRelief3D(id: string, cadre: CadreRelief, exageration: number): Promise<Relief3D> {
  const r = await fetch(`/geo/neige-3d/${id}.bin`);
  if (!r.ok || !r.body) throw new Error('Relief indisponible.');
  const octets = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (cadre.y + cadre.h / 2)) / (256 * 2 ** cadre.z))));
  return { cadre, alt: decoderRelief(octets, cadre.l, cadre.h), echelle: ((256 * 2 ** cadre.z) / (40_075_017 * Math.cos(lat))) * exageration };
}
export async function chargerPhoto(id: string): Promise<HTMLImageElement> {
  const im = new Image();
  im.src = `/geo/neige-3d/${id}.webp`;
  await new Promise((ok, non) => {
    im.onload = ok;
    im.onerror = () => non(new Error('Photo indisponible.'));
  });
  return im;
}

/** Altitude (m) à une position du secteur (0 à 1). */
export function altitudeEn(r: Relief3D, u: number, v: number): number {
  const { l, h } = r.cadre;
  const x = Math.max(0, Math.min(l - 1.001, u * l - 0.5));
  const y = Math.max(0, Math.min(h - 1.001, v * h - 0.5));
  const i = Math.floor(x);
  const j = Math.floor(y);
  const o = j * l + i;
  const a = r.alt[o] + (r.alt[o + 1] - r.alt[o]) * (x - i);
  const b = r.alt[o + l] + (r.alt[o + l + 1] - r.alt[o + l]) * (x - i);
  return a + (b - a) * (y - j);
}

type V3 = [number, number, number];
/** Demi-ouverture verticale de l'objectif (tangente). */
const OUVERTURE = 0.27;

/** Appareil : position, axes et projection. Unité : la plus grande dimension du secteur ; x vers l'est, y vers le haut, z vers le sud. */
export class Appareil {
  readonly oeil: V3;
  readonly avant: V3;
  readonly droite: V3;
  readonly haut: V3;
  readonly unite: number;
  readonly cible: V3;
  /** `centre` : où tombe le milieu du secteur dans l'image (0 à 1). */
  constructor(readonly relief: Relief3D, vue: Vue3D, readonly largeur: number, readonly hauteur: number, readonly centre: [number, number]) {
    const { l, h, min, max } = relief.cadre;
    this.unite = Math.max(l, h);
    this.cible = [0, ((Math.max(0, min) * 0.6 + max * 0.4) * relief.echelle) / this.unite, 0];
    const rapport = largeur / hauteur;
    // Image en hauteur : on s'approche et on monte un peu, quitte à couper les bords, pour que la montagne remplisse l'affiche.
    const enHauteur = rapport < 1;
    const recul = vue.distance * Math.max((enHauteur ? 0.76 : 0.98) / (2 * OUVERTURE * rapport), 0.8 / (2 * OUVERTURE));
    const a = (vue.azimut * Math.PI) / 180;
    const e = ((vue.hauteur + (enHauteur ? 7 : 0)) * Math.PI) / 180;
    this.avant = [-Math.sin(a) * Math.cos(e), -Math.sin(e), Math.cos(a) * Math.cos(e)];
    this.oeil = this.cible.map((c, i) => c - this.avant[i] * recul) as V3;
    this.droite = [-Math.cos(a), 0, -Math.sin(a)];
    const [d, f] = [this.droite, this.avant];
    this.haut = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]];
  }
  /** Point du secteur (0 à 1) et altitude (m) dans l'espace. */
  monde(u: number, v: number, alt: number): V3 {
    const { l, h } = this.relief.cadre;
    return [((u - 0.5) * l) / this.unite, (alt * this.relief.echelle) / this.unite, ((v - 0.5) * h) / this.unite];
  }
  /** Position dans l'image (pixels) et profondeur. */
  projeter(p: V3): { x: number; y: number; z: number } {
    const q = p.map((x, i) => x - this.oeil[i]);
    const s = (a: V3) => q[0] * a[0] + q[1] * a[1] + q[2] * a[2];
    const z = s(this.avant);
    const k = this.hauteur / 2 / (OUVERTURE * z);
    return { x: this.centre[0] * this.largeur + s(this.droite) * k, y: this.centre[1] * this.hauteur - s(this.haut) * k, z };
  }
  /** Matrice de projection pour WebGL (colonnes). */
  matrice(): Float32Array {
    const { droite: d, haut: h, avant: f, oeil: o } = this;
    const pres = 0.05;
    const loin = 12;
    const kx = this.hauteur / (OUVERTURE * this.largeur);
    const ky = 1 / OUVERTURE;
    const cx = 2 * this.centre[0] - 1;
    const cy = 1 - 2 * this.centre[1];
    const a = (loin + pres) / (loin - pres);
    const b = (-2 * loin * pres) / (loin - pres);
    const m = new Float32Array(16);
    const t = (x: V3) => -(x[0] * o[0] + x[1] * o[1] + x[2] * o[2]);
    for (let c = 0; c < 4; c++) {
      const [dx, hx, fx] = c < 3 ? [d[c], h[c], f[c]] : [t(d), t(h), t(f)];
      m[c * 4] = kx * dx + cx * fx;
      m[c * 4 + 1] = ky * hx + cy * fx;
      m[c * 4 + 2] = a * fx + (c === 3 ? b : 0);
      m[c * 4 + 3] = fx;
    }
    return m;
  }
  /** Le point est-il caché par une montagne ? */
  cache(p: V3): boolean {
    const n = 90;
    for (let i = 1; i < n; i++) {
      const f = i / n;
      const [x, y, z] = [0, 1, 2].map((c) => p[c] + (this.oeil[c] - p[c]) * f);
      const { u, v } = this.place(x, z);
      if (u < 0 || u > 1 || v < 0 || v > 1) return false;
      if ((altitudeEn(this.relief, u, v) * this.relief.echelle) / this.unite > y + 0.002) return true;
    }
    return false;
  }
  private place(x: number, z: number) {
    const { l, h } = this.relief.cadre;
    return { u: (x * this.unite) / l + 0.5, v: (z * this.unite) / h + 0.5 };
  }
  /** Point du relief sous un pixel de l'image, ou null dans le ciel. */
  viser(px: number, py: number): { u: number; v: number } | null {
    const kx = ((px - this.centre[0] * this.largeur) * 2 * OUVERTURE) / this.hauteur;
    const ky = ((this.centre[1] * this.hauteur - py) * 2 * OUVERTURE) / this.hauteur;
    const r = [0, 1, 2].map((c) => this.avant[c] + this.droite[c] * kx + this.haut[c] * ky);
    for (let s = 0.1; s < 6; s += 0.002) {
      const { u, v } = this.place(this.oeil[0] + r[0] * s, this.oeil[2] + r[2] * s);
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      if (this.oeil[1] + r[1] * s <= (altitudeEn(this.relief, u, v) * this.relief.echelle) / this.unite) return { u, v };
    }
    return null;
  }
}

/** Pente, ombre portée et creux de chaque point : R, G la normale (est, sud), B l'ombre, A le creux. `soleil` : azimut et hauteur (degrés). */
export function eclairage(r: Relief3D, soleil: [number, number]): Uint8Array {
  const { l, h } = r.cadre;
  const e = r.echelle;
  const alt = Float32Array.from(r.alt, (x) => Math.max(0, x) * e);
  const sortie = new Uint8Array(l * h * 4);
  // Ombres : on avance dans le sens de la lumière ; chaque point reçoit la ligne d'ombre du point précédent, abaissée d'un pas.
  const a = (soleil[0] * Math.PI) / 180;
  let [dx, dy] = [Math.sin(a), -Math.cos(a)];
  const k = 1 / Math.max(Math.abs(dx), Math.abs(dy));
  [dx, dy] = [dx * k, dy * k];
  const baisse = Math.hypot(dx, dy) * Math.tan((soleil[1] * Math.PI) / 180);
  const ligne = Float32Array.from(alt);
  const parColonnes = Math.abs(dx) >= Math.abs(dy);
  const [n1, n2] = parColonnes ? [l, h] : [h, l];
  const sens = (parColonnes ? dx : dy) > 0 ? -1 : 1;
  const cote = parColonnes ? dy : dx;
  for (let q = 1; q < n1; q++) {
    const p = sens > 0 ? q : n1 - 1 - q;
    const avant = p - sens;
    for (let w = 0; w < n2; w++) {
      const f = w + cote;
      const g = Math.floor(f);
      if (g < 0 || g >= n2 - 1) continue;
      const o = (x: number) => (parColonnes ? x * l + avant : avant * l + x);
      const s = ligne[o(g)] * (1 - (f - g)) + ligne[o(g + 1)] * (f - g) - baisse;
      const i = parColonnes ? w * l + p : p * l + w;
      if (s > ligne[i]) ligne[i] = s;
    }
  }
  // Creux : écart à l'altitude moyenne des environs (deux passes de moyenne glissante).
  const rayon = Math.max(4, Math.round(Math.max(l, h) / 70));
  const moyenne = (src: Float32Array, n: number, m: number, pas: number, saut: number) => {
    const d = new Float32Array(src.length);
    for (let j = 0; j < m; j++) {
      let s = 0;
      const lire = (i: number) => src[j * saut + Math.max(0, Math.min(n - 1, i)) * pas];
      for (let i = -rayon; i <= rayon; i++) s += lire(i);
      for (let i = 0; i < n; i++) {
        d[j * saut + i * pas] = s / (2 * rayon + 1);
        s += lire(i + rayon + 1) - lire(i - rayon);
      }
    }
    return d;
  };
  const lisse = moyenne(moyenne(alt, l, h, 1, l), h, l, l, 1);
  for (let j = 0, i = 0; j < h; j++)
    for (let c = 0; c < l; c++, i++) {
      const gx = (alt[j * l + Math.min(l - 1, c + 1)] - alt[j * l + Math.max(0, c - 1)]) / 2;
      const gy = (alt[Math.min(h - 1, j + 1) * l + c] - alt[Math.max(0, j - 1) * l + c]) / 2;
      const n = 1 / Math.hypot(gx, gy, 1);
      sortie[i * 4] = 127.5 - 127.5 * gx * n;
      sortie[i * 4 + 1] = 127.5 - 127.5 * gy * n;
      sortie[i * 4 + 2] = 255 * Math.max(0, 1 - (ligne[i] - alt[i]) / 1.6);
      sortie[i * 4 + 3] = 255 * Math.max(0.35, Math.min(1, 0.86 + (alt[i] - lisse[i]) / (rayon * 1.5)));
    }
  return sortie;
}

const SOMMETS = `#version 300 es
in vec3 p; // colonne et ligne (0 à 1), altitude (m)
uniform mat4 m; uniform vec3 taille; uniform float altMax;
out vec2 uv; out float alt;
void main() { uv = p.xy; alt = p.z; gl_Position = m * vec4((p.x - .5) * taille.x, max(p.z, 0.) * taille.z, (p.y - .5) * taille.y, 1.); }`;
const COULEURS = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 uv; in float alt; out vec4 sortie;
uniform sampler2D photo, relief, traits, palette; uniform sampler3D neige;
uniform vec3 soleil, dims; uniform float altMax, exag, epaisseur, maxi;
float hasard(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
float bruit(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f);
  return mix(mix(hasard(i), hasard(i + vec2(1, 0)), f.x), mix(hasard(i + vec2(0, 1)), hasard(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec4 r = texture(relief, uv);
  vec3 n = vec3(r.r * 2. - 1., 0., r.g * 2. - 1.); n.y = sqrt(max(0., 1. - dot(n, n)));
  vec3 sol = texture(photo, uv).rgb;
  float lum = dot(sol, vec3(.3, .59, .11));
  // Photo d'été : verts éteints, teintes d'hiver.
  sol = mix(vec3(lum), sol, .72) * vec3(1.1, 1.02, .95) * 1.12;
  float cm = texture(neige, (vec3(uv, clamp(alt / altMax, 0., 1.)) * (dims - 1.) + .5) / dims).r;
  float grain = bruit(uv * 900.) * .5 + bruit(uv * 260.) * .5;
  // Vraie pente, sans l'exagération du relief : la neige tient moins sur les parois.
  float pente = length(n.xz) / max(n.y, .05) / exag;
  float couvre = smoothstep(.3, 13., cm * (.45 + 1.1 * grain));
  couvre *= 1. - .55 * smoothstep(.75, 1.5, pente);
  // Forêts : le vert sombre des sapins reste visible sous une neige peu épaisse.
  float foret = smoothstep(.34, .2, lum) * smoothstep(2350., 2050., alt);
  couvre *= 1. - foret * mix(.62, .38, smoothstep(10., 80., cm));
  float direct = max(0., dot(n, soleil)) * r.b;
  vec3 jour = vec3(.50, .56, .68) * r.a + vec3(1.02, .95, .84) * direct * 1.05;
  vec3 blanc = mix(vec3(.93, .96, 1.), vec3(1.), direct) * (vec3(.50, .56, .64) * (.55 + .45 * r.a) + vec3(.62, .59, .54) * direct);
  vec3 c = mix(sol * jour, blanc, couvre);
  if (epaisseur > .5) {
    vec3 gris = vec3(lum * .45 + .5) * (.35 + .35 * r.a + .6 * direct);
    vec3 teinte = texture(palette, vec2(clamp(cm / maxi, 0., 1.), .5)).rgb * (.45 + .25 * r.a + .55 * direct);
    c = mix(gris, teinte, smoothstep(.3, 1.2, cm) * .94);
  }
  if (alt < 0.) c = vec3(.20, .38, .52) + .05 * bruit(uv * 500.);
  vec4 trait = texture(traits, uv);
  c = mix(c, trait.rgb / max(trait.a, .001), trait.a);
  vec2 bord = min(uv, 1. - uv);
  float fondu = smoothstep(0., .035, min(bord.x, bord.y));
  sortie = vec4(c * fondu, fondu);
}`;

export class Montagne3D {
  readonly toile: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private programme: WebGLProgram;
  private nbIndices = 0;
  private place: (nom: string) => WebGLUniformLocation | null;

  constructor(readonly relief: Relief3D, photo: HTMLImageElement, traits: HTMLCanvasElement, soleil: [number, number], exageration: number) {
    this.toile = document.createElement('canvas');
    const gl = this.toile.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) throw new Error('Ce navigateur ne sait pas afficher la 3D (WebGL 2).');
    this.gl = gl;
    const p = gl.createProgram()!;
    for (const [type, code] of [[gl.VERTEX_SHADER, SOMMETS], [gl.FRAGMENT_SHADER, COULEURS]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, code);
      gl.compileShader(s);
      gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`Affichage 3D : ${gl.getShaderInfoLog(s)}`);
    }
    gl.linkProgram(p);
    gl.useProgram(p);
    this.programme = p;
    this.place = (nom) => gl.getUniformLocation(p, nom);
    this.mailler();

    const { l, h } = relief.cadre;
    const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    const texture = (rang: number, nom: string, cible: number = gl.TEXTURE_2D) => {
      gl.activeTexture(gl.TEXTURE0 + rang);
      gl.bindTexture(cible, gl.createTexture());
      gl.uniform1i(this.place(nom), rang);
      for (const [cle, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(cible, cle, v);
    };
    const nettete = gl.getExtension('EXT_texture_filter_anisotropic');
    const affiner = () => {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (nettete) gl.texParameterf(gl.TEXTURE_2D, nettete.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    };
    texture(0, 'photo');
    if (Math.max(photo.naturalWidth, photo.naturalHeight) > maxTexture) throw new Error('Photo trop grande pour cet appareil.');
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
    affiner();
    texture(1, 'relief');
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, l, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, eclairage(relief, soleil));
    affiner();
    texture(2, 'traits');
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, traits);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    affiner();
    texture(3, 'palette');
    texture(4, 'neige', gl.TEXTURE_3D);

    const u = Math.max(l, h);
    const [a, e] = soleil.map((x) => (x * Math.PI) / 180);
    gl.uniform3f(this.place('soleil'), Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    gl.uniform3f(this.place('taille'), l / u, h / u, relief.echelle / u);
    gl.uniform3f(this.place('dims'), NX, NY, NZ);
    gl.uniform1f(this.place('altMax'), ALT_MAX);
    gl.uniform1f(this.place('exag'), exageration);
    gl.enable(gl.DEPTH_TEST);
  }

  /** Maillage : 560 points sur le grand côté, 340 sur un petit écran. */
  private mailler() {
    const { gl, relief } = this;
    const { l, h } = relief.cadre;
    const pas = Math.max(l, h) / (Math.min(window.innerWidth, window.innerHeight) < 600 ? 340 : 560);
    const n = Math.round(l / pas) + 1;
    const m = Math.round(h / pas) + 1;
    const points = new Float32Array(n * m * 3);
    for (let j = 0, o = 0; j < m; j++)
      for (let i = 0; i < n; i++) {
        points[o++] = i / (n - 1);
        points[o++] = j / (m - 1);
        points[o++] = altitudeEn(relief, i / (n - 1), j / (m - 1));
      }
    const triangles = new Uint32Array((n - 1) * (m - 1) * 6);
    let q = 0;
    for (let j = 0; j < m - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        const o = j * n + i;
        triangles.set([o, o + n, o + 1, o + 1, o + n, o + n + 1], q);
        q += 6;
      }
    this.nbIndices = triangles.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    const lieu = gl.getAttribLocation(this.programme, 'p');
    gl.enableVertexAttribArray(lieu);
    gl.vertexAttribPointer(lieu, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW);
  }

  /** `palette` : table de couleurs RVB, de 0 à `maxi` cm. */
  dessiner(appareil: Appareil, neige: Float32Array, rendu: Rendu, palette: Uint8ClampedArray, maxi: number): HTMLCanvasElement {
    const { gl } = this;
    const [l, h] = [Math.round(appareil.largeur), Math.round(appareil.hauteur)];
    if (this.toile.width !== l || this.toile.height !== h) {
      this.toile.width = l;
      this.toile.height = h;
    }
    gl.viewport(0, 0, l, h);
    gl.activeTexture(gl.TEXTURE3);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, palette.length / 3, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(palette.buffer, palette.byteOffset, palette.length));
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.activeTexture(gl.TEXTURE4);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R16F, NX, NY, NZ, 0, gl.RED, gl.FLOAT, neige);
    gl.uniform1f(this.place('epaisseur'), rendu === 'epaisseur' ? 1 : 0);
    gl.uniform1f(this.place('maxi'), maxi);
    gl.uniformMatrix4fv(this.place('m'), false, appareil.matrice());
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, this.nbIndices, gl.UNSIGNED_INT, 0);
    return this.toile;
  }

  /** Rend la mémoire de la carte graphique. */
  fermer() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
