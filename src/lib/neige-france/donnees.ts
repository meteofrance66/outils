/**
 * La neige en France depuis 1958 : données réduites de la réanalyse SIM2 de Météo-France (Safran-Isba, maille 8 km, quotidienne,
 * Licence Ouverte 2.0), préparées sur le VPS par scripts/neige-sim2/preparer.py et servies sur data.alertes-meteo.com/neige-sim2-v2/.
 *
 *  - grille.json : les 9 892 mailles (Lambert II étendu en hm, latitude, longitude), dans l'ordre des bits ;
 *  - neige-AAAA.bin.gz : pour chaque jour de l'année, un bit par maille, à 1 si au moins 1 cm de neige au sol à un moment de la journée ;
 *  - chute-AAAA.bin.gz : même format, les chutes d'environ 2 cm (2 mm d'eau, au plus 1,5 °C en moyenne) sans 1 cm au sol ;
 *  - index.json : jours par année et surface enneigée de chaque jour (somme des parts de maille couvertes, km²).
 */
export const URL_NEIGE = 'https://data.alertes-meteo.com/neige-sim2-v2/';

/** Superficie de la France métropolitaine, Corse comprise (km², Insee). */
export const SURFACE_FRANCE = 543_940;
/** Pas de la grille Safran : 8 km, soit 80 hm en Lambert II étendu. */
export const PAS_HM = 80;
/** Dix ans en jours : au-delà, la maille passe en « aucune neige depuis 10 ans ». */
export const DIX_ANS = 3653;

interface IndexNeige {
  maj: string;
  seuil_cm: number;
  mailles: number;
  octets_par_jour: number;
  annees: Record<string, { jours: number; fin: string; surface: (number | null)[]; trous: number }>;
}

export interface DonneesNeige {
  /** Premier jour (ISO) : jour 0. */
  debut: string;
  nbJours: number;
  octetsParJour: number;
  /** Mailles : coordonnées Lambert II étendu (hm). */
  x: Int32Array;
  y: Int32Array;
  lat: Float32Array;
  lon: Float32Array;
  /** Bits de neige, jour après jour. */
  bits: Uint8Array;
  /** Même format : vraies chutes de neige sans 1 cm au sol. Elles datent la dernière neige, sans compter dans la surface enneigée. */
  chutes: Uint8Array;
  /** Surface enneigée de chaque jour (km²), NaN si le jour manque. */
  surface: Float32Array;
  maj: string;
}

async function degonfler(r: Response): Promise<Uint8Array> {
  const flux = r.body!.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(flux).arrayBuffer());
}

/** Charge tout (environ 3 Mo compressés), en signalant la progression de 0 à 1. */
export async function chargerNeige(progres?: (p: number) => void): Promise<DonneesNeige> {
  const [index, grille] = await Promise.all([
    fetch(`${URL_NEIGE}index.json`, { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw new Error('Données de neige indisponibles.');
      return r.json() as Promise<IndexNeige>;
    }),
    fetch(`${URL_NEIGE}grille.json`).then((r) => r.json() as Promise<{ points: [number, number, number, number][] }>),
  ]);
  const annees = Object.keys(index.annees).map(Number).sort((a, b) => a - b);
  const nbJours = annees.reduce((s, a) => s + index.annees[a].jours, 0);
  const o = index.octets_par_jour;
  const bits = new Uint8Array(nbJours * o);
  const chutes = new Uint8Array(nbJours * o);
  const surface = new Float32Array(nbJours);
  let fait = 0;
  let pos = 0;
  const morceaux = await Promise.all(
    annees.map(async (a) => {
      const [b, c] = await Promise.all(
        ['neige', 'chute'].map(async (nom) => {
          const r = await fetch(`${URL_NEIGE}${nom}-${a}.bin.gz?v=${encodeURIComponent(index.annees[a].fin)}`);
          if (!r.ok) throw new Error(`Année ${a} indisponible.`);
          return degonfler(r);
        }),
      );
      progres?.(++fait / annees.length);
      return [b, c];
    }),
  );
  annees.forEach((a, k) => {
    bits.set(morceaux[k][0].subarray(0, index.annees[a].jours * o), pos * o);
    chutes.set(morceaux[k][1].subarray(0, index.annees[a].jours * o), pos * o);
    index.annees[a].surface.forEach((s, i) => (surface[pos + i] = s ?? NaN));
    pos += index.annees[a].jours;
  });
  const n = grille.points.length;
  const x = new Int32Array(n);
  const y = new Int32Array(n);
  const lat = new Float32Array(n);
  const lon = new Float32Array(n);
  grille.points.forEach((p, i) => {
    x[i] = p[0];
    y[i] = p[1];
    lat[i] = p[2];
    lon[i] = p[3];
  });
  return { debut: `${annees[0]}-01-01`, nbJours, octetsParJour: o, x, y, lat, lon, bits, chutes, surface, maj: index.maj };
}

export const neigeLe = (d: DonneesNeige, jour: number, i: number) => (d.bits[jour * d.octetsParJour + (i >> 3)] >> (i & 7)) & 1;

/** Date ISO du jour n (jour 0 = d.debut). */
export function dateDuJour(d: DonneesNeige, n: number): Date {
  const t = Date.parse(`${d.debut}T12:00:00Z`) + n * 86_400_000;
  return new Date(t);
}
export function jourDeLaDate(d: DonneesNeige, iso: string): number {
  return Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${d.debut}T12:00:00Z`)) / 86_400_000);
}

/**
 * Dernier jour de neige de chaque maille, au jour `n` compris : -Infinity (−1e9) si aucune neige dans les dix ans précédents.
 * `etat` est réutilisé : avancer d'un jour ne coûte qu'une passe.
 */
export function derniereNeige(d: DonneesNeige, n: number, etat?: { jour: number; dernier: Int32Array }) {
  const nb = d.x.length;
  if (etat && n >= etat.jour && n - etat.jour < 400) {
    for (let j = etat.jour + 1; j <= n; j++) marquer(d, j, etat.dernier, nb);
    etat.jour = n;
    return etat;
  }
  const dernier = new Int32Array(nb).fill(-1e9);
  for (let j = Math.max(0, n - DIX_ANS - 1); j <= n; j++) marquer(d, j, dernier, nb);
  return { jour: n, dernier };
}
function marquer(d: DonneesNeige, j: number, dernier: Int32Array, nb: number) {
  const base = j * d.octetsParJour;
  for (let k = 0; k < d.octetsParJour; k++) {
    const v = d.bits[base + k] | d.chutes[base + k];
    if (!v) continue;
    for (let b = 0; b < 8; b++) if ((v >> b) & 1) {
      const i = (k << 3) | b;
      if (i < nb) dernier[i] = j;
    }
  }
}

/** Moyenne de la surface enneigée de chaque hiver météorologique élargi (1er septembre → 31 août), par année de début. */
export function moyennesHivers(d: DonneesNeige): { debut: number; fin: number; moyenne: number; annee: number }[] {
  const res: { debut: number; fin: number; moyenne: number; annee: number }[] = [];
  const a0 = dateDuJour(d, 0).getUTCFullYear();
  const a1 = dateDuJour(d, d.nbJours - 1).getUTCFullYear();
  for (let a = a0; a <= a1; a++) {
    const debut = Math.max(0, jourDeLaDate(d, `${a}-09-01`));
    const fin = Math.min(d.nbJours - 1, jourDeLaDate(d, `${a + 1}-08-31`));
    if (fin - debut < 30 || jourDeLaDate(d, `${a}-09-01`) < 0) continue;
    let s = 0;
    let c = 0;
    for (let j = debut; j <= fin; j++) if (!Number.isNaN(d.surface[j])) (s += d.surface[j]), c++;
    if (c) res.push({ debut, fin, moyenne: s / c, annee: a });
  }
  return res;
}

/* ── Projection Lambert II étendu (NTF, méridien de Paris), pour poser les contours sur la grille Safran. ──
 * Formules EPSG (Lambert conique conforme 1SP), ellipsoïde Clarke 1880 IGN. L'écart de datum NTF/WGS84 (environ 100 m) est sans effet
 * à l'échelle de mailles de 8 km. Résultat en hectomètres, comme LAMBX et LAMBY. */
const A = 6378249.2;
const E = 0.08248325676;
const PHI0 = (52 * Math.PI) / 200; // 52 grades
const LAMBDA0 = (2.33722917 * Math.PI) / 180; // Paris
const K0 = 0.99987742;
const X0 = 600_000;
const Y0 = 2_200_000;
const tIso = (phi: number) => Math.tan(Math.PI / 4 - phi / 2) / ((1 - E * Math.sin(phi)) / (1 + E * Math.sin(phi))) ** (E / 2);
const N = Math.sin(PHI0);
const M0 = Math.cos(PHI0) / Math.sqrt(1 - E * E * Math.sin(PHI0) ** 2);
const F = M0 / (N * tIso(PHI0) ** N);
const R0 = A * F * tIso(PHI0) ** N * K0;
export function versLambert2e(lon: number, lat: number): [number, number] {
  const phi = (lat * Math.PI) / 180;
  const r = A * F * tIso(phi) ** N * K0;
  const theta = N * ((lon * Math.PI) / 180 - LAMBDA0);
  return [(X0 + r * Math.sin(theta)) / 100, (Y0 + R0 - r * Math.cos(theta)) / 100];
}

/** Inverse de versLambert2e : longitude et latitude d'un point de la grille (hm). */
export function depuisLambert2e(x: number, y: number): [number, number] {
  const dx = x * 100 - X0;
  const dy = Y0 + R0 - y * 100;
  const t = (Math.hypot(dx, dy) / (A * F * K0)) ** (1 / N);
  let phi = Math.PI / 2 - 2 * Math.atan(t);
  for (let k = 0; k < 5; k++) phi = Math.PI / 2 - 2 * Math.atan(t * ((1 - E * Math.sin(phi)) / (1 + E * Math.sin(phi))) ** (E / 2));
  return [((LAMBDA0 + Math.atan2(dx, dy) / N) * 180) / Math.PI, (phi * 180) / Math.PI];
}
