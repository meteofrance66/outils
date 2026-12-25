import { milliers } from './fiche-climat';
import { compterMots, longueurTitreCorrecte, nombre, typographieFr, type Propositions } from './affiche-textes';
import type { Verification } from './affiche-controle';
import { MOIS_FR } from './bilans-temperature';
import { ecartSigne } from './ecart-normale';
import { ecartPluie, NORMALE_MIN, pourcentSigne } from './pluie-normale';
import { ajouterJours, bornesPluie, formatMm, joursEntre, nbJours, periodePluie, type CumulPluie } from './pluie-totale';
import { place } from './sols';
import type { Sujet } from './studio-presse';

/**
 * Affiche « Du jamais vu depuis… » (Actu, Studio Presse) : la pluie ou la température d'une période, sur chaque maille SIM de Météo-France (8 km),
 * comparée aux mêmes dates de toutes les années depuis 1959. Depuis quand n'avait-on pas eu aussi sec, aussi arrosé, aussi froid, aussi chaud ?
 * Partagé par le serveur, l'affiche et le Studio Presse.
 */
/** « gel », « chaud » : nombre de jours de gel (minimale de 0°C ou moins) et de chaleur (maximale de 30°C ou plus), des cartes à part. */
export type MesureComptee = 'gel' | 'chaud';
/** « eau » : la pluie moins l'évaporation possible (évapotranspiration potentielle), une carte à part elle aussi. */
export type MesureJamais = 'pluie' | 'moy' | 'maxi' | 'mini' | 'eau' | MesureComptee;
/** Mots des jours comptés : ce que l'on compte, son nom court, la légende et le seuil. */
const JOURS: Record<MesureComptee, { quoi: string; court: string; nom: string; seuil: string }> = {
  gel: { quoi: 'gel', court: 'gel', nom: 'JOURS DE GEL', seuil: '0°C ou moins' },
  chaud: { quoi: 'jours de chaleur', court: 'chaleur', nom: 'JOURS DE CHALEUR', seuil: '30°C ou plus' },
};
export const estComptee = (m: string | null | undefined): m is MesureComptee => m === 'gel' || m === 'chaud';
/** Ce que l'on compte, ou nul pour les autres mesures. */
const joursDe = (r: Pick<RapportJamais, 'mesure'>) => (estComptee(r.mesure) ? JOURS[r.mesure] : null);
export const MESURES_JAMAIS: { id: MesureJamais; nom: string; pastille: string }[] = [
  { id: 'pluie', nom: 'Pluie', pastille: 'PLUIE' },
  { id: 'moy', nom: 'Température moyenne', pastille: 'TEMPÉRATURE' },
  { id: 'maxi', nom: 'Maxi (après-midi)', pastille: 'MAXI' },
  { id: 'mini', nom: 'Mini (nuits)', pastille: 'MINI' },
];
export type VueJamais = 'depuis' | 'place' | 'ecart' | 'nombre';
export const VUES_JAMAIS: { id: VueJamais; nom: string }[] = [
  { id: 'depuis', nom: 'Depuis quand' },
  { id: 'place', nom: 'Place parmi les années' },
  { id: 'ecart', nom: 'Écart à la normale' },
];
/** Vues des cartes des jours de gel et des jours de chaleur. */
export const VUES_JOURS: { id: VueJamais; nom: string }[] = [
  { id: 'nombre', nom: 'Nombre de jours' },
  { id: 'ecart', nom: 'Écart à la normale' },
  { id: 'place', nom: 'Place parmi les années' },
];

/** Vues de la carte « Pluie moins évaporation ». */
export const VUES_EAU: { id: VueJamais; nom: string }[] = [
  { id: 'nombre', nom: 'Bilan en mm' },
  { id: 'ecart', nom: 'Écart à la normale' },
  { id: 'place', nom: 'Place parmi les années' },
  { id: 'depuis', nom: 'Depuis quand' },
];

/** Aucune année plus tôt n'a fait au moins autant : écrit à la place d'un nombre d'années. */
export const JAMAIS = 999;
/** Première date proposée. */
export const DEBUT_JAMAIS = '1959-01-01';

export interface MaillesJamais {
  /** Centre de la maille : Lambert II étendu (hm). */
  x: number[];
  y: number[];
  /** Départements que touche la maille, séparés par une espace. */
  deps: string[];
  /** Pluie ou pluie moins évaporation (centièmes de mm), jours comptés (centièmes) ou température moyenne (millièmes de °C) de la période, et sa normale 1991-2020 aux mêmes dates. */
  valeur: number[];
  normale: number[];
  /** Nombre d'autres années au moins aussi basses (sèches, froides), et au moins aussi hautes (arrosées, chaudes). */
  bas: number[];
  hauts: number[];
  /** Années écoulées depuis la dernière au moins aussi basse (négatif : valeur sous la normale) ou aussi haute (positif) ; ± JAMAIS s'il n'y en a pas. */
  age: number[];
}
export interface RapportJamais extends CumulPluie {
  mesure: MesureJamais;
  /** Années comparées : la première et leur nombre, celle de la carte comprise. */
  premiere: number;
  annees: number;
  /** Rang, dans `moyennes`, de l'année de la carte. */
  rang: number;
  mailles: MaillesJamais;
  /** Valeur moyenne de chaque année, par groupe de mailles des mêmes départements. */
  groupes: { deps: string; n: number; moyennes: number[]; /** Pluie moins évaporation : la pluie seule, l'année de la carte (centièmes de mm). */ pluie?: number }[];
}

/**
 * Période demandée, un an au plus ; « auto » : le mois en cours, ou le mois précédent en entier tant que le mois n'a pas dix jours ;
 * « recharge » : du 1er septembre à fin mars, quand la pluie remplit les réserves ; « pousse » : du 1er avril à fin août, quand les plantes boivent ;
 * « saison-gel » : la saison froide ; « annee-chaud » : l'année, ou la précédente en entier jusqu'en mai ; « ete » : l'été en cours ou le dernier ; « mois-entier » : le dernier mois terminé ; « annee-auto » : depuis le 1er janvier, ou l'année précédente en entier en janvier et en février.
 */
export function bornesJamais(demande: string, min: string, max: string): { du: string; au: string } {
  if (demande === 'annee-auto') {
    const a = Number(max.slice(0, 4));
    return Number(max.slice(5, 7)) > 2 ? { du: `${a}-01-01`, au: max } : { du: `${a - 1}-01-01`, au: `${a - 1}-12-31` };
  }
  if (demande === 'saison-gel') {
    // Depuis le 1er octobre ; de juin à octobre, la dernière saison froide entière (1er octobre au 31 mai).
    const [a, m] = [Number(max.slice(0, 4)), Number(max.slice(5, 7))];
    return m > 10 ? { du: `${a}-10-01`, au: max } : { du: `${a - 1}-10-01`, au: m < 6 ? max : `${a}-05-31` };
  }
  if (demande === 'annee-chaud' || demande === 'ete') {
    // Avant juin, trop tôt pour compter la chaleur : l'année ou l'été d'avant, en entier.
    const encours = Number(max.slice(5, 7)) > 5;
    const a = Number(max.slice(0, 4)) - (encours ? 0 : 1);
    const [debut, fin] = demande === 'ete' ? [`${a}-06-01`, `${a}-08-31`] : [`${a}-01-01`, `${a}-12-31`];
    return { du: debut, au: fin < max ? fin : max };
  }
  if (demande === 'recharge' || demande === 'pousse') {
    // La saison en cours dès son deuxième mois ; sinon la dernière, en entier.
    const [a, m] = [Number(max.slice(0, 4)), Number(max.slice(5, 7))];
    if (demande === 'pousse') return m > 4 ? { du: `${a}-04-01`, au: m > 8 ? `${a}-08-31` : max } : { du: `${a - 1}-04-01`, au: `${a - 1}-08-31` };
    return m > 9 ? { du: `${a}-09-01`, au: max } : { du: `${a - 1}-09-01`, au: m < 4 ? max : `${a}-03-31` };
  }
  if (demande === 'mois-entier') {
    // Le mois en cours compte dès que son dernier jour est connu.
    const au = ajouterJours(`${ajouterJours(max, 1).slice(0, 7)}-01`, -1);
    return { du: `${au.slice(0, 7)}-01`, au };
  }
  const debutMois = `${max.slice(0, 7)}-01`;
  const veille = ajouterJours(debutMois, -1);
  const { du, au } = bornesPluie(demande !== 'auto' ? demande : Number(max.slice(8)) >= 10 ? 'mois' : `${veille.slice(0, 7)}-01_${veille}`, min, max);
  const tot = ajouterJours(au, -365);
  return { du: du < tot ? tot : du, au };
}

const deux = (n: number) => String(n).padStart(2, '0');
/** Mois, saisons et année que l'on peut demander en entier : du mois au mois. */
export const PERIODES_ENTIERES: { id: string; nom: string }[] = [
  ...MOIS_FR.map((nom, i) => ({ id: `${deux(i + 1)}-${deux(i + 1)}`, nom })),
  { id: '03-05', nom: 'printemps' }, { id: '06-08', nom: 'été' }, { id: '09-11', nom: 'automne' }, { id: '12-02', nom: 'hiver' }, { id: '01-12', nom: 'année' },
];
/** Premier et dernier jours d'une période entière ; l'hiver porte l'année de son mois de janvier. */
export function bornesEntieres(id: string, annee: number): { du: string; au: string } {
  const [a, b] = id.split('-').map(Number);
  return { du: `${a > b ? annee - 1 : annee}-${deux(a)}-01`, au: ajouterJours(b === 12 ? `${annee + 1}-01-01` : `${annee}-${deux(b + 1)}-01`, -1) };
}
/** Même période une ou plusieurs années plus tard (négatif : plus tôt) ; mois, saison ou année en entier : en entier aussi. */
export function decalerPeriode(p: Pick<CumulPluie, 'du' | 'au'>, ans: number): { du: string; au: string } {
  const entiere = periodeEntiere(p);
  if (entiere) return bornesEntieres(entiere.id, Number(p.au.slice(0, 4)) + ans);
  const decaler = (iso: string) => {
    const a = Number(iso.slice(0, 4)) + ans;
    return iso.endsWith('-02-29') && new Date(Date.UTC(a, 1, 29)).getUTCMonth() !== 1 ? `${a}-02-28` : `${a}${iso.slice(4)}`;
  };
  return { du: decaler(p.du), au: decaler(p.au) };
}
/** Mois, saison ou année en entier ; nul pour une autre période. */
export function periodeEntiere({ du, au }: Pick<CumulPluie, 'du' | 'au'>) {
  return PERIODES_ENTIERES.find(({ id }) => {
    const b = bornesEntieres(id, Number(au.slice(0, 4)));
    return b.du === du && b.au === au;
  }) ?? null;
}
const nomPeriode = (p: Pick<CumulPluie, 'du' | 'au'>) => periodeEntiere(p)?.nom ?? null;
export const capitale = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const de = (nom: string) => `${/^[aéoh]/.test(nom) ? 'd’' : 'de '}${nom}`;
/** « Novembre 2026 », « Hiver 2025-2026 », « Année 2025 », « Du 1er au 22 décembre 2026 ». */
export function periodeEnClair(p: Pick<CumulPluie, 'du' | 'au'>): string {
  const nom = nomPeriode(p);
  const [a, b] = [p.du.slice(0, 4), p.au.slice(0, 4)];
  return capitale(nom ? `${nom} ${a === b ? b : `${a}-${b}`}` : periodePluie(p));
}

/** Adjectif : masculin, féminin (le pluriel ajoute un « s », sauf « doux » et « frais »). */
type Mot = [string, string];
/** Mots des deux côtés de la normale ; pour la température, selon la saison : « doux » en hiver, « frais » en été. */
export function motsJamais({ mesure, du, au }: Pick<RapportJamais, 'mesure' | 'du' | 'au'>): { bas: Mot; haut: Mot } {
  if (mesure === 'pluie') return { bas: ['sec', 'sèche'], haut: ['arrosé', 'arrosée'] };
  if (mesure === 'eau') return { bas: ['sec', 'sèche'], haut: ['humide', 'humide'] };
  if (estComptee(mesure)) return { bas: ['bas', 'basse'], haut: ['haut', 'haute'] };
  const n = joursEntre(du, au);
  const mois = Number(ajouterJours(du, Math.round(n / 2)).slice(5, 7));
  const longue = n > 200;
  const ete = mois >= 5 && mois <= 9;
  return { bas: ete && !longue ? ['frais', 'fraîche'] : ['froid', 'froide'], haut: ete || longue ? ['chaud', 'chaude'] : ['doux', 'douce'] };
}
const pluriel = (mot: string) => (/[sx]$/.test(mot) ? mot : `${mot}s`);
const RECORDS: Record<string, string> = { sec: 'manque de pluie', arrosé: 'pluie', froid: 'froid', frais: 'fraîcheur', doux: 'douceur', chaud: 'chaleur' };

/**
 * Position d'un nombre d'années sur l'échelle des couleurs, de −5 (record sec ou froid) à 5 (record arrosé ou chaud) : un cran à 5, 10, 20 et
 * 30 ans, comme dans la légende.
 */
const CRANS = [0, 5, 10, 20, 30, 100];
export function echelleAge(age: number): number {
  const a = Math.min(100, Math.abs(age));
  const k = a >= 100 ? 5 : CRANS.findIndex((c, i) => a >= c && a < CRANS[i + 1]);
  return Math.sign(age) * (k === 5 ? 5 : k + (a - CRANS[k]) / (CRANS[k + 1] - CRANS[k]));
}
const ageDe = (position: number) => {
  const p = Math.abs(position);
  const k = Math.min(4, Math.floor(p));
  return p >= 4.9999 ? JAMAIS : Math.round(CRANS[k] + (p - k) * (CRANS[k + 1] - CRANS[k]));
};

/** Valeur de la maille `i` sur l'échelle de la vue choisie ; écart à la normale en % (pluie, nul si la normale est trop petite) ou en °C. */
export const valeurJamais = (vue: VueJamais, m: MaillesJamais, i: number, annees: number, mesure: MesureJamais): number | null =>
  vue === 'depuis' ? echelleAge(m.age[i]) : vue === 'place' ? place(m.bas[i], m.hauts[i], annees) : vue === 'nombre' ? (mesure === 'eau' ? Math.round(m.valeur[i] / 100) || 0 : m.valeur[i] / 100) : estComptee(mesure) || mesure === 'eau' ? Math.round((m.valeur[i] - m.normale[i]) / 100) || 0 : mesure === 'pluie' ? ecartPluie(m.valeur[i] / 10, m.normale[i] / 10) : Math.round((m.valeur[i] - m.normale[i]) / 100) / 10;
/** Écriture d'une valeur de l'affiche : le texte principal, ce qui le suit et ce qui le précède (« depuis » 2015, 4e « plus sec »). */
export function ecrireJamais(vue: VueJamais, v: number, r: Pick<RapportJamais, 'mesure' | 'du' | 'au' | 'annees'>): [string, string, string] {
  if (r.mesure === 'eau' && (vue === 'nombre' || vue === 'ecart')) return [pourcentSigne(v), 'mm', ''];
  if (vue === 'nombre') return [String(Math.round(v)), 'j', ''];
  if (vue === 'ecart') return estComptee(r.mesure) ? [pourcentSigne(v), 'j', ''] : r.mesure === 'pluie' ? [pourcentSigne(v), '%', ''] : [ecartSigne(v), '°C', ''];
  const mots = motsJamais(r);
  if (vue === 'depuis') {
    const age = ageDe(v);
    return age === JAMAIS ? ['record', (v < 0 ? mots.bas : mots.haut)[0], ''] : [String(Number(r.au.slice(0, 4)) - age), '', 'depuis'];
  }
  const mot = (v < 50 ? mots.bas : mots.haut)[0];
  const rang = Math.round((Math.min(v, 100 - v) * r.annees) / 100 + 0.5);
  return rang === 1 ? ['record', mot, ''] : v > 20 && v < 80 ? ['habituel', '', ''] : [`${rang}e`, `plus ${mot}`, ''];
}

export interface BilanJamais {
  /** Pluie (mm) ou température (°C) moyenne de la zone, et sa normale. */
  valeur: number;
  normale: number;
  /** Écart à la normale : % pour la pluie (nul si la normale est trop petite), °C pour la température. */
  ecart: number | null;
  /** L'écart compte assez pour en parler. */
  net: boolean;
  /** Côté de la normale où se trouve la zone, son rang de ce côté (1 : la plus sèche, la plus chaude…) et la dernière année comparable (nulle : jamais vu). */
  sens: 'bas' | 'haut';
  rang: number;
  depuis: number | null;
  /** Côté le plus touché du territoire, et sa part (%) : pas vu depuis 10 ans ou plus, jamais vu, et au niveau d'une année sur dix. */
  cote: 'bas' | 'haut';
  rares: number;
  records: number;
  extremes: number;
  /** Pluie moins évaporation : la pluie seule (mm). */
  pluie?: number;
}
/** Bilan de la zone : toutes les mailles qui touchent ses départements (tous : France). */
export function bilanJamais(r: RapportJamais, departements: Set<string> | null): BilanJamais | null {
  const dedans = (deps: string) => !!deps && (!departements || deps.split(' ').some((d) => departements.has(d)));
  const moyennes = new Array<number>(r.annees).fill(0);
  let n = 0;
  let tombee = 0;
  for (const g of r.groupes) {
    if (!dedans(g.deps)) continue;
    n += g.n;
    tombee += (g.pluie ?? 0) * g.n;
    for (let a = 0; a < r.annees; a++) moyennes[a] += g.moyennes[a] * g.n;
  }
  if (!n) return null;
  const { mailles: m } = r;
  const parts = { bas: { rares: 0, records: 0, extremes: 0 }, haut: { rares: 0, records: 0, extremes: 0 } };
  let normale = 0;
  let nb = 0;
  for (let i = 0; i < m.x.length; i++) {
    if (!dedans(m.deps[i])) continue;
    nb++;
    normale += m.normale[i];
    const p = parts[m.age[i] < 0 ? 'bas' : 'haut'];
    if (Math.abs(m.age[i]) >= 10) p.rares++;
    if (Math.abs(m.age[i]) === JAMAIS) p.records++;
    const rang = place(m.bas[i], m.hauts[i], r.annees);
    if (rang < 10) parts.bas.extremes++;
    if (rang > 90) parts.haut.extremes++;
  }
  normale /= nb;
  const v = moyennes[r.rang] / n;
  const pluie = r.mesure === 'pluie';
  const sens = v < normale ? 'bas' : 'haut';
  const autant = moyennes.map((x, a) => a !== r.rang && (sens === 'bas' ? x / n <= v : x / n >= v));
  const derniere = autant.lastIndexOf(true, r.rang - 1);
  const [autre, poids] = [sens === 'bas' ? 'haut' : 'bas', (c: 'bas' | 'haut') => parts[c].rares + parts[c].extremes] as const;
  const cote = poids(autre) > poids(sens) ? autre : sens;
  const part = (x: number) => Math.round((x / nb) * 100);
  const compte = estComptee(r.mesure);
  const eau = r.mesure === 'eau';
  const echelle = pluie || compte || eau ? 100 : 1000;
  const [mm, mmNormale] = [v / echelle, normale / echelle];
  return {
    valeur: mm,
    normale: mmNormale,
    ecart: !pluie ? mm - mmNormale : mmNormale < NORMALE_MIN ? null : Math.round((mm / mmNormale - 1) * 100),
    net: Math.abs(mm - mmNormale) >= (eau ? Math.max(10, nbJours(r) / 10) : pluie || compte ? Math.max(1, mmNormale * 0.1) : 0.5),
    sens,
    rang: 1 + autant.filter(Boolean).length,
    depuis: r.rang > 0 && derniere >= 0 ? r.premiere + derniere : null,
    cote,
    rares: part(parts[cote].rares),
    records: part(parts[cote].records),
    extremes: part(parts[cote].extremes),
    ...(eau ? { pluie: tombee / n / 100 } : {}),
  };
}

/** Nombre d'années à connaître avant celle de la carte pour écrire « jamais … auparavant » ou « depuis 10 ans ». */
const ANNEES_AVANT = 20;
/** Années écoulées depuis la dernière comparable ; JAMAIS si elle n'existe pas. */
const ageZone = (b: BilanJamais, r: Pick<RapportJamais, 'au'>) => (b.depuis == null ? JAMAIS : Number(r.au.slice(0, 4)) - b.depuis);
const sujetDe = (r: Pick<RapportJamais, 'mesure'>) => ({ pluie: '', eau: '', gel: '', chaud: '', moy: '', maxi: 'après-midi ', mini: 'nuits ' })[r.mesure];
const accord = (r: Pick<RapportJamais, 'mesure'>, mot: Mot) => (r.mesure === 'maxi' ? pluriel(mot[0]) : r.mesure === 'mini' ? pluriel(mot[1]) : mot[0]);

/** « 8e année la plus sèche à ces dates depuis 1959 », « 3e mois de novembre le plus sec depuis 1959 » ; vide dans la moitié du milieu. */
export function phraseRangJamais(b: BilanJamais, r: RapportJamais): string {
  if (b.rang > r.annees / 4) return '';
  const mot = motsJamais(r)[b.sens];
  const nom = nomPeriode(r);
  const jours = joursDe(r);
  if (jours) return `${b.rang === 1 ? '' : `${b.rang}e `}${!nom ? 'année' : MOIS_FR.includes(nom) ? `mois ${de(nom)}` : nom} avec le ${b.sens === 'bas' ? 'moins' : 'plus'} de ${jours.quoi}${nom ? '' : r.du === r.au ? ' à cette date' : ' à ces dates'} depuis ${r.premiere}`;
  if (r.mesure === 'eau') return `${b.rang === 1 ? '' : `${b.rang}e `}bilan le plus ${mot[0]}${!nom ? '' : nom === 'année' ? ' sur un an' : ` pour un ${MOIS_FR.includes(nom) ? `mois ${de(nom)}` : nom}`} depuis ${r.premiere}`;
  const fin = `${nom ? '' : r.du === r.au ? ' à cette date' : ' à ces dates'} depuis ${r.premiere}`;
  if (r.mesure === 'maxi' || r.mesure === 'mini') return `${b.rang === 1 ? '' : `${b.rang}es `}${sujetDe(r)}${nom && nom !== 'année' ? `${de(nom)} ` : ''}les plus ${accord(r, mot)}${fin}`;
  const rang = b.rang === 1 ? '' : `${b.rang}e `;
  if (!nom || nom === 'année') return `${rang}année la plus ${mot[1]}${fin}`;
  return `${rang}${MOIS_FR.includes(nom) ? `mois ${de(nom)}` : nom} le plus ${mot[0]}${fin}`;
}

/** Ce que la zone a de rare, suivi du lieu s'il est donné : « jamais aussi sec depuis 2015 », « record : … » ; vide si rien ne l'est. */
export function phraseDepuis(b: BilanJamais, r: RapportJamais, lieu = ''): string {
  if (!b.net) return '';
  const age = ageZone(b, r);
  const mot = accord(r, motsJamais(r)[b.sens]);
  const nom = nomPeriode(r);
  const annee = nom === 'année';
  const jours = joursDe(r);
  if (jours) {
    // La période est écrite sous le titre et dans la pastille.
    const autant = `${b.sens === 'bas' ? 'aussi peu' : 'autant'} de ${jours.quoi}`;
    if (age === JAMAIS && b.rang > 1) return r.rang < ANNEES_AVANT ? '' : `jamais ${autant} auparavant${lieu}`;
    if (age === JAMAIS) return `record : jamais ${autant}${lieu}`;
    if (age >= 5) return `jamais ${autant} depuis ${b.depuis}${lieu}`;
    return b.rang <= r.annees / 10 ? `très ${b.sens === 'bas' ? 'peu de' : 'nombreux'} jours de ${jours.court}${lieu}, comme en ${b.depuis}` : '';
  }
  if (r.mesure === 'eau') {
    const jamais = `jamais un bilan aussi ${mot}`;
    if (age === JAMAIS && b.rang > 1) return r.rang < ANNEES_AVANT ? '' : `${jamais} auparavant${lieu}`;
    if (age === JAMAIS) return `record : ${jamais}${lieu}`;
    return age >= 5 ? `${jamais} depuis ${b.depuis}${lieu}` : b.rang <= r.annees / 10 ? `bilan très ${mot}${lieu}, comme en ${b.depuis}` : '';
  }
  // « août », « après-midi d'août » ; hors d'un mois, d'une saison ou d'une année en entier, la phrase ne vaut que pour ces dates.
  const qui = !nom || (annee && sujetDe(r)) ? sujetDe(r) : sujetDe(r) ? `${sujetDe(r)}${de(nom)} ` : `${nom} `;
  const dates = !nom ? (r.du === r.au ? ' à cette date' : ' à ces dates') : annee && sujetDe(r) ? ' sur un an' : '';
  const jamais = `${qui}jamais aussi ${annee && !sujetDe(r) ? motsJamais(r)[b.sens][1] : mot}${dates}`;
  const entier = dates ? jamais : `${qui}${annee ? `la plus ${motsJamais(r)[b.sens][1]}` : `${sujetDe(r) ? 'les' : 'le'} plus ${mot}`}`;
  // Période passée, battue depuis : ce n'est plus un record. Trop peu d'années avant elle : rien à en dire.
  if (age === JAMAIS && b.rang > 1) return r.rang < ANNEES_AVANT ? '' : `${jamais} auparavant${lieu}`;
  if (age === JAMAIS) return `record : ${entier}${lieu}`;
  if (age >= 5) return `${entier} depuis ${b.depuis}${lieu}`;
  // Une année récente a fait au moins autant : rare quand même si peu d'années l'ont fait.
  return b.rang <= r.annees / 10 ? `${sujetDe(r)}très ${mot}${lieu}, comme en ${b.depuis}` : '';
}

const chiffre = (r: Pick<RapportJamais, 'mesure'>, v: number) => (r.mesure === 'eau' ? `${pourcentSigne(Math.round(v) || 0)} mm` : r.mesure === 'pluie' ? `${formatMm(v)} mm` : estComptee(r.mesure) ? `${v < 0.05 ? '0' : nombre(v)} jour${v < 1.95 ? '' : 's'}` : `${nombre(v)}°C`);
/** « 29,5 mm au lieu de 56,3 mm (−48 %) » ; la valeur entre crochets sur l'affiche. */
const comparaison = (b: BilanJamais, r: RapportJamais, crochets: boolean) =>
  `${crochets ? '[' : ''}${chiffre(r, b.valeur)}${crochets ? ']' : ''} au lieu de ${chiffre(r, b.normale)}${b.ecart == null || (estComptee(r.mesure) && Math.max(b.valeur, b.normale) < 0.05) || r.mesure === 'eau' ? '' : r.mesure === 'pluie' ? ` (${pourcentSigne(b.ecart)} %)` : estComptee(r.mesure) ? ` (${ecartSigne(b.ecart)})` : ` (${ecartSigne(b.ecart)}°C)`}`;
const moyenne = (r: Pick<RapportJamais, 'mesure'>) => ({ pluie: 'En moyenne', eau: 'Bilan', gel: 'En moyenne', chaud: 'En moyenne', moy: 'En moyenne', maxi: 'Maxi moyenne', mini: 'Mini moyenne' })[r.mesure];

/** Part du territoire où c'est rare, quand elle compte ; vide sinon. */
function phrasePart(b: BilanJamais, r: RapportJamais, vue: VueJamais, crochets: boolean): string {
  const mot = motsJamais(r)[b.cote][0];
  const part = (v: number) => `${crochets ? '[' : ''}${v} %${crochets ? ']' : ''} du territoire`;
  if (r.rang < ANNEES_AVANT && vue === 'depuis') return '';
  if (b.records >= 5) return `${part(b.records)} : ${r.rang < r.annees - 1 ? `jamais aussi ${mot} auparavant` : `record de ${RECORDS[mot]}`}`;
  if (vue === 'place') return b.extremes >= 5 ? `${part(b.extremes)} très ${mot} (1 an sur 10 au plus)` : '';
  return b.rares >= 5 ? `${part(b.rares)} : jamais aussi ${mot} depuis 10 ans` : '';
}

/** Titre : depuis quand la zone n'avait pas eu ça, sa valeur et la normale, puis la part du territoire concernée. */
export function propositionsJamais(r: RapportJamais, vue: VueJamais, b: BilanJamais | null, lieu: string, avecDep: boolean): Propositions | null {
  if (!b) return null;
  const ou = lieu === 'en France' ? '' : ` ${avecDep ? lieu : lieu.replace(/^sur (?=l)/, 'dans ')}`;
  const quoi = { pluie: 'Pluie', eau: 'Bilan', gel: 'Jours de gel', chaud: 'Jours de chaleur', moy: 'Températures', maxi: 'Maximales', mini: 'Minimales' }[r.mesure];
  const habituel = r.mesure === 'pluie'
    ? !b.net ? 'Pluie proche de la normale' : b.sens === 'bas' ? 'Moins de pluie que la normale' : 'Plus de pluie que la normale'
    : `${quoi} ${!b.net ? 'proches' : b.sens === 'bas' ? 'au-dessous' : 'au-dessus'} de la normale`;
  // Record : le titre l'annonce déjà, le sous-titre dit à quoi la période est comparée.
  const rang = b.rang === 1 && b.net ? '' : phraseRangJamais(b, r);
  const nom = nomPeriode(r);
  const memes = !nom ? (r.du === r.au ? 'à la même date' : 'aux mêmes dates') : nom === 'année' ? 'à toutes les années' : MOIS_FR.includes(nom) ? `à tous les mois ${de(nom)}` : `à tous les ${nom}s`.replace(/ss$/, 's');
  const part = phrasePart(b, r, vue, true);
  const p = {
    titre: [capitale(phraseDepuis(b, r, ou)) || `${habituel}${ou}`, `${moyenne(r)} : ${comparaison(b, r, true)}`, ...(part ? [part] : [])].join('\n'),
    sous: rang ? `${periodeEnClair(r)} : ${rang}` : `${periodeEnClair(r)}, comparé ${memes} depuis ${r.premiere}`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'la dernière année comparable, la valeur et la normale de la zone, puis la part du territoire concernée' };
}

/** « Bilan d’août 2003 », « Bilan de l’année 1976 », « Bilan de l’hiver 1962-1963 », « Bilan du 1er janvier au 22 décembre 2026 ». */
export function nomBilan(p: Pick<CumulPluie, 'du' | 'au'>): string {
  const nom = nomPeriode(p);
  const clair = periodeEnClair(p);
  const minuscule = clair.charAt(0).toLowerCase() + clair.slice(1);
  if (!nom) return `Bilan ${/^du /.test(minuscule) ? minuscule : `: ${minuscule}`}`;
  return `Bilan ${MOIS_FR.includes(nom) ? de(minuscule) : nom === 'printemps' ? `du ${minuscule}` : `de l’${minuscule}`}`;
}

/** Une mesure et sa place : la valeur de la zone, l'écart entre crochets. */
const ligneBilan = (r: RapportJamais, b: BilanJamais) =>
  `${{ pluie: 'Pluie', moy: 'Température', maxi: 'Maxi moyenne', mini: 'Mini moyenne' }[r.mesure as Exclude<MesureJamais, MesureComptee | 'eau'>]} : ${chiffre(r, b.valeur)}${b.ecart == null ? '' : `, [${r.mesure === 'pluie' ? `${pourcentSigne(b.ecart)} %` : `${ecartSigne(b.ecart)}°C`}] par rapport à la normale`}`;

/** Carte « Bilan depuis 1959 » : la mesure de la carte et l'autre (`autre` : pluie, ou température), puis leur rang parmi toutes les années. */
export function propositionsBilanPasse(r: RapportJamais, b: BilanJamais | null, autre: { r: RapportJamais; b: BilanJamais } | null, lieu: string, avecDep: boolean): Propositions | null {
  if (!b) return null;
  const ou = lieu === 'en France' ? '' : ` ${avecDep ? lieu : lieu.replace(/^sur (?=l)/, 'dans ')}`;
  const mesures = [{ r, b }, ...(autre ? [autre] : [])];
  const rangs = mesures.map((m) => phraseRangJamais(m.b, m.r)).filter(Boolean);
  const nom = nomPeriode(r);
  const p = {
    titre: [`${nomBilan(r)}${ou}`, ...mesures.map((m) => ligneBilan(m.r, m.b))].join('\n'),
    sous: rangs.length
      ? capitale(rangs.map((x, i) => (i < rangs.length - 1 ? x.replace(/ depuis \d{4}$/, '') : x)).join(' et '))
      : `Aucun rang marquant parmi les ${r.annees} ${!nom ? 'années, aux mêmes dates' : nom === 'année' ? 'années' : MOIS_FR.includes(nom) ? `mois ${de(nom)}` : `${nom}s`.replace(/ss$/, 's')} depuis ${r.premiere}`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'la température et la pluie de la zone, leur écart à la normale, puis leur rang parmi toutes les années' };
}

/** Cartes « Jours de gel » et « Jours de chaleur » : la zone face à sa normale, puis le nombre de jours et son écart. */
export function propositionsJours(r: RapportJamais, b: BilanJamais | null, lieu: string, avecDep: boolean): Propositions | null {
  const jours = joursDe(r);
  if (!b || !jours) return null;
  const ou = lieu === 'en France' ? '' : ` ${avecDep ? lieu : lieu.replace(/^sur (?=l)/, 'dans ')}`;
  const habituel = `${!b.net ? 'Autant' : b.sens === 'bas' ? 'Moins' : 'Plus'} de ${jours.quoi} que la normale`;
  const rang = b.rang === 1 && b.net ? '' : phraseRangJamais(b, r);
  const p = {
    titre: [capitale(phraseDepuis(b, r, ou)) || `${habituel}${ou}`, `En moyenne : ${comparaison(b, r, true)}`].join('\n'),
    sous: rang ? `${periodeEnClair(r)} : ${rang}` : `${periodeEnClair(r)}, comparé à chaque année depuis ${r.premiere}`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'la zone face à la normale, puis le nombre de jours et son écart' };
}

/** « 440 mm de pluie, 752 mm d'évaporation possible » : leur différence est toujours le bilan écrit. */
const detailEau = (b: BilanJamais) => `${milliers(b.pluie!)} mm de pluie, ${milliers(Math.round(b.pluie!) - Math.round(b.valeur))} mm d’évaporation possible`;
/** Carte « Pluie moins évaporation » : ce qui l'emporte, le bilan et sa normale, puis ses deux parts. */
export function propositionsEau(r: RapportJamais, b: BilanJamais | null, lieu: string, avecDep: boolean): Propositions | null {
  if (!b) return null;
  const ou = lieu === 'en France' ? '' : ` ${avecDep ? lieu : lieu.replace(/^sur (?=l)/, 'dans ')}`;
  const rang = phraseRangJamais(b, r);
  const manque = b.valeur < 0;
  const p = {
    titre: [
      Math.abs(b.valeur) < Math.max(5, nbJours(r) / 20) ? `Pluie et évaporation à égalité${ou}` : manque ? (b.net && b.sens === 'bas' ? `${b.normale < 0 ? 'L’eau manque plus que d’habitude' : 'Il manque de l’eau'}${ou}` : `Plus d’évaporation que de pluie${ou}`) : `Plus de pluie que d’évaporation${ou}`,
      `Bilan : ${comparaison(b, r, true)}`,
      capitale(detailEau(b)),
    ].join('\n'),
    sous: `${periodeEnClair(r)} : ${rang || `comparé à chaque année depuis ${r.premiere}`}`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'ce qui l’emporte de la pluie ou de l’évaporation, le bilan et sa normale, puis ses deux parts' };
}

/** Phrase qui résume la zone pour le texte de publication. */
export const resumeJamais = (b: BilanJamais, r: RapportJamais) => [comparaison(b, r, false), r.mesure === 'eau' ? detailEau(b) : '', phraseDepuis(b, r), phraseRangJamais(b, r)].filter(Boolean).join(' ; ');

/** Nom et complément de la légende. */
export function legendeJamais(r: RapportJamais, vue: VueJamais): [string, string] {
  const jours = joursDe(r);
  if (r.mesure === 'eau' && (vue === 'nombre' || vue === 'ecart')) return [vue === 'nombre' ? 'PLUIE MOINS ÉVAPORATION' : 'BILAN EN EAU : ÉCART À LA NORMALE', vue === 'nombre' ? 'mm, ← il manque de l’eau · il en reste →' : 'mm, normale 1991-2020'];
  if (vue === 'ecart') return [`${{ pluie: 'PLUIE', eau: '', gel: JOURS.gel.nom, chaud: JOURS.chaud.nom, moy: 'TEMPÉRATURE', maxi: 'MAXI', mini: 'MINI' }[r.mesure]} : ÉCART À LA NORMALE`, `${r.mesure === 'pluie' ? '%' : jours ? 'en jours' : '°C'}, normale 1991-2020`];
  if (jours && vue === 'nombre') return [`NOMBRE DE ${jours.nom}`, jours.seuil];
  if (jours) return [vue === 'depuis' ? 'PAS VU DEPUIS… (ANS)' : r.mesure === 'gel' ? 'DU MOINS DE GEL AU PLUS DE GEL' : 'DU MOINS AU PLUS DE JOURS DE CHALEUR', vue === 'depuis' ? `← moins de ${jours.court} · plus de ${jours.court} →` : '1/10 : 1 an sur 10'];
  const { bas, haut } = motsJamais(r);
  return vue === 'depuis' ? ['PAS VU DEPUIS… (ANS)', `← plus ${bas[0]} · plus ${haut[0]} →`] : [`DU PLUS ${bas[0].toUpperCase()} AU PLUS ${haut[0].toUpperCase()}`, '1/10 : 1 an sur 10'];
}
/** Pastille de l'affiche : la mesure, puis la période. */
export function pastilleJamais(r: RapportJamais): [string, string] {
  const n = nbJours(r);
  const jours = joursDe(r);
  // « 83 jours » se lirait comme 83 jours de gel : les dates à la place.
  const court = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
  if (jours && !nomPeriode(r)) return [jours.nom, r.du === r.au ? `LE ${court(r.du)}` : `DU ${court(r.du)} AU ${court(r.au)}`];
  return [jours ? jours.nom : r.mesure === 'eau' ? 'PLUIE − ÉVAPORATION' : MESURES_JAMAIS.find((m) => m.id === r.mesure)!.pastille, nomPeriode(r) ? periodeEnClair(r).toUpperCase() : `${n} JOUR${n > 1 ? 'S' : ''}`];
}

/** Sujet du Studio Presse (mois ou année) quand la zone n'a pas connu ça depuis 10 ans, ou que peu d'années l'ont fait. */
export function sujetJamais(r: RapportJamais, b: BilanJamais | null, lieu: string, avecDep: boolean): Sujet | null {
  if (!b) return null;
  const phrase = phraseDepuis(b, r, ` ${avecDep ? lieu : lieu.replace(/^sur (?=l)/, 'dans ')}`);
  const age = ageZone(b, r);
  if (!phrase || (age < 10 && b.rang > r.annees / 10)) return null;
  const jours = joursDe(r);
  if (jours) {
    const rang = phraseRangJamais(b, r);
    return {
      id: r.mesure === 'gel' ? 'jours-gel' : 'jours-chaud',
      // La chaleur de l'année passe après l'actualité une fois la saison finie.
      note: (r.mesure === 'chaud' && !/-(0[6-9]|10)-/.test(r.max) ? -20 : 0) + (age === JAMAIS ? 84 : Math.min(76, 30 + Math.min(30, age) + Math.round(16 * Math.max(0, 1 - b.rang / (r.annees / 4))))),
      rubrique: 'Du jamais vu',
      couleur: (b.sens === 'bas') === (r.mesure === 'gel') ? '#b45309' : '#1d4ed8',
      titre: typographieFr(capitale(phrase)),
      texte: typographieFr(`${periodeEnClair(r)} : ${comparaison(b, r, false)} de ${jours.court} en moyenne.${rang ? ` ${capitale(rang)}.` : ''}`),
      carte: r.mesure === 'gel' ? 'jours-gel' : 'jours-chaud',
    };
  }
  const pluie = r.mesure === 'pluie';
  const annee = nbJours(r) > 31;
  const rang = phraseRangJamais(b, r);
  if (r.mesure === 'eau')
    return {
      id: 'eau',
      // Après la pluie et la température de la même période, plus parlantes.
      note: age === JAMAIS ? 82 : Math.min(74, 28 + Math.min(30, age) + Math.round(16 * Math.max(0, 1 - b.rang / (r.annees / 4)))),
      rubrique: 'Eau',
      couleur: b.sens === 'bas' ? '#b45309' : '#1d4ed8',
      titre: typographieFr(`Pluie moins évaporation : ${phrase}`),
      texte: typographieFr(`${periodeEnClair(r)} : bilan de ${comparaison(b, r, false)}, avec ${detailEau(b)}.${rang ? ` ${capitale(rang)}.` : ''}`),
      carte: 'eau',
    };
  const part = phrasePart(b, r, 'depuis', false);
  const quoi = pluie ? 'Pluie' : 'Température';
  const carte = pluie ? (annee ? 'jamais-pluie-annee' : 'jamais-pluie') : annee ? 'jamais-temperature-annee' : 'jamais-temperature';
  return {
    id: carte,
    note: age === JAMAIS ? 88 : Math.min(80, 34 + Math.min(30, age) + Math.round(16 * Math.max(0, 1 - b.rang / (r.annees / 4)))),
    rubrique: 'Du jamais vu',
    couleur: (b.sens === 'bas') === pluie ? '#b45309' : '#1d4ed8',
    titre: typographieFr(`${phrase.startsWith('record : ') ? phrase.replace('record', `Record de ${RECORDS[motsJamais(r)[b.sens][0]]}`) : `${quoi} : ${phrase}`}`),
    texte: typographieFr(`${periodeEnClair(r)} : ${comparaison(b, r, false)} en moyenne.${rang ? ` ${capitale(rang)}.` : ''}${part ? ` ${capitale(part)}.` : ''}`),
    carte,
  };
}

/** `bilanPasse` : comparé à la normale et à toutes les années, aussi les suivantes, les premières années de la série ne manquent de rien. Contrôle des données et des textes de l'affiche : mêmes catégories et mêmes points que les autres (rigueur 30, qualité éditoriale 15). */
export function verifierJamais(e: { rapport: RapportJamais; bilan: BilanJamais | null; titre: string; sous: string; pied: string; saisi: boolean; maintenant: number; bilanPasse?: boolean }): Verification[] {
  const { rapport: r, bilan: b } = e;
  const titre = e.titre.replace(/[[\]]/g, '').replace(/[\u00a0\u202f]/g, ' ');
  const retard = joursEntre(r.max, new Date(e.maintenant).toISOString().slice(0, 10));
  const attendu = b ? chiffre(r, b.valeur) : null;
  const dansTitre = !!attendu && titre.includes(attendu);
  /** Année écrite après « depuis » ou « comme en » : celle des données. */
  const citees = [...titre.matchAll(/(?:depuis|comme en) ((?:19|20)\d\d)/g)].map((m) => Number(m[1]));
  const anneeFausse = b ? citees.find((a) => a !== b.depuis && a !== r.premiere) : undefined;
  const mots = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}]+/u).filter((m) => m.length > 4));
  const [a, c] = [mots(titre), [...mots(e.sous)]];
  // Mots de la comparaison elle-même (la période, « arrosé »), utiles aux deux textes : pas une redite.
  for (const m of ['depuis', 'dates', 'cette', ...(estComptee(r.mesure) ? ['jours', 'chaleur'] : []), nomPeriode(r) ?? '', ...Object.values(motsJamais(r)).flat().flatMap((x) => [x, pluriel(x)])]) a.delete(m);
  const repetes = c.length ? c.filter((m) => a.has(m)).length / c.length : 0;
  const juste = dansTitre && anneeFausse == null;
  const probleme = anneeFausse != null ? `Le titre cite ${anneeFausse} : la dernière année comparable est ${b?.depuis ?? 'introuvable (jamais vu)'}.` : 'Le titre ne donne pas la valeur de la zone.';
  return [
    r.au === r.max
      ? { categorie: 'meteo', libelle: 'Données récentes', points: 5, obtenus: retard <= 4 ? 5 : retard <= 8 ? 2 : 0, detail: `données jusqu’au ${r.max.slice(8)}/${r.max.slice(5, 7)}` }
      : { categorie: 'meteo', libelle: 'Période passée, terminée', points: 5, obtenus: 5, detail: periodeEnClair(r) },
    { categorie: 'meteo', libelle: 'Toute la France couverte', points: 4, obtenus: r.mailles.x.length >= 9000 ? 4 : 0, detail: `${r.mailles.x.length} carrés de 8 km` },
    { categorie: 'meteo', libelle: 'Assez d’années pour comparer', points: 3, obtenus: r.annees >= 30 && (e.bilanPasse || r.rang >= 10) ? 3 : 0, detail: `${r.annees} années` },
    { categorie: 'meteo', libelle: 'Titre cohérent avec les données', points: 10, obtenus: juste ? 10 : e.saisi ? 5 : 0, detail: juste ? undefined : probleme, bloque: juste || e.saisi ? undefined : probleme },
    { categorie: 'meteo', libelle: `Unité de mesure (${r.mesure === 'pluie' || r.mesure === 'eau' ? 'mm' : estComptee(r.mesure) ? 'jours' : '°C'})`, points: 3, obtenus: 3 },
    { categorie: 'meteo', libelle: 'Dates et comparaison expliquées', points: 3, obtenus: `${titre} ${e.sous}`.includes(r.au.slice(0, 4)) && e.sous.includes(String(r.premiere)) ? 3 : 0 },
    { categorie: 'meteo', libelle: 'Source citée', points: 2, obtenus: /météo-france/i.test(e.pied) ? 2 : 0 },
    { categorie: 'editorial', libelle: 'Titre court (5 à 12 mots, ou par ligne)', points: 3, obtenus: longueurTitreCorrecte(titre) ? 3 : 0, detail: `${compterMots(titre)} mots` },
    { categorie: 'editorial', libelle: 'Typographie française', points: 4, obtenus: 4 },
    { categorie: 'editorial', libelle: 'Pas de répétition entre titre et sous-titre', points: 3, obtenus: repetes <= 0.34 ? 3 : 0 },
    { categorie: 'editorial', libelle: 'Sous-titre informatif', points: 3, obtenus: e.sous.trim().length >= 20 ? 3 : 0 },
    { categorie: 'editorial', libelle: 'Textes proposés d’après les données', points: 2, obtenus: e.saisi ? 0 : 2, detail: e.saisi ? 'texte saisi à la main : à relire' : undefined },
  ];
}
