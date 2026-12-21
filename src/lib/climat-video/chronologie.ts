/** Chronologie d'une vidéo : quel jour montrer à chaque instant. Toujours un vrai jour de la série, jamais une valeur entre deux jours. */
export interface Chronologie {
  total: number;
  /** Jour montré à l'instant t (s). */
  jour: (t: number) => number;
  /** Secondes écoulées depuis le début de la séquence finale, -1 avant. */
  fin: (t: number) => number;
}

/** Arrêt sur le premier jour, le temps de lire le titre (s). */
export const ACCROCHE = 1.4;
/** Ralentissement : jours de part et d'autre d'un événement, et secondes ajoutées autour de lui. */
const RAYON = 45;
const SECONDES = 1.3;

export function creerChronologie(o: { j0: number; j1: number; duree: number; fin: number; evenements: number[] }): Chronologie {
  const n = o.j1 - o.j0;
  const defilement = Math.max(2, o.duree - o.fin - ACCROCHE);
  const lents = o.evenements.filter((e) => e > o.j0 && e < o.j1);
  // Poids de chaque jour (temps qu'il occupe) ; les ralentis ne prennent jamais plus de la moitié du défilement.
  const poids = new Float64Array(n + 1).fill(1);
  const ajout = Math.min(SECONDES, (defilement * 0.5) / Math.max(1, lents.length));
  const reste = defilement - ajout * lents.length;
  const force = (ajout * n) / (reste * RAYON);
  for (const e of lents) {
    for (let j = Math.max(o.j0, e - RAYON); j <= Math.min(o.j1, e + RAYON); j++) poids[j - o.j0] += force * (0.5 + 0.5 * Math.cos((Math.PI * (j - e)) / RAYON));
  }
  const cumul = new Float64Array(n + 1);
  for (let k = 1; k <= n; k++) cumul[k] = cumul[k - 1] + poids[k];
  return {
    total: ACCROCHE + defilement + o.fin,
    jour: (t) => {
      const but = Math.max(0, Math.min(1, (t - ACCROCHE) / defilement)) * cumul[n];
      let a = 0;
      let b = n;
      while (a < b) {
        const m = (a + b) >> 1;
        if (cumul[m] < but - 1e-9) a = m + 1;
        else b = m;
      }
      return o.j0 + a;
    },
    fin: (t) => (t >= ACCROCHE + defilement ? t - ACCROCHE - defilement : -1),
  };
}
