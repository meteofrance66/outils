/**
 * « Risques majeurs : l'information communale est-elle renseignée ? » : classement des communes selon ce que la base nationale GASPAR
 * (Géorisques) enregistre de leur DICRIM, le document d'information communal sur les risques majeurs.
 *
 * Ce que l'on peut lire dans les données (voir scripts/dicrim.mjs) :
 *  - fichier dicrim_gaspar : une ligne par DICRIM enregistré, avec seulement une date de publication (dat_publi_dicrim). Les dates
 *    tombent presque toutes un 1er janvier ou un 31 décembre : seule l'année est exploitable. Valeurs particulières : vide, et
 *    1900-01-01, valeur par défaut de la base (on la retrouve dans d'autres fichiers GASPAR) : à vérifier, ce n'est ni une vraie date,
 *    ni la preuve d'un document fictif. Le fichier ne donne ni lien vers le document, ni champ « existence déclarée ».
 *  - fichier ddrm_risq_gaspar : risques recensés pour la commune dans le dossier départemental sur les risques majeurs (DDRM).
 *
 * Catégories, exclusives, dans cet ordre de priorité :
 *  1. indisponible : département sans aucun risque recensé dans l'extraction (on ne sait pas si la commune a des risques) ;
 *  2. sans_risque : aucun risque des familles retenues recensé pour la commune (ce n'est pas « aucun risque réel ») ;
 *  3. date : au moins une année de publication valide ;
 *  4. a_verifier : DICRIM enregistré, mais date vide, par défaut (1900-01-01) ou invalide ;
 *  5. absente : aucune ligne DICRIM pour la commune.
 * Le périmètre étudié (dénominateur des pourcentages) réunit les catégories 3 à 5.
 */

/** [nom, département, valeurs DICRIM brutes séparées par « | » ou null, codes de risques séparés par « . », drapeaux, anciens codes ou 0] */
export type LigneDicrim = [string, string, string | null, string, number, string[] | 0];

export interface DonneesDicrim {
  source: string;
  url: string;
  telechargement: string;
  licence: string;
  referentiel: string;
  extraction: string;
  genere: string;
  libellesRisques: Record<string, string>;
  controle: {
    dicrim: { lignes: number; codes: number; codesEnDouble: number; valeurs: Record<'date' | 'vide' | 'defaut' | 'invalide', number> };
    risques: { lignes: number; codes: number };
    rattachement: { horsMetro: { dicrim: number; risques: number }; nonApparies: { dicrim: string[]; risques: string[] } };
    departementsSansRisqueRecense: string[];
    communes: Record<string, number>;
  };
  communes: Record<string, LigneDicrim>;
}

/** Drapeaux de la table. */
export const VIA_ANCIEN_CODE = 1;
export const PLUSIEURS_LIGNES = 2;
export const DEP_SANS_RISQUE = 4;

export type IdFamille = number;
export interface Famille {
  id: IdFamille;
  libelle: string;
  groupe: 'naturel' | 'technologique' | 'minier' | 'autre';
  /** Retenue par défaut. */
  defaut: boolean;
}
/** Familles de risques GASPAR (code à deux chiffres ; les sous-types à trois chiffres en héritent). */
export const FAMILLES: Famille[] = [
  { id: 11, libelle: 'Inondation', groupe: 'naturel', defaut: true },
  { id: 12, libelle: 'Mouvement de terrain', groupe: 'naturel', defaut: true },
  { id: 13, libelle: 'Séisme', groupe: 'naturel', defaut: true },
  { id: 14, libelle: 'Avalanche', groupe: 'naturel', defaut: true },
  { id: 15, libelle: 'Éruption volcanique', groupe: 'naturel', defaut: true },
  { id: 16, libelle: 'Feu de forêt', groupe: 'naturel', defaut: true },
  { id: 17, libelle: 'Phénomène lié à l’atmosphère (tempête, grêle, neige…)', groupe: 'naturel', defaut: true },
  { id: 18, libelle: 'Radon', groupe: 'naturel', defaut: false },
  { id: 21, libelle: 'Risque industriel', groupe: 'technologique', defaut: false },
  { id: 22, libelle: 'Nucléaire', groupe: 'technologique', defaut: false },
  { id: 23, libelle: 'Rupture de barrage', groupe: 'technologique', defaut: false },
  { id: 24, libelle: 'Transport de marchandises dangereuses', groupe: 'technologique', defaut: false },
  { id: 25, libelle: 'Engins de guerre', groupe: 'technologique', defaut: false },
  { id: 3, libelle: 'Risques miniers (affaissement, gaz, inondation de terrains miniers…)', groupe: 'minier', defaut: false },
  { id: 0, libelle: 'Autre risque', groupe: 'autre', defaut: false },
];
export const FAMILLES_DEFAUT = FAMILLES.filter((f) => f.defaut).map((f) => f.id);

/** Famille d'un code GASPAR : 112 → 11, 13 → 13, 31 à 34 et 311… → 3 (miniers), 0 (« AUTRE ») → 0. */
export function familleDe(code: number): IdFamille {
  if (code === 0) return 0;
  const f = code >= 100 ? Math.floor(code / 10) : code;
  return f >= 31 && f <= 39 ? 3 : f;
}

/** Les familles retenues ne sont-elles que des risques naturels (pour la formulation des titres) ? */
export const naturelsSeulement = (familles: IdFamille[]) => familles.length > 0 && familles.every((f) => FAMILLES.find((x) => x.id === f)?.groupe === 'naturel');

export type TypeValeur = 'date' | 'vide' | 'defaut' | 'invalide';
/** Classement d'une valeur brute de dat_publi_dicrim. */
export function classerValeur(v: string, anExtraction: number): { type: TypeValeur; annee: number | null } {
  const t = v.trim();
  if (!t) return { type: 'vide', annee: null };
  if (t.startsWith('1900-01-01')) return { type: 'defaut', annee: null };
  const m = /^(\d{4})-(\d\d)-(\d\d)( \d\d:\d\d:\d\d)?$/.exec(t);
  if (!m) return { type: 'invalide', annee: null };
  const an = Number(m[1]);
  const mois = Number(m[2]);
  const jour = Number(m[3]);
  if (an < 1980 || an > anExtraction || mois < 1 || mois > 12 || jour < 1 || jour > 31) return { type: 'invalide', annee: null };
  return { type: 'date', annee: an };
}
export const LIBELLES_VALEUR: Record<TypeValeur, string> = {
  date: 'année exploitable',
  vide: 'vide',
  defaut: 'valeur par défaut 1900-01-01, à vérifier',
  invalide: 'format ou année invalide',
};

export type IdCategorie = 'date' | 'a_verifier' | 'absente' | 'sans_risque' | 'indisponible';
export interface Categorie {
  id: IdCategorie;
  libelle: string;
  court: string;
  couleur: string;
  /** Dans le périmètre étudié (dénominateur des pourcentages). */
  perimetre: boolean;
}
export const CATEGORIES: Categorie[] = [
  { id: 'date', libelle: 'Année de publication valide renseignée', court: 'année renseignée', couleur: '#292825', perimetre: true },
  { id: 'a_verifier', libelle: 'DICRIM enregistré, date absente ou à vérifier', court: 'date absente ou à vérifier', couleur: '#B51F38', perimetre: true },
  { id: 'absente', libelle: 'Aucune information DICRIM renseignée (risque recensé)', court: 'aucune information DICRIM', couleur: '#F5F2E9', perimetre: true },
  { id: 'sans_risque', libelle: 'Aucun risque recensé dans les catégories retenues', court: 'aucun risque recensé retenu', couleur: '#DCD6C7', perimetre: false },
  { id: 'indisponible', libelle: 'Données indisponibles (aucun risque recensé dans tout le département)', court: 'données indisponibles', couleur: '#C9C6C0', perimetre: false },
];
export const categorie = (id: IdCategorie) => CATEGORIES.find((c) => c.id === id)!;

export interface ResultatCommune {
  code: string;
  categorie: IdCategorie;
  /** Année de publication retenue (la plus récente des valeurs valides). */
  annee: number | null;
  valeurs: { brute: string; type: TypeValeur; annee: number | null }[];
  /** Codes de risques recensés (tous) et familles retenues présentes. */
  risques: number[];
  famillesRetenues: IdFamille[];
  drapeaux: number;
}

export function classerCommune(code: string, l: LigneDicrim, familles: Set<IdFamille>, anExtraction: number): ResultatCommune {
  const valeurs = l[2] === null ? [] : l[2].split(' | ').map((brute) => ({ brute, ...classerValeur(brute, anExtraction) }));
  const risques = l[3] ? l[3].split('.').map(Number) : [];
  const famillesRetenues = [...new Set(risques.map(familleDe))].filter((f) => familles.has(f)).sort((a, b) => a - b);
  const annees = valeurs.filter((v) => v.annee !== null).map((v) => v.annee!);
  const annee = annees.length ? Math.max(...annees) : null;
  let cat: IdCategorie;
  if (l[4] & DEP_SANS_RISQUE) cat = 'indisponible';
  else if (!famillesRetenues.length) cat = 'sans_risque';
  else if (annee !== null) cat = 'date';
  else if (valeurs.length) cat = 'a_verifier';
  else cat = 'absente';
  return { code, categorie: cat, annee, valeurs, risques, famillesRetenues, drapeaux: l[4] };
}

export function classerTout(d: DonneesDicrim, codes: string[], familles: IdFamille[]): ResultatCommune[] {
  const an = Number(d.extraction.slice(0, 4));
  const f = new Set(familles);
  return codes.map((c) => classerCommune(c, d.communes[c], f, an));
}

export interface Synthese {
  communes: number;
  parCategorie: Record<IdCategorie, number>;
  /** Communes du périmètre étudié (risque retenu recensé, données disponibles) : dénominateur des pourcentages. */
  perimetre: number;
  part: (id: IdCategorie) => number;
  /** Communes hors périmètre qui ont pourtant une année DICRIM renseignée (information, pas un classement). */
  horsPerimetreAvecDate: number;
  /** Contrôles : codes en double, total des catégories égal au nombre de communes. */
  doublons: number;
  totalOk: boolean;
}

export function synthese(resultats: ResultatCommune[]): Synthese {
  const parCategorie = Object.fromEntries(CATEGORIES.map((c) => [c.id, 0])) as Record<IdCategorie, number>;
  let horsPerimetreAvecDate = 0;
  for (const r of resultats) {
    parCategorie[r.categorie]++;
    if (!categorie(r.categorie).perimetre && r.annee !== null) horsPerimetreAvecDate++;
  }
  const perimetre = parCategorie.date + parCategorie.a_verifier + parCategorie.absente;
  const codes = new Set(resultats.map((r) => r.code));
  return {
    communes: resultats.length,
    parCategorie,
    perimetre,
    part: (id) => (perimetre && categorie(id).perimetre ? parCategorie[id] / perimetre : 0),
    horsPerimetreAvecDate,
    doublons: resultats.length - codes.size,
    totalOk: CATEGORIES.reduce((s, c) => s + parCategorie[c.id], 0) === resultats.length,
  };
}

export const lienGeorisques = (code: string) => `https://www.georisques.gouv.fr/DICRIM/${code}`;

export const MENTION_DICRIM = 'L’absence d’information dans la base consultée ne signifie pas nécessairement l’absence de DICRIM dans la commune. Cette carte ne constitue pas un contrôle de conformité réglementaire.';
export const DEFINITIONS =
  'Catégories : année renseignée = au moins une date de publication exploitable (seule l’année l’est) ; date absente ou à vérifier = DICRIM enregistré avec une date vide ou la valeur par défaut 1900-01-01 ; aucune information = aucune ligne DICRIM pour une commune avec un risque retenu recensé dans le DDRM ; aucun risque recensé = aucun risque des catégories retenues dans l’extraction (ni absence de risque réel, ni absence d’obligation) ; données indisponibles = département sans aucun risque recensé dans l’extraction.';

export const nombre = (n: number) => n.toLocaleString('fr-FR');
export const pourcent = (x: number, decimales = 0) => `${(x * 100).toFixed(decimales).replace('.', ',')} %`;
/** « 2 novembre 2026 » (« 1er » pour le premier du mois). */
export function dateLongue(iso: string) {
  const t = new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ');
  return t.replace(/^1 /, '1er ');
}
