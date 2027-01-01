/**
 * Calendrier des inondations : mois où commencent le plus souvent les épisodes d'inondation reconnus en catastrophe naturelle, par
 * département, d'après la base GASPAR (Géorisques). Statistique historique : ni une prévision, ni un niveau de risque actuel.
 *
 * Méthode (voir aussi METHODE_COURTE) :
 *  1. GASPAR donne une ligne par commune et par péril reconnu, avec la date de début de l'événement (jamais la date de l'arrêté n'est
 *     utilisée). Le fichier préparé (scripts/calendrier-inondations.mjs) regroupe déjà les communes d'un département qui ont la même
 *     catégorie, la même date de début et la même date de fin.
 *  2. GASPAR n'a pas d'identifiant d'événement (l'identifiant est celui de l'arrêté, qui peut réunir des événements sans rapport, et un
 *     même événement peut être reconnu par plusieurs arrêtés). Dans un département, les reconnaissances des catégories choisies dont les
 *     dates de début sont à 2 jours au plus l'une de l'autre, de proche en proche et sans dépasser 7 jours depuis la première, forment
 *     un seul épisode. Son mois est celui de sa première date de début.
 *  3. Un épisode est compté dans la période si sa première date de début y tombe. Chaque épisode compte une fois, quel que soit le
 *     nombre de communes touchées.
 */

export const ORIGINE = Date.UTC(1982, 0, 1);
const JOUR = 86_400_000;
/** Écart maximal (jours) entre deux dates de début voisines d'un même épisode. */
export const ECART_VOISINES = 2;
/** Étendue maximale (jours) d'un épisode, de sa première à sa dernière date de début. */
export const ETENDUE_MAX = 7;
/** En dessous de ce nombre d'épisodes, le mois dominant n'est pas affiché (données insuffisantes). */
export const SEUIL_EPISODES = 5;

export type IdCategorie = 'inondation' | 'nappe' | 'vagues';

export const CATEGORIES: { id: IdCategorie; libelle: string; court: string; perils: string; aide: string }[] = [
  { id: 'inondation', libelle: 'Inondations et coulées de boue', court: 'inondations et coulées de boue', perils: 'ICB, COB', aide: 'Péril « Inondations et/ou coulées de boue » : débordements, ruissellement, et aussi la plupart des submersions marines.' },
  { id: 'nappe', libelle: 'Remontées de nappe', court: 'remontées de nappe', perils: 'IRN', aide: 'Péril « Inondations remontée de nappe ».' },
  {
    id: 'vagues',
    libelle: 'Chocs mécaniques des vagues',
    court: 'chocs mécaniques des vagues',
    perils: 'CMV',
    aide: 'GASPAR n’a pas de catégorie « submersion marine » distincte : ce péril côtier est le plus proche. Les submersions elles-mêmes sont en général reconnues en « inondations ».',
  },
];

/** Données préparées (public/climat/inondations-catnat.json). */
export interface DonneesCatnat {
  source: string;
  url: string;
  licence: string;
  extraction: string | null;
  genere: string;
  origine: string;
  premiereDate: string;
  derniereDate: string;
  categories: IdCategorie[];
  perils: Record<string, number>;
  /** Par département : [début (jours depuis l'origine), durée (jours), catégorie (indice), communes]. */
  deps: Record<string, [number, number, number, number][]>;
}

export interface Episode {
  /** Première et dernière date de début (jours depuis l'origine). */
  debut: number;
  dernierDebut: number;
  mois: number;
  annee: number;
  categories: IdCategorie[];
  /** Reconnaissances départementales regroupées, et somme de leurs communes (une commune reconnue deux fois compte deux fois). */
  reconnaissances: number;
  communes: number;
}

export const dateDe = (jour: number) => new Date(ORIGINE + jour * JOUR);
export const isoDe = (jour: number) => dateDe(jour).toISOString().slice(0, 10);

/** Épisodes d'un département pour les catégories choisies, dont la première date de début tombe entre `anDebut` et `anFin` inclus. */
export function episodesDepartement(lignes: DonneesCatnat['deps'][string], categories: IdCategorie[], ordre: IdCategorie[], anDebut: number, anFin: number): Episode[] {
  const voulues = new Set(categories.map((c) => ordre.indexOf(c)).filter((i) => i >= 0));
  const retenues = lignes.filter((l) => voulues.has(l[2])).sort((a, b) => a[0] - b[0]);
  const episodes: Episode[] = [];
  let courant: Episode | null = null;
  const cats = new Set<number>();
  const fermer = () => {
    if (!courant) return;
    courant.categories = [...cats].sort().map((i) => ordre[i]);
    episodes.push(courant);
    cats.clear();
  };
  for (const [debut, , cat, communes] of retenues) {
    if (courant && debut - courant.dernierDebut <= ECART_VOISINES && debut - courant.debut <= ETENDUE_MAX) {
      courant.dernierDebut = debut;
      courant.reconnaissances++;
      courant.communes += communes;
    } else {
      fermer();
      const d = dateDe(debut);
      courant = { debut, dernierDebut: debut, mois: d.getUTCMonth(), annee: d.getUTCFullYear(), categories: [], reconnaissances: 1, communes };
    }
    cats.add(cat);
  }
  fermer();
  return episodes.filter((e) => e.annee >= anDebut && e.annee <= anFin);
}

export type Statut = 'aucun' | 'insuffisant' | 'egalite' | 'ok';

export interface StatDepartement {
  code: string;
  /** Épisodes par mois (0 = janvier). */
  mois: number[];
  total: number;
  /** Nombre d'épisodes du (des) mois le(s) plus fréquent(s). */
  maximum: number;
  /** Mois les plus fréquents (plusieurs en cas d'égalité). */
  dominants: number[];
  /** Part du mois dominant dans le total (0 à 1). */
  part: number;
  statut: Statut;
  reconnaissances: number;
  communes: number;
}

export function statDepartement(code: string, episodes: Episode[]): StatDepartement {
  const mois = Array.from({ length: 12 }, () => 0);
  for (const e of episodes) mois[e.mois]++;
  const total = episodes.length;
  const maximum = Math.max(...mois);
  const dominants = total ? mois.flatMap((n, i) => (n === maximum ? [i] : [])) : [];
  const statut: Statut = total === 0 ? 'aucun' : total < SEUIL_EPISODES ? 'insuffisant' : dominants.length > 1 ? 'egalite' : 'ok';
  return {
    code,
    mois,
    total,
    maximum: total ? maximum : 0,
    dominants,
    part: total ? maximum / total : 0,
    statut,
    reconnaissances: episodes.reduce((s, e) => s + e.reconnaissances, 0),
    communes: episodes.reduce((s, e) => s + e.communes, 0),
  };
}

/** Statistiques de tous les départements de `codes` (un département absent du fichier compte zéro épisode). */
export function calculer(donnees: DonneesCatnat, codes: string[], categories: IdCategorie[], anDebut: number, anFin: number): StatDepartement[] {
  return codes.map((code) => statDepartement(code, episodesDepartement(donnees.deps[code] ?? [], categories, donnees.categories, anDebut, anFin)));
}

export const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** Abréviations sur la carte : juin et juillet ne se confondent pas (JUIN / JUIL.). */
export const MOIS_COURTS = ['JANV.', 'FÉVR.', 'MARS', 'AVR.', 'MAI', 'JUIN', 'JUIL.', 'AOÛT', 'SEPT.', 'OCT.', 'NOV.', 'DÉC.'];

/**
 * Palette catégorielle fixe (identique sur toutes les cartes) : bleus l'hiver, verts au printemps, jaune et orangés l'été, rouges et
 * violets l'automne ; deux mois voisins ont des teintes nettement différentes (juin jaune, juillet orange). `texte` : couleur lisible dessus.
 */
export const COULEURS_MOIS: { fond: string; texte: string }[] = [
  { fond: '#1d3f8f', texte: '#ffffff' },
  { fond: '#4a86d9', texte: '#ffffff' },
  { fond: '#2a9d8f', texte: '#ffffff' },
  { fond: '#4f9a3a', texte: '#ffffff' },
  { fond: '#a8cf45', texte: '#202020' },
  { fond: '#f3d33c', texte: '#202020' },
  { fond: '#f39a2b', texte: '#202020' },
  { fond: '#d9622b', texte: '#ffffff' },
  { fond: '#b8322a', texte: '#ffffff' },
  { fond: '#7f1d2d', texte: '#ffffff' },
  { fond: '#7b4a9e', texte: '#ffffff' },
  { fond: '#3a3170', texte: '#ffffff' },
];
export const COULEUR_INSUFFISANT = '#d8d4cb';
export const COULEUR_AUCUN = '#ebe8e1';

export const SAISONS: { id: string; libelle: string; mois: number[] }[] = [
  { id: 'hiver', libelle: 'Hiver (déc.-févr.)', mois: [11, 0, 1] },
  { id: 'printemps', libelle: 'Printemps (mars-mai)', mois: [2, 3, 4] },
  { id: 'ete', libelle: 'Été (juin-août)', mois: [5, 6, 7] },
  { id: 'automne', libelle: 'Automne (sept.-nov.)', mois: [8, 9, 10] },
];
export const saisonDe = (mois: number) => SAISONS.find((s) => s.mois.includes(mois))!;

export interface Synthese {
  departements: number;
  /** Départements dont le mois dominant est unique, par mois. */
  parMois: number[];
  /** Départements dont le ou les mois dominants tombent dans une seule saison (égalités dans une même saison comprises). */
  parSaison: Record<string, number>;
  /** Égalités entre mois d'une même saison (comptées dans leur saison) et entre saisons différentes (non attribuées). */
  egalitesMemeSaison: number;
  egalitesEntreSaisons: number;
  egalites: number;
  insuffisants: number;
  aucun: number;
  episodes: number;
}

export function synthese(stats: StatDepartement[]): Synthese {
  const parMois = Array.from({ length: 12 }, () => 0);
  const parSaison: Record<string, number> = Object.fromEntries(SAISONS.map((s) => [s.id, 0]));
  let egalitesMemeSaison = 0;
  let egalitesEntreSaisons = 0;
  for (const s of stats) {
    if (s.statut === 'ok') {
      parMois[s.dominants[0]]++;
      parSaison[saisonDe(s.dominants[0]).id]++;
    } else if (s.statut === 'egalite') {
      const saisons = new Set(s.dominants.map((m) => saisonDe(m).id));
      if (saisons.size === 1) {
        egalitesMemeSaison++;
        parSaison[[...saisons][0]]++;
      } else egalitesEntreSaisons++;
    }
  }
  return {
    departements: stats.length,
    parMois,
    parSaison,
    egalitesMemeSaison,
    egalitesEntreSaisons,
    egalites: egalitesMemeSaison + egalitesEntreSaisons,
    insuffisants: stats.filter((s) => s.statut === 'insuffisant').length,
    aucun: stats.filter((s) => s.statut === 'aucun').length,
    episodes: stats.reduce((t, s) => t + s.total, 0),
  };
}

/** Étiquette du mois dominant sur la carte : « JUIN », « MAI = JUIN » (égalité de deux mois), « 3 MOIS » (plus), « < 5 » ou « 0 ». */
export function etiquetteMois(s: StatDepartement): string {
  if (s.statut === 'aucun') return '0';
  if (s.statut === 'insuffisant') return `< ${SEUIL_EPISODES}`;
  if (s.statut === 'egalite') return s.dominants.length === 2 ? `${MOIS_COURTS[s.dominants[0]].replace('.', '')}=${MOIS_COURTS[s.dominants[1]].replace('.', '')}` : `${s.dominants.length} MOIS`;
  return MOIS_COURTS[s.dominants[0]];
}

/** « 38 % » */
export const pourcent = (x: number, decimales = 0) => `${(x * 100).toFixed(decimales).replace('.', ',')} %`;

export const METHODE_COURTE = `Date de début de chaque événement (jamais celle de l’arrêté). Dans un département, les reconnaissances dont les dates de début sont à ${ECART_VOISINES} jours au plus l’une de l’autre (sur ${ETENDUE_MAX} jours au plus) forment un seul épisode, compté une fois quel que soit le nombre de communes. Mois dominant : mois le plus fréquent ; moins de ${SEUIL_EPISODES} épisodes : données insuffisantes.`;

export const MENTION_CATNAT = 'Événements reconnus en catastrophe naturelle : ces données ne recensent pas toutes les inondations survenues.';

/** « 2 novembre 2026 » */
export const dateLongue = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ');
