import type { ReleveTemperature } from './obs-temperature';
import { aLieu, type Propositions } from './affiche-textes';
import { partStations } from './dernier-gel';
import { DEPARTEMENTS_FR } from './departements-fr';
import { ajouterJours } from './pluie-totale';
import type { Sujet } from './studio-presse';

/**
 * Affiche « Verglas : les heures à risque » : niveau le plus fort de la nuit (18 h à midi) et heures concernées, commune par commune, d'après
 * les prévisions horaires de Météo-France (AROME, puis ARPEGE). Estimation indicative : la température de la chaussée n'est pas mesurée.
 */
export interface NuitVerglas {
  /** Jour du soir (AAAA-MM-JJ) : la nuit va de 18 h ce jour-là à midi le lendemain. */
  soir: string;
  /** Première heure (de Paris) comptée : 18, ou l'heure en cours si la nuit est commencée. */
  de: number;
  modele: string;
  /** Passage du modèle (ISO). */
  passage: string;
  /** Nuits que l'on peut choisir. */
  nuits: string[];
}
/** Heures d'une nuit : de 18 h à 12 h. */
export const HEURES_NUIT = 18;
export const NIVEAUX_VERGLAS = ['Aucun', 'Faible', 'Modéré', 'Fort', 'Sévère'];

/** Prévision d'une heure (cumuls : l'heure qui se termine à `t`). */
export interface HeurePrevue {
  t: number;
  temp: number | null;
  rosee: number | null;
  humidite: number | null;
  pluie: number | null;
  neige: number | null;
  nuagesBas: number | null;
  nuagesHauts: number | null;
  vent: number | null;
  /** km ; nulle si le modèle ne la donne pas. */
  visibilite: number | null;
}

/** Hauteur du soleil (degrés). */
export function hauteurSoleil(t: number, lat: number, lon: number): number {
  const d = t / 86_400_000 - 10957.5;
  const r = Math.PI / 180;
  const g = (357.529 + 0.98560028 * d) * r;
  const l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r;
  const e = 23.439 * r;
  const dec = Math.asin(Math.sin(e) * Math.sin(l));
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
  const h = (280.46061837 + 360.98564736629 * d + lon) * r - ra;
  return Math.asin(Math.sin(lat * r) * Math.sin(dec) + Math.cos(lat * r) * Math.cos(dec) * Math.cos(h)) / r;
}

const entre = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Niveau de verglas de chaque heure (0 aucun à 4 sévère ; -1 : prévision absente).
 * Chaussée : plus froide que l'air la nuit par ciel clair et vent faible (jusqu'à 2,5°C), plus chaude au soleil, avec de l'inertie.
 * Eau sur la chaussée : la pluie s'y dépose (1 mm au plus, le reste ruisselle) et sèche selon l'humidité, le vent et le soleil.
 *  - pluie sur un sol gelé (pluie verglaçante) : fort, sévère à partir de 1 mm ;
 *  - chaussée mouillée qui regèle : modéré, fort s'il y a beaucoup d'eau et que le gel est net ;
 *  - brouillard givrant : modéré ; dépôt de givre (air humide sur chaussée gelée) : faible.
 */
export function niveauxVerglas(heures: HeurePrevue[], lat: number, lon: number): number[] {
  let route: number | null = null;
  let eau = 0;
  let glace = 0;
  return heures.map((h) => {
    if (h.temp == null || h.pluie == null) return -1;
    const neige = h.neige ?? 0;
    const liquide = Math.max(0, h.pluie - neige);
    const ciel = 1 - entre(Math.max(h.nuagesBas ?? 50, (h.nuagesHauts ?? 0) * 0.4), 0, 100) / 100;
    const vent = h.vent ?? 10;
    const calme = entre(1 - (vent - 5) / 25, 0.2, 1);
    const soleil = hauteurSoleil(h.t, lat, lon);
    const visee = h.temp + (soleil < 5 ? -2.5 * ciel * calme : entre((soleil - 5) / 10, 0, 1) * 2.5 * ciel);
    route = route == null ? visee : route + (visee - route) * 0.6;
    const hr = h.humidite ?? 85;
    const sechage = (hr >= 95 ? 0 : 0.02 + 0.6 * (1 - hr / 100) * (1 + vent / 20) + (soleil > 10 ? 0.05 : 0)) * (route <= 0 ? 0.3 : 1);
    eau = entre(eau + liquide + (route > 0 ? neige : 0) - sechage, 0, 1);
    const gelee = route <= 0 || h.temp <= 0;
    glace = gelee ? glace + (liquide >= 0.1 ? liquide : 0) : 0;
    if (gelee && liquide >= 0.1) return glace >= 1 ? 4 : 3;
    // Une chaussée où il vient de geler beaucoup d'eau reste glissante tant qu'il gèle.
    if (route <= -0.3 && eau >= 0.1) return glace >= 1 || (eau >= 0.5 && route <= -1.5) ? 3 : 2;
    if (h.temp <= 0 && route <= 0 && h.visibilite != null && h.visibilite < 1) return 2;
    if (route <= -1 && hr >= 90 && h.rosee != null && h.rosee >= route) return 1;
    return 0;
  });
}

/** Heures à risque : la suite d'heures qui contient le niveau le plus fort (une heure d'accalmie ne la coupe pas). Indices à partir de 18 h, fin exclue. */
export function plageVerglas(niveaux: number[], de = 0): { niveau: number; debut: number; fin: number } {
  let niveau = 0;
  let ou = -1;
  for (let i = de; i < niveaux.length; i++) if (niveaux[i] > niveau) [niveau, ou] = [niveaux[i], i];
  if (ou < 0) return { niveau: 0, debut: 0, fin: 0 };
  let debut = ou;
  let fin = ou;
  while (debut > de && (niveaux[debut - 1] > 0 || (debut - 1 > de && niveaux[debut - 2] > 0))) debut--;
  while (fin < niveaux.length - 1 && (niveaux[fin + 1] > 0 || (niveaux[fin + 2] ?? 0) > 0)) fin++;
  return { niveau, debut, fin: fin + 1 };
}

export const heureNuit = (i: number) => (i === 6 ? 'minuit' : i === HEURES_NUIT ? 'midi' : `${(18 + i) % 24}h`);
/** « 3h à 9h ». */
export const heuresVerglas = (p: { niveau: number; debut: number; fin: number }) => (p.niveau <= 0 ? '' : `${heureNuit(p.debut)} à ${heureNuit(p.fin)}`);

/** Valeur d'une bulle : les heures à risque (« 4h à 9h »), ou « Aucun risque ». */
export const ecrireVerglas = (v: number, heures = ''): [string, string] => (v < 1 || !heures ? ['Aucun', 'risque'] : [heures, '']);
/** « vers 1750 m » : en montagne, le point de calcul est souvent bien plus haut que le village. */
export const altitudeVerglas = (alt: number | null) => (alt != null && alt > 1000 ? `vers ${Math.round(alt / 50) * 50} m` : '');
export const risqueVerglas = (v: number) => (v < 1 ? '' : `risque ${NIVEAUX_VERGLAS[v].toLowerCase()}`);

const enClair = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' }).replace(/(^|\s)1(?=\s|$)/, '$11er');
/** « Nuit du jeudi 24 au vendredi 25 décembre ». */
export function nuitEnClair(soir: string): string {
  const matin = ajouterJours(soir, 1);
  const memeMois = soir.slice(0, 7) === matin.slice(0, 7);
  return `Nuit du ${enClair(soir, { weekday: 'long', day: 'numeric', ...(memeMois ? {} : { month: 'long' }) })} au ${enClair(matin, { weekday: 'long', day: 'numeric', month: 'long' })}`;
}
/** « Jeudi à vendredi », pour les boutons. */
export const nuitCourte = (soir: string) => {
  const j = (d: string) => enClair(d, { weekday: 'long' });
  return `Nuit de ${j(soir)} à ${j(ajouterJours(soir, 1))}`;
};
export const pastilleVerglas = (n: NuitVerglas): [string, string] => {
  const matin = ajouterJours(n.soir, 1);
  const memeMois = n.soir.slice(0, 7) === matin.slice(0, 7);
  return ['VERGLAS', `NUIT DU ${enClair(n.soir, { day: 'numeric', ...(memeMois ? {} : { month: 'short' }) })} AU ${enClair(matin, { day: 'numeric', month: 'short' })}`.toUpperCase()];
};

/** Titre : le risque le plus fort, ses heures et son lieu, puis la part des communes concernées. */
export function propositionsVerglas(n: NuitVerglas, stations: ReleveTemperature[], altMax: number, lieu: string, avecDep: boolean): Propositions | null {
  const base = stations.filter((s) => (s.alt ?? 0) <= altMax);
  if (base.length < 3) return null;
  const r = base.reduce((a, b) => (b.v > a.v ? b : a));
  const dep = DEPARTEMENTS_FR[r.dep];
  const part = partStations(base.filter((s) => s.v >= 1).length, base.length);
  const p = {
    titre: [
      `Verglas : les heures à risque${lieu === 'en France' ? '' : ` ${lieu}`}`,
      ...(r.v < 1 ? ['[Aucun risque] de verglas prévu'] : [`[Risque ${NIVEAUX_VERGLAS[r.v].toLowerCase()}] de ${r.moment} ${aLieu(`${r.nom}${avecDep && dep ? ` (${dep})` : ''}`)}${r.alt != null && r.alt > 1000 ? `, ${altitudeVerglas(r.alt)}` : ''}`, `Territoire concerné : [${part} %]`]),
    ].join('\n'),
    sous: `${nuitEnClair(n.soir)}, de ${n.de ? `${n.de} h` : 'minuit'} à midi`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'presse', raison: 'le risque le plus fort, ses heures et son lieu, puis la part du territoire concernée' };
}

/** Pour le Studio Presse : la nuit à venir et les seules communes où le risque est au moins modéré, de la plus exposée à la moins exposée. */
export interface VerglasPresse { nuit: NuitVerglas; points: Pick<ReleveTemperature, 'nom' | 'dep' | 'lat' | 'lon' | 'alt' | 'v' | 'moment'>[] }
export function sujetVerglas(d: VerglasPresse, points: VerglasPresse['points'], lieu: string, avecDep: boolean, altMax: number): Sujet[] {
  const base = points.filter((p) => (p.alt ?? 0) <= altMax);
  const forts = base.filter((p) => p.v >= 2);
  if (!forts.length) return [];
  const nommer = (p: (typeof base)[number]) => `de ${p.moment} ${aLieu(`${p.nom}${avecDep && DEPARTEMENTS_FR[p.dep] ? ` (${DEPARTEMENTS_FR[p.dep]})` : ''}`)}${p.alt != null && p.alt > 1000 ? `, ${altitudeVerglas(p.alt)}` : ''}`;
  const nuit = nuitEnClair(d.nuit.soir);
  return [{
    id: 'verglas', note: Math.min(100, 28 + forts[0].v * 12 + Math.round(Math.min(18, 4 * Math.log2(forts.length)))), rubrique: 'Verglas', couleur: '#b91c1c', carte: 'verglas',
    titre: `Risque ${NIVEAUX_VERGLAS[forts[0].v].toLowerCase()} de verglas ${lieu}, ${nuit.charAt(0).toLowerCase()}${nuit.slice(1)}`,
    texte: `Heures à risque : ${forts.slice(0, 3).map(nommer).join(' ; ')}. Estimation d’après les prévisions de Météo-France${altMax <= 1000 ? ', à moins de 1000 m d’altitude' : ''} ; ce n’est pas la vigilance officielle.`,
  }];
}
