import type { PointsNeige } from './sources';
import { estStationGrandeVille } from './stations-bilan';
import { nomPropre } from './noms-stations';

/**
 * Pluies tombées (vidéo « Pluies tombées » de la page Actu) : relevés horaires des stations Météo-France, cumulés sur une période choisie
 * parmi les quatre derniers jours. Aucune valeur inventée : une station à qui il manque une heure n'a pas de bulle.
 */

/** Réponse de /api/carte-meteo/pluie-relevee/. */
export interface ReponsePluieRelevee {
  /** Fin de chaque heure (ISO UTC). */
  heures: string[];
  /** [nom, département, lat, lon, altitude] */
  stations: [string, string, number, number, number | null][];
  /** Pluie (mm) de chaque heure, station par station ; null : relevé manquant. */
  rr: (number | null)[][];
}

const H = 3600_000;
const parisHeure = (ms: number) => Number(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', hourCycle: 'h23' }).format(ms).replace(/\D/g, ''));
const parisJour = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(ms);
const enMots = (ms: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }).format(ms);

/** Bornes possibles d'une période (ms) : le début de la première heure, puis la fin de chaque heure. */
export const bornesDe = (heures: string[]): number[] => (heures.length ? [Date.parse(heures[0]) - H, ...heures.map((h) => Date.parse(h))] : []);

export interface Periode {
  debut: number;
  fin: number;
}
export type IdPeriode = 'hier' | 'avant-hier' | 'hier-aujourdhui' | 'aujourdhui' | '24h' | '48h' | 'meteo';

/** Périodes proposées d'un clic, d'après les relevés disponibles et l'heure qu'il est ; celles qui n'ont pas toutes leurs heures sont absentes. */
export function periodesProposees(bornes: number[], maintenant: number): { id: IdPeriode; libelle: string; periode: Periode }[] {
  if (bornes.length < 3) return [];
  const premiere = bornes[0];
  const derniere = bornes[bornes.length - 1];
  /** Minuit (heure de Paris) du jour situé `n` jours avant aujourd'hui. */
  const minuit = (n: number): number => {
    let t = Math.floor(maintenant / H) * H;
    while (parisHeure(t) !== 0) t -= H;
    for (let k = 0; k < n; k++) {
      t -= 20 * H;
      while (parisHeure(t) !== 0) t -= H;
    }
    return t;
  };
  const [auj, hier, avant] = [minuit(0), minuit(1), minuit(2)];
  const jour = (t: number) => enMots(t + H, { weekday: 'long' });
  const heure = (t: number) => `${parisHeure(t)}h`;
  // Journée météo : de 6 h UTC à 6 h UTC, comme l'affiche « Hier · Pluie ».
  const six = Math.floor((derniere - 6 * H) / (24 * H)) * 24 * H + 6 * H;
  const toutes: { id: IdPeriode; libelle: string; periode: Periode }[] = [
    { id: 'hier', libelle: `Hier (${jour(hier)})`, periode: { debut: hier, fin: auj } },
    { id: 'meteo', libelle: `Journée météo (${jour(six - 24 * H)} ${heure(six - 24 * H)} → ${jour(six)} ${heure(six)})`, periode: { debut: six - 24 * H, fin: six } },
    { id: 'hier-aujourdhui', libelle: 'Hier et aujourd’hui', periode: { debut: hier, fin: derniere } },
    { id: 'aujourdhui', libelle: 'Aujourd’hui', periode: { debut: auj, fin: derniere } },
    { id: 'avant-hier', libelle: `Avant-hier (${jour(avant)})`, periode: { debut: avant, fin: hier } },
    { id: '24h', libelle: '24 dernières heures', periode: { debut: derniere - 24 * H, fin: derniere } },
    { id: '48h', libelle: '48 dernières heures', periode: { debut: derniere - 48 * H, fin: derniere } },
  ];
  return toutes.filter(({ periode: p }) => p.debut >= premiere && p.fin <= derniere && p.fin - p.debut >= H);
}

/** « jeudi 17 · 14h » ; minuit à la fin d'une période s'écrit « 24h » du jour d'avant. */
export const libelleBorne = (t: number, fin: boolean) =>
  fin && parisHeure(t) === 0 ? `${enMots(t - H, { weekday: 'long', day: 'numeric' })} · 24h` : `${enMots(t, { weekday: 'long', day: 'numeric' })} · ${parisHeure(t)}h`;

/** Période du titre : « jeudi », « entre mercredi et jeudi », « en 3 jours ». */
export function periodeTitre({ debut, fin }: Periode): string {
  const dernier = fin - 1;
  if (parisJour(debut) === parisJour(dernier)) return enMots(debut, { weekday: 'long' });
  if (dernier - debut <= 49 * H) return `entre ${enMots(debut, { weekday: 'long' })} et ${enMots(dernier, { weekday: 'long' })}`;
  return `en ${Math.round((fin - debut) / (24 * H))} jours`;
}

/** Une station et son cumul sur la période. */
export interface CumulStation {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number;
  /** Pluie de chaque heure de la période (mm). */
  serie: number[];
  total: number;
}

/** Cumul (mm) des bulles : une décimale sous 10 mm, sinon l'entier. */
export const arrondiPluie = (v: number) => (v < 9.95 ? Math.round(v * 10) / 10 : Math.round(v));
export const textePluie = (v: number) => String(arrondiPluie(v)).replace('.', ',');

export interface PluiePeriode {
  points: PointsNeige;
  /** Stations de la zone qui ont toutes leurs heures, de la plus arrosée à la moins arrosée. */
  completes: CumulStation[];
  /** Stations de la zone écartées : relevés manquants. */
  incompletes: { nom: string; manque: number }[];
  /** Heures de la période sans relevé presque partout (collecte interrompue). */
  heuresVides: number;
}

/** Relevés de la période, au format des points d'un modèle (la vidéo les cumule de la même façon). */
export function pluieDeLaPeriode(r: ReponsePluieRelevee, deps: string[], { debut, fin }: Periode): PluiePeriode | null {
  const garder = r.heures.flatMap((h, k) => (Date.parse(h) > debut && Date.parse(h) <= fin ? [k] : []));
  if (!garder.length) return null;
  const vides = new Set(garder.filter((k) => r.rr.filter((s) => s[k] != null).length < Math.max(1, r.rr.length * 0.2)));
  if (vides.size === garder.length) return null;
  const zone = new Set(deps);
  const points: PointsNeige = { modele: 'cep', runTime: '', debut: new Date(debut).toISOString(), t: garder.map((k) => r.heures[k]), lat: [], lon: [], alt: [], p: [], tc: [] };
  const completes: CumulStation[] = [];
  const incompletes: PluiePeriode['incompletes'] = [];
  r.stations.forEach(([brut, dep, lat, lon, alt], i) => {
    const manque = garder.filter((k) => !vides.has(k) && r.rr[i][k] == null).length;
    const nom = nomPropre(brut);
    if (manque) {
      if (zone.has(dep) && manque < garder.length - vides.size) incompletes.push({ nom, manque });
      return;
    }
    const serie = garder.map((k) => r.rr[i][k] ?? 0);
    points.lat.push(lat);
    points.lon.push(lon);
    points.alt.push(0);
    points.p.push(serie);
    // La température ne sert pas ici : tout est compté en eau.
    points.tc.push(serie.map(() => 10));
    if (zone.has(dep)) completes.push({ nom, dep, lat, lon, alt: alt ?? 0, serie, total: Math.round(serie.reduce((a, b) => a + b, 0) * 10) / 10 });
  });
  if (!completes.length) return null;
  completes.sort((a, b) => b.total - a.total);
  return { points, completes, incompletes, heuresVides: vides.size };
}

const ecart = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.hypot((a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180), a.lat - b.lat) * 111.2;

/**
 * Stations proposées pour les bulles, dans l'ordre où les placer : les plus arrosées, les villes connues de la zone (celles qui ont une
 * station à leur nom), puis celles qui couvrent le mieux le reste de la zone.
 */
export function stationsDesBulles(completes: CumulStation[], villes: [string, number, number][], nombre = 16): CumulStation[] {
  if (!completes.length) return [];
  const lats = completes.map((s) => s.lat);
  const lons = completes.map((s) => s.lon);
  const diagonale = ecart({ lat: Math.min(...lats), lon: Math.min(...lons) }, { lat: Math.max(...lats), lon: Math.max(...lons) });
  const choisies: CumulStation[] = [];
  const distance = (s: CumulStation) => Math.min(Infinity, ...choisies.map((c) => ecart(c, s)));
  const mini = diagonale * 0.07;
  for (const s of completes) {
    if (choisies.length >= 5 || s.total <= 0) break;
    if (distance(s) >= mini) choisies.push(s);
  }
  const ville = completes.find((s) => estStationGrandeVille(s.nom, s.dep));
  if (ville && distance(ville) > 0) choisies.splice(1, 0, ville);
  // Villes connues : les deux tiers des places au plus, le reste pour couvrir la zone.
  for (const [nom, lat, lon] of villes) {
    if (choisies.length >= (nombre * 2) / 3) break;
    const s = completes.filter((x) => ecart({ lat, lon }, x) <= 15 && memeLieu(x.nom, nom)).sort((a, b) => ecart({ lat, lon }, a) - ecart({ lat, lon }, b))[0];
    if (s && distance(s) >= mini) choisies.push({ ...s, nom });
  }
  while (choisies.length < nombre) {
    let meilleure: CumulStation | null = null;
    let loin = mini;
    for (const s of completes) {
      const d = distance(s);
      if (d > loin) {
        loin = d;
        meilleure = s;
      }
    }
    if (!meilleure) break;
    choisies.push(meilleure);
  }
  return choisies;
}

const normal = (nom: string) => nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** La station porte-t-elle le nom de la ville (« Perpignan », « Argeles » pour Argelès-sur-Mer) ? */
export const memeLieu = (station: string, ville: string) => ` ${normal(station)} `.includes(` ${normal(ville)} `) || `${normal(ville)} `.startsWith(`${normal(station)} `);

/**
 * Station qui représente une ville choisie (12 km et 300 m de dénivelé au plus), celle qui porte son nom d'abord : même règle que les
 * affiches d'observations. Le nom rendu dit quelle station a mesuré quand ce n'est pas celle de la ville.
 */
export function stationDeLaVille(completes: CumulStation[], v: { nom: string; lat: number; lon: number; alt: number }): CumulStation | null {
  const voisines = completes
    .map((s) => ({ s, km: ecart(v, s) }))
    .filter((x) => x.km <= 12 && Math.abs(x.s.alt - v.alt) <= 300)
    .sort((a, b) => a.km - b.km);
  const s = voisines.find((x) => memeLieu(x.s.nom, v.nom))?.s ?? voisines[0]?.s;
  if (!s) return null;
  return { ...s, nom: memeLieu(s.nom, v.nom) ? v.nom : `${v.nom} (station ${s.nom})` };
}
