/**
 * Précipitations et sécheresses de chaque année, par maille SIM2 de 8 km (scripts/vagues-sim2/precipitations.py), calculées sur VPS3.1 à
 * partir des valeurs quotidiennes de Météo-France : cumuls, jours de pluie, plus longue période sans pluie, humidité des sols.
 */
export const BASE_PRECIPITATIONS = process.env.NEXT_PUBLIC_BASE_PRECIPITATIONS ?? 'https://data.alertes-meteo.com/precipitations-sim2/';

export interface IndexPrecipitations {
  maj: string;
  /** Premier jour de la série (1er janvier 1959) et dernier jour connu. */
  debut: string;
  fin: string;
  /** Période de référence de la sécheresse des sols, « 1991-2020 ». */
  reference: string;
  /** [Lambert x, y, latitude, longitude] de chaque maille. */
  points: number[][];
}

/** Une valeur par année, depuis la première année de l'index (null si elle manque). */
export interface IndicateursPluie {
  /** Cumuls de l'année, mm. */
  rr: (number | null)[];
  etp: (number | null)[];
  /** Jours de 1, 20, 50 et 100 mm ou plus. */
  j1: (number | null)[];
  j20: (number | null)[];
  j50: (number | null)[];
  j100: (number | null)[];
  /** Jour le plus arrosé : mm et jour de l'année (1 = 1er janvier). */
  rx: ({ valeur: number; jour: number } | null)[];
  /** Plus longue suite de jours à moins de 1 mm dans l'année : durée et dernier jour. */
  sec: ({ duree: number; jour: number } | null)[];
  /** Humidité moyenne des sols (SWI, 0 à 1 environ). */
  swi: (number | null)[];
  /** Jours de sol très sec, et plus longue suite. */
  ss: (number | null)[];
  ssl: (number | null)[];
}

async function lire<T>(chemin: string): Promise<T> {
  const r = await fetch(BASE_PRECIPITATIONS + chemin).catch(() => null);
  if (!r?.ok) throw new Error('Données des précipitations indisponibles pour le moment.');
  return r.json() as Promise<T>;
}

export async function chargerIndexPrecipitations(): Promise<IndexPrecipitations> {
  const [index, grille] = await Promise.all([lire<Omit<IndexPrecipitations, 'points'>>('index.json'), lire<{ points: number[][] }>('grille.json')]);
  return { ...index, points: grille.points };
}

type Brut = Record<'rr' | 'etp' | 'j1' | 'j20' | 'j50' | 'j100' | 'swi' | 'ss' | 'ssl', (number | null)[]> & {
  rx: ([number, number] | null)[];
  sec: ([number, number] | null)[];
};

export async function chargerPrecipitations(maille: number): Promise<IndicateursPluie> {
  return lirePrecipitations(await lire<Brut>(`m/${maille}.json`));
}

/** Fichier d'une maille vers des unités lisibles : dixièmes de mm en mm, millièmes en fraction. */
export function lirePrecipitations(x: Brut): IndicateursPluie {
  const div = (l: (number | null)[], f: number) => l.map((v) => (v === null ? null : v / f));
  return {
    rr: div(x.rr, 10),
    etp: div(x.etp, 10),
    j1: x.j1,
    j20: x.j20,
    j50: x.j50,
    j100: x.j100,
    rx: x.rx.map((e) => (e ? { valeur: e[0] / 10, jour: e[1] } : null)),
    sec: x.sec.map((e) => (e && e[0] > 0 ? { duree: e[0], jour: e[1] } : null)),
    swi: div(x.swi, 1000),
    ss: x.ss,
    ssl: x.ssl,
  };
}
