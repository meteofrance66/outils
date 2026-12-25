/** Géométrie des traits qui relient une bulle à sa station, pour les placer sans qu'ils se croisent. */

interface Point {
  x: number;
  y: number;
}
interface Rectangle {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Un segment (trait d'une bulle à sa station) traverse-t-il ce rectangle (marge de 3 px) ? */
export function segmentTouche(r: Rectangle, a: Point, b: Point): boolean {
  const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
  for (let i = 0; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n;
    const y = a.y + ((b.y - a.y) * i) / n;
    if (x >= r.x - 3 && x <= r.x + r.w + 3 && y >= r.y - 3 && y <= r.y + r.h + 3) return true;
  }
  return false;
}

/** Distance d'un point au segment [a, b]. */
export function distanceAuTrait(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const f = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - f * dx, p.y - a.y - f * dy);
}

/** `marge` : distance (px) au-dessous de laquelle un trait passe « sur » une station. Deux traits (du bord de la bulle `a` à la station `s`) se gênent : ils se croisent, ou l'un passe sur la station de l'autre. */
export function traitsGenes(a1: Point, s1: Point, a2: Point, s2: Point, marge = 8): boolean {
  const cote = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  if (cote(a1, s1, a2) * cote(a1, s1, s2) < 0 && cote(a2, s2, a1) * cote(a2, s2, s1) < 0) return true;
  return distanceAuTrait(s1, a2, s2) < marge || distanceAuTrait(s2, a1, s1) < marge;
}
