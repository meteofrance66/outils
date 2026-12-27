import 'server-only';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { detacher } from '@/lib/detacher';
import type { ObsSnapshot } from '@/lib/obs/types';
import { csvQuotidien, journee } from './pluie-cumuls';
import { DEPARTEMENTS_FR } from './departements-fr';
import { ajouterJours, bornesPluie, joursEntre } from './pluie-totale';
import { distanceKm } from './radar';
import { depStation } from './stations-bilan';
import type { ReleveTemperature, ReponseTemperature } from './obs-temperature';

/**
 * Pluie totale entre deux dates, pour toutes les stations de métropole (Actu, « Pluie totale ») : fichiers quotidiens de Météo-France
 * (data.gouv.fr), complétés pour les derniers jours par les relevés horaires. Journée de pluie : 6 h UTC à 6 h UTC le lendemain.
 */
const JOURS = 400;
const VALIDITE = 3 * 3_600_000;
const CONCURRENCE = 8;
export interface StationPeriode { id: string; nom: string; dep: string; lat: number; lon: number; alt: number; rr: (number | null)[] }
type Station = StationPeriode;
/** À augmenter quand le calcul change : la copie sur disque d'une version précédente est ignorée. */
const VERSION = 2;
interface Base { version: number; a: number; debut: string; fin: string; stations: Station[] }

const FICHIER = path.join(process.env.OBS_CACHE_DIR || path.join(process.cwd(), '.cache', 'obs'), 'pluie-periode.json');
let base: Base | null = null;
let calcul: Promise<Base> | null = null;

async function lireDepartement(fichier: string, debut: string, annee: number): Promise<Station[]> {
  const { lignes, col } = await csvQuotidien(fichier, annee);
  const [iP, iN, iLat, iLon, iAlt, iD, iRR] = ['NUM_POSTE', 'NOM_USUEL', 'LAT', 'LON', 'ALTI', 'AAAAMMJJ', 'RR'].map(col);
  const stations = new Map<string, Station>();
  for (const ligne of lignes) {
    const c = ligne.split(';');
    const d = c[iD];
    if (!d || !c[iRR]?.trim()) continue;
    const i = joursEntre(debut, `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`);
    const v = Number(c[iRR]);
    if (i < 0 || i >= JOURS || !Number.isFinite(v) || v < 0) continue;
    const id = c[iP].trim();
    let s = stations.get(id);
    if (!s) stations.set(id, (s = { id, nom: detacher(c[iN].trim()), dep: depStation(fichier, Number(c[iLat])), lat: Number(c[iLat]), lon: Number(c[iLon]), alt: Number(c[iAlt]), rr: Array(JOURS).fill(null) }));
    s.rr[i] = v;
  }
  return [...stations.values()];
}

/** Pluie d'une journée (6 h UTC à 6 h UTC le lendemain) d'après les relevés horaires ; 18 heures au moins, comme pour l'archive des observations. */
export function pluieJournee(obs: { time: string; rr1?: number }[] | undefined, date: string): number | null {
  const de = Date.parse(`${date}T06:00:00Z`);
  let v = 0;
  let n = 0;
  for (const o of obs ?? []) {
    const t = Date.parse(o.time);
    if (t <= de || t > de + 24 * 3_600_000 || o.rr1 == null || o.rr1 < 0 || o.rr1 > 150) continue;
    v += o.rr1;
    n++;
  }
  return n >= 18 ? Math.round(v * 10) / 10 : null;
}

async function calculer(snap: ObsSnapshot): Promise<Base> {
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const debut = ajouterJours(aujourdhui, 1 - JOURS);
  const annee = Number(aujourdhui.slice(0, 4));
  // « 99 » : l'Andorre, sans fichier de Météo-France.
  const codes = [...new Set(Object.keys(DEPARTEMENTS_FR).filter((d) => d !== '99').map((d) => (d === '2A' || d === '2B' ? '20' : d)))];
  const stations: Station[] = [];
  let suivant = 0;
  const echecs: string[] = [];
  await Promise.all(
    Array.from({ length: CONCURRENCE }, async () => {
      while (suivant < codes.length) {
        const code = codes[suivant++];
        const lu = await lireDepartement(code, debut, annee).catch(() => lireDepartement(code, debut, annee)).catch(() => null);
        if (lu) stations.push(...lu);
        else echecs.push(code);
      }
    }),
  );
  // Une carte de France avec des départements vides serait fausse : mieux vaut garder la précédente.
  if (echecs.length) throw new Error(`pluie quotidienne illisible : ${echecs.join(', ')}`);
  // Dernier jour bien couvert. Les jours qui manquent aux fichiers viennent des relevés horaires (96 dernières heures), additionnés de
  // 6 h UTC à 6 h UTC comme eux ; à défaut, de l'archive des observations (jour UTC, 18 relevés au moins). La journée en cours ne compte pas.
  const couverture = (i: number) => stations.reduce((n, s) => n + (s.rr[i] == null ? 0 : 1), 0);
  const attendue = Math.max(...Array.from({ length: 30 }, (_, k) => couverture(JOURS - 40 + k)));
  let fin = JOURS - 1;
  while (fin > 0 && couverture(fin) < attendue * 0.5) fin--;
  for (let i = fin + 1; i < JOURS - 1; i++) {
    const date = ajouterJours(debut, i);
    for (const s of stations) s.rr[i] ??= pluieJournee(snap.obs[s.id], date);
    if (couverture(i) < attendue * 0.5 && ajouterJours(date, 1) < aujourdhui) {
      const q = await journee(date);
      for (const s of stations) {
        const v = q?.[s.id];
        if (s.rr[i] == null && v?.rr != null && v.rr >= 0 && v.rr <= 400 && (v.n ?? 0) >= 18) s.rr[i] = v.rr;
      }
    }
    // Un jour trop peu couvert arrête la période : la suite serait incomplète.
    if (couverture(i) < attendue * 0.5) break;
    fin = i;
  }
  return { version: VERSION, a: Date.now(), debut, fin: ajouterJours(debut, fin), stations };
}

/** Toute la France, gardée 3 heures en mémoire et sur disque ; une version plus ancienne sert pendant qu'une nouvelle se prépare. */
export async function lireBase(snap: ObsSnapshot): Promise<Base> {
  if (!base) base = await readFile(FICHIER, 'utf8').then((t) => JSON.parse(t) as Base).then((b) => (b.version === VERSION ? b : null)).catch(() => null);
  if (base && Date.now() - base.a < VALIDITE) return base;
  calcul ??= calculer(snap)
    .then(async (b) => {
      base = b;
      await mkdir(path.dirname(FICHIER), { recursive: true })
        .then(() => writeFile(`${FICHIER}.tmp`, JSON.stringify(b)))
        .then(() => rename(`${FICHIER}.tmp`, FICHIER))
        .catch((e) => console.error('Pluie totale : copie sur disque', e));
      return b;
    })
    .finally(() => {
      calcul = null;
    });
  // Moins de deux jours de retard : la version connue suffit en attendant.
  if (base && Date.now() - base.a < 48 * 3_600_000) {
    calcul.catch((e) => console.error('Pluie totale', e));
    return base;
  }
  return calcul;
}

/** Totaux des stations entre deux jours (indices compris) ; 3 % de jours manquants au plus (un jour dès 30 jours : la veille n'est pas encore publiée partout), et aucun sur une période plus courte. */
export function totaux(stations: Station[], i0: number, i1: number): (Omit<Station, 'rr'> & { v: number })[] {
  const n = i1 - i0 + 1;
  const manquantsMax = n >= 30 ? Math.max(1, Math.floor(n * 0.03)) : 0;
  const bruts = stations.flatMap(({ rr, ...s }) => {
    let v = 0;
    let manquants = 0;
    for (let i = i0; i <= i1; i++) {
      const x = rr[i];
      if (x == null) manquants++;
      else v += x;
    }
    return manquants > manquantsMax ? [] : [{ ...s, v: Math.round(v * 10) / 10 }];
  });
  // Pluviomètre bouché ou déréglé : presque rien, ou bien trop, par rapport aux cinq stations les plus proches (à moins de 40 km).
  return bruts.filter((s) => {
    const voisines = bruts
      .filter((x) => x !== s && Math.abs(x.lat - s.lat) < 0.4 && Math.abs(x.lon - s.lon) < 0.6)
      .map((x) => ({ v: x.v, km: distanceKm(s.lat, s.lon, x.lat, x.lon) }))
      .filter((x) => x.km <= 40)
      .sort((a, b) => a.km - b.km)
      .slice(0, 5)
      .map((x) => x.v)
      .sort((a, b) => a - b);
    if (voisines.length < 3) return true;
    const mediane = voisines[Math.floor(voisines.length / 2)];
    return !(mediane >= 30 && s.v < mediane * 0.15) && !(s.v >= 100 && s.v > voisines[voisines.length - 1] * 5);
  });
}

/** Réponse de l'affiche « Pluie totale » pour une période demandée (voir bornesPluie). */
export async function pluieTotale(snap: ObsSnapshot, demande: string): Promise<ReponseTemperature> {
  const b = await lireBase(snap);
  const { du, au } = bornesPluie(demande, b.debut, b.fin);
  const principales = new Set(snap.stations.filter((s) => s.kind === 'principale').map((s) => s.id));
  const stations: ReleveTemperature[] = totaux(b.stations, joursEntre(b.debut, du), joursEntre(b.debut, au)).map((s) => ({ ...s, h: null, exacte: false, secondaire: !principales.has(s.id) }));
  return {
    majA: new Date(b.a).toISOString(), mode: 'maxi', jour: au, debut: `${du}T06:00:00.000Z`, jusqua: `${ajouterJours(au, 1)}T06:00:00.000Z`, complete: true,
    grandeur: 'pluie', cumul: { du, au, min: b.debut, max: b.fin }, stations, ecartees: [],
  };
}
