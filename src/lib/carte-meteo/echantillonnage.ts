export interface PointPlan {
  code: string;
  x: number;
  y: number;
}

/**
 * Ordre de priorité des points pour « alléger » une carte : on part du point le plus central, puis on prend
 * toujours celui qui est le plus éloigné de ceux déjà choisis. Les N premiers sont ainsi toujours répartis
 * régulièrement sur la zone, quel que soit N.
 * `dejaPlaces` : points déjà retenus par ailleurs (ex. valeurs extrêmes) ; on part alors du point le plus éloigné d'eux,
 * pour combler les vides au lieu de s'entasser autour.
 */
export function ordreRepartition(points: PointPlan[], dejaPlaces: { x: number; y: number }[] = []): string[] {
  if (points.length === 0) return [];
  const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
  const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  const auxPlaces = points.map((p) => dejaPlaces.reduce((m, q) => Math.min(m, distance(p, q)), Infinity));

  let premier = points[0];
  if (dejaPlaces.length) {
    let iPremier = 0;
    for (let i = 1; i < points.length; i++) if (auxPlaces[i] > auxPlaces[iPremier]) iPremier = i;
    premier = points[iPremier];
  } else {
    for (const p of points) if (distance(p, { x: cx, y: cy }) < distance(premier, { x: cx, y: cy })) premier = p;
  }

  const ordre = [premier];
  // Marque des points déjà pris (au lieu de `ordre.includes`, en O(n) : les ~400 communes d'un département restent rapides).
  const pris = points.map((p) => p === premier);
  const plusProche = points.map((p, i) => Math.min(distance(p, premier), auxPlaces[i]));
  while (ordre.length < points.length) {
    let meilleur = -1;
    for (let i = 0; i < points.length; i++) {
      if (pris[i]) continue;
      if (meilleur < 0 || plusProche[i] > plusProche[meilleur]) meilleur = i;
    }
    ordre.push(points[meilleur]);
    pris[meilleur] = true;
    for (let i = 0; i < points.length; i++) plusProche[i] = Math.min(plusProche[i], distance(points[i], points[meilleur]));
  }
  return ordre.map((p) => p.code);
}
