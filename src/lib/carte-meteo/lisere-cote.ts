import { versMonde } from './projection-france';

/**
 * Le long de la côte française, la terre du Natural Earth (1:50 m) dépasse un peu des contours des départements : ce liseré est
 * masqué, sauf près des frontières terrestres, où l'on retrouve bien la terre voisine. Partagé par les affiches (FondStyle) et les
 * vidéos (video-neige).
 */

/** Largeur (pixels monde, ≈ 0,9 km) du liseré retiré : ~5 km de part et d'autre du contour des départements, quel que soit le zoom. */
export const LISERE = 11;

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
