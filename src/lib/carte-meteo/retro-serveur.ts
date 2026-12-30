import 'server-only';
import { gunzipSync } from 'node:zlib';
import { nomSansSuffixe } from './derniere-neige';
import { telecharger } from './fiche-climat-serveur';
import { jamaisVu, joursSim } from './jamais-vu-sim';
import { cadreRetro, dansZoneRetro, type DonneesRetro, type JourRetro, type StationRetro, type TypeRetro, type ZoneRetro } from './retro';
import { depStation } from './stations-bilan';
import verglas1978 from '@/data/retro-horaire/verglas-1978.json';

/**
 * Rétrospective météo, côté serveur : la grille SIM2 de la période (écart à la normale des minimales ou des maximales, pluie, neige au sol)
 * et les relevés quotidiens des stations de la zone, lus année par année. Un épisode passé ne change plus : il reste en mémoire.
 */
/** Grille SIM2 (même ordre pour la pluie, les températures et la neige) et neige au sol, un bit par carré et par jour. */
const CUMULS = (process.env.CUMULS_URL || 'https://data.alertes-meteo.com/cumuls-sim2').replace(/\/$/, '');
const NEIGE = (process.env.NEIGE_SIM_URL || 'https://data.alertes-meteo.com/neige-sim2-v2').replace(/\/$/, '');
const JOUR = 86_400_000;

async function lire(url: string): Promise<Buffer> {
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`Rétrospective : ${url} HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

let grille: Promise<{ lat: number[]; lon: number[]; dep: string[] }> | null = null;
export function grilleSim() {
  grille ??= lire(`${CUMULS}/grille.json`).then((b) => {
    const { points } = JSON.parse(b.toString('utf8')) as { points: [number, number, number, number, string[] | null][] };
    return { lat: points.map((p) => p[2]), lon: points.map((p) => p[3]), dep: points.map((p) => p[4]?.[0] ?? '') };
  });
  grille.catch(() => (grille = null));
  return grille;
}

/** Fichiers de neige d'une année (un bit par carré et par jour) ; les années finies restent en mémoire. */
const annees = new Map<number, { a: number; p: Promise<Uint8Array> }>();
function neigeAnnee(a: number): Promise<Uint8Array> {
  const g = annees.get(a);
  const recente = a >= new Date().getUTCFullYear() - 1;
  if (g && (!recente || Date.now() - g.a < 6 * 3_600_000)) return g.p;
  const p = lire(`${NEIGE}/neige-${a}.bin.gz`).then((b) => new Uint8Array(gunzipSync(b)));
  p.catch(() => annees.delete(a));
  annees.set(a, { a: Date.now(), p });
  while (annees.size > 12) annees.delete(annees.keys().next().value!);
  return p;
}
let indexNeige: { a: number; p: Promise<{ octets_par_jour: number; mailles: number; annees: Record<string, { jours: number }> }> } | null = null;
function indexDeNeige() {
  if (!indexNeige || Date.now() - indexNeige.a > 3_600_000) {
    const p = lire(`${NEIGE}/index.json`).then((b) => JSON.parse(b.toString('utf8')));
    p.catch(() => (indexNeige = null));
    indexNeige = { a: Date.now(), p };
  }
  return indexNeige.p;
}

/** Jours de neige au sol de chaque carré sur la période, et nombre de carrés enneigés chaque jour parmi ceux que garde `garder`. */
export async function neigeSim(du: string, au: string, garder: (i: number) => boolean = () => true): Promise<{ du: string; au: string; v: number[]; jours: { date: string; n: number }[] }> {
  const ix = await indexDeNeige();
  const n = ix.mailles;
  const o = ix.octets_par_jour;
  const v = new Array<number>(n).fill(0);
  const jours: { date: string; n: number }[] = [];
  let dernier = du;
  for (let t = Date.parse(du); t <= Date.parse(au); t += JOUR) {
    const d = new Date(t);
    const a = d.getUTCFullYear();
    const k = Math.round((t - Date.UTC(a, 0, 1)) / JOUR);
    if (k >= (ix.annees[a]?.jours ?? 0)) break;
    const bits = await neigeAnnee(a);
    if ((k + 1) * o > bits.length) break;
    let compte = 0;
    for (let i = 0; i < n; i++)
      if ((bits[k * o + (i >> 3)] >> (i & 7)) & 1) {
        v[i]++;
        if (garder(i)) compte++;
      }
    dernier = d.toISOString().slice(0, 10);
    jours.push({ date: dernier, n: compte });
  }
  return { du, au: dernier, v, jours };
}

/** Hauteur de neige au sol d'une année : un octet par carré et par jour (0 à 200 : cm ; au-delà, 200 + cm / 10). */
const hauteurs = new Map<number, { a: number; p: Promise<Uint8Array> }>();
function hauteurAnnee(a: number): Promise<Uint8Array> {
  const g = hauteurs.get(a);
  const recente = a >= new Date().getUTCFullYear() - 1;
  if (g && (!recente || Date.now() - g.a < 6 * 3_600_000)) return g.p;
  const p = lire(`${NEIGE}/hauteur-${a}.bin.gz`).then((b) => new Uint8Array(gunzipSync(b)));
  p.catch(() => hauteurs.delete(a));
  hauteurs.set(a, { a: Date.now(), p });
  while (hauteurs.size > 6) hauteurs.delete(hauteurs.keys().next().value!);
  return p;
}
const enCm = (o: number) => (o <= 200 ? o : 200 + (o - 200) * 10);

/**
 * Hauteur de neige (cm) jour par jour sur la période, pour les carrés de `garder` qui en ont eu, et la plus grande hauteur de chaque carré
 * (toute la grille). null si les hauteurs de ces années ne sont pas encore calculées.
 */
export async function hauteurSim(du: string, au: string, garder: (i: number) => boolean): Promise<{ v: (number | null)[]; idx: number[]; jours: { date: string; h: number[] }[]; avant: number[] | null } | null> {
  const ix = await indexDeNeige();
  const n = ix.mailles;
  const max = new Array<number>(n).fill(0);
  const brut: { date: string; o: Uint8Array }[] = [];
  for (let t = Date.parse(du); t <= Date.parse(au); t += JOUR) {
    const d = new Date(t);
    const a = d.getUTCFullYear();
    const k = Math.round((t - Date.UTC(a, 0, 1)) / JOUR);
    if (k >= (ix.annees[a]?.jours ?? 0)) break;
    const h = await hauteurAnnee(a).catch(() => null);
    if (!h || (k + 1) * n > h.length) return null;
    const o = h.subarray(k * n, (k + 1) * n);
    for (let i = 0; i < n; i++) if (o[i] > max[i]) max[i] = o[i];
    brut.push({ date: d.toISOString().slice(0, 10), o });
  }
  if (!brut.length) return null;
  const idx = max.flatMap((m, i) => (m > 0 && garder(i) ? [i] : []));
  // La veille du premier jour : ce qui a augmenté dès le premier jour est de la neige tombée (pas une neige plus ancienne).
  const veille = await (async () => {
    const t = Date.parse(du) - JOUR;
    const a = new Date(t).getUTCFullYear();
    const k = Math.round((t - Date.UTC(a, 0, 1)) / JOUR);
    const h = await hauteurAnnee(a).catch(() => null);
    return h && (k + 1) * n <= h.length ? h.subarray(k * n, (k + 1) * n) : null;
  })();
  return {
    v: max.map((m) => (m > 0 ? enCm(m) : null)),
    idx,
    jours: brut.map(({ date, o }) => ({ date, h: idx.map((i) => enCm(o[i])) })),
    avant: veille ? idx.map((i) => enCm(veille[i])) : null,
  };
}

interface StationBrute { num_poste: string; nom: string; departement: string; lat: number; lon: number; alti: number | null; years?: number[]; has_normales?: boolean }
interface Jour { date: string; rr?: number | null; tn?: number | null; tx?: number | null }

let liste: { a: number; p: Promise<StationBrute[]> } | null = null;
function stationsBrutes(): Promise<StationBrute[]> {
  if (!liste || Date.now() - liste.a > 12 * 3_600_000) {
    const p = telecharger('stations.json.gz').then((b) => (JSON.parse(gunzipSync(b).toString('utf8')) as { stations: StationBrute[] }).stations);
    p.catch(() => (liste = null));
    liste = { a: Date.now(), p };
  }
  return liste.p;
}

/** Stations lues : toutes celles des Pyrénées-Orientales ; ailleurs, les stations principales (avec des normales), quatre au plus par département pour la France. */
function choisir(toutes: StationBrute[], zone: ZoneRetro, annees: number[]): StationBrute[] {
  const ok = (s: StationBrute) => annees.every((a) => s.years?.includes(a)) && dansZoneRetro(zone, depStation(s.departement, s.lat));
  if (zone === 'po') return toutes.filter(ok);
  const l = toutes.filter((s) => s.has_normales && ok(s));
  if (zone === 'occitanie') return l;
  const parDep = new Map<string, StationBrute[]>();
  for (const s of l) parDep.set(s.departement, [...(parDep.get(s.departement) ?? []), s]);
  // Les plus basses d'abord : ce sont les villes.
  return [...parDep.values()].flatMap((x) => x.sort((a, b) => (a.alti ?? 0) - (b.alti ?? 0)).slice(0, 4));
}

async function joursStation(id: string, annees: number[], du: string, au: string): Promise<Map<string, Jour>> {
  const m = new Map<string, Jour>();
  for (const a of annees) {
    const lire = async () => JSON.parse(gunzipSync(await telecharger(`stations/${id}/${a}.json.gz`)).toString('utf8')) as { days: Jour[] };
    const f = await lire().catch(() => lire().catch(() => ({ days: [] as Jour[] })));
    for (const j of f.days) if (j.date >= du && j.date <= au) m.set(j.date, j);
  }
  return m;
}

const num = (v: number | null | undefined, min: number, max: number) => (typeof v === 'number' && v >= min && v < max ? v : null);

export function mesuresStation(dates: string[], jours: Map<string, Jour>): Omit<StationRetro, 'nom' | 'lat' | 'lon' | 'alt' | 'dep'> & { complet: boolean } {
  let tn: [number, string] | null = null;
  let tx: [number, string] | null = null;
  let rrMax: [number, string] | null = null;
  let [rr, nRr, suite, sansDegel, gel, chaud, nT] = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dates) {
    const j = jours.get(d);
    const [n, x, r] = [num(j?.tn, -60, 50), num(j?.tx, -60, 60), num(j?.rr, 0, 1000)];
    if (n != null) {
      if (!tn || n < tn[0]) tn = [n, d];
      if (n < 0) gel++;
    }
    if (x != null) {
      if (!tx || x > tx[0]) tx = [x, d];
      if (x >= 35) chaud++;
      suite = x < 0 ? suite + 1 : 0;
      sansDegel = Math.max(sansDegel, suite);
    } else suite = 0;
    if (n != null && x != null) nT++;
    if (r != null) {
      rr += r;
      nRr++;
      if (!rrMax || r > rrMax[0]) rrMax = [r, d];
    }
  }
  // Verglas possible : pluie ou neige d'au moins 0,5 mm un jour où la minimale est à 0°C ou moins. Chute : maxi d'un jour moins la mini
  // du jour même ou du lendemain (la plus basse des deux).
  let verglas = 0;
  let nV = 0;
  let chute: [number, string] | null = null;
  dates.forEach((d, k) => {
    const j = jours.get(d);
    const [n, x, r] = [num(j?.tn, -60, 50), num(j?.tx, -60, 60), num(j?.rr, 0, 1000)];
    if (n != null && r != null) {
      nV++;
      if (n <= 0 && r >= 0.5) verglas++;
    }
    if (x == null) return;
    const suivant = k + 1 < dates.length ? num(jours.get(dates[k + 1])?.tn, -60, 50) : null;
    for (const [m, quand] of [[n, d], [suivant, dates[k + 1]]] as const)
      if (m != null && (!chute || x - m > chute[0])) chute = [Math.round((x - m) * 10) / 10, quand];
  });
  return { tn, tx, rr: nRr === dates.length ? Math.round(rr * 10) / 10 : null, rrMax, sansDegel, gel, chaud, verglas: nV ? verglas : undefined, chute, complet: nT === dates.length };
}

const memo = new Map<string, { a: number; p: Promise<DonneesRetro> }>();
export function retroServeur(type: TypeRetro, du: string, au: string, zone: ZoneRetro): Promise<DonneesRetro> {
  const cle = `${type}|${du}|${au}|${zone}`;
  const g = memo.get(cle);
  // Les épisodes de plus de deux mois ne bougent plus ; les plus récents sont relus toutes les six heures.
  const ancien = Date.now() - Date.parse(au) > 60 * 86_400_000;
  if (g && (ancien || Date.now() - g.a < 6 * 3_600_000)) return g.p;
  const p = calculer(type, du, au, zone);
  p.catch(() => memo.delete(cle));
  memo.set(cle, { a: Date.now(), p });
  while (memo.size > 40) memo.delete(memo.keys().next().value!);
  return p;
}

async function calculer(type: TypeRetro, du: string, au: string, zone: ZoneRetro): Promise<DonneesRetro> {
  const { lat, lon, dep } = await grilleSim();
  let v: (number | null)[];
  let normale: (number | null)[] | null = null;
  let neigeJours: DonneesRetro['neigeJours'] = null;
  let neigeH: DonneesRetro['neigeH'] = null;
  let [debut, fin] = [du, au];
  // Carrés du cadre de la carte (un peu élargi), toute la France sinon.
  const c = cadreRetro(zone);
  const dansCadre = (i: number) => !c || (lat[i] >= c[0] - 0.1 && lat[i] <= c[1] + 0.1 && lon[i] >= c[2] - 0.15 && lon[i] <= c[3] + 0.15);
  if (type === 'neige') {
    const r = await neigeSim(du, au, (i) => dansZoneRetro(zone, dep[i]));
    const total = dep.filter((d) => dansZoneRetro(zone, d)).length;
    v = r.v;
    fin = r.au;
    neigeJours = r.jours.map((j) => ({ date: j.date, pct: total ? (j.n / total) * 100 : 0 }));
    // Hauteur au sol jour par jour.
    const h = await hauteurSim(du, r.au, dansCadre).catch((e) => {
      console.error('Rétrospective : hauteur de neige', e);
      return null;
    });
    if (h) {
      v = h.v;
      neigeH = { idx: h.idx, jours: h.jours, avant: h.avant };
    }
  } else if (type === 'verglas' || type === 'temperature') {
    // Rempli plus bas avec le film : pluie ou neige tombée les jours de gel, sur la période.
    v = new Array<number | null>(lat.length).fill(null);
  } else {
    const r = await jamaisVu(type === 'froid' ? 'mini' : type === 'chaleur' ? 'maxi' : 'pluie', `${du}_${au}`);
    const m = r.jamais!.mailles;
    [debut, fin] = [r.jamais!.du, r.jamais!.au];
    const unite = type === 'pluie' ? 100 : 1000;
    const val = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? null : x / unite);
    if (type === 'pluie') {
      v = m.valeur.map((x) => (val(x) == null ? null : Math.round(val(x)! * 10) / 10));
      normale = m.normale.map((x) => (val(x) == null ? null : Math.round(val(x)! * 10) / 10));
    } else v = m.valeur.map((x, i) => (val(x) == null || val(m.normale[i]) == null ? null : Math.round((val(x)! - val(m.normale[i])!) * 10) / 10));
  }
  if (v.length !== lat.length) throw new Error('Rétrospective : grilles différentes');

  // Stations : leurs relevés de la période.
  const dates: string[] = [];
  for (let t = Date.parse(debut); t <= Date.parse(fin); t += 86_400_000) dates.push(new Date(t).toISOString().slice(0, 10));
  const annees = [...new Set(dates.map((d) => Number(d.slice(0, 4))))];
  const choisies = choisir(await stationsBrutes(), zone, annees);
  const lues: (StationRetro & { complet: boolean; jours: Map<string, Jour> })[] = [];
  let suivante = 0;
  await Promise.all(
    Array.from({ length: 24 }, async () => {
      while (suivante < choisies.length) {
        const s = choisies[suivante++];
        const jours = await joursStation(s.num_poste, annees, debut, fin);
        if (!jours.size) continue;
        const m = mesuresStation(dates, jours);
        lues.push({ nom: nomSansSuffixe(s.nom), lat: s.lat, lon: s.lon, alt: Math.round(s.alti ?? 0), dep: depStation(s.departement, s.lat), ...m, jours });
      }
    })
  );
  // Moyenne des stations de plaine mesurées tous les jours, jour par jour.
  const completes = lues.filter((s) => s.complet && s.alt <= 1000);
  const jours: JourRetro[] = dates.map((date) => {
    const moy = (f: (j: Jour) => number | null) => {
      const l = completes.map((s) => f(s.jours.get(date) ?? { date })).filter((x): x is number => x != null);
      return l.length ? Math.round((l.reduce((a, b) => a + b, 0) / l.length) * 10) / 10 : null;
    };
    return { date, tn: moy((j) => num(j.tn, -60, 50)), tx: moy((j) => num(j.tx, -60, 60)), rr: moy((j) => num(j.rr, 0, 1000)) };
  });
  const stations: StationRetro[] = lues.map(({ complet: _c, jours: _j, ...s }) => s);
  const film = type === 'neige' ? null : await filmRetro(type, dates, dansCadre);
  let verglasJours: DonneesRetro['verglasJours'] = null;
  if (type === 'verglas') {
    if (!film) throw new Error('Rétrospective : données du verglas indisponibles');
    film.idx.forEach((i, c) => (v[i] = Math.round(film.jours.reduce((s, j) => s + j.h[c], 0) * 10) / 10));
    const zoneSt = lues.filter((s) => s.alt <= (zone === 'po' ? 1800 : 1000) && dansZoneRetro(zone, s.dep));
    verglasJours = dates.map((date) => {
      let [n, sur] = [0, 0];
      for (const s of zoneSt) {
        const j = s.jours.get(date);
        const [tn, rr] = [num(j?.tn, -60, 50), num(j?.rr, 0, 1000)];
        if (tn == null || rr == null) continue;
        sur++;
        if (tn <= 0 && rr >= 0.5) n++;
      }
      return { date, n, sur };
    });
  }
  if (type === 'temperature') {
    // La minimale la plus basse de chaque carré sur la période.
    if (!film) throw new Error('Rétrospective : températures indisponibles');
    film.idx.forEach((i, c) => (v[i] = Math.min(...film.jours.map((j) => j.h[c]))));
  }
  return { type, zone, du: debut, au: fin, lat, lon, dep, v, normale, stations, jours, neigeJours, neigeH, film, verglasJours, horaire: film ? horaireRetro(type, dates) : null };
}

/**
 * Ralentis heure par heure : relevés horaires Météo-France (scripts/retro-horaire/horaire_episode.py), montrés quand l'épisode demandé
 * couvre leurs deux jours. Villes écrites sur la carte : numéro de station et nom affiché.
 */
const RALENTIS: { types: TypeRetro[]; jours: [string, string]; fuseau: number; donnees: { heuresUtc: string[]; stations: { num: string; lat: number; lon: number; t: (number | null)[] }[] }; villes: [string, string][] }[] = [
  {
    types: ['verglas', 'froid', 'temperature'], jours: ['1978-12-31', '1979-01-01'], fuseau: 1, donnees: verglas1978,
    villes: [
      ['59343001', 'Lille'], ['75114001', 'Paris'], ['67124001', 'Strasbourg'], ['29075001', 'Brest'], ['44020001', 'Nantes'], ['21473001', 'Dijon'],
      ['69029001', 'Lyon'], ['33281001', 'Bordeaux'], ['31069001', 'Toulouse'], ['64024001', 'Biarritz'], ['66136001', 'Perpignan'],
      ['34154001', 'Montpellier'], ['13054001', 'Marignane'], ['06088001', 'Nice'], ['20004002', 'Ajaccio'],
    ],
  },
];
function horaireRetro(type: TypeRetro, dates: string[]): DonneesRetro['horaire'] {
  const r = RALENTIS.find((x) => x.types.includes(type) && x.jours.every((j) => dates.includes(j)));
  if (!r) return null;
  const rang = new Map(r.donnees.stations.map((s, k) => [s.num, k]));
  return {
    heures: r.donnees.heuresUtc, fuseau: r.fuseau,
    stations: r.donnees.stations.map(({ lat, lon, t }) => ({ lat, lon, t })),
    villes: r.villes.flatMap(([num, nom]) => (rang.has(num) ? [{ rang: rang.get(num)!, nom }] : [])),
  };
}

/** Film jour par jour d'un épisode de froid, de chaleur ou de pluie, avec la neige tombée pendant l'épisode (sauf chaleur) ; null si les données manquent. */
async function filmRetro(type: Exclude<TypeRetro, 'neige'>, dates: string[], dansCadre: (i: number) => boolean): Promise<DonneesRetro['film']> {
  const lire = async () => {
    if (type === 'temperature') return joursSim('mini', dates, dansCadre, true);
    if (type !== 'verglas') return joursSim(type === 'froid' ? 'mini' : type === 'chaleur' ? 'maxi' : 'pluie', dates, dansCadre);
    // Verglas : la pluie ou la neige du jour là où la minimale est à 0°C ou moins.
    const [tn, rr] = await Promise.all([joursSim('mini', dates, dansCadre, true), joursSim('pluie', dates, dansCadre, true)]);
    return { idx: tn.idx, jours: tn.jours.map((j, k) => ({ date: j.date, h: j.h.map((t, c) => (t <= 0 && rr.jours[k].h[c] >= 0.5 ? rr.jours[k].h[c] : 0)) })) };
  };
  const f = await lire().catch((e) => {
    console.error('Rétrospective : film jour par jour', e);
    return null;
  });
  if (!f) return null;
  if (type === 'chaleur') return { ...f, neige: null };
  const h = await hauteurSim(dates[0], dates[dates.length - 1], dansCadre).catch(() => null);
  if (!h) return { ...f, neige: null };
  const rang = new Map(h.idx.map((i, k) => [i, k]));
  const parDate = new Map(h.jours.map((j) => [j.date, j.h]));
  const versFilm = (x: number[] | undefined | null) => f.idx.map((i) => (x && rang.has(i) ? x[rang.get(i)!] : 0));
  const neige = f.jours.map((j) => versFilm(parDate.get(j.date)));
  const avant = h.avant ? versFilm(h.avant) : null;
  // Des flocons seulement s'il a neigé quelque part (au moins 1 cm de plus d'un jour à l'autre).
  const aNeige = neige.some((jour, d) => jour.some((x, c) => x - (d > 0 ? neige[d - 1][c] : (avant?.[c] ?? x)) >= 1));
  return { ...f, neige: aNeige ? { h: neige, avant } : null };
}
