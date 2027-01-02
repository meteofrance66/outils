import 'server-only';
import { Readable } from 'node:stream';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import type { ReadableStream } from 'node:stream/web';
import { nomPropre } from '@/lib/carte-meteo/noms-stations';
import { getSnapshot } from '@/lib/obs/store';
import type { NeigeAuSol } from './calcul';
import MAILLES from './mailles.json';

/** Analyse quotidienne SIM de Météo-France (Licence ouverte) : soixante derniers jours, publiée chaque matin (20 Mo compressés). */
const URL_SIM = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/REF_CC/SIM/QUOT_SIM2_latest.csv.gz';
const VALIDITE = 3600_000;

type Analyse = Pick<NeigeAuSol, 'jour' | 'mailles'>;
let connue: { version: string; analyse: Analyse } | null = null;
let verifieA = 0;
let lecture: Promise<Analyse> | null = null;

/** Dernier jour du fichier, pour les seules mailles du secteur ; le fichier est lu au fil de l'eau, sans le garder en mémoire. */
async function lireSim(): Promise<Analyse> {
  const tete = await fetch(URL_SIM, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  if (!tete.ok) throw new Error(`SIM : HTTP ${tete.status}`);
  const version = tete.headers.get('last-modified') ?? tete.headers.get('etag') ?? String(Date.now());
  if (connue?.version === version) return connue.analyse;
  const r = await fetch(URL_SIM, { cache: 'no-store', signal: AbortSignal.timeout(120_000) });
  if (!r.ok || !r.body) throw new Error(`SIM : HTTP ${r.status}`);
  const rang = new Map((MAILLES as number[][]).map((m, i) => [`${m[0]};${m[1]};`, i]));
  const lignes = createInterface({ input: Readable.fromWeb(r.body as unknown as ReadableStream).pipe(createGunzip()), crlfDelay: Infinity });
  let colonne = -1;
  let jour = '';
  let neige: number[] = [];
  for await (const l of lignes) {
    if (colonne < 0) {
      colonne = l.split(';').indexOf('HTEURNEIGE6');
      if (colonne < 0) throw new Error('SIM : colonne de la neige absente');
      continue;
    }
    const p = l.indexOf(';', l.indexOf(';') + 1) + 1;
    const i = rang.get(l.slice(0, p));
    if (i === undefined) continue;
    const date = l.slice(p, p + 8);
    if (date < jour) continue;
    if (date > jour) {
      jour = date;
      neige = [];
    }
    const v = Number(l.split(';')[colonne]);
    if (Number.isFinite(v)) neige[i] = Math.max(0, v * 100);
  }
  const mailles = (MAILLES as number[][]).flatMap((m, i) => (neige[i] === undefined ? [] : [[m[2], m[3], m[4], Math.round(neige[i] * 10) / 10] as [number, number, number, number]]));
  if (mailles.length < MAILLES.length * 0.9) throw new Error(`SIM : ${mailles.length} mailles seulement le ${jour}`);
  const analyse = { jour: `${jour.slice(0, 4)}-${jour.slice(4, 6)}-${jour.slice(6)}`, mailles };
  connue = { version, analyse };
  return analyse;
}

async function analyseSim(): Promise<Analyse> {
  if (connue && Date.now() - verifieA < VALIDITE) return connue.analyse;
  lecture ??= lireSim()
    .then((a) => {
      verifieA = Date.now();
      return a;
    })
    .finally(() => {
      lecture = null;
    });
  // Une analyse déjà lue sert pendant la relecture, ou si Météo-France ne répond pas.
  if (connue) {
    lecture.catch((e) => console.error('Neige au sol : relecture', e));
    return connue.analyse;
  }
  return lecture;
}

/** Neige au sol des Pyrénées, du Pays basque à la Méditerranée : analyse SIM et hauteurs mesurées par les stations depuis moins de 30 heures. */
export async function neigeAuSol(): Promise<NeigeAuSol> {
  const [analyse, releves] = await Promise.all([analyseSim(), getSnapshot().catch(() => null)]);
  const stations: NeigeAuSol['stations'] = [];
  for (const s of releves?.stations ?? []) {
    if (s.kind === 'amateur' || s.lat == null || s.lon == null || s.alt == null || s.alt < 400) continue;
    if (s.lat < 42.25 || s.lat > 43.65 || s.lon < -1.95 || s.lon > 3.4) continue;
    const o = (releves!.obs[s.id] ?? []).findLast((x) => x.snow != null);
    if (!o || Date.now() - Date.parse(o.time) > 30 * 3600_000) continue;
    stations.push({ nom: nomPropre(s.name.replace(/-NIVOSE$/i, '')).replace('Formigueres', 'Formiguères'), lat: s.lat, lon: s.lon, alt: s.alt, cm: o.snow!, heure: o.time });
  }
  return { ...analyse, stations: stations.sort((a, b) => b.cm - a.cm) };
}
