import { parisOffset, sunTimes } from '@/lib/tools/defs/lever-coucher-soleil';

/** Position du soleil et longueur des ombres (équations du NOAA, d'après Jean Meeus), à quelques centièmes de degré près. */
const R = Math.PI / 180;

export interface Astre {
  /** Déclinaison (radians). */
  decl: number;
  /** Longitude (degrés est) où le soleil est au plus haut. */
  lonMidi: number;
}
export function soleilA(ms: number): Astre {
  const T = (ms / 86_400_000 + 2_440_587.5 - 2_451_545) / 36_525;
  const L0 = (280.46646 + T * (36000.76983 + 0.0003032 * T)) * R;
  const M = (357.52911 + T * (35999.05029 - 0.0001537 * T)) * R;
  const e = 0.016708634 - T * 0.000042037;
  const C = Math.sin(M) * (1.914602 - T * 0.004817) + Math.sin(2 * M) * 0.019993 + Math.sin(3 * M) * 0.000289;
  const omega = (125.04 - 1934.136 * T) * R;
  const lambda = L0 + (C - 0.00569 - 0.00478 * Math.sin(omega)) * R;
  const eps = (23.439291 - 0.0130042 * T + 0.00256 * Math.cos(omega)) * R;
  const y = Math.tan(eps / 2) ** 2;
  // Équation du temps, en minutes.
  const eot = (4 / R) * (y * Math.sin(2 * L0) - 2 * e * Math.sin(M) + 4 * e * y * Math.sin(M) * Math.cos(2 * L0) - 0.5 * y * y * Math.sin(4 * L0) - 1.25 * e * e * Math.sin(2 * M));
  const minutes = (ms % 86_400_000) / 60_000;
  return { decl: Math.asin(Math.sin(eps) * Math.sin(lambda)), lonMidi: (720 - minutes - eot) / 4 };
}
/** Hauteur du soleil et azimut (degrés, 0 = nord, 90 = est). */
export function hauteurSoleil(a: Astre, lat: number, lon: number): { hauteur: number; azimut: number } {
  const h = (lon - a.lonMidi) * R;
  const f = lat * R;
  const s = Math.sin(f) * Math.sin(a.decl) + Math.cos(f) * Math.cos(a.decl) * Math.cos(h);
  const az = Math.atan2(-Math.cos(a.decl) * Math.sin(h), Math.sin(a.decl) * Math.cos(f) - Math.cos(a.decl) * Math.sin(f) * Math.cos(h));
  return { hauteur: Math.asin(Math.max(-1, Math.min(1, s))) / R, azimut: (az / R + 360) % 360 };
}
/** Longueur de l'ombre (m) d'une personne de `taille` mètres ; null quand le soleil est couché. */
export const ombre = (hauteur: number, taille: number): number | null => (hauteur <= 0 ? null : taille / Math.tan(hauteur * R));
export const ecrireOmbre = (m: number | null) => (m == null ? 'nuit' : m > 50 ? '+ de 50 m' : `${m.toFixed(1).replace('.', ',')} m`);

/** Instant (ms) d'un jour (AAAA-MM-JJ) à `minutes` après minuit, heure de Paris. */
export function instantParis(jour: string, minutes: number): number {
  const [a, m, j] = jour.split('-').map(Number);
  return Date.UTC(a, m - 1, j) + (minutes - 60 * parisOffset(a, m, j)) * 60_000;
}
export interface JourneeSoleil {
  /** Minutes après minuit, heure de Paris ; null pendant la nuit ou le jour polaires. */
  lever: number | null;
  coucher: number | null;
  midi: number;
  polaire: 'jour' | 'nuit' | null;
}
export function journeeSoleil(jour: string, lat: number, lon: number): JourneeSoleil {
  const [a, m, j] = jour.split('-').map(Number);
  const d = 60 * parisOffset(a, m, j);
  const s = sunTimes(a, m, j, lat, lon);
  return { lever: s.sunrise == null ? null : s.sunrise + d, coucher: s.sunset == null ? null : s.sunset + d, midi: s.noon + d, polaire: s.polar ?? null };
}
export const ecrireHeure = (minutes: number) => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};
/** Équinoxes et solstices de l'année (jour, heure de Paris) : déclinaison nulle ou extrême. */
export function saisons(annee: number): { nom: string; jour: string }[] {
  const chercher = (mois: number, f: (d: number) => number) => {
    let mieux = { v: Infinity, t: 0 };
    for (let h = 0; h < 24 * 14; h++) {
      const t = Date.UTC(annee, mois, 15, h);
      const v = f(soleilA(t).decl);
      if (v < mieux.v) mieux = { v, t };
    }
    return new Date(mieux.t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  };
  return [
    { nom: 'Équinoxe de printemps', jour: chercher(2, Math.abs) },
    { nom: 'Solstice d’été', jour: chercher(5, (d) => -d) },
    { nom: 'Équinoxe d’automne', jour: chercher(8, Math.abs) },
    { nom: 'Solstice d’hiver', jour: chercher(11, (d) => d) },
  ];
}
