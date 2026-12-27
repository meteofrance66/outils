import 'server-only';
import { Reserve } from '../reserve';
import { gunzipSync } from 'node:zlib';
import { depStation } from './stations-bilan';

/**
 * Pluie des 13 derniers mois, station par station, d'un département :
 *  - fichiers quotidiens Météo-France « Données climatologiques de base » (data.gouv.fr) ;
 *  - derniers jours absents du fichier : archive des observations du VPS (journées d'au moins 18 relevés) ;
 *  - normales 1991-2020 de chaque mois recalculées sur les fichiers mensuels (au moins 20 années).
 */
export const BASE = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE';
const ARCHIVE = (process.env.OBS_ARCHIVE_URL || 'https://dicton-du-jour.alertes-meteo.com/donnees/observations').replace(/\/$/, '');
const JOURS = 400;

export interface StationPluie {
  id: string;
  nom: string;
  lat: number;
  lon: number;
  alt: number;
  /** Pluie (mm) de chaque jour à partir de `debut` ; null : pas de mesure. */
  rr: (number | null)[];
  /** Normale de chaque mois (indice 0 = janvier), en mm ; null si la station n'a pas assez d'années. */
  normales: number[] | null;
}
export interface PluieDepartement {
  debut: string;
  fin: string;
  stations: StationPluie[];
}

const jour = (t: number) => new Date(t).toISOString().slice(0, 10);
const memoire = new Reserve<string, { a: number; v: Promise<PluieDepartement> }>(20);

export async function csv(url: string) {
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(90_000) });
  if (!r.ok) throw new Error(`${url} : ${r.status}`);
  const lignes = gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8').split('\n');
  const colonnes = lignes[0].trim().split(';');
  return { lignes: lignes.slice(1), col: (nom: string) => colonnes.indexOf(nom) };
}

/**
 * Relevés quotidiens d'un département (année en cours et précédente). Les premiers jours de janvier, Météo-France n'a pas encore renommé ses
 * fichiers : ceux de l'année d'avant sont lus. `premiere` : première année du fichier.
 */
export async function csvQuotidien(fichier: string, annee: number) {
  const lire = async (a: number) => ({ ...(await csv(`${BASE}/QUOT/Q_${fichier}_latest-${a - 1}-${a}_RR-T-Vent.csv.gz`)), premiere: a - 1 });
  const janvier = new Date().getUTCMonth() === 0;
  return lire(annee).catch((e) => {
    if (!janvier) throw e;
    return lire(annee - 1);
  });
}

const nomPropre = (n: string) => n.trim().replace(/_sapc$/i, '').toLowerCase().replace(/(^|[\s\-_'(])(\p{L})/gu, (_, s, l) => s + l.toUpperCase());

type Quotidien = Record<string, { rr?: number | null; tn?: number | null; n?: number }>;
const journees = new Reserve<string, { a: number; v: Promise<Quotidien | null> }>(60);

/** Relevés d'un jour de l'archive (toute la France) : gardés 30 minutes, une région les demande pour chacun de ses départements. */
export function journee(date: string): Promise<Quotidien | null> {
  const connue = journees.get(date);
  if (connue && Date.now() - connue.a < 30 * 60_000) return connue.v;
  const v = fetch(`${ARCHIVE}/jours/${date}/quotidien.json`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) })
    .then(async (r) => (r.ok ? ((await r.json()) as Quotidien) : null))
    .catch(() => {
      journees.delete(date);
      return null;
    });
  journees.set(date, { a: Date.now(), v });
  return v;
}

async function calculer(dep: string): Promise<PluieDepartement> {
  const aujourdhui = Date.parse(`${jour(Date.now())}T00:00:00Z`);
  const t0 = aujourdhui - JOURS * 86_400_000;
  const annee = new Date(aujourdhui).getUTCFullYear();
  // Corse : Météo-France réunit les deux départements dans les fichiers « 20 ».
  const fichier = dep === '2A' || dep === '2B' ? '20' : dep;
  const [quot, mens] = await Promise.all([csvQuotidien(fichier, annee), csv(`${BASE}/MENS/MENSQ_${fichier}_previous-1950-${annee - 2}.csv.gz`).catch(() => csv(`${BASE}/MENS/MENSQ_${fichier}_previous-1950-${annee - 3}.csv.gz`))]);

  const stations = new Map<string, StationPluie>();
  const [iP, iN, iLat, iLon, iAlt, iD, iRR] = ['NUM_POSTE', 'NOM_USUEL', 'LAT', 'LON', 'ALTI', 'AAAAMMJJ', 'RR'].map(quot.col);
  let dernier = -1;
  for (const ligne of quot.lignes) {
    const c = ligne.split(';');
    const d = c[iD];
    if (!d || !c[iRR]?.trim()) continue;
    const i = Math.round((Date.parse(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T00:00:00Z`) - t0) / 86_400_000);
    if (i < 0 || i >= JOURS) continue;
    const v = Number(c[iRR]);
    if (!Number.isFinite(v) || v < 0) continue;
    const id = c[iP].trim();
    let s = stations.get(id);
    if (!s) stations.set(id, (s = { id, nom: nomPropre(c[iN]), lat: Number(c[iLat]), lon: Number(c[iLon]), alt: Number(c[iAlt]), rr: Array(JOURS).fill(null), normales: null }));
    s.rr[i] = v;
    if (i > dernier) dernier = i;
  }

  if (fichier === '20') for (const [id, s] of stations) if (depStation('20', s.lat) !== dep) stations.delete(id);

  // Derniers jours, pas encore dans le fichier : archive des observations.
  for (let i = Math.max(0, dernier - 2); i < JOURS; i++) {
    const q = await journee(jour(t0 + i * 86_400_000));
    if (!q) continue;
    for (const s of stations.values()) {
      const v = q[s.id];
      if (s.rr[i] == null && v?.rr != null && v.rr >= 0 && v.rr <= 400 && (v.n ?? 0) >= 18) {
        s.rr[i] = v.rr;
        if (i > dernier) dernier = i;
      }
    }
  }
  if (dernier < 0) throw new Error(`Aucune pluie relevée pour le département ${dep}`);

  const [mP, mD, mRR] = ['NUM_POSTE', 'AAAAMM', 'RR'].map(mens.col);
  const cumuls = new Map<string, number[][]>();
  for (const ligne of mens.lignes) {
    const c = ligne.split(';');
    const id = c[mP]?.trim();
    if (!id || !stations.has(id) || !c[mRR]?.trim()) continue;
    const a = Number(c[mD].slice(0, 4));
    if (a < 1991 || a > 2020) continue;
    let m = cumuls.get(id);
    if (!m) cumuls.set(id, (m = Array.from({ length: 12 }, () => [])));
    m[Number(c[mD].slice(4, 6)) - 1].push(Number(c[mRR]));
  }
  for (const [id, m] of cumuls) {
    if (m.every((l) => l.length >= 20)) stations.get(id)!.normales = m.map((l) => Math.round((l.reduce((a, b) => a + b, 0) / l.length) * 10) / 10);
  }

  return { debut: jour(t0), fin: jour(t0 + dernier * 86_400_000), stations: [...stations.values()].map((s) => ({ ...s, rr: s.rr.slice(0, dernier + 1) })) };
}

/** Gardé 3 heures en mémoire ; un échec n'est pas mémorisé. */
export function pluieDepartement(dep: string): Promise<PluieDepartement> {
  const connu = memoire.get(dep);
  if (connu && Date.now() - connu.a < 3 * 3_600_000) return connu.v;
  const v = calculer(dep);
  memoire.set(dep, { a: Date.now(), v });
  v.catch(() => memoire.delete(dep));
  return v;
}
