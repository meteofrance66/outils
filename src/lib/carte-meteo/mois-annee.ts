import { typographieFr } from './affiche-textes';
import { ecartSigne } from './ecart-normale';
import type { CaseClimat, CasesClimat } from './fiche-climat';
import { chercheurDeMaille, pourcentSigne } from './pluie-normale';
import { saisonBilan } from './bilan-annee';
import type { Sujet } from './studio-presse';
import type { VilleRepere } from './villes-coords';

/** Affiche « L'année mois par mois » : douze petites cartes, écart à la normale de la température et de la pluie de chaque mois. */
export const NOMS_MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
export interface GroupeMois { deps: string; n: number; moyennes: number[] }
/** Écart de la zone à la normale, et place parmi les mêmes mois depuis la première année (1 = le plus haut, ou le plus bas). */
export interface EcartMois { v: number; haut: number; bas: number }
export interface MoisLu { du: string; au: string; entier: boolean; /** Carrés : dixièmes de °C, et %. */ t: number[]; p: number[]; zoneT: EcartMois; zoneP: EcartMois }
export interface FichierMois { annee: number; premiere: number; x: number[]; y: number[]; mois: MoisLu[] }

const finMois = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
/** Année racontée (en janvier et février : celle qui vient de finir) et ses mois ; le dernier s'arrête au dernier jour connu, s'il a au moins 5 jours. */
export function bornesMois(fin: string): { annee: number; mois: { du: string; au: string; entier: boolean }[] } {
  const annee = Number(fin.slice(0, 4)) - (fin.slice(5, 7) <= '02' ? 1 : 0);
  const mois = Array.from({ length: 12 }, (_, i) => {
    const bout = finMois(annee, i + 1);
    const au = bout < fin ? bout : fin;
    return { du: `${bout.slice(0, 8)}01`, au, entier: au === bout };
  }).filter((m) => m.au >= `${m.du.slice(0, 8)}05`);
  return { annee, mois };
}
const arrondi = (v: number, k: number) => Math.round(v * k) / k + 0;
export function bilanZone(gt: GroupeMois[], gp: GroupeMois[], annee: number, premiere: number): { zoneT: EcartMois; zoneP: EcartMois } {
  const lire = (g: GroupeMois[]) => {
    const n = g.reduce((s, x) => s + x.n, 0);
    const moyennes = g[0].moyennes.map((_, a) => g.reduce((s, x) => s + x.moyennes[a] * x.n, 0) / n);
    const v = moyennes[annee - premiere];
    const ref = moyennes.slice(1991 - premiere, 2021 - premiere);
    const passe = moyennes.slice(0, annee - premiere);
    return { v, normale: ref.reduce((s, x) => s + x, 0) / ref.length, haut: 1 + passe.filter((x) => x > v).length, bas: 1 + passe.filter((x) => x < v).length };
  };
  const [t, p] = [lire(gt), lire(gp)];
  return { zoneT: { v: arrondi((t.v - t.normale) / 1000, 10), haut: t.haut, bas: t.bas }, zoneP: { v: Math.round((p.v / Math.max(1, p.normale) - 1) * 100) + 0, haut: p.haut, bas: p.bas } };
}

export type VueMois = 'temperature' | 'pluie';
export const VUES_MOIS: { id: VueMois; nom: string }[] = [{ id: 'temperature', nom: 'Température (trop chaud, trop froid)' }, { id: 'pluie', nom: 'Pluie (trop sec, trop arrosé)' }];
export interface EchelleMois { nom: string; bornes: number[]; couleurs: string[]; ecrire: (v: number) => string }
export const ECHELLES_MOIS: Record<VueMois, EchelleMois> = {
  temperature: { nom: 'Température : écart à la normale', bornes: [-2, -1, 0, 1, 2, 3], couleurs: ['#1f3f9f', '#3b7dc4', '#a9cdea', '#fbd77a', '#f08a24', '#d7301f', '#7a0c2e'], ecrire: (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}°C` },
  pluie: { nom: 'Pluie : écart à la normale', bornes: [-60, -30, 0, 30, 60, 100], couleurs: ['#7a3e0c', '#c98635', '#ecd29a', '#b5dde6', '#5fb0d3', '#1f6fb8', '#123f8c'], ecrire: (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} %` },
};
export const couleurMois = (vue: VueMois, v: number) => {
  const e = ECHELLES_MOIS[vue];
  const k = e.bornes.findIndex((b) => v < b);
  return e.couleurs[k < 0 ? e.bornes.length : k];
};
export const ecrireT = (v: number) => typographieFr(`${ecartSigne(v).replace('-', '−')}°C`);
export const ecrireP = (v: number) => typographieFr(v >= 999 ? 'plus de 10 fois' : `${pourcentSigne(v)} %`);

export interface VilleMois { nom: string; dep: string; /** Par mois : °C et %. */ t: number[]; p: number[] }
export function villesMois(f: FichierMois, reperes: VilleRepere[], dans: (dep: string) => boolean): VilleMois[] {
  if (!f.x.length) return [];
  const maille = chercheurDeMaille(f);
  const l = reperes.filter((v) => dans(v[3])).flatMap(([nom, lat, lon, dep]): VilleMois[] => {
    const i = maille(lat, lon);
    return i == null ? [] : [{ nom, dep, t: f.mois.map((m) => m.t[i] / 10), p: f.mois.map((m) => m.p[i]) }];
  });
  // Perpignan toujours en tête.
  return l.sort((a, b) => Number(b.nom === 'Perpignan') - Number(a.nom === 'Perpignan'));
}

const jour = (au: string) => Number(au.slice(8));
export const nomMois = (m: { du: string }) => NOMS_MOIS[Number(m.du.slice(5, 7)) - 1];
export const estEntiere = (f: FichierMois) => f.mois.length === 12 && f.mois[11].entier;
/** Record du mois dans la zone, pour la mesure de la carte ; un mois en cours n'en a pas encore. */
export const recordMois = (m: MoisLu, vue: VueMois) => {
  const e = vue === 'pluie' ? m.zoneP : m.zoneT;
  return m.entier && (e.haut === 1 || e.bas === 1);
};
export const titreMois = (f: FichierMois, vue: VueMois, lieu: string) => {
  const v = f.mois.map((m) => (vue === 'pluie' ? m.zoneP.v : m.zoneT.v));
  const [plus, moins] = [v.filter((x) => x > 0).length, v.filter((x) => x < 0).length];
  const mot = vue === 'pluie' ? (plus > moins ? 'arrosés' : 'secs') : plus >= moins ? 'chauds' : 'froids';
  return typographieFr(`${f.annee} mois par mois ${lieu.replace(/^sur (?=l)/, 'dans ')}\n${Math.max(plus, moins)} mois sur ${v.length} plus ${mot} que la normale`);
};
export const sousMois = (f: FichierMois) => {
  const d = f.mois[f.mois.length - 1];
  return typographieFr(`Écart avec un mois normal${d.entier ? '' : `, ${nomMois(d).toLowerCase()} jusqu’au ${jour(d.au)}`}`);
};
export const sourceMois = (f: FichierMois) => {
  const d = f.mois[f.mois.length - 1];
  return typographieFr(`Source : Météo-France, carrés de 8 km. Normale : moyenne 1991-2020. Records depuis ${f.premiere}.${d.entier ? '' : ` ${nomMois(d)} : provisoire, comparé aux mêmes jours.`}`);
};

type Sens = 'chaud' | 'froid' | 'sec' | 'arrose';
const MOTS: Record<Sens, string> = { chaud: 'chaud', froid: 'froid', sec: 'sec', arrose: 'arrosé' };
const rangDe = (m: MoisLu, s: Sens) => (s === 'chaud' ? m.zoneT.haut : s === 'froid' ? m.zoneT.bas : s === 'sec' ? m.zoneP.bas : m.zoneP.haut);
const extreme = (f: FichierMois, vue: VueMois, sens: 1 | -1) => f.mois.reduce((a, b) => ((vue === 'pluie' ? b.zoneP.v - a.zoneP.v : b.zoneT.v - a.zoneT.v) * sens > 0 ? b : a));
export function casesMois(f: FichierMois): CasesClimat {
  const detail = (m: MoisLu, s: Sens) => {
    const r = rangDe(m, s);
    // Deux mois à égalité : les deux noms, et « records » s'ils le sont tous les deux.
    const valeur = (x: MoisLu) => (s === 'chaud' || s === 'froid' ? x.zoneT.v : x.zoneP.v);
    const autre = f.mois.find((x) => x !== m && valeur(x) === valeur(m));
    if (autre) return typographieFr(`${nomMois(m)} et ${nomMois(autre).toLowerCase()}${[m, autre].every((x) => x.entier && rangDe(x, s) === 1) ? ', records' : ''}`);
    return typographieFr(`${nomMois(m)}${m.entier ? '' : ` (au ${jour(m.au)})`}${r === 1 && m.entier ? `, record depuis ${f.premiere}` : r <= 10 && m.entier ? `, ${r}e depuis ${f.premiere}` : ''}`);
  };
  const [tMax, tMin, pMin, pMax] = [extreme(f, 'temperature', 1), extreme(f, 'temperature', -1), extreme(f, 'pluie', -1), extreme(f, 'pluie', 1)];
  const annee: CaseClimat[] = [
    { nom: tMax.zoneT.v > 0 ? 'Mois trop chaud' : 'Mois le moins froid', valeur: ecrireT(tMax.zoneT.v), detail: detail(tMax, 'chaud'), ton: 'chaleur' },
    { nom: tMin.zoneT.v <= -1 ? 'Mois trop froid' : tMin.zoneT.v < 0 ? 'Sous la normale' : 'Plus proche du normal', valeur: ecrireT(tMin.zoneT.v), detail: detail(tMin, 'froid'), ton: 'gel' },
    { nom: pMin.zoneP.v < 0 ? 'Mois trop sec' : 'Mois le moins arrosé', valeur: ecrireP(pMin.zoneP.v), detail: detail(pMin, 'sec'), ton: 'soleil' },
    { nom: pMax.zoneP.v > 0 ? 'Mois trop arrosé' : 'Mois le moins sec', valeur: ecrireP(pMax.zoneP.v), detail: detail(pMax, 'arrose'), ton: 'pluie' },
  ];
  return { annee, jours: [], records: [] };
}
/** « 2e juin le plus chaud depuis 1959 » : les dix premières places seulement. */
export function rangsMois(m: MoisLu, premiere: number): string[] {
  return (['chaud', 'froid', 'sec', 'arrose'] as const).flatMap((s) => {
    const r = rangDe(m, s);
    return r > 10 ? [] : [`${r === 1 ? 'le mois' : `${r}e mois`} ${/^[AO]/.test(nomMois(m)) ? 'd’' : 'de '}${nomMois(m).toLowerCase()} le plus ${MOTS[s]} depuis ${premiere}${m.entier ? '' : ' à ces dates'}`];
  });
}
export function texteMois(f: FichierMois, villes: VilleMois[], lieu: string): string {
  const p = villes.find((v) => v.nom === 'Perpignan');
  const ligne = (m: MoisLu, t: number, pl: number) => `${nomMois(m)}${m.entier ? '' : ` (jusqu’au ${jour(m.au)})`} : ${ecrireT(t)}, pluie ${ecrireP(pl)}`;
  return typographieFr([
    `${titreMois(f, 'temperature', lieu).replace('\n', ' : ')}, ${titreMois(f, 'pluie', lieu).split('\n')[1]}.`, '',
    ...f.mois.map((m) => {
      const r = rangsMois(m, f.premiere);
      return `${ligne(m, m.zoneT.v, m.zoneP.v)}${r.length ? ` (${r.join(', ')})` : ''}`;
    }),
    ...(p ? ['', 'À Perpignan :', ...f.mois.map((m, i) => ligne(m, p.t[i], p.p[i]))] : []),
    '', `Écarts avec la normale 1991-2020, mesures de Météo-France.${estEntiere(f) ? '' : ' Le mois en cours est provisoire.'}`,
  ].join('\n'));
}

export function sujetMois(jourPage: string, f: FichierMois | null, lieu: string): Sujet[] {
  if (!f || f.mois.length < 12 || !saisonBilan(jourPage)) return [];
  const [t, p] = (['temperature', 'pluie'] as const).map((v) => titreMois(f, v, lieu).split('\n'));
  const [chaud, arrose] = [extreme(f, 'temperature', 1), extreme(f, 'pluie', 1)];
  return [{
    id: 'mois-annee', note: jourPage.slice(5) >= '12-26' || jourPage.slice(5) <= '01-10' ? 88 : 72, rubrique: 'Bilan', couleur: '#d7301f', carte: 'mois-annee',
    titre: typographieFr(`${t[0]} : ${t[1]}`),
    texte: typographieFr(`Pluie : ${p[1]}. Plus fort écart de température : ${nomMois(chaud).toLowerCase()}, ${ecrireT(chaud.zoneT.v)}. Mois le plus arrosé par rapport à la normale : ${nomMois(arrose).toLowerCase()}, ${ecrireP(arrose.zoneP.v)}.`),
  }];
}
