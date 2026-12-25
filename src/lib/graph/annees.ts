import 'server-only';
import { gunzipSync } from 'node:zlib';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { REGION_PAR_DEPARTEMENT } from '../carte-meteo/regions-fr';
import type { AnneeGraph, MoisZone, ZoneAnnees } from './types';

/**
 * Séries annuelles du module Graph (« les 10 années les plus chaudes, froides, pluvieuses, sèches »), d'après les fichiers MENSUELS de
 * Météo-France (« Données climatologiques de base - mensuelles », data.gouv.fr : avant 1949, 1950-2024, 2025-2026).
 *
 * Méthode des écarts à la normale (les stations ouvrent et ferment : une simple moyenne des valeurs brutes changerait de niveau à chaque
 * fois) :
 *  - stations de 800 m d'altitude au plus ; un mois compte s'il manque au plus 3 jours de relevés ;
 *  - chaque station a sa normale 1991-2020 de chaque mois (au moins 20 années) ;
 *  - l'écart du département, mois par mois, est la moyenne des écarts de ses stations ;
 *  - une station fermée avant 1991 est « raccordée » : sa normale est déduite de la période où elle a mesuré en même temps que les
 *    autres (au moins 60 mois en commun) ; deux passes, pour remonter de proche en proche jusqu'aux plus anciennes ;
 *  - une région, la France : moyenne des écarts des départements présents ce mois-là (un tiers des départements de la région au moins,
 *    15 départements pour la France) ;
 *  - valeur de l'année = normale annuelle 1991-2020 de la zone + écart moyen des 12 mois (température) ou somme des écarts (pluie).
 * L'année en cours est estimée : les mois qui manquent encore (le mois en cours, les suivants) sont comptés à la normale.
 *
 * Le calcul lourd (≈ 200 Mo de fichiers) tourne en tâche de fond une fois par semaine ; les fichiers 2025-2026, petits, sont relus chaque jour.
 */
const BASE = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/MENS';
const DIR = process.env.GRAPH_CACHE_DIR || path.join(process.cwd(), '.cache', 'graph');
const ALT_MAX = 800;
const JOURS_MANQUANTS_MAX = 3;
const MIN_ANNEES_NORMALE = 20;
const MIN_MOIS_RACCORD = 60;
const MIN_VALEURS_RACCORD_MOIS = 4;
const MIN_DEPS_FRANCE = 15;
const DEBUT = 1900;
/** Première année gardée mois par mois : décembre 1958 ouvre l'hiver 1959. */
const DEBUT_MOIS = 1958;
/** Année en cours : classée seulement si au moins ce nombre de mois sont connus. */
const MIN_MOIS_ANNEE_EN_COURS = 9;
const CONCURRENCE = 4;
const TTL_ANCIEN_MS = 7 * 24 * 3_600_000;
const TTL_RECENT_MS = 24 * 3_600_000;
/** Dernière année des fichiers « previous » ; les mois suivants viennent du fichier « latest ». */
const FIN_ANCIEN = 2024;

const DEPS = Array.from({ length: 95 }, (_, i) => String(i + 1).padStart(2, '0'));
const regionDe = (dep: string) => (dep === '20' ? 'Corse' : REGION_PAR_DEPARTEMENT[dep] ?? null);

type Grandeur = 't' | 'r';
/** Écarts mensuels d'un département : clé AAAAMM → [écart moyen, nombre de stations]. */
type Ecarts = Record<string, [number, number]>;
interface DepAncien {
  /** Normales mensuelles des stations (réelles ou raccordées), pour lire les fichiers récents. */
  normales: Record<Grandeur, Record<string, number[]>>;
  /** Normale de chaque mois du département (stations à normale réelle seulement). */
  niveau: Record<Grandeur, (number | null)[]>;
  ecarts: Record<Grandeur, Ecarts>;
  stations: Record<Grandeur, number>;
}
interface Ancien {
  genere: string;
  deps: Record<string, DepAncien>;
}
interface Recent {
  genere: string;
  /** Écarts 2025-2026 par département. */
  deps: Record<string, Record<Grandeur, Ecarts>>;
}
interface Resultat {
  genere: string;
  zones: Record<string, ZoneAnnees>;
}

let memoire: { a: number; v: Resultat } | null = null;
/** Mois par mois, pour la carte « Évolution du climat par saison ». */
type ParMois = { genere: string; zones: Record<string, MoisZone> };
let memoireMois: ParMois | null = null;
let enCours: Promise<void> | null = null;
let avancement = 'démarrage';
let derniereErreur: string | null = null;
let dernierEssai = 0;

const nombre = (v: string | undefined) => {
  if (v == null || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const moyenne = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const arrondi = (v: number | null, d = 2) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);
const joursDuMois = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();

async function telecharger(url: string, delai = 180_000): Promise<Buffer | null> {
  for (let essai = 0; essai < 3; essai++) {
    try {
      const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(delai) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (essai === 2) throw new Error(`${url} : ${(e as Error).message}`);
      await new Promise((ok) => setTimeout(ok, 1500 * (essai + 1)));
    }
  }
  return null;
}

async function enParallele<T>(elements: T[], tache: (e: T) => Promise<void>) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCE, elements.length) }, async () => {
      while (i < elements.length) await tache(elements[i++]);
    }),
  );
}

async function lireJson<T>(fichier: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path.join(DIR, fichier), 'utf8')) as T;
  } catch {
    return null;
  }
}
async function ecrireJson(fichier: string, v: unknown) {
  await mkdir(DIR, { recursive: true });
  const tmp = path.join(DIR, `${fichier}.tmp`);
  await writeFile(tmp, JSON.stringify(v));
  await rename(tmp, path.join(DIR, fichier));
}

/** Valeurs mensuelles complètes d'un fichier MENSQ : station → AAAAMM → valeur, pour la température moyenne et la pluie. */
type Valeurs = Record<Grandeur, Map<string, Map<string, number>>>;
function lireMensuel(buf: Buffer, valeurs: Valeurs) {
  const lignes = gunzipSync(buf).toString('utf8').split('\n');
  const col = lignes[0].split(';');
  const i = (c: string) => col.indexOf(c);
  const [iP, iAlt, iD, iRR, iNRR, iTX, iNTX, iTN, iNTN, iTM] = ['NUM_POSTE', 'ALTI', 'AAAAMM', 'RR', 'NBRR', 'TX', 'NBTX', 'TN', 'NBTN', 'TM'].map(i);
  for (let k = 1; k < lignes.length; k++) {
    const c = lignes[k].split(';');
    if (c.length < col.length - 5) continue;
    const alt = nombre(c[iAlt]);
    if (alt == null || alt > ALT_MAX) continue;
    const ym = c[iD];
    if (!/^\d{6}$/.test(ym)) continue;
    const jours = joursDuMois(Number(ym.slice(0, 4)), Number(ym.slice(4, 6)));
    // Nombre de jours de relevés : absent dans les vieux fichiers (on accepte alors la valeur).
    const complet = (n: string | undefined) => {
      const v = nombre(n);
      return v == null || v >= jours - JOURS_MANQUANTS_MAX;
    };
    const id = c[iP];
    const tx = nombre(c[iTX]);
    const tn = nombre(c[iTN]);
    // Moyenne (maxi + mini) / 2, comme le reste du module Graph ; à défaut la moyenne mensuelle donnée par le fichier.
    const t = tx != null && tn != null && complet(c[iNTX]) && complet(c[iNTN]) ? (tx + tn) / 2 : tx == null && tn == null ? nombre(c[iTM]) : null;
    if (t != null) {
      let m = valeurs.t.get(id);
      if (!m) valeurs.t.set(id, (m = new Map()));
      m.set(ym, t);
    }
    const rr = nombre(c[iRR]);
    if (rr != null && complet(c[iNRR])) {
      let m = valeurs.r.get(id);
      if (!m) valeurs.r.set(id, (m = new Map()));
      m.set(ym, rr);
    }
  }
}

/** Écarts du département, mois par mois, d'après les stations dont on connaît la normale. */
function ecartsDe(series: Map<string, Map<string, number>>, normales: Map<string, number[]>): Map<string, number[]> {
  const parMois = new Map<string, number[]>();
  for (const [id, n] of normales) {
    const s = series.get(id);
    if (!s) continue;
    for (const [ym, v] of s) {
      const l = parMois.get(ym);
      const e = v - n[Number(ym.slice(4, 6)) - 1];
      if (l) l.push(e);
      else parMois.set(ym, [e]);
    }
  }
  return parMois;
}

/** Normales réelles (1991-2020) puis raccordées, niveau du département et écarts mensuels d'une grandeur. */
function traiter(series: Map<string, Map<string, number>>) {
  const normales = new Map<string, number[]>();
  for (const [id, s] of series) {
    const parMois: number[][] = Array.from({ length: 12 }, () => []);
    for (const [ym, v] of s) {
      const a = Number(ym.slice(0, 4));
      if (a >= 1991 && a <= 2020) parMois[Number(ym.slice(4, 6)) - 1].push(v);
    }
    if (parMois.every((l) => l.length >= MIN_ANNEES_NORMALE)) normales.set(id, parMois.map((l) => moyenne(l) as number));
  }
  const reelles = [...normales.values()];
  const niveau = Array.from({ length: 12 }, (_, m) => arrondi(moyenne(reelles.map((n) => n[m])), 3));
  // Raccord des stations sans normale : écart moyen à la série du département sur la période commune.
  for (let passe = 0; passe < 2; passe++) {
    const dep = new Map([...ecartsDe(series, normales)].map(([ym, l]) => [ym, moyenne(l) as number]));
    for (const [id, s] of series) {
      if (normales.has(id)) continue;
      const parMois: number[][] = Array.from({ length: 12 }, () => []);
      let commun = 0;
      for (const [ym, v] of s) {
        const e = dep.get(ym);
        if (e == null) continue;
        parMois[Number(ym.slice(4, 6)) - 1].push(v - e);
        commun++;
      }
      if (commun >= MIN_MOIS_RACCORD && parMois.every((l) => l.length >= MIN_VALEURS_RACCORD_MOIS)) normales.set(id, parMois.map((l) => moyenne(l) as number));
    }
  }
  const ecarts: Ecarts = {};
  for (const [ym, l] of ecartsDe(series, normales)) ecarts[ym] = [arrondi(moyenne(l), 3) as number, l.length];
  const stationsUtiles = [...normales.keys()].filter((id) => series.get(id)?.size).length;
  return { normales, niveau, ecarts, stations: stationsUtiles };
}

async function ancienDepartement(dep: string): Promise<DepAncien | null> {
  const valeurs: Valeurs = { t: new Map(), r: new Map() };
  for (const periode of ['avant-1949', `previous-1950-${FIN_ANCIEN}`]) {
    const buf = await telecharger(`${BASE}/MENSQ_${dep}_${periode}.csv.gz`);
    if (buf) lireMensuel(buf, valeurs);
  }
  if (!valeurs.t.size && !valeurs.r.size) return null;
  const t = traiter(valeurs.t);
  const r = traiter(valeurs.r);
  if (!t.normales.size && !r.normales.size) return null;
  const arr = (m: Map<string, number[]>) => Object.fromEntries([...m].map(([id, n]) => [id, n.map((v) => arrondi(v, 3) as number)]));
  return {
    normales: { t: arr(t.normales), r: arr(r.normales) },
    niveau: { t: t.niveau, r: r.niveau },
    ecarts: { t: t.ecarts, r: r.ecarts },
    stations: { t: t.stations, r: r.stations },
  };
}

async function construireAncien(): Promise<Ancien> {
  const deps: Record<string, DepAncien> = {};
  let faits = 0;
  await enParallele(DEPS, async (dep) => {
    try {
      const d = await ancienDepartement(dep);
      if (d) deps[dep] = d;
    } catch (e) {
      console.error('[graph-annees] département', dep, (e as Error).message);
    }
    faits++;
    avancement = `relevés mensuels depuis 1871 : ${faits} / ${DEPS.length} départements`;
  });
  if (Object.keys(deps).length < 60) throw new Error(`trop peu de départements lus (${Object.keys(deps).length})`);
  return { genere: new Date().toISOString(), deps };
}

/** Mois de 2025 et après : fichiers « latest », lus avec les normales des stations calculées sur les anciens fichiers. */
async function construireRecent(ancien: Ancien): Promise<Recent> {
  const deps: Recent['deps'] = {};
  const fin = new Date().getUTCFullYear();
  let faits = 0;
  await enParallele(Object.keys(ancien.deps), async (dep) => {
    try {
      const buf = await telecharger(`${BASE}/MENSQ_${dep}_latest-${FIN_ANCIEN + 1}-${fin}.csv.gz`, 60_000);
      if (buf) {
        const valeurs: Valeurs = { t: new Map(), r: new Map() };
        lireMensuel(buf, valeurs);
        const d = ancien.deps[dep];
        const ecarts = (g: Grandeur): Ecarts => {
          const res: Ecarts = {};
          for (const [ym, l] of ecartsDe(valeurs[g], new Map(Object.entries(d.normales[g])))) if (Number(ym.slice(0, 4)) > FIN_ANCIEN) res[ym] = [arrondi(moyenne(l), 3) as number, l.length];
          return res;
        };
        deps[dep] = { t: ecarts('t'), r: ecarts('r') };
      }
    } catch (e) {
      console.error('[graph-annees] récent', dep, (e as Error).message);
    }
    faits++;
    avancement = `relevés mensuels récents : ${faits} / ${Object.keys(ancien.deps).length} départements`;
  });
  return { genere: new Date().toISOString(), deps };
}

type EcartsZone = Record<Grandeur, { niveau: (number | null)[]; parAn: Map<number, Map<number, number>> }>;
/** Écarts mensuels d'une zone (liste de départements) : moyenne des écarts des départements présents (au moins `minimum`). */
function ecartsZone(presents: string[], ancien: Ancien, recent: Recent, minimum: number): EcartsZone {
  const res: EcartsZone = { t: { niveau: [], parAn: new Map() }, r: { niveau: [], parAn: new Map() } };
  for (const g of ['t', 'r'] as Grandeur[]) {
    const parMois = new Map<string, number[]>();
    for (const dep of presents) {
      const sources = [ancien.deps[dep].ecarts[g], recent.deps[dep]?.[g] ?? {}];
      for (const src of sources) {
        for (const [ym, [e]] of Object.entries(src)) {
          const l = parMois.get(ym);
          if (l) l.push(e);
          else parMois.set(ym, [e]);
        }
      }
    }
    const seuil = Math.min(minimum, presents.length);
    for (const [ym, l] of parMois) {
      if (l.length < seuil) continue;
      const a = Number(ym.slice(0, 4));
      let an = res[g].parAn.get(a);
      if (!an) res[g].parAn.set(a, (an = new Map()));
      an.set(Number(ym.slice(4, 6)), moyenne(l) as number);
    }
    res[g].niveau = Array.from({ length: 12 }, (_, m) => moyenne(presents.map((dep) => ancien.deps[dep].niveau[g][m]).filter((v): v is number => v != null)));
  }
  return res;
}

/** Valeurs mensuelles d'une zone : normale + écart ; `decalage` cale les températures de la France sur l'ITN. */
function moisDe(res: EcartsZone, decalage = 0): MoisZone {
  const fin = new Date().getUTCFullYear();
  const serie = (g: Grandeur, plus: number, d: number) =>
    Array.from({ length: fin - DEBUT_MOIS + 1 }, (_, i) =>
      Array.from({ length: 12 }, (_, m) => {
        const [n, e] = [res[g].niveau[m], res[g].parAn.get(DEBUT_MOIS + i)?.get(m + 1)];
        return n == null || e == null ? null : arrondi(g === 'r' ? Math.max(0, n + e) : n + e + plus, d);
      }),
    );
  return { debut: DEBUT_MOIS, t: serie('t', decalage, 2), r: serie('r', 0, 1) };
}

/** Séries annuelles d'une zone : valeur annuelle = normale + écarts. L'année en cours est estimée (mois manquants à la normale). */
function zoneDe(deps: string[], ancien: Ancien, recent: Recent, minimum: number): { annees: ZoneAnnees; ecarts: EcartsZone } | null {
  const presents = deps.filter((d) => ancien.deps[d]);
  if (!presents.length) return null;
  const maintenant = new Date();
  const anneeEnCours = maintenant.getUTCFullYear();
  const res = ecartsZone(presents, ancien, recent, minimum);
  const normaleT = res.t.niveau.every((v) => v != null) ? (res.t.niveau as number[]).reduce((a, b) => a + b, 0) / 12 : null;
  const normaleR = res.r.niveau.every((v) => v != null) ? (res.r.niveau as number[]).reduce((a, b) => a + b, 0) : null;

  // Année en cours : les mois connus doivent se suivre depuis janvier ; les suivants sont comptés à la normale.
  const moisConnus = (g: Grandeur) => {
    const an = res[g].parAn.get(anneeEnCours);
    let n = 0;
    while (an?.has(n + 1)) n++;
    return n;
  };
  const connusEnCours = Math.min(moisConnus('t'), moisConnus('r'));
  const estimee = connusEnCours >= MIN_MOIS_ANNEE_EN_COURS && connusEnCours < 12 ? { a: anneeEnCours, moisALaNormale: Array.from({ length: 12 - connusEnCours }, (_, k) => connusEnCours + 1 + k) } : undefined;

  const annees: AnneeGraph[] = [];
  const toutes = new Set([...res.t.parAn.keys(), ...res.r.parAn.keys()]);
  for (const a of [...toutes].sort((x, y) => x - y)) {
    if (a < DEBUT || a > anneeEnCours) continue;
    const valeur = (g: Grandeur, normale: number | null) => {
      const an = res[g].parAn.get(a);
      if (normale == null || !an) return null;
      const enCours = a === anneeEnCours;
      if (enCours && !estimee && an.size < 12) return null;
      const ecarts: number[] = [];
      for (let m = 1; m <= 12; m++) {
        const e = an.get(m);
        if (e != null && (!enCours || !estimee || m <= connusEnCours)) ecarts.push(e);
        else if (enCours && estimee && m > connusEnCours) ecarts.push(0);
        else return null;
      }
      return g === 't' ? normale + ecarts.reduce((s, e) => s + e, 0) / 12 : normale + ecarts.reduce((s, e) => s + e, 0);
    };
    const tm = valeur('t', normaleT);
    const rr = valeur('r', normaleR);
    if (tm == null && rr == null) continue;
    annees.push({ a, tm: arrondi(tm, 2), rr: arrondi(rr == null ? null : Math.max(0, rr), 0) });
  }
  if (!annees.length) return null;
  const zone: ZoneAnnees = {
    annees,
    normales: { tm: arrondi(normaleT, 2), rr: arrondi(normaleR, 0) },
    ...(estimee && annees.some((x) => x.a === estimee.a) ? { estimee } : {}),
    stations: { tm: presents.reduce((s, d) => s + ancien.deps[d].stations.t, 0), rr: presents.reduce((s, d) => s + ancien.deps[d].stations.r, 0) },
  };
  return { annees: zone, ecarts: res };
}

/**
 * Normale 1991-2020 de l'indicateur thermique national (ITN) de Météo-France : 12,97°C (moyenne de 30 stations de référence).
 * Notre France (moyenne des départements, chacun pesant autant) est environ 0,9°C plus fraîche : la série est décalée en bloc pour
 * que sa normale soit celle de l'ITN. Les écarts d'une année à l'autre, donc le classement, ne changent pas ; la pluie n'est pas touchée.
 */
const NORMALE_ITN = 12.97;
function calerSurItn(z: ZoneAnnees): ZoneAnnees {
  if (z.normales.tm == null) return z;
  const decalage = NORMALE_ITN - z.normales.tm;
  return {
    ...z,
    annees: z.annees.map((x) => ({ ...x, tm: x.tm == null ? null : arrondi(x.tm + decalage, 2) })),
    normales: { ...z.normales, tm: NORMALE_ITN },
  };
}

function assembler(ancien: Ancien, recent: Recent): { resultat: Resultat; mois: ParMois } {
  const zones: Record<string, ZoneAnnees> = {};
  const mois: Record<string, MoisZone> = {};
  const toutes = Object.keys(ancien.deps);
  const fr = zoneDe(toutes, ancien, recent, MIN_DEPS_FRANCE);
  if (fr) {
    zones.FR = calerSurItn(fr.annees);
    mois.FR = moisDe(fr.ecarts, NORMALE_ITN - (fr.annees.normales.tm ?? NORMALE_ITN));
  }
  const regions = new Map<string, string[]>();
  for (const dep of toutes) {
    const r = regionDe(dep);
    if (r) regions.set(r, [...(regions.get(r) ?? []), dep]);
  }
  for (const [r, deps] of regions) {
    const z = zoneDe(deps, ancien, recent, Math.max(1, Math.ceil(deps.length / 3)));
    if (z) [zones[`reg:${r}`], mois[`reg:${r}`]] = [z.annees, moisDe(z.ecarts)];
  }
  for (const dep of toutes) {
    const z = zoneDe([dep], ancien, recent, 1);
    if (z) [zones[`dep:${dep}`], mois[`dep:${dep}`]] = [z.annees, moisDe(z.ecarts)];
  }
  const genere = new Date().toISOString();
  return { resultat: { genere, zones }, mois: { genere, zones: mois } };
}

async function calculer() {
  let ancien = await lireJson<Ancien>('annees-ancien.json');
  if (!ancien || Date.now() - Date.parse(ancien.genere) > TTL_ANCIEN_MS) {
    avancement = 'relevés mensuels depuis 1871 : début';
    try {
      ancien = await construireAncien();
      await ecrireJson('annees-ancien.json', ancien);
    } catch (e) {
      if (!ancien) throw e;
      console.error('[graph-annees] fichiers anciens non rafraîchis :', (e as Error).message);
    }
  }
  const recent = await construireRecent(ancien);
  const { resultat, mois } = assembler(ancien, recent);
  await ecrireJson('mois.json', mois);
  memoireMois = mois;
  await ecrireJson('annees.json', resultat);
  memoire = { a: Date.now(), v: resultat };
  derniereErreur = null;
}

function lancer() {
  if (!enCours && derniereErreur && Date.now() - dernierEssai < 60_000) return;
  if (!enCours) dernierEssai = Date.now();
  enCours ??= calculer()
    .catch((e) => {
      derniereErreur = (e as Error).message;
      console.error('[graph-annees]', derniereErreur);
    })
    .finally(() => {
      enCours = null;
    });
}

/** Séries annuelles prêtes (éventuellement de la veille, le temps du rafraîchissement) ou état du calcul en tâche de fond. */
export async function chargerAnnees(): Promise<{ resultat: Resultat } | { avancement: string; erreur: string | null }> {
  if (!memoire) {
    const disque = await lireJson<Resultat>('annees.json');
    if (disque) memoire = { a: Date.parse(disque.genere) || 0, v: disque };
  }
  if (!memoire || Date.now() - memoire.a > TTL_RECENT_MS) lancer();
  if (memoire) return { resultat: memoire.v };
  return { avancement, erreur: derniereErreur };
}

/** Valeurs mensuelles d'une zone depuis 1958 ; même calcul, refait au plus une fois par jour, que les séries annuelles. */
export async function chargerMois(zone: string): Promise<{ mois: MoisZone | null } | { avancement: string }> {
  memoireMois ??= await lireJson<ParMois>('mois.json');
  if (!memoireMois || Date.now() - Date.parse(memoireMois.genere) > TTL_RECENT_MS) lancer();
  if (!memoireMois) return { avancement };
  return { mois: Object.hasOwn(memoireMois.zones, zone) ? memoireMois.zones[zone] : null };
}
