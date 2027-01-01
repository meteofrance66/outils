import { typographieFr } from './affiche-textes';
import type { CasesClimat } from './fiche-climat';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';

/**
 * Carte « Gris ou soleil ? » : part de soleil prévue par ARPEGE du lever au coucher, température la plus haute de la journée et pression.
 * Elle va avec l'affiche qui explique pourquoi il fait gris sous un anticyclone.
 */
export interface PointCiel {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  /** Altitude du point de calcul du modèle (m). */
  alt: number;
  /** Vraie altitude de la commune (m), pour l'écrire sur la carte. */
  altVille?: number;
  /** Le modèle calcule trop haut ou trop bas : seul le ciel est écrit, pas la température. */
  cielSeul?: boolean;
  hab: number;
  /** Part de la journée avec du soleil (0 à 1). */
  part: number;
  /** Température la plus haute de la journée (°C). */
  tx: number;
  /** Pluie entre 8 h et 18 h (mm). */
  pluie: number;
}
export interface CielPrevu { jour: string; jours: string[]; passage: string; modele: string; points: PointCiel[] }

export type Ciel = 'gris' | 'pluie' | 'eclaircies' | 'soleil';
const GRIS_MAX = 0.25;
const SOLEIL_MIN = 0.6;
/** Pression (hPa) à partir de laquelle on parle d'anticyclone. */
export const ANTICYCLONE_MIN = 1020;
const ALT_MONTAGNE = 1000;

export const cielDe = (p: Pick<PointCiel, 'part' | 'pluie'>): Ciel => (p.pluie >= 1 ? 'pluie' : p.part < GRIS_MAX ? 'gris' : p.part < SOLEIL_MIN ? 'eclaircies' : 'soleil');

export interface BilanCiel {
  n: number;
  /** Parts du territoire (%), un point par carré d'environ 10 km. */
  gris: number;
  soleil: number;
  pluie: number;
  /** Part de la montagne au soleil (%) ; nulle s'il y en a trop peu dans la zone. */
  montagne: number | null;
  tx: number;
  pression: number | null;
  anticyclone: boolean;
}
export function bilanCiel(points: PointCiel[], pression: number | null): BilanCiel | null {
  const n = points.length;
  if (!n) return null;
  const pour = (l: PointCiel[], f: (p: PointCiel) => boolean) => Math.round((100 * l.filter(f).length) / l.length);
  const hauts = points.filter((p) => p.alt >= ALT_MONTAGNE);
  return {
    n, gris: pour(points, (p) => p.part < GRIS_MAX), soleil: pour(points, (p) => p.part >= SOLEIL_MIN), pluie: pour(points, (p) => p.pluie >= 1),
    montagne: hauts.length >= 5 ? pour(hauts, (p) => p.part >= SOLEIL_MIN) : null,
    tx: Math.round(points.reduce((t, p) => t + p.tx, 0) / n), pression, anticyclone: pression != null && pression >= ANTICYCLONE_MIN,
  };
}

/** « de la France », ou « du territoire » pour une région ou un département. */
const surQuoi = (lieu: string) => (lieu === 'en France' ? 'de la France' : 'du territoire');
export const titreCiel = (b: BilanCiel, lieu: string) => typographieFr(`${b.anticyclone ? 'Anticyclone : gris ou soleil ?' : 'Gris ou soleil ?'}\n${b.gris >= b.soleil ? `Gris sur ${b.gris}` : `Soleil sur ${b.soleil}`} % ${surQuoi(lieu)}`);
const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
export const sousCiel = (jour: string, lieu: string) => `${joursEnClair([jour])} ${ou(lieu)} : ciel et température`;
export const sourceCiel = (c: CielPrevu, pression: boolean) => {
  const p = new Date(c.passage.split('|')[0]);
  const quand = Number.isNaN(p.getTime()) ? '' : `, calcul du ${p.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ')}`;
  return typographieFr(`Prévision Météo-France (${c.modele}${quand}). Estimation d’après les nuages prévus : gris, moins d’un quart de la journée au soleil.${pression ? ' Lignes : pression en hPa.' : ''}`);
};
export function casesCiel(b: BilanCiel, lieu: string): CasesClimat {
  return {
    annee: [
      { nom: 'Ciel gris', valeur: `${b.gris} %`, detail: surQuoi(lieu), ton: 'vent' },
      { nom: 'Soleil', valeur: `${b.soleil} %`, detail: surQuoi(lieu), ton: 'soleil' },
      b.montagne != null ? { nom: 'Soleil en montagne', valeur: `${b.montagne} %`, detail: 'au-dessus de 1000 m', ton: 'chaleur' } : { nom: 'Température', valeur: `${b.tx}°C`, detail: 'l’après-midi, en moyenne', ton: 'chaleur' },
      b.pression != null ? { nom: 'Pression', valeur: `${b.pression} hPa`, detail: b.anticyclone ? 'anticyclone' : 'pas d’anticyclone', ton: 'pluie' } : { nom: 'Pluie', valeur: `${b.pluie} %`, detail: surQuoi(lieu), ton: 'pluie' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanCiel, lieu: string) => [
  `Ciel gris sur ${b.gris} % ${surQuoi(lieu)}, soleil sur ${b.soleil} %.`,
  b.montagne != null ? `Au-dessus de 1000 m, ${b.montagne} % de la montagne est au soleil.` : '',
  b.pression != null ? `Pression : ${b.pression} hPa${b.anticyclone ? ', un anticyclone' : ''}.` : '',
].filter(Boolean).join(' ');
export const texteCiel = (jour: string, lieu: string, b: BilanCiel, villes: PointCiel[]) =>
  typographieFr([
    `${b.anticyclone ? 'Anticyclone : gris ou soleil' : 'Gris ou soleil'} ${ou(lieu)} ? ${joursEnClair([jour])}`, '', phrases(b, lieu),
    ...(villes.length ? ['', `Prévision par ville : ${villes.map((v) => `${v.nom} ${NOMS_CIEL[cielDe(v)]}${v.cielSeul ? '' : ` ${Math.round(v.tx)}°C`}`).join(', ')}.`] : []),
    ...(b.anticyclone && b.gris >= 15 ? ['', 'Pourquoi ce gris ? L’air doux d’altitude fait couvercle : l’humidité reste coincée dans l’air froid, près du sol.'] : []),
    '', 'Prévision Météo-France (ARPEGE).',
  ].join('\n'));
export const NOMS_CIEL: Record<Ciel, string> = { gris: 'gris', pluie: 'pluie', eclaircies: 'éclaircies', soleil: 'soleil' };

/** Studio Presse : sujet du jour quand un anticyclone laisse une bonne partie de la zone dans le gris. */
export function sujetCiel(jour: string, b: BilanCiel | null, lieu: string): Sujet[] {
  if (!b || !b.anticyclone || b.gris < 25) return [];
  return [{
    id: 'ciel-gris', note: Math.round(Math.min(76, 44 + b.gris * 0.35)), rubrique: 'Ciel', couleur: '#5b6472', carte: 'ciel-gris',
    titre: typographieFr(`Sous l’anticyclone, du gris sur ${b.gris} % ${lieu === 'en France' ? 'de la France' : `du territoire ${ou(lieu)}`}`),
    texte: typographieFr(`${joursEnClair([jour])}. ${phrases(b, lieu)} L’affiche « Pourquoi fait-il gris sous un anticyclone ? » explique ce temps.`),
  }];
}

/** Au-delà de cet écart (m) entre la commune et le point de calcul, la température prévue ne vaut pas pour la commune : seul le ciel est écrit, s'il reste de la place. */
const ECART_ALT = 300;
/** Villes écrites sur la carte, dans l'ordre : Perpignan, puis les repères, quelques lieux de montagne, puis les communes les plus peuplées. */
export function villesCiel<T extends Pick<PointCiel, 'nom' | 'dep' | 'lat' | 'lon' | 'alt' | 'hab'>>(tous: T[], reperes: readonly (readonly [string, number, number, string])[], altitudes: ReadonlyMap<string, number>): (T & Pick<PointCiel, 'altVille' | 'cielSeul'>)[] {
  type P = T & Pick<PointCiel, 'altVille' | 'cielSeul'>;
  const connus = tous.flatMap((p): P[] => {
    const altVille = altitudes.get(`${p.dep}|${p.nom}`);
    return altVille == null ? [] : [{ ...p, altVille, cielSeul: Math.abs(altVille - p.alt) > ECART_ALT }];
  });
  const points = connus.filter((p) => !p.cielSeul);
  const parDep = new Map<string, P[]>();
  for (const p of points) (parDep.get(p.dep) ?? parDep.set(p.dep, []).get(p.dep)!).push(p);
  const d2 = (p: Pick<PointCiel, 'lat' | 'lon'>, lat: number, lon: number) => (p.lat - lat) ** 2 + ((p.lon - lon) * 0.7) ** 2;
  const villes = [...reperes].sort((a, b) => Number(b[0] === 'Perpignan') - Number(a[0] === 'Perpignan')).flatMap(([nom, lat, lon, dep]) => {
    // Une voisine ne prête ses valeurs qu'à altitude proche (Orcines, 831 m, n'est pas Clermont-Ferrand).
    const altitude = altitudes.get(`${dep}|${nom}`);
    const p = (parDep.get(dep) ?? []).filter((x) => altitude == null || Math.abs(x.altVille! - altitude) <= 150).reduce<P | null>((m, x) => (!m || d2(x, lat, lon) < d2(m, lat, lon) ? x : m), null);
    return p && d2(p, lat, lon) < 0.012 ? [{ ...p, nom, lat, lon }] : [];
  });
  const peuples = [...points].sort((a, b) => b.hab - a.hab);
  const monts: P[] = [];
  for (const p of peuples) if (p.altVille! >= 900 && p.nom.length <= 16 && monts.length < 4 && monts.every((m) => d2(m, p.lat, p.lon) > 0.8)) monts.push(p);
  // La Corse n'a pas de repère dont le relief suive celui du modèle : sa commune la plus peuplée parmi les autres.
  const corse = peuples.filter((p) => p.dep === '2A' || p.dep === '2B').slice(0, 1);
  const vus = new Set<string>();
  return [...villes.slice(0, 5), ...corse, ...monts, ...villes.slice(5), ...peuples, ...connus.filter((p) => p.cielSeul).sort((a, b) => b.hab - a.hab)].filter((p) => {
    const k = `${p.dep}${p.nom.toLowerCase()}`;
    return !vus.has(k) && !!vus.add(k);
  });
}
