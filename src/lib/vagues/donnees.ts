/** Vagues de chaleur et de froid par maille SIM2 (scripts/vagues-sim2), calculées sur VPS3.1. */
export const BASE_VAGUES = process.env.NEXT_PUBLIC_BASE_VAGUES ?? 'https://data.alertes-meteo.com/vagues-sim2/';

export interface Vague {
  froid: boolean;
  /** Premier jour (depuis le 1er janvier 1958) et durée. */
  jour: number;
  duree: number;
  /** Température moyenne du jour le plus chaud (ou le plus froid), en °C. */
  extreme: number;
  /** Somme des écarts au seuil de début, en °C·jours. */
  severite: number;
}
export interface Seuils {
  fin: number;
  debut: number;
  pic: number;
}
export interface VaguesDuLieu {
  chaud: Seuils;
  froid: Seuils;
  vagues: Vague[];
}
export interface IndexVagues {
  maj: string;
  debut: string;
  fin: string;
  /** [Lambert x, y, latitude, longitude] de chaque maille. */
  points: number[][];
}

const JOUR = 86_400_000;
const ORIGINE = Date.UTC(1958, 0, 1, 12);
export const dateDe = (n: number) => new Date(ORIGINE + n * JOUR);
export const jourDe = (iso: string) => Math.round((Date.parse(`${iso}T12:00:00Z`) - ORIGINE) / JOUR);
export const premierJanvier = (annee: number) => Math.round((Date.UTC(annee, 0, 1, 12) - ORIGINE) / JOUR);

async function lire<T>(chemin: string): Promise<T> {
  const r = await fetch(BASE_VAGUES + chemin).catch(() => null);
  if (!r?.ok) throw new Error('Données des vagues indisponibles pour le moment.');
  return r.json() as Promise<T>;
}

export async function chargerIndex(): Promise<IndexVagues> {
  const [index, grille] = await Promise.all([lire<Omit<IndexVagues, 'points'>>('index.json'), lire<{ points: number[][] }>('grille.json')]);
  return { ...index, points: grille.points };
}

/** Maille la plus proche d'un lieu, et sa distance (km). */
export function mailleProche(points: number[][], lat: number, lon: number): { maille: number; km: number } {
  const c = Math.cos((lat * Math.PI) / 180);
  let maille = 0;
  let mini = Infinity;
  points.forEach((p, i) => {
    const d = (p[2] - lat) ** 2 + ((p[3] - lon) * c) ** 2;
    if (d < mini) [mini, maille] = [d, i];
  });
  return { maille, km: Math.sqrt(mini) * 111.2 };
}

export async function chargerVagues(maille: number): Promise<VaguesDuLieu> {
  const x = await lire<{ c: number[]; f: number[]; v: number[][] }>(`m/${maille}.json`);
  const seuils = (s: number[]) => ({ fin: s[0] / 10, debut: s[1] / 10, pic: s[2] / 10 });
  return { chaud: seuils(x.c), froid: seuils(x.f), vagues: x.v.map((v) => ({ froid: v[0] === 1, jour: v[1], duree: v[2], extreme: v[3] / 10, severite: v[4] / 10 })) };
}

/** « à Perpignan », « au Mans », « aux Angles ». */
export const aVille = (nom: string) => (/^Le /.test(nom) ? `au ${nom.slice(3)}` : /^Les /.test(nom) ? `aux ${nom.slice(4)}` : `à ${nom}`);

export const nombre = (v: number, decimales = 1) => v.toFixed(decimales).replace('.', ',').replace('-', '−');

/** « du 17 au 28 juin 2026 », « du 10 janvier au 6 février 1963 », « du 28 décembre 1996 au 9 janvier 1997 ». */
export function periode(v: Vague): string {
  const [a, b] = [dateDe(v.jour), dateDe(v.jour + v.duree - 1)];
  const memeAn = a.getUTCFullYear() === b.getUTCFullYear();
  const memeMois = memeAn && a.getUTCMonth() === b.getUTCMonth();
  const f = (d: Date, mois: boolean, an: boolean) =>
    [d.getUTCDate() === 1 ? '1er' : d.getUTCDate(), mois && new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', month: 'long' }).format(d), an && d.getUTCFullYear()].filter(Boolean).join(' ');
  return `du ${f(a, !memeMois, !memeAn)} au ${f(b, true, true)}`;
}

export const plusSeveres = (vagues: Vague[], froid: boolean, n: number) => vagues.filter((v) => v.froid === froid).sort((a, b) => b.severite - a.severite).slice(0, n);
