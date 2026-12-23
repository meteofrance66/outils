import type { ReleveTemperature } from './obs-temperature';
import { DEPARTEMENTS_FR } from './departements-fr';
import { aLieu, type Propositions } from './affiche-textes';
import { nomPropre } from './noms-stations';

/** Affiche « Pluie totale » (Actu) : période, titres. Partagé par le serveur et l'affiche. */
export interface CumulPluie {
  /** Premier et dernier jours additionnés (AAAA-MM-JJ). */
  du: string;
  au: string;
  /** Jours disponibles. */
  min: string;
  max: string;
}
const JOUR = 86_400_000;
const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const joursEntre = (a: string, b: string) => Math.round((ms(b) - ms(a)) / JOUR);
export const ajouterJours = (iso: string, n: number) => new Date(ms(iso) + n * JOUR).toISOString().slice(0, 10);

export const DUREES_PLUIE: { id: string; nom: string }[] = [
  { id: '7j', nom: '7 jours' }, { id: '15j', nom: '15 jours' }, { id: '30j', nom: '30 jours' }, { id: '90j', nom: '90 jours' },
  { id: 'mois', nom: 'Ce mois-ci' }, { id: 'annee', nom: 'Depuis le 1er janvier' }, { id: '365j', nom: '365 jours' },
];

const dateValide = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(ms(d)) && new Date(ms(d)).toISOString().startsWith(d);
/** Période demandée : « 30j », « mois », « annee » ou « AAAA-MM-JJ_AAAA-MM-JJ », ramenée aux jours disponibles ; 30 jours par défaut. */
export function bornesPluie(demande: string, min: string, max: string): { du: string; au: string } {
  const dans = (d: string) => (d < min ? min : d > max ? max : d);
  const [a, b] = demande.split('_');
  if (dateValide(a ?? '') && dateValide(b ?? '')) return a <= b ? { du: dans(a), au: dans(b) } : { du: dans(b), au: dans(a) };
  if (demande === 'mois') return { du: dans(`${max.slice(0, 7)}-01`), au: max };
  if (demande === 'annee') return { du: dans(`${max.slice(0, 4)}-01-01`), au: max };
  const n = /^\d{1,3}j$/.test(demande) ? Math.max(1, parseInt(demande, 10)) : 30;
  return { du: dans(ajouterJours(max, 1 - n)), au: max };
}

const enLettres = (iso: string, annee: boolean, mois = true) =>
  new Date(ms(iso)).toLocaleDateString('fr-FR', { day: 'numeric', ...(mois ? { month: 'long' } : {}), ...(annee ? { year: 'numeric' } : {}), timeZone: 'UTC' }).replace(/^1(?= |$)/, '1er');
/** « du 1er au 22 décembre 2026 », « du 23 novembre au 22 décembre 2026 », « le 22 décembre 2026 ». */
export function periodePluie({ du, au }: Pick<CumulPluie, 'du' | 'au'>): string {
  if (du === au) return `le ${enLettres(au, true)}`;
  return `du ${enLettres(du, du.slice(0, 4) !== au.slice(0, 4), du.slice(0, 7) !== au.slice(0, 7))} au ${enLettres(au, true)}`;
}
export const nbJours = (c: Pick<CumulPluie, 'du' | 'au'>) => joursEntre(c.du, c.au) + 1;

/** Millimètres : une décimale au-dessous de 100, entier au-delà. */
export const formatMm = (v: number) => (v >= 99.95 ? String(Math.round(v)) : v.toFixed(1).replace('.', ','));
/** Échelles de couleurs (mm) : quelques jours, un mois, une saison, une année. */
const ECHELLES: { jusqua: number; seuils: number[] }[] = [
  { jusqua: 40, seuils: [1, 2, 4, 6, 8, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150] },
  { jusqua: 250, seuils: [10, 20, 30, 40, 50, 60, 70, 80, 100, 125, 150, 200, 300, 400, 600] },
  { jusqua: 600, seuils: [25, 50, 75, 100, 150, 200, 250, 300, 350, 400, 500, 600, 700, 800, 1000] },
  { jusqua: Infinity, seuils: [200, 300, 400, 500, 600, 700, 800, 900, 1000, 1200, 1400, 1600, 1800, 2000, 2500] },
];
/** Seuils des couleurs, selon les plus forts totaux de la carte (95 % des stations au-dessous). */
export function seuilsPluie(valeurs: number[]): number[] {
  const tri = [...valeurs].sort((a, b) => a - b);
  const haut = tri[Math.floor(tri.length * 0.95)] ?? 0;
  return ECHELLES.find((e) => haut <= e.jusqua)!.seuils;
}

export function propositionsPluie(c: CumulPluie, stations: ReleveTemperature[], altMax: number, lieu: string, avecDep: boolean): Propositions | null {
  const base = stations.filter((s) => (s.alt ?? 0) <= altMax).sort((a, b) => b.v - a.v);
  if (base.length < 5) return null;
  const n = nbJours(c);
  const ligne = (nom: string, s: ReleveTemperature) => {
    const dep = DEPARTEMENTS_FR[s.dep];
    return `${nom} : [${formatMm(s.v)} mm] ${aLieu(`${nomPropre(s.nom)}${avecDep && dep ? ` (${dep})` : ''}`)}`;
  };
  const sujet = `Pluie totale en ${n} jour${n > 1 ? 's' : ''}${lieu === 'en France' ? '' : ` ${lieu}`}`;
  const bas = base[base.length - 1];
  const moyenne = base.reduce((x, s) => x + s.v, 0) / base.length;
  const periode = periodePluie(c);
  const p = {
    titre: [sujet, ligne('Le plus arrosé', base[0]), ...(base[0].v >= 1 ? [ligne('Le moins arrosé', bas)] : [])].join('\n'),
    sous: `${periode.charAt(0).toUpperCase()}${periode.slice(1)}, ${formatMm(moyenne)} mm en moyenne`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'la pluie additionnée sur la période, puis les stations la plus et la moins arrosées' };
}
