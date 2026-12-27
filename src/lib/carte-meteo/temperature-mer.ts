import { typographieFr } from './affiche-textes';
import type { CarteAnnees } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';

/** Carte « Température de la mer » : analyse satellite quotidienne (NASA/JPL MUR, diffusée par la NOAA), lue au large de chaque plage. */
/** Nom, département, latitude, longitude ; les premières servent à la carte de France. */
export const PLAGES: readonly (readonly [string, string, number, number])[] = [
  ['Canet-en-Roussillon', '66', 42.7, 3.04], ['Nice', '06', 43.69, 7.28], ['Marseille', '13', 43.28, 5.35], ['Biarritz', '64', 43.49, -1.57], ['Arcachon', '33', 44.62, -1.27],
  ['La Rochelle', '17', 46.15, -1.22], ['Brest', '29', 48.34, -4.6], ['Saint-Malo', '35', 48.66, -2.04], ['Dunkerque', '59', 51.06, 2.37], ['Ajaccio', '2A', 41.9, 8.68],
  ['Cherbourg', '50', 49.67, -1.63], ['Le Havre', '76', 49.5, 0.06], ['La Baule', '44', 47.26, -2.4], ['Sète', '34', 43.39, 3.7], ['Bastia', '2B', 42.7, 9.47],
  ['Quiberon', '56', 47.47, -3.12], ['Les Sables-d’Olonne', '85', 46.48, -1.8], ['Hyères', '83', 43.06, 6.16], ['Dieppe', '76', 49.94, 1.07], ['Mimizan', '40', 44.21, -1.31],
  ['Boulogne-sur-Mer', '62', 50.74, 1.57], ['Perros-Guirec', '22', 48.83, -3.45], ['Calvi', '2B', 42.58, 8.76], ['Deauville', '14', 49.38, 0.06], ['Le Grau-du-Roi', '30', 43.52, 4.13],
  ['Gruissan', '11', 43.09, 3.12], ['Royan', '17', 45.61, -1.06], ['Banyuls-sur-Mer', '66', 42.485, 3.14], ['Argelès-sur-Mer', '66', 42.57, 3.05], ['Le Barcarès', '66', 42.79, 3.04],
  ['Leucate', '11', 42.92, 3.06], ['Le Cap d’Agde', '34', 43.27, 3.52], ['Saint-Tropez', '83', 43.28, 6.65], ['Cannes', '06', 43.54, 7.01], ['Porto-Vecchio', '2A', 41.6, 9.32],
  ['La Ciotat', '13', 43.17, 5.61], ['Les Saintes-Maries', '13', 43.45, 4.43], ['Fréjus', '83', 43.42, 6.75], ['Bonifacio', '2A', 41.38, 9.15], ['La Grande-Motte', '34', 43.55, 4.08],
  ['Lacanau', '33', 45, -1.21], ['Capbreton', '40', 43.65, -1.46], ['Saint-Jean-de-Luz', '64', 43.4, -1.68], ['Concarneau', '29', 47.86, -3.92], ['Roscoff', '29', 48.73, -3.98],
  ['Lorient', '56', 47.69, -3.36], ['Pornic', '44', 47.11, -2.12], ['Saint-Brieuc', '22', 48.58, -2.7], ['Granville', '50', 48.84, -1.62], ['Ouistreham', '14', 49.29, -0.25],
  ['Cayeux-sur-Mer', '80', 50.18, 1.48], ['Calais', '62', 50.97, 1.83], ['Collioure', '66', 42.53, 3.09], ['Cerbère', '66', 42.44, 3.18], ['Menton', '06', 43.77, 7.51],
];
export interface PointMer { nom: string; dep: string; lat: number; lon: number; /** Température de la mer (°C). */ t: number; /** Écart à la moyenne 2003-2014 du même jour (°C). */ ecart: number | null }
/** Grille en projection Web Mercator : un octet par point, 0 = sans valeur, sinon température × 6 + 20. */
export interface GrilleMer { largeur: number; hauteur: number; ouest: number; est: number; nord: number; sud: number; octets: string }
export interface MerDuJour { jour: string; jourEcart: string | null; points: PointMer[]; grille: GrilleMer }
export const versOctet = (t: number | null) => (t == null ? 0 : Math.max(1, Math.min(255, Math.round(t * 6 + 20))));
export const depuisOctet = (o: number) => (o ? (o - 20) / 6 : null);

const PALETTE: [number, [number, number, number]][] = [
  [4, [58, 42, 120]], [8, [38, 74, 164]], [11, [30, 115, 190]], [13.5, [22, 145, 178]], [16, [31, 146, 104]], [18.5, [124, 158, 38]], [21, [206, 158, 0]], [24, [226, 112, 24]], [27, [200, 42, 32]], [31, [120, 24, 84]],
];
export function rvbMer(t: number): [number, number, number] {
  const k = PALETTE.findIndex(([x]) => t <= x);
  if (k === 0) return PALETTE[0][1];
  if (k < 0) return PALETTE[PALETTE.length - 1][1];
  const [[a, ca], [b, cb]] = [PALETTE[k - 1], PALETTE[k]];
  return ca.map((c, i) => Math.round(c + ((cb[i] - c) * (t - a)) / (b - a))) as [number, number, number];
}
const couleurMer = (t: number) => `#${rvbMer(t).map((x) => x.toString(16).padStart(2, '0')).join('')}`;

const degres = (t: number) => `${(Math.round(t * 10) / 10 || 0).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}°C`.replace('-', '−');
const signe = (e: number) => {
  const v = Math.round(e * 10) / 10;
  return v ? `${v > 0 ? '+' : '−'}${Math.abs(v).toLocaleString('fr-FR')}°` : '=';
};
const MEDITERRANEE = new Set(['66', '11', '34', '30', '13', '83', '06', '2A', '2B']);
const moyenne = (l: number[]) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);
export interface BilanMer { ville: PointMer; chaude: PointMer; froide: PointMer; ecart: number | null; mediterranee: number | null; ouest: number | null }
/** `points` : les plages de la zone ; `extremesMer` place en premier celles que l'affiche cite. */
export function bilanMer(points: PointMer[]): BilanMer | null {
  if (!points.length) return null;
  const ecarts = points.flatMap((p) => (p.ecart == null ? [] : [p.ecart]));
  return {
    ville: points[0], chaude: points.reduce((m, p) => (p.t > m.t ? p : m)), froide: points.reduce((m, p) => (p.t < m.t ? p : m)),
    ecart: ecarts.length >= points.length / 2 ? moyenne(ecarts) : null,
    mediterranee: moyenne(points.filter((p) => MEDITERRANEE.has(p.dep)).map((p) => p.t)), ouest: moyenne(points.filter((p) => !MEDITERRANEE.has(p.dep)).map((p) => p.t)),
  };
}
/** Carte de France : les plages éloignées d'abord, pour ne pas écrire deux voisines avant une autre côte. */
export function plagesEspacees(points: PointMer[]): PointMer[] {
  const loin: PointMer[] = [];
  for (const p of points) if (loin.every((o) => Math.hypot(o.lat - p.lat, (o.lon - p.lon) * 0.7) > 0.45)) loin.push(p);
  return [...loin, ...points.filter((p) => !loin.includes(p))];
}
/** Région ou département : la carte se resserre sur ses plages, avec la mer autour ; [sud, nord, ouest, est]. */
export function cadreDesPlages(points: PointMer[]): [number, number, number, number] {
  const [la, lo] = [points.map((p) => p.lat), points.map((p) => p.lon)];
  const m = Math.max(0.2, (Math.max(...la) - Math.min(...la)) * 0.15);
  return [Math.min(...la) - m, Math.max(...la) + m, Math.min(...lo) - m * 1.4, Math.max(...lo) + m * 1.4];
}
export const extremesMer = (points: PointMer[], b: BilanMer): PointMer[] => [...new Set([b.ville, b.chaude, b.froide, ...points])];
const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
/** « à Nice », « au Barcarès », « aux Sables-d’Olonne ». */
export const aVille = (nom: string) => (nom.startsWith('Le ') ? `au ${nom.slice(3)}` : nom.startsWith('Les ') ? `aux ${nom.slice(4)}` : `à ${nom}`);
export const titreMer = (b: BilanMer) =>
  typographieFr(`Quelle est la température de la mer ?\n${b.chaude === b.froide ? `${degres(b.ville.t)} ${aVille(b.ville.nom)}` : `${degres(b.chaude.t)} ${aVille(b.chaude.nom)}, ${degres(b.froide.t)} ${aVille(b.froide.nom)}`}`);
export const sousMer = (m: MerDuJour, lieu: string) => typographieFr(`${joursEnClair([m.jour])}, au large des plages, ${ou(lieu)}`);
export const sourceMer = (m: MerDuJour) =>
  typographieFr(`Analyse satellite et bouées NASA/JPL MUR, diffusée par la NOAA.${m.jourEcart ? ' Écart à la moyenne 2003-2014, valeur provisoire.' : ''} Au bord, l’eau peut différer d’un à deux degrés.`);
export function casesMer(b: BilanMer): CasesClimat {
  return {
    annee: [
      { nom: b.ville.nom, valeur: degres(b.ville.t), detail: b.ville.ecart == null ? 'au large' : Math.abs(b.ville.ecart) < 0.05 ? 'dans la moyenne' : `${signe(b.ville.ecart)}C / moyenne`, ton: 'pluie' },
      { nom: 'La plus chaude', valeur: degres(b.chaude.t), detail: b.chaude.nom, ton: 'chaleur' },
      { nom: 'La plus froide', valeur: degres(b.froide.t), detail: b.froide.nom, ton: 'gel' },
      b.ecart != null ? { nom: 'Écart à la moyenne', valeur: Math.abs(b.ecart) < 0.05 ? '0°C' : `${signe(b.ecart)}C`, detail: 'sur toutes les plages', ton: 'temperature' } : { nom: 'Moyenne', valeur: degres((b.chaude.t + b.froide.t) / 2), detail: 'entre les deux', ton: 'temperature' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanMer) => [
  b.chaude === b.froide ? `La mer est à ${degres(b.ville.t)} ${aVille(b.ville.nom)}.` : `La mer va de ${degres(b.froide.t)} ${aVille(b.froide.nom)} à ${degres(b.chaude.t)} ${aVille(b.chaude.nom)}.`,
  b.mediterranee != null && b.ouest != null ? `En moyenne, ${degres(b.mediterranee)} en Méditerranée et ${degres(b.ouest)} sur l’Atlantique, la Manche et la mer du Nord.` : '',
  b.ecart == null ? '' : Math.abs(b.ecart) < 0.25 ? 'C’est proche de la moyenne 2003-2014 pour la date.' : `C’est ${degres(Math.abs(b.ecart))} ${b.ecart > 0 ? 'de plus' : 'de moins'} que la moyenne 2003-2014 pour la date.`,
].filter(Boolean).join(' ');
export const texteMer = (m: MerDuJour, b: BilanMer, lieu: string, points: PointMer[]) =>
  typographieFr([
    '🌊 Quelle est la température de la mer ?', `${joursEnClair([m.jour])}, ${ou(lieu)}`, '', phrases(b), '',
    `Plage par plage : ${points.map((p) => `${p.nom} ${degres(p.t)}`).join(', ')}.`, '',
    'Ces températures sont celles de la surface, au large. Près du bord, l’eau peut être plus froide ou plus chaude d’un à deux degrés, surtout après un coup de vent.', '',
    'Analyse satellite et bouées : NASA/JPL MUR, diffusée par la NOAA.',
  ].join('\n'));
export function sujetMer(m: MerDuJour, b: BilanMer | null, lieu: string): Sujet[] {
  if (!b) return [];
  const e = b.ecart ?? 0;
  return [{
    id: 'temperature-mer', note: Math.round(42 + Math.min(26, Math.abs(e) * 14)), rubrique: 'Mer', couleur: '#1e73be', carte: 'temperature-mer',
    titre: typographieFr(Math.abs(e) >= 0.5 ? `La mer ${ou(lieu)} : ${degres(Math.abs(e))} de ${e > 0 ? 'plus' : 'moins'} que la moyenne` : `Température de la mer : ${degres(b.ville.t)} ${aVille(b.ville.nom)}`),
    texte: typographieFr(`${joursEnClair([m.jour])}. ${phrases(b)}`),
  }];
}
export function carteMer(points: PointMer[], b: BilanMer): Omit<CarteAnnees, 'nbVilles' | 'fond' | 'mer'> {
  const l = points.map((p) => p.t);
  const [bas, haut] = [Math.floor(Math.min(...l)) - 1, Math.ceil(Math.max(...l)) + 1];
  // Six repères de couleur, d'un ou plusieurs degrés en plus à chaque fois.
  const pas = Math.max(1, Math.ceil((haut - bas) / 5));
  return {
    points: [], cases: casesMer(b), pastille: 'TEMPÉRATURE DE LA MER',
    villes: points.map((p) => ({ nom: p.nom, lat: p.lat, lon: p.lon, alt: 0, aGauche: p.dep === '66', couleur: couleurMer(p.t), grand: degres(p.t), petit: p.ecart == null ? '' : signe(p.ecart) })),
    legende: Array.from({ length: 6 }, (_, i) => ({ nom: `${bas + i * pas}°C`, couleur: couleurMer(bas + i * pas) })),
  };
}
