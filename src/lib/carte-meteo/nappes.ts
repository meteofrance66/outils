import { compterMots, longueurTitreCorrecte, typographieFr, type Propositions } from './affiche-textes';
import type { Verification } from './affiche-controle';
import type { ReleveTemperature } from './obs-temperature';
import { joursEntre, periodePluie, type CumulPluie } from './pluie-totale';
import type { Sujet } from './studio-presse';

/**
 * Affiche « Niveau des nappes » : l'eau sous terre, mesurée dans environ 2 000 puits de métropole (banque nationale ADES du BRGM), comparée dans chaque puits aux mêmes
 * dates des autres années. Mêmes dizaines de jours et mêmes classes que la page « Niveau des nappes » d'app.alertes-meteo.com. Partagé par le serveur,
 * l'affiche et le Studio Presse.
 */
export interface EtatNappes extends CumulPluie {
  /** Dizaine de jours de la carte : année et rang (0 à 35). */
  annee: number;
  k: number;
}
export type StationNappe = ReleveTemperature & {
  /** Différence avec le niveau d'il y a un mois (cm) ; nulle sans mesure. */
  mois?: number | null;
  /** Années comparées, celle de la carte comprise. */
  annees?: number;
};
export type VueNappes = 'niveau' | 'mois';
export const VUES_NAPPES: { id: VueNappes; nom: string }[] = [
  { id: 'niveau', nom: 'Niveau de la nappe' },
  { id: 'mois', nom: 'Évolution en un mois' },
];
/** Années de comparaison demandées à un puits, et première dizaine proposée. */
export const MIN_ANNEES = 10;
export const PREMIERE_NAPPES = 1990;
/** Au-dessous (cm en un mois), le niveau est dit stable. */
const STABLE = 5;

// ——— Dizaines de jours ———
export const dizaine = (iso: string) => (Number(iso.slice(5, 7)) - 1) * 3 + Math.min(2, Math.floor((Number(iso.slice(8, 10)) - 1) / 10));
export function bornesDizaine(annee: number, k: number): { du: string; au: string } {
  const m = Math.floor(k / 3);
  const p = `${annee}-${String(m + 1).padStart(2, '0')}-`;
  const fin = k % 3 === 2 ? new Date(Date.UTC(annee, m + 1, 0)).getUTCDate() : (k % 3) * 10 + 10;
  return { du: `${p}${String((k % 3) * 10 + 1).padStart(2, '0')}`, au: `${p}${fin}` };
}
/** Dizaine demandée : « auto » (la dernière connue), « mois » (un mois plus tôt), « an », ou celle qui contient une date. */
export function dizaineDemandee(demande: string, derniere: [number, number]): [number, number] {
  const rang = (a: number, k: number) => a * 36 + k;
  const max = rang(...derniere);
  const dans = (r: number): [number, number] => [Math.floor(r / 36), r % 36];
  if (demande === 'mois') return dans(max - 3);
  if (demande === 'an') return dans(max - 36);
  if (/^\d{4}-\d\d-\d\d$/.test(demande) && !Number.isNaN(Date.parse(demande)) && new Date(`${demande}T00:00:00Z`).toISOString().slice(0, 10) === demande) {
    const r = rang(Number(demande.slice(0, 4)), dizaine(demande));
    if (r >= rang(PREMIERE_NAPPES, 0) && r <= max) return dans(r);
  }
  return derniere;
}

// ——— Place d'un niveau parmi les autres années ———
/**
 * 0 : le plus bas des autres années ; 50 : le niveau médian ; 100 : le plus haut ; −1 et 101 : jamais aussi bas, jamais aussi haut.
 * C'est l'inverse des centiles calculés par interpolation : 10, 25, 75 et 90 y sont les limites des classes.
 */
export function placeNiveau(x: number, autres: number[]): number | null {
  if (autres.length < MIN_ANNEES) return null;
  const tri = [...autres].sort((a, b) => a - b);
  const n = tri.length;
  if (x < tri[0]) return -1;
  if (x > tri[n - 1]) return 101;
  // Niveaux égaux : le milieu de leur rang.
  const premier = tri.findIndex((v) => v >= x);
  let dernier = premier;
  while (tri[dernier + 1] === x) dernier++;
  const rang = tri[premier] === x ? (premier + dernier) / 2 : premier - 1 + (x - tri[premier - 1]) / (tri[premier] - tri[premier - 1]);
  return Math.round((rang / (n - 1)) * 1000) / 10;
}
/** 0 très bas, 1 bas, 2 normal, 3 haut, 4 très haut. */
export const classeNappe = (v: number) => (v <= 10 ? 0 : v < 25 ? 1 : v <= 75 ? 2 : v <= 90 ? 3 : 4);
export const CLASSES_NAPPES = ['Très bas', 'Bas', 'Normal', 'Haut', 'Très haut'];

const metres = (cm: number) => {
  const a = Math.abs(cm);
  const signe = cm > 0 ? '+' : cm < 0 ? '−' : '';
  return a < 100 ? [`${signe}${a}`, 'cm'] : [`${signe}${(a / 100).toFixed(a < 1000 ? 1 : 0).replace('.', ',')}`, 'm'];
};
export function ecrireNappe(vue: VueNappes, v: number): [string, string] {
  if (vue === 'mois') return metres(Math.round(v)) as [string, string];
  return v < 0 ? ['Record', 'bas'] : v > 100 ? ['Record', 'haut'] : [CLASSES_NAPPES[classeNappe(v)], ''];
}
/** Stations de la vue choisie : l'évolution remplace le niveau. */
export const stationsNappes = (stations: ReleveTemperature[], vue: VueNappes): ReleveTemperature[] =>
  vue === 'niveau' ? stations : (stations as StationNappe[]).flatMap((s) => (s.mois == null ? [] : [{ ...s, v: s.mois }]));

// ——— Bilan d'une zone ———
export interface BilanNappes {
  n: number;
  tresBas: number;
  /** Bas ou très bas, dans la zone habituelle, hauts ou très hauts. */
  bas: number;
  normal: number;
  haut: number;
  tresHaut: number;
  recordsBas: number;
  recordsHauts: number;
  /** Puits comparés à un mois plus tôt, et ceux dont le niveau a monté ou baissé de plus de 5 cm. */
  nMois: number;
  monte: number;
  baisse: number;
}
/** `stations` : celles de la vue « niveau ». */
export function bilanNappes(stations: StationNappe[]): BilanNappes | null {
  if (!stations.length) return null;
  const combien = (f: (s: StationNappe) => boolean) => stations.filter(f).length;
  return {
    n: stations.length,
    tresBas: combien((s) => classeNappe(s.v) === 0),
    bas: combien((s) => classeNappe(s.v) <= 1),
    normal: combien((s) => classeNappe(s.v) === 2),
    haut: combien((s) => classeNappe(s.v) >= 3),
    tresHaut: combien((s) => classeNappe(s.v) === 4),
    recordsBas: combien((s) => s.v < 0),
    recordsHauts: combien((s) => s.v > 100),
    nMois: combien((s) => s.mois != null),
    monte: combien((s) => (s.mois ?? 0) > STABLE),
    baisse: combien((s) => (s.mois ?? 0) < -STABLE),
  };
}

const lieuDe = (lieu: string, avecDep: boolean) => (lieu === 'en France' ? '' : ` ${avecDep ? lieu : lieu.replace(/^sur (?=l)/, 'dans ')}`);
/** Deux parts importantes et proches : aucune ne résume la zone. */
const partage = (a: number, b: number) => a >= 0.3 && b >= 0.3 && Math.abs(a - b) < 0.2;
/** L'état des nappes de la zone, en quelques mots. */
export function phraseNappes(b: BilanNappes, ou = ''): string {
  const [bas, haut, normal] = [b.bas / b.n, b.haut / b.n, b.normal / b.n];
  const dit = b.tresBas / b.n >= 0.5 ? 'sont très basses' : b.tresHaut / b.n >= 0.5 ? 'sont très hautes'
    : partage(bas, haut) ? ''
    : bas >= 0.5 ? 'sont basses' : haut >= 0.5 ? 'sont hautes'
      : bas - haut >= 0.2 ? (bas < 0.4 && normal >= 0.5 ? 'sont normales ou basses' : 'sont plutôt basses')
      : haut - bas >= 0.2 ? (haut < 0.4 && normal >= 0.5 ? 'sont normales ou hautes' : 'sont plutôt hautes')
        : normal >= 0.5 ? 'sont proches de la normale' : '';
  return dit ? `Les nappes ${dit}${ou}` : `Des nappes basses, d’autres hautes${ou}`;
}
const phraseMois = (b: BilanNappes, ou: string) => {
  const [m, d] = [b.monte / b.nMois, b.baisse / b.nMois];
  const dit = partage(m, d) ? '' : m >= 0.5 ? 'remontent' : d >= 0.5 ? 'baissent' : m - d >= 0.2 ? 'remontent un peu' : d - m >= 0.2 ? 'baissent un peu' : 1 - m - d >= 0.5 ? 'sont stables' : '';
  return dit ? `Les nappes ${dit}${ou}` : `Des nappes montent, d’autres baissent${ou}`;
};
/** Une part des puits : en pourcentage s'ils sont nombreux, sinon leur nombre. */
const part = (x: number, n: number) => (n >= 50 ? `${Math.round((x / n) * 100)} %` : String(x));
const surTotal = (n: number) => (n >= 50 ? 'des puits' : `puits sur ${n}`);
const ligneNiveau = (b: BilanNappes, crochets: boolean) => {
  const [a, c] = crochets ? ['[', ']'] : ['', ''];
  const plusBas = b.bas >= b.haut;
  const [x, y] = plusBas ? [b.bas, b.haut] : [b.haut, b.bas];
  const [mx, my] = plusBas ? ['bas', 'hauts'] : ['hauts', 'bas'];
  const seul = b.n < 50 && y < 2;
  return b.n < 50 && x < 2 ? `${a}${b.normal}${c} puits sur ${b.n} dans la normale` : `${a}${part(x, b.n)}${c} ${surTotal(b.n)} plus ${mx} que d’habitude, ${seul && !y ? 'aucun' : part(y, b.n)} plus ${seul ? my.replace('hauts', 'haut') : my}`;
};
const ligneMois = (b: BilanNappes, crochets: boolean) => {
  const [a, c] = crochets ? ['[', ']'] : ['', ''];
  const monte = b.monte >= b.baisse;
  return `En un mois : ${a}${part(monte ? b.monte : b.baisse, b.nMois)}${c} ${surTotal(b.nMois)} en ${monte ? 'hausse' : 'baisse'}, ${part(monte ? b.baisse : b.monte, b.nMois)} en ${monte ? 'baisse' : 'hausse'}`;
};

export function propositionsNappes(e: EtatNappes, vue: VueNappes, stations: StationNappe[], lieu: string, avecDep: boolean): Propositions | null {
  const b = bilanNappes(stations);
  if (!b || (vue === 'mois' && !b.nMois)) return null;
  const ou = lieuDe(lieu, avecDep);
  const p = vue === 'niveau'
    ? { titre: [phraseNappes(b, ou), ligneNiveau(b, true), ...(b.nMois ? [ligneMois(b, false)] : [])].join('\n'), sous: `${periodeNappes(e).replace('Niveau d', 'D')}, comparé aux autres années` }
    : { titre: [phraseMois(b, ou), ligneMois(b, true), ligneNiveau(b, false)].join('\n'), sous: `${periodeNappes(e).replace('Niveau d', 'D')}, comparé à un mois plus tôt` };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'l’état des nappes de la zone, puis la part des puits plus bas ou plus hauts que d’habitude' };
}
export const periodeNappes = (e: EtatNappes) => `Niveau ${periodePluie(e)}`;
/** Phrase qui résume la zone pour le texte de publication. */
export const resumeNappes = (b: BilanNappes) => [ligneNiveau(b, false), ...(b.nMois ? [ligneMois(b, false)] : []), ...(b.recordsBas ? [`${b.recordsBas} puits n’ont jamais été aussi bas à ces dates`] : []), ...(b.recordsHauts ? [`${b.recordsHauts} n’ont jamais été aussi hauts`] : [])].join(' ; ');

const court = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
export const pastilleNappes = (e: EtatNappes): [string, string] => ['NAPPES', `DU ${court(e.du)} AU ${court(e.au)}${e.au.slice(0, 4) === e.max.slice(0, 4) ? '' : `/${e.au.slice(0, 4)}`}`];
export const legendeNappes = (vue: VueNappes): [string, string] => (vue === 'niveau' ? ['NIVEAU DES NAPPES', 'par rapport aux autres années'] : ['NIVEAU DES NAPPES', 'évolution en un mois']);

/** Sujet du Studio Presse, quand les nappes de la zone s'écartent de la normale. */
export function sujetNappes(e: EtatNappes, stations: StationNappe[], lieu: string, avecDep: boolean): Sujet[] {
  const b = bilanNappes(stations);
  if (!b || b.n < 3 || e.au !== e.max) return [];
  const [bas, haut] = [b.bas / b.n, b.haut / b.n];
  if (Math.max(bas, haut) < 0.4 && Math.abs(bas - haut) < 0.2) return [];
  return [{
    id: 'nappes', note: Math.round(Math.min(76, 20 + 60 * Math.max(bas, haut))), rubrique: 'Eau', couleur: bas >= haut ? '#b45309' : '#1d4ed8',
    titre: typographieFr(phraseNappes(b, lieuDe(lieu, avecDep))),
    texte: typographieFr(`${resumeNappes(b)}. ${periodeNappes(e)}, par rapport aux mêmes dates des autres années.`),
    carte: 'nappes',
  }];
}

/** Contrôle des données et des textes : mêmes catégories et mêmes points que les autres affiches (rigueur 30, qualité éditoriale 15). */
export function verifierNappes(e: { rapport: EtatNappes; vue: VueNappes; stations: StationNappe[]; total: number; titre: string; sous: string; pied: string; saisi: boolean; maintenant: number }): Verification[] {
  const { rapport: f } = e;
  const b = bilanNappes(e.stations);
  const net = (s: string) => typographieFr(s).replace(/[[\]]/g, '').replace(/[\u00a0\u202f]/g, ' ');
  const titre = net(e.titre);
  const retard = joursEntre(f.max, new Date(e.maintenant).toISOString().slice(0, 10));
  const juste = !!b && titre.includes(net(e.vue === 'niveau' ? ligneNiveau(b, false) : ligneMois(b, false)));
  const probleme = 'Le titre ne donne pas la part des puits de la zone.';
  const mots = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}]+/u).filter((m) => m.length > 4));
  const [a, c] = [mots(titre), [...mots(e.sous)]];
  const repetes = c.length ? c.filter((m) => a.has(m)).length / c.length : 0;
  return [
    f.au === f.max
      ? { categorie: 'meteo', libelle: 'Données récentes', points: 5, obtenus: retard <= 20 ? 5 : retard <= 30 ? 2 : 0, detail: `données jusqu’au ${court(f.max)}` }
      : { categorie: 'meteo', libelle: 'Période passée, terminée', points: 5, obtenus: 5, detail: periodePluie(f) },
    { categorie: 'meteo', libelle: 'Toute la France couverte', points: 4, obtenus: e.total >= 800 ? 4 : e.total >= 300 ? 2 : 0, detail: `${e.total} puits` },
    { categorie: 'meteo', libelle: 'Assez de puits dans la zone', points: 3, obtenus: !b ? 0 : b.n >= 3 ? 3 : 1, detail: `${b?.n ?? 0} puits, chacun comparé à ${MIN_ANNEES} autres années au moins` },
    { categorie: 'meteo', libelle: 'Titre cohérent avec les données', points: 10, obtenus: juste ? 10 : e.saisi ? 5 : 0, detail: juste ? undefined : probleme, bloque: juste || e.saisi ? undefined : probleme },
    { categorie: 'meteo', libelle: 'Part des puits en clair', points: 3, obtenus: 3 },
    { categorie: 'meteo', libelle: 'Dates et comparaison expliquées', points: 3, obtenus: `${titre} ${e.sous}`.includes(f.au.slice(0, 4)) && /compar/i.test(e.sous) ? 3 : 0 },
    { categorie: 'meteo', libelle: 'Source citée', points: 2, obtenus: /ades|brgm/i.test(e.pied) ? 2 : 0 },
    { categorie: 'editorial', libelle: 'Titre court (5 à 12 mots, ou par ligne)', points: 3, obtenus: longueurTitreCorrecte(titre) ? 3 : 0, detail: `${compterMots(titre)} mots` },
    { categorie: 'editorial', libelle: 'Typographie française', points: 4, obtenus: 4 },
    { categorie: 'editorial', libelle: 'Pas de répétition entre titre et sous-titre', points: 3, obtenus: repetes <= 0.34 ? 3 : 0 },
    { categorie: 'editorial', libelle: 'Sous-titre informatif', points: 3, obtenus: e.sous.trim().length >= 20 ? 3 : 0 },
    { categorie: 'editorial', libelle: 'Textes proposés d’après les données', points: 2, obtenus: e.saisi ? 0 : 2, detail: e.saisi ? 'texte saisi à la main : à relire' : undefined },
  ];
}
