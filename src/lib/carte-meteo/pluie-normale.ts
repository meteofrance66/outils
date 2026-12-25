import { depuisLambert2e, versLambert2e, PAS_HM } from '@/lib/neige-france/donnees';
import { aLieu, compterMots, longueurTitreCorrecte, type Propositions } from './affiche-textes';
import type { Verification } from './affiche-controle';
import { DEPARTEMENTS_FR } from './departements-fr';
import { nomPropre } from './noms-stations';
import type { ReleveTemperature } from './obs-temperature';
import { formatMm, nbJours, periodePluie, type CumulPluie } from './pluie-totale';

/**
 * Affiche « Pluie par rapport à la normale » (Actu, Studio Presse) : pluie et neige de chaque maille SIM de Météo-France (8 km), comparées à la
 * moyenne 1991-2020 des mêmes dates du calendrier. Partagé par le serveur et l'affiche.
 */
export interface MaillesPluie {
  /** Centre de la maille : Lambert II étendu (hm). */
  x: number[];
  y: number[];
  /** Pluie tombée et pluie normale sur la période (dixièmes de mm). */
  pluie: number[];
  normale: number[];
  /** Départements que touche la maille, séparés par une espace. */
  deps: string[];
}
export interface RapportPluie extends CumulPluie {
  mailles: MaillesPluie;
}

/** Au-dessous (mm), la normale est trop petite pour un pourcentage : quelques gouttes feraient +500 %. */
export const NORMALE_MIN = 2;

/** Écart à la normale (%), entier ; nul si la normale est trop petite. Pluie et normale en dixièmes de mm. */
export const ecartPluie = (pluie: number, normale: number): number | null => (normale < NORMALE_MIN * 10 ? null : Math.round((pluie / normale - 1) * 100));

/** « +31 », « −18 », « 0 ». */
export const pourcentSigne = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

/** Pluie moyenne et pluie normale (mm) de la zone, et l'écart : toutes les mailles qui touchent ses départements (tous : France). */
export function bilanPluie(m: MaillesPluie, departements: Set<string> | null): { pluie: number; normale: number; ecart: number | null } | null {
  let [pluie, normale, n] = [0, 0, 0];
  for (let i = 0; i < m.x.length; i++) {
    if (!m.deps[i] || (departements && !m.deps[i].split(' ').some((d) => departements.has(d)))) continue;
    pluie += m.pluie[i];
    normale += m.normale[i];
    n++;
  }
  return n ? { pluie: pluie / n / 10, normale: normale / n / 10, ecart: ecartPluie(pluie / n, normale / n) } : null;
}

const cle = (x: number, y: number) => x * 100_000 + y;
/** Recherche de la maille d'un lieu : celle qui le contient ; sur la côte, la plus proche à moins de 12 km. */
export function chercheurDeMaille(m: Pick<MaillesPluie, 'x' | 'y'>): (lat: number, lon: number) => number | null {
  const index = new Map(m.x.map((x, i) => [cle(x, m.y[i]), i]));
  const [x0, y0] = [m.x[0], m.y[0]];
  return (lat, lon) => {
    const [x, y] = versLambert2e(lon, lat);
    const [cx, cy] = [x0 + Math.round((x - x0) / PAS_HM) * PAS_HM, y0 + Math.round((y - y0) / PAS_HM) * PAS_HM];
    const dedans = index.get(cle(cx, cy));
    if (dedans != null) return dedans;
    let mieux: number | null = null;
    let distance = 120;
    for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) {
      const i = index.get(cle(cx + u * PAS_HM, cy + v * PAS_HM));
      if (i == null) continue;
      const d = Math.hypot(m.x[i] - x, m.y[i] - y);
      if (d < distance) [mieux, distance] = [i, d];
    }
    return mieux;
  };
}

/** Coins d'un carré de demi-côté `r` (hm) autour du centre d'une maille : [longitude, latitude]. */
export const coinsMaille = (x: number, y: number, r = PAS_HM / 2): [number, number][] => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([u, v]) => depuisLambert2e(x + u, y + v));

export interface LieuPluie {
  nom: string;
  lat: number;
  lon: number;
  alt: number | null;
  dep: string;
}
/** Lieux de l'affiche (sans doublon) avec la valeur de leur maille, sous la forme des relevés que l'affiche sait placer. */
export function lieuxMailles(m: Pick<MaillesPluie, 'x' | 'y'>, lieux: LieuPluie[], valeur: (maille: number) => number | null): ReleveTemperature[] {
  const maille = chercheurDeMaille(m);
  const vus = new Set<string>();
  return lieux.flatMap((l): ReleveTemperature[] => {
    const id = `${l.dep}-${l.nom}`;
    const i = vus.has(id) ? null : maille(l.lat, l.lon);
    const v = i == null ? null : valeur(i);
    if (v == null) return [];
    vus.add(id);
    return [{ id, nom: l.nom, dep: l.dep, lat: l.lat, lon: l.lon, alt: l.alt, v, h: null, exacte: false }];
  });
}

/** Longueur d'une ligne du titre, crochets compris : au-delà, elle passe à la ligne en 9:16 et pousse l'en-tête sur la carte. */
const LIGNE_MAX = 58;
/** « De [−67 %] à Perpignan (Pyrénées-Orientales) à [+36 %] à Rodez (Aveyron) » : sans les départements si la ligne est trop longue. */
export function ligneExtremes(a: ReleveTemperature, b: ReleveTemperature, valeur: (v: number) => string, avecDep: boolean): string {
  const ligne = (departement: boolean) => {
    const cite = (s: ReleveTemperature) => {
      const dep = DEPARTEMENTS_FR[s.dep];
      return `[${valeur(s.v)}] ${aLieu(`${nomPropre(s.nom)}${departement && dep && dep !== s.nom ? ` (${dep})` : ''}`)}`;
    };
    return `De ${cite(a)} à ${cite(b)}`;
  };
  const longue = ligne(avecDep);
  return longue.length <= LIGNE_MAX ? longue : ligne(false);
}

/** Titre : au-dessus, au-dessous ou proche de la normale, l'écart de toute la zone, puis la ville la plus sèche et la plus arrosée. */
export function propositionsRapport(c: RapportPluie, bilan: ReturnType<typeof bilanPluie>, lieux: ReleveTemperature[], lieu: string, avecDep: boolean): Propositions | null {
  if (!bilan || bilan.ecart == null || !lieux.length) return null;
  const tri = [...lieux].sort((a, b) => a.v - b.v);
  const [sec, arrose] = [tri[0], tri[tri.length - 1]];
  const quoi = bilan.ecart <= -10 ? 'Moins de pluie que la normale' : bilan.ecart >= 10 ? 'Plus de pluie que la normale' : 'Pluie proche de la normale';
  const periode = periodePluie(c);
  const p = {
    titre: [
      `${quoi}${lieu === 'en France' ? '' : ` ${lieu}`}`,
      `En moyenne : [${pourcentSigne(bilan.ecart)} %], ${formatMm(bilan.pluie)} mm au lieu de ${formatMm(bilan.normale)} mm`,
      ...(arrose.v > sec.v ? [ligneExtremes(sec, arrose, (v) => `${pourcentSigne(v)} %`, avecDep)] : []),
    ].join('\n'),
    sous: `${periode.charAt(0).toUpperCase()}${periode.slice(1)}, par rapport aux mêmes dates de 1991 à 2020`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'l’écart de toute la zone, puis la ville la plus sèche et la plus arrosée' };
}

/** Contrôle des données et des textes de l'affiche : mêmes catégories et mêmes points que les autres (rigueur 30, qualité éditoriale 15). */
export function verifierRapport(e: { rapport: RapportPluie; bilan: ReturnType<typeof bilanPluie>; titre: string; sous: string; pied: string; saisi: boolean; maintenant: number }): Verification[] {
  const titre = e.titre.replace(/[[\]]/g, '');
  const retard = Math.round((e.maintenant - Date.parse(`${e.rapport.max}T12:00:00Z`)) / 86_400_000);
  const jours = nbJours(e.rapport);
  const chiffre = e.bilan?.ecart == null ? null : `${pourcentSigne(e.bilan.ecart)} %`;
  const dansTitre = !!chiffre && titre.replace(/[\u00a0\u202f]/g, ' ').includes(chiffre);
  const mots = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}]+/u).filter((m) => m.length > 4));
  const [a, b] = [mots(titre), [...mots(e.sous)]];
  const repetes = b.length ? b.filter((m) => a.has(m)).length / b.length : 0;
  return [
    { categorie: 'meteo', libelle: 'Données récentes', points: 5, obtenus: retard <= 4 ? 5 : retard <= 8 ? 2 : 0, detail: `données jusqu’au ${e.rapport.max.slice(8)}/${e.rapport.max.slice(5, 7)}` },
    { categorie: 'meteo', libelle: 'Toute la France couverte', points: 4, obtenus: e.rapport.mailles.x.length >= 9000 ? 4 : 0, detail: `${e.rapport.mailles.x.length} carrés de 8 km` },
    { categorie: 'meteo', libelle: 'Période assez longue pour une comparaison', points: 3, obtenus: jours >= 7 ? 3 : 1, detail: `${jours} jour${jours > 1 ? 's' : ''}` },
    { categorie: 'meteo', libelle: 'Titre cohérent avec les données', points: 10, obtenus: dansTitre ? 10 : e.saisi ? 5 : 0, detail: dansTitre ? undefined : `l’écart de la zone (${chiffre ?? 'non calculable'}) n’est pas dans le titre`, bloque: dansTitre || e.saisi ? undefined : 'Le titre ne donne pas l’écart de la zone.' },
    { categorie: 'meteo', libelle: 'Unité de mesure (%)', points: 3, obtenus: 3 },
    { categorie: 'meteo', libelle: 'Normale expliquée', points: 3, obtenus: /1991/.test(`${e.sous} ${e.pied}`) ? 3 : 0 },
    { categorie: 'meteo', libelle: 'Source citée', points: 2, obtenus: /météo-france/i.test(e.pied) ? 2 : 0 },
    { categorie: 'editorial', libelle: 'Titre court (5 à 12 mots, ou par ligne)', points: 3, obtenus: longueurTitreCorrecte(titre) ? 3 : 0, detail: `${compterMots(titre)} mots` },
    { categorie: 'editorial', libelle: 'Typographie française', points: 4, obtenus: 4 },
    { categorie: 'editorial', libelle: 'Pas de répétition entre titre et sous-titre', points: 3, obtenus: repetes <= 0.34 ? 3 : 0 },
    { categorie: 'editorial', libelle: 'Sous-titre informatif', points: 3, obtenus: e.sous.trim().length >= 20 ? 3 : 0 },
    { categorie: 'editorial', libelle: 'Textes proposés d’après les données', points: 2, obtenus: e.saisi ? 0 : 2, detail: e.saisi ? 'texte saisi à la main : à relire' : undefined },
  ];
}
