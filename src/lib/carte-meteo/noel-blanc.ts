import { aLieu, typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import { DEPARTEMENTS_FR } from './departements-fr';
import { nomStation, type CasesClimat } from './fiche-climat';
import type { Sujet } from './studio-presse';

/**
 * Affiche « Dernier Noël blanc » : la dernière année où une station de Météo-France a mesuré au moins 1 cm de neige au sol le 25 décembre.
 * Données préparées une fois par an par scripts/generer-noel-blanc.mjs (les stations au suivi douteux y sont déjà écartées).
 */
export type StationNoelBrute = [id: string, nom: string, dep: string, lat: number, lon: number, alt: number, blancs: [annee: number, cm: number][], mesures: number[]];
export interface FichierNoel { fin: number; stations: StationNoelBrute[] }
export interface StationNoel {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number;
  /** Dernier Noël blanc, nul si aucun n'a été mesuré. */
  annee: number | null;
  cm: number;
  /** Premier Noël mesuré. */
  debut: number;
  blancs: number;
  mesures: number;
}
const PLAINE = 500;

export const stationNoel = ([, nom, dep, lat, lon, alt, blancs, mesures]: StationNoelBrute): StationNoel => ({
  nom: nomStation(nom.replace(/_.*$/, '').replace(/-NIVOSE$/, '')), dep, lat, lon, alt, annee: blancs.at(-1)?.[0] ?? null, cm: blancs.at(-1)?.[1] ?? 0, debut: mesures[0], blancs: blancs.length, mesures: mesures.length,
});

/** Couleur d'un point, du plus récent au plus ancien. */
export const classesNoel = (fin: number) => [
  { nom: String(fin), couleur: '#1c5fa8', test: (a: number | null) => a === fin },
  { nom: `2020-${fin - 1}`, couleur: '#4c9ed9', test: (a: number | null) => a != null && a >= 2020 && a < fin },
  { nom: '2010-2019', couleur: '#9b6dd0', test: (a: number | null) => a != null && a >= 2010 && a < 2020 },
  { nom: '1990-2009', couleur: '#f08c2e', test: (a: number | null) => a != null && a >= 1990 && a < 2010 },
  { nom: 'avant 1990', couleur: '#d2261b', test: (a: number | null) => a != null && a < 1990 },
  { nom: 'aucun mesuré', couleur: '#6b7280', test: (a: number | null) => a == null },
];
export const couleurNoel = (a: number | null, fin: number) => classesNoel(fin).find((c) => c.test(a))!.couleur;

export interface BilanNoel {
  fin: number;
  n: number;
  /** Les parts portent sur les stations de plaine, sauf dans une zone de montagne. */
  plaine: boolean;
  /** Part (%) des stations blanches au dernier Noël et à celui de 2010 ; nulle sans assez de mesures. */
  dernier: number | null;
  noel2010: number | null;
  /** La ville du titre. */
  ville: StationNoel;
  record: { nom: string; dep: string; annee: number; cm: number } | null;
}
export function bilanNoel(brutes: StationNoelBrute[], villes: StationNoel[], fin: number): BilanNoel | null {
  if (!villes.length) return null;
  const bas = brutes.filter((s) => s[5] < PLAINE);
  const plaine = bas.length >= 3;
  const base = plaine ? bas : brutes;
  const part = (a: number) => {
    const m = base.filter((s) => s[7].includes(a));
    return m.length < 3 ? null : Math.round((100 * m.filter((s) => s[6].some(([b]) => b === a)).length) / m.length);
  };
  const candidates = villes.filter((v) => v.alt < PLAINE || !plaine);
  // Perpignan d'abord ; ailleurs, le Noël blanc le plus lointain.
  const ville = candidates.find((v) => v.nom === 'Perpignan') ?? [...(candidates.length ? candidates : villes)].sort((a, b) => (a.annee ?? 0) - (b.annee ?? 0) || a.debut - b.debut)[0];
  const record = base.flatMap((s) => s[6].map(([annee, cm]) => ({ nom: stationNoel(s).nom, dep: s[2], annee, cm }))).sort((a, b) => b.cm - a.cm)[0] ?? null;
  return { fin, n: brutes.length, plaine, dernier: part(fin), noel2010: part(2010), ville, record };
}

/** « 1962, 20 cm de neige » ou « aucun depuis au moins 1980 ». */
export const dernierEnClair = (s: Pick<StationNoel, 'annee' | 'cm' | 'debut'>) => (s.annee ? `${s.annee}, ${s.cm} cm de neige` : `aucun mesuré depuis ${s.debut}`);
const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
export const titreNoel = (b: BilanNoel) => typographieFr(`Le dernier Noël blanc\n${b.ville.annee ? `${b.ville.nom} : ${b.ville.annee}, ${b.ville.cm} cm` : `${b.ville.nom} : aucun depuis ${b.ville.debut}`}`);
export const sousNoel = 'Dernière année avec au moins 1 cm de neige au sol le 25 décembre';
export const sourceNoel = (fin: number) => typographieFr(`Source : Météo-France, neige au sol mesurée le 25 décembre, jusqu’à Noël ${fin}. Un point par station ; celles dont les mesures ont des trous douteux sont écartées.`);
export function casesNoel(b: BilanNoel): CasesClimat {
  const stations = b.plaine ? 'des stations de plaine' : 'des stations';
  return {
    annee: [
      { nom: `Blanc à Noël ${b.fin}`, valeur: b.dernier == null ? '–' : `${b.dernier} %`, detail: stations, ton: 'pluie' },
      { nom: 'Blanc à Noël 2010', valeur: b.noel2010 == null ? '–' : `${b.noel2010} %`, detail: stations, ton: 'vent' },
      { nom: b.ville.nom, valeur: b.ville.annee ? String(b.ville.annee) : 'aucun', detail: b.ville.annee ? `il y a ${b.fin + 1 - b.ville.annee} an${b.fin + 1 - b.ville.annee > 1 ? 's' : ''}` : `depuis ${b.ville.debut}`, ton: 'chaleur' },
      b.record ? { nom: b.plaine ? 'Record en plaine' : 'Record', valeur: `${b.record.cm} cm`, detail: `en ${b.record.annee}, ${DEPARTEMENTS_FR[b.record.dep] ?? b.record.nom}`, ton: 'gel' } : { nom: 'Noëls blancs', valeur: 'aucun', detail: 'mesuré', ton: 'gel' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanNoel) => [
  `${b.ville.nom} : ${dernierEnClair(b.ville)}.`,
  b.noel2010 != null ? `À Noël 2010, ${b.noel2010} % des stations${b.plaine ? ' de plaine' : ''} étaient blanches${b.dernier != null ? ` ; à Noël ${b.fin}, ${b.dernier} %` : ''}.` : '',
].filter(Boolean).join(' ');
export const texteNoel = (b: BilanNoel, lieu: string, villes: StationNoel[]) =>
  typographieFr([
    `Le dernier Noël blanc ${ou(lieu)}`, '', phrases(b), '',
    `Ville par ville : ${villes.map((v) => `${v.nom} ${v.annee ? `${v.annee} (${v.cm} cm)` : `aucun depuis ${v.debut}`}`).join(', ')}.`, '',
    `Noël blanc : au moins 1 cm de neige au sol mesuré le 25 décembre par Météo-France (mesures jusqu’à Noël ${b.fin}).`,
  ].join('\n'));

/** Studio Presse : sujet de saison, du 10 au 31 décembre. */
export function sujetNoel(jour: string, b: BilanNoel | null, lieu: string): Sujet[] {
  if (!b || !/-12-(1\d|2\d|3[01])$/.test(jour)) return [];
  return [{
    id: 'noel-blanc', note: jour.slice(8) >= '20' && jour.slice(8) <= '26' ? 66 : 48, rubrique: 'Noël', couleur: '#1c5fa8', carte: 'noel-blanc',
    titre: typographieFr(b.ville.annee ? `Le dernier Noël blanc ${aLieu(b.ville.nom)} : ${b.ville.annee}` : `Aucun Noël blanc mesuré ${aLieu(b.ville.nom)} depuis ${b.ville.debut}`),
    texte: typographieFr(`${phrases(b)} La carte donne l’année de chaque ville ${ou(lieu)}.`),
  }];
}

const pointNoel = (s: StationNoel, fin: number): PointAnnee => ({ nom: s.nom, lat: s.lat, lon: s.lon, alt: s.alt, couleur: couleurNoel(s.annee, fin), grand: s.annee ? String(s.annee) : 'aucun', petit: s.annee ? `${s.cm} cm` : `depuis ${s.debut}` });
export const carteNoel = (stations: StationNoel[], villes: StationNoel[], bilan: BilanNoel): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: stations.map((s) => pointNoel(s, bilan.fin)), villes: villes.map((s) => pointNoel(s, bilan.fin)), cases: casesNoel(bilan), legende: classesNoel(bilan.fin), pastille: 'NOËL BLANC', flocons: true,
});

/** Stations écrites sur la carte, dans l'ordre : Perpignan, les grandes villes (la station la plus proche, à moins de 25 km), puis les autres. */
export function villesNoel(stations: StationNoel[], reperes: readonly (readonly [string, number, number, string])[]): StationNoel[] {
  const d = (s: StationNoel, lat: number, lon: number) => Math.hypot((s.lat - lat) * 111, (s.lon - lon) * 77);
  const prises = new Set<StationNoel>();
  const ordre = [...reperes].sort((a, b) => Number(b[0] === 'Perpignan') - Number(a[0] === 'Perpignan'));
  const villes = ordre.flatMap(([nom, lat, lon, dep]) => {
    const s = stations.filter((x) => x.dep === dep && !prises.has(x) && x.alt < 700).reduce<StationNoel | null>((m, x) => (!m || d(x, lat, lon) < d(m, lat, lon) ? x : m), null);
    if (!s || d(s, lat, lon) > 25) return [];
    prises.add(s);
    return [{ ...s, nom, lat, lon }];
  });
  const autres = stations.filter((s) => !prises.has(s)).sort((a, b) => a.alt - b.alt);
  return [...villes, ...autres];
}
