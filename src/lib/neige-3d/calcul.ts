import type { PointsNeige } from '@/lib/carte-meteo/sources';
import { FONTE, fractionNeige, GRADIENT } from './physique';

/**
 * Neige en 3D : épaisseur de neige sur une grille (est-ouest, nord-sud, altitude) qui couvre un secteur, heure par heure.
 * Départ : neige au sol de la chaîne SIM de Météo-France (mailles de 8 km), portée aux autres altitudes et corrigée par les stations ; puis
 * neige fraîche du modèle (1 mm d'eau = 1 cm) et fonte au-dessus de 0 °C.
 */
export interface CadreRelief { x: number; y: number; z: number; l: number; h: number; min: number; max: number }
export interface StationNeige { nom: string; lat: number; lon: number; alt: number; cm: number; heure: string }
export interface NeigeAuSol {
  /** Jour de l'analyse SIM (AAAA-MM-JJ). */
  jour: string;
  /** [latitude, longitude, altitude (m), neige (cm)] */
  mailles: [number, number, number, number][];
  stations: StationNeige[];
}

export function pixelMonde(lat: number, lon: number, z: number): { x: number; y: number } {
  const monde = 256 * 2 ** z;
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * monde, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * monde };
}
const latDe = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / (256 * 2 ** z)))) * 180) / Math.PI;
const lonDe = (x: number, z: number) => (x / (256 * 2 ** z)) * 360 - 180;

/** Altitudes (m, mer = −1) d'un fichier .bin déjà décompressé : écarts à la pente voisine, octets bas puis octets hauts. */
export function decoderRelief(o: Uint8Array, l: number, h: number): Int16Array {
  const m = new Int16Array(l * h);
  if (o.length !== m.length * 2) throw new Error('Relief illisible.');
  for (let j = 0, i = 0; j < h; j++)
    for (let k = 0; k < l; k++, i++) {
      const zz = o[i] | (o[m.length + i] << 8);
      const gauche = k ? m[i - 1] : 0;
      const haut = j ? m[i - l] : 0;
      m[i] = ((zz >> 1) ^ -(zz & 1)) + (k && j ? gauche + haut - m[i - l - 1] : gauche || haut);
    }
  return m;
}

export const NX = 40;
export const NY = 34;
export const NZ = 32;
export const ALT_MAX = 3200;
const altitudeDe = (k: number) => (k / (NZ - 1)) * ALT_MAX;

/** Distances (km) dans un petit pays : un degré de longitude ≈ 81,8 km à 42,8° N. */
const km2 = (la: number, lo: number, lb: number, mo: number) => ((la - lb) * 111.2) ** 2 + ((lo - mo) * 81.8) ** 2;
const noyau = (dz: number, echelle: number) => 1 / (1 + (dz / echelle) ** 2) ** 2;
/** Neige d'une maille portée à une autre altitude : 100 % de plus tous les 600 m, mais jamais plus d'une fois et demie (les hauts sommets sont ventés). */
const porter = (cm: number, dz: number) => cm * Math.max(0, Math.min(1.5, 1 + dz / 600));

/** Neige au sol (cm) d'après SIM seul, à une position et une altitude. */
function neigeSim(sol: NeigeAuSol, poids: number[], z: number): number {
  let s = 0;
  let w = 0;
  sol.mailles.forEach(([, , alt, cm], i) => {
    if (!poids[i]) return;
    const p = poids[i] * noyau(z - alt, 300);
    s += p * porter(cm, z - alt);
    w += p;
  });
  return w ? s / w : 0;
}
const poidsMailles = (sol: NeigeAuSol, lat: number, lon: number) =>
  sol.mailles.map((m) => {
    const d = km2(lat, lon, m[0], m[1]);
    const p = Math.exp(-d / (2 * 81)) + 0.02 * Math.exp(-d / (2 * 729));
    return p < 1e-6 ? 0 : p;
  });

/** Neige au sol (cm) à une position, pour chaque altitude demandée : SIM, corrigée par les stations proches. */
export function neigeAuSolEn(sol: NeigeAuSol, corrections: { lat: number; lon: number; alt: number; rapport: number }[], lat: number, lon: number, altitudes: number[]): number[] {
  const poids = poidsMailles(sol, lat, lon);
  const proches = corrections.map((c) => Math.exp(-km2(lat, lon, c.lat, c.lon) / (2 * 225)));
  return altitudes.map((z) => {
    let s = 0.3;
    let w = 0.3;
    corrections.forEach((c, i) => {
      const p = proches[i] * noyau(z - c.alt, 500);
      s += p * c.rapport;
      w += p;
    });
    return (neigeSim(sol, poids, z) * s) / w;
  });
}
/** Écart entre chaque station et SIM à son altitude : rapport borné, amorti quand il y a peu de neige. */
export const correctionsStations = (sol: NeigeAuSol) =>
  sol.stations.map((s) => ({ lat: s.lat, lon: s.lon, alt: s.alt, rapport: Math.max(0.25, Math.min(4, (s.cm + 3) / (neigeSim(sol, poidsMailles(sol, s.lat, s.lon), s.alt) + 3))) }));

export interface ChampNeige {
  /** Instants (ms), du présent à la fin de la prévision. */
  t: number[];
  /** Épaisseur (cm) à chaque instant : NX × NY × NZ valeurs, est-ouest d'abord, puis nord-sud, puis altitude. */
  neige: Float32Array[];
  /** Précipitations (mm par heure) et température ramenée au niveau de la mer (°C), NX × NY valeurs par instant. */
  pluie: Float32Array[];
  t0: Float32Array[];
}

/** Poids des points du modèle pour chaque colonne de la grille. */
function poidsPoints(d: PointsNeige, cadre: CadreRelief) {
  const n = d.lat.length;
  // Écart médian entre un point et son plus proche voisin.
  const voisins: number[] = [];
  for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 60))) {
    let m = Infinity;
    for (let j = 0; j < n; j++) if (j !== i) m = Math.min(m, km2(d.lat[i], d.lon[i], d.lat[j], d.lon[j]));
    voisins.push(Math.sqrt(m));
  }
  voisins.sort((a, b) => a - b);
  const sigma = 0.9 * Math.max(1, voisins[voisins.length >> 1]);
  const colonnes: { i: Int32Array; w: Float32Array }[] = [];
  for (let b = 0; b < NY; b++)
    for (let a = 0; a < NX; a++) {
      const lat = latDe(cadre.y + (b / (NY - 1)) * cadre.h, cadre.z);
      const lon = lonDe(cadre.x + (a / (NX - 1)) * cadre.l, cadre.z);
      const l: [number, number][] = [];
      let total = 0;
      for (let i = 0; i < n; i++) {
        const q = km2(lat, lon, d.lat[i], d.lon[i]) / (2 * sigma * sigma);
        // Deux noyaux plus larges : pas de saut hors de la zone des points (Andorre, Espagne).
        const w = Math.exp(-q) + 1e-3 * Math.exp(-q / 9) + 1e-6 * Math.exp(-q / 200);
        total += w;
        l.push([i, w]);
      }
      const gardes = l.filter((x) => x[1] > total * 2e-4);
      const somme = gardes.reduce((s, x) => s + x[1], 0);
      colonnes.push({ i: Int32Array.from(gardes, (x) => x[0]), w: Float32Array.from(gardes, (x) => x[1] / somme) });
    }
  return colonnes;
}

/** `sol` : neige déjà au sol ; null pour la neige fraîche seule (cumul, sans fonte). */
export function calculerChamp(d: PointsNeige, cadre: CadreRelief, sol: NeigeAuSol | null, maintenant: number): ChampNeige {
  const colonnes = poidsPoints(d, cadre);
  const plan = NX * NY;
  let etat = new Float32Array(plan * NZ);
  if (sol) {
    const corrections = correctionsStations(sol);
    const altitudes = Array.from({ length: NZ }, (_, k) => altitudeDe(k));
    for (let b = 0; b < NY; b++)
      for (let a = 0; a < NX; a++) {
        const v = neigeAuSolEn(sol, corrections, latDe(cadre.y + (b / (NY - 1)) * cadre.h, cadre.z), lonDe(cadre.x + (a / (NX - 1)) * cadre.l, cadre.z), altitudes);
        v.forEach((x, k) => (etat[k * plan + b * NX + a] = x));
      }
  }
  const temps = d.t.map((x) => Date.parse(x));
  let debut = temps.findIndex((x) => x > maintenant);
  if (debut < 0) debut = temps.length;
  const champ: ChampNeige = { t: [Math.min(maintenant, temps[temps.length - 1] ?? maintenant)], neige: [etat], pluie: [], t0: [] };
  for (let s = debut; s < temps.length; s++) {
    const heures = (temps[s] - (champ.t[champ.t.length - 1] ?? maintenant)) / 3_600_000;
    const pas = s ? (temps[s] - temps[s - 1]) / 3_600_000 : 1;
    const pluie = new Float32Array(plan);
    const t0 = new Float32Array(plan);
    const suite = new Float32Array(etat);
    for (let c = 0; c < plan; c++) {
      const { i, w } = colonnes[c];
      let p = 0;
      let t = 0;
      let wt = 0;
      for (let q = 0; q < i.length; q++) {
        p += w[q] * (d.p[i[q]][s] ?? 0);
        const tc = d.tc[i[q]][s];
        if (tc != null) {
          t += w[q] * (tc + GRADIENT * d.alt[i[q]]);
          wt += w[q];
        }
      }
      pluie[c] = p / pas;
      t0[c] = wt ? t / wt : 10;
      for (let k = 0; k < NZ; k++) {
        const ici = t0[c] - GRADIENT * altitudeDe(k);
        const o = k * plan + c;
        suite[o] = suite[o] + pluie[c] * heures * fractionNeige(ici);
        if (sol) suite[o] = Math.max(0, suite[o] - FONTE * Math.max(0, ici) * heures);
      }
    }
    champ.t.push(temps[s]);
    champ.neige.push(suite);
    champ.pluie.push(pluie);
    champ.t0.push(t0);
    etat = suite;
  }
  // Même longueur partout : l'instant de départ prend le temps de la première heure.
  champ.pluie.unshift(champ.pluie[0] ?? new Float32Array(plan));
  champ.t0.unshift(champ.t0[0] ?? new Float32Array(plan).fill(10));
  return champ;
}

/** Épaisseur entre deux instants : `rang` peut être fractionnaire. */
export function neigeAu(champ: ChampNeige, rang: number, sortie: Float32Array = new Float32Array(NX * NY * NZ)): Float32Array {
  const r = Math.max(0, Math.min(champ.t.length - 1, rang));
  const a = champ.neige[Math.floor(r)];
  const b = champ.neige[Math.ceil(r)];
  const f = r - Math.floor(r);
  for (let i = 0; i < sortie.length; i++) sortie[i] = a[i] + (b[i] - a[i]) * f;
  return sortie;
}
/** Lecture d'une grille à une position (u, v de 0 à 1 dans le secteur) ; `alt` : null pour une grille sans altitude. */
export function lire(g: Float32Array, u: number, v: number, alt: number | null): number {
  const axe = (x: number, n: number) => {
    const p = Math.max(0, Math.min(n - 1, x * (n - 1)));
    const i = Math.min(n - 2, Math.floor(p));
    return [i, p - i] as const;
  };
  const [a, fa] = axe(u, NX);
  const [b, fb] = axe(v, NY);
  const plan = (o: number) => {
    const q = o + b * NX + a;
    return (g[q] * (1 - fa) + g[q + 1] * fa) * (1 - fb) + (g[q + NX] * (1 - fa) + g[q + NX + 1] * fa) * fb;
  };
  if (alt == null) return plan(0);
  const [k, fk] = axe(alt / ALT_MAX, NZ);
  return plan(k * NX * NY) * (1 - fk) + plan((k + 1) * NX * NY) * fk;
}
/** Position d'un lieu dans le secteur (0 à 1). */
export function placeDans(cadre: CadreRelief, lat: number, lon: number): { u: number; v: number } {
  const p = pixelMonde(lat, lon, cadre.z);
  return { u: (p.x - cadre.x) / cadre.l, v: (p.y - cadre.y) / cadre.h };
}
/** « 10 à 40 cm » du bas au haut des pistes, ou une seule valeur. */
export function ecrireNeige(n: { bas: number; haut: number | null }): string {
  const [b, h] = [arrondirNeige(n.bas), arrondirNeige(n.haut ?? n.bas)];
  return b === h ? `${b} cm` : `${b} à ${h} cm`;
}
/** Une estimation s'écrit sans fausse précision : au cm près jusqu'à 10, puis de 5 en 5. */
export const arrondirNeige = (cm: number) => (cm < 0.5 ? 0 : cm < 10 ? Math.round(cm) : Math.round(cm / 5) * 5);
