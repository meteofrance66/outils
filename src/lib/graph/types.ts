/** Module Graph : types partagés par le serveur (calcul des séries) et la page (graphiques). */

/** Un jour d'une zone : moyennes (sur les stations de basse altitude) de la maximale, de la minimale (°C) et de la pluie (mm). */
export interface JourGraph {
  /** Date AAAA-MM-JJ. */
  d: string;
  tx: number | null;
  tn: number | null;
  rr: number | null;
}

/** Normales 1991-2020 de la zone, par mois (indice 0 = janvier) : maxi, mini moyens (°C), cumul de pluie du mois (mm). */
export interface NormalesGraph {
  tx: (number | null)[];
  tn: (number | null)[];
  rr: (number | null)[];
}

export interface ZoneGraph {
  /** Jours triés ; seuls les jours pour lesquels on a des relevés y figurent (il peut y avoir des trous). */
  jours: JourGraph[];
  normales: NormalesGraph;
  /** Nombre de stations de la zone dans le panel. */
  stations: number;
}

export interface DonneesGraph {
  /** Instant du calcul (ISO UTC). */
  genere: string;
  /** Dernier jour disponible (AAAA-MM-JJ). */
  derniereDate: string;
  /** Clés : « FR », « reg:<région> », « dep:<code> » (le 20 est la Corse entière). */
  zones: Record<string, ZoneGraph>;
}

/** Une année d'une zone : température moyenne (°C) et cumul de pluie (mm), estimés d'après les écarts à la normale des stations. */
export interface AnneeGraph {
  a: number;
  tm: number | null;
  rr: number | null;
}

/** Séries annuelles d'une zone (classements des années les plus chaudes, froides, pluvieuses, sèches). */
export interface ZoneAnnees {
  annees: AnneeGraph[];
  /** Normales annuelles 1991-2020 de la zone. */
  normales: { tm: number | null; rr: number | null };
  /** Année en cours, estimée : les mois manquants (numéros 1 à 12) sont comptés à la normale. Absent si l'année n'est pas classée. */
  estimee?: { a: number; moisALaNormale: number[] };
  /** Stations qui ont servi (au moins un mois), température et pluie. */
  stations: { tm: number; rr: number };
}

export type ReponseAnnees = { etat: 'pret'; genere: string; zone: ZoneAnnees } | { etat: 'absente' } | { etat: 'calcul'; avancement: string };

/**
 * Réponses de l'API (les séries de toutes les zones pèsent ~3 Mo : la page ne charge que la zone affichée).
 * /api/graph/ : la liste des zones, ou l'état du calcul quand il n'est pas fini ; /api/graph/?zone=<clé> : une seule zone.
 */
export type ReponseGraph =
  | { etat: 'pret'; genere: string; derniereDate: string; zones: string[]; stationsFR: number | null }
  | { etat: 'calcul'; avancement: string };
export type ReponseZone = { etat: 'pret'; zone: ZoneGraph } | { etat: 'absente' };

/** Valeurs mensuelles d'une zone : une ligne de 12 mois par année depuis `debut`, température moyenne (°C) et pluie (mm). */
export interface MoisZone {
  debut: number;
  t: (number | null)[][];
  r: (number | null)[][];
}
