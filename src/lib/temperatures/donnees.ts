/**
 * Gelées, nuits tropicales, fortes chaleurs, canicules, températures extrêmes et moyenne de chaque année, par maille SIM2 de 8 km
 * (scripts/vagues-sim2/indicateurs.py), calculés sur VPS3.1 à partir des températures quotidiennes de Météo-France.
 */
export const BASE_TEMPERATURES = process.env.NEXT_PUBLIC_BASE_TEMPERATURES ?? 'https://data.alertes-meteo.com/temperatures-sim2/';

export interface IndexTemperatures {
  maj: string;
  /** Premier jour de la série (1er janvier 1959) et dernier jour connu. */
  debut: string;
  fin: string;
  seuils_canicule: string;
  /** [Lambert x, y, latitude, longitude] de chaque maille. */
  points: number[][];
}

export interface Episode {
  /** Premier jour, depuis le 1er janvier 1958, et durée. */
  jour: number;
  duree: number;
  /** Plus hautes moyennes sur trois jours des maximales et des minimales, °C. */
  ibmx: number;
  ibmn: number;
}
export interface Canicule {
  deps: string[];
  /** Seuils IBMn et IBMx du département, °C. */
  seuils: [number, number];
  jours: number[];
  episodes: Episode[];
}
export interface Extreme {
  /** °C, et jour de l'année (1 = 1er janvier). */
  valeur: number;
  jour: number;
}
/** Une valeur par année, depuis la première année de l'index. */
export interface IndicateursLieu {
  gel: number[];
  gel5: number[];
  sd: number[];
  nt: number[];
  c30: number[];
  c35: number[];
  tx: (Extreme | null)[];
  tn: (Extreme | null)[];
  tm: (number | null)[];
  can: Canicule[];
}

async function lire<T>(chemin: string): Promise<T> {
  const r = await fetch(BASE_TEMPERATURES + chemin).catch(() => null);
  if (!r?.ok) throw new Error('Données des températures indisponibles pour le moment.');
  return r.json() as Promise<T>;
}

export async function chargerIndexTemperatures(): Promise<IndexTemperatures> {
  const [index, grille] = await Promise.all([lire<Omit<IndexTemperatures, 'points'>>('index.json'), lire<{ points: number[][] }>('grille.json')]);
  return { ...index, points: grille.points };
}

type Brut = Record<'gel' | 'gel5' | 'sd' | 'nt' | 'c30' | 'c35', number[]> & {
  tx: ([number, number] | null)[];
  tn: ([number, number] | null)[];
  tm: (number | null)[];
  can: { d: string[]; s: [number, number]; j: number[]; e: number[][] }[];
};

export async function chargerIndicateurs(maille: number): Promise<IndicateursLieu> {
  const x = await lire<Brut>(`m/${maille}.json`);
  const extreme = (e: [number, number] | null) => (e ? { valeur: e[0] / 10, jour: e[1] } : null);
  return {
    gel: x.gel,
    gel5: x.gel5,
    sd: x.sd,
    nt: x.nt,
    c30: x.c30,
    c35: x.c35,
    tx: x.tx.map(extreme),
    tn: x.tn.map(extreme),
    tm: x.tm.map((v) => (v === null ? null : v / 10)),
    can: x.can.map((c) => ({ deps: c.d, seuils: c.s, jours: c.j, episodes: c.e.map((e) => ({ jour: e[0], duree: e[1], ibmx: e[2] / 10, ibmn: e[3] / 10 })) })),
  };
}

/** Seuils de canicule de la commune : ceux de son département s'il fait partie de la maille, sinon ceux du département principal de la maille. */
export const caniculeDe = (lieu: IndicateursLieu, dep: string): Canicule | null => lieu.can.find((c) => c.deps.includes(dep)) ?? lieu.can[0] ?? null;
