import 'server-only';
import type { HourlyObs, ObsSnapshot, SixObs } from '@/lib/obs/types';
import { depStation } from './stations-bilan';
import { mesuresAberrantes } from './valeurs-aberrantes';

/**
 * Carte des observations en pictos : pour chaque station Météo-France, le temps relevé pendant une période (matin, après-midi, journée)
 * d'aujourd'hui ou d'hier, à partir des relevés horaires. Les relevés ne donnent pas le ciel : il est déduit de l'ensoleillement
 * (minutes de soleil dans chaque heure de jour), donc seules les stations qui mesurent l'insolation ont un picto de ciel.
 */
export type PeriodeObs = 'direct' | 'matin' | 'apres-midi' | 'journee';
export const PERIODES_OBS: PeriodeObs[] = ['direct', 'matin', 'apres-midi', 'journee'];
/** Heures locales (Paris) de début et de fin de chaque période. */
const HEURES: Record<Exclude<PeriodeObs, 'direct'>, [number, number]> = { matin: [6, 12], 'apres-midi': [12, 18], journee: [0, 24] };
/** Une heure n'est « de jour » que si le soleil y dépasse cette hauteur (degrés) : au ras de l'horizon, l'insolation ne dit rien du ciel. */
const HAUTEUR_SOLEIL_MIN = 6;
/** Part de l'heure ensoleillée qui correspond à un ciel dégagé (le seuil de mesure de l'insolation n'est pas atteint à 100 %). */
const INSOLATION_CIEL_DEGAGE = 0.9;
const H = 3600_000;

export interface PointPicto {
  id: string;
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number | null;
  /** Température la plus haute et la plus basse de la période (°C). */
  maxi: number | null;
  mini: number | null;
  /** Rafale maximale (km/h) et pluie cumulée (mm) de la période. */
  raf: number | null;
  /** D'où vient le vent au moment de la rafale maximale (degrés, 0 = nord) ; nul si la station ne le donne pas. */
  dir: number | null;
  pluie: number | null;
  /** Nébulosité déduite de l'ensoleillement (0 = ciel dégagé, 100 = couvert) ; nul sans mesure d'insolation de jour. */
  nuages: number | null;
}

export interface ReponsePictos {
  majA: string | null;
  /** Jour (AAAA-MM-JJ, heure de Paris) et période des valeurs. */
  jour: string;
  periode: PeriodeObs;
  /** Fin de la période, ou du dernier relevé si la période n'est pas terminée (ISO). */
  jusqua: string;
  /** La période est entièrement écoulée. */
  complete: boolean;
  stations: PointPicto[];
}

/** Instant (ms) correspondant à `heure` h locale (Paris) du jour `jour`. */
export function instantParis(jour: string, heure: number): number {
  const [a, m, j] = jour.split('-').map(Number);
  const nominal = Date.UTC(a, m - 1, j, heure);
  const format = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const decalage = (t: number) => {
    const p = Object.fromEntries(format.formatToParts(new Date(t)).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t;
  };
  return nominal - decalage(nominal - decalage(nominal));
}

export const jourParis = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

/** Hauteur du soleil (degrés) à un endroit et un instant : formules de la NOAA (précision d'environ 1°). */
export function hauteurSoleil(lat: number, lon: number, t: number): number {
  const d = new Date(t);
  const rad = Math.PI / 180;
  const jourAnnee = (t - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86_400_000;
  const g = ((2 * Math.PI) / 365) * (jourAnnee - 1 + (d.getUTCHours() - 12) / 24);
  const declinaison = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const equationTemps = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const minutesUtc = d.getUTCHours() * 60 + d.getUTCMinutes();
  const angleHoraire = ((minutesUtc + equationTemps + 4 * lon) / 4 - 180) * rad;
  const sinus = Math.sin(lat * rad) * Math.sin(declinaison) + Math.cos(lat * rad) * Math.cos(declinaison) * Math.cos(angleHoraire);
  return Math.asin(Math.max(-1, Math.min(1, sinus))) / rad;
}

const arrondi = (v: number) => Math.round(v * 10) / 10;

/** Valeurs d'une station sur une période ; `rafH` : rafale maximale de chaque heure (relevés 6 minutes). */
export function valeursPeriode(obs: HourlyObs[], rafH: Record<string, number> | undefined, lat: number, lon: number, debut: number, fin: number): Omit<PointPicto, 'id' | 'nom' | 'dep' | 'lat' | 'lon' | 'alt'> {
  let maxi: number | null = null;
  let mini: number | null = null;
  let raf: number | null = null;
  let dir: number | null = null;
  let pluie = 0;
  let nbPluie = 0;
  let insolation = 0;
  let nbJour = 0;
  for (const o of obs) {
    const t = Date.parse(o.time);
    // L'heure d'un relevé se termine à `time` : elle fait partie de la période si elle s'y trouve entièrement.
    if (!(t - H >= debut && t <= fin)) continue;
    const haut = o.tx ?? o.t;
    const bas = o.tn ?? o.t;
    if (haut != null && (maxi == null || haut > maxi)) maxi = haut;
    if (bas != null && (mini == null || bas < mini)) mini = bas;
    const rafale = rafH?.[o.time] ?? o.fxi ?? o.gust;
    if (rafale != null && (raf == null || rafale > raf)) {
      raf = rafale;
      dir = o.dd ?? null;
    }
    if (o.rr1 != null) {
      pluie += o.rr1;
      nbPluie++;
    }
    if (o.insol != null && hauteurSoleil(lat, lon, t - H / 2) > HAUTEUR_SOLEIL_MIN) {
      insolation += Math.min(60, Math.max(0, o.insol));
      nbJour++;
    }
  }
  return {
    maxi: maxi == null ? null : arrondi(maxi),
    mini: mini == null ? null : arrondi(mini),
    raf: raf == null ? null : Math.round(raf),
    dir: raf == null ? null : dir,
    pluie: nbPluie ? arrondi(pluie) : null,
    nuages: nbJour ? Math.round(100 * (1 - Math.min(1, insolation / (60 * nbJour) / INSOLATION_CIEL_DEGAGE))) : null,
  };
}

/** Stations retenues : celles qui ont une température et soit un ciel (insolation), soit de la pluie à signaler. */
/** Efface les températures aberrantes (capteur défaillant : valeur très éloignée de celle des stations voisines) ; la station n'est alors plus affichée. */
function sansAberrantes(stations: PointPicto[]): PointPicto[] {
  for (const champ of ['maxi', 'mini'] as const) {
    const avecValeur = stations.filter((s) => s[champ] != null);
    const a = mesuresAberrantes(avecValeur.map((s) => ({ lat: s.lat, lon: s.lon, alt: s.alt, v: s[champ] as number })));
    for (const i of a.keys()) avecValeur[i][champ] = null;
  }
  return stations;
}

export function pictosObservations(snap: ObsSnapshot, jourDemande: 0 | -1, periode: Exclude<PeriodeObs, 'direct'>): ReponsePictos | null {
  let dernier = 0;
  for (const liste of Object.values(snap.obs)) dernier = Math.max(dernier, Date.parse(liste[liste.length - 1]?.time ?? '') || 0);
  if (!dernier) return null;
  const aujourdhui = jourParis(dernier);
  const jour = jourDemande === 0 ? aujourdhui : jourParis(instantParis(aujourdhui, 12) - 24 * H);
  const [h1, h2] = HEURES[periode];
  const debut = instantParis(jour, h1);
  const finPeriode = h2 === 24 ? instantParis(jourParis(instantParis(jour, 12) + 24 * H), 0) : instantParis(jour, h2);
  const fin = Math.min(finPeriode, dernier);
  const stations: PointPicto[] = [];
  if (fin > debut) {
    for (const s of snap.stations) {
      if (s.lat == null || s.lon == null || s.kind === 'amateur') continue;
      const v = valeursPeriode(snap.obs[s.id] ?? [], snap.rafH?.[s.id], s.lat, s.lon, debut, fin);
      if (v.maxi == null || (v.nuages == null && !(v.pluie != null && v.pluie > 1))) continue;
      stations.push({ id: s.id, nom: s.name, dep: depStation(s.dept, s.lat), lat: s.lat, lon: s.lon, alt: s.alt ?? null, ...v });
    }
  }
  return { majA: snap.updatedAt, jour, periode, jusqua: new Date(fin > debut ? fin : debut).toISOString(), complete: dernier >= finPeriode, stations: sansAberrantes(stations) };
}

/** En direct : au-delà de ce délai (ms) avant le relevé le plus récent, la valeur d'une station est jugée périmée. */
export const PEREMPTION_DIRECT = 2 * H;
/** Rafales retenues : celles de la dernière heure ; pluie et ciel : celles des 3 dernières heures complètes. */
const FENETRE_RAFALES = H;
const FENETRE_CIEL_PLUIE = 3 * H;

/** Température du moment d'une station : dernier relevé 6 min avec température, sinon dernière heure ; nulle si trop ancienne. */
export function temperatureDuMoment(horaires: HourlyObs[], releves: SixObs[], dernier: number): { t: number; instant: number } | null {
  let t: number | null = null;
  let instant = 0;
  for (let i = releves.length - 1; i >= 0; i--) {
    if (releves[i].t != null) {
      t = releves[i].t!;
      instant = Date.parse(releves[i].time);
      break;
    }
  }
  if (t == null || dernier - instant > PEREMPTION_DIRECT) {
    t = null;
    for (let i = horaires.length - 1; i >= 0; i--) {
      if (horaires[i].t != null) {
        t = horaires[i].t!;
        instant = Date.parse(horaires[i].time);
        break;
      }
    }
    if (t == null || dernier - instant > PEREMPTION_DIRECT) return null;
  }
  return { t, instant };
}

/**
 * Temps relevé en ce moment : température et rafales des relevés au pas de 6 minutes (à défaut, du dernier relevé horaire), pluie et
 * ciel des 3 dernières heures complètes. Une station sans ciel connu (nuit, soleil trop bas, pas de mesure d'insolation) est gardée,
 * sans picto : la température et les rafales du moment valent mieux qu'une carte vide.
 */
export function pictosDirect(snap: ObsSnapshot, six: Record<string, SixObs[]>): ReponsePictos | null {
  let dernierHoraire = 0;
  for (const liste of Object.values(snap.obs)) dernierHoraire = Math.max(dernierHoraire, Date.parse(liste[liste.length - 1]?.time ?? '') || 0);
  let dernierSix = 0;
  for (const liste of Object.values(six)) dernierSix = Math.max(dernierSix, Date.parse(liste[liste.length - 1]?.time ?? '') || 0);
  const dernier = Math.max(dernierHoraire, dernierSix);
  if (!dernier) return null;
  const stations: PointPicto[] = [];
  for (const s of snap.stations) {
    if (s.lat == null || s.lon == null || s.kind === 'amateur') continue;
    const releves = six[s.id] ?? [];
    const horaires = snap.obs[s.id] ?? [];
    const actuelle = temperatureDuMoment(horaires, releves, dernier);
    if (!actuelle) continue;
    const t = actuelle.t;
    let raf: number | null = null;
    let dir: number | null = null;
    for (const r of releves) {
      if (r.raf == null || Date.parse(r.time) <= dernier - FENETRE_RAFALES || (raf != null && r.raf <= raf)) continue;
      raf = r.raf;
      dir = r.dd ?? null;
    }
    // Pas de direction sur ce relevé : celle du vent moyen le plus récent de la dernière heure.
    if (raf != null && dir == null) for (let i = releves.length - 1; i >= 0 && Date.parse(releves[i].time) > dernier - FENETRE_RAFALES; i--) if (releves[i].dd != null) { dir = releves[i].dd!; break; }
    const periode = valeursPeriode(horaires, snap.rafH?.[s.id], s.lat, s.lon, dernierHoraire - FENETRE_CIEL_PLUIE, dernierHoraire);
    stations.push({ id: s.id, nom: s.name, dep: depStation(s.dept, s.lat), lat: s.lat, lon: s.lon, alt: s.alt ?? null, maxi: arrondi(t), mini: null, raf: raf == null ? null : Math.round(raf), dir: raf == null ? null : dir, pluie: periode.pluie, nuages: periode.nuages });
  }
  return { majA: snap.updatedAt, jour: jourParis(dernier), periode: 'direct', jusqua: new Date(dernier).toISOString(), complete: false, stations: sansAberrantes(stations) };
}
