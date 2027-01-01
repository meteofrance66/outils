import { rangGrandeVille } from './grandes-villes';
import 'server-only';
import { Reserve } from '../reserve';
import { allegerExtrait } from './alleger-extrait';
import { COMMUNES_ILES } from './communes-iles';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { COORDS_DEPARTEMENTS } from './departements-coords';
import { DEPARTEMENTS_FR } from './departements-fr';
import { ALTITUDE_MAX_VILLE_FRANCE, VILLES_FRANCE } from './villes-france';
import { pictoDepuisPrevision } from './pictos';
import { CODES_DEPARTEMENTS, MODELES_MOYENNE, MODELES_MOYENNE_FRANCE, ajouterJours, modeleDisponible, pluieJusquaFinDuRun, pluieJusquaMinuit, pluiesMaximales, pointDepuisSerie, rafaleDeJour, rafaleJusquaFinDuRun, rafaleJusquaMinuit, type ModeleMeteo, type ModeleSource, type PluiePoints, type PointCarte, type Serie, type VentProche } from './previsions-modeles';

/**
 * Prévisions de la carte météo : les paquets départementaux publiés par les pipelines d'alertesmeteo-hub (branche `data`),
 * un fichier JSON par département avec, pour chaque commune, la prévision pas à pas :
 *   - AROME 0,01° de Météo-France (arome-meteofrance), pas horaire sur 48 h ;
 *   - HARMONIE-AROME du KNMI (harmonie), pas horaire sur 60 h ;
 *   - HARMONIE DINI 2 km du DMI (harmonie-dmi-2km), pas horaire sur 60 h, Pyrénées-Orientales seulement ;
 *   - CEP, ECMWF IFS (cep), et GFS de la NOAA (gfs), pas de 3 h sur 15 jours.
 * Aucun service tiers : on lit ces fichiers, on n'en garde que ce qui sert (un point par département, ~30 villes par département)
 * et on le met en cache (mémoire + disque) tant que le passage du modèle n'a pas changé.
 */
const BASES: Record<ModeleSource, string> = {
  arome: 'https://raw.githubusercontent.com/meteofrance66/arome-meteofrance/data',
  harmonie: 'https://raw.githubusercontent.com/meteofrance66/harmonie/data',
  harmonie2km: 'https://raw.githubusercontent.com/meteofrance66/harmonie-dmi-2km/data',
  arpege: 'https://raw.githubusercontent.com/meteofrance66/arpege-meteo-france/data',
  cep: 'https://raw.githubusercontent.com/meteofrance66/ECMWF/data',
  gfs: 'https://raw.githubusercontent.com/meteofrance66/GFS/data',
  aromeifs: 'https://data.alertes-meteo.com/modeles/AROME-IFS-2.5-km',
  arpege025: 'https://raw.githubusercontent.com/meteofrance66/ARPEGE-0.25/data',
  icon: 'https://data.alertes-meteo.com/modeles/ICON-GLOBAL-13-km',
  ukmo: 'https://data.alertes-meteo.com/modeles/UKMO-GLOBAL-10-km',
  aifs: 'https://raw.githubusercontent.com/meteofrance66/aifs/data',
  iconeu: 'https://raw.githubusercontent.com/meteofrance66/ICON-EU-7-km/data',
  iconch1: 'https://raw.githubusercontent.com/meteofrance66/ICON-CH-MeteoSwiss/data-ch1',
  iconch2: 'https://raw.githubusercontent.com/meteofrance66/ICON-CH-MeteoSwiss/data-ch2',
  wrf: 'https://gitlab.com/alertes-meteo-group/WRF-MeteoGalicia-12-km/-/raw/data',
};
/**
 * Modèles calculés aussi sur le VPS3.1 et servis par data.alertes-meteo.com. Pour chaque département, on lit la copie (VPS3.1
 * ou GitHub) qui va le plus loin dans le temps, donc pas tronquée ; à égalité celle qui a le plus de communes, puis le VPS3.1.
 * Une copie en retard de plus de 9 h sur l'autre (figée) passe après. La seconde sert de repli si le fichier manque ou
 * s'arrête avant ce qu'elle annonce.
 * AROME : la copie du VPS3.1 est réduite (4 départements, 30 h) ; GitHub (96 départements, 48 h) reste donc normalement lu.
 */
const COPIES_VPS: Partial<Record<ModeleSource, string>> = {
  arome: 'https://data.alertes-meteo.com/modeles/arome-meteofrance',
  harmonie: 'https://data.alertes-meteo.com/modeles/harmonie',
  harmonie2km: 'https://data.alertes-meteo.com/modeles/harmonie-dmi-2km',
  iconeu: 'https://data.alertes-meteo.com/modeles/ICON-EU-7-km',
};

const LIBELLES: Record<ModeleSource, string> = {
  arome: 'AROME 0,01° (Météo-France)',
  harmonie: 'HARMONIE-AROME (KNMI)',
  harmonie2km: 'HARMONIE DINI 2 km (DMI)',
  arpege: 'ARPEGE Europe 0,1° (Météo-France)',
  cep: 'CEP (ECMWF IFS)',
  gfs: 'GFS (NOAA)',
  aromeifs: 'AROME-IFS 2,5 km (Météo-France)',
  arpege025: 'ARPEGE 0,25° (Météo-France)',
  icon: 'ICON global 13 km (DWD)',
  ukmo: 'UKMO global 10 km (Met Office)',
  aifs: 'AIFS (ECMWF, IA)',
  iconeu: 'ICON-EU 7 km (DWD)',
  iconch1: 'ICON-CH1 1 km (MeteoSwiss)',
  iconch2: 'ICON-CH2 2 km (MeteoSwiss)',
  wrf: 'WRF-ARW 12 km (MeteoGalicia)',
};

/** Villes retenues par département (les plus peuplées d'abord, puis celles qui comblent les zones vides). */
const VILLES_PAR_DEPARTEMENT = 30;
/** Altitude maximale (m) du point qui représente un département sur la carte de France. */
const ALTITUDE_MAX_FRANCE = 500;
/** Rayon (km) autour d'une ville où l'on cherche la rafale la plus forte (Météo de la semaine). */
const RAYON_VENT_KM = 7;
const CANDIDATES_VILLES = 100;
/** Cartes de montagne : communes dont le point du modèle est à cette altitude (m) ou plus, quelques-unes par département. */
const ALTITUDE_MONTAGNE = 1000;
const VILLES_MONTAGNE_PAR_DEPARTEMENT = 8;
/** Durée pendant laquelle on ne redemande pas l'index (passage du modèle) au dépôt. */
const VALIDITE_INDEX_MS = 5 * 60_000;
const CONCURRENCE = 6;

interface Ville {
  code: string;
  nom: string;
  lat: number;
  lon: number;
  serie: Serie;
  /** Rafales autour de la ville (villes d'un département seulement). */
  vent?: VentProche;
  /** Ville à toujours afficher (retouche manuelle). */
  prioritaire?: boolean;
  /** Picto au plus près de la ville même en bord de frontière ou de côte (retouche manuelle). */
  placeExacte?: boolean;
  /** Altitude du point du modèle (communes de montagne). */
  altitude?: number;
  /** Commune sur une île (COMMUNES_ILES) : sa rafale ne compte pas dans celle du département. */
  ile?: boolean;
}

interface Extrait {
  runTime: string;
  /** Point du département sur la carte de France : la ville de VILLES_FRANCE, sinon la commune près du centre. */
  chef: Serie;
  chefCommune: { nom: string; lat: number; lon: number };
  villes: Ville[];
  /** Communes de montagne (point du modèle à 1 000 m ou plus), la plus peuplée d'abord ; vide hors montagne. */
  montagne: Ville[];
  /** Communes de relief selon l'altitude minimale du point du modèle (300, 500 et 2 000 m ; 1 000 m : `montagne`). */
  montagneAlt?: Record<number, Ville[]>;
  /** Communes dont le point du modèle est à 300, 500, 1 000 ou 2 000 m au plus (neige à basse altitude), la plus peuplée d'abord. */
  bassesAlt?: Record<number, Ville[]>;
  /** Pluie de tous les points de grille du département (une série par point) : cumul de la commune la plus arrosée. */
  pluiePoints?: PluiePoints;
  /** Rafale la plus forte des communes des îles (COMMUNES_ILES), alignée sur `chef.t` : écrite « Loc. » à côté de celle du département. */
  rafaleIles?: (number | null)[];
}

interface Colonnes {
  /** Nuages bas, moyens et hauts : -1 si le modèle ne les publie pas. */
  cloud_low_pct: number;
  cloud_mid_pct: number;
  cloud_high_pct: number;
  temperature_c: number;
  precipitation_mm: number;
  cloud_cover_pct: number;
  wind_direction_deg: number;
  wind_speed_kmh: number;
  wind_gust_kmh: number;
  visibility_km: number;
  thunder_risk_code: number;
  snowfall_mm: number;
}

interface FichierDepartement {
  columns: { values: string[] };
  communes: [string, string, string[], number, number, number, number][];
  /** [indice du modèle, latitude, longitude, altitude (m)] par point de grille. */
  points?: [number, number, number, number][];
  forecast: [string, (number | null)[][]][];
}

/**
 * Fichier départemental d'ICON-EU : un autre format que les modèles de Météo-France (instants en secondes, valeurs rangées par commune,
 * cinq colonnes seulement, ni population ni altitude).
 */
interface FichierIconEu {
  time: number[];
  columns: string[];
  communes: Record<string, { name: string; latitude: number; longitude: number; values: (number | null)[][] }>;
}

/** Population et altitude des communes d'un département (celles du fichier AROME, mêmes codes INSEE), gardées en mémoire. */
const referencesCommunes = new Map<string, Promise<Map<string, { population: number; altitude: number }>>>();
function referenceCommunes(dep: string): Promise<Map<string, { population: number; altitude: number }>> {
  const connue = referencesCommunes.get(dep);
  if (connue) return connue;
  const lecture = (async () => {
    const f = (await lireDepartement('arome', dep)) as FichierDepartement;
    return new Map(f.communes.map(([code, , , population, , , pointId]) => [code, { population, altitude: f.points?.[pointId]?.[3] ?? 0 }]));
  })();
  referencesCommunes.set(dep, lecture);
  lecture.catch(() => referencesCommunes.delete(dep));
  return lecture;
}

/** Fichier ICON-EU ramené au format commun (un point de grille par commune). */
async function depuisIconEu(f: FichierIconEu, dep: string): Promise<FichierDepartement> {
  const reference = await referenceCommunes(dep);
  const codes = Object.keys(f.communes);
  const noms: Record<string, string> = { temperature_2m: 'temperature_c', precipitation: 'precipitation_mm', wind_speed_10m: 'wind_speed_kmh', wind_gusts_10m: 'wind_gust_kmh', cloud_cover: 'cloud_cover_pct' };
  return {
    columns: { values: f.columns.map((c) => noms[c] ?? c) },
    communes: codes.map((code, i) => [code, f.communes[code].name, [], reference.get(code)?.population ?? 0, f.communes[code].latitude, f.communes[code].longitude, i]),
    points: codes.map((code, i) => [i, f.communes[code].latitude, f.communes[code].longitude, reference.get(code)?.altitude ?? 0]),
    forecast: f.time.map((t, k) => [new Date(t * 1000).toISOString().replace('.000Z', 'Z'), codes.map((code) => f.communes[code].values[k] ?? [])]),
  };
}

/**
 * Caches en mémoire, partagés via globalThis : Next compile le préchauffage (instrumentation.ts) et les routes de l'API dans des
 * paquets séparés, donc ce module peut exister en deux exemplaires ; sans partage, le préchauffage remplirait une copie inutilisée.
 */
const caches = ((globalThis as { __cacheCarteMeteo?: unknown }).__cacheCarteMeteo ??= {
  /** Modèles de la moyenne France : préchauffés, toujours prêts (96 départements par modèle). */
  memoire: new Map<string, Extrait>(),
  /** Autres modèles (ICON, UKMO, AIFS…) : une carte de France et quelques départements à la fois ; le reste est relu sur le disque. */
  autres: new Reserve<string, Extrait>(120),
  /** Lectures en cours : plusieurs requêtes simultanées pour le même département n'ouvrent qu'un seul téléchargement. */
  enCours: new Map<string, Promise<Extrait>>(),
  indexCourant: new Map<string, { t: number; copie: Copie }>(),
}) as { memoire: Map<string, Extrait>; autres: Map<string, Extrait>; enCours: Map<string, Promise<Extrait>>; indexCourant: Map<string, { t: number; copie: Copie }> };
const { memoire, autres, enCours, indexCourant } = caches;
// Partager aussi les échecs : une source absente ne doit pas être interrogée
// à nouveau pour chacun des 96 départements ni par chaque carte ouverte.
const etatIndex = ((globalThis as { __etatIndexMeteo?: unknown }).__etatIndexMeteo ??= {
  enCours: new Map<string, Promise<Copie | null>>(),
  echecs: new Map<string, number>(),
}) as { enCours: Map<string, Promise<Copie | null>>; echecs: Map<string, number> };
const dossierCache = join(tmpdir(), 'outils-carte-meteo');
/** Version du format des extraits : à changer quand « extraire » évolue (les fichiers des versions précédentes sont purgés). */
const VERSION_CACHE = 'v29'; // v29 : rafales des îles à part (« Loc. »), plus dans celle du département ; // v28 : rafales entre celle de la ville et la plus forte à 7 km ; // v27 : rafales dans les 7 km autour des villes (Météo de la semaine) ; // v26 : grandes villes du département toujours retenues ; // v25 : altitude des points de grille de la pluie (cumul « à X m et moins ») ; // v24 : communes basses (relief « et moins », neige à basse altitude) ; // v23 : pluie de tous les points de grille du département (commune la plus arrosée) ; // v22 : après-midi = 15 h à 18 h, température moyenne ; // v21 : séries au pas de 6 h (CEP au-delà de J+6, AIFS) ramenées au pas de 3 h ; v20 : rafales et vent des villes de vallée = point de plaine voisin (plus celui de la grille en altitude) ; v19 : altitude des villes du département (classement côte / terres / reliefs) ; v18 : communes de relief à 300, 500 et 2 000 m (cartes de risque) ; // v15 : température des villes de montagne ramenée à l'altitude du village (retouches) ; v14 : rafale du département = la plus forte de ses communes de plaine
let purgeFaite = false;

/** Supprime les extraits d'anciennes versions restés sur le disque (une seule fois par démarrage). */
async function purgerAnciensExtraits(): Promise<void> {
  if (purgeFaite) return;
  purgeFaite = true;
  try {
    const fichiers = await readdir(dossierCache);
    await Promise.all(fichiers.filter((f) => f.endsWith('.json') && !f.endsWith(`-${VERSION_CACHE}.json`)).map((f) => unlink(join(dossierCache, f)).catch(() => {})));
  } catch {
    // Dossier absent : rien à purger.
  }
}

async function recuperer(url: string, delaiMs: number): Promise<Response> {
  let derniere: unknown = null;
  for (let essai = 1; essai <= 3; essai++) {
    try {
      const reponse = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(delaiMs) });
      if (reponse.ok) return reponse;
      derniere = new Error(`${url} : ${reponse.status}`);
      if (reponse.status === 404) break;
    } catch (e) {
      derniere = e;
    }
    await new Promise((r) => setTimeout(r, essai * 600));
  }
  throw derniere instanceof Error ? derniere : new Error(String(derniere));
}

/** Ce que l'index d'une copie annonce. */
interface Copie {
  base: string;
  /** « passage|publication » : change quand les données de la copie changent (clé des caches). */
  version: string;
  /** Heure du passage du modèle, en millisecondes ; 0 si l'index ne la donne pas. */
  passage: number;
  /** Dernière échéance annoncée (passage + heures demandées), en millisecondes ; 0 si l'index ne la donne pas. */
  fin: number;
  /** Départements publiés ; null si l'index ne les liste pas. */
  departements: Record<string, { communes?: number }> | null;
}

/** Index d'une copie, relu au plus toutes les 5 min ; en cas d'échec on garde le dernier connu et on patiente 1 min. */
async function lireCopie(modele: ModeleSource, base: string): Promise<Copie | null> {
  const connu = indexCourant.get(base);
  if (connu && Date.now() - connu.t < VALIDITE_INDEX_MS) return connu.copie;
  const echec = etatIndex.echecs.get(base);
  if (echec && Date.now() - echec < 60_000) return connu?.copie ?? null;
  const enLecture = etatIndex.enCours.get(base);
  if (enLecture) return enLecture;
  const lecture = telechargerIndex(modele, base).finally(() => etatIndex.enCours.delete(base));
  etatIndex.enCours.set(base, lecture);
  return lecture;
}

async function telechargerIndex(modele: ModeleSource, base: string): Promise<Copie | null> {
  try {
    const index = (await (await recuperer(`${base}/index.json`, 15_000)).json()) as {
      model?: { run_time?: string; forecast_hours_requested?: number } | string;
      model_run?: string;
      generated_at?: string;
      departments?: Record<string, { communes?: number }>;
    };
    // Version des données = passage du modèle + date de publication : les pipelines publient d'abord un passage tronqué
    // (ex. GFS sur 5 jours) puis le complètent sous le même run_time ; sans generated_at, le cache gardait la version tronquée.
    // ICON-EU a publié son passage dans `model_run` (et `model` était un simple nom).
    const infos = typeof index.model === 'object' ? index.model : undefined;
    const passage = typeof index.model === 'object' ? infos?.run_time : index.model_run;
    const version = [passage, index.generated_at].filter(Boolean).join('|');
    if (version) {
      const t = Date.parse(passage ?? '') || 0;
      const fin = t ? t + (infos?.forecast_hours_requested ?? 0) * 3_600_000 : 0;
      const copie: Copie = { base, version, passage: t, fin, departements: index.departments ?? null };
      indexCourant.set(base, { t: Date.now(), copie });
      etatIndex.echecs.delete(base);
      return copie;
    }
  } catch (e) {
    console.error('Carte météo : index indisponible', modele, base, e);
  }
  etatIndex.echecs.set(base, Date.now());
  return indexCourant.get(base)?.copie ?? null;
}

/** Adresses d'un modèle, le VPS3.1 d'abord (il gagne les égalités). */
const basesDe = (modele: ModeleSource): string[] => [COPIES_VPS[modele], BASES[modele]].filter((b): b is string => !!b);

/** Retard de passage au-delà duquel une copie est considérée comme figée (les deux sont publiées toutes les 3 h). */
const RETARD_PERIME_MS = 9 * 3_600_000;

/**
 * Copies d'un modèle dont l'index répond, la meilleure d'abord. Avec `dep` : celles qui publient ce département, les copies
 * figées après, puis la plus loin dans le temps devant. Sans `dep` (passage du modèle) : la plus étendue devant.
 */
async function copiesClassees(modele: ModeleSource, dep?: string): Promise<Copie[]> {
  const lues = (await Promise.all(basesDe(modele).map((b) => lireCopie(modele, b)))).filter((c): c is Copie => !!c);
  const taille = (c: Copie) => (dep ? (c.departements?.[dep]?.communes ?? 0) : Object.keys(c.departements ?? {}).length);
  const candidates = lues.filter((c) => lues.length < 2 || !dep || !c.departements || dep in c.departements);
  const recent = Math.max(0, ...candidates.map((c) => c.passage));
  const figee = (c: Copie) => (recent - c.passage > RETARD_PERIME_MS ? 1 : 0);
  return candidates.sort((a, b) =>
    dep ? figee(a) - figee(b) || b.fin - a.fin || taille(b) - taille(a) : taille(b) - taille(a) || figee(a) - figee(b) || b.fin - a.fin,
  );
}

/** Passage en cours (run_time et publication) de la copie qui serait lue ; null si aucun index n'a encore répondu. */
export async function passageCourant(modele: ModeleSource, dep?: string): Promise<string | null> {
  return (await copiesClassees(modele, dep))[0]?.version ?? null;
}

/** Dernière échéance d'un fichier départemental, en millisecondes. */
function finFichier(f: FichierDepartement | FichierIconEu): number {
  const fin = 'time' in f ? (f.time.at(-1) ?? 0) * 1000 : Date.parse(f.forecast.at(-1)?.[0] ?? '');
  return Number.isFinite(fin) ? fin : 0;
}

/**
 * Fichier d'un département : la copie la mieux classée, ou la suivante si elle ne répond pas. Si son fichier s'arrête avant
 * ce que la suivante annonce (publication tronquée), on lit aussi la suivante et on garde le plus long des deux.
 */
export async function lireDepartement(modele: ModeleSource, dep: string): Promise<FichierDepartement | FichierIconEu> {
  const lire = async (base: string) => (await (await recuperer(`${base}/departements/${dep}.json`, 60_000)).json()) as FichierDepartement | FichierIconEu;
  if (!COPIES_VPS[modele]) return lire(BASES[modele]);
  const copies = await copiesClassees(modele, dep);
  const bases = copies.map((c) => c.base);
  // En dernier recours, les copies écartées ou dont l'index n'a pas répondu.
  bases.push(...basesDe(modele).filter((b) => !bases.includes(b)));
  let erreur: unknown = null;
  for (let i = 0; i < bases.length; i++) {
    try {
      const fichier = await lire(bases[i]);
      const suivante = copies[i + 1];
      const actuelle = copies[i];
      if (!suivante || finFichier(fichier) >= suivante.fin || (actuelle && actuelle.passage - suivante.passage > RETARD_PERIME_MS)) return fichier;
      const autre = await lire(suivante.base).catch(() => null);
      return autre && finFichier(autre) > finFichier(fichier) ? autre : fichier;
    } catch (e) {
      erreur = e;
    }
  }
  throw erreur;
}

const indice = (colonnes: string[], nom: string) => {
  const i = colonnes.indexOf(nom);
  if (i < 0) throw new Error(`Colonne ${nom} absente`);
  return i;
};

const distance = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  Math.hypot((a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180), a.lat - b.lat);

/**
 * Série au pas de 6 h (AIFS) ramenée au pas de 3 h : aucune échéance ne tombe sinon entre 14 h et 18 h (13 h et 19 h à Paris).
 * Température, nuages, vent : interpolation linéaire ; direction, orage, visibilité : valeur de l'échéance précédente ;
 * pluie et neige (cumuls de chaque pas) : partagées à parts égales entre les deux demi-pas.
 */
function etalerPas(serie: Serie): Serie {
  const ms = serie.t.map((t) => Date.parse(t));
  const trou = ms.some((m, i) => i > 0 && m - ms[i - 1] > 4 * 3_600_000);
  if (!trou) return serie;
  const champs = Object.keys(serie).filter((k) => k !== 't') as (keyof Serie)[];
  const sortie: Record<string, unknown[]> = { t: [] };
  for (const k of champs) sortie[k] = [];
  const lineaires = new Set(['temp', 'nuages', 'vent', 'nuagesHauts', 'nuagesBasMoyens']);
  const cumuls = new Set(['pluie', 'neige']);
  serie.t.forEach((t, i) => {
    const gap = i > 0 ? ms[i] - ms[i - 1] : 0;
    if (gap > 4 * 3_600_000) {
      sortie.t.push(new Date(ms[i - 1] + gap / 2).toISOString().replace('.000Z', 'Z'));
      for (const k of champs) {
        const tab = serie[k] as (number | null)[];
        const a = tab[i - 1];
        const b = tab[i];
        let v: number | null;
        if (lineaires.has(k)) v = a != null && b != null ? Math.round(((a + b) / 2) * 10) / 10 : (b ?? a);
        else if (cumuls.has(k)) v = b != null ? Math.round((b / 2) * 100) / 100 : null;
        else v = a;
        sortie[k].push(v);
      }
    }
    sortie.t.push(t);
    for (const k of champs) {
      const tab = serie[k] as (number | null)[];
      sortie[k].push(gap > 4 * 3_600_000 && cumuls.has(k) && tab[i] != null ? Math.round(((tab[i] as number) / 2) * 100) / 100 : tab[i]);
    }
  });
  return sortie as unknown as Serie;
}

/** Séries d'un point du fichier (colonnes de `valeurs` : voir « columns.values »). */
function serieDuPoint(fichier: FichierDepartement, c: Colonnes, pointId: number): Serie {
  const valeur = (etape: (number | null)[][], col: number) => {
    const v = etape[pointId]?.[col];
    return typeof v === 'number' ? v : null;
  };
  const etapes = fichier.forecast;
  return etalerPas({
    t: etapes.map(([t]) => t),
    temp: etapes.map(([, v]) => valeur(v, c.temperature_c)),
    pluie: etapes.map(([, v]) => valeur(v, c.precipitation_mm)),
    nuages: etapes.map(([, v]) => valeur(v, c.cloud_cover_pct)),
    ...(c.cloud_high_pct >= 0 && c.cloud_low_pct >= 0 && c.cloud_mid_pct >= 0
      ? {
          nuagesHauts: etapes.map(([, v]) => valeur(v, c.cloud_high_pct)),
          nuagesBasMoyens: etapes.map(([, v]) => {
            const bas = valeur(v, c.cloud_low_pct);
            const moyens = valeur(v, c.cloud_mid_pct);
            return bas == null || moyens == null ? null : Math.max(bas, moyens);
          }),
        }
      : {}),
    direction: etapes.map(([, v]) => valeur(v, c.wind_direction_deg)),
    vent: etapes.map(([, v]) => valeur(v, c.wind_speed_kmh)),
    rafale: etapes.map(([, v]) => valeur(v, c.wind_gust_kmh)),
    orage: etapes.map(([, v]) => valeur(v, c.thunder_risk_code)),
    neige: etapes.map(([, v]) => valeur(v, c.snowfall_mm)),
    visibilite: etapes.map(([, v]) => valeur(v, c.visibility_km)),
  });
}

/** `n` villes bien réparties : les `imposees` (sinon la plus peuplée) d'abord, puis celle qui comble le mieux les zones vides. */
function repartir<T extends { lat: number; lon: number }>(liste: T[], n: number, imposees: T[] = []): T[] {
  if (liste.length <= n) return liste;
  const choisies = imposees.length ? imposees.slice(0, n) : [liste[0]];
  while (choisies.length < n) {
    let meilleure: T | null = null;
    let score = -1;
    liste.forEach((v, rang) => {
      if (choisies.includes(v)) return;
      const s = Math.min(...choisies.map((c) => distance(c, v))) / (1 + rang) ** 0.1;
      if (s > score) {
        score = s;
        meilleure = v;
      }
    });
    if (!meilleure) break;
    choisies.push(meilleure);
  }
  return liste.filter((v) => choisies.includes(v));
}

/**
 * Retouches à la main de la liste des villes d'un département (noms exacts) : villes à toujours garder, villes à écarter,
 * villes dont le picto reste au plus près de la ville en bord de frontière ou de côte (`exactes` ; les villes gardées
 * le sont d'office), et position du village (lat, lon) quand le point des données en est loin (`centres` : grandes
 * communes de montagne, où le point est au milieu du territoire communal).
 */
const VILLES_RETOUCHEES: Record<string, { garder?: string[]; ecarter?: string[]; exactes?: string[]; centres?: Record<string, [number, number]>; altitudes?: Record<string, number> }> = {
  '66': {
    garder: ['Ille-sur-Têt', 'Bourg-Madame', 'Prats-de-Mollo-la-Preste', 'Le Barcarès', 'Saint-Cyprien', 'Rivesaltes'],
    ecarter: ['Corbère', 'Osséja', 'Caudiès-de-Fenouillèdes'],
    exactes: ['Prats-de-Mollo-la-Preste', 'Banyuls-sur-Mer'],
    centres: { 'Prats-de-Mollo-la-Preste': [42.4044, 2.4794], 'Banyuls-sur-Mer': [42.4833, 3.1289] },
    // Altitude du village : le point de grille d'une grande commune de montagne est bien plus haut (Prats-de-Mollo : le modèle donnait des maximales très froides).
    altitudes: { 'Prats-de-Mollo-la-Preste': 750, 'Céret': 150, 'Amélie-les-Bains-Palalda': 230 },
  },
};

/** Température ramenée à l'altitude du village quand le point de grille est plus haut (gradient de 0,65°C par 100 m, au plus 8°C). */
function serieALAltitude(serie: Serie, altitudeGrille: number, altitudeVillage?: number): Serie {
  if (altitudeVillage == null || altitudeGrille <= altitudeVillage) return serie;
  const correction = Math.min(8, ((altitudeGrille - altitudeVillage) * 0.65) / 100);
  const temp = serie.temp.map((t) => (t == null ? t : Math.round((t + correction) * 10) / 10));
  // La neige du point de grille (en altitude) ne tombe pas au village : au-dessus de 2°C à son altitude, c'est de la pluie.
  const neige = serie.neige.map((n, i) => ((temp[i] ?? -99) > 2 ? 0 : n));
  return { ...serie, temp, neige };
}

function extraire(dep: string, fichier: FichierDepartement, runTime: string): Extrait {
  const cols = fichier.columns.values;
  const c: Colonnes = {
    temperature_c: indice(cols, 'temperature_c'),
    precipitation_mm: indice(cols, 'precipitation_mm'),
    cloud_cover_pct: indice(cols, 'cloud_cover_pct'),
    // Absente d'ICON-EU : pas de direction du vent.
    wind_direction_deg: cols.indexOf('wind_direction_deg'),
    wind_speed_kmh: indice(cols, 'wind_speed_kmh'),
    // Absente d'AIFS : pas de rafales (valeurs nulles).
    wind_gust_kmh: cols.indexOf('wind_gust_kmh'),
    // Absente d'ARPEGE : pas de visibilité (valeurs nulles, pas de brouillard déduit de la visibilité).
    visibility_km: cols.indexOf('visibility_km'),
    // Absente du HARMONIE DINI du DMI : pas de risque d'orage (valeurs nulles).
    thunder_risk_code: cols.indexOf('thunder_risk_code'),
    cloud_low_pct: cols.indexOf('cloud_low_pct'),
    cloud_mid_pct: cols.indexOf('cloud_mid_pct'),
    cloud_high_pct: cols.indexOf('cloud_high_pct'),
    // Absente d'ICON-EU : pas de neige (valeurs nulles).
    snowfall_mm: cols.indexOf('snowfall_mm'),
  };
  const communes = fichier.communes
    .filter((x) => typeof x[6] === 'number')
    .map(([code, nom, , population, lat, lon, pointId]) => ({ code, nom, population, lat, lon, pointId }))
    .sort((a, b) => b.population - a.population);
  if (!communes.length) throw new Error(`Département ${dep} sans commune`);

  // Point du département (carte de France) : la commune la plus proche de son centre, mais jamais au-dessus de 500 m
  // (altitude du point de grille du modèle). Département sans commune assez basse : la plus basse.
  const centre = COORDS_DEPARTEMENTS[dep];
  const altitude = (pointId: number) => fichier.points?.[pointId]?.[3] ?? 0;
  const basses = communes.filter((x) => altitude(x.pointId) <= ALTITUDE_MAX_FRANCE);
  const plusBasse = communes.reduce((a, b) => (altitude(b.pointId) < altitude(a.pointId) ? b : a));
  const auCentre = basses.length === 0 ? plusBasse : centre ? basses.reduce((a, b) => (distance(centre, b) < distance(centre, a) ? b : a)) : basses[0];
  // Ville du picto de la carte de France (Marseille, Toulouse…), sauf si son point de grille est trop haut.
  const nommee = communes.find((x) => x.nom === VILLES_FRANCE[dep] && altitude(x.pointId) <= ALTITUDE_MAX_VILLE_FRANCE);
  const chefCommune = nommee ?? auCentre;

  const retouche = VILLES_RETOUCHEES[dep];
  const gardees = communes.filter((x) => retouche?.garder?.includes(x.nom));
  // Grandes villes : toujours retenues, les autres comblent les vides.
  const grandes = communes.filter((x) => rangGrandeVille(x.nom, dep) < Infinity && !gardees.includes(x) && !retouche?.ecarter?.includes(x.nom));
  const candidates = communes.filter((x) => !retouche?.ecarter?.includes(x.nom) && !gardees.includes(x) && !grandes.includes(x)).slice(0, CANDIDATES_VILLES);
  const choisies = [...gardees, ...repartir([...grandes, ...candidates], VILLES_PAR_DEPARTEMENT - gardees.length, grandes)].sort((a, b) => b.population - a.population);
  // Ville de vallée dont le point de grille est en altitude (grille grossière, ex. CEP : Prades, Arles-sur-Tech, Vernet sur un point
  // à 1 245 m) : le vent et les rafales d'altitude (140 km/h) ne sont pas ceux de la ville. On prend ceux du point de plaine le
  // plus proche (500 m au plus), s'il est à moins de 0,4° ; les communes de montagne ont leurs propres cartes (`montagne`).
  const pointsBas = communes.filter((x) => altitude(x.pointId) <= ALTITUDE_MAX_FRANCE);
  const ventDeVallee = (v: (typeof communes)[number], serie: Serie): Serie => {
    if (altitude(v.pointId) <= ALTITUDE_MAX_FRANCE || !pointsBas.length) return serie;
    const proche = pointsBas.reduce((a, b) => (distance(v, b) < distance(v, a) ? b : a));
    if (distance(v, proche) > 0.4) return serie;
    const bas = serieDuPoint(fichier, c, proche.pointId);
    return { ...serie, rafale: bas.rafale, vent: bas.vent, direction: bas.direction };
  };
  // Météo de la semaine : la moyenne entre la rafale du centre et la plus forte des points du modèle dans les 7 km. Le point du centre est souvent
  // abrité (Perpignan : 60 km/h annoncés, 69 mesurés à la station de l'aéroport), le plus venté exagère (100 au lieu de 80 à 90). Les points bien plus hauts que la ville sont écartés.
  const ventProche = (v: (typeof communes)[number]): VentProche => {
    const deVallee = altitude(v.pointId) > ALTITUDE_MAX_FRANCE && pointsBas.length ? pointsBas.reduce((a, b) => (distance(v, b) < distance(v, a) ? b : a)) : null;
    const depart = deVallee && distance(v, deVallee) <= 0.4 ? deVallee : v;
    const plafond = Math.min(altitude(depart.pointId) + 150, depart === v ? Infinity : ALTITUDE_MAX_FRANCE);
    const ids = [...new Set([depart.pointId, ...communes.filter((x) => distance(v, x) <= RAYON_VENT_KM / 111 && altitude(x.pointId) <= plafond).map((x) => x.pointId)])];
    const vent: VentProche = { t: [], rafale: [], direction: [] };
    for (const [t, valeurs] of fichier.forecast) {
      let k = -1;
      for (const id of ids) {
        const r = valeurs[id]?.[c.wind_gust_kmh];
        if (typeof r === 'number' && (k < 0 || r > (valeurs[k][c.wind_gust_kmh] as number))) k = id;
      }
      const d = k < 0 ? null : valeurs[k][c.wind_direction_deg];
      vent.t.push(t);
      const centre = valeurs[depart.pointId]?.[c.wind_gust_kmh];
      const forte = k < 0 ? null : (valeurs[k][c.wind_gust_kmh] as number);
      vent.rafale.push(forte == null || typeof centre !== 'number' ? forte : (forte + centre) / 2);
      vent.direction.push(typeof d === 'number' ? d : null);
    }
    return vent;
  };
  const villes = choisies.map((v) => ({
    code: v.code,
    nom: v.nom,
    lat: retouche?.centres?.[v.nom]?.[0] ?? v.lat,
    lon: retouche?.centres?.[v.nom]?.[1] ?? v.lon,
    serie: ventDeVallee(v, serieALAltitude(serieDuPoint(fichier, c, v.pointId), altitude(v.pointId), retouche?.altitudes?.[v.nom])),
    vent: ventProche(v),
    ...(gardees.includes(v) ? { prioritaire: true } : {}),
    ...(gardees.includes(v) || retouche?.exactes?.includes(v.nom) ? { placeExacte: true } : {}),
    // Altitude de la ville (retouche manuelle, sinon point du modèle) : sert à classer côte / terres / reliefs dans le texte des vidéos.
    altitude: retouche?.altitudes?.[v.nom] ?? Math.round(altitude(v.pointId) / 10) * 10,
    ...(COMMUNES_ILES.has(v.code) ? { ile: true } : {}),
  }));
  // Montagne : les communes les plus peuplées au-dessus de 1 000 m (stations, villages), bien réparties sur les massifs.
  const hautes = communes.filter((x) => altitude(x.pointId) >= ALTITUDE_MONTAGNE).slice(0, CANDIDATES_VILLES);
  const montagne = repartir(hautes, VILLES_MONTAGNE_PAR_DEPARTEMENT).map((v) => ({
    code: v.code,
    nom: v.nom,
    lat: v.lat,
    lon: v.lon,
    serie: serieDuPoint(fichier, c, v.pointId),
    altitude: Math.round(altitude(v.pointId) / 10) * 10,
  }));
  // Relief à d'autres altitudes (cartes de risque) : mêmes règles que la montagne, avec un autre seuil d'altitude minimale.
  const montagneAlt: Record<number, typeof montagne> = {};
  for (const seuil of [300, 500, 2000]) {
    const plus = communes.filter((x) => altitude(x.pointId) >= seuil).slice(0, CANDIDATES_VILLES);
    montagneAlt[seuil] = repartir(plus, VILLES_MONTAGNE_PAR_DEPARTEMENT).map((v) => ({
      code: v.code,
      nom: v.nom,
      lat: v.lat,
      lon: v.lon,
      serie: serieDuPoint(fichier, c, v.pointId),
      altitude: Math.round(altitude(v.pointId) / 10) * 10,
    }));
  }
  // Relief « et moins » (neige à basse altitude) : mêmes règles, avec une altitude maximale du point du modèle.
  const bassesAlt: Record<number, typeof montagne> = {};
  for (const seuil of [300, 500, 1000, 2000]) {
    const moins = communes.filter((x) => altitude(x.pointId) <= seuil).slice(0, CANDIDATES_VILLES);
    bassesAlt[seuil] = repartir(moins, VILLES_MONTAGNE_PAR_DEPARTEMENT).map((v) => ({
      code: v.code,
      nom: v.nom,
      lat: v.lat,
      lon: v.lon,
      serie: serieDuPoint(fichier, c, v.pointId),
      altitude: Math.round(altitude(v.pointId) / 10) * 10,
    }));
  }
  // Carte de France : la rafale du département est la plus forte de ses communes de plaine (point du modèle à 500 m au plus),
  // à chaque échéance, avec le vent et la direction de cette commune. Un seul point (Perpignan) est souvent plus abrité que la
  // plaine et la côte : la tramontane (65 km/h à Banyuls, 36 au point de Perpignan) n'apparaissait pas. Températures, ciel et
  // pluie restent ceux de la ville affichée. Les îles (Belle-Île, Ouessant, Ré…) n'y comptent pas : leur rafale, bien plus forte qu'en
  // terre ferme (120 km/h au Palais pour 60 à 80 sur la côte du Morbihan), est gardée à part (`rafaleIles`) et écrite « Loc. ».
  const chef = serieDuPoint(fichier, c, chefCommune.pointId);
  const surIle = (v: (typeof communes)[number]) => COMMUNES_ILES.has(v.code);
  const idsIles = [...new Set(communes.filter((v) => surIle(v) && altitude(v.pointId) <= ALTITUDE_MAX_FRANCE).map((v) => v.pointId))];
  const seriesIles = idsIles.map((id) => serieDuPoint(fichier, c, id));
  const rafaleIles = seriesIles.length
    ? chef.rafale.map((_, i) => seriesIles.reduce<number | null>((m, s) => (s.rafale[i] != null && (m == null || s.rafale[i]! > m) ? s.rafale[i]! : m), null))
    : undefined;
  const plaine = [chefCommune, ...choisies.filter((v) => v !== chefCommune && !surIle(v))]
    .filter((v) => altitude(v.pointId) <= ALTITUDE_MAX_FRANCE)
    .map((v) => (v === chefCommune ? chef : serieDuPoint(fichier, c, v.pointId)));
  if (plaine.length > 1) {
    chef.rafale = chef.rafale.map((_, i) => {
      let meilleure = null as Serie | null;
      for (const s of plaine) if (s.rafale[i] != null && (meilleure == null || s.rafale[i]! > meilleure.rafale[i]!)) meilleure = s;
      if (meilleure && meilleure !== chef) {
        chef.direction[i] = meilleure.direction[i];
        chef.vent[i] = meilleure.vent[i];
      }
      return meilleure?.rafale[i] ?? null;
    });
  }
  // Pluie de tous les points de grille du département (communes d'un même point comptées une fois), au même pas que les villes :
  // sert au cumul de la commune la plus arrosée (carte de France par département).
  const echeances = fichier.forecast.map(([t]) => t);
  const idsPluie = [...new Set(communes.map((x) => x.pointId))];
  const pluies = idsPluie.map((id) =>
    etalerPas({ t: echeances, pluie: fichier.forecast.map(([, v]) => (typeof v[id]?.[c.precipitation_mm] === 'number' ? (v[id][c.precipitation_mm] as number) : null)) } as unknown as Serie)
  );
  // Altitude de chaque point de grille (dans le même ordre) : le cumul peut être limité aux communes « à X m et moins ».
  const pluiePoints: PluiePoints | undefined = pluies.length ? { t: pluies[0].t, pluie: pluies.map((x) => x.pluie), altitudes: idsPluie.map(altitude) } : undefined;
  return {
    runTime,
    chef,
    chefCommune: { nom: chefCommune.nom, lat: chefCommune.lat, lon: chefCommune.lon },
    villes,
    montagne,
    montagneAlt,
    bassesAlt,
    ...(pluiePoints ? { pluiePoints } : {}),
    ...(rafaleIles ? { rafaleIles } : {}),
  };
}

async function lireDisque(cle: string): Promise<Extrait | null> {
  try {
    return JSON.parse(await readFile(join(dossierCache, `${cle}.json`), 'utf8')) as Extrait;
  } catch {
    return null;
  }
}

async function ecrireDisque(cle: string, extrait: Extrait): Promise<void> {
  try {
    await mkdir(dossierCache, { recursive: true });
    await purgerAnciensExtraits();
    await writeFile(join(dossierCache, `${cle}.json`), JSON.stringify(extrait));
  } catch {
    // Le cache disque est facultatif.
  }
}

/** Extrait d'un département pour le passage courant du modèle (mémoire, puis disque, puis dépôt GitHub). */
function extraitDepartement(modele: ModeleSource, dep: string): Promise<Extrait> {
  const cle = `${modele}-${dep}`;
  const deja = enCours.get(cle);
  if (deja) return deja;
  const lecture = lireExtraitDepartement(modele, dep).finally(() => enCours.delete(cle));
  enCours.set(cle, lecture);
  return lecture;
}

async function lireExtraitDepartement(modele: ModeleSource, dep: string): Promise<Extrait> {
  const cle = `${modele}-${dep}-${VERSION_CACHE}`;
  const runTime = await passageCourant(modele, dep);
  const reserve = MODELES_MOYENNE_FRANCE.includes(modele) ? memoire : autres;
  const enMemoire = reserve.get(cle);
  if (enMemoire && (!runTime || enMemoire.runTime === runTime)) return enMemoire;
  const surDisque = await lireDisque(cle);
  if (surDisque && (!runTime || surDisque.runTime === runTime)) {
    reserve.set(cle, allegerExtrait(surDisque));
    return surDisque;
  }
  try {
    const brut = await lireDepartement(modele, dep);
    const fichier = 'time' in brut ? await depuisIconEu(brut, dep) : brut;
    const extrait = allegerExtrait(extraire(dep, fichier, runTime ?? new Date().toISOString()));
    reserve.set(cle, extrait);
    await ecrireDisque(cle, extrait);
    return extrait;
  } catch (e) {
    // Dépôt injoignable : on resert le dernier extrait connu, même ancien, plutôt que d'afficher une erreur.
    const repli = enMemoire ?? surDisque;
    if (repli) return repli;
    throw e;
  }
}

/**
 * Préchauffe le cache d'un modèle : charge en mémoire (et sur disque) les 96 départements du passage courant, sans rien calculer.
 * Appelé en tâche de fond (prechauffage.ts) pour que le premier visiteur d'un nouveau passage n'attende pas les téléchargements.
 * Retourne le nombre de départements chargés ; les échecs seront retentés à la demande, comme d'habitude.
 */
export async function prechaufferModele(modele: ModeleSource): Promise<number> {
  // Moins de lectures simultanées que pour une requête de visiteur : le serveur est petit et partagé.
  const resultats = await enParallele(CODES_DEPARTEMENTS, 3, (dep) => extraitDepartement(modele, dep));
  return resultats.filter((r) => r.status === 'fulfilled').length;
}

async function enParallele<T, R>(liste: T[], limite: number, tache: (x: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const resultats: PromiseSettledResult<R>[] = new Array(liste.length);
  let suivant = 0;
  await Promise.all(
    Array.from({ length: Math.min(limite, liste.length) }, async () => {
      while (suivant < liste.length) {
        const i = suivant++;
        try {
          resultats[i] = { status: 'fulfilled', value: await tache(liste[i]) };
        } catch (reason) {
          resultats[i] = { status: 'rejected', reason };
        }
      }
    })
  );
  return resultats;
}

/** Une période peut être renseignée même sans température l’après-midi du premier jour. */
function aValeursPeriode(p: PointCarte): boolean {
  return [p.miniPeriode, p.maxiPeriode, p.pluiePeriode, p.neigePeriode, p.rafalePeriode].some((v) => v != null);
}

/** Prévisions des 96 départements pour un modèle et plusieurs jours (une seule lecture des fichiers) : null pour un jour sans donnée. */
export async function chargerPrevisionsCarteJours(
  modele: ModeleSource,
  datesISO: string[],
  apresMidiSeulement = false,
  /** Pluie sur une période : du jour demandé à ce jour (inclus), voir pointDepuisSerie. */
  finPeriode?: string,
  /** Ajoute le cumul de la commune la plus arrosée de chaque département (cartes de pluie de la France), voir pluiesMaximales. */
  pluieMax = false,
  /** Avec `pluieMax` : seules les communes à cette altitude (m) ou en dessous comptent (0 = toutes). */
  altitudePluie = 0
): Promise<Record<string, PointCarte[] | null>> {
  const resultats = await enParallele(CODES_DEPARTEMENTS, CONCURRENCE, (dep) => extraitDepartement(modele, dep));
  const sortie: Record<string, PointCarte[] | null> = Object.fromEntries(datesISO.map((d) => [d, [] as PointCarte[] | null]));
  let echecs = 0;
  resultats.forEach((r, i) => {
    const dep = CODES_DEPARTEMENTS[i];
    if (r.status === 'rejected') {
      echecs++;
      console.error('Carte météo : département indisponible', modele, dep, r.reason);
      return;
    }
    // Valeurs qui ne dépendent pas du jour demandé : calculées une fois par département (et non pour chacun des 17 jours).
    const series = [r.value.chef, ...r.value.villes.filter((v) => !v.ile).map((v) => v.serie)];
    // Rafale jusqu'à la fin du run : la plus forte de tout le département (toutes ses communes), pas seulement de la ville du point.
    let plusForte: { valeur: number | null; direction: number | null } | null = null;
    for (const serie of series) {
      const x = rafaleJusquaFinDuRun(serie);
      if (x.valeur != null && (plusForte == null || x.valeur > (plusForte.valeur ?? -1))) plusForte = x;
    }
    // Pluie jusqu'à la fin du run : le cumul le plus élevé du département.
    const cumuls = series.map(pluieJusquaFinDuRun).filter((v): v is number => v != null);
    // À partir de maintenant, jusqu'à minuit : même principe (rafale et pluie les plus fortes du département).
    let plusForteMinuit: { valeur: number | null; direction: number | null } | null = null;
    for (const serie of series) {
      const x = rafaleJusquaMinuit(serie);
      if (x.valeur != null && (plusForteMinuit == null || x.valeur > (plusForteMinuit.valeur ?? -1))) plusForteMinuit = x;
    }
    const cumulsMinuit = series.map(pluieJusquaMinuit).filter((v): v is number => v != null);
    for (const date of datesISO) {
      const { nom: ville, lat, lon } = r.value.chefCommune;
      const point = { ...pointDepuisSerie(dep, DEPARTEMENTS_FR[dep] ?? dep, r.value.chef, date, finPeriode), ville, lat, lon };
      if (plusForte) {
        point.rafaleRun = plusForte.valeur;
        point.directionRafaleRun = plusForte.direction;
      }
      if (cumuls.length) point.pluieRun = Math.max(...cumuls);
      if (plusForteMinuit) {
        point.rafaleMinuit = plusForteMinuit.valeur;
        point.directionRafaleMinuit = plusForteMinuit.direction;
      }
      if (cumulsMinuit.length) point.pluieMinuit = Math.max(...cumulsMinuit);
      // Îles : leurs rafales à part, pour l'écrire « Loc. » à côté de celle du département.
      if (r.value.rafaleIles) {
        const iles = pointDepuisSerie(dep, DEPARTEMENTS_FR[dep] ?? dep, { ...r.value.chef, rafale: r.value.rafaleIles }, date, finPeriode);
        Object.assign(point, { rafaleIlesMatin: iles.rafaleMatin, rafaleIlesApresMidi: iles.rafaleApresMidi, rafaleIlesJournee: iles.rafaleJournee, rafaleIlesSoiree: iles.rafaleSoiree ?? null, rafaleIlesNuit: iles.rafaleNuit ?? null });
      }
      // Cartes de pluie de la France : le cumul de la commune la plus arrosée du département, toutes ses communes comptées.
      if (pluieMax && r.value.pluiePoints) Object.assign(point, pluiesMaximales(r.value.pluiePoints, date, finPeriode, Date.now(), altitudePluie));
      if (finPeriode ? aValeursPeriode(point) : point.tempApresMidi != null || (!apresMidiSeulement && point.maxi != null)) (sortie[date] as PointCarte[]).push(point);
    }
  });
  for (const date of datesISO) if (!(sortie[date] as PointCarte[]).length) sortie[date] = null;
  if (echecs === CODES_DEPARTEMENTS.length) throw new Error(`${LIBELLES[modele]} : aucun département disponible`);
  return sortie;
}

/** Point d'une planche tendance : valeurs sur la période (pluie, neige, rafale, maxi, mini) et picto qui y domine (icônes Alertes Météo). */
export type PointTendance = PointCarte & { pictoPeriode: string | null };

/** Picto le plus fréquent d'une liste (à égalité, le premier dans l'ordre des jours). */
function pictoDominant(pictos: string[]): string | null {
  const comptes = new Map<string, number>();
  for (const p of pictos) comptes.set(p, (comptes.get(p) ?? 0) + 1);
  let meilleur: string | null = null;
  for (const [p, n] of comptes) if (meilleur == null || n > (comptes.get(meilleur) ?? 0)) meilleur = p;
  return meilleur;
}

/**
 * Planches tendances : pour chaque durée (2, 4… 16 jours), une valeur par département sur la période qui commence à `debutISO`
 * (pluie et neige cumulées, rafale la plus forte, maxi et mini), et le picto dominant d'après les pictos de chaque jour.
 * Une durée que la série ne couvre pas (à 85 % au moins) donne null aux valeurs et au picto.
 */
export async function chargerPrevisionsTendances(modele: ModeleSource, debutISO: string, durees: number[]): Promise<Record<number, PointTendance[] | null>> {
  const resultats = await enParallele(CODES_DEPARTEMENTS, CONCURRENCE, (dep) => extraitDepartement(modele, dep));
  const jours = Array.from({ length: Math.max(...durees) }, (_, k) => ajouterJours(debutISO, k));
  const sortie: Record<number, PointTendance[]> = Object.fromEntries(durees.map((d) => [d, []]));
  let echecs = 0;
  resultats.forEach((r, i) => {
    const dep = CODES_DEPARTEMENTS[i];
    if (r.status === 'rejected') {
      echecs++;
      console.error('Planches tendances : département indisponible', modele, dep, r.reason);
      return;
    }
    const { nom: ville, lat, lon } = r.value.chefCommune;
    const nom = DEPARTEMENTS_FR[dep] ?? dep;
    // Picto de chaque jour (null si le modèle n'a pas encore ce jour).
    const pictosJours = jours.map((date) => {
      const p = pointDepuisSerie(dep, nom, r.value.chef, date);
      if (p.nuagesJournee == null && p.pluieJournee == null) return null;
      return pictoDepuisPrevision({ code: p.codeJournee, nuages: p.nuagesJournee, pluie: p.pluieJournee, temperature: p.maxi, voile: p.voileJournee }, 'alertes') as string;
    });
    for (const duree of durees) {
      const point = { ...pointDepuisSerie(dep, nom, r.value.chef, debutISO, ajouterJours(debutISO, duree - 1)), ville, lat, lon };
      const valides = pictosJours.slice(0, duree).filter((x): x is string => x != null);
      sortie[duree].push({ ...point, pictoPeriode: valides.length >= duree * 0.85 ? pictoDominant(valides) : null });
    }
  });
  if (echecs === CODES_DEPARTEMENTS.length) throw new Error(`${LIBELLES[modele]} : aucun département disponible`);
  return sortie;
}

/** Zones géographiques des Pyrénées-Orientales (carte des cumuls de pluie) : nom et centre ; la commune du modèle la plus proche donne les valeurs. */
const ZONES_66: { nom: string; lat: number; lon: number }[] = [
  { nom: 'Côte Vermeille', lat: 42.483, lon: 3.129 },
  { nom: 'Salanque et littoral', lat: 42.75, lon: 3.02 },
  { nom: 'Plaine du Roussillon', lat: 42.7, lon: 2.89 },
  { nom: 'Aspres', lat: 42.55, lon: 2.78 },
  { nom: 'Vallespir', lat: 42.49, lon: 2.69 },
  { nom: 'Haut-Vallespir', lat: 42.4, lon: 2.48 },
  { nom: 'Fenouillèdes', lat: 42.8, lon: 2.5 },
  { nom: 'Conflent', lat: 42.57, lon: 2.4 },
  { nom: 'Capcir', lat: 42.57, lon: 2.07 },
  { nom: 'Cerdagne', lat: 42.45, lon: 1.97 },
];

/** Planches tendances du 66 découpé en 10 zones (une valeur par zone, d'après la commune du modèle la plus proche de son centre), par durée. */
export async function chargerZonesTendances(modele: ModeleSource, debutISO: string, durees: number[]): Promise<Record<number, PointTendance[] | null>> {
  const { villes, montagne } = await extraitDepartement(modele, '66');
  const communes = [...villes, ...montagne];
  const sortie: Record<number, PointTendance[]> = Object.fromEntries(durees.map((d) => [d, []]));
  ZONES_66.forEach((z, k) => {
    const ville = communes.reduce((a, b) => (distance(z, b) < distance(z, a) ? b : a));
    for (const duree of durees) {
      const point = pointDepuisSerie(`z66-${k + 1}`, z.nom, ville.serie, debutISO, ajouterJours(debutISO, duree - 1));
      sortie[duree].push({ ...point, ville: ville.nom, lat: z.lat, lon: z.lon, pictoPeriode: null });
    }
  });
  return sortie;
}

/**
 * Découpage automatique : chaque département en `n` zones (regroupement k-means des communes du modèle, initialisé du plus éloigné
 * au plus éloigné), une valeur par zone d'après la commune la plus proche de son centre. Pour la carte de pluie seulement :
 * le point ne porte que le cumul de la période (pas de picto), pour garder la page légère.
 */
export async function chargerZonesAutomatiques(modele: ModeleSource, debutISO: string, durees: number[], n: number): Promise<Record<number, PointTendance[] | null>> {
  const resultats = await enParallele(CODES_DEPARTEMENTS, CONCURRENCE, (dep) => extraitDepartement(modele, dep));
  const sortie: Record<number, PointTendance[]> = Object.fromEntries(durees.map((d) => [d, []]));
  let echecs = 0;
  resultats.forEach((r, i) => {
    const dep = CODES_DEPARTEMENTS[i];
    if (r.status === 'rejected') {
      echecs++;
      return;
    }
    const vus = new Set<string>();
    const communes = [...r.value.villes, ...r.value.montagne].filter((v) => !vus.has(v.code) && vus.add(v.code));
    if (communes.length === 0) return;
    const k = Math.min(n, communes.length);
    // Centres de départ : la commune la plus à l'ouest, puis à chaque fois la plus éloignée des centres déjà pris.
    let centres = [communes.reduce((a, b) => (b.lon < a.lon ? b : a))].map((v) => ({ lat: v.lat, lon: v.lon }));
    while (centres.length < k) {
      const loin = communes.reduce((a, b) => (Math.min(...centres.map((c) => distance(c, b))) > Math.min(...centres.map((c) => distance(c, a))) ? b : a));
      centres.push({ lat: loin.lat, lon: loin.lon });
    }
    let groupes: Ville[][] = [];
    for (let tour = 0; tour < 12; tour++) {
      groupes = centres.map(() => []);
      for (const v of communes) groupes[centres.reduce((m, c, j) => (distance(c, v) < distance(centres[m], v) ? j : m), 0)].push(v);
      centres = centres.map((c, j) => (groupes[j].length ? { lat: groupes[j].reduce((s, v) => s + v.lat, 0) / groupes[j].length, lon: groupes[j].reduce((s, v) => s + v.lon, 0) / groupes[j].length } : c));
    }
    const nomDep = DEPARTEMENTS_FR[dep] ?? dep;
    centres.forEach((c, j) => {
      if (!groupes[j].length) return;
      const ville = groupes[j].reduce((a, b) => (distance(c, b) < distance(c, a) ? b : a));
      for (const duree of durees) {
        const p = pointDepuisSerie(dep, nomDep, ville.serie, debutISO, ajouterJours(debutISO, duree - 1));
        // Toutes les valeurs de la période (pluie, rafales, maxi, mini, neige) de la commune la plus proche du centre de la zone.
        sortie[duree].push({ ...p, code: `${dep}-z${j + 1}`, nom: `${nomDep} (zone ${j + 1})`, ville: ville.nom, lat: c.lat, lon: c.lon, pictoPeriode: null } as PointTendance);
      }
    });
  });
  if (echecs === CODES_DEPARTEMENTS.length) throw new Error(`${LIBELLES[modele]} : aucun département disponible`);
  return sortie;
}

/** Séries de pluie et de vent des départements, pas à pas, pour les animations (images toutes les 1 ou 3 heures). */
export interface SeriesAnimation {
  /** Échéances (ISO UTC) et durée de chaque pas (heures). */
  t: string[];
  pasHeures: number;
  /** Par département (sa préfecture) : pluie du pas (mm), rafale (km/h) et direction d'où vient le vent (degrés), alignées sur `t`. */
  departements: { code: string; nom: string; lat: number; lon: number; pluie: (number | null)[]; rafale: (number | null)[]; direction: (number | null)[]; /** Température (°C) alignée sur `t`. */ temp?: (number | null)[]; /** Neige fraîche du pas (cm, environ 1 cm par mm d'eau), alignée sur `t`. */ neige?: (number | null)[] }[];
}

/** Pluie et vent des 96 départements de minuit (heure de Paris, environ) de `debutISO` jusqu'à `jours` jours plus tard. */
export async function chargerSeriesAnimation(modele: ModeleSource, debutISO: string, jours: number): Promise<SeriesAnimation> {
  const resultats = await enParallele(CODES_DEPARTEMENTS, CONCURRENCE, (dep) => extraitDepartement(modele, dep));
  const debut = Date.parse(`${debutISO}T00:00:00Z`) - 2 * 3600_000;
  const fin = debut + jours * 86_400_000;
  let reference: string[] | null = null;
  const departements: SeriesAnimation['departements'] = [];
  resultats.forEach((r, i) => {
    if (r.status === 'rejected') return;
    const dep = CODES_DEPARTEMENTS[i];
    const { chef, chefCommune } = r.value;
    const indices = chef.t.map((t, k) => ({ t: Date.parse(t), k })).filter(({ t }) => t > debut && t <= fin).map(({ k }) => k);
    if (!reference) reference = indices.map((k) => chef.t[k]);
    const index = new Map(chef.t.map((t, k) => [t, k]));
    const lire = (champ: (number | null)[]) => reference!.map((t) => champ[index.get(t) ?? -1] ?? null);
    departements.push({ code: dep, nom: DEPARTEMENTS_FR[dep] ?? dep, lat: chefCommune.lat, lon: chefCommune.lon, pluie: lire(chef.pluie), rafale: lire(chef.rafale), direction: lire(chef.direction), temp: lire(chef.temp) });
  });
  const t: string[] = reference ?? [];
  if (!departements.length || t.length < 2) throw new Error(`${LIBELLES[modele]} : aucune donnée pour l'animation`);
  const pas = (Date.parse(t[1]) - Date.parse(t[0])) / 3600_000;
  return { t, pasHeures: pas > 0 ? pas : 1, departements };
}

/** Pluie et vent des principales villes d'un département (animation d'un département). */
export async function chargerSeriesAnimationVilles(modele: ModeleSource, debutISO: string, jours: number, dep: string): Promise<SeriesAnimation> {
  const extrait = await extraitDepartement(modele, dep);
  const debut = Date.parse(`${debutISO}T00:00:00Z`) - 2 * 3600_000;
  const fin = debut + jours * 86_400_000;
  const base = extrait.villes[0]?.serie ?? extrait.chef;
  const reference = base.t.filter((t) => Date.parse(t) > debut && Date.parse(t) <= fin);
  if (reference.length < 2) throw new Error(`${LIBELLES[modele]} : aucune donnée pour l'animation`);
  const departements = extrait.villes.map((v) => {
    const index = new Map(v.serie.t.map((t, k) => [t, k]));
    const lire = (champ: (number | null)[]) => reference.map((t) => champ[index.get(t) ?? -1] ?? null);
    return { code: v.code, nom: v.nom, lat: v.lat, lon: v.lon, pluie: lire(v.serie.pluie), rafale: lire(v.serie.rafale), direction: lire(v.serie.direction), temp: lire(v.serie.temp), neige: lire(v.serie.neige) };
  });
  const pas = (Date.parse(reference[1]) - Date.parse(reference[0])) / 3600_000;
  return { t: reference, pasHeures: pas > 0 ? pas : 1, departements };
}

/**
 * Points de grille d'un massif pour la vidéo des chutes de neige : position et altitude du point du modèle, pluie (précipitations
 * totales, mm par pas) et température (°C) de chaque pas, de minuit (heure de Paris) jusqu'à `jours` jours. Tous les points des
 * départements, communes d'un même point comptées une fois. Le navigateur en déduit la neige à chaque altitude du relief.
 */
export interface PointsNeige {
  modele: ModeleMeteo;
  /** « Moyenne des modèles » : ceux qui y sont entrés. */
  modeles?: ModeleSource[];
  /** « Moyenne des modèles » : passage (runTime) de chacun. */
  runs?: Partial<Record<ModeleSource, string>>;
  runTime: string;
  /** Début de la période : minuit, heure de Paris (ISO UTC). */
  debut: string;
  /** Fin de chaque pas (ISO UTC). */
  t: string[];
  lat: number[];
  lon: number[];
  alt: number[];
  /** Par point : précipitations de chaque pas (mm) et température à la fin du pas (°C). */
  p: (number | null)[][];
  tc: (number | null)[][];
  /** Vidéo des orages : risque d'orage de chaque pas (0 aucun, 1 faible, 2 modéré, 3 fort, 4 sévère ; moyenne pour la moyenne des modèles). */
  o?: (number | null)[][];
  /** Vidéo des rafales : rafale de chaque pas (km/h). */
  r?: (number | null)[][];
  /** Pluies tombées : stations des bulles (dans l'ordre où les placer), avec la pluie mesurée à chaque pas (mm). */
  releves?: { nom: string; lat: number; lon: number; alt: number; serie: number[]; choisie: boolean }[];
  /** Pluie et neige tombées (radar, pluviomètres, AROME, stations) : les heures où le radar n'est lu que sur ses images de 15 minutes. */
  observe?: { heuresImages: string[] };
}

/** Options des points d'une zone : risque d'orage, et maille (degrés) d'une grande zone, un seul point gardé par case. */
export interface OptionsPoints {
  orage?: boolean;
  rafale?: boolean;
  maille?: number;
}

/** Erreur dont le message explique à l'utilisateur pourquoi un modèle n'a rien pour la période. */
export class PrevisionsIndisponibles extends Error {}

/**
 * Points d'un département, extraits dès la lecture de son fichier : celui-ci est aussitôt oublié. Garder les 96 fichiers entiers (deux
 * modèles à la fois pour la moyenne) dépassait la mémoire du serveur : une seule vidéo de la France arrêtait le site (27 décembre 2026).
 */
interface PointsDepartement {
  t: string[];
  points: { cle: string; pt: readonly number[]; p: (number | null)[]; tc: (number | null)[]; o?: (number | null)[]; r?: (number | null)[] }[];
}

/** Grande zone (France) : un point par case de la maille, assez pour la carte et bien plus léger. */
const caseDePoint = (maille?: number) => (pt: readonly number[]) => (maille ? `${Math.floor(pt[1] / maille)},${Math.floor(pt[2] / maille)}` : `${pt[1].toFixed(3)},${pt[2].toFixed(3)}`);

/** Points de grille des communes d'un fichier, un seul par case. */
function pointsUtiles(f: FichierDepartement, caseDe: (pt: readonly number[]) => string): { id: number; pt: readonly number[]; cle: string }[] {
  const vus = new Set<string>();
  return [...new Set(f.communes.map((c) => c[6]).filter((id) => typeof id === 'number'))].flatMap((id) => {
    const pt = f.points![id];
    const cle = pt && caseDe(pt);
    if (!pt || vus.has(cle)) return [];
    vus.add(cle);
    return [{ id, pt, cle }];
  });
}

/** Réunit les départements, dans leur ordre, sur les heures du premier ; une case déjà remplie n'est pas reprise. */
export function assemblerPoints(sortie: PointsNeige, extraits: PromiseSettledResult<PointsDepartement | null>[]): void {
  const vus = new Set<string>();
  for (const e of extraits) {
    if (e.status === 'rejected' || !e.value) continue;
    const { t, points } = e.value;
    if (!sortie.t.length) sortie.t = t;
    const rangs = new Map(t.map((x, k) => [x, k]));
    const memes = t.length === sortie.t.length && t.every((x, k) => x === sortie.t[k]);
    const caler = (v: (number | null)[]) => (memes ? v : sortie.t.map((x) => v[rangs.get(x) ?? -1] ?? null));
    for (const x of points) {
      if (vus.has(x.cle)) continue;
      vus.add(x.cle);
      sortie.lat.push(Math.round(x.pt[1] * 1e4) / 1e4);
      sortie.lon.push(Math.round(x.pt[2] * 1e4) / 1e4);
      sortie.alt.push(Math.round(x.pt[3]));
      sortie.p.push(caler(x.p));
      sortie.tc.push(caler(x.tc));
      sortie.o?.push(caler(x.o!));
      sortie.r?.push(caler(x.r!));
    }
  }
}

/** Points des vidéos : jusqu'à 7 Mo chacun ; six suffisent à une moyenne des modèles (cinq modèles) et à la vidéo suivante. */
const cacheNeige = new Reserve<string, { versions: string; lu: number; donnees: Promise<PointsNeige> }>(6);

/**
 * Modèles dont `precipitation_mm` ne compte que la pluie : leur neige (`snowfall_mm`, équivalent en eau) est à part et s'y ajoute
 * (vérifié dans les fichiers des départements le 22/12/2026 : 0 mm de précipitations là où ils font neiger). Chez les autres,
 * `precipitation_mm` comprend déjà la neige. HARMONIE du KNMI publie sa neige en cumul depuis le début du passage : elle n'est pas lue,
 * ses précipitations la comprennent.
 */
const PRECIPITATIONS_SANS_NEIGE: ReadonlySet<ModeleSource> = new Set<ModeleSource>(['arome', 'arpege']);

export async function chargerPointsNeige(modele: ModeleSource, deps: string[], debutISO: string, jours: number, options: OptionsPoints = {}): Promise<PointsNeige> {
  // La copie lue peut changer d'un département à l'autre : on suit le passage de chacune.
  const passages = (await Promise.all(deps.map((d) => passageCourant(modele, d)))).map((p) => p ?? '');
  const versions = [...new Set(passages)].sort();
  const runTime = versions.at(-1) ?? '';
  const cle = `${modele}|${deps.join(',')}|${debutISO}|${jours}|${options.orage ? 'o' : ''}${options.rafale ? 'r' : ''}|${options.maille ?? ''}`;
  const connu = cacheNeige.get(cle);
  if (connu && connu.versions === versions.join(' ') && Date.now() - connu.lu < 6 * 3600_000) return connu.donnees;
  const donnees = (async () => {
    // Minuit à Paris : 23 h ou 22 h UTC la veille (heure d'hiver ou d'été).
    const midi = Date.parse(`${debutISO}T00:00:00Z`);
    const debut = [3600_000, 7200_000].map((d) => midi - d).find((x) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', hourCycle: 'h23' }).format(new Date(x)).startsWith('00')) ?? midi - 3600_000;
    const fin = debut + jours * 86_400_000;
    const sortie: PointsNeige = { modele, runTime, debut: new Date(debut).toISOString(), t: [], lat: [], lon: [], alt: [], p: [], tc: [], ...(options.orage ? { o: [] } : {}), ...(options.rafale ? { r: [] } : {}) };
    const caseDe = caseDePoint(options.maille);
    const extraits = await enParallele(deps, CONCURRENCE, async (dep): Promise<PointsDepartement | null> => {
      const f = await lireDepartement(modele, dep);
      if ('time' in f || !f.points) throw new Error(`${LIBELLES[modele]} : pas d'altitude des points de grille`);
      const cols = f.columns.values;
      const cP = cols.indexOf('precipitation_mm');
      const cN = PRECIPITATIONS_SANS_NEIGE.has(modele) ? cols.indexOf('snowfall_mm') : -1;
      const cT = cols.indexOf('temperature_c');
      // Absente de certains modèles (Harmonie du DMI) : pas de risque d'orage (valeurs nulles).
      const cO = options.orage ? cols.indexOf('thunder_risk_code') : -1;
      const cR = options.rafale ? cols.indexOf('wind_gust_kmh') : -1;
      if (cP < 0 || cT < 0) return null;
      const etapes = f.forecast.filter(([t]) => Date.parse(t) > debut && Date.parse(t) <= fin);
      if (!etapes.length) return null;
      const serie = (id: number, colonne: number, lire: (v: number, ligne: (number | null)[]) => number) =>
        etapes.map(([, valeurs]) => {
          const v = colonne >= 0 ? valeurs[id]?.[colonne] : null;
          return typeof v === 'number' ? lire(v, valeurs[id]) : null;
        });
      return {
        t: etapes.map(([t]) => t),
        points: pointsUtiles(f, caseDe).map(({ pt, id, cle }) => ({
          cle,
          pt,
          // Pluie et neige (équivalent en eau) : la vidéo refait le partage selon la température et l'altitude.
          p: serie(id, cP, (v, ligne) => {
            const vn = cN >= 0 ? ligne[cN] : null;
            return Math.round((v + (typeof vn === 'number' && vn > 0 ? vn : 0)) * 10) / 10;
          }),
          tc: serie(id, cT, (v) => Math.round(v * 10) / 10),
          ...(options.orage ? { o: serie(id, cO, (v) => v) } : {}),
          ...(options.rafale ? { r: serie(id, cR, Math.round) } : {}),
        })),
      };
    });
    assemblerPoints(sortie, extraits);
    if (sortie.t.length < 2 || sortie.lat.length < 4) {
      const passage = Date.parse(runTime.split('|')[0]);
      // Un flux arrêté : on dit depuis quand, plutôt qu'une panne sans explication.
      if (Number.isFinite(passage) && debut - passage > 2 * 86_400_000) {
        const jour = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' }).format(new Date(passage)).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ');
        throw new PrevisionsIndisponibles(`${LIBELLES[modele]} n’est plus mis à jour : son dernier passage publié date du ${jour}. Choisissez un autre modèle.`);
      }
      throw new PrevisionsIndisponibles(`${LIBELLES[modele]} n’a rien publié pour cette zone et cette période. Choisissez un autre modèle.`);
    }
    return sortie;
  })();
  cacheNeige.set(cle, { versions: versions.join(' '), lu: Date.now(), donnees });
  donnees.catch(() => cacheNeige.delete(cle));
  return donnees;
}

/**
 * Pluie et neige tombées, heure par heure, sur les quatre derniers jours : radar de Météo-France corrigé par les pluviomètres, AROME là
 * où le radar voit mal, température des stations ramenée à l'altitude de chaque point (calcul horaire du VPS3.1, /opt/cumuls-observes).
 * Mêmes fichiers et mêmes points que ceux d'AROME par département ; `CUMULS_OBSERVES_BASE` sert aux essais.
 */
const BASE_OBSERVE = process.env.CUMULS_OBSERVES_BASE ?? 'https://data.alertes-meteo.com/cumuls-observes';
const cacheObserve = new Reserve<string, { version: string; donnees: Promise<PointsNeige> }>(3);
let indexObserve: { lu: number; index: Promise<{ generated_at?: string; heures_images?: string[] }> } | null = null;

export async function chargerPointsObserves(deps: string[], options: OptionsPoints = {}): Promise<PointsNeige> {
  if (!indexObserve || Date.now() - indexObserve.lu > 5 * 60_000) {
    const index = recuperer(`${BASE_OBSERVE}/index.json`, 15_000).then((r) => r.json() as Promise<{ generated_at?: string; heures_images?: string[] }>);
    indexObserve = { lu: Date.now(), index };
    index.catch(() => (indexObserve = null));
  }
  const index = await indexObserve.index.catch(() => null);
  if (!index?.generated_at) throw new PrevisionsIndisponibles('Cumuls tombés momentanément indisponibles. Réessayez dans quelques minutes.');
  const version = index.generated_at;
  const cle = `${deps.join(',')}|${options.maille ?? ''}`;
  const connu = cacheObserve.get(cle);
  if (connu?.version === version) return connu.donnees;
  const donnees = (async () => {
    const caseDe = caseDePoint(options.maille);
    const extraits = await enParallele(deps, CONCURRENCE, async (dep): Promise<PointsDepartement | null> => {
      const f = (await (await recuperer(`${BASE_OBSERVE}/departements/${dep}.json`, 60_000)).json()) as FichierDepartement;
      const cP = f.columns.values.indexOf('precipitation_mm');
      const cT = f.columns.values.indexOf('temperature_c');
      if (cP < 0 || cT < 0 || !f.points || !f.forecast.length) return null;
      const serie = (id: number, colonne: number) => f.forecast.map(([, valeurs]) => valeurs[id]?.[colonne] ?? null);
      return { t: f.forecast.map(([t]) => t), points: pointsUtiles(f, caseDe).map(({ pt, id, cle }) => ({ cle, pt, p: serie(id, cP), tc: serie(id, cT) })) };
    });
    const sortie: PointsNeige = { modele: 'arome', runTime: version, debut: '', t: [], lat: [], lon: [], alt: [], p: [], tc: [], observe: { heuresImages: index.heures_images ?? [] } };
    assemblerPoints(sortie, extraits);
    if (sortie.t.length < 2 || sortie.lat.length < 4) throw new PrevisionsIndisponibles('Pas encore assez d’heures de cumuls tombés pour cette zone.');
    // Début : une heure avant la fin de la première heure.
    sortie.debut = new Date(Date.parse(sortie.t[0]) - 3600_000).toISOString();
    return sortie;
  })();
  cacheObserve.set(cle, { version, donnees });
  donnees.catch(() => cacheObserve.delete(cle));
  return donnees;
}

/**
 * « Moyenne des modèles » pour les vidéos : chaque modèle est ramené à des pas de 3 h, puis moyenné sur la grille la plus fine (point
 * le plus proche, température corrigée de l'écart d'altitude). Un modèle ne compte que pour les pas qu'il couvre en entier : les
 * modèles à courte échéance n'entrent donc que dans les premiers jours. Au-delà de 8 départements, les cinq modèles de la carte de
 * France seulement (les autres satureraient le serveur).
 */
export async function chargerPointsNeigeMoyenne(deps: string[], debutISO: string, jours: number, options: OptionsPoints = {}): Promise<PointsNeige> {
  const liste = (deps.length > 8 ? MODELES_MOYENNE_FRANCE : MODELES_MOYENNE).filter((m) => deps.every((d) => modeleDisponible(m, d)));
  const resultats = await enParallele(liste, 2, (m) => chargerPointsNeige(m, deps, debutISO, jours, options));
  const lus = resultats.flatMap((r, i) => (r.status === 'fulfilled' ? [{ modele: liste[i], d: r.value }] : []));
  if (!lus.length) throw new PrevisionsIndisponibles('Aucun modèle n’a de prévision pour cette zone en ce moment.');
  const base = lus.reduce((a, b) => (b.d.lat.length > a.d.lat.length ? b : a)).d;
  const debut = Date.parse(base.debut);
  const PAS = 3 * 3_600_000;
  const fins = Array.from({ length: jours * 8 }, (_, j) => debut + (j + 1) * PAS);
  const sources = lus.map(({ modele, d }) => {
    const t = d.t.map((x) => Date.parse(x));
    // Début de chaque pas ; le premier dure comme le suivant.
    const departs = t.map((x, i) => (i ? t[i - 1] : Math.max(debut, x - (t[1] - t[0]))));
    // Pour chaque pas de 3 h : pas du modèle qui le recouvrent (part de leur pluie qui y tombe), et pas de la température.
    const parFin = fins.map((fin) => {
      const depart = fin - PAS;
      const recouvrements: [number, number][] = [];
      t.forEach((x, e) => {
        const recouvre = Math.min(fin, x) - Math.max(depart, departs[e]);
        if (recouvre > 0) recouvrements.push([e, recouvre / (x - departs[e])]);
      });
      const apres = t.findIndex((x) => x >= fin - 60_000);
      const part = apres > 0 ? Math.max(0, Math.min(1, (fin - t[apres - 1]) / (t[apres] - t[apres - 1]))) : 1;
      return { recouvrements, apres, part };
    });
    return { modele, d, t, departs, parFin, proche: plusProches(base, d) };
  });
  const sortie: PointsNeige = {
    modele: 'moyenne',
    modeles: [],
    runs: Object.fromEntries(lus.map((l) => [l.modele, l.d.runTime])),
    runTime: lus.map((l) => l.d.runTime).join(' '),
    debut: base.debut,
    t: [],
    lat: base.lat,
    lon: base.lon,
    alt: base.alt,
    p: base.lat.map(() => []),
    tc: base.lat.map(() => []),
    ...(options.orage ? { o: base.lat.map(() => []) } : {}),
    ...(options.rafale ? { r: base.lat.map(() => []) } : {}),
  };
  const entres = new Set<ModeleSource>();
  fins.forEach((fin, j) => {
    const depart = fin - PAS;
    const couvrants = sources.filter((s) => s.departs[0] <= depart + 60_000 && s.t[s.t.length - 1] >= fin - 60_000);
    if (!couvrants.length) return;
    sortie.t.push(new Date(fin).toISOString().replace('.000Z', 'Z'));
    for (const s of couvrants) entres.add(s.modele);
    for (let i = 0; i < base.lat.length; i++) {
      let sp = 0, np = 0, st = 0, nt = 0, so = 0, no = 0, sr = 0, nr = 0;
      for (const s of couvrants) {
        const k = s.proche[i];
        const { recouvrements, apres, part } = s.parFin[j];
        // Pluie : part de chaque pas du modèle qui tombe dans ces 3 h ; orage : le plus fort de ces pas.
        let pluie: number | null = null;
        let orage: number | null = null;
        let rafale: number | null = null;
        for (const [e, frac] of recouvrements) {
          const r = s.d.r?.[k][e];
          if (r != null) rafale = Math.max(rafale ?? 0, r);
          const v = s.d.p[k][e];
          if (v != null) pluie = (pluie ?? 0) + v * frac;
          const o = s.d.o?.[k][e];
          if (o != null) orage = Math.max(orage ?? 0, o);
        }
        if (pluie != null) {
          sp += pluie;
          np++;
        }
        if (orage != null) {
          so += orage;
          no++;
        }
        if (rafale != null) {
          sr += rafale;
          nr++;
        }
        const t1 = s.d.tc[k][apres];
        const t0 = apres > 0 ? (s.d.tc[k][apres - 1] ?? t1) : t1;
        if (t1 != null && t0 != null) {
          st += t0 + (t1 - t0) * part + 0.006 * (s.d.alt[k] - base.alt[i]);
          nt++;
        }
      }
      sortie.p[i].push(np ? Math.round((sp / np) * 100) / 100 : null);
      sortie.tc[i].push(nt ? Math.round((st / nt) * 10) / 10 : null);
      sortie.o?.[i].push(no ? Math.round((so / no) * 10) / 10 : null);
      sortie.r?.[i].push(nr ? Math.round(sr / nr) : null);
    }
  });
  if (sortie.t.length < 2) throw new PrevisionsIndisponibles('Aucun modèle n’a de prévision pour cette zone et cette période.');
  sortie.modeles = liste.filter((m) => entres.has(m));
  return sortie;
}

/** Pour chaque point de `base`, le point le plus proche de `d` (recherche par cases de 0,2°, en anneaux : rapide sur toute la France). */
function plusProches(base: { lat: number[]; lon: number[] }, d: { lat: number[]; lon: number[] }): number[] {
  const C = 0.2;
  const casiers = new Map<string, number[]>();
  d.lat.forEach((lat, k) => {
    const c = `${Math.floor(lat / C)},${Math.floor(d.lon[k] / C)}`;
    (casiers.get(c) ?? casiers.set(c, []).get(c)!).push(k);
  });
  return base.lat.map((lat, i) => {
    const lon = base.lon[i];
    const ci = Math.floor(lat / C);
    const cj = Math.floor(lon / C);
    const cos = Math.cos((lat * Math.PI) / 180);
    let meilleur = 0;
    let ecart = Infinity;
    for (let r = 0; r <= 80; r++) {
      for (let a = ci - r; a <= ci + r; a++)
        for (let b = cj - r; b <= cj + r; b++) {
          if (Math.max(Math.abs(a - ci), Math.abs(b - cj)) !== r) continue;
          for (const k of casiers.get(`${a},${b}`) ?? []) {
            const e = distance({ lat, lon }, { lat: d.lat[k], lon: d.lon[k] });
            if (e < ecart) {
              ecart = e;
              meilleur = k;
            }
          }
        }
      // Tout point hors des anneaux déjà vus est à plus de r cases.
      if (ecart <= r * C * cos) break;
    }
    return meilleur;
  });
}

/** Prévisions des 96 départements pour un modèle et un jour (un point par département). */
export async function chargerPrevisionsCarte(modele: ModeleMeteo, dateISO: string, finPeriode?: string, altitudePluie = 0): Promise<PointCarte[]> {
  if (modele === 'moyenne') throw new Error('La moyenne des modèles est réservée à la vue département');
  const points = (await chargerPrevisionsCarteJours(modele, [dateISO], true, finPeriode, true, altitudePluie))[dateISO];
  if (!points) throw new Error(`${LIBELLES[modele]} : aucune donnée pour le ${dateISO}`);
  return points;
}

/** Prévisions des principales communes d'un département (vue « département »). */
export async function chargerPrevisionsVilles(modele: ModeleMeteo, dateISO: string, dep: string, finPeriode?: string): Promise<PointCarte[]> {
  if (modele === 'moyenne') return chargerPrevisionsVillesMoyenne(dateISO, dep);
  const extrait = await extraitDepartement(modele, dep);
  const points = extrait.villes.map((v) => {
    const proche = v.vent ? rafaleDeJour(v.vent, dateISO) : null;
    return { ...pointDepuisSerie(v.code, v.nom, v.serie, dateISO, finPeriode), ...(proche ? { rafaleProche: proche.rafale, directionRafaleProche: proche.direction } : {}), lat: v.lat, lon: v.lon, ...(v.prioritaire ? { prioritaire: true } : {}), ...(v.placeExacte ? { placeExacte: true } : {}), ...(v.altitude != null ? { altitude: v.altitude } : {}) };
  });
  const valides = points.filter((p) => finPeriode ? aValeursPeriode(p) : p.tempApresMidi != null);
  if (!valides.length) throw new Error(`${LIBELLES[modele]} : aucune donnée pour le ${dateISO} (département ${dep})`);
  return valides;
}

/** Températures, pluie et nuages d'un point : moyenne des modèles (vent et rafales viennent du modèle de référence). */
const CHAMPS_MOYENNE = [
  'mini', 'maxi', 'tempMatin', 'tempApresMidi',
  'pluieMatin', 'pluieApresMidi', 'pluieJournee', 'nuagesMatin', 'nuagesApresMidi', 'nuagesJournee',
  'tempSoiree', 'tempNuit', 'pluieSoiree', 'pluieNuit', 'nuagesSoiree', 'nuagesNuit', 'pluieVideo', 'nuagesVideo',
  'pluieApresMidiNuit',
] as const;
/** Ciel voilé : retenu si la majorité des modèles le voient. */
const CHAMPS_VOILE = ['voileMatin', 'voileApresMidi', 'voileJournee', 'voileSoiree', 'voileNuit', 'voileVideo'] as const;
/** Temps sensible (codes WMO) : le plus fréquent parmi les modèles ; à égalité, le plus fort (orage avant pluie…). */
const CHAMPS_CODE = ['codeMatin', 'codeApresMidi', 'codeJournee', 'codeSoiree', 'codeNuit', 'codeVideo'] as const;

/**
 * « Moyenne des modèles » : les villes du premier modèle disponible (AROME, puis Harmonie…), dont il garde le vent et les
 * rafales ; températures, pluie, nuages, ciel voilé et temps sensible (donc les pictos) sont la moyenne des modèles qui ont cette ville pour ce jour (CEP et GFS au pas de
 * 3 h comptent comme les autres). Un modèle sans donnée ce jour-là est simplement laissé de côté.
 */
async function chargerPrevisionsVillesMoyenne(dateISO: string, dep: string): Promise<PointCarte[]> {
  const modeles = MODELES_MOYENNE.filter((m) => modeleDisponible(m, dep));
  const resultats = await Promise.allSettled(modeles.map((m) => chargerPrevisionsVilles(m, dateISO, dep)));
  const listes = resultats.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (!listes.length) throw new Error(`Moyenne des modèles : aucune donnée pour le ${dateISO} (département ${dep})`);
  const parModele = listes.map((liste) => new Map(liste.map((p) => [p.code, p])));
  return listes[0].map((base) => {
    const point: PointCarte = { ...base };
    const memes = parModele.map((m) => m.get(base.code)).filter((x): x is PointCarte => x != null);
    for (const champ of CHAMPS_MOYENNE) {
      const valeurs = memes.map((x) => x[champ]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      // Pluie : médiane des modèles (un modèle isolé qui annonce 13 mm alors que les autres n'en voient pas ne doit pas faire apparaître la pluie).
      const tri = [...valeurs].sort((x, y) => x - y);
      const mediane = tri.length ? (tri.length % 2 ? tri[(tri.length - 1) / 2] : (tri[tri.length / 2 - 1] + tri[tri.length / 2]) / 2) : null;
      const m = champ.startsWith('pluie') ? mediane : valeurs.length ? valeurs.reduce((a, b) => a + b, 0) / valeurs.length : null;
      point[champ] = m == null ? null : champ.startsWith('nuages') ? Math.round(m) : Math.round(m * 10) / 10;
    }
    for (const champ of CHAMPS_VOILE) {
      const avis = memes.map((x) => x[champ]).filter((v): v is boolean => typeof v === 'boolean');
      if (avis.length) point[champ] = avis.filter(Boolean).length * 2 > avis.length;
    }
    for (const champ of CHAMPS_CODE) {
      const codes = memes.map((x) => x[champ]).filter((v): v is number => typeof v === 'number');
      const n = new Map<number, number>();
      for (const c of codes) n.set(c, (n.get(c) ?? 0) + 1);
      point[champ] = codes.length ? [...n.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0] : null;
    }
    return point;
  });
}

/**
 * Cartes de montagne : communes dont le point du modèle est à 1 000 m ou plus. France : la plus peuplée de chaque département
 * de montagne ; département : jusqu'à 8 communes réparties sur ses massifs. Départements sans montagne : aucun point.
 */
export async function chargerPrevisionsMontagne(
  modele: ModeleMeteo,
  dateISO: string,
  deps: string[] | null,
  /** Valeurs sur une période (du jour demandé à ce jour inclus), voir pointDepuisSerie. */
  finPeriode?: string,
  /** Altitude minimale du point du modèle (300, 500, 1 000 ou 2 000 m) ; 1 000 par défaut. */
  altitudeMin = 1000,
  /** Zonage fin : toutes les communes d'altitude retenues par département (jusqu'à 8), pas seulement la plus peuplée. */
  toutesLesCommunes = false,
  /** « moins » : communes dont le point du modèle est à cette altitude ou en dessous (neige à basse altitude), au lieu de « plus ». */
  sens: 'plus' | 'moins' = 'plus'
): Promise<(PointCarte & { dep: string })[]> {
  const liste = deps ?? CODES_DEPARTEMENTS;
  // La moyenne des modèles n'existe qu'en vue département (villes) : la montagne prend alors AROME.
  const source: ModeleSource = modele === 'moyenne' ? 'arome' : modele;
  const resultats = await enParallele(liste, CONCURRENCE, (dep) => extraitDepartement(source, dep));
  const points: (PointCarte & { dep: string })[] = [];
  resultats.forEach((r, i) => {
    if (r.status === 'rejected') return;
    const hautes = sens === 'moins' ? r.value.bassesAlt?.[altitudeMin] ?? [] : altitudeMin === 1000 ? r.value.montagne : r.value.montagneAlt?.[altitudeMin] ?? [];
    const villes = deps || toutesLesCommunes ? hautes : hautes.slice(0, 1);
    for (const v of villes) {
      const p = pointDepuisSerie(v.code, v.nom, v.serie, dateISO, finPeriode);
      if (p.maxi != null) points.push({ ...p, lat: v.lat, lon: v.lon, altitude: v.altitude, dep: liste[i] });
    }
  });
  if (resultats.every((r) => r.status === 'rejected')) throw new Error(`${LIBELLES[source]} : aucun département disponible`);
  return points;
}

/** Neuf communes spatialement réparties par département pour la coloration fine. */
export async function chargerPrevisionsZones(modele: ModeleSource, date: string, fin?: string) {
  const resultats = await enParallele(CODES_DEPARTEMENTS, CONCURRENCE, async (dep) => {
    const extrait = await extraitDepartement(modele, dep);
    // Choisir avant le filtrage météo : les centres ne changent pas avec l'échéance.
    // Pas de commune au-dessus de 500 m dans le zonage (minimales, maximales…) : celles d'altitude ont l'option « Relief ». Département
    // sans assez de communes basses (Hautes-Alpes…) : les plus basses, au nombre de trois au moins.
    const basses = extrait.villes.filter((v) => (v.altitude ?? 0) <= ALTITUDE_MAX_FRANCE);
    const retenues = basses.length >= 3 ? basses : [...extrait.villes].sort((x, y) => (x.altitude ?? 0) - (y.altitude ?? 0)).slice(0, 3);
    return repartir(retenues, 9).map((v) => ({
      ...pointDepuisSerie(v.code, v.nom, v.serie, date, fin), dep, lat: v.lat, lon: v.lon,
    }));
  });
  const points = resultats.flatMap((r) => r.status === 'fulfilled' ? r.value : []);
  if (!points.some((p) => fin ? aValeursPeriode(p) : p.maxi != null)) throw new Error('Zonage : aucune donnée pour ce jour');
  return points;
}
