import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';
import { hauteurSoleil, type HeurePrevue } from './verglas';

/**
 * Carte « Gelée blanche : faudra-t-il gratter le pare-brise ? » d'après les prévisions horaires de Météo-France (AROME, puis ARPEGE).
 * Estimation : la nuit, par ciel clair et vent faible, un pare-brise est jusqu'à 4°C plus froid que l'air (écart observé entre l'abri et le ras
 * du sol, novembre à mars 2025-2026, stations des départements 66, 51, 63, 31 et 67). S'il gèle et que l'air est assez humide, le givre s'y dépose.
 * Garde-fou, d'après la gelée blanche notée par 14 stations de Météo-France en 2025-2026 (3 244 matins) : jamais au-dessus de 2°C sous abri, 3 % des
 * matins entre 1 et 2°C, 16 % entre 0 et 1°C, plus d'un sur deux sous −2°C.
 */
export type NiveauGivre = 0 | 1 | 2 | 3;
export interface PointGivre {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number;
  altVille?: number;
  /** Le modèle calcule trop haut ou trop bas pour la commune. */
  cielSeul?: boolean;
  hab: number;
  givre: NiveauGivre;
  /** Température la plus basse de l'air de 18 h à 9 h (°C). */
  mini: number;
}
/** `jour` : le matin (la nuit commence la veille à 18 h). */
export interface GivrePrevu { jour: string; jours: string[]; passage: string; modele: string; points: PointGivre[] }

const ECART_SOL = 4;
const entre = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Pression de vapeur (hPa) au-dessus de l'eau, et au-dessus de la glace. */
const vapeur = (t: number) => 6.112 * Math.exp((17.62 * t) / (243.12 + t));
const vapeurGlace = (t: number) => 6.112 * Math.exp((22.46 * t) / (272.62 + t));
export function vitre(h: HeurePrevue, lat: number, lon: number): number | null {
  if (h.temp == null) return null;
  const ciel = 1 - entre(Math.max(h.nuagesBas ?? 50, (h.nuagesHauts ?? 0) * 0.4), 0, 100) / 100;
  const calme = entre(1 - ((h.vent ?? 10) - 5) / 20, 0.1, 1);
  const soleil = hauteurSoleil(h.t, lat, lon);
  return h.temp + (soleil < 3 ? -ECART_SOL * ciel * calme : entre((soleil - 3) / 10, 0, 1) * 5 * ciel);
}
/** Givre déposé pendant la nuit et encore là entre 6 h et 9 h (`matin` : instant de 6 h) ; nul s'il manque des heures. */
export function givreNuit(heures: HeurePrevue[], lat: number, lon: number, matin: number): { givre: NiveauGivre; mini: number } | null {
  let depot = 0;
  let reste = 0;
  let n = 0;
  let mini = Infinity;
  let v: number | null = null;
  for (const h of heures) {
    const visee = vitre(h, lat, lon);
    if (visee == null || h.rosee == null) continue;
    n++;
    v = v == null ? visee : v + (visee - v) * 0.7;
    mini = Math.min(mini, h.temp!);
    // Au-dessus de 0°C, le givre fond ; dessous, l'humidité de l'air se dépose si la vitre est plus froide que le point de rosée.
    if (v > 0) depot = 0;
    else depot += Math.max(0, vapeur(h.rosee) - vapeurGlace(v));
    if (h.t >= matin) reste = Math.max(reste, depot);
  }
  if (n < 12) return null;
  const givre = reste < 1 ? 0 : reste < 4 ? 1 : reste < 10 ? 2 : 3;
  const plafond = mini >= 2 ? 0 : mini >= 1 ? 1 : mini >= -3 ? 2 : 3;
  return { givre: Math.min(givre, plafond) as NiveauGivre, mini };
}

export const CLASSES_GIVRE = [
  { nom: 'rien à gratter', couleur: '#6fa85c' },
  { nom: 'un peu de givre', couleur: '#5fb6d9' },
  { nom: 'à gratter', couleur: '#1f6fd0' },
  { nom: 'givre épais', couleur: '#7c3aed' },
];
const NOMS = ['rien à gratter', 'un peu de givre', 'pare-brise à gratter', 'givre épais'];
export const nomGivre = (p: Pick<PointGivre, 'givre'>) => NOMS[p.givre];
const degres = (t: number) => `${Math.round(t) || 0}°C`.replace('-', '−');

export interface BilanGivre { n: number; gratter: number; epais: number; leger: number; froid: PointGivre; ville: PointGivre }
export function bilanGivre(points: PointGivre[], villes: PointGivre[]): BilanGivre | null {
  if (!points.length || !villes.length) return null;
  const part = (f: (p: PointGivre) => boolean) => Math.round((100 * points.filter(f).length) / points.length);
  const sures = villes.filter((v) => !v.cielSeul);
  return {
    n: points.length, gratter: part((p) => p.givre >= 2), epais: part((p) => p.givre === 3), leger: part((p) => p.givre === 1),
    froid: (sures.length ? sures : villes).reduce((m, p) => (p.mini < m.mini ? p : m)), ville: villes.find((v) => v.nom === 'Perpignan') ?? villes[0],
  };
}

const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
const surQuoi = (lieu: string) => (lieu === 'en France' ? 'de la France' : 'du territoire');
export const titreGivre = (b: BilanGivre, lieu: string) =>
  typographieFr(`Gelée blanche : faut-il gratter ?\n${b.gratter >= 1 && b.gratter < 5 ? `Oui, mais sur ${b.gratter} % seulement` : b.gratter >= 1 ? `Oui, sur ${b.gratter} % ${surQuoi(lieu)}` : b.leger >= 5 ? 'Très peu : un peu de givre par endroits' : 'Non, presque nulle part'}`);
export const sousGivre = (g: GivrePrevu, lieu: string) => typographieFr(`Matin du ${joursEnClair([g.jour]).toLowerCase()}, ${ou(lieu)}`);
export const sourceGivre = (g: GivrePrevu) => {
  const p = new Date(g.passage);
  const quand = Number.isNaN(p.getTime()) ? '' : `, calcul du ${p.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ')}`;
  return typographieFr(`Prévision Météo-France (${g.modele}${quand}). Estimation pour une voiture garée dehors, d’après le ciel, le vent, le froid et l’humidité.`);
};
export function casesGivre(b: BilanGivre, lieu: string): CasesClimat {
  return {
    annee: [
      { nom: 'Pare-brise à gratter', valeur: `${b.gratter} %`, detail: surQuoi(lieu), ton: 'pluie' },
      { nom: 'Dont givre épais', valeur: `${b.epais} %`, detail: surQuoi(lieu), ton: 'gel' },
      { nom: b.ville.nom, valeur: b.ville.givre === 0 ? 'non' : b.ville.givre === 1 ? 'un peu' : 'à gratter', detail: `mini ${degres(b.ville.mini)}`, ton: 'soleil' },
      { nom: 'Ville la plus froide', valeur: degres(b.froid.mini), detail: b.froid.nom, ton: 'vent' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanGivre, lieu: string) => [
  b.gratter >= 1 ? `Il faudra gratter le pare-brise sur ${b.gratter} % ${surQuoi(lieu)}${b.epais >= 1 ? `, avec un givre épais sur ${b.epais} %` : ''}.` : 'Presque aucun pare-brise à gratter.',
  `${b.ville.nom} : ${nomGivre(b.ville)}, mini ${degres(b.ville.mini)}.`,
].join(' ');
export const texteGivre = (g: GivrePrevu, b: BilanGivre, lieu: string, villes: PointGivre[]) =>
  typographieFr([
    `Gelée blanche ${ou(lieu)} : matin du ${joursEnClair([g.jour]).toLowerCase()}`, '', phrases(b, lieu), '',
    `Ville par ville : ${villes.map((v) => `${v.nom}, ${nomGivre(v)}`).join(' ; ')}.`,
    ...(b.gratter >= 1 ? ['', 'Le conseil : partez cinq minutes plus tôt, utilisez une raclette, jamais d’eau chaude (la vitre peut casser). Le soir, un carton ou une bâche sur le pare-brise évite le givre.'] : []),
    '', 'Prévision Météo-France, estimation pour une voiture garée dehors.',
  ].join('\n'));

/** Studio Presse : d'octobre à mai, dès qu'il faut gratter sur 15 % de la zone. */
export function sujetGivre(jour: string, b: BilanGivre | null, lieu: string): Sujet[] {
  if (!b || b.gratter < 15 || ['06', '07', '08', '09'].includes(jour.slice(5, 7))) return [];
  return [{
    id: 'gelee-blanche', note: Math.round(Math.min(80, 48 + b.gratter * 0.32)), rubrique: 'Givre', couleur: '#1f6fd0', carte: 'gelee-blanche',
    titre: typographieFr(`Pare-brise à gratter sur ${b.gratter} % ${lieu === 'en France' ? 'de la France' : `du territoire ${ou(lieu)}`}`),
    texte: typographieFr(`Matin du ${joursEnClair([jour]).toLowerCase()}. ${phrases(b, lieu)} La carte montre où la gelée blanche est attendue.`),
  }];
}

const etiquette = (p: PointGivre): PointAnnee => ({
  nom: p.nom, lat: p.lat, lon: p.lon, alt: p.altVille ?? p.alt, couleur: CLASSES_GIVRE[p.givre].couleur, grand: ['Rien', 'Un peu', 'À gratter', 'Épais'][p.givre], petit: p.cielSeul ? '' : degres(p.mini),
});
export const carteGivre = (points: PointGivre[], villes: PointGivre[], b: BilanGivre, lieu: string): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: points.map((p) => ({ nom: p.nom, lat: p.lat, lon: p.lon, alt: p.alt, couleur: CLASSES_GIVRE[p.givre].couleur, grand: '', petit: '' })),
  villes: villes.map(etiquette), cases: casesGivre(b, lieu), legende: CLASSES_GIVRE, pastille: 'GIVRE',
});
