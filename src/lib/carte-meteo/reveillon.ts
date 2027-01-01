import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';

/**
 * Carte « Quel temps pour le réveillon ? » : ciel, température à minuit et rafales de la soirée du 31 décembre (et du 24), de 19 h à 1 h,
 * d'après AROME puis ARPEGE (Météo-France), et le CEP quand la soirée est encore loin.
 */
export type CielSoir = 'clair' | 'nuages' | 'couvert' | 'pluie' | 'neige';
export interface PointSoir {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number;
  altVille?: number;
  hab: number;
  ciel: CielSoir;
  /** Température à minuit (°C). */
  minuit: number;
  /** Rafale la plus forte et vent moyen de la soirée (km/h). */
  rafale: number;
  vent: number;
}
export interface SoireePrevue { jour: string; jours: string[]; passage: string; modele: string; source: string; points: PointSoir[] }

/** Soirée d'un lieu : part de ciel dégagé (0 à 1), pluie et neige tombées (mm), température au moment où elles tombent. */
export function cielSoir(degage: number, pluie: number, neige: number, temp: number): CielSoir {
  if (pluie + neige >= 0.5) return neige >= pluie || temp <= 0.5 ? 'neige' : 'pluie';
  return degage >= 0.75 ? 'clair' : degage >= 0.35 ? 'nuages' : 'couvert';
}
/** Température ressentie (°C), formule officielle du refroidissement éolien : seulement à 10°C ou moins, avec du vent. */
export const ressentie = (t: number, vent: number) => (t > 10 || vent < 5 ? t : Math.min(t, 13.12 + 0.6215 * t + (0.3965 * t - 11.37) * vent ** 0.16));

export const CIELS_SOIR: Record<CielSoir, { nom: string; legende: string; couleur: string }> = {
  clair: { nom: 'ciel étoilé', legende: 'ciel étoilé', couleur: '#26348f' },
  nuages: { nom: 'quelques nuages', legende: 'quelques nuages', couleur: '#7a6fd0' },
  couvert: { nom: 'ciel couvert', legende: 'ciel couvert', couleur: '#7f899b' },
  pluie: { nom: 'pluie', legende: 'pluie', couleur: '#0c8ecb' },
  neige: { nom: 'neige', legende: 'neige', couleur: '#d0408f' },
};
export const degresSoir = (t: number) => `${Math.round(t) || 0}°C`.replace('-', '−');
export const estNoel = (jour: string) => jour.slice(5) === '12-24';
const leReveillon = (jour: string) => (estNoel(jour) ? 'le réveillon de Noël' : 'le réveillon');
const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
const surQuoi = (lieu: string) => (lieu === 'en France' ? 'de la France' : 'du territoire');

export interface BilanSoir { n: number; sec: number; pluie: number; neige: number; etoiles: number; froid: PointSoir; vent: PointSoir; ville: PointSoir }
export function bilanSoir(points: PointSoir[], villes: PointSoir[]): BilanSoir | null {
  if (!points.length || !villes.length) return null;
  const nombre = (f: (p: PointSoir) => boolean) => points.filter(f).length;
  const part = (n: number) => Math.round((100 * n) / points.length);
  const pluie = part(nombre((p) => p.ciel === 'pluie'));
  const neige = part(nombre((p) => p.ciel === 'neige'));
  return {
    n: points.length, sec: 100 - pluie - neige, pluie, neige, etoiles: part(nombre((p) => p.ciel === 'clair')),
    froid: villes.reduce((m, p) => (p.minuit < m.minuit ? p : m)), vent: villes.reduce((m, p) => (p.rafale > m.rafale ? p : m)),
    ville: villes.find((v) => v.nom === 'Perpignan') ?? villes[0],
  };
}

/**
 * Valeurs ramenées à l'altitude de chaque commune : le point de calcul est parfois bien plus haut (Clermont-Ferrand à 771 m, Toulon à 386 m).
 * On prend le point voisin (12 km au plus) d'altitude la plus proche, puis 0,65°C par 100 m d'écart.
 */
export function aLeurAltitude(points: PointSoir[], altitudes: ReadonlyMap<string, number>): PointSoir[] {
  const PAS = 0.15;
  const cle = (lat: number, lon: number) => `${Math.floor(lat / PAS)}|${Math.floor(lon / PAS)}`;
  const cases = new Map<string, PointSoir[]>();
  for (const p of points) (cases.get(cle(p.lat, p.lon)) ?? cases.set(cle(p.lat, p.lon), []).get(cle(p.lat, p.lon))!).push(p);
  return points.flatMap((p) => {
    const altVille = altitudes.get(`${p.dep}|${p.nom}`);
    if (altVille == null) return [];
    let choix = p;
    if (Math.abs(p.alt - altVille) > 150)
      for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const v of cases.get(cle(p.lat + i * PAS, p.lon + j * PAS)) ?? [])
        if (Math.hypot((v.lat - p.lat) * 111, (v.lon - p.lon) * 78) <= 12 && Math.abs(v.alt - altVille) < Math.abs(choix.alt - altVille) - 20) choix = v;
    const minuit = Math.round((choix.minuit + (choix.alt - altVille) * 0.0065) * 10) / 10;
    // La neige du point de calcul est de la pluie dans une ville bien plus basse et plus douce.
    return [{ ...p, alt: altVille, altVille, minuit, rafale: choix.rafale, vent: choix.vent, ciel: p.ciel === 'neige' && minuit > 2 ? 'pluie' : p.ciel }];
  });
}
/** Les villes citées en haut de l'affiche passent devant : elles sont toujours sur la carte. */
export const villesCitees = (villes: PointSoir[], b: BilanSoir | null) => (b ? [...new Set([b.ville, b.froid, b.vent, ...villes])] : villes);

const temps = (b: BilanSoir, lieu: string) =>
  b.sec >= 50 ? `Temps sec sur ${b.sec} % ${surQuoi(lieu)}` : b.neige > b.pluie ? `Neige sur ${b.neige} % ${surQuoi(lieu)}` : `Pluie sur ${b.pluie} % ${surQuoi(lieu)}`;
export const titreSoir = (jour: string, b: BilanSoir, lieu: string) => typographieFr(`Quel temps pour ${leReveillon(jour)} ?\n${temps(b, lieu)}`);
export const sousSoir = (jour: string, lieu: string) => typographieFr(`Soirée du ${joursEnClair([jour]).toLowerCase()}, de 19 h à 1 h, ${ou(lieu)}`);
export const sourceSoir = (s: SoireePrevue) => {
  const p = new Date(s.passage);
  const quand = Number.isNaN(p.getTime()) ? '' : `, calcul du ${p.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ')}`;
  return typographieFr(`${s.modele === 'CEP' ? 'Tendance, à confirmer : prévision' : 'Prévision'} ${s.source} (${s.modele}${quand}). Température à minuit, plus forte rafale de la soirée.`);
};
export function casesSoir(b: BilanSoir, lieu: string): CasesClimat {
  return {
    annee: [
      { nom: 'Temps sec', valeur: `${b.sec} %`, detail: surQuoi(lieu), ton: 'soleil' },
      { nom: `${b.ville.nom} à minuit`, valeur: degresSoir(b.ville.minuit), detail: CIELS_SOIR[b.ville.ciel].nom, ton: 'pluie' },
      { nom: 'Ville la plus froide', valeur: degresSoir(b.froid.minuit), detail: b.froid.nom, ton: 'gel' },
      { nom: 'Ville la plus ventée', valeur: `${b.vent.rafale} km/h`, detail: b.vent.nom, ton: 'vent' },
    ],
    jours: [], records: [],
  };
}
const decrire = (v: PointSoir) => `${CIELS_SOIR[v.ciel].nom}, ${degresSoir(v.minuit)} à minuit, rafales à ${v.rafale} km/h`;
const phrases = (b: BilanSoir, lieu: string) => [
  `${temps(b, lieu)}${b.sec >= 50 && b.pluie >= 1 ? `, pluie sur ${b.pluie} %` : ''}${b.neige >= 1 && (b.sec >= 50 || b.pluie >= b.neige) ? `, neige sur ${b.neige} %` : ''}.`,
  b.etoiles >= 1 ? `Ciel étoilé sur ${b.etoiles} %.` : '',
  `${b.ville.nom} : ${decrire(b.ville)}.`,
].filter(Boolean).join(' ');
export function texteSoir(s: SoireePrevue, b: BilanSoir, lieu: string, villes: PointSoir[]): string {
  const r = ressentie(b.ville.minuit, b.ville.vent);
  return typographieFr([
    `Quel temps pour ${leReveillon(s.jour)} ?`, sousSoir(s.jour, lieu), '', phrases(b, lieu),
    ...(Math.round(b.ville.minuit) - Math.round(r) >= 2 ? [`Avec le vent, ${degresSoir(r)} ressentis à ${b.ville.nom} : couvrez-vous pour sortir.`] : []),
    '', `Ville par ville : ${villes.map((v) => `${v.nom}, ${decrire(v)}`).join(' ; ')}.`,
    '', s.modele === 'CEP' ? 'Tendance du Centre européen, à plusieurs jours : elle peut encore changer.' : 'Prévision Météo-France.',
  ].join('\n'));
}

/** Studio Presse : dès que la soirée est prévue, en tête les cinq derniers jours. */
export function sujetSoir(jour: string, s: SoireePrevue | null, b: BilanSoir | null, lieu: string): Sujet[] {
  if (!s || !b || s.jour < jour) return [];
  const avant = (Date.parse(s.jour) - Date.parse(jour)) / 86_400_000;
  return [{
    id: 'reveillon', note: avant <= 5 ? 90 : 72, rubrique: 'Réveillon', couleur: '#26348f', carte: 'reveillon',
    titre: typographieFr(`Quel temps pour ${leReveillon(s.jour)} ?`),
    texte: typographieFr(`Soirée du ${joursEnClair([s.jour]).toLowerCase()}. ${phrases(b, lieu)}`),
  }];
}

const etiquette = (p: PointSoir): PointAnnee => ({
  nom: p.nom, lat: p.lat, lon: p.lon, alt: p.altVille ?? p.alt, couleur: CIELS_SOIR[p.ciel].couleur, grand: degresSoir(p.minuit), petit: `${p.rafale} km/h`, ciel: p.ciel,
});
export const carteSoir = (jour: string, points: PointSoir[], villes: PointSoir[], b: BilanSoir, lieu: string): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: points.map((p) => ({ nom: p.nom, lat: p.lat, lon: p.lon, alt: p.alt, couleur: CIELS_SOIR[p.ciel].couleur, grand: '', petit: '' })),
  villes: villes.map(etiquette), cases: casesSoir(b, lieu), legende: Object.values(CIELS_SOIR).map((c) => ({ nom: c.legende, couleur: c.couleur })), pastille: 'RÉVEILLON', aplat: 0.09, fete: estNoel(jour) ? 'noel' : 'nouvel-an',
});
