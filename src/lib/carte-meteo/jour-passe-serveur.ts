import 'server-only';
import { gunzipSync } from 'node:zlib';
import { jourDemande, MESURES_PASSE, type MesurePasse } from './jour-passe';
import { jourParis } from './obs-pictos';
import type { ReleveTemperature, ReponseTemperature } from './obs-temperature';
import { ajouterJours } from './pluie-totale';
import { depStation } from './stations-bilan';
import { retirerAberrantes } from './valeurs-aberrantes';

/**
 * Relevés quotidiens de toutes les stations de métropole, un fichier par mois : rangés chaque nuit sur le VPS (scripts/jours-passes/jours-passes.py)
 * d'après les données climatologiques de Météo-France.
 */
const BASE = (process.env.JOURS_PASSES_URL || 'https://data.alertes-meteo.com/jours-passes').replace(/\/$/, '');
/** Nombre moyen de stations par jour à partir duquel une année est proposée. */
const STATIONS_MIN: Record<MesurePasse, number> = { tx: 60, tn: 60, rr: 100, sol: 40 };
/** Nombre de stations au-dessous duquel un jour n'a pas de carte. */
const JOUR_MIN = 25;
/**
 * Écart toléré avec les stations voisines (°C), plus large que pour les relevés en direct : ces données sont déjà contrôlées, et les trous à froid
 * s'écartent vraiment beaucoup (−36,7°C à Mouthe le 13 janvier 1968 : 13°C de moins que ses voisines). Essayé sur 840 cartes de 1929 à 2019.
 */
const ECART_MAX = 17;
const VALIDITE = 30 * 60_000;

interface Index {
  maj: string;
  fin: string;
  annees: Record<string, Record<MesurePasse, number>>;
}
type Mois = { stations: string[] } & Record<MesurePasse, ((number | null)[] | null)[]>;
type Postes = Record<string, [nom: string, dep: string, lat: number, lon: number, alt: number | null]>;

async function lire<T>(fichier: string): Promise<T> {
  const r = await fetch(`${BASE}/${fichier}`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`jours passés, ${fichier} : HTTP ${r.status}`);
  if (!fichier.endsWith('.gz')) return (await r.json()) as T;
  return JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8')) as T;
}

let index: Index | null = null;
let verifieA = 0;
let postes: Promise<Postes> | null = null;
const mois = new Map<string, Promise<Mois>>();

async function lireIndex(): Promise<Index> {
  if (index && Date.now() - verifieA < VALIDITE) return index;
  try {
    const nouveau = await lire<Index>('index.json');
    if (nouveau.maj !== index?.maj) {
      postes = null;
      mois.clear();
    }
    index = nouveau;
    verifieA = Date.now();
  } catch (e) {
    // L'index connu sert encore ; nouvel essai dans cinq minutes.
    if (!index) throw e;
    console.error('[jours passés]', e);
    verifieA = Date.now() - VALIDITE + 5 * 60_000;
  }
  return index;
}

function lireMois(cle: string): Promise<Mois> {
  let m = mois.get(cle);
  if (!m) {
    m = lire<Mois>(`${cle}.json.gz`);
    m.catch(() => mois.delete(cle));
    // Au plus huit mois en mémoire.
    if (mois.size >= 8) mois.delete(mois.keys().next().value!);
    mois.set(cle, m);
  }
  return m;
}

/** Mentions administratives après le nom du lieu (« Epoisses Agglomeration », « Vagney Bg »). */
const SUFFIXES = /(?<! l)[ -]+(agglomeration|bg|sapc|sa|en( \d)?|hosp|obs|mn|stna|semaphore)$/i;
/** « Perthus(Le) » : « Le Perthus ». */
export const nomLieu = (nom: string) => nom.replace(SUFFIXES, '').replace(/^(.+?) ?\((l[ea]s?)\)$/i, '$2 $1');

/** Valeurs d'un mois pour un jour (0 : le 1er), avec le nom et la place de chaque station. */
export function stationsDuJour(m: Mois, liste: Postes, mesure: MesurePasse, quantieme: number): ReleveTemperature[] {
  return m.stations.flatMap((id, i) => {
    const v = m[mesure][i]?.[quantieme];
    const p = liste[id];
    return v == null || !p ? [] : [{ id, nom: nomLieu(p[0]), dep: depStation(p[1], p[2]), lat: p[2], lon: p[3], alt: p[4], v: v / 10, h: null, exacte: false }];
  });
}

/** Réponse de la carte d'un jour passé ; nulle si trop peu de stations ont mesuré ce jour-là. */
export async function jourPasse(demande: string, mesureDemandee: string | null): Promise<ReponseTemperature | null> {
  const mesure = MESURES_PASSE.find((m) => m.id === mesureDemandee)?.id ?? 'tx';
  const ix = await lireIndex();
  const premiere = Object.keys(ix.annees).sort().find((a) => ix.annees[a][mesure] >= STATIONS_MIN[mesure]);
  if (!premiere) throw new Error('jours passés : index vide');
  const aujourdhui = jourParis(Date.now());
  const [min, max] = [`${premiere}-01-01`, ix.fin];
  const jour = jourDemande(demande, min, max, aujourdhui);
  const [m, liste] = await Promise.all([
    lireMois(jour.slice(0, 7)),
    (postes ??= lire<Postes>('stations.json.gz').catch((e) => {
      postes = null;
      throw e;
    })),
  ]);
  const lues = stationsDuJour(m, liste, mesure, Number(jour.slice(8)) - 1);
  if (lues.length < JOUR_MIN) return null;
  const temperature = mesure === 'tx' || mesure === 'tn';
  const { gardees, ecartees } = temperature ? retirerAberrantes(lues, ECART_MAX) : { gardees: lues, ecartees: [] };
  // Journée de Météo-France : maximales et pluie de 6 h à 6 h le lendemain (heure universelle), minimales de 18 h la veille à 18 h.
  const debut = mesure === 'tn' ? `${ajouterJours(jour, -1)}T18:00:00Z` : `${jour}T06:00:00Z`;
  return {
    majA: ix.maj,
    mode: mesure === 'tn' ? 'mini' : 'maxi',
    ...(mesure === 'rr' ? { grandeur: 'pluie' as const } : mesure === 'sol' ? { grandeur: 'soleil' as const } : {}),
    jour,
    debut,
    jusqua: new Date(Date.parse(debut) + 24 * 3_600_000).toISOString(),
    complete: true,
    passe: { mesure, jour, min, max, aujourdhui },
    stations: gardees,
    ecartees,
  };
}
