/**
 * « Vigilances rouges par département » : combien de fois Météo-France a placé chaque département en vigilance rouge depuis la création
 * de la vigilance (octobre 2001), crues à part comme dans ses bilans. Les épisodes viennent des archives officielles
 * (src/data/vigilances-rouges.json, refait par scripts/vigilances-rouges/construire.py) et des cartes publiées depuis sur data.gouv.fr,
 * lues par le serveur.
 */
import { typographieFr } from './affiche-textes';
import { MOIS_FR } from './bilans-temperature';
import type { CarteDepartements, LegendeCarte } from './carte-departements-dessin';
import { DEPARTEMENTS_FR } from './departements-fr';
import type { CasesClimat, TonClimat } from './fiche-climat';
import { listeEnClair } from './liste';
import { datePalmares } from './palmares';
import { dansDepartement } from './records-departements';

export type PhenomeneRouge = 'pluie-inondation' | 'vent' | 'orages' | 'neige-verglas' | 'canicule' | 'grand-froid' | 'avalanches' | 'vagues-submersion';
export interface EpisodeRouge {
  /** Premier et dernier jour en rouge (AAAA-MM-JJ, heure de Paris). */
  debut: string;
  fin: string;
  phenomene: PhenomeneRouge;
  departements: string[];
  /** Encore en rouge sur la dernière carte publiée. */
  enCours?: boolean;
}
export interface JourRouge { jour: string; phenomene: PhenomeneRouge; departements: string[] }
export interface ReponseVigilancesRouges {
  episodes: EpisodeRouge[];
  /** Dernier jour couvert (AAAA-MM-JJ, heure de Paris). */
  jusqua: string;
  /** Les cartes les plus récentes n'ont pas pu être lues : le dernier épisode peut manquer. */
  incomplet?: boolean;
}

/** Phénomènes de la vigilance (hors crues), dans l'ordre des menus : identifiant, nom dans les phrases, icône. */
export const PHENOMENES_ROUGES: [PhenomeneRouge, string, string][] = [
  ['pluie-inondation', 'pluie-inondation', '🌧️'],
  ['vent', 'vent violent', '💨'],
  ['canicule', 'canicule', '🔥'],
  ['neige-verglas', 'neige-verglas', '❄️'],
  ['avalanches', 'avalanches', '🏔️'],
  ['orages', 'orages', '⛈️'],
  ['grand-froid', 'grand froid', '🥶'],
  ['vagues-submersion', 'vagues-submersion', '🌊'],
];
export const nomPhenomene = (p: PhenomeneRouge) => PHENOMENES_ROUGES.find((x) => x[0] === p)?.[1] ?? p;

const JOUR = 86_400_000;
/** Des jours rouges qui se suivent pour un même phénomène font un épisode (même règle que le script des archives). */
export function episodesDesJours(jours: JourRouge[]): EpisodeRouge[] {
  const out: EpisodeRouge[] = [];
  const parPhenomene = new Map<PhenomeneRouge, JourRouge[]>();
  for (const j of jours) parPhenomene.set(j.phenomene, [...(parPhenomene.get(j.phenomene) ?? []), j]);
  for (const [phenomene, liste] of parPhenomene) {
    let cours: EpisodeRouge | null = null;
    for (const j of [...liste].sort((a, b) => a.jour.localeCompare(b.jour))) {
      if (cours && Date.parse(j.jour) - Date.parse(cours.fin) <= JOUR) {
        cours.fin = j.jour;
        cours.departements = [...new Set([...cours.departements, ...j.departements])].sort();
      } else {
        cours = { debut: j.jour, fin: j.jour, phenomene, departements: [...j.departements].sort() };
        out.push(cours);
      }
    }
  }
  return out.sort((a, b) => a.debut.localeCompare(b.debut) || a.phenomene.localeCompare(b.phenomene));
}

/* ---------- Bilan ---------- */

export interface OptionsVigilances {
  /** Un phénomène, ou tous (''). */
  phenomene: PhenomeneRouge | '';
  /** Départements de la zone (vide : la France). */
  zone: string[];
  nomZone: string;
}

export interface BilanVigilances {
  phenomene: PhenomeneRouge | '';
  /** Épisodes retenus, du plus ancien au plus récent. */
  episodes: EpisodeRouge[];
  /** Nombre d'épisodes de chaque département (tous les départements, zéro compris). */
  compte: Record<string, number>;
  max: number;
  /** Départements qui en comptent le plus. */
  tete: string[];
  jamais: string[];
  parPhenomene: [PhenomeneRouge, number][];
  dernier: EpisodeRouge | null;
  zone: { nom: string; deps: string[]; episodes: EpisodeRouge[] } | null;
  jusqua: string;
}

// Tri des codes : sans lui, les clés numériques (« 10 » à « 95 ») passent avant « 01 » et « 2A ».
const DEPARTEMENTS = Object.keys(DEPARTEMENTS_FR).filter((c) => c !== '99').sort();

export function bilanVigilances(r: ReponseVigilancesRouges, o: OptionsVigilances): BilanVigilances {
  const episodes = r.episodes.filter((e) => !o.phenomene || e.phenomene === o.phenomene);
  const compte: Record<string, number> = Object.fromEntries(DEPARTEMENTS.map((c) => [c, 0]));
  for (const e of episodes) for (const d of e.departements) if (d in compte) compte[d]++;
  const max = Math.max(0, ...Object.values(compte));
  const parPhenomene = PHENOMENES_ROUGES.map(([p]) => [p, episodes.filter((e) => e.phenomene === p).length] as [PhenomeneRouge, number]).filter(([, n]) => n > 0);
  const zone = o.zone.length ? { nom: o.nomZone, deps: o.zone, episodes: episodes.filter((e) => e.departements.some((d) => o.zone.includes(d))) } : null;
  return {
    phenomene: o.phenomene,
    episodes,
    compte,
    max,
    tete: max ? DEPARTEMENTS.filter((c) => compte[c] === max) : [],
    jamais: DEPARTEMENTS.filter((c) => !compte[c]),
    parPhenomene: parPhenomene.sort((a, b) => b[1] - a[1]),
    dernier: episodes[episodes.length - 1] ?? null,
    zone,
    jusqua: r.jusqua,
  };
}

/* ---------- Textes ---------- */

const nomDep = (c: string) => DEPARTEMENTS_FR[c] ?? c;
const pluriel = (n: number, mot: string) => `${n.toLocaleString('fr-FR')} ${mot}${n > 1 ? 's' : ''}`;
const moisAn = (j: string) => `${MOIS_FR[Number(j.slice(5, 7)) - 1]} ${j.slice(0, 4)}`;
const jourSeul = (j: string) => (Number(j.slice(8)) === 1 ? '1er' : String(Number(j.slice(8))));
/** « le 14 septembre 2021 », « les 1er et 2 janvier 2027 », « du 10 au 15 juillet 2026 », « les 28 février et 1er mars 2018 ». */
export function datesEpisode(e: Pick<EpisodeRouge, 'debut' | 'fin'>): string {
  if (e.debut === e.fin) return `le ${datePalmares(e.debut)}`;
  const [de, a] = Date.parse(e.fin) - Date.parse(e.debut) <= JOUR ? ['les', 'et'] : ['du', 'au'];
  if (e.debut.slice(0, 7) === e.fin.slice(0, 7)) return `${de} ${jourSeul(e.debut)} ${a} ${datePalmares(e.fin)}`;
  if (e.debut.slice(0, 4) === e.fin.slice(0, 4)) return `${de} ${jourSeul(e.debut)} ${MOIS_FR[Number(e.debut.slice(5, 7)) - 1]} ${a} ${datePalmares(e.fin)}`;
  return `${de} ${datePalmares(e.debut)} ${a} ${datePalmares(e.fin)}`;
}
/** « dans le Gard et dans l'Hérault », ou « dans 16 départements » au-delà de trois. */
const ouSont = (deps: string[]) => (deps.length > 3 ? `dans ${deps.length} départements` : listeEnClair(deps.map(dansDepartement)));
const quel = (p: PhenomeneRouge | '') => (p ? ` ${nomPhenomene(p)}` : '');

/** « 11 épisodes dans le Gard et dans l'Hérault », « 7 départements concernés » quand personne ne se détache. */
function enTete(b: BilanVigilances): string {
  if (!b.max) return 'aucun épisode';
  if (b.max >= 2 && b.tete.length <= 2) return `${pluriel(b.max, 'épisode')} ${listeEnClair(b.tete.map(dansDepartement))}`;
  const touches = DEPARTEMENTS.length - b.jamais.length;
  return `${pluriel(b.episodes.length, 'épisode')}, ${pluriel(touches, 'département')} concerné${touches > 1 ? 's' : ''}`;
}

/** Avec un seul phénomène, « par département » tombe : le titre tient en deux lignes et le sous-titre le dit. */
export const titreVigilances = (b: BilanVigilances) => typographieFr(`Vigilances rouges${b.phenomene ? quel(b.phenomene) : ' par département'} depuis 2001 : ${enTete(b)}`);

export const sousVigilances = (b: BilanVigilances) =>
  typographieFr(`Nombre d’épisodes de vigilance rouge${quel(b.phenomene)} de Météo-France dans chaque département, d’octobre 2001 au ${datePalmares(b.jusqua)}${b.phenomene ? '' : ', hors crues'}.`);

export const sourceVigilances = (r: Pick<ReponseVigilancesRouges, 'jusqua'>) =>
  typographieFr(`Source : Météo-France, archives de la vigilance (2001-2022) et cartes de vigilance archivées sur data.gouv.fr, jusqu’au ${datePalmares(r.jusqua)}. Les crues (Vigicrues) ne sont pas comptées.`);

export function casesVigilances(b: BilanVigilances): CasesClimat {
  const ton: TonClimat = 'chaleur';
  const troisieme = b.zone
    ? {
        nom: b.zone.nom,
        valeur: pluriel(b.zone.episodes.length, 'épisode'),
        detail: b.zone.episodes.length ? `le dernier en ${moisAn(b.zone.episodes[b.zone.episodes.length - 1].debut)}` : 'jamais en rouge',
        ton,
      }
    : { nom: 'Jamais en rouge', valeur: pluriel(b.jamais.length, 'département'), detail: b.jamais.length && b.jamais.length <= 2 ? b.jamais.map(nomDep).join(', ') : 'depuis 2001', ton };
  return {
    annee: [
      { nom: 'Épisodes rouges', valeur: b.episodes.length.toLocaleString('fr-FR'), detail: b.phenomene ? `${nomPhenomene(b.phenomene)}, depuis 2001` : 'en métropole depuis 2001', ton },
      { nom: b.tete.length > 1 ? 'Les plus touchés' : 'Le plus touché', valeur: pluriel(b.max, 'épisode'), detail: b.tete.length <= 2 ? b.tete.map(nomDep).join(', ') : `${b.tete.length} départements`, ton },
      troisieme,
    ],
    jours: [],
    records: [],
  };
}

const enClair = (e: EpisodeRouge) => `${nomPhenomene(e.phenomene)} ${ouSont(e.departements)}, ${datesEpisode(e)}`;

/** Épisodes d'une zone : tous quand ils sont peu nombreux, sinon le dernier ; sans le phénomène quand la carte n'en montre qu'un. */
function episodesDeZone(b: BilanVigilances, liste: EpisodeRouge[]): string {
  const un = (e: EpisodeRouge) => `${b.phenomene ? '' : `${nomPhenomene(e.phenomene)} `}en ${moisAn(e.debut)}`;
  if (!liste.length) return 'aucun épisode de vigilance rouge';
  if (liste.length <= 5) return `${pluriel(liste.length, 'épisode')} (${liste.map(un).join(', ')})`;
  return `${pluriel(liste.length, 'épisode')}, le dernier ${b.phenomene ? `en ${moisAn(liste[liste.length - 1].debut)}` : `: ${un(liste[liste.length - 1])}`}`;
}

export function texteVigilances(b: BilanVigilances, source: string): string {
  const ph = quel(b.phenomene);
  const zone = b.zone;
  const avecCode = (c: string) => `${nomDep(c)} (${c})`;
  return typographieFr([
    `🔴 Vigilances rouges${ph} par département, d’octobre 2001 au ${datePalmares(b.jusqua)} (hors crues)`,
    b.max >= 2 && b.tete.length <= 2
      ? `🏆 ${b.tete.length > 1 ? 'Les départements les plus souvent placés en rouge' : 'Le département le plus souvent placé en rouge'} : ${listeEnClair(b.tete.map(avecCode))}, avec ${pluriel(b.max, 'épisode')}${b.tete.length > 1 ? ' chacun' : ''}.`
      : b.max ? `🏆 Au plus ${pluriel(b.max, 'épisode')} par département${b.tete.length <= 8 ? ` : ${listeEnClair(b.tete.map(avecCode))}` : ` (${b.tete.length} départements)`}.` : '',
    !b.phenomene && b.parPhenomene.length
      ? `📊 ${pluriel(b.episodes.length, 'épisode')} en métropole : ${listeEnClair(b.parPhenomene.map(([p, n]) => `${n} pour ${nomPhenomene(p)}`))}.`
      : b.phenomene ? `📊 ${pluriel(b.episodes.length, 'épisode')} de vigilance rouge${ph} en métropole.` : '',
    b.jamais.length
      ? `⚪ ${b.jamais.length > 1 ? `${b.jamais.length} départements n’ont jamais été placés` : 'Un seul département n’a jamais été placé'} en vigilance rouge${ph}${b.jamais.length <= 6 ? ` : ${listeEnClair(b.jamais.map(nomDep))}` : ''}.`
      : `⚪ Tous les départements ont connu au moins une vigilance rouge${ph}.`,
    b.dernier ? `🕐 Le dernier épisode : ${enClair(b.dernier)}.${b.dernier.enCours ? ' Il est toujours en cours.' : ''}` : '',
    zone ? `📍 ${zone.nom} : ${episodesDeZone(b, zone.episodes)}.` : '',
    source,
  ].filter(Boolean).join('\n\n'));
}

/* ---------- Carte ---------- */

/** Nombre d'épisodes : de `min` inclus à `max` exclu. */
const CLASSES = [
  { min: 0, max: 1, libelle: 'Jamais' },
  { min: 1, max: 2, libelle: '1' },
  { min: 2, max: 3, libelle: '2' },
  { min: 3, max: 5, libelle: '3 ou 4' },
  { min: 5, max: 7, libelle: '5 ou 6' },
  { min: 7, max: Infinity, libelle: '7 et plus' },
];
/** Jamais en rouge, puis du moins au plus souvent : une seule teinte, du clair au foncé (validée pour les daltonismes). */
const RAMPE = ['#faf7f3', '#f6b8a6', '#ec7f66', '#d64a3a', '#ab211e', '#680b13'];
/**
 * Habillage « Bleu nuit » : du rouge sombre à l'ambre, les plus touchés les plus lumineux (un rouge foncé se perdrait dans le fond) ;
 * « jamais » en ardoise, plus clair que la mer et les pays voisins.
 */
const RAMPE_SOMBRE = ['#516189', '#7d2436', '#b02e38', '#e04633', '#f8823d', '#ffc566'];

/**
 * Classes qui servent, et leur couleur : le « jamais » reste neutre ; les autres prennent les teintes voisines les plus foncées de la
 * rampe (une carte du vent, qui ne va pas au-delà de deux épisodes, reste bien rouge).
 */
export function classesVigilances(b: Pick<BilanVigilances, 'compte'>, sombre = false) {
  const rampe = sombre ? RAMPE_SOMBRE : RAMPE;
  const valeurs = Object.values(b.compte);
  const utiles = CLASSES.filter((c) => valeurs.some((v) => v >= c.min && v < c.max));
  const rouges = utiles.filter((c) => c.min > 0);
  return utiles.map((c) => ({
    ...c,
    couleur: c.min === 0 ? rampe[0] : rampe[rouges.length === 1 ? rampe.length - 2 : rampe.length - rouges.length + rouges.indexOf(c)],
  }));
}

export function carteVigilances(b: BilanVigilances, sombre = false): CarteDepartements {
  const classes = classesVigilances(b, sombre);
  const couleurs: Record<string, string> = {};
  const textes: Record<string, string> = {};
  for (const [dep, n] of Object.entries(b.compte)) {
    couleurs[dep] = (classes.find((c) => n >= c.min && n < c.max) ?? classes[classes.length - 1]).couleur;
    if (n) textes[dep] = String(n);
  }
  const legende: LegendeCarte = { type: 'classes', titre: `Épisodes de vigilance rouge${quel(b.phenomene)}`, classes: classes.map((c) => ({ couleur: c.couleur, libelle: c.libelle })) };
  return {
    couleurs,
    textes,
    legende,
    // Des jamais en rouge aux plus touchés.
    ordre: Object.keys(b.compte).sort((x, y) => b.compte[x] - b.compte[y] || x.localeCompare(y)),
    // Le médaillon de Paris et de la petite couronne, s'ils ont connu le rouge.
    encart: ['75', '92', '93', '94'].some((d) => b.compte[d] > 0),
    large: true,
  };
}
