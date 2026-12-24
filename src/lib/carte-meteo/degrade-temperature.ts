/**
 * Fond de températures des cartes d'observations : les relevés des stations sont interpolés sur toute la carte, puis découpés
 * en plages de couleurs (une par degré) comme les cartes de tendance à 9 mois (même tracé d'isolignes, même palette bleu → blanc → rouge,
 * mais en températures réelles). Fonctions pures : le calcul se fait dans le navigateur, en coordonnées « monde » de la carte.
 */
import { BAS, plagesDepuisGrille, type Plages } from '@/lib/saisonnier/isolignes';

/** Palette (°C → couleur) : celle des cartes de tendance, étirée sur les températures réelles (blanc vers 10°C). */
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
  /** Plus petit et plus grand entiers couverts par les plages : de `bas`°C à `haut + 1`°C. */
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
 * Carte de danger : la moyenne des voisines ne doit pas effacer un point à risque isolé. Autour de chaque point (valeur au-dessus de zéro),
 * le champ garde au moins sa valeur jusqu'à `plein`, puis elle s'éteint en douceur jusqu'à `fin` (unités du monde).
 */
export function garderSommets(champ: ChampTemperature, points: PointTemperature[], plein: number, fin: number): ChampTemperature {
  const { val, nx, ny, x0, y0, pas } = champ;
  for (const p of points) {
    if (p.v <= 0) continue;
    const [k0, k1] = [Math.max(1, Math.floor((p.x - fin - x0) / pas) + 1), Math.min(nx - 2, Math.ceil((p.x + fin - x0) / pas) + 1)];
    const [m0, m1] = [Math.max(1, Math.floor((p.y - fin - y0) / pas) + 1), Math.min(ny - 2, Math.ceil((p.y + fin - y0) / pas) + 1)];
    for (let m = m0; m <= m1; m++)
      for (let k = k0; k <= k1; k++) {
        const d = Math.hypot(x0 + (k - 1) * pas - p.x, y0 + (m - 1) * pas - p.y);
        if (d >= fin) continue;
        const v = d <= plein ? p.v : p.v * 0.5 * (1 + Math.cos((Math.PI * (d - plein)) / (fin - plein)));
        if (v > val[m * nx + k]) val[m * nx + k] = v;
        if (v > champ.max) champ.max = v;
      }
  }
  return champ;
}

/**
 * Champ de températures sur la zone `[x0, x1] × [y0, y1]` (monde), nœuds espacés de `pas` : moyenne des stations voisines pondérée par
 * une gaussienne dont la largeur suit la densité des stations (resserrée là où elles sont nombreuses), puis quelques lissages.
 * `finesse` : part de la distance aux stations voisines qui fait la largeur ; plus petite, le champ colle davantage à chaque station.
 * `lissages` : passes de moyenne 3 × 3, plus nombreuses pour des formes plus rondes.
 */
export function calculerChamp(points: PointTemperature[], zone: { x0: number; y0: number; x1: number; y1: number }, pas: number, finesse = 0.9, lissages = LISSAGES): ChampTemperature | null {
  if (points.length < 4) return null;
  const nx = Math.ceil((zone.x1 - zone.x0) / pas) + 4;
  const ny = Math.ceil((zone.y1 - zone.y0) / pas) + 4;
  const moyenne = points.reduce((s, p) => s + p.v, 0) / points.length;
  // Coordonnées en tableaux typés : la boucle des nœuds (des dizaines de milliers) n'alloue rien.
  const px = Float64Array.from(points, (p) => p.x);
  const py = Float64Array.from(points, (p) => p.y);
  const pv = Float64Array.from(points, (p) => p.v);
  // Les nœuds sont groupés en cases de 8 × 8. Les stations candidates ne dépendent que de la case : celles qui peuvent figurer parmi les
  // VOISINES plus proches d'un de ses nœuds. Si D est la distance du centre de la case à sa VOISINES-ième station, tout nœud de la case a
  // ses VOISINES plus proches à moins de D + demi-diagonale, donc à moins de D + 2 demi-diagonales du centre : résultat exact, quelle que
  // soit la densité des stations (zone très agrandie ou non).
  const CASE = pas * 8;
  const demiDiagonale = CASE * Math.SQRT1_2;
  const candidatesParCase = new Map<number, Int32Array>();
  const dCentre = new Float64Array(VOISINES);
  const candidatesDe = (ci: number, cj: number): Int32Array => {
    const k = ci * 100_003 + cj;
    const connue = candidatesParCase.get(k);
    if (connue) return connue;
    const cx = (ci + 0.5) * CASE;
    const cy = (cj + 0.5) * CASE;
    let nb = 0;
    for (let n = 0; n < px.length; n++) {
      const dx = px[n] - cx;
      const dy = py[n] - cy;
      const dd = dx * dx + dy * dy;
      if (nb === VOISINES && dd >= dCentre[VOISINES - 1]) continue;
      let i = nb < VOISINES ? nb++ : VOISINES - 1;
      while (i > 0 && dCentre[i - 1] > dd) {
        dCentre[i] = dCentre[i - 1];
        i--;
      }
      dCentre[i] = dd;
    }
    const rayon = nb < VOISINES ? Infinity : Math.sqrt(dCentre[VOISINES - 1]) + 2 * demiDiagonale;
    const r2 = rayon * rayon;
    const liste: number[] = [];
    for (let n = 0; n < px.length; n++) {
      const dx = px[n] - cx;
      const dy = py[n] - cy;
      if (dx * dx + dy * dy <= r2) liste.push(n);
    }
    const resultat = Int32Array.from(liste);
    candidatesParCase.set(k, resultat);
    return resultat;
  };
  // Les VOISINES plus proches, rangées par distance croissante (carrés des distances) : insertion dans un petit tableau trié.
  const d2 = new Float64Array(VOISINES);
  const valeurs = new Float64Array(VOISINES);
  const brut = new Float64Array(nx * ny);
  for (let m = 1; m < ny - 1; m++) {
    const y = zone.y0 + (m - 1) * pas;
    const cj = Math.floor(y / CASE);
    for (let k = 1; k < nx - 1; k++) {
      const x = zone.x0 + (k - 1) * pas;
      const candidates = candidatesDe(Math.floor(x / CASE), cj);
      if (candidates.length === 0) {
        brut[m * nx + k] = moyenne;
        continue;
      }
      let nb = 0;
      for (let c = 0; c < candidates.length; c++) {
        const n = candidates[c];
        const dx = px[n] - x;
        const dy = py[n] - y;
        const dd = dx * dx + dy * dy;
        if (nb === VOISINES && dd >= d2[VOISINES - 1]) continue;
        let i = nb < VOISINES ? nb++ : VOISINES - 1;
        while (i > 0 && d2[i - 1] > dd) {
          d2[i] = d2[i - 1];
          valeurs[i] = valeurs[i - 1];
          i--;
        }
        d2[i] = dd;
        valeurs[i] = pv[n];
      }
      const largeur = Math.max(Math.sqrt(d2[nb - 1]) * finesse, pas * 3);
      const l2 = largeur * largeur;
      let somme = 0;
      let poids = 0;
      for (let i = 0; i < nb; i++) {
        const w = Math.exp(-(d2[i] / l2)) + 1e-6;
        somme += w * valeurs[i];
        poids += w;
      }
      brut[m * nx + k] = somme / poids;
    }
  }
  // Lissages : des courbes régulières plutôt que le bruit des capteurs.
  let a = brut;
  for (let passe = 0; passe < lissages; passe++) {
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
