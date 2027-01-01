import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { versMonde } from './projection-france';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';

/**
 * Carte « Vent de travers sur les autoroutes » : rafales prévues par Météo-France, rapportées à la direction de chaque tronçon d'environ 4 km
 * (public/autoroutes.json, scripts/autoroutes.py). Un vent de face ou de dos compte peu, un vent perpendiculaire compte en entier.
 */
export type Troncon = [route: string, dep: string, direction: number, lat: number, lon: number, commune: string, trace: number[]];
/** Heure la plus exposée d'un tronçon : poussée de côté et rafale (km/h), d'où vient le vent (degrés), heure de Paris. */
export type VentTroncon = [travers: number, rafale: number, dir: number, heure: number];
export interface VentRoutesPrevu { jour: string; jours: string[]; de: number; a: number; passage: string; modele: string; troncons: (VentTroncon | null)[] }

/** Part d'une rafale qui pousse de côté (km/h) ; `dir` : d'où vient le vent, `route` : direction de la route, en degrés. */
export const ventDeTravers = (rafale: number, dir: number, route: number) => rafale * Math.abs(Math.sin(((dir - route) * Math.PI) / 180));
/** Routes départementales suivies en plus des autoroutes (D66, l'ancienne N116, et D914) : absentes de la carte de France, où un seul département en aurait. */
export const departementale = (route: string) => route[0] === 'D';
export const dansLaZone = (dans: (dep: string) => boolean, france: boolean) => (p: { route: string; dep: string }) => dans(p.dep) && !(france && departementale(p.route));
/** « autoroutes et voies express », ou « grands axes » quand la zone a aussi une départementale. */
export const nomAxes = (points: { route: string }[]): [les: string, km: string] => (points.some((p) => departementale(p.route)) ? ['grands axes', 'de grands axes'] : ['autoroutes et voies express', 'd’autoroutes et de voies express']);
/** Rappelle l'ancien numéro sous la carte et dans le texte. */
export const ancienNumero = (points: { route: string }[]) => (points.some((p) => p.route === 'D66') ? ' D66 : l’ancienne N116.' : '');
/** Première et dernière heure regardées. */
export const [MATIN, SOIR] = [6, 22];

export const CLASSES_TRAVERS = [
  { nom: 'moins de 30 km/h', couleur: '#5b9e4d', max: 30 },
  { nom: '30 à 49 km/h', couleur: '#c9a500', max: 50 },
  { nom: '50 à 64 km/h', couleur: '#e58a1c', max: 65 },
  { nom: '65 à 79 km/h', couleur: '#cf2a1c', max: 80 },
  { nom: '80 à 99 km/h', couleur: '#a01260', max: 100 },
  { nom: '100 km/h ou plus', couleur: '#5a1f73', max: Infinity },
];
/** À partir d'ici, on parle de vent de travers fort (repère de la carte, pas un seuil officiel). */
const FORT = 65;
export const couleurTravers = (v: number) => CLASSES_TRAVERS.find((c) => v < c.max)!.couleur;

export interface PointRoute { route: string; dep: string; lat: number; lon: number; lieu: string; trace: number[]; km: number; travers: number; rafale: number; dir: number; heure: number }
/** Tracé complet d'un tronçon (millièmes de degré) et sa longueur. */
export function traceRoute([, , , lat, , , brut]: Troncon): { trace: number[]; km: number } {
  const trace = [...brut];
  for (let k = 2; k < trace.length; k++) trace[k] += trace[k - 2];
  let km = 0;
  for (let k = 2; k < trace.length; k += 2) km += Math.hypot((trace[k] - trace[k - 2]) * 0.1112, (trace[k + 1] - trace[k - 1]) * 0.1112 * Math.cos((lat * Math.PI) / 180));
  return { trace, km };
}
/** Mêmes rangs dans les deux listes. */
export const pointsRoutes = (troncons: Troncon[], v: VentRoutesPrevu): PointRoute[] =>
  troncons.flatMap((t, i) => {
    const vent = v.troncons[i];
    if (!vent) return [];
    return [{ route: t[0], dep: t[1], lat: t[3], lon: t[4], lieu: t[5], ...traceRoute(t), travers: vent[0], rafale: vent[1], dir: vent[2], heure: vent[3] }];
  });

const d2 = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => (a.lat - b.lat) ** 2 + ((a.lon - b.lon) * 0.7) ** 2;
const PERPIGNAN = { lat: 42.67, lon: 2.86 };
/** Étiquettes : le tronçon le plus exposé, Perpignan, puis les suivants, éloignés les uns des autres et une seule fois par commune. */
export function lieuxVent(points: PointRoute[], ecart: number): PointRoute[] {
  const tri = [...points].sort((a, b) => b.travers - a.travers);
  const po = points.filter((p) => p.route === 'A9' && d2(p, PERPIGNAN) < 0.004).sort((a, b) => b.travers - a.travers)[0];
  const choisis: PointRoute[] = [];
  // Tout près du plus exposé, Perpignan garde quand même son étiquette.
  for (const p of [tri[0], ...(po ? [{ ...po, lieu: 'Perpignan' }] : []), ...tri]) if (p && choisis.length < 60 && !choisis.some((c) => c.lieu === p.lieu) && (p.lieu === 'Perpignan' || choisis.every((c) => d2(c, p) > ecart ** 2))) choisis.push(p);
  return choisis;
}

export interface BilanVent { axes: [string, string]; km: number; fort: number; pire: PointRoute; rafale: PointRoute; ville: PointRoute | null }
export function bilanVent(points: PointRoute[]): BilanVent | null {
  if (!points.length) return null;
  const km = (l: PointRoute[]) => Math.round(l.reduce((s, p) => s + p.km, 0));
  const lieux = lieuxVent(points, 0.5);
  return { axes: nomAxes(points), km: km(points), fort: km(points.filter((p) => p.travers >= FORT)), pire: lieux[0], rafale: points.reduce((m, p) => (p.rafale > m.rafale ? p : m)), ville: lieux.find((p) => p.lieu === 'Perpignan') ?? null };
}

const VENTS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
export const nomDirection = (dir: number) => VENTS[Math.round(dir / 45) % 8];
const de = (mot: string) => (/^[aeo]/.test(mot) ? `d’${mot}` : `de ${mot}`);
export const ventEnClair = (p: PointRoute) => `rafale ${de(nomDirection(p.dir))} de ${p.rafale} km/h vers ${p.heure} h`;
const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
const milliers = (n: number) => n.toLocaleString('fr-FR');
export const titreVent = (b: BilanVent) => typographieFr(`${b.pire.travers < 50 ? 'Peu de vent de travers sur les routes' : b.pire.route[0] === 'A' ? 'Vent de travers sur les autoroutes' : departementale(b.pire.route) ? 'Vent de travers sur les routes' : 'Vent de travers sur les voies express'}\n${b.pire.route}, ${b.pire.lieu} : ${b.pire.travers} km/h`);
export const sousVent = (v: VentRoutesPrevu, lieu: string) => typographieFr(`${joursEnClair([v.jour])}, de ${v.de} h à ${v.a} h, ${ou(lieu)}`);
export const sourceVent = (v: VentRoutesPrevu) => {
  const p = new Date(v.passage);
  const quand = Number.isNaN(p.getTime()) ? '' : `, calcul du ${p.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ')}`;
  return typographieFr(`Prévision Météo-France (${v.modele}${quand}). Tracé des routes : © contributeurs OpenStreetMap. Estimation, ne remplace pas la vigilance officielle.`);
};
export function casesVent(b: BilanVent): CasesClimat {
  const ville = b.ville && b.ville.lieu !== b.pire.lieu ? b.ville : null;
  return {
    annee: [
      { nom: 'Le plus exposé', valeur: `${b.pire.travers} km/h`, detail: `${b.pire.route} ${b.pire.lieu}, vers ${b.pire.heure} h`, ton: 'chaleur' },
      ville ? { nom: `${ville.route} à Perpignan`, valeur: `${ville.travers} km/h`, detail: `de côté, vers ${ville.heure} h`, ton: 'soleil' } : { nom: 'Direction du vent', valeur: nomDirection(b.pire.dir), detail: `${b.pire.route}, ${b.pire.lieu}`, ton: 'soleil' },
      { nom: 'Routes très exposées', valeur: `${milliers(b.fort)} km`, detail: `sur ${milliers(b.km)}, à ${FORT} km/h ou plus`, ton: 'vent' },
      { nom: 'Rafale la plus forte', valeur: `${b.rafale.rafale} km/h`, detail: `${b.rafale.route}, ${b.rafale.lieu}`, ton: 'pluie' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanVent) => [
  `Tronçon le plus exposé : ${b.pire.route} vers ${b.pire.lieu}, ${b.pire.travers} km/h de côté (${ventEnClair(b.pire)}).`,
  b.ville && b.ville.lieu !== b.pire.lieu ? `Près de Perpignan, sur l’${b.ville.route} : ${b.ville.travers} km/h de côté.` : '',
  b.fort ? `${milliers(b.fort)} km ${b.axes[1]} avec ${FORT} km/h ou plus de côté.` : '',
].filter(Boolean).join(' ');
export const texteVent = (v: VentRoutesPrevu, b: BilanVent, lieu: string, lieux: PointRoute[]) =>
  typographieFr([
    `Vent de travers sur les ${b.axes[0]} ${ou(lieu)} : ${joursEnClair([v.jour]).toLowerCase()}, de ${v.de} h à ${v.a} h`, '', phrases(b), '',
    `Route par route : ${lieux.map((p) => `${p.route} ${p.lieu} ${p.travers} km/h`).join(', ')}.`,
    ...(b.pire.travers >= 50 ? ['', 'Caravanes, camping-cars, fourgons, remorques et motos sont les plus sensibles : ralentissez, tenez bien le volant à la sortie des tunnels, des ponts et après un camion, et suivez les panneaux.'] : []),
    '', `Prévision Météo-France. La vigilance officielle reste la référence.${ancienNumero(lieux)}`,
  ].join('\n'));

/** Studio Presse : sujet du jour dès 65 km/h de côté quelque part dans la zone. */
export function sujetVentRoutes(jour: string, b: BilanVent | null, lieu: string): Sujet[] {
  if (!b || b.pire.travers < FORT) return [];
  return [{
    id: 'vent-routes', note: Math.round(Math.min(86, 52 + (b.pire.travers - FORT) * 0.8)), rubrique: 'Routes', couleur: '#a01260', carte: 'vent-routes',
    titre: typographieFr(`Vent de travers sur l’${b.pire.route} vers ${b.pire.lieu} : ${b.pire.travers} km/h`).replace(/l’(?=[NTD]\d)/, 'la '),
    texte: typographieFr(`${joursEnClair([jour])}. ${phrases(b)} La carte montre les routes exposées ${ou(lieu)}.`),
  }];
}

const pointVent = (p: PointRoute): PointAnnee => ({ nom: p.lieu, lat: p.lat, lon: p.lon, alt: 0, couleur: couleurTravers(p.travers), grand: `${p.travers}`, petit: `km/h ${p.route}` });
export const cheminRoute = (trace: number[]) => {
  let d = '';
  for (let k = 0; k < trace.length; k += 2) {
    const { x, y } = versMonde(trace[k] / 1000, trace[k + 1] / 1000);
    d += `${k ? 'L' : 'M'}${x.toFixed(6)} ${y.toFixed(6)}`;
  }
  return d;
};
/** Les tronçons calmes d'abord : les plus exposés restent au-dessus. */
export const carteVent = (points: PointRoute[], lieux: PointRoute[], b: BilanVent): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: [], villes: lieux.map(pointVent), cases: casesVent(b), legende: CLASSES_TRAVERS, pastille: 'ROUTES',
  lignes: [...points].sort((a, c) => a.travers - c.travers).map((p) => ({ d: cheminRoute(p.trace), couleur: couleurTravers(p.travers) })),
});
