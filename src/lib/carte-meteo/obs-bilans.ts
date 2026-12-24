import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { ObsSnapshot, SixObs, StationRecords } from '@/lib/obs/types';
import { DEBUT_ARCHIVE, extremesQuotidiens } from './extremes-mois';
import { dateBreve, PREMIER_MOIS } from './bilans-temperature';
import { instantParis, jourParis } from './obs-pictos';
import { temperaturesObservees, type ModeTemperature, type ReleveTemperature, type ReponseTemperature } from './obs-temperature';
import { depStation } from './stations-bilan';

type ModeExtreme = Exclude<ModeTemperature, 'direct'>;
const arrondi = (v: number) => Math.round(v * 10) / 10;
const stationsUtiles = (snap: ObsSnapshot) => snap.stations.filter((s) => s.lat != null && s.lon != null && s.kind !== 'amateur');
const base = (s: ObsSnapshot['stations'][number]) => ({ id: s.id, nom: s.name, dep: depStation(s.dept, s.lat!), lat: s.lat!, lon: s.lon!, alt: s.alt ?? null, secondaire: s.kind === 'secondaire', h: null, exacte: false });

/** Une station compte si elle a une valeur au moins 80 % des jours du mois : sinon son extrême serait celui d'une partie du mois. */
const COUVERTURE_MIN = 0.8;

/** Température la plus haute ou la plus basse de chaque station dans le mois (AAAA-MM), avec son jour ; le mois en cours va jusqu'aux derniers relevés. */
export async function extremesDuMois(snap: ObsSnapshot, six: Record<string, SixObs[]>, mode: ModeExtreme, periode: string): Promise<ReponseTemperature | null> {
  const direct = temperaturesObservees(snap, six, mode, 0);
  if (!direct) return null;
  const aujourdhui = direct.jour;
  const courant = aujourdhui.slice(0, 7);
  const mois = /^\d{4}-\d{2}$/.test(periode) && periode >= PREMIER_MOIS && periode <= courant ? periode : courant;
  const enCours = mois === courant;
  const [a, m] = mois.split('-').map(Number);
  const nb = enCours ? Number(aujourdhui.slice(8)) : new Date(Date.UTC(a, m, 0)).getUTCDate();
  const dates = Array.from({ length: nb }, (_, i) => `${mois}-${String(i + 1).padStart(2, '0')}`).filter((d) => d >= DEBUT_ARCHIVE);
  const stations = stationsUtiles(snap);
  const lus = await extremesQuotidiens(dates, Date.now(), stations.map((s) => ({ id: s.id, lat: s.lat!, lon: s.lon!, alt: s.alt ?? null, dep: s.id.slice(0, 2) })), mode === 'maxi' ? 'tx' : 'tn');
  const joursLus = lus.filter((j) => j.date < aujourdhui && j.valeurs).length;
  const attendus = dates.filter((d) => d < aujourdhui).length;
  // Archive en grande partie illisible (panne passagère) : pas de carte plutôt qu'un extrême faux.
  if (joursLus < attendus * COUVERTURE_MIN) return null;
  const signe = mode === 'maxi' ? 1 : -1;
  const duJour = new Map(enCours ? direct.stations.map((s) => [s.id, s.v]) : []);
  const releves: ReleveTemperature[] = [];
  for (const s of stations) {
    let v: number | null = null;
    let jour = '';
    let n = 0;
    const retenir = (x: number, d: string) => {
      if (v == null || signe * x > signe * v) [v, jour] = [x, d];
    };
    for (const j of lus) {
      const x = j.valeurs?.get(s.id);
      if (x == null) continue;
      if (j.date < aujourdhui) n++;
      retenir(x, j.date);
    }
    if (n < joursLus * COUVERTURE_MIN) continue;
    const x = duJour.get(s.id);
    if (x != null) retenir(x, aujourdhui);
    if (v == null) continue;
    const q = Number(jour.slice(8));
    releves.push({ ...base(s), v: arrondi(v), moment: `le ${q === 1 ? '1er' : q}` });
  }
  const fin = enCours ? direct.jusqua : new Date(instantParis(jourParis(Date.UTC(a, m, 1, 12)), 0)).toISOString();
  return {
    majA: snap.updatedAt, mode, jour: dates[dates.length - 1], debut: new Date(instantParis(dates[0], 0)).toISOString(), jusqua: fin, complete: !enCours,
    bilan: { type: 'mois', periode: mois, du: dates[0], au: dates[dates.length - 1], enCours }, stations: releves, ecartees: [],
  };
}

const reponseRecords = (snap: ObsSnapshot, mode: ModeExtreme, bilan: NonNullable<ReponseTemperature['bilan']>, stations: ReleveTemperature[]): ReponseTemperature => {
  const instant = new Date().toISOString();
  return { majA: snap.updatedAt, mode, jour: jourParis(Date.now()), debut: instant, jusqua: instant, complete: true, bilan, stations, ecartees: [] };
};

/** Record de chaque station pour un mois du calendrier (MM), d'après les fiches climatologiques de Météo-France. */
export function recordsDuMois(snap: ObsSnapshot, records: Record<string, StationRecords>, mode: ModeExtreme, periode: string): ReponseTemperature | null {
  const mm = /^(0[1-9]|1[0-2])$/.test(periode) ? periode : jourParis(Date.now()).slice(5, 7);
  const champ = mode === 'maxi' ? 'tx' : 'tn';
  const releves = stationsUtiles(snap).flatMap((s): ReleveTemperature[] => {
    const r = records[s.id]?.monthly?.[String(Number(mm))]?.[champ];
    return r ? [{ ...base(s), v: arrondi(r.v), moment: /^\d{4}-\d{2}-\d{2}$/.test(r.d) ? `le ${dateBreve(r.d)}` : `en ${r.d.slice(0, 4)}` }] : [];
  });
  return releves.length < 200 ? null : reponseRecords(snap, mode, { type: 'record-mois', periode: mm }, releves);
}

/** Records par jour du calendrier (scripts/generer-records-jour.mjs) : valeurs et années, par station, un fichier par mois. */
interface FichierJour { jusqua: number; stations: Record<string, { depuis: number; tx: (number | null)[]; ax: (number | null)[]; tn: (number | null)[]; an: (number | null)[] }> }
const fichiers = new Map<string, Promise<FichierJour>>();
function lireFichier(mm: string): Promise<FichierJour> {
  let p = fichiers.get(mm);
  if (!p) {
    p = readFile(path.join(process.cwd(), 'data', 'records-jour', `${mm}.json.gz`)).then((b) => JSON.parse(gunzipSync(b).toString('utf8')) as FichierJour);
    p.catch(() => fichiers.delete(mm));
    fichiers.set(mm, p);
  }
  return p;
}

/** Première année de température de chaque station (celle de l'ouverture du poste est souvent bien plus ancienne : pluie seule). */
export async function debutTemperatures(mm: string): Promise<Map<string, number>> {
  const { stations } = await lireFichier(mm);
  return new Map(Object.entries(stations).map(([id, s]) => [id, s.depuis]));
}

/** Record de chaque station pour un jour du calendrier (MM-JJ), sur les stations qui ont au moins 20 ans de mesures ce jour-là. */
export async function recordsDuJour(snap: ObsSnapshot, mode: ModeExtreme, periode: string): Promise<ReponseTemperature | null> {
  // 2024, bissextile : le 29 février est accepté, le 31 avril non.
  const t = /^\d{2}-\d{2}$/.test(periode) ? Date.parse(`2024-${periode}T00:00:00Z`) : NaN;
  const jour = !Number.isNaN(t) && new Date(t).toISOString().slice(5, 10) === periode ? periode : jourParis(Date.now()).slice(5);
  const { stations } = await lireFichier(jour.slice(0, 2));
  const i = Number(jour.slice(3)) - 1;
  const releves = stationsUtiles(snap).flatMap((s): ReleveTemperature[] => {
    const f = stations[s.id];
    const v = f?.[mode === 'maxi' ? 'tx' : 'tn'][i];
    const annee = f?.[mode === 'maxi' ? 'ax' : 'an'][i];
    return v == null || !annee ? [] : [{ ...base(s), v, moment: `en ${annee}` }];
  });
  return releves.length < 200 ? null : reponseRecords(snap, mode, { type: 'record-jour', periode: jour }, releves);
}
