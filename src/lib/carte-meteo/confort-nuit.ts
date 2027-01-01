import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { ajouterJours } from './pluie-totale';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';

/** Carte « Dormir fenêtre ouverte ? » : température de la nuit prévue par Météo-France (AROME puis ARPEGE) et ce qu'elle change pour le sommeil. */
export interface PointNuit { nom: string; dep: string; lat: number; lon: number; alt: number; altVille?: number; cielSeul?: boolean; hab: number; /** °C vers 23 h, au moment du coucher. */ coucher: number; mini: number; /** Air chargé d'humidité : on transpire sans se rafraîchir. */ lourde: boolean }
/** `jour` : celui du soir. */
export interface NuitPrevue { jour: string; jours: string[]; passage: string; modele: string; points: PointNuit[] }

/** De la plus froide à la plus chaude ; 20°C : nuit tropicale, repère de Météo-France. Les autres bornes sont des repères de la carte. */
export const CLASSES_NUIT = [
  { nom: 'glaciale : sous 0°C', mot: 'glaciale', couleur: '#5b2a9c', min: -Infinity, conseil: 'fenêtres fermées' },
  { nom: 'froide : 0 à 9°C', mot: 'froide', couleur: '#1f6fd0', min: 0, conseil: 'aérer dix minutes, puis fermer' },
  { nom: 'fraîche : 10 à 15°C', mot: 'fraîche', couleur: '#1b9bb5', min: 10, conseil: 'fenêtre entrouverte si l’on n’est pas frileux' },
  { nom: 'douce : 16 à 19°C', mot: 'douce', couleur: '#3f9a5b', min: 16, conseil: 'idéal pour dormir fenêtre ouverte' },
  { nom: 'tropicale : 20 à 23°C', mot: 'tropicale', couleur: '#e07a10', min: 20, conseil: 'sommeil difficile sans courant d’air' },
  { nom: 'étouffante : 24°C ou plus', mot: 'étouffante', couleur: '#a3122b', min: 24, conseil: 'sommeil très difficile' },
];
export const classeNuit = (t: number) => CLASSES_NUIT.findLastIndex((c) => t >= c.min);
/** Arrondi qui ne change pas de classe : 19,7°C s'écrit 19°C, ce n'est pas une nuit tropicale. */
export function arrondiNuit(t: number): number {
  const r = Math.round(t) || 0;
  return classeNuit(r) === classeNuit(t) ? r : Math.floor(t);
}
const degres = (t: number) => `${arrondiNuit(t)}°C`.replace('-', '−');
export const conseilNuit = (p: Pick<PointNuit, 'mini' | 'lourde'>) => `${CLASSES_NUIT[classeNuit(p.mini)].conseil}${p.lourde ? ', air lourd' : ''}`;

export interface BilanNuit { parts: number[]; tropicales: number; ville: PointNuit; chaude: PointNuit; froide: PointNuit; lourdes: number }
export function bilanNuit(points: PointNuit[], villes: PointNuit[]): BilanNuit | null {
  const sures = villes.filter((v) => !v.cielSeul);
  if (!points.length || !sures.length) return null;
  const part = (f: (p: PointNuit) => boolean) => Math.round((100 * points.filter(f).length) / points.length);
  return {
    parts: CLASSES_NUIT.map((_, i) => part((p) => classeNuit(p.mini) === i)), tropicales: part((p) => p.mini >= 20), lourdes: part((p) => p.lourde), ville: sures.find((v) => v.nom === 'Perpignan') ?? sures[0],
    chaude: sures.reduce((m, p) => (p.mini > m.mini ? p : m)), froide: sures.reduce((m, p) => (p.mini < m.mini ? p : m)),
  };
}
const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
const surQuoi = (lieu: string) => (lieu === 'en France' ? 'de la France' : 'du territoire');
/** « Nuit du lundi 28 au mardi 29 décembre » (le mois du soir seulement s'il change). */
export function nuitEnClair(soir: string): string {
  const matin = ajouterJours(soir, 1);
  const [a, b] = [joursEnClair([soir]).toLowerCase(), joursEnClair([matin]).toLowerCase()];
  return `Nuit du ${soir.slice(0, 7) === matin.slice(0, 7) ? a.replace(/\s\S+$/, '') : a} au ${b}`;
}
export const titreNuit = (b: BilanNuit, lieu: string) =>
  typographieFr(`Dormir fenêtre ouverte ?\n${b.tropicales >= 1 ? `Nuit trop chaude sur ${b.tropicales} % ${surQuoi(lieu)}` : `Nuit ${CLASSES_NUIT[classeNuit(b.ville.mini)].mot} à ${b.ville.nom} : ${degres(b.ville.mini)}`}`);
export const sousNuit = (n: NuitPrevue, lieu: string) => typographieFr(`${nuitEnClair(n.jour)}, au plus frais, ${ou(lieu)}`);
export const sourceNuit = (n: NuitPrevue) => typographieFr(`Prévision Météo-France (${n.modele}, calcul du ${new Date(n.passage).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ')}). Température dehors ; en centre-ville, il fait souvent plus chaud.`);
const phrases = (b: BilanNuit, lieu: string) => [
  b.tropicales >= 1 ? `La température ne descendra pas sous 20°C sur ${b.tropicales} % ${surQuoi(lieu)} : c’est une nuit tropicale.` : '',
  `${b.ville.nom} : ${degres(b.ville.coucher)} vers 23 h, ${degres(b.ville.mini)} au plus frais (${conseilNuit(b.ville)}).`,
  b.lourdes >= 5 ? `Air lourd sur ${b.lourdes} % ${surQuoi(lieu)}.` : '',
].filter(Boolean).join(' ');
export const texteNuit = (n: NuitPrevue, b: BilanNuit, lieu: string, villes: PointNuit[]) => typographieFr([
  `Dormir fenêtre ouverte ${ou(lieu)} ? ${nuitEnClair(n.jour)}`, '', phrases(b, lieu), '',
  `Ville par ville, au plus frais : ${villes.filter((v) => !v.cielSeul).map((v) => `${v.nom}, ${degres(v.mini)}`).join(' ; ')}.`,
  ...(b.tropicales >= 1 ? ['', 'Pour mieux dormir : volets fermés le jour, fenêtres ouvertes dès qu’il fait plus frais dehors que dedans, douche tiède et verre d’eau près du lit.'] : []),
  '', 'Prévision Météo-France.',
].join('\n'));
/** Studio Presse : à partir de 5 % du territoire en nuit tropicale. */
export function sujetNuit(jour: string, b: BilanNuit | null, lieu: string): Sujet[] {
  if (!b || b.tropicales < 5) return [];
  return [{ id: 'confort-nuit', note: Math.round(Math.min(80, 52 + b.tropicales * 0.5)), rubrique: 'Chaleur', couleur: '#e07a10', carte: 'confort-nuit', titre: typographieFr(`Nuit trop chaude pour bien dormir sur ${b.tropicales} % ${lieu === 'en France' ? 'de la France' : `du territoire ${ou(lieu)}`}`), texte: typographieFr(`${nuitEnClair(jour)}. ${phrases(b, lieu)}`) }];
}
export function carteNuit(points: PointNuit[], villes: PointNuit[], b: BilanNuit, lieu: string): Omit<CarteAnnees, 'nbVilles' | 'fond'> {
  const cases: CasesClimat = {
    annee: [
      { nom: b.ville.nom, valeur: degres(b.ville.mini), detail: `${degres(b.ville.coucher)} vers 23h`, ton: 'soleil' },
      { nom: 'Nuit tropicale', valeur: b.tropicales ? `${b.tropicales} %` : 'non', detail: b.tropicales ? surQuoi(lieu) : 'moins de 20°C partout', ton: 'chaleur' },
      { nom: 'Ville la plus douce', valeur: degres(b.chaude.mini), detail: b.chaude.nom, ton: 'temperature' },
      { nom: 'Ville la plus fraîche', valeur: degres(b.froide.mini), detail: b.froide.nom, ton: 'pluie' },
    ], jours: [], records: [],
  };
  const couleur = (p: PointNuit) => CLASSES_NUIT[classeNuit(p.mini)].couleur;
  return {
    cases, legende: CLASSES_NUIT.map(({ nom, couleur: c }) => ({ nom, couleur: c })), pastille: 'PRÉVISION',
    points: points.map((p) => ({ nom: '', lat: p.lat, lon: p.lon, alt: p.alt, couleur: couleur(p), grand: '', petit: '' })),
    villes: villes.filter((v) => !v.cielSeul).map((v): PointAnnee => ({ nom: v.nom, lat: v.lat, lon: v.lon, alt: v.altVille ?? v.alt, couleur: couleur(v), grand: degres(v.mini), petit: v.lourde ? 'lourd' : '' })),
  };
}
