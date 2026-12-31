import { typographieFr } from './affiche-textes';
import type { EchelleSim, PointSim } from './carte-sim-dessin';
import type { CaseClimat, CasesClimat } from './fiche-climat';
import { periodePluie } from './pluie-totale';
import { EPISODES_ARCHIVES, EPISODES_NEIGES_RELEVES } from './retro-archives';
import { cadreRetro, dansZoneRetro, departementsRetro, type ZoneRetro } from './retro-zones';
export { cadreRetro, dansZoneRetro, departementsRetro, type ZoneRetro };
import EPISODES_REPERES from '@/data/retro-episodes.json';

/**
 * Rétrospective météo : un épisode marquant du passé (vague de froid, canicule, pluies, neige) en France, en Occitanie ou dans les
 * Pyrénées-Orientales. Carte de la grille SIM2 de Météo-France (carrés de 8 km, depuis 1959) et valeurs mesurées aux stations, jour par jour.
 */
export type TypeRetro = 'froid' | 'chaleur' | 'pluie' | 'neige' | 'verglas' | 'temperature';
export const TYPES_RETRO: [TypeRetro, string][] = [['froid', '❄️ Froid'], ['chaleur', '🔥 Chaleur'], ['pluie', '🌧️ Pluie'], ['neige', '🌨️ Neige'], ['verglas', '🧊 Verglas'], ['temperature', '🌡️ Températures']];
export const ZONES_RETRO: [ZoneRetro, string][] = [
  ['france', 'France'],
  ['sud', 'Sud de la France'],
  ['mediterranee', 'Pourtour méditerranéen'],
  ['occitanie', 'Occitanie'],
  ['po', 'Pyrénées-Orientales'],
];
/** Première date possible (grille SIM2 complète) et plus longue période. */
export const DEBUT_RETRO = '1959-01-01';
export const JOURS_MAX_RETRO = 62;

/** Épisodes célèbres, prêts à choisir (dates de l'épisode, zone la plus parlante). */
/** `archive` : épisode refait d'après une carte Météo-France « Pluies extrêmes » (retro-archives), et non d'après la grille SIM2. */
/** `repere` : épisode repéré dans SIM2 par scripts/retro-episodes (vagues de froid, neiges marquantes, canicules et grosses pluies depuis 1959), proposé dans une liste. */
export interface EpisodeCelebre { id: string; nom: string; type: TypeRetro; du: string; au: string; zone: ZoneRetro; archive?: string; repere?: boolean }
export const EPISODES_CELEBRES: EpisodeCelebre[] = [
  { id: 'froid-1985', nom: 'la vague de froid de janvier 1985', type: 'froid', du: '1985-01-03', au: '1985-01-17', zone: 'france' },
  { id: 'froid-1987', nom: 'la vague de froid de janvier 1987', type: 'froid', du: '1987-01-09', au: '1987-01-20', zone: 'france' },
  { id: 'froid-1997', nom: 'la vague de froid de l’hiver 1996-1997', type: 'froid', du: '1996-12-23', au: '1997-01-17', zone: 'france' },
  { id: 'froid-2012', nom: 'la vague de froid de février 2012', type: 'froid', du: '2012-01-31', au: '2012-02-13', zone: 'france' },
  { id: 'chaleur-2003', nom: 'la canicule d’août 2003', type: 'chaleur', du: '2003-08-01', au: '2003-08-15', zone: 'france' },
  { id: 'chaleur-2019-06', nom: 'la canicule de juin 2019', type: 'chaleur', du: '2019-06-24', au: '2019-07-01', zone: 'occitanie' },
  { id: 'chaleur-2019-07', nom: 'la canicule de juillet 2019', type: 'chaleur', du: '2019-07-21', au: '2019-07-27', zone: 'france' },
  { id: 'pluie-1999', nom: 'les inondations de l’Aude en 1999', type: 'pluie', du: '1999-11-12', au: '1999-11-13', zone: 'occitanie' },
  { id: 'pluie-2002', nom: 'les inondations du Gard en 2002', type: 'pluie', du: '2002-09-08', au: '2002-09-09', zone: 'occitanie' },
  { id: 'pluie-2018', nom: 'les inondations de l’Aude en 2018', type: 'pluie', du: '2018-10-14', au: '2018-10-15', zone: 'occitanie' },
  { id: 'verglas-1978', nom: 'le réveillon de glace de 1978', type: 'verglas', du: '1978-12-29', au: '1979-01-05', zone: 'france' },
  { id: 'froid-1978', nom: 'le plongeon du réveillon 1978', type: 'froid', du: '1978-12-29', au: '1979-01-05', zone: 'france' },
  { id: 'temperature-1978', nom: 'les températures du réveillon 1978', type: 'temperature', du: '1978-12-29', au: '1979-01-05', zone: 'france' },
  // Neige refaite d'après les hauteurs relevées sur place (la grille SIM2 l'écrase : 6 cm à Céret au lieu de 47).
  ...EPISODES_NEIGES_RELEVES.map((e): EpisodeCelebre => ({ ...e, type: 'neige', archive: e.id })),
  // Pyrénées-Orientales : les plus gros épisodes des relevés des stations du département depuis 1959 ; pour la pluie, surtout les
  // cartes Météo-France « Pluies extrêmes » (dès 1915), et la grille SIM2 pour les épisodes qu'elles n'ont pas.
  ...EPISODES_ARCHIVES.map((e): EpisodeCelebre => ({ ...e, id: e.id, type: 'pluie', zone: 'po', archive: e.id })),
  { id: 'po-pluie-1963', nom: 'les pluies de septembre 1963', type: 'pluie', du: '1963-09-11', au: '1963-09-13', zone: 'po' },
  { id: 'po-pluie-1970', nom: 'les pluies d’octobre 1970', type: 'pluie', du: '1970-10-09', au: '1970-10-11', zone: 'po' },
  { id: 'po-pluie-1996', nom: 'les pluies de décembre 1996', type: 'pluie', du: '1996-12-07', au: '1996-12-09', zone: 'po' },
  { id: 'po-froid-1963', nom: 'le grand froid de l’hiver 1963', type: 'froid', du: '1963-01-12', au: '1963-02-05', zone: 'po' },
  { id: 'po-froid-1985', nom: 'le grand froid de janvier 1985', type: 'froid', du: '1985-01-13', au: '1985-01-17', zone: 'po' },
  { id: 'po-froid-2010', nom: 'le froid de février 2010', type: 'froid', du: '2010-02-12', au: '2010-02-16', zone: 'po' },
  { id: 'po-froid-2018', nom: 'le froid de février 2018', type: 'froid', du: '2018-02-25', au: '2018-03-01', zone: 'po' },
  { id: 'po-chaleur-1982', nom: 'la canicule de juillet 1982', type: 'chaleur', du: '1982-07-05', au: '1982-07-08', zone: 'po' },
  { id: 'po-chaleur-2019', nom: 'le record de chaleur de juin 2019', type: 'chaleur', du: '2019-06-26', au: '2019-06-29', zone: 'po' },
  { id: 'po-chaleur-2025', nom: 'la canicule d’août 2025', type: 'chaleur', du: '2025-08-14', au: '2025-08-17', zone: 'po' },
  { id: 'po-chaleur-2026', nom: 'la canicule de juillet 2026', type: 'chaleur', du: '2026-07-06', au: '2026-07-10', zone: 'po' },
  // Les vagues de froid, les neiges marquantes, les canicules et les grosses pluies de France et des Pyrénées-Orientales depuis 1959, repérées dans SIM2.
  ...(EPISODES_REPERES as Omit<EpisodeCelebre, 'repere'>[]).map((e): EpisodeCelebre => ({ ...e, repere: true })),
];
/** Anniversaire d'un épisode célèbre : années écoulées, jours avant son premier jour (0 : aujourd'hui), ou en cours à cette date. */
export interface AnniversaireRetro { e: EpisodeCelebre; ans: number; dans: number; enCours: boolean }
/**
 * Épisodes célèbres dont l'anniversaire tombe dans les `avance` jours qui viennent, ou qui étaient en cours à la même date
 * (dates du calendrier, sans l'année ; le 29 février compte comme le 28). Les plus proches d'abord.
 */
export function anniversairesRetro(jour: string, avance = 7): AnniversaireRetro[] {
  const rang = (iso: string) => {
    const [m, d] = [Number(iso.slice(5, 7)), Math.min(Number(iso.slice(8, 10)), iso.slice(5, 7) === '02' ? 28 : 31)];
    return (Date.UTC(2001, m - 1, d) - Date.UTC(2001, 0, 1)) / 86_400_000;
  };
  const ici = rang(jour);
  const an = Number(jour.slice(0, 4));
  const sortie: AnniversaireRetro[] = [];
  for (const e of EPISODES_CELEBRES) {
    const debut = rang(e.du);
    const dans = (debut - ici + 365) % 365;
    const depuis = (ici - debut + 365) % 365;
    const duree = Math.round((Date.parse(e.au) - Date.parse(e.du)) / 86_400_000);
    const enCours = dans !== 0 && depuis <= duree;
    // Les épisodes repérés (très nombreux en hiver) seulement quand leur premier jour arrive, pas tant qu'ils sont en cours.
    if (dans > avance && !enCours) continue;
    if (enCours && e.repere) continue;
    // Année de l'anniversaire : celle du premier jour (passé si en cours, à venir sinon).
    const anDebut = enCours ? (debut > ici ? an - 1 : an) : debut < ici ? an + 1 : an;
    const ans = anDebut - Number(e.du.slice(0, 4));
    if (ans > 0) sortie.push({ e, ans, dans: enCours ? -depuis : dans, enCours });
  }
  return sortie.sort((a, b) => Math.abs(a.dans) - Math.abs(b.dans) || b.ans - a.ans);
}

const NOMS_TYPES: Record<TypeRetro, string> = { froid: 'la vague de froid', chaleur: 'la vague de chaleur', pluie: 'l’épisode de pluie', neige: 'l’épisode neigeux', verglas: 'l’épisode de verglas', temperature: 'les températures' };

/** Une station : ses extrêmes sur la période (°C, mm ; dates ISO). */
export interface StationRetro {
  nom: string;
  lat: number;
  lon: number;
  alt: number;
  dep: string;
  tn: [number, string] | null;
  tx: [number, string] | null;
  /** Cumul de pluie, seulement si la période est mesurée en entier. */
  rr: number | null;
  rrMax: [number, string] | null;
  /** Plus longue suite de jours sans dégel (maxi sous 0°C), jours de gel (mini sous 0°C), jours de 35°C ou plus. */
  sansDegel: number;
  gel: number;
  chaud: number;
  /** Jours de pluie ou de neige (0,5 mm ou plus) avec une minimale de 0°C ou moins ; plus forte chute (maxi d'un jour moins la mini qui suit, °C) et son jour. */
  verglas?: number;
  chute?: [number, string] | null;
  /** Hauteur de neige relevée sur place (cm), épisodes de neige refaits d'après des relevés. */
  neige?: number;
}
/** Moyenne des stations de la zone, jour par jour (stations mesurées toute la période). */
export interface JourRetro { date: string; tn: number | null; tx: number | null; rr: number | null }
export interface DonneesRetro {
  type: TypeRetro;
  zone: ZoneRetro;
  du: string;
  au: string;
  /** Grille SIM2 : centre et département de chaque carré. */
  lat: number[];
  lon: number[];
  dep: string[];
  /** Froid et chaleur : écart à la normale 1991-2020 (°C) des minimales ou des maximales moyennes ; pluie : mm ; neige : jours de neige au sol. */
  v: (number | null)[];
  /** Pluie normale des mêmes dates (mm). */
  normale: (number | null)[] | null;
  stations: StationRetro[];
  jours: JourRetro[];
  /** Neige : part de la zone enneigée chaque jour (%). */
  neigeJours: { date: string; pct: number }[] | null;
  /**
   * Neige : hauteur au sol (cm, au plus fort de la journée) chaque jour, pour les carrés du cadre qui ont eu de la neige (`idx` : leur rang
   * dans la grille). Avec elle, `v` donne la plus grande hauteur de la période ; sans elle (données absentes), les jours de neige au sol.
   */
  /** `avant` : hauteur la veille du premier jour (null si inconnue). */
  neigeH?: { idx: number[]; jours: { date: string; h: number[] }[]; avant?: number[] | null } | null;
  /** Épisode refait d'après une carte Météo-France « Pluies extrêmes » : titre et date d'édition de la carte, relevés, film du cumul. */
  /**
   * Froid, chaleur, pluie : film jour par jour, pour les carrés du cadre (`idx`) : écart à la normale du jour (°C) ou cumul de pluie depuis le premier jour (mm).
   * `neige` : hauteur de neige au sol (cm) des mêmes carrés chaque jour, et la veille (`avant`), quand il en est tombé pendant l'épisode.
   */
  film?: { idx: number[]; jours: { date: string; h: number[] }[]; neige: { h: number[][]; avant: number[] | null } | null } | null;
  /** Verglas : nombre de stations de la zone touchées chaque jour (pluie ou neige avec gel). */
  verglasJours?: { date: string; n: number; sur: number }[] | null;
  /**
   * Ralenti heure par heure (quelques épisodes) : températures relevées aux stations (heures UTC « AAAAMMJJHH », toutes les 3h),
   * `fuseau` : décalage de l'heure légale (h) ; `villes` : stations dont la valeur est écrite (rang dans `stations`, nom affiché).
   */
  horaire?: { heures: string[]; fuseau: number; stations: { lat: number; lon: number; t: (number | null)[] }[]; villes: { rang: number; nom: string }[] } | null;
  /** `source` : épisode de neige refait d'après des relevés sur place (texte de la source), et non d'après une carte « Pluies extrêmes ». */
  archive?: { titreMF: string | null; edite: string | null; releves: number; film: { idx: number[]; jours: { date: string; h: number[] }[] }; source?: string; demi?: number; distance?: number } | null;
}

/** Grandes villes de chaque zone. */
export const VILLES_RETRO: Record<ZoneRetro, [string, number, number][]> = {
  po: [['Perpignan', 42.7, 2.9], ['Prades', 42.62, 2.42], ['Céret', 42.49, 2.75], ['Font-Romeu', 42.5, 2.04], ['Argelès', 42.55, 3.02], ['Rivesaltes', 42.77, 2.87]],
  occitanie: [['Perpignan', 42.7, 2.9], ['Montpellier', 43.61, 3.88], ['Toulouse', 43.6, 1.44], ['Nîmes', 43.84, 4.36], ['Carcassonne', 43.21, 2.35], ['Rodez', 44.35, 2.57], ['Tarbes', 43.23, 0.08], ['Mende', 44.52, 3.5]],
  sud: [['Toulouse', 43.6, 1.44], ['Montpellier', 43.61, 3.88], ['Marseille', 43.3, 5.37], ['Nice', 43.7, 7.27], ['Perpignan', 42.7, 2.9], ['Nîmes', 43.84, 4.36], ['Avignon', 43.95, 4.81], ['Pau', 43.3, -0.37], ['Valence', 44.93, 4.89], ['Rodez', 44.35, 2.57]],
  mediterranee: [['Perpignan', 42.7, 2.9], ['Narbonne', 43.18, 3.0], ['Montpellier', 43.61, 3.88], ['Nîmes', 43.84, 4.36], ['Avignon', 43.95, 4.81], ['Marseille', 43.3, 5.37], ['Toulon', 43.12, 5.93], ['Nice', 43.7, 7.27], ['Valence', 44.93, 4.89], ['Mende', 44.52, 3.5]],
  france: [['Paris', 48.86, 2.35], ['Lyon', 45.76, 4.84], ['Marseille', 43.3, 5.37], ['Bordeaux', 44.84, -0.58], ['Strasbourg', 48.57, 7.75], ['Lille', 50.63, 3.06], ['Brest', 48.39, -4.49], ['Nantes', 47.22, -1.55], ['Nice', 43.7, 7.27], ['Clermont-Ferrand', 45.78, 3.08], ['Toulouse', 43.6, 1.44], ['Dijon', 47.32, 5.04], ['Perpignan', 42.7, 2.9]],
};
/** « dans les Pyrénées-Orientales », « en Occitanie », « en France ». */
const CHEZ_RETRO: Record<ZoneRetro, string> = { po: 'dans les Pyrénées-Orientales', occitanie: 'en Occitanie', sud: 'dans le sud de la France', mediterranee: 'sur le pourtour méditerranéen', france: 'en France' };


const virgule = (v: number, d = 1) => v.toFixed(d).replace('.', ',').replace('-', '−');
export const degresRetro = (v: number) => `${virgule(v)}°C`;
const ecartTxt = (v: number) => `${v > 0 ? '+' : ''}${virgule(v)}°C`;
const mm = (v: number) => `${Math.round(v).toLocaleString('fr-FR')}\u00a0mm`;
const court = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(/^1 /, '1er ');

/** Moyenne de la grille dans la zone. */
export function moyenneZone(d: Pick<DonneesRetro, 'v' | 'dep' | 'zone'>, valeurs: (number | null)[] = d.v): number | null {
  let [s, n] = [0, 0];
  valeurs.forEach((v, i) => {
    if (v != null && dansZoneRetro(d.zone, d.dep[i])) [s, n] = [s + v, n + 1];
  });
  return n ? s / n : null;
}

export interface FaitsRetro {
  record: { v: number; nom: string; date: string } | null;
  /** Températures : le maxi le plus haut des stations (le plus doux). */
  doux: { v: number; nom: string; date: string } | null;
  ecart: number | null;
  /** Journée la plus marquée (moyenne des stations). */
  jour: { date: string; v: number } | null;
  sansDegel: { n: number; nom: string } | null;
  chaud: { n: number; stations: number } | null;
  pluie: { moyenne: number | null; pct: number | null; jour: { v: number; nom: string; date: string } | null } | null;
  neige: { touchee: number; pic: { date: string; pct: number } | null; ville: { nom: string; cm: number; date: string } | null } | null;
  verglas: { chute: { v: number; nom: string; date: string } | null; stations: number; sur: number; jour: { date: string; n: number } | null } | null;
}
/** Stations retenues pour les valeurs (sans les sommets, sauf dans les Pyrénées-Orientales). */
const enPlaine = (d: Pick<DonneesRetro, 'zone'>, s: StationRetro) => s.alt <= (d.zone === 'po' ? 1800 : 1000) && dansZoneRetro(d.zone, s.dep);

/** Carré de la grille le plus proche d'un lieu (-1 : aucun à moins de 10 km). */
export function carreProche(d: Pick<DonneesRetro, 'lat' | 'lon'>, lat: number, lon: number): number {
  let [mieux, dist] = [-1, Infinity];
  const c = Math.cos((lat * Math.PI) / 180);
  d.lat.forEach((la, i) => {
    const x = (la - lat) ** 2 + ((d.lon[i] - lon) * c) ** 2;
    if (x < dist) [mieux, dist] = [i, x];
  });
  // Au-delà de 10 km, aucun carré ne représente le lieu.
  return Math.sqrt(dist) * 111 <= 10 ? mieux : -1;
}
const cm = (v: number) => `${Math.round(v)}\u00a0cm`;

export function faitsRetro(d: DonneesRetro): FaitsRetro {
  const st = d.stations.filter((s) => enPlaine(d, s));
  const froid = d.type === 'froid' || d.type === 'neige' || d.type === 'verglas' || d.type === 'temperature';
  let doux: FaitsRetro['doux'] = null;
  if (d.type === 'temperature') for (const s of st) if (s.tx && (!doux || s.tx[0] > doux.v)) doux = { v: s.tx[0], nom: s.nom, date: s.tx[1] };
  let record: FaitsRetro['record'] = null;
  for (const s of st) {
    const x = froid ? s.tn : d.type === 'chaleur' ? s.tx : null;
    if (x && (!record || (froid ? x[0] < record.v : x[0] > record.v))) record = { v: x[0], nom: s.nom, date: x[1] };
  }
  const champ = froid ? 'tn' : 'tx';
  const jours = d.jours.filter((j) => j[champ] != null);
  const jour = d.type === 'pluie' || d.type === 'verglas' || !jours.length ? null : jours.reduce((a, b) => ((froid ? b[champ]! < a[champ]! : b[champ]! > a[champ]!) ? b : a));
  // À égalité, la grande ville passe devant.
  const ville = (s: StationRetro) => VILLES_RETRO[d.zone].some(([, la, lo]) => Math.hypot(la - s.lat, (lo - s.lon) * Math.cos((la * Math.PI) / 180)) * 111 < 20);
  const sd = st.reduce<StationRetro | null>((a, b) => (!a || b.sansDegel > a.sansDegel || (b.sansDegel === a.sansDegel && ville(b) && !ville(a)) ? b : a), null);
  let pluie: FaitsRetro['pluie'] = null;
  if (d.type === 'pluie') {
    let j: { v: number; nom: string; date: string } | null = null;
    for (const s of st) if (s.rrMax && (!j || s.rrMax[0] > j.v)) j = { v: s.rrMax[0], nom: s.nom, date: s.rrMax[1] };
    const m = d.archive ? null : moyenneZone(d);
    const n = d.normale ? moyenneZone(d, d.normale) : null;
    pluie = { moyenne: m, pct: m != null && n ? (m / n) * 100 : null, jour: j };
  }
  let neige: FaitsRetro['neige'] = null;
  if (d.type === 'neige' && !d.archive) {
    let [t, n] = [0, 0];
    d.v.forEach((v, i) => {
      if (v != null && dansZoneRetro(d.zone, d.dep[i])) [t, n] = [t + (v > 0 ? 1 : 0), n + 1];
    });
    const pic = (d.neigeJours ?? []).reduce<{ date: string; pct: number } | null>((a, b) => (!a || b.pct > a.pct ? b : a), null);
    // La grande ville la plus enneigée, au jour où sa couche était la plus épaisse.
    let ville: { nom: string; cm: number; date: string } | null = null;
    if (d.neigeH)
      for (const [nom, lat, lon] of VILLES_RETRO[d.zone]) {
        const k = d.neigeH.idx.indexOf(carreProche(d, lat, lon));
        if (k < 0) continue;
        for (const j of d.neigeH.jours) if (j.h[k] >= 1 && (!ville || j.h[k] > ville.cm)) ville = { nom, cm: j.h[k], date: j.date };
      }
    neige = { touchee: n ? (t / n) * 100 : 0, pic, ville };
  }
  let verglas: FaitsRetro['verglas'] = null;
  if (d.type === 'verglas') {
    let chute: { v: number; nom: string; date: string } | null = null;
    for (const s of st) if (s.chute && (!chute || s.chute[0] > chute.v)) chute = { v: s.chute[0], nom: s.nom, date: s.chute[1] };
    const avec = st.filter((s) => s.verglas != null);
    const jour = (d.verglasJours ?? []).reduce<{ date: string; n: number } | null>((a, b) => (!a || b.n > a.n ? b : a), null);
    verglas = { chute, stations: avec.filter((s) => s.verglas! > 0).length, sur: avec.length, jour: jour && jour.n > 0 ? jour : null };
  }
  return {
    verglas,
    record,
    doux,
    ecart: d.type === 'froid' || d.type === 'chaleur' ? moyenneZone(d) : null,
    jour: jour ? { date: jour.date, v: jour[champ]! } : null,
    sansDegel: sd && sd.sansDegel >= 2 ? { n: sd.sansDegel, nom: sd.nom } : null,
    chaud: d.type === 'chaleur' ? { n: Math.max(0, ...st.map((s) => s.chaud)), stations: st.filter((s) => s.tx && s.tx[0] >= 40).length } : null,
    pluie,
    neige,
  };
}

export function casesRetro(d: DonneesRetro, f: FaitsRetro): CasesClimat {
  const c: CaseClimat[] = [];
  const ou = d.zone === 'france' ? 'en moyenne en France' : d.zone === 'po' ? 'en moyenne dans les P.-O.' : 'en moyenne en Occitanie';
  if (d.type === 'froid' || d.type === 'chaleur') {
    const froid = d.type === 'froid';
    if (f.record) c.push({ nom: froid ? 'Le plus froid' : 'Le plus chaud', valeur: degresRetro(f.record.v), detail: `${f.record.nom}, ${court(f.record.date)}`, ton: froid ? 'gel' : 'chaleur' });
    if (f.ecart != null) c.push({ nom: froid ? 'Minimales' : 'Maximales', valeur: ecartTxt(f.ecart), detail: 'écart moyen à la normale', ton: froid ? 'gel' : 'chaleur' });
    if (f.jour) c.push({ nom: froid ? 'Jour le plus froid' : 'Jour le plus chaud', valeur: court(f.jour.date), detail: `${froid ? 'minimales' : 'maximales'} ${degresRetro(f.jour.v)} en moyenne`, ton: froid ? 'gel' : 'chaleur' });
    if (froid && f.sansDegel) c.push({ nom: 'Sans dégel', valeur: `${f.sansDegel.n}\u00a0jours`, detail: `de suite à ${f.sansDegel.nom}`, ton: 'gel' });
    if (!froid && f.chaud && f.chaud.stations) c.push({ nom: '40°C ou plus', valeur: `${f.chaud.stations}`, detail: `station${f.chaud.stations > 1 ? 's' : ''} de Météo-France`, ton: 'chaleur' });
  } else if (d.type === 'pluie' && f.pluie) {
    const p = f.pluie;
    const plus = d.stations.filter((s) => enPlaine(d, s) && s.rr != null).sort((a, b) => b.rr! - a.rr!)[0];
    if (plus) c.push({ nom: 'Le plus arrosé', valeur: mm(plus.rr!), detail: plus.nom, ton: 'pluie' });
    if (p.jour && dureeRetro(d) > 1) c.push({ nom: 'En un jour', valeur: mm(p.jour.v), detail: `${p.jour.nom}, ${court(p.jour.date)}`, ton: 'pluie' });
    if (p.moyenne != null) c.push({ nom: 'Pluie', valeur: mm(p.moyenne), detail: ou, ton: 'pluie' });
    if (d.archive) {
      const perpi = d.stations.find((s) => s.nom === 'Perpignan');
      if (perpi && perpi !== plus) c.push({ nom: 'Perpignan', valeur: mm(perpi.rr!), detail: 'cumul de l’épisode', ton: 'pluie' });
      const n = d.stations.filter((s) => s.rr! >= 200).length;
      c.push({ nom: '200\u00a0mm ou plus', valeur: `${n}`, detail: `relevé${n > 1 ? 's' : ''} sur ${d.archive.releves}`, ton: 'pluie' });
    }
    if (p.pct != null) c.push({ nom: 'Normale', valeur: `${Math.round(p.pct / 100) >= 2 ? `×${Math.round(p.pct / 100)}` : `${Math.round(p.pct)}\u00a0%`}`, detail: 'par rapport aux mêmes dates', ton: 'pluie' });
  } else if (d.type === 'temperature') {
    if (f.record) c.push({ nom: 'Le plus froid', valeur: degresRetro(f.record.v), detail: `${f.record.nom}, ${court(f.record.date)}`, ton: 'gel' });
    if (f.doux) c.push({ nom: 'Le plus doux', valeur: degresRetro(f.doux.v), detail: `${f.doux.nom}, ${court(f.doux.date)}`, ton: 'chaleur' });
    if (f.jour) c.push({ nom: 'Jour le plus froid', valeur: court(f.jour.date), detail: `minimales ${degresRetro(f.jour.v)} en moyenne`, ton: 'gel' });
    if (f.sansDegel) c.push({ nom: 'Sans dégel', valeur: `${f.sansDegel.n}\u00a0jours`, detail: `de suite à ${f.sansDegel.nom}`, ton: 'gel' });
  } else if (d.type === 'verglas' && f.verglas) {
    const v = f.verglas;
    if (v.chute) c.push({ nom: 'Chute de température', valeur: `−${degresRetro(v.chute.v)}`, detail: `${v.chute.nom}, ${court(v.chute.date)}`, ton: 'gel' });
    if (v.sur) c.push({ nom: 'Verglas possible', valeur: `${v.stations} stations`, detail: `sur ${v.sur} : pluie / glace`, ton: 'gel' });
    if (v.jour) c.push({ nom: 'Jour le plus touché', valeur: court(v.jour.date), detail: `${v.jour.n} station${v.jour.n > 1 ? 's' : ''} touchée${v.jour.n > 1 ? 's' : ''}`, ton: 'gel' });
    if (f.record) c.push({ nom: 'Le plus froid', valeur: degresRetro(f.record.v), detail: `${f.record.nom}, ${court(f.record.date)}`, ton: 'gel' });
  } else if (d.type === 'neige' && d.archive) {
    const releves = d.stations.filter((s) => s.neige != null).sort((a, b) => b.neige! - a.neige!);
    const le = court(d.au);
    if (releves[0]) c.push({ nom: 'Le plus enneigé', valeur: cm(releves[0].neige!), detail: `${releves[0].nom}, ${le}`, ton: 'gel' });
    const bas = releves.find((s) => s.alt < 200);
    if (bas) c.push({ nom: 'Sous 200 m', valeur: cm(bas.neige!), detail: bas.nom, ton: 'gel' });
    // Pyrénées-Orientales : Perpignan ; ailleurs, la grande ville la plus enneigée (relevé fait dans la ville même, pas dans une commune voisine).
    const villes = releves.filter((s) => s !== bas && VILLES_RETRO[d.zone].some(([nom]) => nom === s.nom));
    const ville = d.zone === 'po' ? villes.find((s) => s.nom === 'Perpignan') : villes[0];
    if (ville) c.push({ nom: d.zone === 'po' ? ville.nom : 'En ville', valeur: cm(ville.neige!), detail: d.zone === 'po' ? le : ville.nom, ton: 'gel' });
    const n = releves.filter((s) => s.neige! >= 50).length;
    c.push({ nom: '50\u00a0cm ou plus', valeur: `${n}`, detail: `relevé${n > 1 ? 's' : ''} sur ${releves.length}`, ton: 'gel' });
  } else if (d.type === 'neige' && f.neige) {
    if (f.neige.ville) c.push({ nom: 'En ville', valeur: cm(f.neige.ville.cm), detail: `${f.neige.ville.nom}, ${court(f.neige.ville.date)}`, ton: 'gel' });
    if (f.neige.pic) c.push({ nom: 'Au plus fort', valeur: `${Math.round(f.neige.pic.pct)}\u00a0%`, detail: `de la zone enneigée, ${court(f.neige.pic.date)}`, ton: 'gel' });
    c.push({ nom: 'Neige au sol', valeur: `${Math.round(f.neige.touchee)}\u00a0%`, detail: 'de la zone, au moins un jour', ton: 'gel' });
    if (f.record) c.push({ nom: 'Le plus froid', valeur: degresRetro(f.record.v), detail: `${f.record.nom}, ${court(f.record.date)}`, ton: 'gel' });
  }
  return { annee: c.slice(0, 4), jours: [], records: [] };
}

export const dureeRetro = (d: Pick<DonneesRetro, 'du' | 'au'>) => Math.round((Date.parse(d.au) - Date.parse(d.du)) / 86_400_000) + 1;
/** Années écoulées depuis l'épisode (0 : cette année). */
export const ansDepuis = (du: string, aujourdhui: string) => Number(aujourdhui.slice(0, 4)) - Number(du.slice(0, 4)) - (aujourdhui.slice(5) < du.slice(5) ? 1 : 0);

export function titreRetro(type: TypeRetro, du: string, nom: string | null, aujourdhui: string): string {
  const n = ansDepuis(du, aujourdhui);
  const quoi = nom ?? NOMS_TYPES[type];
  return typographieFr(n >= 1 ? `Il y a ${n} an${n > 1 ? 's' : ''} :\n${quoi}` : `${quoi.charAt(0).toUpperCase()}${quoi.slice(1)}`);
}
export function sousRetro(d: DonneesRetro, f: FaitsRetro): string {
  const p = periodePluie(d);
  const debut = `${p.charAt(0).toUpperCase()}${p.slice(1)} ${CHEZ_RETRO[d.zone]}`;
  if ((d.type === 'froid' || d.type === 'chaleur') && f.record) return typographieFr(`${debut} : jusqu’à ${degresRetro(f.record.v)} à ${f.record.nom}`);
  if (d.type === 'pluie') {
    const plus = d.stations.filter((s) => enPlaine(d, s) && s.rr != null).sort((a, b) => b.rr! - a.rr!)[0];
    if (plus) return typographieFr(`${debut} : jusqu’à ${mm(plus.rr!)} à ${plus.nom}`);
  }
  if (d.type === 'temperature' && f.record && f.doux) return typographieFr(`${debut} : de ${degresRetro(f.doux.v)} à ${degresRetro(f.record.v)}`);
  if (d.type === 'verglas' && f.verglas?.chute) return typographieFr(`${debut} : jusqu’à ${virgule(f.verglas.chute.v)}°C de chute à ${f.verglas.chute.nom}`);
  if (d.type === 'neige' && d.archive) {
    const plus = d.stations.filter((s) => s.neige != null).sort((a, b) => b.neige! - a.neige!)[0];
    if (plus) return typographieFr(`${debut} : jusqu’à ${cm(plus.neige!)} de neige à ${plus.nom}`);
  }
  if (d.type === 'neige' && f.neige?.ville) return typographieFr(`${debut} : jusqu’à ${cm(f.neige.ville.cm)} de neige à ${f.neige.ville.nom}`);
  if (d.type === 'neige' && f.neige?.pic) return typographieFr(`${debut} : jusqu’à ${Math.round(f.neige.pic.pct)}\u00a0% de la zone sous la neige`);
  return typographieFr(debut);
}
export function sourceRetro(d: DonneesRetro): string {
  if (d.type === 'verglas')
    return typographieFr(
      `Source : Météo-France. Carte : réanalyse SIM2, pluie et neige tombées les jours de gel (mini à 0°C ou moins). Chute : maxi d’un jour moins la mini qui suit, aux stations${d.zone === 'po' ? '' : ' sous 1 000 m'}.`
    );
  if (d.type === 'temperature')
    return typographieFr(`Source : Météo-France. Carte : réanalyse SIM2, minimale de chaque jour, puis la plus basse de la période. Valeurs : relevés des stations${d.zone === 'po' ? '' : ' (sans les sommets au-dessus de 1 000 m)'}.`);
  const carte = d.type === 'froid' ? 'écart à la normale 1991-2020 des minimales moyennes' : d.type === 'chaleur' ? 'écart à la normale 1991-2020 des maximales moyennes' : d.type === 'pluie' ? 'pluie tombée' : d.neigeH ? 'hauteur de neige au sol, jour par jour puis au plus fort sur la période, répartie sur le relief selon l’altitude des carrés' : 'jours avec au moins 1 cm de neige au sol';
  if (d.archive?.source)
    return typographieFr(
      `Source : ${d.archive.source}. Carte refaite par Alertes-meteo.com à partir de ${d.archive.releves} relevés (couleurs interpolées entre eux${d.archive.distance ? `, jusqu’à ${d.archive.distance} km d’un relevé` : ''}).`
    );
  if (d.archive)
    return typographieFr(
      `Source : Météo-France, Pluies extrêmes (pluiesextremes.meteo.fr), carte « Cumuls pluviométriques »${d.archive.edite ? ` éditée le ${d.archive.edite}` : ''}. Carte refaite par Alertes-meteo.com à partir de ses ${d.archive.releves} relevés (couleurs interpolées entre eux).`
    );
  return typographieFr(`Source : Météo-France. Carte : réanalyse SIM2 (carrés de 8 km), ${carte}${d.neigeH ? '' : ' sur la période'}. Valeurs : relevés quotidiens des stations${d.zone === 'po' ? '' : ' (sans les sommets au-dessus de 1 000 m)'}.`);
}

/** Part des valeurs du film (tous les jours, carrés de la zone) au-delà de `seuil` (sous lui si `froid`) ; avec la carte de l'épisode sans film. */
function partExtreme(d: DonneesRetro, seuil: number, froid: boolean): number {
  let n = 0;
  let k = 0;
  const compter = (x: number | null, i: number) => {
    if (x == null || !dansZoneRetro(d.zone, d.dep[i])) return;
    n++;
    if (froid ? x < seuil : x > seuil) k++;
  };
  if (d.film) for (const j of d.film.jours) j.h.forEach((x, c) => compter(x, d.film!.idx[c]));
  else d.v.forEach(compter);
  return n ? k / n : 0;
}

export function echelleRetro(d: DonneesRetro): EchelleSim {
  // Grands froids (janvier 1985…) et fortes canicules (août 2003…) : au-delà de 10°C d'écart pour une bonne part des jours et des carrés,
  // l'échelle va jusqu'à 20°C, pour que la carte ne soit pas d'une seule couleur pendant tout le film.
  if (d.type === 'froid' && partExtreme(d, -10, true) > 0.2)
    return {
      seuils: [-99, -20, -15, -10, -6, -2, 0, 2], dessous: true, titre: 'Écart des minimales',
      couleurs: ['#1f0a3d', '#3f007d', '#6a51a3', '#3f5fb5', '#4f8fd1', '#9ecae1', '#f2efe6', '#fdb863'],
      libelles: ['<\u00a0−20', '−20', '−15', '−10', '−6', '−2', '0', '+2'],
    };
  if (d.type === 'chaleur' && partExtreme(d, 10, false) > 0.2)
    return {
      seuils: [-99, 0, 3, 6, 9, 12, 15, 18], dessous: true, titre: 'Écart des maximales',
      couleurs: ['#9ecae1', '#fee391', '#fec44f', '#fe9929', '#ec7014', '#cc4c02', '#7f0000', '#3d0000'],
      libelles: ['<\u00a00', '0', '+3', '+6', '+9', '+12', '+15', '+18'],
    };
  if (d.type === 'froid')
    return {
      seuils: [-99, -10, -8, -6, -4, -2, 0, 2], dessous: true, titre: 'Écart des minimales',
      couleurs: ['#3f007d', '#54278f', '#6a51a3', '#3f5fb5', '#4f8fd1', '#9ecae1', '#f2efe6', '#fdb863'],
      libelles: ['<\u00a0−10', '−10', '−8', '−6', '−4', '−2', '0', '+2'],
    };
  if (d.type === 'chaleur')
    return {
      seuils: [-99, -2, 0, 2, 4, 6, 8, 10], dessous: true, titre: 'Écart des maximales',
      couleurs: ['#9ecae1', '#f2efe6', '#fee391', '#fec44f', '#fe9929', '#ec7014', '#cc4c02', '#7f0000'],
      libelles: ['<\u00a0−2', '−2', '0', '+2', '+4', '+6', '+8', '+10'],
    };
  if (d.type === 'temperature')
    return {
      seuils: [-99, -15, -10, -6, -3, 0, 3, 6, 10], dessous: true, titre: 'Température minimale',
      couleurs: ['#1f0a3d', '#3f007d', '#54278f', '#3f5fb5', '#4f8fd1', '#9ecae1', '#f2efe6', '#fec44f', '#ec7014'],
      libelles: ['<\u00a0−15', '−15', '−10', '−6', '−3', '0', '+3', '+6', '+10'],
    };
  const max = d.v.reduce<number>((m, x, i) => (x != null && x > m && dansZoneRetro(d.zone, d.dep[i]) ? x : m), 0);
  if (d.type === 'verglas') {
    const seuils = [0.5, 1, 2, 5, 10, 20, 30];
    return { seuils, couleurs: ['#e0f7fa', '#b2ebf2', '#80deea', '#4dd0e1', '#0097a7', '#3949ab', '#4a148c'], libelles: ['0,5', '1', '2', '5', '10', '20', '30+'], titre: 'Pluie / glace (mm)' };
  }
  if (d.type === 'neige' && (d.neigeH || d.archive)) {
    const seuils = [1, 5, 10, 20, 30, 50, 100];
    return { seuils, couleurs: ['#e0f2fe', '#bae6fd', '#7dd3fc', '#38bdf8', '#0284c7', '#1e40af', '#4c1d95'], libelles: seuils.map((s, k) => `${s}${k === seuils.length - 1 ? '+' : ''}`), titre: 'Neige au sol (cm)' };
  }
  if (d.type === 'neige') {
    const seuils = max > 40 ? [1, 5, 10, 20, 40, 60, 80] : max > 14 ? [1, 3, 5, 10, 15, 20, 30] : [1, 2, 3, 5, 7, 10, 14];
    return { seuils, couleurs: ['#e0f2fe', '#bae6fd', '#7dd3fc', '#38bdf8', '#0284c7', '#1e40af', '#4c1d95'], libelles: seuils.map((s, k) => `${s}${k === seuils.length - 1 ? '+' : ''}`), titre: 'Jours de neige au sol' };
  }
  const seuils = max > 800 ? [10, 50, 100, 200, 400, 600, 1000, 1500] : max > 400 ? [1, 25, 50, 100, 200, 300, 400, 500] : max > 150 ? [1, 10, 25, 50, 100, 150, 200, 300] : max > 60 ? [1, 5, 10, 20, 40, 60, 100, 150] : [1, 2, 5, 10, 20, 30, 50, 75];
  return { seuils, couleurs: ['#e0f3f8', '#c6e3f5', '#9ecae1', '#6baed6', '#3182bd', '#08519c', '#54278f', '#3f007d'], libelles: seuils.map((s, k) => `${s}${k === seuils.length - 1 ? '+' : ''}`), titre: 'Pluie (mm)' };
}

/** Lieux écrits sur la carte : d'abord les valeurs les plus fortes (sans doublon de ville), puis les grandes villes de la zone. */
export function pointsRetro(d: DonneesRetro): PointSim[] {
  // Neige relevée sur place : tous les relevés de la zone, même en altitude (le sous-titre et les cases les citent).
  const st = d.type === 'neige' && d.archive ? d.stations : d.stations.filter((s) => enPlaine(d, s));
  const couleur = d.type === 'froid' || d.type === 'neige' || d.type === 'verglas' || d.type === 'temperature' ? '#3730a3' : d.type === 'chaleur' ? '#b91c1c' : '#08519c';
  const valeur = (s: StationRetro): number | null => (d.type === 'neige' && d.archive ? (s.neige ?? null) : d.type === 'verglas' ? (s.chute?.[0] ?? null) : d.type === 'froid' || d.type === 'neige' || d.type === 'temperature' ? (s.tn?.[0] ?? null) : d.type === 'chaleur' ? (s.tx?.[0] ?? null) : s.rr);
  const texte = (v: number) => (d.type === 'neige' ? cm(v) : d.type === 'pluie' ? mm(v) : d.type === 'verglas' ? `−${degresRetro(v)} en 24h` : degresRetro(v));
  const points: PointSim[] = [];
  const vus = new Set<string>();
  // À moins de 12 km d'une grande ville, la station prend son nom (« Paris » plutôt que « Luxembourg »).
  // Épisode d'archive : les noms de la carte Météo-France sont exacts, sans renommage.
  const nomDe = (s: StationRetro) => d.archive ? s.nom : VILLES_RETRO[d.zone].find(([, la, lo]) => Math.hypot(la - s.lat, (lo - s.lon) * Math.cos((la * Math.PI) / 180)) * 111 < 12)?.[0] ?? s.nom;
  const ajouter = (s: StationRetro, fort: boolean) => {
    const v = valeur(s);
    // Le record garde le nom de sa station, comme dans la case « Le plus chaud » (Le Boulou, pas Céret).
    const nom = fort ? s.nom : nomDe(s);
    // Une seule étiquette par ville, et pas deux stations voisines (à moins de 4 km).
    if (v == null || vus.has(nom) || points.some((p) => Math.hypot(p.lat - s.lat, (p.lon - s.lon) * Math.cos((s.lat * Math.PI) / 180)) * 111 < 4)) return;
    vus.add(nom);
    points.push({ nom, lat: s.lat, lon: s.lon, valeur: texte(v), couleur, fort });
  };
  if (d.type === 'neige' && !d.archive) {
    // Grandes villes (grille SIM2) : la plus grande hauteur de neige, ou les jours de neige au sol.
    for (const [nom, lat, lon] of VILLES_RETRO[d.zone]) {
      const i = carreProche(d, lat, lon);
      const v = i >= 0 ? d.v[i] : null;
      if (d.neigeH ? v != null && v >= 1 : v != null) points.push({ nom, lat, lon, valeur: d.neigeH ? cm(v!) : `${Math.round(v!)}\u00a0j`, couleur: '#1e40af' });
    }
    return points;
  }
  const tri = st.filter((s) => valeur(s) != null).sort((a, b) => (d.type === 'froid' || d.type === 'temperature' ? valeur(a)! - valeur(b)! : valeur(b)! - valeur(a)!));
  tri.slice(0, 3).forEach((s, k) => ajouter(s, k === 0));
  // Grandes villes : la station la plus proche, à moins de 20 km.
  // Grandes villes : la station la plus proche, à moins de 20 km.
  for (const [, lat, lon] of VILLES_RETRO[d.zone]) {
    let [mieux, dist] = [null as StationRetro | null, Infinity];
    for (const s of tri) {
      const x = Math.hypot(s.lat - lat, (s.lon - lon) * Math.cos((lat * Math.PI) / 180)) * 111;
      if (x < dist) [mieux, dist] = [s, x];
    }
    if (mieux && dist < 20) ajouter(mieux, false);
  }
  tri.slice(3, 12).forEach((s) => ajouter(s, false));
  return points;
}

export function texteRetro(d: DonneesRetro, f: FaitsRetro, titre: string): string {
  const cases = casesRetro(d, f).annee;
  return typographieFr([titre.replace('\n', ' '), '', `${sousRetro(d, f)}.`, '', ...cases.map((c) => `${c.nom} : ${c.valeur} (${c.detail}).`)].join('\n'));
}
