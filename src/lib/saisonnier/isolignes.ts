/**
 * Cartes saisonnières en plages de couleurs délimitées par des courbes (isolignes), comme les cartes de tendance des
 * services météo : la grille CFSv2 (mailles d'environ 1°) est interpolée (bicubique) sur une grille fine en pixels de
 * carte, puis découpée par carrés marchants. Pour chaque seuil, la zone « valeur ≥ seuil » forme des anneaux fermés
 * (la grille est bordée de valeurs très basses) : un seul chemin SVG, peint par-dessus le seuil précédent, et dont le
 * contour est la courbe du seuil. Fonctions pures, sans dépendance au navigateur (calcul identique côté serveur et client).
 */
import type { Cellule } from './cfsv2';
import type { Variable } from './couleurs';

export type CadreCarte = { ouest: number; est: number; sud: number; nord: number };

/** Classes fixes (mêmes couleurs d'une carte à l'autre) : n seuils, n + 1 couleurs, de la plus basse à la plus haute. */
export const CLASSES: Record<Variable, { seuils: number[]; couleurs: string[]; titre: string }> = {
  t: {
    seuils: [-3, -2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2, 3],
    couleurs: ['#053061', '#2166ac', '#4393c3', '#92c5de', '#d1e5f0', '#f7f7f7', '#fddbc7', '#f4a582', '#d6604d', '#b2182b', '#67001f'],
    titre: 'Écart de température à la normale (°C)',
  },
  pluie: {
    seuils: [-75, -50, -25, -10, 10, 25, 50, 100],
    couleurs: ['#8c510a', '#bf812d', '#dfc27d', '#f6e8c3', '#f7f7f7', '#c7eae5', '#80cdc1', '#35978f', '#01665e'],
    titre: 'Écart de pluie à la normale (%)',
  },
};

/** Libellé court d'un seuil : « +0,5° », « −1° », « +25 % ». */
export function libelleSeuil(v: number, variable: Variable): string {
  const signe = v > 0 ? '+' : v < 0 ? '−' : '';
  const n = Math.abs(v);
  return variable === 't' ? `${signe}${String(n).replace('.', ',')}°` : `${signe}${n} %`;
}

/** Couleur de la classe d'une valeur (même palette que les cartes). */
export function couleurClasse(v: number | null, variable: Variable): string {
  if (v === null) return '#d4d4d8';
  const { seuils, couleurs } = CLASSES[variable];
  let k = 0;
  while (k < seuils.length && v >= seuils[k]) k++;
  return couleurs[k];
}

export type Grille = { lats: number[]; lons: number[]; v: Float64Array };

/** Grille régulière (lignes du sud au nord, colonnes d'ouest en est) ; mailles sans valeur comblées par leurs voisines. */
function grille(cellules: Cellule[], variable: Variable): Grille | null {
  const lats = [...new Set(cellules.map((c) => c[0]))].sort((a, b) => a - b);
  const lons = [...new Set(cellules.map((c) => c[1]))].sort((a, b) => a - b);
  if (lats.length < 2 || lons.length < 2) return null;
  const iLat = new Map(lats.map((l, i) => [l, i]));
  const iLon = new Map(lons.map((l, j) => [l, j]));
  const nJ = lons.length;
  const v = new Float64Array(lats.length * nJ).fill(NaN);
  for (const c of cellules) {
    const x = variable === 't' ? c[2] : c[3];
    if (x !== null) v[iLat.get(c[0])! * nJ + iLon.get(c[1])!] = x;
  }
  for (let passe = 0; passe < 50; passe++) {
    let manque = 0;
    const suite = v.slice();
    for (let i = 0; i < lats.length; i++)
      for (let j = 0; j < nJ; j++) {
        if (!Number.isNaN(v[i * nJ + j])) continue;
        let s = 0;
        let n = 0;
        for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const ii = i + di;
          const jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= lats.length || jj >= nJ) continue;
          const w = v[ii * nJ + jj];
          if (!Number.isNaN(w)) {
            s += w;
            n++;
          }
        }
        if (n) suite[i * nJ + j] = s / n;
        else manque++;
      }
    v.set(suite);
    if (!manque) return { lats, lons, v };
  }
  return v.some((x) => !Number.isNaN(x)) ? { lats, lons, v: v.map((x) => (Number.isNaN(x) ? 0 : x)) } : null;
}

/** Indice fractionnaire d'une coordonnée dans une liste croissante (grille gaussienne : pas légèrement irrégulier), borné aux extrémités. */
function indice(liste: number[], x: number): number {
  if (x <= liste[0]) return 0;
  const n = liste.length - 1;
  if (x >= liste[n]) return n;
  let k = 0;
  while (liste[k + 1] < x) k++;
  return k + (x - liste[k]) / (liste[k + 1] - liste[k]);
}

const cubique = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));

/** Valeur interpolée (Catmull-Rom bicubique) en un point ; au-delà de la grille, la valeur du bord. */
export function valeurGrille(g: Grille, lat: number, lon: number): number {
  const nI = g.lats.length;
  const nJ = g.lons.length;
  const fi = indice(g.lats, lat);
  const fj = indice(g.lons, lon);
  const i0 = Math.floor(fi);
  const j0 = Math.floor(fj);
  const ti = fi - i0;
  const tj = fj - j0;
  const at = (i: number, j: number) => g.v[Math.max(0, Math.min(nI - 1, i)) * nJ + Math.max(0, Math.min(nJ - 1, j))];
  const ligne = (i: number) => cubique(at(i, j0 - 1), at(i, j0), at(i, j0 + 1), at(i, j0 + 2), tj);
  return cubique(ligne(i0 - 1), ligne(i0), ligne(i0 + 1), ligne(i0 + 2), ti);
}

/** Valeur interpolée d'une échéance en un point (villes…), null sans données. */
export function valeurEn(cellules: Cellule[], variable: Variable, lat: number, lon: number): number | null {
  const g = grille(cellules, variable);
  return g ? valeurGrille(g, lat, lon) : null;
}

export type Plage = {
  seuil: number;
  /** Couleur de la zone au-dessus du seuil. */
  couleur: string;
  /** Anneaux fermés de la zone « ≥ seuil » (règle evenodd) : remplissage et courbe du seuil. */
  d: string;
  /** Points des anneaux (pixels, [x, y, x, y…]) pour placer les étiquettes. */
  anneaux: number[][];
};

export type Plages = { fond: string; plages: Plage[] };

export const BAS = -1e9;

/**
 * Plages de couleurs et courbes d'une échéance, en pixels d'une carte équirectangulaire (cadre → largeur × hauteur).
 * `pas` : écart (px) entre les points de la grille fine.
 */
export function tracerPlages(cellules: Cellule[], variable: Variable, cadre: CadreCarte, largeur: number, hauteur: number, pas = 3): Plages | null {
  const g = grille(cellules, variable);
  if (!g) return null;
  const { seuils, couleurs } = CLASSES[variable];
  // Grille fine de x = −pas à x ≥ largeur + pas, bordée d'une rangée de valeurs très basses : toutes les zones sont fermées.
  const nx = Math.ceil(largeur / pas) + 4;
  const ny = Math.ceil(hauteur / pas) + 4;
  const X = (k: number) => (k - 1) * pas;
  const Y = (m: number) => (m - 1) * pas;
  const val = new Float64Array(nx * ny).fill(BAS);
  // Interpolation séparable : d'abord chaque ligne de la grille CFSv2 aux longitudes des colonnes fines, puis chaque colonne aux latitudes.
  const nI = g.lats.length;
  const nJ = g.lons.length;
  const borne = (i: number, n: number) => Math.max(0, Math.min(n - 1, i));
  const parLigne = new Float64Array(nI * nx);
  for (let k = 1; k < nx - 1; k++) {
    const fj = indice(g.lons, cadre.ouest + (X(k) / largeur) * (cadre.est - cadre.ouest));
    const j0 = Math.floor(fj);
    for (let i = 0; i < nI; i++) {
      const at = (j: number) => g.v[i * nJ + borne(j, nJ)];
      parLigne[i * nx + k] = cubique(at(j0 - 1), at(j0), at(j0 + 1), at(j0 + 2), fj - j0);
    }
  }
  for (let m = 1; m < ny - 1; m++) {
    const fi = indice(g.lats, cadre.nord - (Y(m) / hauteur) * (cadre.nord - cadre.sud));
    const i0 = Math.floor(fi);
    const [a, b, c, d] = [i0 - 1, i0, i0 + 1, i0 + 2].map((i) => borne(i, nI) * nx);
    for (let k = 1; k < nx - 1; k++) val[m * nx + k] = cubique(parLigne[a + k], parLigne[b + k], parLigne[c + k], parLigne[d + k], fi - i0);
  }

  return plagesDepuisGrille(val, nx, ny, pas, seuils, couleurs);
}

/**
 * Plages de couleurs et courbes d'une grille déjà interpolée : `val` (nx × ny, ligne par ligne) doit être bordée d'une rangée de
 * valeurs très basses (`BAS`) pour que toutes les zones soient fermées ; le nœud (k, m) est en ((k − 1)·pas, (m − 1)·pas).
 * `seuils` croissants, `couleurs` : une de plus que les seuils (de la plus basse à la plus haute).
 */
export function plagesDepuisGrille(val: Float64Array, nx: number, ny: number, pas: number, seuils: number[], couleurs: string[], tolerance = 0.35): Plages {
  const X = (k: number) => (k - 1) * pas;
  const Y = (m: number) => (m - 1) * pas;
  // Arêtes : horizontale (k,m)→(k+1,m) = 2·(m·nx + k) ; verticale (k,m)→(k,m+1) = 2·(m·nx + k) + 1.
  const point = (arete: number, seuil: number): [number, number] => {
    const base = arete >> 1;
    const k = base % nx;
    const m = (base - k) / nx;
    const v0 = val[base];
    if (arete & 1) {
      const v1 = val[base + nx];
      return [X(k), Y(m) + ((seuil - v0) / (v1 - v0)) * pas];
    }
    const v1 = val[base + 1];
    return [X(k) + ((seuil - v0) / (v1 - v0)) * pas, Y(m)];
  };

  const suivant = new Int32Array(2 * nx * ny);
  const plages: Plage[] = [];
  seuils.forEach((seuil, s) => {
    suivant.fill(-1);
    const departs: number[] = [];
    for (let m = 0; m < ny - 1; m++)
      for (let k = 0; k < nx - 1; k++) {
        const i = m * nx + k;
        // Coins dans le sens des aiguilles d'une montre (y vers le bas) : haut-gauche, haut-droit, bas-droit, bas-gauche.
        const dedans = [val[i] >= seuil, val[i + 1] >= seuil, val[i + nx + 1] >= seuil, val[i + nx] >= seuil];
        if (dedans[0] === dedans[1] && dedans[1] === dedans[2] && dedans[2] === dedans[3]) continue;
        const aretes = [2 * i, 2 * (i + 1) + 1, 2 * (i + nx), 2 * i + 1];
        // Passages : sortie (dedans → dehors) ou entrée, dans l'ordre du parcours ; chaque sortie est reliée à l'entrée suivante.
        const passages: [number, boolean][] = [];
        for (let c = 0; c < 4; c++) if (dedans[c] !== dedans[(c + 1) % 4]) passages.push([aretes[c], dedans[c]]);
        for (let p = 0; p < passages.length; p++) {
          if (!passages[p][1]) continue;
          for (let q = 1; q < passages.length; q++) {
            const e = passages[(p + q) % passages.length];
            if (!e[1]) {
              suivant[passages[p][0]] = e[0];
              departs.push(passages[p][0]);
              break;
            }
          }
        }
      }
    if (!departs.length) return;
    const vu = new Uint8Array(suivant.length);
    const anneaux: number[][] = [];
    for (const d of departs) {
      if (vu[d]) continue;
      const pts: number[] = [];
      let a = d;
      while (a >= 0 && !vu[a]) {
        vu[a] = 1;
        const [x, y] = point(a, seuil);
        pts.push(x, y);
        a = suivant[a];
      }
      if (pts.length >= 6) anneaux.push(pts);
    }
    const r = (n: number) => Math.round(n * 10) / 10;
    const d = anneaux
      .map((pts) => {
        const p = simplifier(pts, tolerance);
        let s = `M${r(p[0])} ${r(p[1])}`;
        for (let n = 2; n < p.length; n += 2) s += `L${r(p[n])} ${r(p[n + 1])}`;
        return `${s}Z`;
      })
      .join('');
    plages.push({ seuil, couleur: couleurs[s + 1], d, anneaux });
  });
  return { fond: couleurs[0], plages };
}

/** Douglas-Peucker sur un anneau [x, y, …] (fermé implicitement) : moins de points, même tracé à la tolérance près (px). */
function simplifier(pts: number[], tolerance: number): number[] {
  const n = pts.length / 2;
  if (n < 5) return pts;
  const garder = new Uint8Array(n + 1);
  garder[0] = garder[n] = 1;
  const px = (k: number) => pts[2 * (k % n)];
  const py = (k: number) => pts[2 * (k % n) + 1];
  // Premier découpage au point le plus éloigné du départ, pour que l'anneau ne se réduise pas à un segment.
  let loin = 1;
  for (let k = 1; k < n; k++) if (Math.hypot(px(k) - px(0), py(k) - py(0)) > Math.hypot(px(loin) - px(0), py(loin) - py(0))) loin = k;
  garder[loin] = 1;
  const pile: [number, number][] = [
    [0, loin],
    [loin, n],
  ];
  while (pile.length) {
    const [a, b] = pile.pop()!;
    const lx = px(b) - px(a);
    const ly = py(b) - py(a);
    const l = Math.hypot(lx, ly) || 1;
    let pire = -1;
    let ecart = tolerance;
    for (let k = a + 1; k < b; k++) {
      const e = Math.abs((px(k) - px(a)) * ly - (py(k) - py(a)) * lx) / l;
      if (e > ecart) {
        ecart = e;
        pire = k;
      }
    }
    if (pire >= 0) {
      garder[pire] = 1;
      pile.push([a, pire], [pire, b]);
    }
  }
  const sortie: number[] = [];
  for (let k = 0; k < n; k++) if (garder[k]) sortie.push(px(k), py(k));
  return sortie;
}

/** Masque terre/mer d'une carte : un bit par point d'une grille de `pas` px (base64), calculé côté serveur. */
export type Masque = { pas: number; nx: number; ny: number; bits: string };

/** Point (lat, lon) dans un anneau [[lon, lat], …] (règle pair-impair). */
function dansAnneau(lat: number, lon: number, anneau: number[][]): boolean {
  let dedans = false;
  for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
    const [xi, yi] = anneau[i];
    const [xj, yj] = anneau[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

/** Masque terre d'une carte équirectangulaire (cadre → largeur × hauteur) à partir des anneaux [[lon, lat], …] de la zone. */
export function calculerMasque(anneaux: number[][][], cadre: CadreCarte, largeur: number, hauteur: number, pas = 4): Masque {
  const boites = anneaux.map((a) => {
    let [o, e, s, n] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [lon, lat] of a) [o, e, s, n] = [Math.min(o, lon), Math.max(e, lon), Math.min(s, lat), Math.max(n, lat)];
    return [o, e, s, n];
  });
  const nx = Math.ceil(largeur / pas) + 1;
  const ny = Math.ceil(hauteur / pas) + 1;
  const octets = new Uint8Array(Math.ceil((nx * ny) / 8));
  for (let l = 0; l < ny; l++)
    for (let k = 0; k < nx; k++) {
      const lon = cadre.ouest + ((k * pas) / largeur) * (cadre.est - cadre.ouest);
      const lat = cadre.nord - ((l * pas) / hauteur) * (cadre.nord - cadre.sud);
      const terre = anneaux.some((a, i) => {
        const b = boites[i];
        return lon >= b[0] && lon <= b[1] && lat >= b[2] && lat <= b[3] && dansAnneau(lat, lon, a);
      });
      if (terre) octets[(l * nx + k) >> 3] |= 1 << ((l * nx + k) & 7);
    }
  let binaire = '';
  for (const o of octets) binaire += String.fromCharCode(o);
  return { pas, nx, ny, bits: btoa(binaire) };
}

export function lireMasque(m: Masque | null | undefined): ((x: number, y: number) => boolean) | null {
  if (!m) return null;
  let octets: Uint8Array;
  try {
    octets = Uint8Array.from(atob(m.bits), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
  return (x, y) => {
    const k = Math.round(x / m.pas);
    const l = Math.round(y / m.pas);
    if (k < 0 || l < 0 || k >= m.nx || l >= m.ny) return false;
    const n = l * m.nx + k;
    return ((octets[n >> 3] >> (n & 7)) & 1) === 1;
  };
}

export type Etiquette = { seuil: number; x: number; y: number };

/**
 * Étiquettes des courbes : sur terre (assez loin des côtes), bien espacées (échantillonnage du point le plus éloigné),
 * au plus `parSeuil` par courbe ; les toutes petites boucles n'en portent pas.
 */
export function placerEtiquettes(plages: Plage[], surTerre: (x: number, y: number) => boolean, ecart = 70, parSeuil = 2): Etiquette[] {
  const interieur = (x: number, y: number) => surTerre(x, y) && surTerre(x - 20, y) && surTerre(x + 20, y) && surTerre(x, y - 10) && surTerre(x, y + 10);
  const candidats = plages.map((p) => {
    const c: [number, number][] = [];
    for (const a of p.anneaux) {
      if (a.length < 40) continue; // boucle de moins d'une vingtaine de points (≈ 60 px de tour)
      for (let n = 0; n < a.length; n += 6) if (interieur(a[n], a[n + 1])) c.push([a[n], a[n + 1]]);
    }
    return c;
  });
  const places: Etiquette[] = [];
  for (let tour = 0; tour < parSeuil; tour++)
    plages.forEach((p, s) => {
      const c = candidats[s];
      if (!c.length) return;
      let meilleur: [number, number] | null = null;
      let score = -Infinity;
      if (!places.length) {
        // Première étiquette : le candidat le plus proche du centre de ses semblables.
        const cx = c.reduce((t, q) => t + q[0], 0) / c.length;
        const cy = c.reduce((t, q) => t + q[1], 0) / c.length;
        for (const q of c) {
          const sc = -Math.hypot(q[0] - cx, q[1] - cy);
          if (sc > score) [score, meilleur] = [sc, q];
        }
      } else
        for (const q of c) {
          const sc = Math.min(...places.map((e) => Math.hypot(e.x - q[0], (e.y - q[1]) * 1.6)));
          if (sc > score) [score, meilleur] = [sc, q];
        }
      if (meilleur && (!places.length || score >= ecart)) places.push({ seuil: p.seuil, x: meilleur[0], y: meilleur[1] });
    });
  return places;
}
