import 'server-only';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ObsSnapshot, SixObs } from '@/lib/obs/types';
import { nomStation } from './fiche-climat';
import anciens from './gels-anciens.json';
import { gelDouteux, saisonGelees, type ReponseGelees, type StationGelee } from './premieres-gelees';
import habitudes from './premieres-gelees.json';
import { momentGel, type SansGel } from './dernier-gel';
import { DEPARTEMENTS_FR } from './departements-fr';
import { jourParis } from './obs-pictos';
import type { ReleveTemperature, ReponseTemperature } from './obs-temperature';
import { detacher } from '@/lib/detacher';
import { csvQuotidien, journee } from './pluie-cumuls';
import { ajouterJours, joursEntre } from './pluie-totale';
import { depStation } from './stations-bilan';
import { retirerAberrantes } from './valeurs-aberrantes';

/**
 * Dernier jour de gel (minimale de 0°C ou moins) de chaque station : fichiers quotidiens contrôlés de Météo-France (data.gouv.fr), depuis
 * le 1er janvier de l'année d'avant ; avant cela, pour celles qui n'ont pas gelé depuis, gels-anciens.json (scripts/gels-anciens.mjs) ; puis relevés horaires et de 6 minutes. La minimale d'un jour J va de 18 h UTC la veille à 18 h UTC.
 */
const H = 3_600_000;
const VALIDITE = 6 * H;
const CONCURRENCE = 6;
const VERSION = 2;
/** Jours d'octobre à mai sans minimale, au plus, depuis le dernier gel connu : au-delà, un gel a pu passer inaperçu. */
const TROUS_MAX = 3;

export interface StationGel {
  id: string;
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number;
  /** Dernier jour de gel, nul si aucun depuis `debut`. */
  gel: string | null;
  /** Jours froids sans mesure depuis ce gel (ou depuis `debut`). */
  trous: number;
  /** Dernier jour mesuré. */
  fin: string;
  /** Premier gel de la saison (depuis le 1er août), et jours froids sans mesure avant lui. */
  premier?: string | null;
  trousAvant?: number;
}
interface Base { version: number; a: number; debut: string; stations: StationGel[] }

const FICHIER = path.join(process.env.OBS_CACHE_DIR || path.join(process.cwd(), '.cache', 'obs'), 'dernier-gel.json');
let base: Base | null = null;
let calcul: Promise<Base> | null = null;

const plausible = (t: number | null | undefined): t is number => t != null && Number.isFinite(t) && t > -45 && t < 45;
const jourFroid = (iso: string) => !['06', '07', '08', '09'].includes(iso.slice(5, 7));
/** Jours froids strictement entre deux dates. */
function joursFroidsEntre(a: string, b: string): number {
  let n = 0;
  for (let d = ajouterJours(a, 1); d < b; d = ajouterJours(d, 1)) if (jourFroid(d)) n++;
  return n;
}

/** Dernier gel d'une station qui n'a pas gelé depuis `debut`, et premier jour de ses mesures continues ; vide si l'archive ne va pas jusqu'à `debut`. */
type Anciens = { fin: string; stations: Record<string, (string | null)[]> };
export const gelAncien = (id: string, debut: string, a: Anciens = anciens): { gel: string | null; debut: string } => {
  const s = ajouterJours(a.fin, 1) === debut ? a.stations[id] : undefined;
  return { gel: s?.[0] ?? null, debut: s?.[1] ?? debut };
};

/** Dernier gel de chaque station d'un fichier quotidien (lignes rangées par station puis par date). */
export function gelsDuFichier(lignes: string[], col: (nom: string) => number, dep: string, debut: string, saison = '9999'): StationGel[] {
  const [iP, iN, iLat, iLon, iAlt, iD, iT] = ['NUM_POSTE', 'NOM_USUEL', 'LAT', 'LON', 'ALTI', 'AAAAMMJJ', 'TN'].map(col);
  const stations = new Map<string, StationGel>();
  for (const ligne of lignes) {
    const c = ligne.split(';');
    if (!c[iT]?.trim()) continue;
    const tn = Number(c[iT]);
    const d = `${c[iD].slice(0, 4)}-${c[iD].slice(4, 6)}-${c[iD].slice(6, 8)}`;
    if (!plausible(tn) || d < debut) continue;
    const id = c[iP].trim();
    let s = stations.get(id);
    if (!s) stations.set(id, (s = { id, nom: detacher(c[iN].trim()), dep: depStation(dep, Number(c[iLat])), lat: Number(c[iLat]), lon: Number(c[iLon]), alt: Number(c[iAlt]), gel: null, trous: 0, fin: ajouterJours(debut, -1) }));
    if (d <= s.fin) continue;
    s.trous += joursFroidsEntre(s.fin, d);
    if (d >= saison && !s.premier) {
      const veille = ajouterJours(saison, -1);
      s.trousAvant = (s.trousAvant ?? 0) + joursFroidsEntre(s.fin > veille ? s.fin : veille, d);
      if (tn <= 0) s.premier = d;
    }
    if (tn <= 0) [s.gel, s.trous] = [d, 0];
    s.fin = d;
  }
  return [...stations.values()];
}

async function calculer(): Promise<Base> {
  const annee = new Date().getUTCFullYear();
  const codes = [...new Set(Object.keys(DEPARTEMENTS_FR).filter((d) => d !== '99').map((d) => (d === '2A' || d === '2B' ? '20' : d)))];
  const stations: StationGel[] = [];
  const echecs: string[] = [];
  let debut = '';
  let suivant = 0;
  const lire = async (code: string) => {
    const { lignes, col, premiere } = await csvQuotidien(code, annee);
    // Au changement d'année, les fichiers sont renommés l'un après l'autre : le début le plus récent vaut pour tous.
    if (`${premiere}-01-01` > debut) debut = `${premiere}-01-01`;
    return gelsDuFichier(lignes, col, code, `${premiere}-01-01`, saisonGelees(jourParis(Date.now())));
  };
  await Promise.all(
    Array.from({ length: CONCURRENCE }, async () => {
      while (suivant < codes.length) {
        const code = codes[suivant++];
        const lu = await lire(code).catch(() => lire(code)).catch(() => null);
        if (lu) stations.push(...lu);
        else echecs.push(code);
      }
    }),
  );
  if (echecs.length) throw new Error(`minimales quotidiennes illisibles : ${echecs.join(', ')}`);
  return { version: VERSION, a: Date.now(), debut, stations };
}

/** Toute la France, gardée 6 heures en mémoire et sur disque ; la version d'avant sert pendant qu'une nouvelle se prépare, ou si la source est en panne. */
async function lireBase(): Promise<Base> {
  if (!base) base = await readFile(FICHIER, 'utf8').then((t) => JSON.parse(t) as Base).then((b) => (b.version === VERSION ? b : null)).catch(() => null);
  if (base && Date.now() - base.a < VALIDITE) return base;
  calcul ??= calculer()
    .then(async (b) => {
      base = b;
      await mkdir(path.dirname(FICHIER), { recursive: true })
        .then(() => writeFile(`${FICHIER}.tmp`, JSON.stringify(b)))
        .then(() => rename(`${FICHIER}.tmp`, FICHIER))
        .catch((e) => console.error('Dernier gel : copie sur disque', e));
      return b;
    })
    .finally(() => {
      calcul = null;
    });
  // Moins de trois jours de retard : les relevés horaires (96 heures) font le lien.
  if (base && Date.now() - base.a < 72 * H) {
    calcul.catch((e) => console.error('Dernier gel', e));
    return base;
  }
  return calcul;
}

/** Jours sans gel de chaque station au moment `maintenant` : le fichier, puis les relevés arrivés depuis. `archive` : minimales d'un jour. */
export async function joursSansGel(
  b: Pick<Base, 'debut' | 'stations'>,
  snap: ObsSnapshot,
  six: Record<string, SixObs[]>,
  maintenant: number,
  archive: (date: string) => Promise<Record<string, { tn?: number | null; n?: number }> | null>,
): Promise<{ gel: SansGel; stations: ReleveTemperature[]; ecartees: ReponseTemperature['ecartees']; dernier: number; premiers: Map<string, string> }> {
  const jour = jourParis(maintenant);
  const principales = new Set(snap.stations.filter((s) => s.kind === 'principale').map((s) => s.id));
  let dernier = 0;
  // Relevés arrivés après le fichier : la minimale de chaque station (contrôlée par ses voisines) et son dernier instant de gel.
  const recents = b.stations.map((s) => {
    const depuis = Date.parse(`${s.fin}T18:00:00Z`);
    let v = Infinity;
    let gel = 0;
    let gelPremier = Infinity;
    const heures = new Set<number>();
    for (const o of snap.obs[s.id] ?? []) {
      const t = Date.parse(o.time);
      const tn = plausible(o.tn) ? o.tn : o.t;
      if (t <= depuis || !plausible(tn)) continue;
      heures.add(t);
      v = Math.min(v, tn);
      if (tn <= 0) [gel, gelPremier] = [Math.max(gel, t), Math.min(gelPremier, t)];
    }
    for (const o of six[s.id] ?? []) {
      const t = Date.parse(o.time);
      if (t <= depuis || !plausible(o.t)) continue;
      v = Math.min(v, o.t);
      if (o.t <= 0) [gel, gelPremier] = [Math.max(gel, t), Math.min(gelPremier, t)];
      dernier = Math.max(dernier, t);
    }
    for (const t of heures) dernier = Math.max(dernier, t);
    return { ...s, v, gelRecent: gel, gelPremier, heures };
  });
  const { gardees, ecartees } = retirerAberrantes(recents.filter((s) => Number.isFinite(s.v)));
  const fiables = new Set(gardees.map((s) => s.id));
  const premierReleve = Date.parse(Object.values(snap.obs).reduce((m, l) => (l[0] && l[0].time < m ? l[0].time : m), '9999-12-31T00:00:00Z'));
  const jours = new Map<string, Awaited<ReturnType<typeof archive>>>();
  const stations: ReleveTemperature[] = [];
  /** Premier gel arrivé depuis la fin du fichier. */
  const premiers = new Map<string, string>();
  for (const s of recents) {
    if (Number.isFinite(s.v) && !fiables.has(s.id)) continue;
    let { gel, trous } = s;
    for (let d = ajouterJours(s.fin, 1); d < jour; d = ajouterJours(d, 1)) {
      const fin = Date.parse(`${d}T18:00:00Z`);
      let n = 0;
      for (const t of s.heures) if (t > fin - 24 * H && t <= fin) n++;
      if (n >= 18) continue;
      // Jour plus ancien que les relevés horaires gardés : archive des observations. Une station fermée depuis longtemps ne la fait pas lire.
      if (fin - 24 * H < premierReleve && joursEntre(d, jour) <= 15) {
        if (!jours.has(d)) jours.set(d, await archive(d));
        const x = jours.get(d)?.[s.id];
        if (plausible(x?.tn) && (x.n ?? 0) >= 18) {
          if (x.tn <= 0) {
            [gel, trous] = [d, 0];
            if (!premiers.has(s.id)) premiers.set(s.id, d);
          }
          continue;
        }
      }
      if (jourFroid(d)) trous++;
    }
    if (s.gelRecent) {
      const p = jourParis(s.gelPremier);
      if (!premiers.has(s.id) || p < premiers.get(s.id)!) premiers.set(s.id, p);
      const d = jourParis(s.gelRecent);
      // Les jours sans mesure d'avant ce gel ne comptent plus ; ceux d'après sont rares (relevés des dernières heures).
      if (!gel || d >= gel) [gel, trous] = [d, 0];
    }
    if (trous > TROUS_MAX) continue;
    const vieux = gel ? { gel, debut: b.debut } : gelAncien(s.id, b.debut);
    const v = Math.max(0, joursEntre(vieux.gel ?? vieux.debut, jour));
    stations.push({ id: s.id, nom: s.nom, dep: s.dep, lat: s.lat, lon: s.lon, alt: s.alt, v, h: null, exacte: false, moment: momentGel(vieux.gel, vieux.debut, jour), secondaire: !principales.has(s.id) });
  }
  return { gel: { jour }, stations, ecartees, dernier, premiers };
}

/** Rangs (jours depuis le 1er août) : habituel, le plus précoce, hivers mesurés, hivers sans gel. */
type Habitudes = Record<string, (number | null)[]>;
/** Première gelée de la saison de chaque station suivie depuis assez longtemps : le fichier, puis les relevés arrivés depuis. */
export async function geleesDeSaison(b: Pick<Base, 'debut' | 'stations'>, snap: ObsSnapshot, six: Record<string, SixObs[]>, maintenant: number, archive: Parameters<typeof joursSansGel>[4], h: Habitudes = habitudes): Promise<ReponseGelees> {
  const { gel, stations, premiers } = await joursSansGel(b, snap, six, maintenant, archive);
  const saison = saisonGelees(gel.jour);
  const suivies = new Set(stations.map((s) => s.id));
  const jourDe = (r: number | null) => (r == null ? null : ajouterJours(saison, r));
  const lues = b.stations.flatMap((s) => {
    const n = h[s.id.padStart(8, '0')];
    // Le premier gel du fichier vaut s'il est de cette saison ; sans gel dans le fichier, la station doit être suivie jusqu'à maintenant.
    const duFichier = s.premier && s.premier >= saison ? s.premier : null;
    if (!n || (duFichier || premiers.has(s.id) ? (s.trousAvant ?? 0) > TROUS_MAX : !suivies.has(s.id))) return [];
    const nom = nomStation(s.nom.replace(/-NIVOSE$/i, ''));
    const station: StationGelee = { id: s.id, nom, station: nom, dep: s.dep, lat: s.lat, lon: s.lon, alt: Math.round(s.alt), premier: duFichier ?? premiers.get(s.id) ?? null, habituel: jourDe(n[0]), etes: n[2] ?? 0 };
    return [{ station, plusTot: jourDe(n[1]) }];
  });
  const toutes = lues.map((x) => x.station);
  return { jour: gel.jour, saison, stations: lues.filter((x) => !gelDouteux(x.station, x.plusTot, toutes)).map((x) => x.station) };
}
export async function premieresGelees(snap: ObsSnapshot, six: Record<string, SixObs[]>): Promise<ReponseGelees | null> {
  const r = await geleesDeSaison(await lireBase(), snap, six, Date.now(), journee);
  return r.stations.length < 200 ? null : r;
}

/** Réponse de l'affiche « Depuis quand il n'a pas gelé ». */
export async function depuisDernierGel(snap: ObsSnapshot, six: Record<string, SixObs[]>): Promise<ReponseTemperature | null> {
  const b = await lireBase();
  const { gel, stations, ecartees, dernier } = await joursSansGel(b, snap, six, Date.now(), journee);
  if (stations.length < 200 || !dernier) return null;
  return { majA: snap.updatedAt, mode: 'direct', jour: gel.jour, debut: '', jusqua: new Date(dernier).toISOString(), complete: false, sansGel: gel, stations, ecartees };
}
