/**
 * Probabilité de neige en France et en Europe sur 10 jours : part des 50 simulations d'ensemble du CEP où il tombe au moins un seuil de neige dans la
 * journée. Les fichiers neige.json et neige-europe.json sont produits par le dépôt cfsv2 (scripts/build_neige.py, branche data), à partir des données ouvertes du CEP.
 */
import { versEcranEurope, versLonLat, type Cadre } from './carte-meteo/isobares';
import { CADRE_FR, HAUTEUR_FR, LARGEUR_FR, projeterFrance } from './saisonnier/france';
import { BAS, plagesDepuisGrille, valeurGrille, type Grille, type Plages } from './saisonnier/isolignes';

const BASE = process.env.NEIGE_PROBA_URL ?? 'https://gitlab.com/alertes-meteo-group/cfsv2/-/raw/data';

export type ZoneNeige = 'france' | 'europe';

export type JourNeige = { /** AAAA-MM-JJ */ date: string; /** Par seuil : % sur la grille, du nord au sud puis d'ouest en est. */ probabilites: number[][]; /** Par seuil : % de chaque ville (grille fine de 0,25°, la même pour la France et l'Europe). */ villes: number[][] };
export type NeigeProba = {
  run: string;
  membres: number;
  seuils: number[];
  grille: { nord: number; ouest: number; pas: number; lignes: number; colonnes: number };
  /** [nom, lat, lon] */
  villes: [string, number, number][];
  jours: JourNeige[];
};

const fini = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Lecture prudente du fichier ; les jours passés sont retirés. */
export function lireNeigeProba(brut: unknown, aujourdhui: string): NeigeProba | null {
  const d = (brut ?? {}) as { run?: unknown; membres?: unknown; seuils_cm?: unknown; grille?: Partial<NeigeProba['grille']>; villes?: unknown; jours?: unknown };
  const g = d.grille;
  if (typeof d.run !== 'string' || !fini(d.membres) || !Array.isArray(d.seuils_cm) || !d.seuils_cm.every(fini) || !Array.isArray(d.jours)) return null;
  if (!g || !fini(g.nord) || !fini(g.ouest) || !fini(g.pas) || !fini(g.lignes) || !fini(g.colonnes)) return null;
  if (!Array.isArray(d.villes) || !d.villes.length || !d.villes.every((v) => Array.isArray(v) && typeof v[0] === 'string' && fini(v[1]) && fini(v[2]))) return null;
  const villes = d.villes as NeigeProba['villes'];
  const nSeuils = d.seuils_cm.length;
  const taille = g.lignes * g.colonnes;
  const tableau = (t: unknown, n: number) => Array.isArray(t) && t.length === nSeuils && t.every((p) => Array.isArray(p) && p.length === n);
  const jours = (d.jours as JourNeige[]).filter((j) => typeof j?.date === 'string' && j.date >= aujourdhui && tableau(j.probabilites, taille) && tableau(j.villes, villes.length));
  return jours.length ? { run: d.run, membres: d.membres, seuils: d.seuils_cm, grille: g as NeigeProba['grille'], villes, jours } : null;
}

/** Seconde adresse des mêmes fichiers (API GitLab), quand la première refuse de répondre au serveur du site. */
const SECOURS = 'https://gitlab.com/api/v4/projects/alertes-meteo-group%2Fcfsv2/repository/files';

/**
 * Dernières cartes publiées. En ligne, un échec lève une erreur : Next garde alors la dernière version réussie de la page
 * au lieu de la remplacer par une carte vide. Pendant la construction du site, on renvoie null pour ne pas bloquer la mise en ligne.
 */
export async function chargerNeigeProba(zone: ZoneNeige): Promise<NeigeProba | null> {
  const fichier = `${zone === 'europe' ? 'neige-europe' : 'neige'}.json`;
  const aujourdhui = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const echecs: string[] = [];
  for (const url of [`${BASE}/${fichier}`, `${SECOURS}/${fichier}/raw?ref=data`]) {
    try {
      const res = await fetch(url, { next: { revalidate: 900 }, signal: AbortSignal.timeout(20_000) });
      const donnees = res.ok ? lireNeigeProba(await res.json(), aujourdhui) : null;
      if (donnees) return donnees;
      echecs.push(res.ok ? 'contenu illisible ou périmé' : `HTTP ${res.status}`);
    } catch (e) {
      echecs.push(e instanceof Error ? e.message : 'erreur réseau');
    }
  }
  const message = `Probabilité de neige, ${fichier} : ${echecs.join(' ; ')}`;
  if (process.env.NEXT_PHASE !== 'phase-production-build') throw new Error(message);
  console.error(message);
  return null;
}

/** Classes de probabilité (%) : une couleur de plus que les seuils. */
export const SEUILS_PROBA = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90];
export const COULEURS_PROBA = ['#f1f5f9', '#e0f2fe', '#bae6fd', '#7dd3fc', '#38bdf8', '#0ea5e9', '#2563eb', '#1e40af', '#5b21b6', '#86198f', '#be185d'];

export function couleurProba(v: number): string {
  let k = 0;
  while (k < SEUILS_PROBA.length && v >= SEUILS_PROBA[k]) k++;
  return COULEURS_PROBA[k];
}

export function libelleSeuilNeige(cm: number): string {
  return cm < 1 ? 'Neige, même faible' : `Au moins ${cm} cm`;
}

/** Grille de latitudes croissantes, comme attendu par l'interpolation. */
function enGrille(d: NeigeProba, valeurs: number[]): Grille {
  const { nord, ouest, pas, lignes, colonnes } = d.grille;
  const v = new Float64Array(lignes * colonnes);
  for (let i = 0; i < lignes; i++) for (let j = 0; j < colonnes; j++) v[(lignes - 1 - i) * colonnes + j] = valeurs[i * colonnes + j];
  return { lats: Array.from({ length: lignes }, (_, i) => nord - (lignes - 1 - i) * pas), lons: Array.from({ length: colonnes }, (_, j) => ouest + j * pas), v };
}

const borner = (v: number) => Math.max(0, Math.min(100, v));

/** Cadre Mercator de la carte d'Europe, de l'Islande à Moscou et de la Crète au cap Nord. */
export const CADRE_NEIGE_EUROPE: Cadre = { ouest: -25, est: 42, sud: 34, largeur: 1000, hauteur: 1000 };

/** Taille de chaque carte et passage entre pixels et coordonnées. */
export const CARTES_NEIGE: Record<ZoneNeige, { largeur: number; hauteur: number; versEcran: (lat: number, lon: number) => { x: number; y: number }; versCoord: (x: number, y: number) => { lat: number; lon: number } }> = {
  france: {
    largeur: LARGEUR_FR,
    hauteur: HAUTEUR_FR,
    versEcran: projeterFrance,
    versCoord: (x, y) => ({ lon: CADRE_FR.ouest + (x / LARGEUR_FR) * (CADRE_FR.est - CADRE_FR.ouest), lat: CADRE_FR.nord - (y / HAUTEUR_FR) * (CADRE_FR.nord - CADRE_FR.sud) }),
  },
  europe: {
    largeur: CADRE_NEIGE_EUROPE.largeur,
    hauteur: CADRE_NEIGE_EUROPE.hauteur,
    versEcran: (lat, lon) => versEcranEurope(CADRE_NEIGE_EUROPE, lon, lat),
    versCoord: (x, y) => versLonLat(CADRE_NEIGE_EUROPE, x, y),
  },
};

/** Plages de couleurs d'une carte, en pixels de la carte. */
export function plagesNeige(d: NeigeProba, valeurs: number[], zone: ZoneNeige): Plages {
  const g = enGrille(d, valeurs);
  const { largeur, hauteur, versCoord } = CARTES_NEIGE[zone];
  const pas = zone === 'europe' ? 5 : 3;
  const nx = Math.ceil(largeur / pas) + 4;
  const ny = Math.ceil(hauteur / pas) + 4;
  const val = new Float64Array(nx * ny).fill(BAS);
  for (let m = 1; m < ny - 1; m++)
    for (let k = 1; k < nx - 1; k++) {
      const { lat, lon } = versCoord((k - 1) * pas, (m - 1) * pas);
      val[m * nx + k] = borner(valeurGrille(g, lat, lon));
    }
  return plagesDepuisGrille(val, nx, ny, pas, SEUILS_PROBA, COULEURS_PROBA);
}
