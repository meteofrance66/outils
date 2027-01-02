/**
 * « Lever et coucher du soleil » : l'heure du lever et du coucher dans les villes de la zone, la durée du jour et ce qu'elle a gagné
 * (ou perdu) depuis le dernier solstice, le matin et le soir. Astronomy Engine (MIT), horizon plat, au niveau de la mer.
 */
import * as A from 'astronomy-engine';
import type { CasesClimat } from './fiche-climat';

export interface VilleSoleil {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
}

export interface SoleilVille extends VilleSoleil {
  /** Minutes depuis minuit (heure de Paris). */
  lever: number;
  coucher: number;
  /** Durée du jour (minutes). */
  duree: number;
  /** Écart au jour du solstice (minutes ; positif : plus tôt le matin, plus tard le soir, plus long). */
  gainMatin: number;
  gainSoir: number;
  gain: number;
  /** Écart de durée avec la veille (minutes, décimales). */
  parJour: number;
}

export interface BilanSoleil {
  jour: string;
  /** « vendredi 1er janvier ». */
  date: string;
  /** Dernier solstice : AAAA-MM-JJ, et « 21 décembre ». */
  solstice: string;
  dateSolstice: string;
  hiver: boolean;
  lieu: string;
  villes: SoleilVille[];
}

const JOURS = 'dimanche lundi mardi mercredi jeudi vendredi samedi'.split(' ');
const MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ');
export function dateSoleil(j: string, avecJour = true): string {
  const d = new Date(`${j}T12:00:00Z`);
  const n = d.getUTCDate();
  return `${avecJour ? `${JOURS[d.getUTCDay()]} ` : ''}${n === 1 ? '1er' : n} ${MOIS[d.getUTCMonth()]}`;
}

const FORMAT = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
/** Jour (AAAA-MM-JJ) et minutes depuis minuit, heure de Paris. */
export function paris(d: Date): { jour: string; min: number } {
  const p = Object.fromEntries(FORMAT.formatToParts(d).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) + Number(p.second) / 60 };
}

/** Lever (+1) ou coucher (−1) du soleil, en minutes depuis minuit à Paris ; null sans lever ni coucher ce jour-là. */
export function instant(v: Pick<VilleSoleil, 'lat' | 'lon'>, jour: string, sens: 1 | -1): number | null {
  const t = A.SearchRiseSet(A.Body.Sun, new A.Observer(v.lat, v.lon, 0), sens, new Date(Date.parse(`${jour}T00:00:00Z`) - 3 * 3_600_000), 1.2);
  if (!t) return null;
  const p = paris(t.date);
  return p.jour === jour ? p.min : null;
}
const ajoute = (jour: string, n: number) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Le dernier solstice avant le jour (ou ce jour-là). */
export function dernierSolstice(jour: string): { jour: string; hiver: boolean } {
  const an = Number(jour.slice(0, 4));
  const candidats = [an - 1, an].flatMap((a) => {
    const s = A.Seasons(a);
    return [{ jour: paris(s.jun_solstice.date).jour, hiver: false }, { jour: paris(s.dec_solstice.date).jour, hiver: true }];
  });
  return candidats.filter((c) => c.jour <= jour).pop()!;
}

export function calculerSoleil(villes: VilleSoleil[], jour: string, lieu: string): BilanSoleil | null {
  const s = dernierSolstice(jour);
  const l = villes.flatMap((v): SoleilVille[] => {
    const lever = instant(v, jour, 1);
    const coucher = instant(v, jour, -1);
    const l0 = instant(v, s.jour, 1);
    const c0 = instant(v, s.jour, -1);
    const lv = instant(v, ajoute(jour, -1), 1);
    const cv = instant(v, ajoute(jour, -1), -1);
    if (lever == null || coucher == null || l0 == null || c0 == null || lv == null || cv == null) return [];
    const gainMatin = Math.round(l0 - lever);
    const gainSoir = Math.round(coucher - c0);
    return [{ ...v, lever, coucher, duree: coucher - lever, gainMatin, gainSoir, gain: Math.round(coucher - lever - (c0 - l0)), parJour: coucher - lever - (cv - lv) }];
  });
  if (!l.length) return null;
  return { jour, date: dateSoleil(jour), solstice: s.jour, dateSolstice: dateSoleil(s.jour, false), hiver: s.hiver, lieu, villes: l.sort((a, b) => a.lon - b.lon) };
}

/** « 8h13 » (arrondi à la minute). */
export function heureSoleil(min: number): string {
  const m = Math.round(min);
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
}
/** « 8h29 » de jour. */
export const dureeSoleil = (min: number) => heureSoleil(min);
/** « +18 min », « −4 min », « 1h02 ». */
export function ecartMin(m: number): string {
  const a = Math.abs(Math.round(m));
  const s = m > 0 ? '+' : m < 0 ? '−' : '';
  return a >= 60 ? `${s}${Math.floor(a / 60)}h${String(a % 60).padStart(2, '0')}` : `${s}${a} min`;
}

/** Ville de référence : la première de la liste d'origine (Paris pour la France). */
export const reference = (b: BilanSoleil, nom?: string) => b.villes.find((v) => v.nom === nom) ?? b.villes[0];

export function titreSoleil(b: BilanSoleil, ref: SoleilVille): string {
  if (Math.abs(ref.gain) < 2) return b.hiver ? 'Les jours vont rallonger' : 'Les jours vont raccourcir';
  return b.hiver ? `Les jours rallongent : ${ecartMin(ref.gain)} depuis le ${b.dateSolstice}` : `Les jours raccourcissent : ${ecartMin(ref.gain)} depuis le ${b.dateSolstice}`;
}
export function sousSoleil(b: BilanSoleil): string {
  return `Lever et coucher du soleil ${b.lieu}, ${b.date}`;
}
export function sourceSoleil(): string {
  return 'Calcul Astronomy Engine, heure de Paris, horizon dégagé au niveau de la mer (réfraction comprise).';
}

export function casesSoleil(b: BilanSoleil, ref: SoleilVille): CasesClimat {
  const tot = b.villes.reduce((a, v) => (v.coucher < a.coucher ? v : a));
  const tard = b.villes.reduce((a, v) => (v.coucher > a.coucher ? v : a));
  const annee: CasesClimat['annee'] = [
    { nom: `${ref.nom} : le jour`, valeur: dureeSoleil(ref.duree), detail: `${heureSoleil(ref.lever)} → ${heureSoleil(ref.coucher)}`, ton: 'soleil' },
    { nom: `Depuis le ${b.dateSolstice}`, valeur: ecartMin(ref.gain), detail: `${ecartMin(ref.gainSoir)} le soir, ${ecartMin(ref.gainMatin)} le matin`, ton: 'chaleur' },
  ];
  if (b.villes.length > 1 && tard.nom !== tot.nom) annee.push({ nom: 'Coucher le plus tardif', valeur: tard.nom, detail: `${heureSoleil(tard.coucher)}, ${Math.round(tard.coucher - tot.coucher)} min après ${tot.nom}`, ton: 'temperature' });
  return { annee, jours: [], records: [] };
}

export function texteSoleil(b: BilanSoleil, ref: SoleilVille): string {
  const lignes = b.villes.map((v) => `☀️ ${v.nom} : lever ${heureSoleil(v.lever)}, coucher ${heureSoleil(v.coucher)} (${dureeSoleil(v.duree)} de jour)`);
  const matin = ref.gainMatin < 0 ? `mais le soleil se lève encore ${Math.abs(ref.gainMatin)} min plus tard le matin` : `et ${Math.abs(ref.gainMatin)} min le matin`;
  const l = [`🌅 ${titreSoleil(b, ref)}`, '', `${b.date[0].toUpperCase()}${b.date.slice(1)} :`, ...lignes, ''];
  if (b.hiver && ref.gain > 0) l.push(`À ${ref.nom}, depuis le ${b.dateSolstice}, on a gagné ${Math.abs(ref.gainSoir)} min le soir, ${matin}.`, `Et ça continue : ${ref.parJour.toFixed(1).replace('.', ',')} minute${ref.parJour >= 2 ? 's' : ''} de jour en plus chaque jour en ce moment.`);
  else if (!b.hiver && ref.gain < 0) l.push(`À ${ref.nom}, depuis le ${b.dateSolstice}, le jour a perdu ${Math.abs(ref.gain)} minutes.`);
  return l.join('\n');
}
