import 'server-only';
import { comparer, depotSim } from './depot-sim';
import { bornesJamais, estComptee, DEBUT_JAMAIS, type MesureJamais } from './jamais-vu';
import type { ReponseTemperature } from './obs-temperature';
import { ajouterJours } from './pluie-totale';

/**
 * Pluie ou température de chaque maille SIM de Météo-France sur une période, et les mêmes dates de toutes les années depuis 1959. Le VPS prépare
 * chaque nuit les sommes depuis le 1er janvier (scripts/vagues-sim2/cumuls.py), un fichier par jour du calendrier : une période se lit avec le
 * fichier de son dernier jour et celui de la veille du premier. Les derniers fichiers et les dernières cartes restent en mémoire.
 */
const VIDE = -2147483648;
const PREMIERE = Number(DEBUT_JAMAIS.slice(0, 4));
const DOSSIERS: Record<Exclude<MesureJamais, 'eau'>, string> = { pluie: 'rr', moy: 't', maxi: 'tx', mini: 'tn', gel: 'gel', chaud: 'chaud' };
/** Environ 1 Mo par carte, 3 Mo par fichier. */
const MAX_CARTES = 12;
const MAX_FICHIERS = 8;
const cartes = new Map<string, ReponseTemperature>();
const fichiers = new Map<string, Promise<Int32Array>>();
const depot = depotSim(process.env.CUMULS_URL || 'https://data.alertes-meteo.com/cumuls-sim2', 'Du jamais vu', () => {
  cartes.clear();
  fichiers.clear();
});

/** Entiers de 32 bits rangés octet par octet (tous les octets faibles, puis les suivants…). */
export function assembler(octets: Uint8Array): Int32Array {
  const n = octets.length / 4;
  const v = new Int32Array(n);
  for (let i = 0; i < n; i++) v[i] = octets[i] | (octets[n + i] << 8) | (octets[2 * n + i] << 16) | (octets[3 * n + i] << 24);
  return v;
}

function lireFichier(dossier: string, cle: string, n: number): Promise<Int32Array> {
  const nom = `${dossier}/${cle}.bin.gz`;
  let f = fichiers.get(nom);
  // Le plus ancien demandé laisse sa place.
  if (f) fichiers.delete(nom);
  else {
    f = depot.binaire(nom).then((b) => {
      const v = assembler(new Uint8Array(b));
      if (!v.length || v.length % n) throw new Error(`Du jamais vu : fichier ${nom} incohérent`);
      return v;
    });
    f.catch(() => fichiers.delete(nom));
  }
  fichiers.set(nom, f);
  while (fichiers.size > MAX_FICHIERS) fichiers.delete(fichiers.keys().next().value!);
  return f;
}

const bissextile = (a: number) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
/** Même jour du calendrier une autre année ; le 29 février devient le 28 quand il n'existe pas. */
const jourDe = (a: number, cle: string) => Date.UTC(a, Number(cle.slice(0, 2)) - 1, cle === '02-29' && !bissextile(a) ? 28 : Number(cle.slice(3)));

/** Fichiers utiles à une période : son dernier jour, la veille du premier (vide le 1er janvier) les années bissextiles et les autres. */
export function clesPeriode(du: string, au: string): { fin: string; veille: string; veilleOrdinaire: string; cheval: boolean } {
  // Mois entiers finissant en février : le 29 compte les années qui l'ont.
  const fin = au.slice(5) === '02-28' && du.endsWith('-01') ? '02-29' : au.slice(5);
  // Calendrier d'une année bissextile : la veille du 1er mars est le 29 février (la même somme que le 28 les autres années).
  const veille = du.slice(5) === '01-01' ? '' : ajouterJours(`2020-${du.slice(5)}`, -1).slice(5);
  return { fin, veille, veilleOrdinaire: veille === '02-28' && du.slice(5) === '02-29' ? '02-27' : veille, cheval: du.slice(0, 4) !== au.slice(0, 4) };
}

/**
 * Valeur de la période, chaque année où elle est complète : pluie en centièmes de mm, jours de gel en centièmes de jour, température moyenne en millièmes de °C. `lire` donne la somme
 * depuis le 1er janvier, une ligne de `n` valeurs par année depuis `origine` ; la période passe au plus un 1er janvier.
 */
export async function valeursPeriode(mesure: MesureJamais, du: string, au: string, origine: number, n: number, lire: (cle: string) => Promise<Int32Array>): Promise<{ premiere: number; v: Float64Array }> {
  const { fin, veille, veilleOrdinaire, cheval } = clesPeriode(du, au);
  const [f, v, vo, an] = await Promise.all([lire(fin), veille ? lire(veille) : null, veilleOrdinaire && veilleOrdinaire !== veille ? lire(veilleOrdinaire) : null, cheval ? lire('12-31') : null]);
  const ligne = (t: Int32Array, a: number) => {
    const k = (a - origine) * n;
    return k < 0 || k + n > t.length || t[k] === VIDE ? null : t.subarray(k, k + n);
  };
  const lignes: Float64Array[] = [];
  let premiere = 0;
  for (let a = PREMIERE; a - origine < f.length / n; a++) {
    const debut = cheval ? a - 1 : a;
    const tetes = !veille ? undefined : ligne(vo && !bissextile(debut) ? vo : v!, debut);
    const [total, reste] = [ligne(f, a), an ? ligne(an, a - 1) : undefined];
    if (!total || tetes === null || reste === null) {
      if (premiere) throw new Error(`Du jamais vu : année ${a} incomplète`);
      continue;
    }
    premiere ||= a;
    const jours = Math.round((jourDe(a, fin) - jourDe(debut, du.slice(5))) / 86_400_000) + 1;
    const unite = mesure === 'pluie' ? 10 : estComptee(mesure) ? 100 : 100 / jours;
    const x = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = (total[i] + (reste ? reste[i] : 0) - (tetes ? tetes[i] : 0)) * unite;
    lignes.push(x);
  }
  const tout = new Float64Array(lignes.length * n);
  lignes.forEach((x, k) => tout.set(x, k * n));
  return { premiere, v: tout };
}

/** Pluie moins évaporation possible, chaque année, en centièmes de mm ; et la pluie seule. */
export async function valeursEau(du: string, au: string, origine: number, n: number, lire: (dossier: 'rr' | 'etp', cle: string) => Promise<Int32Array>) {
  const [pluie, etp] = await Promise.all((['rr', 'etp'] as const).map((d) => valeursPeriode('pluie', du, au, origine, n, (jour) => lire(d, jour))));
  if (pluie.premiere !== etp.premiere || pluie.v.length !== etp.v.length) throw new Error('Pluie moins évaporation : années différentes');
  return { premiere: pluie.premiere, v: pluie.v.map((x, i) => x - etp.v[i]), pluie: pluie.v };
}

/** Période : « auto », « mois », « 30j », « annee » ou « AAAA-MM-JJ_AAAA-MM-JJ » (un an au plus). */
export async function jamaisVu(mesure: MesureJamais, demande: string): Promise<ReponseTemperature> {
  const ix = await depot.index();
  const { du, au } = bornesJamais(demande, DEBUT_JAMAIS, ix.fin);
  const cle = `${mesure}|${du}_${au}`;
  let r = cartes.get(cle);
  if (!r) {
    const n = ix.mailles;
    const annee = Number(au.slice(0, 4));
    const [g, { premiere, v, pluie }] = await Promise.all([
      depot.grille(n),
      mesure === 'eau' ? valeursEau(du, au, ix.premiere, n, (dossier, jour) => lireFichier(dossier, jour, n)) : valeursPeriode(mesure, du, au, ix.premiere, n, (jour) => lireFichier(DOSSIERS[mesure], jour, n)).then((x) => ({ ...x, pluie: null })),
    ]);
    const { mailles, ...reste } = comparer(v, n, premiere, annee, g.deps);
    if (pluie) {
      // La pluie seule de chaque groupe de mailles, pour l'écrire à côté du bilan.
      const parDeps = new Map<string, number>();
      g.deps.forEach((d, i) => parDeps.set(d, (parDeps.get(d) ?? 0) + pluie[(annee - premiere) * n + i]));
      reste.groupes = reste.groupes.map((x) => ({ ...x, pluie: Math.round(parDeps.get(x.deps)! / x.n) }));
    }
    r = {
      majA: ix.maj, mode: mesure === 'mini' ? 'mini' : 'maxi', jour: au, debut: `${du}T06:00:00Z`, jusqua: `${ajouterJours(au, 1)}T06:00:00Z`, complete: true, stations: [], ecartees: [],
      jamais: { mesure, du, au, min: DEBUT_JAMAIS, max: ix.fin, premiere, ...reste, mailles: { ...g, ...mailles } },
    };
    if (cartes.size >= MAX_CARTES) cartes.delete(cartes.keys().next().value!);
    cartes.set(cle, r);
  }
  return r;
}

/**
 * Valeur de chaque jour d'une période, pour les mailles retenues : minimale ou maximale (°C, écart à la normale 1991-2020 du même jour)
 * ou pluie (mm, cumul depuis le premier jour). `brut` : la valeur du jour seule (°C, mm), sans normale ni cumul. Chaque jour est la différence de deux sommes depuis le 1er janvier : le fichier du jour et celui de la veille.
 */
export async function joursSim(mesure: 'mini' | 'maxi' | 'pluie', dates: string[], garder: (i: number) => boolean, brut = false): Promise<{ idx: number[]; jours: { date: string; h: number[] }[] }> {
  const ix = await depot.index();
  const n = ix.mailles;
  const dossier = DOSSIERS[mesure];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) if (garder(i)) idx.push(i);
  const ligne = (t: Int32Array, a: number) => {
    const k = (a - ix.premiere) * n;
    return k < 0 || k + n > t.length || t[k] === VIDE ? null : k;
  };
  /** Valeur du jour (dixièmes) de l'année `a`, au jour du calendrier `cle`, pour chaque maille retenue ; null si l'année manque. */
  const duJour = (f: Int32Array, veille: Int32Array | null, a: number): Float64Array | null => {
    const k = ligne(f, a);
    const kv = veille ? ligne(veille, a) : 0;
    if (k == null || kv == null) return null;
    const x = new Float64Array(idx.length);
    idx.forEach((i, c) => (x[c] = f[k + i] - (veille ? veille[kv! + i] : 0)));
    return x;
  };
  const cumul = new Float64Array(idx.length);
  const jours: { date: string; h: number[] }[] = [];
  for (const date of dates) {
    const a = Number(date.slice(0, 4));
    const cle = date.slice(5);
    // Veille dans le calendrier de chaque année : le 1er mars suit le 29 février les années bissextiles, le 28 les autres.
    const cleVeille = (y: number) => (cle === '01-01' ? '' : new Date(Date.UTC(y, Number(cle.slice(0, 2)) - 1, Number(cle.slice(3))) - 86_400_000).toISOString().slice(5, 10));
    const f = await lireFichier(dossier, cle, n);
    const veilles = new Map<string, Int32Array | null>();
    const veilleDe = async (y: number) => {
      const c = cleVeille(y);
      if (!veilles.has(c)) veilles.set(c, c ? await lireFichier(dossier, c, n) : null);
      return veilles.get(c)!;
    };
    const x = duJour(f, await veilleDe(a), a);
    if (!x) throw new Error(`Jour par jour : ${date} absent`);
    if (brut) {
      jours.push({ date, h: Array.from(x, (v) => Math.round(v) / 10) });
      continue;
    }
    if (mesure === 'pluie') {
      x.forEach((v, c) => (cumul[c] += v / 10));
      jours.push({ date, h: Array.from(cumul, (v) => Math.round(v * 10) / 10) });
      continue;
    }
    // Normale du jour : moyenne 1991-2020 du même jour du calendrier (le 29 février : les années bissextiles).
    const somme = new Float64Array(idx.length);
    let nb = 0;
    for (let y = 1991; y <= 2020; y++) {
      if (cle === '02-29' && !((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0)) continue;
      const z = duJour(f, await veilleDe(y), y);
      if (!z) continue;
      z.forEach((v, c) => (somme[c] += v));
      nb++;
    }
    if (!nb) throw new Error(`Jour par jour : pas de normale pour le ${cle}`);
    jours.push({ date, h: Array.from(x, (v, c) => Math.round(v - somme[c] / nb) / 10) });
  }
  return { idx, jours };
}
