/**
 * Fond de températures des cartes d'observations : les relevés des stations sont interpolés sur toute la carte, puis découpés
 * en plages de couleurs (une par degré) comme les cartes de tendance à 9 mois (même tracé d'isolignes, même palette bleu → blanc → rouge,
 * mais en températures réelles). Fonctions pures : le calcul se fait dans le navigateur, en coordonnées « monde » de la carte.
 */
import { BAS, plagesDepuisGrille, type Plages } from '@/lib/saisonnier/isolignes';

/** Palette (°C → couleur) : celle des cartes de tendance, étirée sur les températures réelles (blanc vers 10 °C). */
const PALETTE: [number, [number, number, number]][] = [
  [-12, [5, 48, 97]],
  [-6, [33, 102, 172]],
  [-2, [67, 147, 195]],
  [2, [120, 180, 214]],
  [5, [169, 208, 230]],
  [8, [211, 230, 240]],
  [10, [245, 245, 245]],
  [12, [251, 217, 196]],
  [14, [249, 191, 159]],
  [17, [244, 165, 130]],
  [21, [214, 96, 77]],
  [26, [178, 24, 43]],
  [33, [103, 0, 31]],
];

export function couleurTemperature(t: number): string {
  if (t <= PALETTE[0][0]) return `rgb(${PALETTE[0][1].join(',')})`;
  for (let i = 1; i < PALETTE.length; i++) {
    const [t1, c1] = PALETTE[i];
    if (t <= t1) {
      const [t0, c0] = PALETTE[i - 1];
      const f = (t - t0) / (t1 - t0);
      return `rgb(${c0.map((v, k) => Math.round(v + (c1[k] - v) * f)).join(',')})`;
    }
  }
  return `rgb(${PALETTE[PALETTE.length - 1][1].join(',')})`;
}

/** Station : position dans le repère « monde » de la carte et température (°C). */
export interface PointTemperature {
  x: number;
  y: number;
  v: number;
}

export interface Degrade {
  plages: Plages;
  /** Origine de la grille (monde) : le nœud (k, m) est en (x0 + (k − 1)·pas, y0 + (m − 1)·pas). */
  x0: number;
  y0: number;
  pas: number;
  /** Dimensions de la zone couverte (monde). */
  largeur: number;
  hauteur: number;
  /** Plus petit et plus grand entiers couverts par les plages : de `bas` °C à `haut + 1` °C. */
  bas: number;
  haut: number;
}

/** Nombre de stations voisines retenues pour chaque nœud de la grille. */
const VOISINES = 24;
/** Lissages (moyenne 3 × 3) après l'interpolation. */
const LISSAGES = 3;

/** Champ interpolé : grille de `nx` × `ny` nœuds (bordée de `BAS`), le nœud (k, m) étant en (x0 + (k − 1)·pas, y0 + (m − 1)·pas). */
export interface ChampTemperature {
  val: Float64Array;
  nx: number;
  ny: number;
  x0: number;
  y0: number;
  pas: number;
  /** Plus petite et plus grande valeurs de la grille. */
  min: number;
  max: number;
}

/**
 * Champ de températures sur la zone `[x0, x1] × [y0, y1]` (monde), nœuds espacés de `pas` : moyenne des stations voisines pondérée par
 * une gaussienne dont la largeur suit la densité des stations (resserrée là où elles sont nombreuses), puis quelques lissages.
 */
export function calculerChamp(points: PointTemperature[], zone: { x0: number; y0: number; x1: number; y1: number }, pas: number): ChampTemperature | null {
  if (points.length < 4) return null;
  const nx = Math.ceil((zone.x1 - zone.x0) / pas) + 4;
  const ny = Math.ceil((zone.y1 - zone.y0) / pas) + 4;
  // Stations rangées par cases, pour ne chercher les voisines que tout près du nœud.
  const CASE = pas * 8;
  const cases = new Map<number, number[]>();
  const cle = (i: number, j: number) => i * 100_003 + j;
  points.forEach((p, n) => {
    const k = cle(Math.floor(p.x / CASE), Math.floor(p.y / CASE));
    const liste = cases.get(k);
    if (liste) liste.push(n);
    else cases.set(k, [n]);
  });
  const proches: { d: number; v: number }[] = [];
  const moyenne = points.reduce((s, p) => s + p.v, 0) / points.length;
  const brut = new Float64Array(nx * ny);
  for (let m = 1; m < ny - 1; m++) {
    const y = zone.y0 + (m - 1) * pas;
    for (let k = 1; k < nx - 1; k++) {
      const x = zone.x0 + (k - 1) * pas;
      const ci = Math.floor(x / CASE);
      const cj = Math.floor(y / CASE);
      proches.length = 0;
      // Anneaux de cases de plus en plus larges, jusqu'à avoir assez de voisines (puis un anneau de plus : la plus proche n'est pas forcément dans la case).
      let encore = 2;
      for (let r = 0; r < 60 && encore > 0; r++) {
        for (let i = ci - r; i <= ci + r; i++)
          for (let j = cj - r; j <= cj + r; j++) {
            if (r > 0 && i > ci - r && i < ci + r && j > cj - r && j < cj + r) continue;
            const liste = cases.get(cle(i, j));
            if (liste) for (const n of liste) proches.push({ d: Math.hypot(points[n].x - x, points[n].y - y), v: points[n].v });
          }
        if (proches.length >= VOISINES) encore--;
      }
      if (proches.length === 0) {
        brut[m * nx + k] = moyenne;
        continue;
      }
      proches.sort((a, b) => a.d - b.d);
      const retenues = proches.slice(0, VOISINES);
      const dernier = retenues[retenues.length - 1].d;
      const largeur = Math.max(dernier * 0.9, pas * 3);
      let somme = 0;
      let poids = 0;
      for (const s of retenues) {
        const w = Math.exp(-((s.d / largeur) ** 2)) + 1e-6;
        somme += w * s.v;
        poids += w;
      }
      brut[m * nx + k] = somme / poids;
    }
  }
  // Lissages : des courbes régulières plutôt que le bruit des capteurs.
  let a = brut;
  for (let passe = 0; passe < LISSAGES; passe++) {
    const b = new Float64Array(nx * ny);
    for (let m = 1; m < ny - 1; m++)
      for (let k = 1; k < nx - 1; k++) {
        let s = 0;
        let n = 0;
        for (let dm = -1; dm <= 1; dm++)
          for (let dk = -1; dk <= 1; dk++) {
            const mm = m + dm;
            const kk = k + dk;
            if (mm < 1 || kk < 1 || mm > ny - 2 || kk > nx - 2) continue;
            s += a[mm * nx + kk];
            n++;
          }
        b[m * nx + k] = s / n;
      }
    a = b;
  }
  const val = new Float64Array(nx * ny).fill(BAS);
  let min = Infinity;
  let max = -Infinity;
  for (let m = 1; m < ny - 1; m++)
    for (let k = 1; k < nx - 1; k++) {
      const v = a[m * nx + k];
      val[m * nx + k] = v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  return { val, nx, ny, x0: zone.x0, y0: zone.y0, pas, min, max };
}

/** Fond de températures en plages de couleurs (une par degré) : le champ interpolé, découpé en isolignes. */
export function calculerDegrade(points: PointTemperature[], zone: { x0: number; y0: number; x1: number; y1: number }, pas: number): Degrade | null {
  const champ = calculerChamp(points, zone, pas);
  if (!champ) return null;
  const { val, nx, ny, min, max } = champ;
  // Une plage par degré entier : les seuils sont les entiers compris dans la zone ; chaque plage a la couleur de son milieu.
  const bas = Math.ceil(min);
  const haut = Math.floor(max);
  const seuils: number[] = [];
  for (let s = bas; s <= haut; s++) seuils.push(s);
  const couleurs = [couleurTemperature(bas - 0.5), ...seuils.map((s) => couleurTemperature(s + 0.5))];
  const plages = plagesDepuisGrille(val, nx, ny, pas, seuils, couleurs, pas * 0.08);
  return { plages, x0: champ.x0, y0: champ.y0, pas, largeur: (nx - 2) * pas, hauteur: (ny - 2) * pas, bas: bas - 1, haut };
}
