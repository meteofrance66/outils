/**
 * Climat futur d'une commune : projections DRIAS TRACC-2023 (médiane des modèles), par département (public/climat/2100, voir
 * scripts/climat-2100.mjs). Quatre périodes : 1976-2005, puis la France à +2°C (2030), +2,7°C (2050) et +4°C (2100).
 */
export const CHAMPS_2100 = ['TMm_yr', 'TXm_seas_JJA', 'TX30D_yr', 'TX35D_yr', 'TR_yr', 'RR_yr', 'RR_seas_DJF', 'RR_seas_JJA', 'Rx1d_yr', 'SWI04_yr', 'IFM40_yr'] as const;
export type Champ2100 = (typeof CHAMPS_2100)[number];
export const PERIODES_2100 = ['1976-2005', '2030', '2050', '2100'] as const;

export interface Fichier2100 {
  /** [code Insee, nom, point de grille, latitude, longitude] */
  communes: [string, string, number, number, number][];
  /** Par point de grille : une ligne par période, dans l'ordre de CHAMPS_2100. */
  points: Record<string, number[][]>;
}
export interface Commune2100 {
  insee: string;
  nom: string;
  periodes: number[][];
}

/** Nom comparable : sans accents, ni article initial (le fichier DRIAS écrit « Riceys » pour « Les Riceys »). */
const propre = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(le|la|les|l) /, '');

/** Commune du fichier : même nom (la plus proche s'il y en a plusieurs), sinon la plus proche. Garde le nom demandé, avec son article. */
export function trouverCommune(f: Fichier2100, nom: string, lat: number, lon: number): Commune2100 | null {
  const distance = (c: Fichier2100['communes'][number]) => (c[3] - lat) ** 2 + ((c[4] - lon) * Math.cos((lat * Math.PI) / 180)) ** 2;
  const homonymes = f.communes.filter((c) => propre(c[1]) === propre(nom));
  const [c] = (homonymes.length ? homonymes : [...f.communes]).sort((a, b) => distance(a) - distance(b));
  return c && f.points[c[2]] ? { insee: c[0], nom, periodes: f.points[c[2]] } : null;
}

export const valeurs2100 = (c: Commune2100, champ: Champ2100) => c.periodes.map((p) => p[CHAMPS_2100.indexOf(champ)]);

export async function charger2100(dep: string): Promise<Fichier2100> {
  const r = await fetch(`/climat/2100/${dep}.json`).catch(() => null);
  if (!r?.ok) throw new Error('Projections indisponibles pour ce département.');
  return r.json() as Promise<Fichier2100>;
}

export type Theme2100 = 'chaleur' | 'pluie' | 'secheresse';
interface Indicateur {
  champ: Champ2100;
  nom: string;
  /** Unité courte, collée ou non à la valeur. */
  unite: '°C' | 'jours' | 'nuits' | 'mm';
  decimales: 0 | 1;
  /** Écart en % (pluies) au lieu de l'unité. */
  relatif?: boolean;
}
export const THEMES_2100: { id: Theme2100; nom: string; emoji: string; couleurs: [string, string, string, string]; indicateurs: Indicateur[] }[] = [
  {
    id: 'chaleur',
    nom: 'Chaleur',
    emoji: '🔥',
    couleurs: ['#b9c6da', '#ffd166', '#ff9f43', '#ff5a4f'],
    indicateurs: [
      { champ: 'TMm_yr', nom: 'Température moyenne de l’année', unite: '°C', decimales: 1 },
      { champ: 'TXm_seas_JJA', nom: 'Maximale moyenne en été', unite: '°C', decimales: 1 },
      { champ: 'TX30D_yr', nom: 'Jours à 30°C ou plus par an', unite: 'jours', decimales: 0 },
      { champ: 'TX35D_yr', nom: 'Jours à 35°C ou plus par an', unite: 'jours', decimales: 0 },
      { champ: 'TR_yr', nom: 'Nuits à 20°C ou plus par an', unite: 'nuits', decimales: 0 },
    ],
  },
  {
    id: 'pluie',
    nom: 'Pluie',
    emoji: '🌧️',
    couleurs: ['#b9c6da', '#9fdcff', '#5fb4ff', '#5b8cff'],
    indicateurs: [
      { champ: 'RR_yr', nom: 'Pluie de l’année', unite: 'mm', decimales: 0, relatif: true },
      { champ: 'RR_seas_DJF', nom: 'Pluie de l’hiver', unite: 'mm', decimales: 0, relatif: true },
      { champ: 'RR_seas_JJA', nom: 'Pluie de l’été', unite: 'mm', decimales: 0, relatif: true },
      { champ: 'Rx1d_yr', nom: 'Jour le plus arrosé de l’année', unite: 'mm', decimales: 0, relatif: true },
    ],
  },
  {
    id: 'secheresse',
    nom: 'Sécheresse et feux',
    emoji: '🌵',
    couleurs: ['#b9c6da', '#ffe08a', '#f2a65a', '#e2703a'],
    indicateurs: [
      { champ: 'SWI04_yr', nom: 'Jours de sol sec par an', unite: 'jours', decimales: 0 },
      { champ: 'IFM40_yr', nom: 'Jours à risque élevé de feux par an', unite: 'jours', decimales: 0 },
      { champ: 'RR_seas_JJA', nom: 'Pluie de l’été', unite: 'mm', decimales: 0, relatif: true },
    ],
  },
];

const nombre = (v: number, d: number) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
/** Une valeur entre 0 et 0,5 s'écrit « <1 » : « 0 jour » serait faux. */
export function texteValeur2100(i: Indicateur, v: number): string {
  if (i.unite === '°C') return `${nombre(v, 1)}°C`;
  if (i.unite === 'mm') return `${nombre(v, 0)} mm`;
  return v > 0 && v < 0.5 ? '<1' : nombre(Math.round(v), 0);
}
/** Écart à 1976-2005, calculé sur les valeurs affichées pour que le lecteur retombe sur ses pieds. */
export function texteEcart2100(i: Indicateur, ref: number, v: number): string {
  const signe = (x: number) => (x > 0 ? '+' : '');
  if (i.relatif) {
    if (!(ref > 0)) return '';
    const pc = Math.round((v / ref - 1) * 100) || 0;
    return pc ? `${signe(pc)}${nombre(pc, 0)} %` : 'stable';
  }
  const f = 10 ** i.decimales;
  const e = (Math.round(v * f) - Math.round(ref * f)) / f;
  if (!e) return 'stable';
  const unite = i.unite === '°C' ? '°C' : ` ${Math.abs(e) < 2 ? i.unite.slice(0, -1) : i.unite}`;
  return `${signe(e)}${nombre(e, i.decimales)}${unite}`;
}
