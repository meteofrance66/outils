/** Indice ATMO : types et classes partagés par le serveur et la page (aucun accès réseau ici). */

/** [indice global, NO2, SO2, O3, PM10, PM2,5, n° de la zone de diffusion (commune ou EPCI) dans `zones`]. Indices de 0 à 7. */
export type Indices = [number, number, number, number, number, number, number];

export interface JourAtmo {
  /** Jour d'échéance (AAAA-MM-JJ). */
  date: string;
  /** Dernière mise à jour des données de ce jour (horodatage fourni par Atmo France). */
  maj: string;
  /** Observatoires (AASQA) qui ont fourni les indices. */
  sources: string[];
  /** Noms des zones de diffusion (communes ou intercommunalités). */
  zones: string[];
  /** Indices par code INSEE de commune. */
  communes: Record<string, Indices>;
}

export interface ReponseAtmo {
  /** atmo : indice officiel des AASQA ; cams : indice calculé d'après la prévision Copernicus. */
  source?: 'atmo' | 'cams';
  genere: string;
  /** Jour J0 (Paris). */
  aujourdhui: string;
  jours: JourAtmo[];
}

/** Classes officielles de l'indice ATMO (arrêté du 10 juillet 2020), couleurs de la notice Atmo France. */
export const CLASSES_ATMO = [
  { code: 1, libelle: 'Bon', couleur: '#50F0E6' },
  { code: 2, libelle: 'Moyen', couleur: '#50CCAA' },
  { code: 3, libelle: 'Dégradé', couleur: '#F0E641' },
  { code: 4, libelle: 'Mauvais', couleur: '#FF5050' },
  { code: 5, libelle: 'Très mauvais', couleur: '#960032' },
  { code: 6, libelle: 'Extrêmement mauvais', couleur: '#872181' },
] as const;
/** 0 : donnée absente ; 7 : événement (incendie, accident industriel…). */
export const SANS_DONNEE = { couleur: '#E4E1DB', libelle: 'Pas de donnée' };
export const EVENEMENT = { couleur: '#888888', libelle: 'Événement' };

export const POLLUANTS = [
  { indice: 1, nom: 'NO₂', long: 'dioxyde d’azote' },
  { indice: 2, nom: 'SO₂', long: 'dioxyde de soufre' },
  { indice: 3, nom: 'O₃', long: 'ozone' },
  { indice: 4, nom: 'PM10', long: 'particules PM10' },
  { indice: 5, nom: 'PM2,5', long: 'particules fines PM2,5' },
] as const;

export const MENTION_ATMO = 'Source : Atmo France / AASQA, indice ATMO (licence ODbL).';
export const MENTION_CAMS = 'Source : Copernicus Atmosphere Monitoring Service (CAMS), prévision d’ensemble européenne ; indice calculé par Alertes-Météo avec les seuils de l’indice ATMO.';

/**
 * Seuils hauts des classes 1 à 5 de l'indice ATMO (arrêté du 10 juillet 2020, µg/m³) ; au-delà du dernier : classe 6.
 * O₃, NO₂ et SO₂ : maximum horaire de la journée ; PM10 et PM2,5 : moyenne de la journée.
 */
export const SEUILS_ATMO = {
  pm25: [10, 20, 25, 50, 75],
  pm10: [20, 40, 50, 100, 150],
  no2: [40, 90, 120, 230, 340],
  o3: [50, 100, 130, 240, 380],
  so2: [100, 200, 350, 500, 750],
} as const;

/** Classe (1 à 6) d'une concentration ; 0 si la valeur manque. */
export function classeDe(valeur: number | null | undefined, seuils: readonly number[]): number {
  if (valeur == null || !Number.isFinite(valeur) || valeur < 0) return 0;
  const i = seuils.findIndex((s) => valeur <= s);
  return i < 0 ? 6 : i + 1;
}

export function classe(code: number): { libelle: string; couleur: string } {
  if (code === 7) return EVENEMENT;
  return CLASSES_ATMO.find((c) => c.code === code) ?? SANS_DONNEE;
}

/**
 * Indices d'une commune ; pour un arrondissement de Paris, Lyon ou Marseille (contours de la carte), ceux de la ville
 * quand l'arrondissement n'a pas les siens (les indices sont publiés pour la commune entière).
 */
export function indiceDe(communes: Record<string, Indices>, code: string): Indices | undefined {
  const propre = communes[code];
  if (propre) return propre;
  if (/^751(0[1-9]|1\d|20)$/.test(code)) return communes['75056'];
  if (/^6938[1-9]$/.test(code)) return communes['69123'];
  if (/^132(0[1-9]|1[0-6])$/.test(code)) return communes['13055'];
  return undefined;
}

/** Polluants responsables de l'indice global (ceux qui atteignent sa classe). */
export function responsables(i: Indices): string[] {
  if (i[0] < 1 || i[0] > 6) return [];
  return POLLUANTS.filter((p) => i[p.indice] === i[0]).map((p) => p.nom);
}
