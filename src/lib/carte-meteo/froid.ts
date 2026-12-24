import { compterMots, longueurTitreCorrecte, typographieFr, type Propositions } from './affiche-textes';
import type { Verification } from './affiche-controle';
import type { ReleveTemperature } from './obs-temperature';
import { pourcentSigne } from './pluie-normale';
import { ajouterJours, joursEntre, periodePluie, type CumulPluie } from './pluie-totale';
import type { Sujet } from './studio-presse';

/**
 * Affiche « Heures de froid des vergers » : heures à moins de 7,2°C mesurées sous abri depuis l'automne, station par station, et la moyenne des dix hivers
 * d'avant aux mêmes dates. Pêchers, abricotiers et cerisiers en ont besoin pour bien fleurir. Partagé par le serveur, l'affiche et le Studio Presse.
 */
export interface HeuresFroid extends CumulPluie {
  /** Année du 1er octobre de l'hiver de la carte. */
  saison: number;
}
export type StationFroid = ReleveTemperature & {
  /** Heures de froid aux mêmes dates des dix hivers d'avant, du plus ancien au plus récent ; −1 : mesures incomplètes. */
  hivers?: number[];
};
export type VueFroid = 'nombre' | 'ecart';
export const VUES_FROID: { id: VueFroid; nom: string }[] = [
  { id: 'nombre', nom: 'Nombre d’heures' },
  { id: 'ecart', nom: 'Écart aux 10 derniers hivers' },
];
/** Premier hiver compté, hivers de comparaison, et nombre d'hivers complets demandé. */
export const PREMIER_HIVER = 2010;
export const NB_HIVERS = 10;
const HIVERS_MIN = 8;
/** Les vergers : au-dessus, la station ne compte pas dans la moyenne du titre ni dans les extrêmes. */
export const ALT_VERGERS = 500;

/** Année du 1er octobre de l'hiver d'une date (d'avril à septembre : l'hiver terminé). */
export const saisonDe = (iso: string) => Number(iso.slice(0, 4)) - (iso.slice(5) < '10-01' ? 1 : 0);
/** Dernier jour où le froid est compté d'habitude : fin février. */
const finFevrier = (saison: number) => ajouterJours(`${saison + 1}-03-01`, -1);

/** « auto » : depuis le 1er novembre (le 1er octobre avant le 10 novembre), jusqu'à fin février ; « octobre » ; « dernier » : l'hiver d'avant en entier ; ou deux dates du même hiver. */
export function bornesFroid(demande: string, fin: string): { du: string; au: string } {
  const s = saisonDe(fin);
  const au = fin < finFevrier(s) ? fin : finFevrier(s);
  if (demande === 'octobre') return { du: `${s}-10-01`, au };
  if (demande === 'dernier') return { du: `${s - 1}-11-01`, au: finFevrier(s - 1) };
  const m = demande.match(/^(\d{4}-\d\d-\d\d)_(\d{4}-\d\d-\d\d)$/);
  if (m) {
    const existe = (d: string) => !Number.isNaN(Date.parse(d)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
    const a = saisonDe(m[1]);
    if (existe(m[1]) && existe(m[2]) && a >= PREMIER_HIVER && m[1] <= m[2] && m[2] <= fin && m[2] <= `${a + 1}-03-31` && m[1] >= `${a}-10-01`) return { du: m[1], au: m[2] };
  }
  return { du: fin < `${s}-11-10` ? `${s}-10-01` : `${s}-11-01`, au };
}

/** Moyenne des hivers complets d'une station ; nulle s'il en manque plus de deux. */
export function habituel(s: StationFroid): number | null {
  const h = (s.hivers ?? []).filter((x) => x >= 0);
  return h.length < HIVERS_MIN ? null : h.reduce((a, b) => a + b, 0) / h.length;
}
/** Stations de la vue choisie : l'écart remplace le nombre d'heures ; sans dix hivers comparables, pas d'écart. */
export const stationsFroid = (stations: ReleveTemperature[], vue: VueFroid): ReleveTemperature[] =>
  vue === 'nombre' ? stations : stations.flatMap((s) => {
    const n = habituel(s);
    return n == null ? [] : [{ ...s, v: Math.round(s.v - n) || 0 }];
  });
export const ecrireFroid = (vue: VueFroid, v: number): [string, string] => [vue === 'ecart' ? pourcentSigne(v) : String(Math.round(v)), 'h'];

export interface BilanFroid {
  /** Moyenne des stations de vergers de la zone, et ce qu'elles ont d'habitude (h). */
  valeur: number;
  habituel: number;
  ecart: number;
  /** L'écart compte assez pour en parler. */
  net: boolean;
  /** Plus bas, ou plus haut, que chacun des dix hivers d'avant. */
  extreme: boolean;
  /** Stations comptées, et si ce sont celles de plaine seulement. */
  n: number;
  plaine: boolean;
}
/** Bilan de la zone, d'après les stations (nombre d'heures) qui ont assez d'hivers ; celles de 500 m ou moins s'il y en a trois. */
export function bilanFroid(stations: StationFroid[]): BilanFroid | null {
  const toutes = stations.filter((s) => habituel(s) != null);
  const basses = toutes.filter((s) => (s.alt ?? 0) <= ALT_VERGERS);
  const base = basses.length >= 3 ? basses : toutes;
  if (!base.length) return null;
  const moyenne = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
  const valeur = moyenne(base.map((s) => s.v));
  const h = moyenne(base.map((s) => habituel(s)!));
  // Chaque hiver est comparé sur les stations qui l'ont mesuré.
  const ecarts = Array.from({ length: NB_HIVERS }, (_, k) => base.filter((s) => s.hivers![k] >= 0).map((s) => s.v - s.hivers![k])).filter((l) => l.length >= base.length / 2).map(moyenne);
  const ecart = valeur - h;
  return {
    valeur, habituel: h, ecart, net: Math.abs(ecart) >= Math.max(10, h * 0.1),
    extreme: ecarts.length === NB_HIVERS && ecarts.every((e) => e * Math.sign(ecart) > 0),
    n: base.length, plaine: base === basses,
  };
}

const heures = (v: number) => `${Math.round(v)} heure${Math.round(v) > 1 ? 's' : ''}`;
const compare = (b: BilanFroid, crochets: boolean) =>
  `${crochets ? '[' : ''}${heures(b.valeur)}${crochets ? ']' : ''} au lieu de ${Math.round(b.habituel)} (${pourcentSigne(Math.round(b.valeur) - Math.round(b.habituel))})`;
/** Le bilan en quelques mots, suivi du lieu. */
const phrase = (b: BilanFroid, ou: string) => {
  const sens = b.ecart < 0 ? 'moins' : 'plus';
  const quoi = b.net ? (b.extreme ? `jamais ${b.ecart < 0 ? 'aussi peu' : 'autant'} de froid en ${NB_HIVERS} ans` : `${sens} de froid que d’habitude`)
    : `${Math.abs(b.ecart) < Math.max(5, b.habituel * 0.05) ? 'autant' : `un peu ${sens}`} de froid que d’habitude`;
  return `Vergers : ${quoi}${ou}`;
};
const lieuDe = (lieu: string, avecDep: boolean) => (lieu === 'en France' ? '' : ` ${avecDep ? lieu : lieu.replace(/^sur (?=l)/, 'dans ')}`);

export function propositionsFroid(f: HeuresFroid, stations: StationFroid[], lieu: string, avecDep: boolean): Propositions | null {
  const b = bilanFroid(stations);
  if (!b) return null;
  const p = {
    titre: `${phrase(b, lieuDe(lieu, avecDep))}\n${b.plaine ? 'En plaine' : 'En moyenne'} : ${compare(b, true)}`,
    sous: `Heures à moins de 7,2°C ${periodePluie(f)}, comparées aux ${NB_HIVERS} hivers précédents`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'le froid reçu par les vergers de la zone face aux dix hivers précédents, puis le nombre d’heures' };
}
/** Phrase qui résume la zone pour le texte de publication. */
export const resumeFroid = (b: BilanFroid) => `${compare(b, false)} d’habitude, ${b.plaine ? `moyenne des stations de ${ALT_VERGERS} m ou moins` : 'moyenne des stations'}`;

const court = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
export const pastilleFroid = (f: HeuresFroid): [string, string] => ['HEURES DE FROID', `DU ${court(f.du)} AU ${court(f.au)}`];
export const legendeFroid = (vue: VueFroid): [string, string] => (vue === 'nombre' ? ['HEURES DE FROID', 'à moins de 7,2°C'] : ['HEURES DE FROID : ÉCART', `aux ${NB_HIVERS} hivers précédents`]);

/** Sujet du Studio Presse, de mi-novembre à fin février, quand le froid manque ou abonde. */
export function sujetFroid(f: HeuresFroid, stations: StationFroid[], lieu: string, avecDep: boolean): Sujet[] {
  const b = bilanFroid(stations);
  if (!b?.net || f.au !== f.max || joursEntre(f.du, f.au) < 20) return [];
  const part = Math.abs(b.ecart) / Math.max(1, b.habituel);
  return [{
    id: 'froid', note: Math.round(Math.min(72, 26 + part * 70 + (b.extreme ? 14 : 0))), rubrique: 'Vergers', couleur: b.ecart < 0 ? '#b45309' : '#1d4ed8',
    titre: typographieFr(phrase(b, lieuDe(lieu, avecDep))),
    texte: typographieFr(`${b.plaine ? 'En plaine' : 'En moyenne'}, ${compare(b, false)} à moins de 7,2°C ${periodePluie(f)}. Les arbres fruitiers ont besoin de ce froid pour bien fleurir.`),
    carte: 'froid',
  }];
}

/** Contrôle des données et des textes : mêmes catégories et mêmes points que les autres affiches (rigueur 30, qualité éditoriale 15). */
export function verifierFroid(e: { rapport: HeuresFroid; stations: StationFroid[]; total: number; titre: string; sous: string; pied: string; saisi: boolean; maintenant: number }): Verification[] {
  const { rapport: f } = e;
  const b = bilanFroid(e.stations);
  const titre = e.titre.replace(/[[\]]/g, '').replace(/[\u00a0\u202f]/g, ' ');
  const retard = joursEntre(f.max, new Date(e.maintenant).toISOString().slice(0, 10));
  const juste = !!b && titre.includes(heures(b.valeur));
  const probleme = 'Le titre ne donne pas le nombre d’heures de la zone.';
  const mots = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}]+/u).filter((m) => m.length > 4));
  const [a, c] = [mots(titre), [...mots(e.sous)]];
  a.delete('heures');
  const repetes = c.length ? c.filter((m) => a.has(m)).length / c.length : 0;
  return [
    f.au === f.max && saisonDe(new Date(e.maintenant).toISOString().slice(0, 10)) === f.saison
      ? { categorie: 'meteo', libelle: 'Données récentes', points: 5, obtenus: retard <= 4 ? 5 : retard <= 8 ? 2 : 0, detail: `données jusqu’au ${court(f.max)}` }
      : { categorie: 'meteo', libelle: 'Période passée, terminée', points: 5, obtenus: 5, detail: periodePluie(f) },
    { categorie: 'meteo', libelle: 'Toute la France couverte', points: 4, obtenus: e.total >= 800 ? 4 : e.total >= 400 ? 2 : 0, detail: `${e.total} stations` },
    { categorie: 'meteo', libelle: 'Assez d’hivers pour comparer', points: 3, obtenus: b ? 3 : 0, detail: b ? `${b.n} station(s) avec au moins ${HIVERS_MIN} hivers sur ${NB_HIVERS}` : 'aucune station comparable' },
    { categorie: 'meteo', libelle: 'Titre cohérent avec les données', points: 10, obtenus: juste ? 10 : e.saisi ? 5 : 0, detail: juste ? undefined : probleme, bloque: juste || e.saisi ? undefined : probleme },
    { categorie: 'meteo', libelle: 'Unité de mesure (heures)', points: 3, obtenus: 3 },
    { categorie: 'meteo', libelle: 'Dates et comparaison expliquées', points: 3, obtenus: `${titre} ${e.sous}`.includes(f.au.slice(0, 4)) && /7,2/.test(e.sous) ? 3 : 0 },
    { categorie: 'meteo', libelle: 'Source citée', points: 2, obtenus: /météo-france/i.test(e.pied) ? 2 : 0 },
    { categorie: 'editorial', libelle: 'Titre court (5 à 12 mots, ou par ligne)', points: 3, obtenus: longueurTitreCorrecte(titre) ? 3 : 0, detail: `${compterMots(titre)} mots` },
    { categorie: 'editorial', libelle: 'Typographie française', points: 4, obtenus: 4 },
    { categorie: 'editorial', libelle: 'Pas de répétition entre titre et sous-titre', points: 3, obtenus: repetes <= 0.34 ? 3 : 0 },
    { categorie: 'editorial', libelle: 'Sous-titre informatif', points: 3, obtenus: e.sous.trim().length >= 20 ? 3 : 0 },
    { categorie: 'editorial', libelle: 'Textes proposés d’après les données', points: 2, obtenus: e.saisi ? 0 : 2, detail: e.saisi ? 'texte saisi à la main : à relire' : undefined },
  ];
}
