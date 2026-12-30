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

/**
 * Frontières des cartes dessinées sur un canvas (affiches et vidéos). Le tracé Natural Earth est grossier : près de la France, il
 * passe à côté du contour exact des départements (Pyrénées, Andorre). Il est donc effacé à moins d'un liseré de la France, et la
 * frontière de la France suit le contour des départements (bordFrance), comme sur les cartes SVG (TerresCote).
 */
type TerresConnues = { anneaux: { d: string; minX: number; minY: number; maxX: number; maxY: number }[]; frontieres: { pts?: number[] }[] };
let terresConnues: TerresConnues | null = null;
/** Appelée au chargement des terres (FondStyle) : les dessins sur canvas n'en reçoivent que les tracés. */
export function retenirTerres(t: TerresConnues) {
  terresConnues = t;
}
const bords = new WeakMap<object, Path2D | null>();
/** Partie terrestre de la frontière de la France, au contour des départements (null tant que les terres ne sont pas chargées). */
export function bordFrance(departements: { d: string }[]): Path2D | null {
  if (!terresConnues || typeof Path2D === 'undefined') return null;
  if (bords.has(departements)) return bords.get(departements)!;
  const d = cheminBordTerrestre(departements, terresConnues.frontieres, terresConnues.anneaux);
  const p = d ? new Path2D(d) : null;
  bords.set(departements, p);
  return p;
}

let calque: HTMLCanvasElement | OffscreenCanvas | null = null;
/**
 * Frontières étrangères (dans le repère monde déjà posé sur `ctx`), effacées à moins d'un liseré de la France, puis la frontière
 * terrestre de la France au contour exact (`bord`).
 */
export function dessinerFrontieres(ctx: CanvasRenderingContext2D, france: Path2D, frontieres: Path2D, bord: Path2D | null, couleur: string, largeur: number) {
  const m = ctx.getTransform();
  const echelle = Math.hypot(m.a, m.b) || 1;
  const { width, height } = ctx.canvas;
  if (!calque || calque.width !== width || calque.height !== height) {
    calque = typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width, height }) : new OffscreenCanvas(width, height);
  }
  const o = calque.getContext('2d') as CanvasRenderingContext2D | null;
  if (o) {
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.clearRect(0, 0, width, height);
    o.setTransform(m);
    o.strokeStyle = couleur;
    o.lineWidth = largeur / echelle;
    o.lineJoin = 'round';
    o.stroke(frontieres);
    o.globalCompositeOperation = 'destination-out';
    o.fill(france);
    o.lineWidth = LISERE * 2;
    o.stroke(france);
    o.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(calque, 0, 0);
    ctx.restore();
  }
  if (bord) {
    ctx.save();
    ctx.strokeStyle = couleur;
    ctx.lineWidth = (largeur * 1.6) / echelle;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(bord);
    ctx.restore();
  }
}

const cotes = new WeakMap<object, Path2D | null>();
/**
 * Côte de la France au contour exact des départements : les points du contour extérieur (qui n'appartiennent qu'à un département),
 * sauf ceux d'une frontière terrestre (près d'une frontière, avec de la terre de l'autre côté). Null tant que les terres ne sont pas chargées.
 */
export function cheminCote(departements: { d: string }[]): Path2D | null {
  if (!terresConnues || typeof document === 'undefined' || typeof Path2D === 'undefined') return null;
  if (cotes.has(departements)) return cotes.get(departements)!;
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return null;
  const anneauxDeps = departements.map((c) => anneauxTrace(c.d));
  const vus = new Map<string, number>();
  const cleP = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  for (const anneaux of anneauxDeps)
    for (const p of anneaux) {
      const ici = new Set<string>();
      for (let i = 0; i < p.length; i += 2) ici.add(cleP(p[i], p[i + 1]));
      for (const k of ici) vus.set(k, (vus.get(k) ?? 0) + 1);
    }
  const pas = LISERE * 2;
  const cases = new Set<number>();
  const cle = (i: number, j: number) => i * 100003 + j;
  for (const f of terresConnues.frontieres) {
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
  const formesDeps = departements.map((c, k) => forme(c.d, anneauxDeps[k]));
  const formesTerres = terresConnues.anneaux.map((t) => ({ chemin: new Path2D(t.d), minX: t.minX, minY: t.minY, maxX: t.maxX, maxY: t.maxY }));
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
        let cote = (vus.get(cleP(x, y)) ?? 0) === 1;
        if (cote && proche(x, y)) {
          // Près d'une frontière : côte seulement si, du côté qui n'est pas la France, il n'y a pas de terre.
          const a = (i - 1 + n) % n;
          const b = (i + 1) % n;
          let nx = -(p[2 * b + 1] - p[2 * a + 1]);
          let ny = p[2 * b] - p[2 * a];
          const long = Math.hypot(nx, ny) || 1;
          nx /= long;
          ny /= long;
          const dehors = dans(formesDeps, x + nx * R, y + ny * R) ? [x - nx * R, y - ny * R] : [x + nx * R, y + ny * R];
          cote = !dans(formesTerres, dehors[0], dehors[1]);
        }
        if (cote) suite.push(cleP(x, y));
        else finir();
      }
      finir();
    }
  const r = d ? new Path2D(d) : null;
  cotes.set(departements, r);
  return r;
}

/**
 * Après le remplissage des terres (Natural Earth, grossier) : la mer recouvre la terre qui déborde au large de la côte exacte des
 * départements (bande étroite), sans toucher aux frontières terrestres (Espagne, Andorre, Llívia…).
 * À appeler dans le repère monde déjà posé sur `ctx`, avant de remplir la France.
 */
export function effacerCote(ctx: CanvasRenderingContext2D, departements: { d: string }[], france: Path2D, mer: string) {
  const cote = cheminCote(departements);
  if (!cote) return;
  const m = ctx.getTransform();
  const { width, height } = ctx.canvas;
  if (!calque || calque.width !== width || calque.height !== height) {
    calque = typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width, height }) : new OffscreenCanvas(width, height);
  }
  const o = calque.getContext('2d') as CanvasRenderingContext2D | null;
  if (!o) return;
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.clearRect(0, 0, width, height);
  o.setTransform(m);
  o.lineJoin = 'round';
  o.lineCap = 'butt';
  o.strokeStyle = mer;
  // La terre du Natural Earth dépasse rarement de plus de 5 unités la côte des départements (mesuré : 95 % des points) : bande de 7,7 de part et d'autre.
  o.lineWidth = LISERE * 1.4;
  o.stroke(cote);
  o.globalCompositeOperation = 'destination-out';
  o.fill(france);
  // Là où la côte rejoint une frontière (Cerbère, Hendaye, Menton), la bande déborderait sur la terre voisine : on la retire
  // le long de la frontière terrestre, sur la même largeur.
  const bord = bordFrance(departements);
  if (bord) o.stroke(bord);
  o.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(calque, 0, 0);
  ctx.restore();
}
