import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import { DEPARTEMENTS_FR } from './departements-fr';
import type { CasesClimat } from './fiche-climat';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';
import { surZone } from './texte-voix';

/** Carte « Production éolienne prévue » : vent à 100 m prévu par Météo-France, et parcs du registre national (scripts/eolien-prevu). */
/** Commune, département, latitude, longitude, puissance (MW), part de cette puissance fournie chaque jour (%). */
export type Parc = [nom: string, dep: string, lat: number, lon: number, mw: number, parts: number[]];
export interface FichierEolien { run: string; maj: string; jours: string[]; parcs: Parc[]; /** Fond de la carte, un point tous les 10 km : département, latitude, longitude, part (%). */ fond: [string, number, number, number[]][] }
export interface LieuEolien { nom: string; dep: string; lat: number; lon: number; mw: number; /** Part de la puissance (%). */ part: number; gwh: number }

/** Regroupe les parcs : un lieu par département, ou par commune dans un seul département. */
export function lieuxEoliens(parcs: Parc[], k: number, parCommune: boolean): LieuEolien[] {
  const groupes = new Map<string, Parc[]>();
  for (const p of parcs) {
    const cle = parCommune ? `${p[1]}|${p[0]}` : p[1];
    (groupes.get(cle) ?? groupes.set(cle, []).get(cle)!).push(p);
  }
  return [...groupes.values()].map((l): LieuEolien => {
    const mw = l.reduce((s, p) => s + p[4], 0);
    const pese = (f: (p: Parc) => number) => l.reduce((s, p) => s + f(p) * p[4], 0) / mw;
    const part = pese((p) => p[5][k]);
    return { nom: parCommune ? l[0][0] : (DEPARTEMENTS_FR[l[0][1]] ?? l[0][1]), dep: l[0][1], lat: pese((p) => p[2]), lon: pese((p) => p[3]), mw, part, gwh: (mw * 24 * part) / 100_000 };
  }).sort((a, b) => b.mw - a.mw);
}
export const CLASSES_EOLIEN = [
  { min: 0, couleur: '#7a8494' }, { min: 10, couleur: '#5b93bd' }, { min: 20, couleur: '#23759f' }, { min: 35, couleur: '#1f8a5f' }, { min: 50, couleur: '#c98a00' }, { min: 65, couleur: '#c2382b' },
];
const couleurPart = (p: number) => CLASSES_EOLIEN.reduce((m, c) => (p >= c.min ? c : m)).couleur;
const pour = (p: number) => `${Math.round(p)} %`;
const energie = (gwh: number) => (gwh < 1 ? `${Math.round(gwh * 1000)} MWh` : `${(gwh < 10 ? Math.round(gwh * 10) / 10 : Math.round(gwh)).toLocaleString('fr-FR')} GWh`);

export interface BilanEolien { mw: number; gwh: number; part: number; haut: LieuEolien; bas: LieuEolien; /** Pyrénées-Orientales, quand la zone les contient avec d'autres. */ po: LieuEolien | null }
/** `lieux` : du plus au moins puissant. Les extrêmes cités ont une vraie puissance (100 MW par département) quand il y en a. */
export function bilanEolien(lieux: LieuEolien[], parCommune: boolean): BilanEolien | null {
  if (!lieux.length) return null;
  const mw = lieux.reduce((s, l) => s + l.mw, 0);
  const gwh = lieux.reduce((s, l) => s + l.gwh, 0);
  const gros = parCommune ? lieux : lieux.filter((l) => l.mw >= 100);
  const vus = gros.length > 1 ? gros : lieux;
  return { mw, gwh, part: (gwh * 100_000) / (mw * 24), haut: vus.reduce((m, l) => (l.part > m.part ? l : m)), bas: vus.reduce((m, l) => (l.part < m.part ? l : m)), po: parCommune ? null : (lieux.find((l) => l.dep === '66') ?? null) };
}
/** Étiquettes : le 66 d'abord, puis les extrêmes cités, puis les plus gros. */
export const lieuxDevant = (lieux: LieuEolien[], b: BilanEolien): LieuEolien[] => [...new Set([...(b.po ? [b.po] : []), b.haut, b.bas, ...lieux])];

const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
const chez = (l: LieuEolien, parCommune: boolean) => (parCommune ? `à ${l.nom}`.replace(/^à Le /, 'au ').replace(/^à Les /, 'aux ') : ou(surZone(l.nom)));
export const titreEolien = (b: BilanEolien) => typographieFr(`Que vont produire les éoliennes ?\n${pour(b.part)} de leur puissance, soit ${energie(b.gwh)}`);
export const sousEolien = (jour: string, lieu: string) => typographieFr(`${joursEnClair([jour])}, toute la journée, ${ou(lieu)}`);
export function sourceEolien(f: Pick<FichierEolien, 'run'>): string {
  const quand = new Date(f.run).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ');
  return typographieFr(`Vent à 100 m prévu par Météo-France (ARPEGE 0,1°, calcul du ${quand}). Production estimée, réglée sur les chiffres de RTE. Parcs : registre national.`);
}
export function casesEolien(b: BilanEolien): CasesClimat {
  return {
    annee: [
      { nom: 'Production prévue', valeur: energie(b.gwh), detail: 'dans la journée', ton: 'soleil' },
      b.po && b.po.mw < b.mw ? { nom: 'Dans le 66', valeur: pour(b.po.part), detail: `soit ${energie(b.po.gwh)}`, ton: 'temperature' } : { nom: 'Taux moyen', valeur: pour(b.part), detail: 'de la puissance', ton: 'temperature' },
      { nom: 'Le plus fort', valeur: pour(b.haut.part), detail: b.haut.nom, ton: 'chaleur' },
      { nom: 'Le plus faible', valeur: pour(b.bas.part), detail: b.bas.nom, ton: 'vent' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanEolien, lieu: string, parCommune: boolean) => [
  `Les éoliennes devraient tourner en moyenne à ${pour(b.part)} de leur puissance ${ou(lieu)} et produire environ ${energie(b.gwh)} dans la journée.`,
  pour(b.haut.part) === pour(b.bas.part) ? '' : `Le taux va de ${pour(b.bas.part)} ${chez(b.bas, parCommune)} à ${pour(b.haut.part)} ${chez(b.haut, parCommune)}.`,
  b.po && b.po.mw < b.mw && b.po !== b.haut && b.po !== b.bas ? `Dans les Pyrénées-Orientales : ${pour(b.po.part)}, soit ${energie(b.po.gwh)}.` : '',
].filter(Boolean).join(' ');
export const texteEolien = (jour: string, b: BilanEolien, lieu: string, lieux: LieuEolien[], parCommune: boolean) =>
  typographieFr([
    '💨 Que vont produire les éoliennes ?', `${joursEnClair([jour])}, ${ou(lieu)}`, '', phrases(b, lieu, parCommune), '',
    `${parCommune ? 'Commune par commune' : 'Département par département'} : ${lieux.map((l) => `${l.nom} ${pour(l.part)}`).join(', ')}.`, '',
    'Une éolienne ne tourne presque jamais à pleine puissance : en France, la moyenne sur l’année est d’environ un quart. 1 GWh, c’est un million de kWh.', '',
    'Estimation d’après le vent prévu par Météo-France à 100 m de haut et les parcs du registre national.',
  ].join('\n'));
/** Studio Presse : une journée très ventée ou très calme pour les éoliennes. */
export function sujetEolien(jour: string, b: BilanEolien | null, lieu: string, parCommune: boolean): Sujet[] {
  if (!b || (b.part > 12 && b.part < 38)) return [];
  return [{
    id: 'production-eolienne', note: Math.round(44 + (b.part <= 12 ? (12 - b.part) * 1.2 : Math.min(18, (b.part - 38) * 0.7))), rubrique: 'Énergie', couleur: '#23759f', carte: 'production-eolienne',
    titre: typographieFr(b.part <= 12 ? `Peu de vent pour les éoliennes : ${pour(b.part)} de leur puissance` : `Les éoliennes vont tourner fort : ${pour(b.part)} de leur puissance`),
    texte: typographieFr(`${joursEnClair([jour])}. ${phrases(b, lieu, parCommune)}`),
  }];
}
const etiquette = (l: LieuEolien): PointAnnee => ({ nom: l.nom, lat: l.lat, lon: l.lon, alt: 0, couleur: couleurPart(l.part), grand: pour(l.part), petit: energie(l.gwh) });
export const carteEolien = (fond: FichierEolien['fond'], k: number, lieux: LieuEolien[], b: BilanEolien): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: fond.map(([, lat, lon, p]) => ({ nom: '', lat, lon, alt: 0, couleur: couleurPart(p[k]), grand: '', petit: '' })),
  villes: lieux.map(etiquette), cases: casesEolien(b), pastille: 'PRODUCTION ÉOLIENNE PRÉVUE',
  legende: CLASSES_EOLIEN.map((c, i) => ({ nom: i ? `dès ${c.min} %` : `moins de ${CLASSES_EOLIEN[1].min} %`, couleur: c.couleur })),
  aplat: 0.1, lisse: true,
});
