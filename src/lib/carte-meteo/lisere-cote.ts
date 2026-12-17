import { versMonde } from './projection-france';

/**
 * Le long de la côte française, la terre du Natural Earth (1:50 m) dépasse un peu des contours des départements : ce liseré est
 * masqué, sauf près des frontières terrestres, où l'on retrouve bien la terre voisine. Partagé par les affiches (FondStyle) et les
 * vidéos (video-neige).
 */

/** Largeur (pixels monde, ≈ 0,9 km) du liseré retiré : ~5 km de part et d'autre du contour des départements, quel que soit le zoom. */
export const LISERE = 11;

interface Forme {
  chemin: Path2D;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Anneaux d'un tracé « Mx y Lx y … Z » (pixels monde). */
function anneauxTrace(d: string): number[][] {
  return d
    .split(/(?=M)/)
    .map((s) => (s.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number))
    .filter((p) => p.length >= 6);
}

function forme(d: string, pts?: number[][]): Forme {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts ?? anneauxTrace(d))
    for (let i = 0; i < p.length; i += 2) {
      minX = Math.min(minX, p[i]);
      maxX = Math.max(maxX, p[i]);
      minY = Math.min(minY, p[i + 1]);
      maxY = Math.max(maxY, p[i + 1]);
    }
  return { chemin: new Path2D(d), minX, minY, maxX, maxY };
}

const cache = new WeakMap<object, WeakMap<object, string>>();

/**
 * Parties du contour des départements qui sont une frontière terrestre (au-delà, à ~6 km, c'est encore de la terre, et non la
 * mer). Le long de ces parties seulement, la terre voisine est rendue jusqu'au contour et la frontière est tracée : la côte,
 * même tout près du bout d'une frontière (Cerbère), garde la mer jusqu'au contour.
 */
export function cheminBordTerrestre(departements: { d: string }[], frontieres: { pts?: number[] }[], terres: { d: string; minX: number; minY: number; maxX: number; maxY: number }[]): string {
  if (typeof document === 'undefined' || !departements.length || !frontieres.length) return '';
  const deja = cache.get(departements)?.get(frontieres);
  if (deja !== undefined) return deja;
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return '';
  // Seuls les points proches d'une frontière (grille de 2 liserés) sont examinés.
  const pas = LISERE * 2;
  const cases = new Set<number>();
  const cle = (i: number, j: number) => i * 100003 + j;
  for (const f of frontieres) {
    const p = f.pts;
    if (!p) continue;
    for (let i = 0; i < p.length; i += 2) cases.add(cle(Math.floor(p[i] / pas), Math.floor(p[i + 1] / pas)));
  }
  const proche = (x: number, y: number) => {
    const i = Math.floor(x / pas);
    const j = Math.floor(y / pas);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (cases.has(cle(i + a, j + b))) return true;
    return false;
  };
  const anneauxDeps = departements.map((c) => anneauxTrace(c.d));
  const formesDeps = departements.map((c, k) => forme(c.d, anneauxDeps[k]));
  const formesTerres = terres.map((t) => ({ chemin: new Path2D(t.d), minX: t.minX, minY: t.minY, maxX: t.maxX, maxY: t.maxY }));
  const dans = (formes: Forme[], x: number, y: number) => formes.some((f) => x >= f.minX && x <= f.maxX && y >= f.minY && y <= f.maxY && ctx.isPointInPath(f.chemin, x, y));
  const R = LISERE * 0.7;
  let d = '';
  for (const anneaux of anneauxDeps)
    for (const p of anneaux) {
      const n = p.length / 2;
      let suite: string[] = [];
      const finir = () => {
        if (suite.length >= 2) d += `M${suite.join('L')}`;
        suite = [];
      };
      for (let i = 0; i < n; i++) {
        const x = p[2 * i];
        const y = p[2 * i + 1];
        let bord = false;
        if (proche(x, y)) {
          const a = (i - 1 + n) % n;
          const b = (i + 1) % n;
          let nx = -(p[2 * b + 1] - p[2 * a + 1]);
          let ny = p[2 * b] - p[2 * a];
          const long = Math.hypot(nx, ny) || 1;
          nx /= long;
          ny /= long;
          const avant = dans(formesDeps, x + nx * R, y + ny * R);
          const apres = dans(formesDeps, x - nx * R, y - ny * R);
          // Limite entre deux départements (France des deux côtés) : ni côte ni frontière.
          if (avant !== apres) bord = dans(formesTerres, avant ? x - nx * R : x + nx * R, avant ? y - ny * R : y + ny * R);
        }
        if (bord) suite.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
        else finir();
      }
      finir();
    }
  if (!cache.has(departements)) cache.set(departements, new WeakMap());
  cache.get(departements)!.set(frontieres, d);
  return d;
}

/** Centre approximatif de la France : les frontières s'en éloignent, le côté « étranger » est celui opposé à ce point. */
const CENTRE_FRANCE = versMonde(46.6, 2.4);

/**
 * Bande de terre étrangère à conserver le long des frontières : la ligne est décalée du côté étranger (à l'opposé du centre de
 * la France), de sorte que le liseré de côte français, qui touche la frontière au bord de la mer, reste masqué.
 * `lignes` : frontières, points en pixels monde aplatis [x, y, x, y…].
 */
export function cheminEtranger(lignes: { pts: number[] }[], decalage: number, dansFrance: (x: number, y: number) => boolean): string {
  let d = '';
  for (const l of lignes) {
    const p = l.pts;
    const n = p.length / 2;
    if (n < 2) continue;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      let tx = p[2 * b] - p[2 * a];
      let ty = p[2 * b + 1] - p[2 * a + 1];
      const long = Math.hypot(tx, ty) || 1;
      tx /= long;
      ty /= long;
      let nx = -ty;
      let ny = tx;
      // Côté étranger : celui qui n'est pas dans un département ; à défaut (frontière hors de France), à l'opposé du centre de la France.
      const x = p[2 * i];
      const y = p[2 * i + 1];
      const devant = dansFrance(x + nx * 2.2, y + ny * 2.2);
      const derriere = dansFrance(x - nx * 2.2, y - ny * 2.2);
      if (devant !== derriere ? devant : (x - CENTRE_FRANCE.x) * nx + (y - CENTRE_FRANCE.y) * ny < 0) {
        nx = -nx;
        ny = -ny;
      }
      d += `${i ? 'L' : 'M'}${(p[2 * i] + nx * decalage).toFixed(1)} ${(p[2 * i + 1] + ny * decalage).toFixed(1)}`;
    }
  }
  return d;
}
