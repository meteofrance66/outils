/**
 * Vidéos climatologiques verticales (1080 × 1920) : réglages de l'habillage, communs à tous les paramètres (neige, gelées, canicules…).
 * Le moteur est coupé en quatre, sans dépendance de l'un à l'autre : les données et la carte viennent du module du paramètre (pour la neige,
 * lib/neige-france), la chronologie (chronologie.ts) dit quel jour montrer à chaque instant, l'habillage (habillage.ts) dessine titre,
 * chiffres, légende, graphique et fin. Un nouveau paramètre fournit un `SujetClimat` et sa carte.
 */
export interface CouleursClimat {
  mer: string;
  terres: string;
  /** Le phénomène a lieu le jour affiché. */
  actuel: string;
  /** Dernière fois récente, puis de plus en plus ancienne. */
  recent: string;
  ancien: string;
  tresAncien: string;
  /** Plus rien depuis la durée limite. */
  absent: string;
  /** Pas assez de recul pour le savoir. */
  inconnu: string;
}

export const COULEURS_CLIMAT: CouleursClimat = {
  mer: '#0d172c', terres: '#1b2b4b', actuel: '#ffffff', recent: '#92d4ff', ancien: '#548cb8', tresAncien: '#34455c', absent: '#edb459', inconnu: '#6f6a86',
};
export const NOMS_COULEURS: Record<keyof CouleursClimat, string> = {
  mer: 'Mers', terres: 'Pays voisins', actuel: 'Neige ce jour-là', recent: 'Neige récente', ancien: 'Neige ancienne', tresAncien: 'Neige très ancienne', absent: 'Sans neige depuis 10 ans', inconnu: 'Pas assez de recul',
};

export interface ConfigClimat {
  /** null : le texte proposé par le sujet. [crochets] : jaune doré ; {accolades} : bleu glacier. */
  titre: string | null;
  sousTitre: string | null;
  question: string;
  adresse: string;
  logoId: string;
  couleurs: CouleursClimat;
  /** Mailles : chaque carré de 8 km tel quel. Doux : limites arrondies suivant le relief. */
  contours: 'mailles' | 'doux';
  tailleCarte: number;
  taillePolices: number;
  hauteurGraphe: number;
  indicateurs: 'haut' | 'bas';
  /** Durée totale (s), séquence finale comprise. */
  duree: number;
  fin: number;
  fps: 30 | 60;
  animTitre: boolean;
  animFin: boolean;
  curseur: boolean;
  evenements: boolean;
  ralentir: boolean;
  /** Choix de l'utilisateur, par date de l'événement : affiché ou non, nom donné. */
  choixEvenements: Record<string, { actif?: boolean; nom?: string }>;
}

export const CONFIG_CLIMAT: ConfigClimat = {
  titre: null, sousTitre: null, question: 'Et [chez vous], quand a-t-il {neigé} pour la dernière fois ?', adresse: 'www.alertes-meteo.com', logoId: 'aucun', couleurs: COULEURS_CLIMAT, contours: 'mailles',
  tailleCarte: 1.05, taillePolices: 1, hauteurGraphe: 1, indicateurs: 'haut', duree: 60, fin: 4.5, fps: 30, animTitre: true, animFin: true, curseur: true, evenements: true, ralentir: true, choixEvenements: {},
};

/** Zones que TikTok, Reels et Shorts recouvrent (1080 × 1920) : barre du haut, description en bas, boutons à droite. */
export const ZONES_SURES = { haut: 170, bas: 335, gauche: 56, droite: 150 };
/** Formats des images et des vidéos. TikTok / Reels d'abord : les autres n'ont pas de zone recouverte. */
export const FORMATS_CLIMAT = [
  { id: 'tiktok', nom: 'TikTok / Reels', L: 1080, H: 1920 },
  { id: 'portrait', nom: 'Portrait', L: 1080, H: 1350 },
  { id: 'carre', nom: 'Carré', L: 1080, H: 1080 },
  { id: 'paysage', nom: 'Paysage', L: 1920, H: 1080 },
] as const;
export type FormatClimat = (typeof FORMATS_CLIMAT)[number];

export interface Evenement {
  /** Jour (indice) et date ISO. */
  jour: number;
  date: string;
  valeur: number;
  nom: string;
  actif: boolean;
}

/** Ce qu'un paramètre climatique fournit à l'habillage. Aucune valeur n'est calculée ni interpolée par l'habillage. */
export interface SujetClimat {
  titre: string;
  sousTitre: string;
  /** Chiffres du jour affiché, dans l'ordre : `ton` choisit la couleur. */
  indicateurs: (n: number) => { valeur: string; legende: string[]; ton: 'froid' | 'chaud' }[];
  /** `inconnu` : remplace la ligne « absent » tant que le recul manque pour l'affirmer. */
  legende: (n: number) => { actuel: string[]; echelle: string[]; reperes: string[]; absent: string[]; inconnu: string[] | null };
  graphe: {
    titre: string;
    /** Valeur de chaque jour (NaN : jour manquant) et moyenne de chaque saison, dans la même unité. */
    valeurs: Float32Array;
    saisons: { debut: number; fin: number; moyenne: number }[];
    max: number;
    graduations: { v: number; texte: string }[];
    legendeJour: string;
    legendeSaison: string;
  };
  evenements: Evenement[];
  texteEvenement: (e: Evenement) => string;
  sources: string[];
}

export const rvb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Échelle continue de l'ancienneté, en 256 pas. */
export function rampe(c: CouleursClimat): number[][] {
  const [a, b, d] = [rvb(c.recent), rvb(c.ancien), rvb(c.tresAncien)];
  return Array.from({ length: 256 }, (_, i) => {
    const f = (i / 255) * 2;
    const [p, q, t] = f <= 1 ? [a, b, f] : [b, d, f - 1];
    return p.map((v, k) => Math.round(v + (q[k] - v) * t));
  });
}
