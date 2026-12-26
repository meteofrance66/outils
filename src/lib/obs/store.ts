import 'server-only';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import { fetchSix, parseSixRow, DEPARTEMENTS, fetchDeptHourly, fetchStationList, parsePaquetRow, parseStationsCsv } from './meteofrance';
import { lireOfficielles, poserOfficielles } from './rafales-officielles';
import type { HourlyObs, ObsSnapshot, SixObs, Station, StationRecords } from './types';
import { fromClimato } from './climato';
import { fetchInfoclimat } from './infoclimat';
import { SYNOP_URL, matchStations, synopLineReader, type SynopGust } from './synop';

/**
 * Cache des observations : mémoire + disque (OBS_CACHE_DIR, défaut .cache/obs).
 * Le paquet horaire Météo-France ne couvre que 24 h : les cumuls 48 h et 72 h se construisent
 * en accumulant les rafraîchissements successifs (96 h conservées). Tant que l'historique est
 * incomplet, le tableau l'indique (colonne « heures »).
 */
const DIR = process.env.OBS_CACHE_DIR || path.join(process.cwd(), '.cache', 'obs');
const FILE = path.join(DIR, 'snapshot.json');
const KEEP_H = 96;
const REFRESH_MIN = Number(process.env.OBS_REFRESH_MINUTES || 30);
const STATIONS_REFRESH_H = 24;
/** Pause entre deux appels : l'offre gratuite limite le nombre de requêtes par minute. */
const PAUSE_MS = Number(process.env.METEOFRANCE_PAUSE_MS || 1300);

type Disk = ObsSnapshot & { stationsAt?: string };

/**
 * État partagé via globalThis : Next compile instrumentation.ts (collecte en tâche de fond) et les routes de l'API dans des paquets
 * séparés, donc ce module existe en plusieurs exemplaires. Sans partage, la tâche de fond mettait à jour sa propre copie et les
 * pages gardaient la leur : relevés vieux de plusieurs heures à la première visite.
 */
const etat = ((globalThis as { __observationsMeteo?: unknown }).__observationsMeteo ??= {
  mem: null,
  running: null,
  synopAt: 0,
  six: {},
  sixLast: 0,
  sixTimer: null,
  sixRunning: false,
  climato: null,
  climatoRunning: null,
}) as {
  mem: Disk | null;
  running: Promise<void> | null;
  synopAt: number;
  six: Record<string, SixObs[]>;
  sixLast: number;
  sixTimer: ReturnType<typeof setInterval> | null;
  sixRunning: boolean;
  climato: { at: string; v?: number; data: Record<string, StationRecords> } | null;
  climatoRunning: Promise<void> | null;
};

/** Une seule clé suffit si les deux API sont souscrites dans la même application du portail ; sinon, une clé par API. */
const paquetKey = () => process.env.METEOFRANCE_PAQUET_API_KEY || process.env.METEOFRANCE_API_KEY;
const stationsKey = () => process.env.METEOFRANCE_OBS_API_KEY || process.env.METEOFRANCE_API_KEY;
export const obsConfigured = () => !!paquetKey() || !!process.env.AMATEUR_OBS_URL;

async function load(): Promise<Disk> {
  if (etat.mem) return etat.mem;
  try {
    etat.mem = JSON.parse(await readFile(FILE, 'utf8')) as Disk;
  } catch {
    etat.mem = { updatedAt: null, source: 'Météo-France (API Observations)', stations: [], obs: {}, errors: [] };
  }
  return etat.mem;
}

async function save(d: Disk) {
  await mkdir(DIR, { recursive: true });
  const tmp = `${FILE}.tmp`;
  await writeFile(tmp, JSON.stringify(d));
  await rename(tmp, FILE);
}

function merge(target: Record<string, HourlyObs[]>, id: string, o: HourlyObs) {
  const list = (target[id] ??= []);
  const i = list.findIndex((x) => x.time === o.time);
  // Fusion : les rafales SYNOP et les observations horaires partagent la même heure.
  if (i >= 0) list[i] = { ...list[i], ...o }; else { list.push(o); list.sort((a, b) => a.time.localeCompare(b.time)); }
}

function prune(obs: Record<string, HourlyObs[]>) {
  const limit = Date.now() - KEEP_H * 3600_000;
  for (const id of Object.keys(obs)) {
    obs[id] = obs[id].filter((o) => Date.parse(o.time) >= limit).sort((a, b) => a.time.localeCompare(b.time));
    if (!obs[id].length) delete obs[id];
  }
}

/** Flux amateur facultatif (AMATEUR_OBS_URL) : JSON { stations: Station[], obs: { [id]: HourlyObs[] } }. */
async function fetchAmateur(): Promise<{ stations: Station[]; obs: Record<string, HourlyObs[]> } | null> {
  const url = process.env.AMATEUR_OBS_URL;
  if (!url) return null;
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`flux amateur : ${res.status}`);
  const j = await res.json();
  const stations: Station[] = (Array.isArray(j.stations) ? j.stations : [])
    .filter((s: Station) => s && typeof s.id === 'string' && typeof s.name === 'string' && typeof s.dept === 'string')
    .map((s: Station) => ({ ...s, id: `am:${s.id}`, kind: 'amateur' as const }));
  const obs: Record<string, HourlyObs[]> = {};
  for (const s of stations) {
    const list = j.obs?.[s.id.slice(3)];
    if (Array.isArray(list)) obs[s.id] = list.filter((o: HourlyObs) => o && !Number.isNaN(Date.parse(o.time)));
  }
  return { stations, obs };
}

/** Rafales SYNOP : fichier annuel (~25 Mo), téléchargé au plus toutes les 3 heures. */
async function addSynop(d: Disk) {
  if (process.env.SYNOP_DISABLED === '1' || Date.now() - etat.synopAt < 3 * 3600_000 || !d.stations.length) return;
  etat.synopAt = Date.now();
  const res = await fetch(SYNOP_URL(new Date().getUTCFullYear()), { cache: 'no-store', signal: AbortSignal.timeout(180_000) });
  if (!res.ok) throw new Error(`${res.status}`);
  if (!res.body) throw new Error('réponse vide');
  // Lecture en flux (≈ 100 Mo décompressés) : seules les lignes récentes sont gardées.
  const read = synopLineReader(Date.now() - KEEP_H * 3600_000);
  const gusts: SynopGust[] = [];
  const lines = createInterface({ input: Readable.fromWeb(res.body as never).pipe(createGunzip()), crlfDelay: Infinity });
  for await (const line of lines) { const g = read(line); if (g) gusts.push(g); }
  const ids = matchStations(gusts, d.stations);
  let n = 0;
  for (const g of gusts) {
    const id = ids.get(g.wmo);
    if (!id) continue;
    merge(d.obs, id, { time: g.time, gust: g.gust });
    n++;
  }
  console.log(`[obs] rafales SYNOP : ${ids.size} stations, ${n} messages`);
}

async function refresh() {
  const d = await load();
  const key = paquetKey();
  const errors: string[] = [];
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  if (key) {
    console.log('[obs] collecte Météo-France : début');
    const deptOf = new Map<string, string>();
    const official = d.stations.filter((s) => s.kind !== 'amateur');
    for (const s of official) deptOf.set(s.id, s.dept);
    const seen = new Map<string, string>();
    for (const dept of DEPARTEMENTS) {
      try {
        for (const row of await fetchDeptHourly(key, dept)) {
          const p = parsePaquetRow(row);
          if (!p) continue;
          seen.set(p.id, dept);
          merge(d.obs, p.id, p.obs);
        }
      } catch (e) {
        const msg = (e as Error).message;
        errors.push(`Département ${dept} : ${msg}`);
        console.error(`[obs] département ${dept} : ${msg}`);
        // Clé refusée ou mauvaise adresse : inutile d'interroger les autres départements.
        if (/^(401|403|404)\b/.test(msg)) break;
      }
      await sleep(PAUSE_MS);
    }
    const stale = !d.stationsAt || Date.now() - Date.parse(d.stationsAt) > STATIONS_REFRESH_H * 3600_000;
    // Stations présentes seulement dans le paquet 6 min (≈ 200 de plus que le paquet horaire) : liste à compléter.
    const sixOnly = Object.keys(six).some((id) => !deptOf.has(id) && !seen.has(id) && idDept(id));
    if (stale || sixOnly || seen.size > official.length) {
      try {
        const list = parseStationsCsv(await fetchStationList(stationsKey() || key), (id) => seen.get(id) ?? deptOf.get(id) ?? (six[id] ? idDept(id) : undefined));
        if (list.length) {
          d.stations = [...list, ...d.stations.filter((s) => s.kind === 'amateur')];
          d.stationsAt = new Date().toISOString();
        }
      } catch (e) {
        errors.push(`Liste des stations : ${(e as Error).message}`);
        console.error(`[obs] liste des stations : ${(e as Error).message}`);
      }
    }
  }
  try {
    const am = await fetchAmateur();
    if (am) {
      d.stations = [...d.stations.filter((s) => s.kind !== 'amateur' || s.id.startsWith('ic:')), ...am.stations];
      for (const [id, list] of Object.entries(am.obs)) for (const o of list) merge(d.obs, id, o);
    }
  } catch (e) {
    errors.push((e as Error).message);
  }
  try {
    const ic = await fetchInfoclimat(d.stations);
    if (ic) {
      d.stations = [...d.stations.filter((s) => !s.id.startsWith('ic:')), ...ic.stations];
      for (const [id, list] of Object.entries(ic.obs)) for (const o of list) merge(d.obs, id, o);
      for (const [id, h] of Object.entries(ic.gusts)) Object.assign(((d.rafH ??= {})[id] ??= {}), h);
      console.log(`[obs] Infoclimat : ${ic.stations.length} stations amateurs`);
    }
  } catch (e) {
    errors.push((e as Error).message);
    console.error('[obs] Infoclimat :', (e as Error).message);
  }
  // Heures déjà publiées par Météo-France : la rafale officielle remplace celle du direct. Sans le fichier, le direct reste.
  try {
    const n = poserOfficielles((d.rafH ??= {}), await lireOfficielles(), new Set(d.stations.filter((s) => s.kind !== 'amateur').map((s) => s.id)), Date.now() - KEEP_H * 3600_000);
    console.log(`[obs] rafales officielles : ${n} heures`);
  } catch (e) {
    console.error('[obs] rafales officielles :', (e as Error).message);
  }
  await addSynop(d).catch((e) => { errors.push(`SYNOP : ${(e as Error).message}`); console.error('[obs] SYNOP :', (e as Error).message); });
  prune(d.obs);
  d.updatedAt = new Date().toISOString();
  d.errors = errors;
  console.log(`[obs] collecte terminée : ${Object.keys(d.obs).length} stations, ${errors.length} erreur(s)`);
  etat.mem = d;
  await save(d).catch((e) => console.error('[obs] écriture du cache impossible', e));
}

/**
 * Renvoie le dernier instantané et relance un rafraîchissement en arrière-plan s'il est périmé
 * (jamais bloquant pour le visiteur : un seul rafraîchissement à la fois).
 */
/**
 * Paquet 6 minutes v2 (1 requête toutes les 6 min pour toute la France) : températures du moment
 * et rafales (raf10). Les 2 dernières heures restent en mémoire ; la rafale max. de chaque heure est
 * reportée dans les observations horaires (champ raf) pour les classements 24/48/72 h.
 */
/** Département d'un identifiant Météo-France à 8 chiffres (métropole ; Corse 2A/2B = 20). */
function idDept(id: string): string | undefined {
  if (!/^\d{8}$/.test(id)) return undefined;
  const d = id.slice(0, 2);
  return DEPARTEMENTS.includes(d) ? d : undefined;
}

const SIX_ON = process.env.OBS_6MIN !== '0';
const six = etat.six;
const STEP = 360_000;

async function refreshSix() {
  const key = paquetKey();
  if (!key || etat.sixRunning) return;
  etat.sixRunning = true;
  try {
    const d = await load();
    // Échéances publiées (≈ 3 à 9 min de délai) : on rattrape au plus les 10 dernières.
    const newest = Math.floor((Date.now() - 9 * 60_000) / STEP) * STEP;
    let t = Math.max(etat.sixLast + STEP, newest - 9 * STEP);
    let n = 0;
    for (; t <= newest; t += STEP) {
      try {
        for (const row of await fetchSix(key, t)) {
          const p = parseSixRow(row);
          if (!p) continue;
          const list = (six[p.id] ??= []);
          if (!list.some((x) => x.time === p.obs.time)) list.push(p.obs);
          if (p.obs.raf != null) {
            // Rafale max. de l'heure : l'échéance 20:18 appartient à l'heure qui se termine à 21:00.
            const hourEnd = new Date(Math.ceil(Date.parse(p.obs.time) / 3600_000) * 3600_000).toISOString();
            const h = ((d.rafH ??= {})[p.id] ??= {});
            if (h[hourEnd] == null || p.obs.raf > h[hourEnd]) h[hourEnd] = p.obs.raf;
          }
        }
        etat.sixLast = t;
        n++;
      } catch (e) {
        console.error('[obs] 6 min :', (e as Error).message);
        break;
      }
    }
    const keepRaf = new Date(Date.now() - KEEP_H * 3600_000).toISOString();
    for (const h of Object.values(d.rafH ?? {})) for (const k of Object.keys(h)) if (k < keepRaf) delete h[k];
    const limit = Date.now() - 2 * 3600_000;
    for (const id of Object.keys(six)) {
      six[id] = six[id].filter((x) => Date.parse(x.time) >= limit).sort((a, b) => a.time.localeCompare(b.time));
      if (!six[id].length) delete six[id];
    }
    if (n) console.log(`[obs] 6 min : ${n} échéance(s), dernière ${new Date(etat.sixLast).toISOString()}, ${Object.keys(six).length} stations`);
  } finally {
    etat.sixRunning = false;
  }
}

/** Observations au pas de 6 minutes (2 dernières heures). */
export const getSix = () => six;

/** Heure (ms) du relevé 6 min le plus récent, toutes stations confondues (0 sans relevé). */
export function dernierReleveSix(): number {
  let t = 0;
  for (const liste of Object.values(six)) t = Math.max(t, Date.parse(liste[liste.length - 1]?.time ?? '') || 0);
  return t;
}

/** Heure (ms) du relevé horaire le plus récent, toutes stations confondues. */
function dernierReleveHoraire(obs: Record<string, HourlyObs[]>): number {
  let t = 0;
  for (const liste of Object.values(obs)) t = Math.max(t, Date.parse(liste[liste.length - 1]?.time ?? '') || 0);
  return t;
}

export async function getSnapshot(): Promise<ObsSnapshot> {
  const d = await load();
  if (SIX_ON && !etat.sixTimer && paquetKey()) {
    etat.sixTimer = setInterval(() => { refreshSix().catch(() => {}); }, STEP);
    refreshSix().catch(() => {});
  }
  const age = d.updatedAt ? Date.now() - Date.parse(d.updatedAt) : Infinity;
  // Relevé horaire suivant sans doute publié (dernier relevé de plus d'1 h 15) : nouvelle collecte au bout de 10 min,
  // sans attendre REFRESH_MIN (le relevé de 16 h manquait encore à 17 h).
  const stale = age > REFRESH_MIN * 60_000 || (age > 10 * 60_000 && Date.now() - dernierReleveHoraire(d.obs) > 75 * 60_000);
  if (stale && obsConfigured() && !etat.running) {
    etat.running = refresh().catch((e) => console.error('[obs] rafraîchissement', e)).finally(() => { etat.running = null; });
  }
  return d;
}

/**
 * Records et normales : 1) dépôt climato (CLIMATO_DATA_URL, défaut GitHub « data » ; vide = désactivé),
 * téléchargés en arrière-plan pour les stations classées et mis en cache 7 jours ;
 * 2) fichier manuel (RECORDS_FILE, défaut data/records.json), prioritaire station par station.
 */
const CLIMATO_URL = (process.env.CLIMATO_DATA_URL ?? 'https://data.alertes-meteo.com/climato/data').replace(/\/$/, '');
const CLIMATO_FILE = path.join(DIR, 'climato-records.json');
const CLIMATO_TTL = 7 * 24 * 3600_000;
/** Format du cache : à changer quand fromClimato lit de nouveaux champs (v2 : normales de pluie et d'ensoleillement). */
const CLIMATO_VERSION = 2;

async function refreshClimato() {
  console.log('[obs] normales et records (climato) : début');
  const res = await fetch(`${CLIMATO_URL}/stations.json.gz`, { cache: 'no-store', signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`catalogue climato : ${res.status}`);
  const { gunzipSync } = await import('node:zlib');
  const cat = JSON.parse(gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8')) as { stations: { num_poste: string; has_normales?: boolean }[] };
  const snap = await load();
  const wanted = new Set(snap.stations.map((s) => s.id));
  const ids = cat.stations.filter((s) => s.has_normales && wanted.has(s.num_poste)).map((s) => s.num_poste);
  const data: Record<string, StationRecords> = {};
  let i = 0;
  const worker = async () => {
    while (i < ids.length) {
      const id = ids[i++];
      try {
        const r = await fetch(`${CLIMATO_URL}/stations/${id}/normales.json`, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
        if (!r.ok) continue;
        const rec = fromClimato(await r.json());
        if (rec) data[id] = rec;
      } catch { /* station ignorée, reprise au prochain cycle */ }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  etat.climato = { at: new Date().toISOString(), v: CLIMATO_VERSION, data };
  await mkdir(DIR, { recursive: true });
  await writeFile(CLIMATO_FILE, JSON.stringify(etat.climato));
  console.log(`[obs] normales et records (climato) : ${Object.keys(data).length} stations`);
}

async function getClimato(): Promise<Record<string, StationRecords>> {
  if (!CLIMATO_URL) return {};
  if (!etat.climato) {
    try { etat.climato = JSON.parse(await readFile(CLIMATO_FILE, 'utf8')); } catch { /* premier lancement */ }
  }
  const stale = !etat.climato || etat.climato.v !== CLIMATO_VERSION || Date.now() - Date.parse(etat.climato.at) > CLIMATO_TTL;
  // Attendre que la liste des stations soit connue pour ne télécharger que les stations utiles.
  if (stale && !etat.climatoRunning && (await load()).stations.length) {
    etat.climatoRunning = refreshClimato().catch((e) => console.error('[obs] climato :', (e as Error).message)).finally(() => { etat.climatoRunning = null; });
  }
  return etat.climato?.data ?? {};
}

let manual: { at: number; data: Record<string, StationRecords> } | null = null;
export async function getRecords(): Promise<Record<string, StationRecords>> {
  if (!manual || Date.now() - manual.at > 3600_000) {
    const file = process.env.RECORDS_FILE || path.join(process.cwd(), 'data', 'records.json');
    let data: Record<string, StationRecords> = {};
    try { data = JSON.parse(await readFile(file, 'utf8')); } catch { /* pas de fichier manuel */ }
    manual = { at: Date.now(), data };
  }
  return { ...(await getClimato()), ...manual.data };
}
