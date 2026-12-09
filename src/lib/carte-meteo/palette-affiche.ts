/**
 * Palette des affiches de températures observées : un dégradé continu, du violet nuit (grand froid) au rose (chaleur extrême) en passant par
 * le bleu, le cyan, le vert, le jaune, l'orange et le rouge. L'échelle n'est pas linéaire : chaque repère de la légende occupe la même
 * largeur, ce qui détaille les températures courantes (−5 à 38 °C) et resserre les extrêmes.
 */

/** Couleurs de la légende, de gauche à droite, à intervalles réguliers. */
const COULEURS = [
  '#090623', '#08041f', '#110640', '#1a094d', '#210c5b', '#38178c', '#4a1abe', '#3f35c9', '#3248d9', '#255bd9',
  '#156ad7', '#5fa4e5', '#9bd7f3', '#71c9dd', '#54c5c9', '#3cb0a7', '#2ea87f', '#38a15e', '#489f3e', '#7abc3e',
  '#add443', '#e4de48', '#fdd841', '#ffc020', '#ffaa00', '#f48f00', '#ec6d04', '#dd4d10', '#d43619', '#bf251b',
  '#b51c1f', '#8d080d', '#6e0300', '#711838', '#791b67', '#882882', '#962ea9', '#b23bbb', '#ca45d6', '#db7ae3',
  '#eea1ef', '#f1a0ef',
];

/** Repères de la légende : température et position (0 = bord gauche de la barre, 1 = bord droit). */
export const REPERES: { t: number; pos: number }[] = [
  { t: -15, pos: 0.121 },
  { t: -5, pos: 0.217 },
  { t: 0, pos: 0.299 },
  { t: 6, pos: 0.394 },
  { t: 14, pos: 0.498 },
  { t: 22, pos: 0.593 },
  { t: 30, pos: 0.69 },
  { t: 38, pos: 0.783 },
  { t: 42, pos: 0.875 },
  { t: 46, pos: 0.97 },
];

/** Température au bord gauche et au bord droit de la barre (prolongement de la pente du premier et du dernier intervalle). */
const T_GAUCHE = REPERES[0].t - ((REPERES[1].t - REPERES[0].t) / (REPERES[1].pos - REPERES[0].pos)) * REPERES[0].pos;
const dernier = REPERES[REPERES.length - 1];
const avantDernier = REPERES[REPERES.length - 2];
const T_DROITE = dernier.t + ((dernier.t - avantDernier.t) / (dernier.pos - avantDernier.pos)) * (1 - dernier.pos);

/** Température d'une position de la barre (0 à 1). */
function temperatureDePosition(pos: number): number {
  const points = [{ t: T_GAUCHE, pos: 0 }, ...REPERES, { t: T_DROITE, pos: 1 }];
  for (let i = 1; i < points.length; i++) {
    if (pos <= points[i].pos) {
      const a = points[i - 1];
      const b = points[i];
      return a.t + ((b.t - a.t) * (pos - a.pos)) / (b.pos - a.pos);
    }
  }
  return T_DROITE;
}

const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
/** Couleurs de la légende avec la température de chacune (croissante). */
// Les couleurs ont été relevées de 13 px en 13 px, à partir de 2 px du bord gauche d'une barre de 538 px.
const ARRETS = COULEURS.map((c, i) => ({ t: temperatureDePosition((2 + 13 * i) / 538), rgb: hex(c) }));

/** Couleur (rouge, vert, bleu) d'une température. */
export function rvbTemperature(t: number): [number, number, number] {
  if (t <= ARRETS[0].t) return ARRETS[0].rgb;
  for (let i = 1; i < ARRETS.length; i++) {
    if (t <= ARRETS[i].t) {
      const a = ARRETS[i - 1];
      const b = ARRETS[i];
      const f = (t - a.t) / (b.t - a.t);
      return [Math.round(a.rgb[0] + (b.rgb[0] - a.rgb[0]) * f), Math.round(a.rgb[1] + (b.rgb[1] - a.rgb[1]) * f), Math.round(a.rgb[2] + (b.rgb[2] - a.rgb[2]) * f)];
    }
  }
  return ARRETS[ARRETS.length - 1].rgb;
}

export const couleurAffiche = (t: number) => `rgb(${rvbTemperature(t).join(',')})`;

/** Dégradé CSS de la barre de légende. */
export const DEGRADE_LEGENDE = `linear-gradient(90deg, ${COULEURS.join(', ')})`;

/** Texte lisible sur cette couleur : bleu nuit sur les teintes claires, blanc sur les teintes sombres. */
export function texteSurRvb([r, v, b]: [number, number, number]): string {
  const luminance = (0.2126 * r + 0.7152 * v + 0.0722 * b) / 255;
  return luminance > 0.55 ? '#0d1b3a' : '#ffffff';
}

/** Table couleur / température au pas de 0,05 °C (de −35 à 55 °C), pour colorier chaque pixel du champ sans recalculer l'interpolation. */
export const T_TABLE_MIN = -35;
export const T_TABLE_PAS = 0.05;
export function tableCouleurs(): Uint8Array {
  const n = Math.round((55 - T_TABLE_MIN) / T_TABLE_PAS) + 1;
  const table = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) table.set(rvbTemperature(T_TABLE_MIN + i * T_TABLE_PAS), i * 3);
  return table;
}
