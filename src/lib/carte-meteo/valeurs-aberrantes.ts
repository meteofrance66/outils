/**
 * Mesures de température manifestement fausses (capteur défaillant : 42°C en décembre) : une station dont la valeur s'écarte beaucoup de celle
 * de ses voisines, ramenées à son altitude, est écartée. Aucune valeur n'est corrigée : la mesure est seulement exclue et signalée.
 */
export interface PointMesure {
  lat: number;
  lon: number;
  alt: number | null;
  v: number;
}

/** Rayon de recherche des voisines (km), nombre minimal de voisines, écart toléré (°C) et gradient d'altitude (°C par mètre). */
const RAYON_KM = 70;
const VOISINES_MIN = 5;
const ECART_MAX = 12;
const GRADIENT = 0.0065;

const mediane = (x: number[]) => {
  const t = [...x].sort((a, b) => a - b);
  const m = t.length >> 1;
  return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2;
};

/** Indices des mesures aberrantes, avec l'écart constaté à la médiane de leurs voisines. Une station isolée (peu de voisines) n'est jamais écartée. */
export function mesuresAberrantes(points: PointMesure[], ecartMax = ECART_MAX): Map<number, number> {
  const rayonLat = RAYON_KM / 111.2;
  const sortie = new Map<number, number>();
  // Les stations triées par latitude : on ne compare qu'avec celles de la bande de latitude voisine.
  const ordre = points.map((_, i) => i).sort((a, b) => points[a].lat - points[b].lat);
  const rang = new Map(ordre.map((idx, r) => [idx, r]));
  points.forEach((p, i) => {
    const voisines: number[] = [];
    const cosLat = Math.cos((p.lat * Math.PI) / 180);
    const r0 = rang.get(i)!;
    for (let r = r0 - 1; r >= 0 && p.lat - points[ordre[r]].lat <= rayonLat; r--) ajouter(ordre[r]);
    for (let r = r0 + 1; r < ordre.length && points[ordre[r]].lat - p.lat <= rayonLat; r++) ajouter(ordre[r]);
    function ajouter(j: number) {
      const q = points[j];
      const km = Math.hypot((q.lat - p.lat) * 111.2, (q.lon - p.lon) * 111.2 * cosLat);
      if (km <= RAYON_KM) voisines.push(j);
    }
    if (voisines.length < VOISINES_MIN) return;
    const ramenees = voisines.map((j) => points[j].v + (p.alt != null && points[j].alt != null ? GRADIENT * ((points[j].alt as number) - p.alt) : 0));
    const ecart = p.v - mediane(ramenees);
    if (Math.abs(ecart) > ecartMax) sortie.set(i, ecart);
  });
  return sortie;
}

export interface MesureEcartee {
  nom: string;
  dep: string;
  v: number;
  /** Écart (°C) à la médiane des stations voisines, ramenées à son altitude. */
  ecart: number;
}

/** Sépare les stations gardées de celles dont la mesure est aberrante. */
export function retirerAberrantes<T extends PointMesure & { nom: string; dep: string }>(stations: T[], ecartMax = ECART_MAX): { gardees: T[]; ecartees: MesureEcartee[] } {
  const a = mesuresAberrantes(stations, ecartMax);
  return {
    gardees: stations.filter((_, i) => !a.has(i)),
    ecartees: [...a].map(([i, ecart]) => ({ nom: stations[i].nom, dep: stations[i].dep, v: stations[i].v, ecart: Math.round(ecart * 10) / 10 })),
  };
}
