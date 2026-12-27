import { typographieFr } from './affiche-textes';
import type { CarteAnnees } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { joursEntre } from './pluie-totale';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';
import { aVille } from './temperature-mer';

/** Carte « Combien de neige dans les stations de ski ? » : hauteur mesurée par les observateurs (réseau nivo-météorologique de Météo-France). Calcul : scripts/neige-stations. */
/** Nom, département, latitude, longitude, altitude, neige au sol (cm), jour du relevé, neige fraîche en 24 h (cm), moyenne à la même date, même date un an avant, évolution en une semaine. */
export type PosteBrut = [string, string, number, number, number, number, string, number | null, number | null, number | null, number | null];
export interface FichierStations { maj: string; jour: string; moyenne: [number, number]; postes: PosteBrut[]; ecartes: [string, string, number][]; attente: [string, string, number][] }
export interface PosteNeige { nom: string; dep: string; lat: number; lon: number; alt: number; cm: number; jour: string; fraiche: number | null; moyenne: number | null; avant: number | null; semaine: number | null }
export const posteNeige = ([nom, dep, lat, lon, alt, cm, jour, fraiche, moyenne, avant, semaine]: PosteBrut): PosteNeige => ({ nom, dep, lat, lon, alt, cm, jour, fraiche, moyenne, avant, semaine });

/** Massifs proposés. */
export const MASSIFS = [
  { id: 'pyrenees', nom: 'Pyrénées', deps: ['66', '09', '11', '31', '65', '64'], ou: 'dans les Pyrénées' },
  { id: 'catalanes', nom: 'Pyrénées-Orientales et Ariège', deps: ['66', '09', '11'], ou: 'des Pyrénées-Orientales à l’Ariège' },
  { id: 'savoie', nom: 'Savoie et Haute-Savoie', deps: ['73', '74'], ou: 'en Savoie et Haute-Savoie' },
  { id: 'isere', nom: 'Isère', deps: ['38'], ou: 'en Isère' },
  { id: 'alpes-sud', nom: 'Alpes du Sud', deps: ['04', '05', '06'], ou: 'dans les Alpes du Sud' },
  { id: 'alpes', nom: 'Toutes les Alpes', deps: ['73', '74', '38', '04', '05', '06'], ou: 'dans les Alpes' },
] as const;
export type MassifNeige = (typeof MASSIFS)[number];
export type ModeNeige = 'hauteur' | 'habitude';

export const CLASSES_HAUTEUR = [
  { min: 0, nom: 'moins de 20 cm', couleur: '#6b7280' },
  { min: 20, nom: '20 à 49 cm', couleur: '#2f8fce' },
  { min: 50, nom: '50 à 99 cm', couleur: '#1c4f9c' },
  { min: 100, nom: '1 m à 1,49 m', couleur: '#6b3fa0' },
  { min: 150, nom: '1,50 m ou plus', couleur: '#b0186c' },
];
export const CLASSES_HABITUDE = [
  { nom: 'beaucoup moins', couleur: '#a63c06' },
  { nom: 'moins', couleur: '#cf7a14' },
  { nom: 'comme d’habitude', couleur: '#3d7d4c' },
  { nom: 'plus', couleur: '#2f8fce' },
  { nom: 'beaucoup plus', couleur: '#1c4f9c' },
  { nom: 'pas assez de recul', couleur: '#6b7280' },
];
/** Rang dans CLASSES_HABITUDE : à 5 cm ou 15 % près, c'est comme d'habitude ; « beaucoup », dès la moitié en plus ou en moins. */
export function rangHabitude(p: Pick<PosteNeige, 'cm' | 'moyenne'>): number {
  if (p.moyenne == null) return 5;
  const e = p.cm - p.moyenne;
  if (Math.abs(e) <= Math.max(5, p.moyenne * 0.15)) return 2;
  const fort = Math.abs(e) >= p.moyenne * 0.5;
  return e < 0 ? (fort ? 0 : 1) : fort ? 4 : 3;
}
const couleurHauteur = (cm: number) => CLASSES_HAUTEUR.reduce((m, c) => (cm >= c.min ? c : m)).couleur;
/** « 45 cm », « 1,12 m ». */
export const epaisseur = (cm: number) => (cm < 100 ? `${cm} cm` : `${(cm / 100).toLocaleString('fr-FR', { minimumFractionDigits: cm % 100 ? 2 : 0 })} m`);
const jourCourt = (iso: string) => `le ${Number(iso.slice(8))}/${iso.slice(5, 7)}`;

export interface BilanStations {
  jour: string;
  n: number;
  haut: PosteNeige;
  bas: PosteNeige;
  /** Stations comparables à leur moyenne : plus, comme, moins que d'habitude. */
  compares: number;
  plus: number;
  comme: number;
  moins: number;
  /** Même station il y a un an : plus de neige cette année. */
  plusQueAvant: number;
  comparesAvant: number;
  fraiche: PosteNeige | null;
}
export function bilanStations(postes: PosteNeige[], jour: string): BilanStations | null {
  if (!postes.length) return null;
  const rangs = postes.map(rangHabitude);
  const avant = postes.filter((p) => p.avant != null);
  const fraiche = postes.filter((p) => p.jour === jour && (p.fraiche ?? 0) > 0).sort((a, b) => b.fraiche! - a.fraiche!)[0] ?? null;
  return {
    jour, n: postes.length,
    haut: postes.reduce((m, p) => (p.cm > m.cm ? p : m)), bas: postes.reduce((m, p) => (p.cm < m.cm ? p : m)),
    compares: rangs.filter((r) => r < 5).length, plus: rangs.filter((r) => r === 3 || r === 4).length, comme: rangs.filter((r) => r === 2).length, moins: rangs.filter((r) => r < 2).length,
    plusQueAvant: avant.filter((p) => p.cm > p.avant! + 5).length, comparesAvant: avant.length, fraiche,
  };
}
/** Étiquettes : le plus enneigé, les stations catalanes, le moins enneigé, puis du plus au moins enneigé. */
export const stationsDevant = (postes: PosteNeige[], b: BilanStations) => [...new Set([b.haut, ...postes.filter((p) => p.dep === '66'), b.bas, ...[...postes].sort((x, y) => y.cm - x.cm)])];
export function cadreStations(postes: PosteNeige[]): [number, number, number, number] {
  const [la, lo] = [postes.map((p) => p.lat), postes.map((p) => p.lon)];
  const m = Math.max(0.12, (Math.max(...la) - Math.min(...la)) * 0.07, (Math.max(...lo) - Math.min(...lo)) * 0.05);
  return [Math.min(...la) - m, Math.max(...la) + m, Math.min(...lo) - m * 1.4, Math.max(...lo) + m * 1.4];
}

const verdict = (b: BilanStations) => (b.compares < 3 ? null : b.plus * 2 > b.compares ? `Plus que d’habitude dans ${b.plus} stations sur ${b.compares}` : b.moins * 2 > b.compares ? `Moins que d’habitude dans ${b.moins} stations sur ${b.compares}` : b.comme * 2 > b.compares ? `Comme d’habitude dans ${b.comme} stations sur ${b.compares}` : `Plus que d’habitude dans ${b.plus}, moins dans ${b.moins}`);
export const titreStations = (b: BilanStations, mode: ModeNeige) =>
  typographieFr(mode === 'habitude' && verdict(b) ? `Y a-t-il assez de neige dans les stations ?\n${verdict(b)}` : `Combien de neige dans les stations ?\n${b.n > 1 ? 'Jusqu’à ' : ''}${epaisseur(b.haut.cm)} ${aVille(b.haut.nom)}`);
export const sousStations = (b: BilanStations, m: MassifNeige, mode: ModeNeige) => typographieFr(`Mesures du ${joursEnClair([b.jour]).toLowerCase()}, ${m.ou}${mode === 'habitude' ? ', comparées aux 15 derniers hivers' : ''}`);
export const sourceStations = (f: Pick<FichierStations, 'moyenne'>) => typographieFr(`Source : Météo-France, relevés des observateurs des stations. Moyenne : même date, hivers ${f.moyenne[0]} à ${f.moyenne[1]}. Mesure en un seul point : l’épaisseur sur les pistes peut être différente.`);
export function casesStations(b: BilanStations): CasesClimat {
  return {
    annee: [
      { nom: 'Le plus de neige', valeur: epaisseur(b.haut.cm), detail: `${b.haut.nom}, ${b.haut.alt} m`, ton: 'pluie' as const },
      { nom: 'Le moins de neige', valeur: epaisseur(b.bas.cm), detail: `${b.bas.nom}, ${b.bas.alt} m`, ton: 'gel' as const },
      { nom: 'Plus que d’habitude', valeur: b.compares ? String(b.plus) : '–', detail: b.compares ? `station${b.plus > 1 ? 's' : ''} sur ${b.compares}` : 'pas assez de recul', ton: 'temperature' as const },
      { nom: 'Neige fraîche', valeur: b.fraiche ? `${b.fraiche.fraiche} cm` : 'aucune', detail: b.fraiche ? `${b.fraiche.nom}, en 24 h` : 'en 24 h', ton: 'vent' as const },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanStations) => [
  b.n > 1 ? `L’épaisseur de neige va de ${epaisseur(b.bas.cm)} ${aVille(b.bas.nom)} (${b.bas.alt} m) à ${epaisseur(b.haut.cm)} ${aVille(b.haut.nom)} (${b.haut.alt} m).` : `Il y a ${epaisseur(b.haut.cm)} de neige ${aVille(b.haut.nom)} (${b.haut.alt} m).`,
  b.compares >= 3 ? `Par rapport aux 15 derniers hivers à la même date : ${b.plus} station${b.plus > 1 ? 's' : ''} sur ${b.compares} avec plus de neige que d’habitude, ${b.comme} comme d’habitude, ${b.moins} avec moins.` : '',
  b.comparesAvant >= 3 ? `L’an dernier à la même date, ${b.plusQueAvant} station${b.plusQueAvant > 1 ? 's' : ''} sur ${b.comparesAvant} en avai${b.plusQueAvant > 1 ? 'en' : ''}t moins.` : '',
  b.fraiche && b.fraiche.fraiche! >= 5 ? `Il est tombé jusqu’à ${b.fraiche.fraiche} cm de neige fraîche en 24 h ${aVille(b.fraiche.nom)}.` : '',
].filter(Boolean).join(' ');
export const texteStations = (b: BilanStations, m: MassifNeige, postes: PosteNeige[]) =>
  typographieFr([
    '⛷️ Combien de neige dans les stations de ski ?', `Mesures du ${joursEnClair([b.jour]).toLowerCase()}, ${m.ou}`, '', phrases(b), '',
    `Station par station : ${[...postes].sort((x, y) => y.cm - x.cm).map((p) => `${p.nom} (${p.alt} m) ${epaisseur(p.cm)}`).join(', ')}.`, '',
    'Source : Météo-France, relevés des observateurs des stations. La mesure est faite en un seul point : ce n’est pas le bulletin officiel de la station, et l’épaisseur sur les pistes peut être différente.',
  ].join('\n'));
/** Stations du massif qui mesuraient l'hiver dernier et n'ont encore rien envoyé cet hiver. */
export const stationsMuettes = (f: FichierStations, m: MassifNeige) => {
  const vues = new Set([...f.postes, ...f.ecartes].map((p) => p[0]));
  const dedans = (l: [string, string, number][]) => [...new Set(l.filter((p) => (m.deps as readonly string[]).includes(p[1])).map((p) => p[0]))];
  return { attente: dedans(f.attente).filter((n) => !vues.has(n)), ecartes: dedans(f.ecartes) };
};

/** Studio Presse : de décembre à avril, plus haut quand il vient de beaucoup neiger. */
export function sujetStations(jour: string, f: FichierStations | null, dans: (dep: string) => boolean): Sujet[] {
  if (!f || joursEntre(f.jour, jour) > 3 || !['12', '01', '02', '03', '04'].includes(jour.slice(5, 7))) return [];
  const postes = f.postes.map(posteNeige).filter((p) => dans(p.dep));
  const b = bilanStations(postes, f.jour);
  if (!b) return [];
  const neige = postes.filter((p) => p.jour === f.jour && (p.fraiche ?? 0) >= 20).length;
  return [{
    id: 'neige-stations', note: neige >= 2 ? 72 : 52, rubrique: 'Neige', couleur: '#1c4f9c', carte: 'neige-stations',
    titre: typographieFr(`Neige dans les stations : ${b.n > 1 ? 'jusqu’à ' : ''}${epaisseur(b.haut.cm)} ${aVille(b.haut.nom)}`),
    texte: typographieFr(`Mesures du ${joursEnClair([b.jour]).toLowerCase()}. ${phrases(b)}`),
  }];
}
export const carteStations = (postes: PosteNeige[], b: BilanStations, mode: ModeNeige): Omit<CarteAnnees, 'nbVilles' | 'fond'> => {
  const point = (p: PosteNeige) => ({
    nom: p.nom, lat: p.lat, lon: p.lon, alt: p.alt, couleur: mode === 'habitude' ? CLASSES_HABITUDE[rangHabitude(p)].couleur : couleurHauteur(p.cm),
    grand: epaisseur(p.cm), petit: p.jour !== b.jour ? jourCourt(p.jour) : mode === 'habitude' && p.moyenne != null ? `moy. ${p.moyenne}` : '',
  });
  return { points: postes.map(point), villes: stationsDevant(postes, b).map(point), cases: casesStations(b), pastille: 'NEIGE MESURÉE', flocons: true, relies: true, legende: (mode === 'habitude' ? CLASSES_HABITUDE : CLASSES_HAUTEUR).map(({ nom, couleur }) => ({ nom, couleur })) };
};
