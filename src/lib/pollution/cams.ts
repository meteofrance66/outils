/**
 * Prévision de la qualité de l'air de Copernicus (CAMS Europe, ensemble des modèles européens, maille de 0,1°), sur 4 jours, plus la veille.
 * Accès par la clé personnelle de l'Atmosphere Data Store (CAMS_ADS_KEY dans le .env du serveur), licence du jeu acceptée sur le site.
 *
 * Une demande par jour : l'ADS prépare le fichier (quelques minutes), on le télécharge (zip contenant un NetCDF classique),
 * on calcule pour chaque maille le maximum horaire d'O₃ et de NO₂ et la moyenne de PM10 et PM2,5 de chaque journée (heure de Paris),
 * puis l'indice de chaque commune (maille la plus proche de son centre) avec les seuils de l'indice ATMO. Le résultat est gardé
 * en mémoire et sur le disque jusqu'à la prévision du lendemain.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SEUILS_ATMO, classeDe, type Indices, type JourAtmo, type ReponseAtmo } from './atmo-commun';
import { lireNetcdf, type FichierNc } from './netcdf';
import { lireZip } from './zip';

const BASE = 'https://ads.atmosphere.copernicus.eu/api/retrieve/v1';
const JEU = 'cams-europe-air-quality-forecasts';
const URL_CENTRES = 'https://geo.api.gouv.fr/communes?fields=code,centre&format=json';
/** France métropolitaine et Corse, avec une marge : [nord, ouest, sud, est]. */
const ZONE = [51.6, -5.6, 41.0, 10.0];
const VARIABLES: Record<string, string> = { ozone: 'o3_conc', nitrogen_dioxide: 'no2_conc', particulate_matter_10um: 'pm10_conc', 'particulate_matter_2.5um': 'pm2p5_conc' };
/** Heures de journée (Paris) exigées pour qu'un jour soit calculé. */
const HEURES_MIN = 18;
const DOSSIER = join(tmpdir(), 'outils-cams');

export class ErreurCams extends Error {
  constructor(
    message: string,
    readonly motif: 'non_configure' | 'refuse' | 'indisponible' | 'en_preparation',
  ) {
    super(message);
  }
}

const etat = ((globalThis as { __camsEurope?: unknown }).__camsEurope ??= {
  reponse: null as ReponseAtmo | null,
  enCours: null as Promise<ReponseAtmo> | null,
  centres: null as Promise<{ code: string; lat: number; lon: number }[]> | null,
  dernierEchec: 0,
  derniereErreur: null as ErreurCams | null,
}) as {
  reponse: ReponseAtmo | null;
  enCours: Promise<ReponseAtmo> | null;
  centres: Promise<{ code: string; lat: number; lon: number }[]> | null;
  dernierEchec: number;
  derniereErreur: ErreurCams | null;
};

const jourParis = (t: number) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const decaler = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

function cle(): string {
  const k = process.env.CAMS_ADS_KEY?.trim();
  if (!k) throw new ErreurCams('Clé Copernicus absente du .env du serveur (CAMS_ADS_KEY).', 'non_configure');
  return k;
}

async function appel(url: string, init: RequestInit = {}): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(url, { ...init, headers: { 'PRIVATE-TOKEN': cle(), ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers ?? {}) }, cache: 'no-store', signal: AbortSignal.timeout(120_000) });
  } catch (e) {
    if (e instanceof ErreurCams) throw e;
    throw new ErreurCams(`Copernicus injoignable : ${(e as Error).message}`, 'indisponible');
  }
  if (r.status === 401) throw new ErreurCams('Clé Copernicus refusée.', 'refuse');
  if (r.status === 403) throw new ErreurCams(`Copernicus refuse la demande (HTTP 403) : licence du jeu « CAMS European air quality forecasts » à accepter ? ${(await r.text().catch(() => '')).slice(0, 200)}`, 'refuse');
  return r;
}

/** Demande à l'ADS la prévision du passage `run` (AAAA-MM-JJ, 0 h UTC) et renvoie l'archive zip téléchargée. */
async function telecharger(run: string, echeanceMax: number): Promise<Buffer> {
  const inputs = {
    variable: Object.keys(VARIABLES),
    model: ['ensemble'],
    level: ['0'],
    date: [`${run}/${run}`],
    type: ['forecast'],
    time: ['00:00'],
    leadtime_hour: Array.from({ length: echeanceMax + 1 }, (_, h) => String(h)),
    data_format: 'netcdf_zip',
    area: ZONE,
  };
  const r = await appel(`${BASE}/processes/${JEU}/execution`, { method: 'POST', body: JSON.stringify({ inputs }) });
  const job = (await r.json().catch(() => ({}))) as { jobID?: string; status?: string; detail?: string; title?: string };
  if (!r.ok || !job.jobID) throw new ErreurCams(`Demande Copernicus refusée (HTTP ${r.status}) : ${job.title ?? ''} ${job.detail ?? ''}`.trim(), r.status === 400 ? 'refuse' : 'indisponible');
  // L'ADS prépare le fichier : quelques minutes en général, jusqu'à 20 min si la file d'attente est chargée.
  const debut = Date.now();
  let statut = job.status ?? 'accepted';
  while (statut !== 'successful') {
    if (statut === 'failed' || statut === 'rejected' || statut === 'dismissed') {
      const detail = (await (await appel(`${BASE}/jobs/${job.jobID}/results`)).json().catch(() => ({}))) as { title?: string; traceback?: string; detail?: string };
      throw new ErreurCams(`Copernicus : préparation du ${run} en échec (${statut}) ${detail.title ?? detail.detail ?? ''}`.trim(), 'indisponible');
    }
    if (Date.now() - debut > 25 * 60_000) throw new ErreurCams('Copernicus : préparation trop longue (plus de 25 min).', 'indisponible');
    await attendre(Date.now() - debut < 60_000 ? 5_000 : 15_000);
    const s = (await (await appel(`${BASE}/jobs/${job.jobID}`)).json().catch(() => ({}))) as { status?: string };
    statut = s.status ?? statut;
  }
  const res = (await (await appel(`${BASE}/jobs/${job.jobID}/results`)).json().catch(() => ({}))) as { asset?: { value?: { href?: string } } };
  const href = res.asset?.value?.href;
  if (!href) throw new ErreurCams('Copernicus : lien du fichier absent de la réponse.', 'indisponible');
  const f = await fetch(href, { signal: AbortSignal.timeout(10 * 60_000) });
  if (!f.ok) throw new ErreurCams(`Copernicus : téléchargement du fichier (HTTP ${f.status})`, 'indisponible');
  return Buffer.from(await f.arrayBuffer());
}

function centresCommunes() {
  etat.centres ??= fetch(URL_CENTRES, { signal: AbortSignal.timeout(60_000) })
    .then((r) => {
      if (!r.ok) throw new Error(`geo.api.gouv.fr : HTTP ${r.status}`);
      return r.json() as Promise<{ code: string; centre?: { coordinates?: [number, number] } }[]>;
    })
    .then((l) => l.filter((c) => c.centre?.coordinates).map((c) => ({ code: c.code, lon: c.centre!.coordinates![0], lat: c.centre!.coordinates![1] })))
    .catch((e) => {
      etat.centres = null;
      throw e;
    });
  return etat.centres;
}

/** Valeurs journalières par maille : maximum horaire (O₃, NO₂) ou moyenne (PM), par jour de Paris. */
export interface GrilleJour {
  date: string;
  o3: Float32Array;
  no2: Float32Array;
  pm10: Float32Array;
  pm25: Float32Array;
}

export function journees(nc: FichierNc, run: string, depuis: string, heuresMin = HEURES_MIN): { lat: number[]; lon: number[]; jours: GrilleJour[] } {
  const lat = [...nc.lire('latitude')];
  const lon = [...nc.lire('longitude')].map((x) => (x > 180 ? x - 360 : x));
  const n = lat.length * lon.length;
  const t0 = Date.parse(`${run}T00:00:00Z`);
  const parJour = new Map<string, number[]>();
  for (let r = 0; r < nc.nEnregistrements; r++) {
    const heures = nc.lire('time', r)[0];
    const jour = jourParis(t0 + heures * 3_600_000);
    if (jour < depuis) continue;
    (parJour.get(jour) ?? parJour.set(jour, []).get(jour)!).push(r);
  }
  const manquante = (v: number) => !Number.isFinite(v) || v < -900;
  const jours: GrilleJour[] = [];
  for (const [date, enregs] of [...parJour.entries()].sort()) {
    if (enregs.length < heuresMin) continue;
    const g: GrilleJour = { date, o3: new Float32Array(n).fill(NaN), no2: new Float32Array(n).fill(NaN), pm10: new Float32Array(n), pm25: new Float32Array(n) };
    const compte10 = new Uint16Array(n);
    const compte25 = new Uint16Array(n);
    for (const r of enregs) {
      const o3 = nc.lire('o3_conc', r);
      const no2 = nc.lire('no2_conc', r);
      const pm10 = nc.lire('pm10_conc', r);
      const pm25 = nc.lire('pm2p5_conc', r);
      for (let i = 0; i < n; i++) {
        if (!manquante(o3[i]) && !(o3[i] <= g.o3[i])) g.o3[i] = o3[i];
        if (!manquante(no2[i]) && !(no2[i] <= g.no2[i])) g.no2[i] = no2[i];
        if (!manquante(pm10[i])) (g.pm10[i] += pm10[i]), compte10[i]++;
        if (!manquante(pm25[i])) (g.pm25[i] += pm25[i]), compte25[i]++;
      }
    }
    for (let i = 0; i < n; i++) {
      g.pm10[i] = compte10[i] ? g.pm10[i] / compte10[i] : NaN;
      g.pm25[i] = compte25[i] ? g.pm25[i] / compte25[i] : NaN;
    }
    jours.push(g);
  }
  return { lat, lon, jours };
}

/** Indice de chaque commune : maille la plus proche de son centre, sous-indices aux seuils ATMO, indice = le plus mauvais. */
export function indicesCommunes(grille: { lat: number[]; lon: number[]; jours: GrilleJour[] }, centres: { code: string; lat: number; lon: number }[], run: string): JourAtmo[] {
  const { lat, lon } = grille;
  const pas = (t: number[]) => (t[t.length - 1] - t[0]) / (t.length - 1);
  const [dLat, dLon] = [pas(lat), pas(lon)];
  const maille = (la: number, lo: number) => {
    const j = Math.round((la - lat[0]) / dLat);
    const i = Math.round((lo - lon[0]) / dLon);
    return j < 0 || j >= lat.length || i < 0 || i >= lon.length ? -1 : j * lon.length + i;
  };
  const mailles = centres.map((c) => [c.code, maille(c.lat, c.lon)] as const).filter(([, m]) => m >= 0);
  return grille.jours.map((g) => {
    const communes: Record<string, Indices> = {};
    for (const [code, m] of mailles) {
      const no2 = classeDe(g.no2[m], SEUILS_ATMO.no2);
      const o3 = classeDe(g.o3[m], SEUILS_ATMO.o3);
      const pm10 = classeDe(g.pm10[m], SEUILS_ATMO.pm10);
      const pm25 = classeDe(g.pm25[m], SEUILS_ATMO.pm25);
      const q = Math.max(no2, o3, pm10, pm25);
      if (q > 0) communes[code] = [q, no2, 0, o3, pm10, pm25, 0];
    }
    return { date: g.date, maj: `${run}T00:00:00Z`, sources: ['Copernicus CAMS (ensemble)'], zones: [], communes };
  });
}

async function lireDisque(run: string): Promise<ReponseAtmo | null> {
  try {
    return JSON.parse(await readFile(join(DOSSIER, `cams-${run}.json`), 'utf8')) as ReponseAtmo;
  } catch {
    return null;
  }
}

/** Indices par commune des journées d'une prévision (depuis le jour `depuis`), lus dans l'archive zip de l'ADS. */
async function joursDuFichier(zip: Buffer, run: string, depuis: string): Promise<JourAtmo[]> {
  const fichiers = lireZip(zip);
  const entree = fichiers.find((e) => /\.nc$/i.test(e.nom) && /^ENS/i.test(e.nom)) ?? fichiers.find((e) => /\.nc$/i.test(e.nom));
  if (!entree) throw new ErreurCams('Copernicus : fichier NetCDF absent de l’archive.', 'indisponible');
  const grille = journees(lireNetcdf(entree.extraire()), run, depuis);
  return indicesCommunes(grille, await centresCommunes(), run).filter((j) => Object.keys(j.communes).length > 0);
}

/**
 * La veille (J-1) : la journée d'hier telle que la prévoyait le passage d'hier (0 h UTC), gardée sur le disque.
 * Elle vient du fichier d'hier s'il est encore là, sinon d'une petite demande (24 h d'échéances). Absente en cas d'échec.
 */
async function jourVeille(hier: string): Promise<JourAtmo | null> {
  const chemin = join(DOSSIER, `cams-veille-${hier}.json`);
  try {
    return JSON.parse(await readFile(chemin, 'utf8')) as JourAtmo;
  } catch {
    /* pas encore calculée */
  }
  let jour = (await lireDisque(hier))?.jours.find((j) => j.date === hier && j.maj.startsWith(hier)) ?? null;
  if (!jour) {
    try {
      jour = (await joursDuFichier(await telecharger(hier, 24), hier, hier)).find((j) => j.date === hier) ?? null;
    } catch (e) {
      console.error('CAMS : journée de la veille indisponible', (e as Error).message);
      return null;
    }
  }
  if (jour) {
    await mkdir(DOSSIER, { recursive: true }).catch(() => {});
    await writeFile(chemin, JSON.stringify(jour)).catch(() => {});
  }
  return jour;
}

async function construire(aujourdhui: string): Promise<ReponseAtmo> {
  const hier = decaler(aujourdhui, -1);
  const veille = jourVeille(hier);
  // La prévision du jour (passage de 0 h UTC) est publiée dans la matinée ; avant, celle de la veille couvre encore J-1 à J+2.
  const essais: [string, number][] = [
    [aujourdhui, 95],
    [hier, 96],
  ];
  let derniere: unknown = null;
  for (const [run, echeance] of essais) {
    const disque = await lireDisque(run);
    if (disque && disque.aujourdhui === aujourdhui) return avecVeille(disque, await veille, run);
    try {
      const jours = await joursDuFichier(await telecharger(run, echeance), run, hier);
      if (!jours.some((j) => j.date >= aujourdhui)) throw new ErreurCams(`Copernicus : aucune journée exploitable dans la prévision du ${run}.`, 'indisponible');
      return avecVeille({ source: 'cams', genere: new Date().toISOString(), aujourdhui, jours }, await veille, run);
    } catch (e) {
      if (e instanceof ErreurCams && (e.motif === 'refuse' || e.motif === 'non_configure')) throw e;
      derniere = e;
    }
  }
  throw derniere instanceof ErreurCams ? derniere : new ErreurCams(`Copernicus : ${(derniere as Error)?.message ?? 'prévision indisponible'}`, 'indisponible');
}

/** Ajoute la veille en tête si la prévision ne la contient pas, puis garde le résultat sur le disque. */
async function avecVeille(reponse: ReponseAtmo, veille: JourAtmo | null, run: string): Promise<ReponseAtmo> {
  const hier = decaler(reponse.aujourdhui, -1);
  const jours = reponse.jours.filter((j) => j.date >= hier);
  const complete = { ...reponse, jours: veille && !jours.some((j) => j.date === hier) ? [veille, ...jours] : jours };
  await mkdir(DOSSIER, { recursive: true }).catch(() => {});
  await writeFile(join(DOSSIER, `cams-${run}.json`), JSON.stringify(complete)).catch(() => {});
  return complete;
}

/**
 * Prévision CAMS par commune. La préparation prend plusieurs minutes : sans résultat prêt, elle est lancée en tâche de fond
 * et l'appel renvoie une ErreurCams « en_preparation » (la page réessaie). Un échec n'est retenté qu'au bout de 15 min.
 */
export async function previsionCams(): Promise<ReponseAtmo> {
  const aujourdhui = jourParis(Date.now());
  if (etat.reponse?.aujourdhui === aujourdhui) return etat.reponse;
  cle();
  if (!etat.enCours) {
    if (etat.derniereErreur && Date.now() - etat.dernierEchec < 15 * 60_000) {
      if (etat.reponse) return etat.reponse;
      throw etat.derniereErreur;
    }
    etat.enCours = construire(aujourdhui)
      .then((r) => {
        etat.reponse = r;
        etat.derniereErreur = null;
        return r;
      })
      .catch((e) => {
        etat.dernierEchec = Date.now();
        etat.derniereErreur = e instanceof ErreurCams ? e : new ErreurCams(String((e as Error)?.message ?? e), 'indisponible');
        console.error('Prévision CAMS indisponible', etat.derniereErreur.motif, etat.derniereErreur.message);
        throw etat.derniereErreur;
      })
      .finally(() => {
        etat.enCours = null;
      });
    etat.enCours.catch(() => {});
  }
  // Un résultat de la veille vaut mieux que rien pendant la préparation (on garde J-1 et les jours suivants).
  if (etat.reponse) {
    const hier = decaler(aujourdhui, -1);
    return { ...etat.reponse, aujourdhui, jours: etat.reponse.jours.filter((j) => j.date >= hier) };
  }
  // Réponse rapide si la préparation aboutit en moins de 20 s (fichier déjà sur le disque) ; sinon, « en préparation ».
  const pret = await Promise.race([etat.enCours.then((r) => r, () => null), attendre(20_000).then(() => undefined)]);
  if (pret) return pret;
  if (etat.derniereErreur && !etat.enCours) throw etat.derniereErreur;
  throw new ErreurCams('Prévision Copernicus en préparation : quelques minutes.', 'en_preparation');
}
