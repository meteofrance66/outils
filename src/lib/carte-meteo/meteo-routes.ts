import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';
import type { GrandJour } from './vacances';
import { ancienNumero, cheminRoute, nomAxes, traceRoute, type Troncon } from './vent-routes';

/**
 * Carte « Météo des routes » : le danger le plus gênant prévu sur chaque tronçon d'autoroute ou de voie express (public/autoroutes.json),
 * verglas, neige, brouillard, vent de côté et forte pluie réunis. Estimation d'après les prévisions horaires, pas un bulletin officiel.
 */
export const DANGERS = ['verglas', 'neige', 'brouillard', 'vent', 'pluie'] as const;
export type Danger = (typeof DANGERS)[number];
/** Rang du danger dans DANGERS, niveau (1 prudence, 2 risque, 3 risque fort), valeur (km/h, mm/h, cm/h, mètres de visibilité, niveau de verglas), heure de Paris. */
export type DangerPrevu = [danger: number, niveau: number, valeur: number, heure: number];
export const PERIODES = [['journee', 'Toute la journée', 5, 23], ['matin', 'Matin', 5, 11], ['apres-midi', 'Après-midi', 11, 17], ['soir', 'Soirée', 17, 23]] as const;
export type Periode = (typeof PERIODES)[number][0];
export interface RoutesPrevues {
  jour: string;
  jours: string[];
  periode: Periode;
  periodes: Periode[];
  de: number;
  a: number;
  modele: string;
  passage: string;
  /** Faux au-delà des deux jours et demi du modèle qui donne la visibilité. */
  brouillard: boolean;
  troncons: (DangerPrevu[] | null)[];
  /** Carte « Départs et retours de vacances » seulement. */
  vacances?: GrandJour;
}
/** Au-delà de quatre jours, le Centre européen prend le relais : une tendance, pas encore une prévision heure par heure. */
export const tendance = (r: RoutesPrevues) => r.modele === 'CEP';
const origine = (r: RoutesPrevues) => (tendance(r) ? 'du Centre européen' : 'de Météo-France');

/** Repères de la carte, pas des seuils officiels ; vent et pluie : les mêmes que les cartes « Vent de travers » et « Aquaplanage ». */
const palier = (v: number, [a, b, c]: [number, number, number]) => (v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0);
export const niveauVent = (travers: number) => palier(travers, [50, 65, 100]);
export const niveauPluie = (mm: number) => palier(mm, [2, 4, 8]);
/** cm de neige en une heure ; elle ne tient guère sur une autoroute au-dessus de 1°C. */
export const niveauNeige = (cm: number, temp: number) => (temp > 1 ? 0 : palier(cm, [0.2, 0.5, 2]));
export const niveauBrouillard = (metres: number) => palier(-metres, [-999, -499, -199]);
export const niveauGlace = (verglas: number) => Math.min(3, Math.max(0, verglas));

/** Pour chaque danger, l'heure la plus gênante. */
export function pires(l: DangerPrevu[]): DangerPrevu[] {
  const r = new Map<number, DangerPrevu>();
  for (const d of l) {
    const deja = r.get(d[0]);
    const plusFort = d[0] === 2 ? (v: number, w: number) => v < w : (v: number, w: number) => v > w;
    if (!deja || d[1] > deja[1] || (d[1] === deja[1] && plusFort(d[2], deja[2]))) r.set(d[0], d);
  }
  return [...r.values()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
}

export interface PointMeteoRoute { route: string; dep: string; lat: number; lon: number; lieu: string; trace: number[]; km: number; /** Du plus gênant au moins gênant. */ dangers: DangerPrevu[] }
export const pointsMeteoRoutes = (troncons: Troncon[], r: RoutesPrevues): PointMeteoRoute[] =>
  troncons.flatMap((t, i) => {
    const dangers = r.troncons[i];
    return dangers ? [{ route: t[0], dep: t[1], lat: t[3], lon: t[4], lieu: t[5], ...traceRoute(t), dangers }] : [];
  });

const COULEURS: Record<Danger, string> = { verglas: '#7a1fa8', neige: '#7a1fa8', brouillard: '#5c6776', vent: '#d9480f', pluie: '#1264c4' };
const [VERT, JAUNE] = ['#4c9a4a', '#c9a500'];
export const LEGENDE_ROUTES = [
  { nom: 'pas de gêne prévue', couleur: VERT }, { nom: 'prudence', couleur: JAUNE }, { nom: 'verglas ou neige', couleur: COULEURS.verglas },
  { nom: 'brouillard', couleur: COULEURS.brouillard }, { nom: 'vent de côté', couleur: COULEURS.vent }, { nom: 'forte pluie', couleur: COULEURS.pluie },
];
const niveau = (p: PointMeteoRoute) => p.dangers[0]?.[1] ?? 0;
const couleur = (p: PointMeteoRoute) => (niveau(p) === 0 ? VERT : niveau(p) === 1 ? JAUNE : COULEURS[DANGERS[p.dangers[0][0]]]);

const NOMS: Record<Danger, string> = { verglas: 'Verglas', neige: 'Neige', brouillard: 'Brouillard', vent: 'Vent', pluie: 'Pluie' };
const nombre = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const visibilite = (m: number) => (m < 100 ? 'moins de 100 m' : `${Math.round(m / 100) * 100} m`);
/** Vent de côté par paliers de 5 km/h, arrondi au palier du dessous (82 km/h s'écrit 80) : comme les seuils des couleurs (50, 65, 100). */
export const palierVent = (v: number) => Math.floor(v / 5) * 5;
const mesure = ([d, , v, h]: DangerPrevu) => [`vers ${h}h00`, `${nombre(v)} cm/h`, v < 100 ? '< 100 m' : visibilite(v), `${palierVent(v)} km/h`, `${nombre(v)} mm/h`][d];
const FORCES = ['', 'faible', 'modéré', 'fort', 'sévère'];
/** « vent de côté de 80 km/h vers 15h00 ». */
export function dangerEnClair([d, , v, h]: DangerPrevu): string {
  const quoi = [
    `risque ${FORCES[v]} de verglas`,
    `neige, ${nombre(v)} cm en une heure`,
    `brouillard, visibilité ${v < 100 ? 'inférieure à 100 m' : `de ${visibilite(v)}`}`,
    `vent de côté de ${palierVent(v)} km/h`,
    `${v >= 4 ? 'forte pluie' : 'pluie'}, ${nombre(v)} mm en une heure`,
  ][d];
  return `${quoi} vers ${h}h00`;
}
export const conditionEnClair = (p: PointMeteoRoute) => (p.dangers.length ? p.dangers.map(dangerEnClair).join(' ; ') : 'pas de gêne prévue');

const d2 = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => (a.lat - b.lat) ** 2 + ((a.lon - b.lon) * 0.7) ** 2;
const PERPIGNAN = { lat: 42.67, lon: 2.86 };
/** Gravité : le niveau d'abord, puis l'ordre de DANGERS, puis l'intensité. */
const force = (d: DangerPrevu | undefined) => (d ? d[1] * 1000 + (DANGERS.length - d[0]) * 150 + Math.min(149, [d[2] * 30, d[2] * 10, 149 - d[2] / 7, d[2] / 2, d[2] * 3][d[0]]) : 0);
/** Étiquettes : le tronçon le plus gêné, Perpignan, le pire de chaque danger, puis les suivants, éloignés les uns des autres. */
export function lieuxRoutes(points: PointMeteoRoute[], ecart: number): PointMeteoRoute[] {
  const tri = [...points].sort((a, b) => force(b.dangers[0]) - force(a.dangers[0]) || b.km - a.km);
  const po = tri.find((p) => p.route === 'A9' && d2(p, PERPIGNAN) < 0.004);
  const parDanger = DANGERS.flatMap((_, d) => tri.find((p) => p.dangers[0]?.[0] === d && niveau(p) >= 2) ?? []);
  const choisis: PointMeteoRoute[] = [];
  for (const p of [tri[0], ...(po ? [{ ...po, lieu: 'Perpignan' }] : []), ...parDanger, ...tri]) if (p && choisis.length < 60 && !choisis.some((c) => c.lieu === p.lieu) && (p.lieu === 'Perpignan' || choisis.every((c) => d2(c, p) > ecart ** 2))) choisis.push(p);
  return choisis;
}

export interface BilanRoutes { axes: [string, string]; km: number; risque: number; prudence: number; /** Du danger qui touche le plus de routes au moins répandu (niveau 2 ou plus). */ parDanger: { danger: Danger; km: number; pire: PointMeteoRoute }[]; pire: PointMeteoRoute; ville: PointMeteoRoute | null }
export function bilanRoutes(points: PointMeteoRoute[]): BilanRoutes | null {
  if (!points.length) return null;
  const km = (l: PointMeteoRoute[]) => Math.round(l.reduce((s, p) => s + p.km, 0));
  const lieux = lieuxRoutes(points, 0.5);
  const parDanger = DANGERS.map((danger, d) => {
    const l = points.filter((p) => p.dangers.some((x) => x[0] === d && x[1] >= 2));
    const de = (p: PointMeteoRoute) => p.dangers.find((x) => x[0] === d);
    return { danger, km: km(l), pire: l.reduce((m, p) => (force(de(p)) > force(de(m)) ? p : m), l[0]) };
  }).filter((x) => x.km > 0).sort((a, b) => b.km - a.km);
  return { axes: nomAxes(points), km: km(points), risque: km(points.filter((p) => niveau(p) >= 2)), prudence: km(points.filter((p) => niveau(p) === 1)), parDanger, pire: lieux[0], ville: lieux.find((p) => p.lieu === 'Perpignan') ?? null };
}

const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
const milliers = (n: number) => n.toLocaleString('fr-FR');
const article = (route: string) => (route[0] === 'A' ? `l’${route}` : `la ${route}`);
const AU: Record<Danger, string> = { verglas: 'au verglas', neige: 'à la neige', brouillard: 'au brouillard', vent: 'au vent de côté', pluie: 'à la forte pluie' };
const LE: Record<Danger, string> = { verglas: 'verglas', neige: 'neige', brouillard: 'brouillard', vent: 'vent de côté', pluie: 'forte pluie' };
export const titreRoutes = (b: BilanRoutes, vacances?: GrandJour) =>
  typographieFr(`${vacances?.nom ?? 'Météo des routes'}\n${b.parDanger.length ? `Attention ${b.parDanger.slice(0, 2).map((x) => AU[x.danger]).join(' et ')}` : b.prudence > 0 ? 'Un peu de prudence par endroits' : 'Pas de gêne prévue'}`);
export const sousRoutes = (r: RoutesPrevues, lieu: string) => typographieFr(`${joursEnClair([r.jour])}, de ${r.de}h00 à ${r.a}h00, ${ou(lieu)}${r.vacances?.zones ? ` : ${r.vacances.zones}` : ''}${tendance(r) ? ' (tendance, à confirmer)' : ''}`);
export const sourceRoutes = (r: RoutesPrevues) => {
  const p = new Date(r.passage);
  const quand = Number.isNaN(p.getTime()) ? '' : `, calcul du ${p.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ').replace(/(\d) h$/, '$1h00')}`;
  return typographieFr(`Prévision ${tendance(r) ? 'du Centre européen' : 'Météo-France'} (${r.modele}${quand})${r.brouillard ? ' ; brouillard : HARMONIE (KNMI)' : ' ; brouillard non calculé pour ce jour'}. Routes : © OpenStreetMap. Estimation, pas la vigilance officielle.`);
};
export function casesRoutes(b: BilanRoutes): CasesClimat {
  const ville = b.ville && b.ville.lieu !== b.pire.lieu ? b.ville : null;
  const dire = (p: PointMeteoRoute) => (p.dangers[0] ? { valeur: NOMS[DANGERS[p.dangers[0][0]]].toLowerCase(), detail: mesure(p.dangers[0]) } : { valeur: 'sans gêne', detail: 'conditions correctes' });
  const [un, deux] = b.parDanger;
  return {
    annee: [
      { nom: 'Routes à risque', valeur: `${milliers(b.risque)} km`, detail: `sur ${milliers(b.km)} km d’axes`, ton: 'chaleur' },
      ville ? { nom: `${ville.route} à Perpignan`, ...dire(ville), ton: 'soleil' } : { nom: 'Prudence', valeur: `${milliers(b.prudence)} km`, detail: 'gêne limitée', ton: 'soleil' },
      un ? { nom: 'Danger principal', valeur: LE[un.danger], detail: `${milliers(un.km)} km de routes`, ton: 'pluie' } : { nom: 'Danger principal', valeur: 'aucun', detail: 'rien de marqué', ton: 'pluie' },
      deux ? { nom: 'Autre danger', valeur: LE[deux.danger], detail: `${milliers(deux.km)} km de routes`, ton: 'vent' } : b.pire.dangers[0] ? { nom: `${b.pire.route}, ${b.pire.lieu}`, ...dire(b.pire), ton: 'vent' } : { nom: 'Prudence', valeur: `${milliers(b.prudence)} km`, detail: 'gêne limitée', ton: 'vent' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanRoutes) => [
  b.risque ? `${milliers(b.risque)} km ${b.axes[1]} à risque sur ${milliers(b.km)}.` : `Aucun danger marqué sur les ${b.axes[0]}.`,
  ...b.parDanger.slice(0, 3).map((x) => `${NOMS[x.danger]}${x.danger === 'vent' ? ' de côté' : ''} : ${milliers(x.km)} km, surtout sur ${article(x.pire.route)} vers ${x.pire.lieu}.`),
  b.ville && b.ville.lieu !== b.pire.lieu ? `Près de Perpignan, sur l’${b.ville.route} : ${conditionEnClair(b.ville)}.` : '',
].filter(Boolean).join(' ');
const CONSEILS: Record<Danger, string> = {
  verglas: 'Verglas : roulez doucement, sans freiner ni braquer brusquement, surtout sur les ponts et dans les zones à l’ombre.',
  neige: 'Neige : équipez la voiture, prenez de l’eau et une couverture, et reportez le trajet si vous le pouvez.',
  brouillard: 'Brouillard : feux de croisement et antibrouillard avant, 50 km/h au plus si l’on voit à moins de 50 m.',
  vent: 'Vent de côté : caravanes, fourgons, remorques et motos sont les plus sensibles.',
  pluie: 'Forte pluie : 110 km/h au plus sur autoroute, et des distances doublées.',
};
export const texteRoutes = (r: RoutesPrevues, b: BilanRoutes, lieu: string, lieux: PointMeteoRoute[]) => {
  const genes = lieux.filter((p) => p.dangers.length);
  return typographieFr([
    `${r.vacances ? `${r.vacances.nom} : la météo des routes` : 'Météo des routes'} ${ou(lieu)}, ${joursEnClair([r.jour]).toLowerCase()}, de ${r.de}h00 à ${r.a}h00`, '', phrases(b),
    ...(tendance(r) ? ['', 'C’est une tendance : à cette échéance, l’heure et l’endroit exacts peuvent encore changer. À vérifier la veille du départ.'] : []),
    ...(genes.length ? ['', 'Route par route :', ...genes.map((p) => `${p.route}, ${p.lieu} : ${conditionEnClair(p)}.`)] : []),
    ...(b.parDanger.length ? ['', ...b.parDanger.slice(0, 3).map((x) => CONSEILS[x.danger])] : []),
    '', `Estimation d’après les prévisions ${origine(r)}${r.brouillard ? ' et, pour le brouillard, du modèle européen HARMONIE' : ' ; le brouillard n’est pas calculé pour ce jour'}. La vigilance officielle et Bison Futé restent la référence.${ancienNumero(lieux)}`,
  ].join('\n'));
};

/** Studio Presse : dès 150 km de routes à risque, ou deux dangers différents. */
export function sujetRoutes(jour: string, b: BilanRoutes | null, lieu: string): Sujet[] {
  if (!b || !b.parDanger.length || (b.risque < 150 && b.parDanger.length < 2)) return [];
  return [{
    id: 'meteo-routes', note: Math.round(Math.min(88, 54 + Math.min(24, b.risque / 60) + b.parDanger.length * 3)), rubrique: 'Routes', couleur: '#d9480f', carte: 'meteo-routes',
    titre: typographieFr(`Routes : attention ${b.parDanger.slice(0, 2).map((x) => AU[x.danger]).join(' et ')} ${ou(lieu)}`),
    texte: typographieFr(`${joursEnClair([jour])}. ${phrases(b)}`),
  }];
}

/** Studio Presse : toujours un sujet à l'approche d'un grand week-end, plus haut quand la route est gênée. */
export function sujetVacances(r: RoutesPrevues, b: BilanRoutes | null, lieu: string): Sujet[] {
  if (!b || !r.vacances) return [];
  return [{
    id: 'vacances-routes', note: Math.round(Math.min(86, 62 + Math.min(24, b.risque / 60))), rubrique: 'Routes', couleur: '#d9480f', carte: 'vacances-routes',
    titre: typographieFr(`${r.vacances.nom} : ${b.parDanger.length ? `attention ${b.parDanger.slice(0, 2).map((x) => AU[x.danger]).join(' et ')}` : b.prudence ? 'un peu de prudence par endroits' : 'pas de gêne prévue'} ${ou(lieu)}`),
    texte: typographieFr(`${joursEnClair([r.jour])}${tendance(r) ? ', tendance à confirmer' : ''}. ${phrases(b)}`),
  }];
}

const etiquette = (p: PointMeteoRoute): PointAnnee => ({ nom: `${p.route} ${p.lieu}`, lat: p.lat, lon: p.lon, alt: 0, couleur: couleur(p), grand: p.dangers[0] ? NOMS[DANGERS[p.dangers[0][0]]] : 'Correct', petit: p.dangers[0] ? mesure(p.dangers[0]) : '' });
/** Les tronçons sans gêne d'abord : les plus gênés restent au-dessus. */
export const carteRoutes = (points: PointMeteoRoute[], lieux: PointMeteoRoute[], b: BilanRoutes, pastille = 'ROUTES'): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: [], villes: lieux.map(etiquette), cases: casesRoutes(b), legende: LEGENDE_ROUTES, pastille,
  lignes: [...points].sort((a, c) => niveau(a) - niveau(c)).map((p) => ({ d: cheminRoute(p.trace), couleur: couleur(p) })),
});
