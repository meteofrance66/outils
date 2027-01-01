import { typographieFr } from './affiche-textes';
import type { CarteAnnees } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';
import { aVille } from './temperature-mer';

/** Carte « Quelle hauteur de vagues ? » : modèle de vagues côtier de Météo-France, de Cerbère au Grau-du-Roi. Calcul : scripts/vagues-prevues. */
/** Par jour : hauteur la plus forte (m), son heure, d'où viennent les vagues (degrés), période (s), puis le plus fort du matin, de l'après-midi et de la soirée. */
export type JourVagues = [number, number, number, number, number, number, number];
export type LieuVagues = [string, string, number, number, JourVagues[]];
/** Un octet par point et par jour : 0 = sans valeur, sinon hauteur × 20 + 1. */
export interface GrilleVagues { largeur: number; hauteur: number; ouest: number; est: number; nord: number; sud: number; octets: string[] }
export interface FichierVagues { run: string; maj: string; jours: string[]; lieux: LieuVagues[]; grille: GrilleVagues }
export interface PointVagues { nom: string; dep: string; lat: number; lon: number; h: number; heure: number; sens: number; periode: number; matin: number; apresMidi: number; soir: number }
export const metres = (o: number) => (o ? (o - 1) / 20 : null);

/** Parties de la côte proposées. */
export const COTES = [
  { id: 'tout', nom: 'Toute la côte', deps: ['66', '11', '34', '30'], ou: 'de Cerbère au Grau-du-Roi' },
  { id: '66', nom: 'Pyrénées-Orientales', deps: ['66'], ou: 'de Cerbère au Barcarès' },
  { id: '11', nom: 'Aude', deps: ['11'], ou: 'de Leucate à Narbonne-Plage' },
  { id: '34', nom: 'Hérault et Gard', deps: ['34', '30'], ou: 'de Valras-Plage au Grau-du-Roi' },
] as const;
export type CoteVagues = (typeof COTES)[number];

/** État de la mer selon la hauteur des vagues (échelle de Douglas, noms de Météo-France). */
export const ETATS_MER = [
  { min: 0, nom: 'belle', couleur: '#1f9684' },
  { min: 0.5, nom: 'peu agitée', couleur: '#2b8fce' },
  { min: 1.25, nom: 'agitée', couleur: '#2f4698' },
  { min: 2.5, nom: 'forte', couleur: '#e0701a' },
  { min: 4, nom: 'très forte', couleur: '#c8102e' },
  { min: 6, nom: 'grosse', couleur: '#7b1d6f' },
] as const;
const arrondi = (h: number) => Math.round(h * 10 + 1e-9) / 10;
export const etatMer = (h: number) => ETATS_MER.reduce<(typeof ETATS_MER)[number]>((m, e) => (h >= e.min ? e : m), ETATS_MER[0]);
/** Hauteurs (m) d'un jour sur une grille `n` fois plus fine, reliées entre les points en mer : les limites de couleur restent nettes de près. */
export function affiner(octets: ArrayLike<number>, l: number, h: number, n: number): Float32Array {
  const s = new Float32Array(l * n * h * n).fill(NaN);
  const borne = (v: number, max: number) => Math.max(0, Math.min(max, v));
  for (let y = 0; y < h * n; y++)
    for (let x = 0; x < l * n; x++) {
      const [gx, gy] = [(x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5];
      // Le point le plus proche décide s'il y a de la mer ici.
      if (!octets[borne(Math.round(gy), h - 1) * l + borne(Math.round(gx), l - 1)]) continue;
      const [x0, y0] = [Math.floor(gx), Math.floor(gy)];
      let [total, poids] = [0, 0];
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 2; i++) {
          const v = metres(octets[borne(y0 + j, h - 1) * l + borne(x0 + i, l - 1)]);
          const p = (i ? gx - x0 : 1 - gx + x0) * (j ? gy - y0 : 1 - gy + y0);
          if (v != null) [total, poids] = [total + v * p, poids + p];
        }
      s[y * l * n + x] = total / poids;
    }
  return s;
}
/** Couleur de la mer : celle de la légende, plus claire au bas de chaque niveau. */
export function rvbVagues(h: number): [number, number, number] {
  const k = ETATS_MER.indexOf(etatMer(h));
  const haut = ETATS_MER[k + 1]?.min ?? 9;
  const clair = 0.28 * (1 - Math.min(1, (h - ETATS_MER[k].min) / (haut - ETATS_MER[k].min)));
  return [1, 3, 5].map((i) => {
    const c = parseInt(ETATS_MER[k].couleur.slice(i, i + 2), 16);
    return Math.round(c + (255 - c) * clair);
  }) as [number, number, number];
}

export const hauteur = (h: number) => `${arrondi(h).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} m`;
const SENS = ['du nord', 'du nord-est', 'de l’est', 'du sud-est', 'du sud', 'du sud-ouest', 'de l’ouest', 'du nord-ouest'];
export const venantDe = (d: number) => SENS[Math.round((((d % 360) + 360) % 360) / 45) % 8];

export const pointsVagues = (f: FichierVagues, k: number, deps: readonly string[]): PointVagues[] =>
  f.lieux.filter((l) => deps.includes(l[1])).map(([nom, dep, lat, lon, p]) => {
    const [h, heure, sens, periode, matin, apresMidi, soir] = p[k];
    return { nom, dep, lat, lon, h, heure, sens, periode, matin, apresMidi, soir };
  });
export interface BilanVagues { haut: PointVagues; bas: PointVagues; canet: PointVagues | null; argeles: PointVagues | null; sete: PointVagues | null }
export function bilanVagues(points: PointVagues[]): BilanVagues | null {
  if (!points.length) return null;
  const trouver = (nom: string) => points.find((p) => p.nom === nom) ?? null;
  return { haut: points.reduce((m, p) => (p.h > m.h ? p : m)), bas: points.reduce((m, p) => (p.h < m.h ? p : m)), canet: trouver('Canet-en-Roussillon'), argeles: trouver('Argelès-sur-Mer'), sete: trouver('Sète') };
}
/** Étiquettes : le plus haut, Argelès, Sète, la plage de Perpignan, le plus bas, puis une côte régulièrement répartie. */
export function vaguesDevant(points: PointVagues[], b: BilanVagues): PointVagues[] {
  const milieu = ['Leucate', 'Le Cap d’Agde', 'Gruissan', 'Le Barcarès', 'Banyuls-sur-Mer', 'Palavas-les-Flots', 'Cerbère'].flatMap((n) => points.filter((p) => p.nom === n));
  return [...new Set([b.haut, ...[b.argeles, b.sete, b.canet].flatMap((p) => (p ? [p] : [])), b.bas, ...milieu, ...points])];
}
export function cadreVagues(points: PointVagues[]): [number, number, number, number] {
  const [la, lo] = [points.map((p) => p.lat), points.map((p) => p.lon)];
  const m = Math.max(0.06, (Math.max(...la) - Math.min(...la)) * 0.08);
  return [Math.min(...la) - m, Math.max(...la) + m, Math.min(...lo) - m * 2, Math.max(...lo) + m * 2];
}
const pareil = (b: BilanVagues) => arrondi(b.haut.h) === arrondi(b.bas.h);
export const titreVagues = (b: BilanVagues) => typographieFr(`Quelle hauteur de vagues ?\nJusqu’à ${hauteur(b.haut.h)} ${aVille(b.haut.nom)}`);
export const sousVagues = (jour: string, cote: CoteVagues) => typographieFr(`${joursEnClair([jour])}, au plus fort de la journée, ${cote.ou}`);
export function sourceVagues(f: Pick<FichierVagues, 'run'>): string {
  const quand = new Date(f.run).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ').replace(/, 0(?=\d)/, ', ');
  return typographieFr(`Prévision Météo-France (modèle de vagues côtier, calcul du ${quand}), à 1 ou 2 km du bord. Ce n’est pas la vigilance officielle.`);
}
export function casesVagues(b: BilanVagues): CasesClimat {
  const c = (p: PointVagues | null) => (p && p !== b.haut && p !== b.bas ? [{ nom: p.nom, valeur: hauteur(p.h), detail: `vers ${p.heure} h`, ton: 'pluie' as const }] : []);
  return {
    annee: [
      { nom: 'Les plus hautes', valeur: hauteur(b.haut.h), detail: `${b.haut.nom}, vers ${b.haut.heure} h`, ton: 'chaleur' as const },
      ...[...c(b.argeles), ...c(b.sete ?? b.canet)],
      { nom: 'Les plus basses', valeur: hauteur(b.bas.h), detail: b.bas.nom, ton: 'gel' as const },
      { nom: 'État de la mer', valeur: etatMer(arrondi(b.haut.h)).nom, detail: aVille(b.haut.nom), ton: 'temperature' as const },
      { nom: 'Entre deux vagues', valeur: `${Math.round(b.haut.periode)} s`, detail: aVille(b.haut.nom), ton: 'temperature' as const },
    ].slice(0, 4),
    jours: [], records: [],
  };
}
const phrases = (b: BilanVagues) => [
  pareil(b) ? `Les vagues ne dépasseraient pas ${hauteur(b.haut.h)}.` : `Au plus fort de la journée, les vagues iraient de ${hauteur(b.bas.h)} ${aVille(b.bas.nom)} à ${hauteur(b.haut.h)} ${aVille(b.haut.nom)}, vers ${b.haut.heure} h.`,
  `La mer serait ${etatMer(arrondi(b.haut.h)).nom} ${aVille(b.haut.nom)}, avec des vagues venant ${venantDe(b.haut.sens)}.`,
].join(' ');
export const texteVagues = (jour: string, b: BilanVagues, cote: CoteVagues, points: PointVagues[]) =>
  typographieFr([
    '🌊 Quelle hauteur de vagues ?', `${joursEnClair([jour])}, ${cote.ou}`, '', phrases(b), '',
    `Plage par plage : ${points.map((p) => `${p.nom} ${hauteur(p.h)}`).join(', ')}.`, '',
    'C’est la hauteur moyenne des plus grosses vagues (le tiers le plus haut), à 1 ou 2 km du bord. Une vague isolée peut être presque deux fois plus haute.', '',
    'Prévision d’après le modèle de vagues de Météo-France. Avant de sortir en mer ou de marcher sur une digue, regardez la vigilance officielle et le bulletin côtier.',
  ].join('\n'));
/** Studio Presse : de grosses vagues prévues sur la côte de la zone. */
export function sujetVagues(jour: string, points: PointVagues[], lieu: string): Sujet[] {
  const b = bilanVagues(points);
  if (!b || arrondi(b.haut.h) < 2) return [];
  return [{
    id: 'vagues', note: Math.round(50 + Math.min(32, (b.haut.h - 2) * 11)), rubrique: 'Bord de mer', couleur: '#1e73be', carte: 'vagues',
    titre: typographieFr(`Vagues : jusqu’à ${hauteur(b.haut.h)} prévus ${aVille(b.haut.nom)}`),
    texte: typographieFr(`${joursEnClair([jour])}, ${lieu.replace(/^sur (?=l)/, 'dans ')}. ${phrases(b)}`),
  }];
}
export const carteVagues = (points: PointVagues[], b: BilanVagues): Omit<CarteAnnees, 'nbVilles' | 'fond' | 'mer'> => ({
  points: [], surCote: true, cases: casesVagues(b), pastille: 'HAUTEUR DES VAGUES',
  villes: points.map((p) => ({ nom: p.nom, lat: p.lat, lon: p.lon, alt: 0, aGauche: p.lon < 3.4, couleur: etatMer(arrondi(p.h)).couleur, grand: hauteur(p.h), petit: `${p.heure} h` })),
  legende: ETATS_MER.map((e, i) => ({ nom: typographieFr(i ? `${e.nom}, dès ${e.min.toLocaleString('fr-FR')} m` : `${e.nom}, moins de 0,5 m`), couleur: e.couleur })),
});
