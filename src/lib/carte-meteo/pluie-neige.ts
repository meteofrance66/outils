import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';

/**
 * Carte « Limite pluie-neige » : altitude à partir de laquelle il neige, là où ARPEGE (Météo-France) prévoit de la pluie ou de la neige.
 * Règle habituelle : la neige tient jusqu'à environ 300 m sous l'altitude du 0°C ; plus bas si le modèle voit déjà de la neige au sol.
 */
export interface PointLimite {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  /** Altitude du point de calcul (m). */
  alt: number;
  altVille?: number;
  hab: number;
  /** Limite la plus basse de la journée (m, à la centaine) ; nulle si le temps est sec. */
  limite: number | null;
  /** Altitude du 0°C à ce moment-là, ou la plus basse de la journée par temps sec (m). */
  zero: number;
  /** Pluie et neige fondue de la journée (mm). */
  eau: number;
  /** Le modèle voit de la neige, ou de la pluie mêlée de neige, au sol. */
  neige: boolean;
}
export interface LimitePrevue { jour: string; jours: string[]; passage: string; modele: string; points: PointLimite[] }

/** De l'altitude du 0°C à la limite pluie-neige (m). */
export const SOUS_ZERO = 300;
export const limiteDepuisZero = (zero: number, altNeige: number | null) => Math.max(0, Math.round(Math.min(zero - SOUS_ZERO, altNeige ?? Infinity) / 100) * 100);

export const CLASSES_LIMITE = [
  { nom: 'en plaine', couleur: '#8a1c8c', max: 300 },
  { nom: 'dès 300 à 600 m', couleur: '#2b2f9e', max: 700 },
  { nom: 'dès 700 à 1100 m', couleur: '#1f6fd0', max: 1200 },
  { nom: 'dès 1200 à 1700 m', couleur: '#1b9bb5', max: 1800 },
  { nom: '1800 m ou plus', couleur: '#3f9a5b', max: Infinity },
  { nom: 'temps sec', couleur: '#b3b9c4', max: -1 },
];
const SEC = CLASSES_LIMITE[5].couleur;
export const couleurLimite = (l: number | null) => (l == null ? SEC : CLASSES_LIMITE.find((c) => l < c.max)!.couleur);

const MASSIFS: [nom: string, ou: string, lat: number, lon: number, deps: string[]][] = [
  ['Pyrénées', 'dans les Pyrénées', 42.75, 0.9, ['66', '09', '31', '65', '64', '11']],
  ['Vosges', 'dans les Vosges', 48.05, 7.0, ['88', '68', '67', '70', '90']],
  ['Jura', 'dans le Jura', 46.6, 6.0, ['39', '25', '01']],
  ['Alpes du Nord', 'dans les Alpes du Nord', 45.6, 6.6, ['74', '73', '38']],
  ['Alpes du Sud', 'dans les Alpes du Sud', 44.5, 6.6, ['05', '04', '06']],
  ['Massif central', 'dans le Massif central', 45.2, 2.9, ['63', '15', '43', '48', '12', '19', '42', '07']],
  ['Corse', 'en Corse', 42.2, 9.1, ['2A', '2B']],
];
export interface Lieu { nom: string; lat: number; lon: number; alt: number; limite: number | null; /** « dans les Vosges » : massif, sinon une commune. */ ou?: string }
const mediane = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
/** Limite d'un massif : la valeur du milieu de ses points de relief arrosés ; sec si moins d'un quart l'est. */
export function massifsLimite(points: PointLimite[]): Lieu[] {
  return MASSIFS.flatMap(([nom, ou, lat, lon, deps]): Lieu[] => {
    const l = points.filter((p) => deps.includes(p.dep) && p.alt >= 500);
    if (l.length < 5) return [];
    const eau = l.flatMap((p) => (p.limite == null ? [] : [p.limite]));
    return [{ nom, ou, lat, lon, alt: 0, limite: eau.length * 4 >= l.length ? mediane(eau) : null }];
  });
}
/** Étiquettes : les massifs pour la France, puis Perpignan et les villes, celles qui sont arrosées d'abord. */
export function lieuxLimite(points: PointLimite[], villes: PointLimite[], france: boolean): Lieu[] {
  const v = villes.map((p): Lieu => ({ nom: p.nom, lat: p.lat, lon: p.lon, alt: p.altVille ?? p.alt, limite: p.limite }));
  if (france) {
    const po = v.filter((p) => p.nom === 'Perpignan');
    const reste = v.filter((p) => p.nom !== 'Perpignan' && p.alt < 700);
    return [...massifsLimite(points).sort(parLimite), ...po, ...reste.filter((p) => p.limite != null), ...reste.filter((p) => p.limite == null)];
  }
  const premier = [...v.slice(0, 40)].sort(parLimite)[0];
  return premier ? [premier, ...v.filter((p) => p !== premier)] : [];
}
/** La limite la plus basse d'abord ; à égalité, le lieu le plus haut. */
const parLimite = (a: Lieu, b: Lieu) => (a.limite ?? 1e5) - (b.limite ?? 1e5) || b.alt - a.alt;

const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
const nomZone = (lieu: string) => {
  const nom = lieu.replace(/^(dans|en|sur|à|au|aux) (les |le |la |l’|l')?/, '');
  return nom.charAt(0).toUpperCase() + nom.slice(1);
};
export interface BilanLimite { n: number; principal: { nom: string; ou: string; limite: number | null }; arrose: number; plaine: number; zero: number; perpignan: PointLimite | null }
/** `lieu` : « dans les Pyrénées-Orientales » ; pour la France, c'est le massif le plus bas qui compte. */
export function bilanLimite(points: PointLimite[], lieux: Lieu[], lieu: string): BilanLimite | null {
  if (!points.length || !lieux.length) return null;
  const part = (l: PointLimite[], f: (p: PointLimite) => boolean) => (l.length ? Math.round((100 * l.filter(f).length) / l.length) : 0);
  return {
    n: points.length, principal: { nom: lieux[0].ou ? lieux[0].nom : nomZone(lieu), ou: lieux[0].ou ?? ou(lieu), limite: lieux[0].limite }, arrose: part(points, (p) => p.limite != null), plaine: part(points.filter((p) => p.alt < 400), (p) => p.limite != null && (p.neige || p.limite < 300)),
    zero: Math.round(mediane(points.map((p) => p.zero)) / 100) * 100, perpignan: points.find((p) => p.dep === '66' && p.nom === 'Perpignan') ?? null,
  };
}

const metres = (m: number) => `${m.toLocaleString('fr-FR').replace(/\s/g, '')} m`;
const des = (l: number) => (l < 300 ? 'neige en plaine' : `neige dès ${metres(l)}`);
export const titreLimite = (b: BilanLimite) =>
  typographieFr(b.principal.limite == null ? 'Limite pluie-neige\nPas de neige prévue : temps sec' : `Limite pluie-neige\n${b.principal.nom} : ${des(b.principal.limite)}`);
export const sousLimite = (l: LimitePrevue, lieu: string) => typographieFr(`${joursEnClair([l.jour])}, ${ou(lieu)}`);
export const sourceLimite = (l: LimitePrevue) => {
  const p = new Date(l.passage);
  const quand = Number.isNaN(p.getTime()) ? '' : `, calcul du ${p.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ')}`;
  return typographieFr(`Prévision Météo-France (${l.modele}${quand}). Estimation : environ ${SOUS_ZERO} m sous l’altitude du 0°C, à 200 m près.`);
};
export function casesLimite(b: BilanLimite): CasesClimat {
  const p = b.principal;
  const po = b.perpignan;
  return {
    annee: [
      { nom: p.nom, valeur: p.limite == null ? 'temps sec' : p.limite < 300 ? 'en plaine' : metres(p.limite), detail: p.limite == null ? 'ni pluie ni neige' : 'au plus bas du jour', ton: 'pluie' },
      { nom: 'Neige en plaine', valeur: b.plaine ? `${b.plaine} %` : 'non', detail: 'des lieux sous 400 m', ton: 'gel' },
      po ? { nom: 'Près de Perpignan', valeur: po.limite == null ? 'temps sec' : metres(po.limite), detail: po.limite == null ? 'ni pluie ni neige' : 'limite pluie-neige', ton: 'soleil' } : { nom: 'Pluie ou neige', valeur: `${b.arrose} %`, detail: 'du territoire', ton: 'soleil' },
      { nom: 'Altitude du 0°C', valeur: metres(b.zero), detail: 'en moyenne', ton: 'vent' },
    ],
    jours: [], records: [],
  };
}
/** Une commune sous la limite reçoit de la pluie, au-dessus de la neige. */
const recoit = (l: Lieu) => (l.limite == null ? 'sec' : l.ou ? 'massif' : l.limite < 300 || l.alt >= l.limite ? 'neige' : 'pluie');
export const ciel = (l: Lieu) => {
  const r = recoit(l);
  return r === 'sec' ? 'temps sec' : l.limite! < 300 ? 'neige possible en plaine' : r === 'pluie' ? `pluie (neige dès ${metres(l.limite!)})` : `neige dès ${metres(l.limite!)}`;
};
const phrases = (b: BilanLimite) =>
  b.principal.limite == null
    ? 'Pas de pluie ni de neige prévue sur le relief.'
    : [
        `${b.principal.limite < 300 ? 'Neige possible jusqu’en plaine' : `Neige à partir de ${metres(b.principal.limite)}`} ${b.principal.ou}, au plus bas de la journée.`,
        b.plaine >= 1 ? `Flocons possibles sur ${b.plaine} % des lieux situés sous 400 m.` : 'Pas de neige prévue en plaine.',
      ].join(' ');
export const texteLimite = (l: LimitePrevue, b: BilanLimite, lieu: string, lieux: Lieu[]) => {
  const eau = lieux.filter((x) => x.limite != null);
  return typographieFr([
    `Limite pluie-neige ${ou(lieu)} : ${joursEnClair([l.jour]).toLowerCase()}`, '', phrases(b),
    ...(eau.length ? ['', `Lieu par lieu : ${eau.map((x) => `${x.nom}, ${ciel(x)}`).join(' ; ')}.`] : []),
    '', 'La limite peut descendre de 200 à 300 m plus bas quand il neige fort ou dans les vallées fermées. Prévision Météo-France (ARPEGE).',
  ].join('\n'));
};

/** Studio Presse : d'octobre à mai, quand la neige descend à 1200 m ou plus bas. */
export function sujetLimite(jour: string, b: BilanLimite | null, lieu: string): Sujet[] {
  if (!b || b.principal.limite == null || b.principal.limite > 1200 || ['06', '07', '08', '09'].includes(jour.slice(5, 7))) return [];
  const basse = b.principal.limite;
  return [{
    id: 'pluie-neige', note: Math.round(Math.min(88, 54 + (1200 - basse) * 0.022 + Math.min(12, b.plaine))), rubrique: 'Neige', couleur: '#1f6fd0', carte: 'pluie-neige',
    titre: typographieFr(basse < 300 ? `Neige possible jusqu’en plaine ${b.principal.ou}` : `La neige descend à ${metres(basse)} ${b.principal.ou}`),
    texte: typographieFr(`${joursEnClair([jour])}. ${phrases(b)} La carte donne la limite pluie-neige ${ou(lieu)}.`),
  }];
}

const mots = (l: Lieu): { grand: string; petit: string } => {
  const r = recoit(l);
  if (r === 'sec') return { grand: 'Sec', petit: '' };
  if (r === 'pluie') return { grand: 'Pluie', petit: `limite ${metres(l.limite!)}` };
  if (r === 'neige') return { grand: 'Neige', petit: l.limite! < 300 ? 'possible' : `dès ${metres(l.limite!)}` };
  return l.limite! < 300 ? { grand: 'Neige', petit: 'en plaine' } : { grand: metres(l.limite!), petit: 'ou plus haut' };
};
const etiquette = (l: Lieu): PointAnnee => ({ nom: l.nom, lat: l.lat, lon: l.lon, alt: l.alt, couleur: l.limite == null ? '#6b7280' : couleurLimite(l.limite), ...mots(l) });
export const carteLimite = (points: PointLimite[], lieux: Lieu[], b: BilanLimite): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: points.map((p) => ({ nom: p.nom, lat: p.lat, lon: p.lon, alt: p.alt, couleur: couleurLimite(p.limite), grand: '', petit: '' })),
  villes: lieux.map(etiquette), cases: casesLimite(b), legende: CLASSES_LIMITE, pastille: 'NEIGE', flocons: b.principal.limite != null,
});
