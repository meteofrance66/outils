import { compterMots, longueurTitreCorrecte, typographieFr, type Propositions } from './affiche-textes';
import type { Verification } from './affiche-controle';
import { ecartSigne } from './ecart-normale';
import { bilanJamais, capitale, motsJamais, periodeEnClair, periodeEntiere, type BilanJamais, type RapportJamais } from './jamais-vu';
import type { PaletteAffiche } from './palettes-affiche';
import { ecartPluie, pourcentSigne } from './pluie-normale';
import { ajouterJours, formatMm, joursEntre, nbJours } from './pluie-totale';
import { bilanSols, humidite, type RapportSols } from './sols';
import type { Sujet } from './studio-presse';

/**
 * Affiches « Deux mesures croisées » (Actu, Studio Presse), sur les carrés de 8 km de Météo-France, une seule couleur pour deux valeurs :
 *  - « temps » : température et pluie d'une période, chacune par rapport à sa normale 1991-2020 (à la fois chaud et sec ?), depuis 1959 ;
 *  - « sols » : humidité des sols, et pluie prévue des prochains jours (où va-t-il pleuvoir sur des sols déjà pleins d'eau ?).
 * Partagé par le serveur, l'affiche et le Studio Presse.
 */
export type TypeCroise = 'temps' | 'sols';
export interface PluiePrevue {
  /** Jours additionnés (AAAA-MM-JJ). */
  jours: string[];
  modele: string;
  source: 'Météo-France' | 'Centre européen';
  passage: string;
  /** Pluie et neige fondue de chaque maille (dixièmes de mm) ; −1 sans prévision proche (étranger). */
  mailles: number[];
}
export type RapportCroise = { type: 'temps'; t: RapportJamais; p: RapportJamais } | { type: 'sols'; sols: RapportSols; pluie: PluiePrevue };

/** Durées proposées pour la pluie à venir. */
export const DUREES_CROISE = [
  { id: '3', nom: '3 jours' },
  { id: '7', nom: '7 jours' },
] as const;

// ——— Deux valeurs dans un seul nombre ———
/** L'affiche ne connaît qu'une valeur par lieu : les deux y sont rangées, au dixième. */
export const coder = (a: number, b: number) => (Math.round(a * 10) + 5000) * 100_000 + Math.max(0, Math.min(99_999, Math.round(b * 10) + 50_000));
export const decoder = (v: number): [number, number] => [(Math.floor(v / 100_000) - 5000) / 10, ((v % 100_000) - 50_000) / 10];

/** Les deux valeurs de la maille `i` : écarts à la normale (°C, %), ou humidité du sol (%) et pluie prévue (mm) ; nul si l'une n'a pas de sens. */
export function valeursCroise(r: RapportCroise, i: number): [number, number] | null {
  if (r.type === 'sols') return r.pluie.mailles[i] < 0 ? null : [humidite(r.sols.mailles.valeur[i]), r.pluie.mailles[i] / 10];
  const pct = ecartPluie(r.p.mailles.valeur[i] / 10, r.p.mailles.normale[i] / 10);
  return pct == null ? null : [Math.round((r.t.mailles.valeur[i] - r.t.mailles.normale[i]) / 100) / 10, pct];
}
export const grilleCroise = (r: RapportCroise) => (r.type === 'sols' ? r.sols.mailles : r.t.mailles);

/** Pluie prévue : au millimètre, une décimale ne serait pas honnête ; au-dessous de 1 mm, au dixième. */
const mm = (v: number) => (v >= 0.05 && v < 1 ? formatMm(v) : String(Math.round(v)));

// ——— Couleurs ———
/** Position de −1 à 1 entre des repères croissants (valeurs de −1, 0 et 1). */
const entre = (x: number, [bas, milieu, haut]: [number, number, number]) => Math.max(-1, Math.min(1, x < milieu ? (x - milieu) / (milieu - bas) : (x - milieu) / (haut - milieu)));
/** Un petit écart se voit déjà un peu. */
const vif = (u: number) => Math.sign(u) * Math.abs(u) ** 0.65;
/** Les deux valeurs, chacune de −1 à 1. Plus la période est longue, plus les écarts sont petits. */
export function positions(r: RapportCroise, a: number, b: number): [number, number] {
  if (r.type === 'sols') return [entre(a, [35, 72, 100]), entre(b, r.pluie.jours.length > 3 ? [0, 20, 60] : [0, 10, 35])];
  const n = nbJours(r.t);
  const [t, p] = n > 200 ? [1.6, 35] : n > 60 ? [2.2, 50] : [3, 70];
  return [vif(entre(a, [-t, 0, t])), vif(entre(b, [-p, 0, p]))];
}
type Rvb = [number, number, number];
const hex = (c: string): Rvb => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
/** Lignes : première mesure basse, moyenne, haute ; colonnes : deuxième mesure basse, moyenne, haute. */
const COULEURS: Record<TypeCroise, Rvb[][]> = {
  temps: [['#3f8f6b', '#a9d3cf', '#1c4e9c'], ['#e3c06a', '#f7f2e4', '#7fb4d8'], ['#a5260f', '#f0995a', '#7d3a93']].map((l) => l.map(hex)),
  sols: [['#a8551c', '#d9b77a', '#2c9a72'], ['#ecd6a4', '#f7f2e4', '#8a9ed0'], ['#bfd9ea', '#8f8fca', '#7c1457']].map((l) => l.map(hex)),
};
/** Couleur de deux positions de −1 à 1, fondue entre les neuf couleurs de référence. */
export function couleurCroise(type: TypeCroise, u: number, w: number): Rvb {
  const c = COULEURS[type];
  const i = u < 0 ? 0 : 1;
  const j = w < 0 ? 0 : 1;
  const x = u + 1 - i;
  const y = w + 1 - j;
  const m = (k: number) => Math.round((c[i][j][k] * (1 - x) + c[i + 1][j][k] * x) * (1 - y) + (c[i][j + 1][k] * (1 - x) + c[i + 1][j + 1][k] * x) * y);
  return [m(0), m(1), m(2)];
}
/** Palette de l'affiche : la couleur d'un nombre rangé par `coder` ; la légende est à part (cases de `casesCroise`). */
export function paletteCroise(r: RapportCroise | undefined): PaletteAffiche {
  return {
    rvb: (v) => (r ? couleurCroise(r.type, ...positions(r, ...decoder(v))) : [247, 242, 228]),
    degrade: '', reperes: [], tableMin: 0, tablePas: 1, table: () => new Uint8Array(3),
  };
}

// ——— Les quatre cas ———
/** Seuils des deux mesures : au-dessous du premier, −1 ; au-dessus du second, 1. */
function seuils(r: RapportCroise): [[number, number], [number, number]] {
  return r.type === 'sols' ? [[50, 90], r.pluie.jours.length > 3 ? [10, 40] : [5, 20]] : [[-0.5, 0.5], [-10, 10]];
}
const cote = (x: number, [bas, haut]: [number, number]) => (x <= bas ? -1 : x >= haut ? 1 : 0);
/** Pluie prévue : « moins de 5 mm » exclut 5 mm. */
export function casDe(r: RapportCroise, a: number, b: number): [number, number] {
  const [sa, sb] = seuils(r);
  return [cote(a, sa), r.type === 'sols' && b === sb[0] ? 0 : cote(b, sb)];
}
/** Adjectifs du croisement : [froid ou doux, sec ou arrosé]. */
function mots(r: Extract<RapportCroise, { type: 'temps' }>, a: number, b: number): [string, string] {
  const [t, p] = [motsJamais(r.t), motsJamais(r.p)];
  return [(a < 0 ? t.bas : t.haut)[0], (b < 0 ? p.bas : p.haut)[0]];
}
/** Cases de la légende : deux lignes de texte et la couleur ; le cas ordinaire au milieu. */
export function casesCroise(r: RapportCroise): { lignes: [string, string]; rvb: Rvb }[] {
  const cas: [number, number][] = r.type === 'sols' ? [[-1, -1], [-1, 1], [0, 0], [1, -1], [1, 1]] : [[1, -1], [1, 1], [0, 0], [-1, 1], [-1, -1]];
  return cas.map(([a, b]) => {
    const lignes: [string, string] = r.type === 'sols'
      ? !a ? ['entre', 'les deux'] : [a < 0 ? 'sol sec,' : 'sol plein,', b < 0 ? 'peu de pluie' : 'pluie']
      : !a ? ['proche de', 'la normale'] : ((x) => [x[0], `et ${x[1]}`] as [string, string])(mots(r, a, b));
    return { lignes, rvb: couleurCroise(r.type, a, b) };
  });
}

export interface BilanCroise {
  /** Moyennes de la zone : écarts (°C, %), ou humidité du sol (%) et pluie prévue (mm). */
  a: number;
  b: number | null;
  /** Côté de chaque mesure pour la zone (0 : proche de la normale, ou moyen). */
  cas: [number, number];
  /** Part du territoire (%) de chacun des quatre cas, « a,b ». */
  parts: Record<string, number>;
  /** Le plus étendu des quatre (sols : pluie sur des sols pleins, dès qu'il y en a). */
  dominant: [number, number];
  /** « temps » : dernière année au moins aussi extrême des deux côtés (nulle : aucune plus tôt), et leur nombre, toutes années confondues. */
  depuis?: number | null;
  autant?: number;
  t?: BilanJamais;
  p?: BilanJamais;
}
export function bilanCroise(r: RapportCroise, departements: Set<string> | null): BilanCroise | null {
  const dedans = (deps: string) => !!deps && (!departements || deps.split(' ').some((d) => departements.has(d)));
  const compte: Record<string, number> = { '-1,-1': 0, '-1,1': 0, '1,-1': 0, '1,1': 0 };
  const { deps } = grilleCroise(r);
  let n = 0;
  let pluie = 0;
  for (let i = 0; i < deps.length; i++) {
    if (!dedans(deps[i])) continue;
    const v = valeursCroise(r, i);
    if (!v) continue;
    n++;
    pluie += v[1];
    const cle = casDe(r, ...v).join();
    if (cle in compte) compte[cle]++;
  }
  if (!n) return null;
  const parts = Object.fromEntries(Object.entries(compte).map(([k, x]) => [k, Math.round((x / n) * 100)]));
  const dominant: [number, number] = r.type === 'sols' && parts['1,1'] >= 1 ? [1, 1] : (Object.entries(parts).sort((x, y) => y[1] - x[1])[0][0].split(',').map(Number) as [number, number]);
  if (r.type === 'sols') {
    const s = bilanSols(r.sols, departements);
    const b = Math.round((pluie / n) * 10) / 10;
    return s && { a: s.valeur, b, cas: casDe(r, s.valeur, b), parts, dominant };
  }
  const [t, p] = [bilanJamais(r.t, departements), bilanJamais(r.p, departements)];
  if (!t || !p) return null;
  const cas: [number, number] = [t.net ? (t.sens === 'bas' ? -1 : 1) : 0, p.net && p.ecart != null ? (p.sens === 'bas' ? -1 : 1) : 0];
  // Les deux séries de moyennes annuelles, année par année.
  const serie = (x: RapportJamais) => {
    const m = new Array<number>(x.annees).fill(0);
    for (const g of x.groupes) if (dedans(g.deps)) for (let a = 0; a < x.annees; a++) m[a] += g.moyennes[a] * g.n;
    return m;
  };
  const [st, sp] = [serie(r.t), serie(r.p)];
  const decalage = r.t.premiere - r.p.premiere;
  const autant = st.map((x, a) => {
    const y = sp[a + decalage];
    if (a === r.t.rang || y == null) return false;
    return (t.sens === 'bas' ? x <= st[r.t.rang] : x >= st[r.t.rang]) && (p.sens === 'bas' ? y <= sp[r.p.rang] : y >= sp[r.p.rang]);
  });
  const derniere = r.t.rang > 0 ? autant.lastIndexOf(true, r.t.rang - 1) : -1;
  return { a: t.ecart ?? 0, b: p.ecart, cas, parts, dominant, depuis: derniere >= 0 ? r.t.premiere + derniere : null, autant: autant.filter(Boolean).length, t, p };
}

// ——— Valeurs des lieux ———
/** Bulle : la première mesure ; l'autre est écrite sous la ville. Sols : la pluie prévue dans la bulle, l'humidité sous la ville. */
export function ecrireCroise(type: TypeCroise, v: number): [string, string, string] {
  const [a, b] = decoder(v);
  return type === 'temps' ? [ecartSigne(a), '°C', ''] : [mm(b), 'mm', ''];
}
export function momentCroise(type: TypeCroise, v: number): string {
  const [a, b] = decoder(v);
  return type === 'temps' ? `pluie ${pourcentSigne(b)} %` : `sol à ${Math.round(a)} %`;
}
/** Étiquette d'une ville : les deux valeurs. */
export function etiquetteCroise(type: TypeCroise, v: number): string {
  const [a, b] = decoder(v);
  return type === 'temps' ? `${ecartSigne(a)}° ${pourcentSigne(b)} %` : `${mm(b)} mm`;
}
/** Villes à mettre en bulle : les plus marquées du cas dominant (`rang` 0), puis celles des autres cas (`rang` 1). Zéro : aucune raison d'en parler. */
export function forceCroise(r: RapportCroise, dominant: [number, number], v: number, rang: 0 | 1): number {
  const [a, b] = decoder(v);
  const [x, y] = casDe(r, a, b);
  if (!x || !y || (x === dominant[0] && y === dominant[1]) !== (rang === 0)) return 0;
  // Sols : la pluie départage d'abord (au-delà de l'échelle des couleurs, elle compte encore).
  if (r.type === 'sols') return rang === 0 ? 1 + b : 1 + Math.abs(a - 72) / 100;
  const [u, w] = positions(r, a, b);
  return Math.min(Math.abs(u), Math.abs(w)) + (Math.abs(a) + Math.abs(b) / 30) / 100;
}

// ——— Textes ———
const RARE = 5;
const ANNEES_AVANT = 20;
/** « aussi doux et sec : du jamais vu depuis 2015 » (aux mêmes dates) ; vide si ce n'est pas rare, ou si la zone n'est pas franchement des deux côtés. */
export function phraseRareCroise(r: RapportCroise, b: BilanCroise, lieu = ''): string {
  if (r.type !== 'temps' || !b.cas[0] || !b.cas[1]) return '';
  const [x, y] = mots(r, ...b.cas);
  const annee = Number(r.t.au.slice(0, 4));
  const debut = `aussi ${x} et ${y} : du jamais vu`;
  if (b.depuis == null) return r.t.rang < ANNEES_AVANT ? '' : `${debut} ${b.autant ? 'auparavant' : `depuis ${r.t.premiere}`}${lieu}`;
  return annee - b.depuis >= RARE ? `${debut} depuis ${b.depuis}${lieu}` : '';
}
const enLettres = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' }).replace(/(^| )1(?= )/, '$11er');
const jourSemaine = (iso: string) => enLettres(iso, { weekday: 'long' });
/** « du vendredi 25 au dimanche 27 décembre 2026 ». */
export function joursPluie(jours: string[]): string {
  const [a, b] = [jours[0], jours[jours.length - 1]];
  const memeMois = a.slice(0, 7) === b.slice(0, 7);
  const debut = memeMois ? `${jourSemaine(a)} ${enLettres(a, { day: 'numeric' }).replace(/^1$/, '1er')}` : enLettres(a, { weekday: 'long', day: 'numeric', month: 'long' });
  return `du ${debut} au ${enLettres(b, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`;
}
const dernierJour = (r: Extract<RapportCroise, { type: 'sols' }>) => jourSemaine(r.pluie.jours[r.pluie.jours.length - 1]);
/** Seuil de « pluie » écrit dans les textes. */
export const seuilPluie = (r: RapportCroise) => seuils(r)[1][1];

/** Ce que montre la zone, sans chiffre. */
export function enTeteCroise(r: RapportCroise, b: BilanCroise): string {
  if (r.type === 'temps') {
    const [x, y] = mots(r, ...b.cas);
    if (b.cas[0] && b.cas[1]) return `Plus ${x} et plus ${y} que la normale`;
    if (b.cas[0]) return `Plus ${x} que la normale, pluie habituelle`;
    if (b.cas[1]) return `Plus ${y} que la normale, température habituelle`;
    return 'Température et pluie proches de la normale';
  }
  if (b.parts['1,1'] >= 5) return 'Pluie attendue sur des sols déjà pleins d’eau';
  if (b.parts['-1,1'] >= 5) return 'Pluie attendue sur des sols secs';
  const sols = b.cas[0] > 0 ? ' sur des sols pleins d’eau' : b.cas[0] < 0 ? ' sur des sols secs' : '';
  return b.cas[1] < 0 ? `Peu de pluie attendue${sols}` : `Pluie modérée attendue${sols}`;
}
const chiffresCroise = (r: RapportCroise, b: BilanCroise, crochets: boolean) => {
  const [o, f] = crochets ? ['[', ']'] : ['', ''];
  if (r.type === 'sols') return `En moyenne : ${o}${mm(b.b ?? 0)} mm${f} d’ici ${dernierJour(r)} soir, humidité des sols ${b.a} %`;
  return `Température : ${o}${ecartSigne(b.a)}°C${f}${b.b == null ? '' : `, pluie : ${o}${pourcentSigne(b.b)} %${f}`}`;
};
function partCroise(r: RapportCroise, b: BilanCroise, crochets: boolean): string {
  const [o, f] = crochets ? ['[', ']'] : ['', ''];
  const part = b.parts[b.dominant.join()];
  if (part < (r.type === 'sols' && b.dominant.join() === '1,1' ? 1 : 5)) return '';
  if (r.type === 'sols') {
    const [s, p] = b.dominant;
    const sol = s > 0 ? 'plein' : 'sec';
    return `${o}${part} %${f} du territoire : ${p > 0 ? `${seuilPluie(r)} mm ou plus sur un sol ${sol}` : `sol ${sol}${s > 0 ? ', mais' : ' et'} moins de ${seuils(r)[1][0]} mm`}`;
  }
  const [x, y] = mots(r, ...b.dominant);
  return `${o}${part} %${f} du territoire à la fois ${x} et ${y}`;
}
const lieuCroise = (lieu: string, avecDep: boolean) => (lieu === 'en France' ? '' : ` ${avecDep ? lieu : lieu.replace(/^sur (?=l)/, 'dans ')}`);

export function propositionsCroise(r: RapportCroise, b: BilanCroise | null, lieu: string, avecDep: boolean): Propositions | null {
  if (!b) return null;
  const ou = lieuCroise(lieu, avecDep);
  const part = partCroise(r, b, true);
  const p = {
    titre: [capitale(phraseRareCroise(r, b, ou)) || `${enTeteCroise(r, b)}${ou}`, chiffresCroise(r, b, true), ...(part ? [part] : [])].join('\n'),
    sous: r.type === 'temps' ? `${periodeEnClair(r.t)}, ${periodeEntiere(r.t) ? 'par rapport à la normale 1991-2020' : 'normale 1991-2020'}` : `Prévision ${joursPluie(r.pluie.jours)}`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: r.type === 'temps' ? 'la zone face à ses deux normales, puis la part du territoire où les deux se cumulent' : 'la pluie prévue et l’état des sols de la zone, puis la part du territoire où elle tombe sur un sol plein' };
}
export const resumeCroise = (r: RapportCroise, b: BilanCroise) => [chiffresCroise(r, b, false), partCroise(r, b, false), phraseRareCroise(r, b)].filter(Boolean).join(' ; ');

export function legendeCroise(r: RapportCroise | undefined, type: TypeCroise): [string, string] {
  if (type === 'temps') return ['TEMPÉRATURE ET PLUIE', 'par rapport à la normale'];
  return ['SOLS ET PLUIE À VENIR', r ? `sol plein : ${seuils(r)[0][1]} % ou plus, pluie : ${seuilPluie(r)} mm ou plus` : ''];
}
export function pastilleCroise(r: RapportCroise): [string, string] {
  const court = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
  if (r.type === 'sols') return ['SOLS ET PLUIE', `${r.pluie.jours.length} JOURS`];
  return ['TEMP. ET PLUIE', periodeEntiere(r.t) ? periodeEnClair(r.t).toUpperCase() : r.t.du === r.t.au ? `LE ${court(r.t.du)}` : `DU ${court(r.t.du)} AU ${court(r.t.au)}`];
}

/** Sujets du Studio Presse : un cumul rare des deux écarts, ou la pluie attendue sur des sols pleins. */
export function sujetCroise(r: RapportCroise, b: BilanCroise | null, lieu: string, avecDep: boolean): Sujet[] {
  if (!b) return [];
  const ou = lieuCroise(lieu, avecDep);
  const part = partCroise(r, b, false);
  if (r.type === 'sols') {
    const p = b.parts['1,1'];
    if (p < 10) return [];
    return [{
      id: 'croise-sols', note: Math.min(78, 40 + Math.round(p / 2)), rubrique: 'Eau', couleur: '#7c1457',
      titre: typographieFr(`${enTeteCroise(r, b)}${ou}`),
      texte: typographieFr(`${chiffresCroise(r, b, false)}. ${part}. Prévision ${joursPluie(r.pluie.jours)}. Carte indicative : suivez la vigilance de Météo-France et Vigicrues.`),
      carte: 'croise-sols',
    }];
  }
  const rare = phraseRareCroise(r, b, ou);
  const age = b.depuis == null ? 100 : Number(r.t.au.slice(0, 4)) - b.depuis;
  if (!rare || age < 10) return [];
  return [{
    id: 'croise-temps', note: Math.min(78, 36 + Math.min(30, age) + (b.depuis == null && !b.autant ? 12 : 0)), rubrique: 'Du jamais vu', couleur: b.cas[1] < 0 ? '#b45309' : '#1d4ed8',
    titre: typographieFr(capitale(rare)),
    texte: typographieFr(`${periodeEnClair(r.t)} : ${chiffresCroise(r, b, false).replace(/^T/, 't')} par rapport à la normale des mêmes dates.${part ? ` ${part}.` : ''}`),
    carte: 'croise-temps',
  }];
}

/** Contrôle des données et des textes : mêmes catégories et mêmes points que les autres affiches (rigueur 30, qualité éditoriale 15). */
export function verifierCroise(e: { rapport: RapportCroise; bilan: BilanCroise | null; titre: string; sous: string; pied: string; saisi: boolean; maintenant: number }): Verification[] {
  const { rapport: r, bilan: b } = e;
  const net = (s: string) => s.replace(/[[\]]/g, '').replace(/[\u00a0\u202f]/g, ' ');
  const titre = net(e.titre);
  const attendu = b ? chiffresCroise(r, b, false) : '';
  const citee = titre.match(/depuis ((?:19|20)\d\d)/)?.[1];
  const anneeFausse = !!citee && b != null && Number(citee) !== b.depuis && (r.type !== 'temps' || Number(citee) !== r.t.premiere);
  const juste = !!b && titre.includes(net(attendu)) && !anneeFausse;
  const probleme = anneeFausse ? `Le titre cite ${citee}, qui n’est pas la dernière année comparable.` : 'Le titre ne donne pas les deux valeurs de la zone.';
  const jour = new Date(e.maintenant).toISOString().slice(0, 10);
  const max = r.type === 'temps' ? r.t.max : r.sols.jour;
  const retard = joursEntre(max, jour);
  const passee = r.type === 'temps' && r.t.au !== r.t.max;
  const age = r.type === 'sols' ? (e.maintenant - Date.parse(r.pluie.passage)) / 3_600_000 : 0;
  const listeMots = (s: string) => s.toLowerCase().split(/[^\p{L}]+/u).filter((m) => m.length > 4 && !['normale', 'décembre'].includes(m));
  const c = [...new Set(listeMots(e.sous))];
  const a = new Set(listeMots(titre));
  const repetes = c.length ? c.filter((m) => a.has(m)).length / c.length : 0;
  const mailles = grilleCroise(r).x.length;
  return [
    passee
      ? { categorie: 'meteo', libelle: 'Période passée, terminée', points: 5, obtenus: 5, detail: periodeEnClair(r.t) }
      : { categorie: 'meteo', libelle: 'Données récentes', points: 5, obtenus: retard <= 4 && age <= 24 ? 5 : retard <= 8 && age <= 48 ? 2 : 0, detail: `${r.type === 'sols' ? 'sols' : 'données'} jusqu’au ${max.slice(8)}/${max.slice(5, 7)}${r.type === 'sols' ? `, prévision de ${Math.max(0, Math.round(age))} h` : ''}` },
    { categorie: 'meteo', libelle: 'Toute la France couverte', points: 4, obtenus: mailles >= 9000 ? 4 : 0, detail: `${mailles} carrés de 8 km` },
    r.type === 'temps'
      ? { categorie: 'meteo', libelle: 'Assez d’années pour comparer', points: 3, obtenus: r.t.annees >= 30 ? 3 : 0, detail: `${r.t.annees} années` }
      : { categorie: 'meteo', libelle: 'Prévision au jour près', points: 3, obtenus: r.pluie.jours.length <= 3 ? 3 : 2, detail: `${r.pluie.jours.length} jours, ${r.pluie.modele}` },
    { categorie: 'meteo', libelle: 'Titre cohérent avec les données', points: 10, obtenus: juste ? 10 : e.saisi ? 5 : 0, detail: juste ? undefined : probleme, bloque: juste || e.saisi ? undefined : probleme },
    { categorie: 'meteo', libelle: 'Unités de mesure', points: 3, obtenus: r.type === 'temps' ? (/°C/.test(titre) ? 3 : 0) : /mm/.test(titre) ? 3 : 0 },
    { categorie: 'meteo', libelle: r.type === 'temps' ? 'Dates et comparaison expliquées' : 'Dates de la prévision écrites', points: 3, obtenus: /(19|20)\d\d/.test(e.sous) && (r.type === 'sols' || /normale/i.test(e.sous)) ? 3 : 0 },
    { categorie: 'meteo', libelle: 'Source citée', points: 2, obtenus: /météo-france/i.test(e.pied) ? 2 : 0 },
    { categorie: 'editorial', libelle: 'Titre court (5 à 12 mots, ou par ligne)', points: 3, obtenus: longueurTitreCorrecte(titre) ? 3 : 0, detail: `${compterMots(titre)} mots` },
    { categorie: 'editorial', libelle: 'Typographie française', points: 4, obtenus: 4 },
    { categorie: 'editorial', libelle: 'Pas de répétition entre titre et sous-titre', points: 3, obtenus: repetes <= 0.34 ? 3 : 0 },
    { categorie: 'editorial', libelle: 'Sous-titre informatif', points: 3, obtenus: e.sous.trim().length >= 20 ? 3 : 0 },
    { categorie: 'editorial', libelle: 'Textes proposés d’après les données', points: 2, obtenus: e.saisi ? 0 : 2, detail: e.saisi ? 'texte saisi à la main : à relire' : undefined },
  ];
}

/** Jours additionnés : le jour même jusqu'à 18 h, ensuite à partir du suivant. */
export function joursDemandes(aujourdhui: string, heure: number, n: number): string[] {
  const debut = heure >= 18 ? ajouterJours(aujourdhui, 1) : aujourdhui;
  return Array.from({ length: n }, (_, i) => ajouterJours(debut, i));
}
