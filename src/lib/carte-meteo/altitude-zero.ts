import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';

/** Carte « À quelle altitude gèle-t-il ? » : altitude du 0°C dans l'air libre, prévue par ARPEGE (Météo-France), et gel aux sommets. */
export interface PointZero { nom: string; dep: string; lat: number; lon: number; alt: number; altVille?: number; hab: number; /** Mètres : à 13 h, au plus bas et au plus haut de la journée. */ midi: number; min: number; max: number }
export interface ZeroPrevu { jour: string; jours: string[]; passage: string; modele: string; points: PointZero[] }

export const CLASSES_ZERO = [
  { nom: 'moins de 1000 m', couleur: '#4a2a9e', max: 1000 },
  { nom: '1000 à 1400 m', couleur: '#1f6fd0', max: 1500 },
  { nom: '1500 à 1900 m', couleur: '#1b9bb5', max: 2000 },
  { nom: '2000 à 2900 m', couleur: '#3f9a5b', max: 3000 },
  { nom: '3000 à 3900 m', couleur: '#c08a00', max: 4000 },
  { nom: '4000 m ou plus', couleur: '#cf3b12', max: Infinity },
];
/** À la centaine : la prévision n'est pas plus fine. */
const cent = (m: number) => Math.max(0, Math.round(m / 100) * 100);
const couleur = (m: number) => CLASSES_ZERO.find((c) => cent(m) < c.max)!.couleur;
const metres = (m: number) => `${String(cent(m))} m`;

/** Sommets connus, les plus parlants d'abord. */
const SOMMETS: [nom: string, alt: number, lat: number, lon: number, dep: string][] = [
  ['Canigó', 2784, 42.519, 2.457, '66'], ['Mont Blanc', 4806, 45.833, 6.865, '74'], ['Puy de Sancy', 1886, 45.528, 2.814, '63'], ['Grand Ballon', 1424, 47.901, 7.098, '68'], ['Mont Ventoux', 1910, 44.174, 5.279, '84'],
  ['Vignemale', 3298, 42.774, -0.147, '65'], ['Monte Cinto', 2706, 42.38, 8.946, '2B'], ['Crêt de la Neige', 1720, 46.271, 5.94, '01'], ['Barre des Écrins', 4102, 44.922, 6.36, '05'], ['Mont Lozère', 1699, 44.426, 3.739, '48'],
  ['Carlit', 2921, 42.57, 1.932, '66'], ['Puigmal', 2910, 42.383, 2.117, '66'], ['Pic du Midi de Bigorre', 2876, 42.937, 0.141, '65'], ['Pic du Midi d’Ossau', 2884, 42.843, -0.438, '64'], ['Montcalm', 3077, 42.672, 1.406, '09'],
  ['Madrès', 2469, 42.656, 2.215, '11'], ['Perdiguère', 3222, 42.691, 0.517, '31'], ['Grande Casse', 3855, 45.405, 6.827, '73'], ['La Meije', 3983, 45.005, 6.308, '38'], ['Mont Gélas', 3143, 44.123, 7.383, '06'],
  ['Aiguille de Chambeyron', 3412, 44.546, 6.857, '04'], ['Plomb du Cantal', 1855, 45.059, 2.761, '15'], ['Mont Mézenc', 1753, 44.906, 4.187, '43'], ['Mont Aigoual', 1565, 44.121, 3.581, '30'], ['Hohneck', 1363, 48.037, 7.017, '88'], ['Monte Incudine', 2134, 41.85, 9.206, '2A'],
];
export interface LieuZero { nom: string; lat: number; lon: number; sommet: number | null; midi: number; min: number; max: number }
const d2 = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => (a.lat - b.lat) ** 2 + ((a.lon - b.lon) * 0.7) ** 2;
/** Perpignan d'abord, puis sommets et villes en alternance. */
export function lieuxZero(points: PointZero[], villes: PointZero[], dans: (dep: string) => boolean): LieuZero[] {
  const sommets = SOMMETS.filter((s) => dans(s[4])).flatMap(([nom, alt, lat, lon]): LieuZero[] => {
    const p = points.reduce<PointZero | null>((m, x) => (!m || d2(x, { lat, lon }) < d2(m, { lat, lon }) ? x : m), null);
    return p && d2(p, { lat, lon }) < 0.09 ? [{ nom, lat, lon, sommet: alt, midi: p.midi, min: p.min, max: p.max }] : [];
  });
  // Les villages de montagne laissent la place aux sommets.
  const v = villes.filter((p) => (p.altVille ?? 0) < 700).sort((a, b) => Number(b.nom === 'Perpignan') - Number(a.nom === 'Perpignan')).map((p): LieuZero => ({ nom: p.nom, lat: p.lat, lon: p.lon, sommet: null, midi: p.midi, min: p.min, max: p.max }));
  return [...v.slice(0, 1), ...Array.from({ length: Math.max(sommets.length, v.length) }, (_, i) => [sommets[i], v[i + 1]]).flat().filter(Boolean)];
}
/** Marge : l'altitude n'est connue qu'à une centaine de mètres près. */
export const gelAuSommet = (l: LieuZero) => (l.sommet == null ? '' : l.max < l.sommet ? 'gel toute la journée' : l.min > l.sommet ? 'pas de gel' : 'gel par moments');

export interface BilanZero { bas: number; haut: number; milieu: number; ville: LieuZero; sommet: LieuZero | null }
export function bilanZero(points: PointZero[], lieux: LieuZero[]): BilanZero | null {
  if (!points.length || !lieux.length) return null;
  const tri = points.map((p) => p.midi).sort((a, b) => a - b);
  const a = (q: number) => cent(tri[Math.min(tri.length - 1, Math.floor(tri.length * q))]);
  return { bas: a(0.1), haut: a(0.9), milieu: a(0.5), ville: lieux[0], sommet: lieux.find((l) => l.sommet != null) ?? null };
}
const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
export const titreZero = (b: BilanZero) => typographieFr(`À quelle altitude gèle-t-il ?\n${b.haut - b.bas > 400 ? `Entre ${metres(b.bas)} et ${metres(b.haut)} selon les secteurs` : `Vers ${metres(b.milieu)}`}`);
export const sousZero = (z: ZeroPrevu, lieu: string) => typographieFr(`Altitude du 0°C, ${joursEnClair([z.jour]).toLowerCase()} à 13 h, ${ou(lieu)}`);
export const sourceZero = (z: ZeroPrevu) => typographieFr(`Prévision Météo-France (${z.modele}, calcul du ${new Date(z.passage).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ')}), à 200 m près, dans l’air libre.`);
const phrases = (b: BilanZero) => [
  b.haut - b.bas > 400 ? `Le 0°C se trouve entre ${metres(b.bas)} et ${metres(b.haut)} selon les secteurs.` : `Le 0°C se trouve vers ${metres(b.milieu)}.`,
  `Près de ${b.ville.nom} : ${metres(b.ville.midi)} à 13 h${cent(b.ville.max) - cent(b.ville.min) >= 300 ? `, entre ${metres(b.ville.min)} et ${metres(b.ville.max)} dans la journée` : ''}.`,
  b.sommet ? `Au sommet (${b.sommet.nom}, ${b.sommet.sommet} m) : ${gelAuSommet(b.sommet)}.` : '',
].filter(Boolean).join(' ');
export const texteZero = (z: ZeroPrevu, b: BilanZero, lieu: string, lieux: LieuZero[]) => typographieFr([
  `À quelle altitude gèle-t-il ${ou(lieu)} ? ${joursEnClair([z.jour])}`, '', phrases(b), '',
  `Lieu par lieu : ${lieux.map((l) => (l.sommet == null ? `${l.nom}, ${metres(l.midi)}` : `${l.nom} (${l.sommet} m), ${gelAuSommet(l)}`)).join(' ; ')}.`, '',
  'Attention : la nuit, par temps calme, il peut geler dans les vallées même quand le 0°C est bien plus haut, car l’air froid s’y accumule.', '',
  'Prévision Météo-France (ARPEGE).',
].join('\n'));
/** Studio Presse : seulement quand l'altitude sort de l'ordinaire. */
export function sujetZero(jour: string, b: BilanZero | null, lieu: string): Sujet[] {
  if (!b) return [];
  const hiver = ['12', '01', '02', '03'].includes(jour.slice(5, 7));
  const quoi = b.milieu >= 4300 ? `Chaleur jusqu’en haute montagne : il faut monter à ${metres(b.milieu)} pour trouver 0°C` : hiver && b.milieu >= 3200 ? `Douceur en montagne : pas de gel avant ${metres(b.milieu)}` : b.milieu <= 500 ? `Air froid : 0°C dès ${metres(b.milieu)} d’altitude` : '';
  if (!quoi) return [];
  return [{ id: 'altitude-zero', note: 56, rubrique: 'Montagne', couleur: '#1f6fd0', carte: 'altitude-zero', titre: typographieFr(`${quoi} ${ou(lieu)}`), texte: typographieFr(`${joursEnClair([jour])}. ${phrases(b)}`) }];
}
export function casesZero(b: BilanZero): CasesClimat {
  return {
    annee: [
      { nom: `Près de ${b.ville.nom}`, valeur: metres(b.ville.midi), detail: 'à 13h', ton: 'soleil' },
      { nom: 'Dans la journée', valeur: cent(b.ville.min) === cent(b.ville.max) ? 'stable' : `${cent(b.ville.max) - cent(b.ville.min)} m`, detail: cent(b.ville.min) === cent(b.ville.max) ? metres(b.ville.min) : `de ${cent(b.ville.min)} à ${metres(b.ville.max)}`, ton: 'vent' },
      b.sommet ? { nom: `${b.sommet.nom}, ${b.sommet.sommet} m`, valeur: b.sommet.max < b.sommet.sommet! ? 'gel' : b.sommet.min > b.sommet.sommet! ? 'pas de gel' : 'gel', detail: b.sommet.max < b.sommet.sommet! ? 'toute la journée' : b.sommet.min > b.sommet.sommet! ? 'dans la journée' : 'par moments', ton: 'gel' } : { nom: 'Au plus haut', valeur: metres(b.haut), detail: 'à 13h', ton: 'chaleur' },
      { nom: 'Moitié de la carte', valeur: metres(b.milieu), detail: 'ou plus haut', ton: 'pluie' },
    ], jours: [], records: [],
  };
}
export const carteZero = (points: PointZero[], lieux: LieuZero[], b: BilanZero): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: points.map((p) => ({ nom: '', lat: p.lat, lon: p.lon, alt: p.alt, couleur: couleur(p.midi), grand: '', petit: '' })),
  villes: lieux.map((l): PointAnnee => ({ nom: l.nom, lat: l.lat, lon: l.lon, alt: l.sommet ?? 0, couleur: couleur(l.midi), grand: metres(l.midi), petit: l.sommet == null ? '' : l.max < l.sommet ? 'gel' : l.min > l.sommet ? 'pas de gel' : 'gel par moments' })),
  cases: casesZero(b), legende: CLASSES_ZERO.map(({ nom, couleur: c }) => ({ nom, couleur: c })), pastille: 'PRÉVISION',
});
