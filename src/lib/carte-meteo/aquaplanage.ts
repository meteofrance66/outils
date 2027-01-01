import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';
import { ancienNumero, cheminRoute, nomAxes, traceRoute, type Troncon } from './vent-routes';

/**
 * Carte « Aquaplanage : où lever le pied ? » : pluie la plus forte prévue par Météo-France sur chaque tronçon d'autoroute ou de voie express
 * d'environ 4 km (public/autoroutes.json), et heures où elle est soutenue. L'eau s'accumule sur la route quand il pleut fort : c'est l'intensité
 * (mm en une heure) qui compte, pas le total du jour. La neige n'est pas comptée.
 */
/** Pluie la plus forte (mm en une heure), début et fin des heures de pluie soutenue autour de ce maximum (heures de Paris), total de la période (mm). */
export type PluieTroncon = [mm: number, de: number, a: number, total: number];
export interface AquaplanagePrevu { jour: string; jours: string[]; de: number; a: number; passage: string; modele: string; troncons: (PluieTroncon | null)[] }

/** Pluie soutenue, puis risque à signaler (mm en une heure). */
export const SOUTENUE = 2;
export const RISQUE = 4;
export const CLASSES_EAU = [
  { nom: 'route sèche', couleur: '#8f9aa8', max: 0.2 },
  { nom: 'mouillée', couleur: '#5b9e4d', max: SOUTENUE },
  { nom: 'prudence : dès 2 mm/h', couleur: '#c9a500', max: RISQUE },
  { nom: 'risque : dès 4 mm/h', couleur: '#e5751c', max: 8 },
  { nom: 'risque fort : dès 8 mm/h', couleur: '#cf2a1c', max: 15 },
  { nom: 'très fort : dès 15 mm/h', couleur: '#7a1f6b', max: Infinity },
];
const NIVEAUX = ['route sèche', 'route mouillée', 'prudence', 'risque', 'risque fort', 'risque très fort'];
const rang = (mm: number) => CLASSES_EAU.findIndex((c) => mm < c.max);
export const niveauEau = (p: { mm: number }) => NIVEAUX[rang(p.mm)];

export interface PointEau { route: string; dep: string; lat: number; lon: number; lieu: string; trace: number[]; km: number; mm: number; de: number; a: number; total: number }
/** Mêmes rangs dans les deux listes. */
export const pointsEau = (troncons: Troncon[], v: AquaplanagePrevu): PointEau[] =>
  troncons.flatMap((t, i) => {
    const e = v.troncons[i];
    return e ? [{ route: t[0], dep: t[1], lat: t[3], lon: t[4], lieu: t[5], ...traceRoute(t), mm: e[0], de: e[1], a: e[2], total: e[3] }] : [];
  });

const d2 = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => (a.lat - b.lat) ** 2 + ((a.lon - b.lon) * 0.7) ** 2;
const PERPIGNAN = { lat: 42.67, lon: 2.86 };
/** Étiquettes : le tronçon le plus arrosé, Perpignan, puis les suivants, éloignés les uns des autres et une seule fois par commune. */
export function lieuxEau(points: PointEau[], ecart: number): PointEau[] {
  const tri = [...points].sort((a, b) => b.mm - a.mm || b.total - a.total);
  const po = tri.find((p) => p.route === 'A9' && d2(p, PERPIGNAN) < 0.004);
  const choisis: PointEau[] = [];
  for (const p of [tri[0], ...(po ? [{ ...po, lieu: 'Perpignan' }] : []), ...tri]) if (p && choisis.length < 60 && !choisis.some((c) => c.lieu === p.lieu) && (p.lieu === 'Perpignan' || choisis.every((c) => d2(c, p) > ecart ** 2))) choisis.push(p);
  return choisis;
}

export interface BilanEau { axes: [string, string]; km: number; risque: number; pire: PointEau; ville: PointEau | null; /** Heure où le plus de routes sont concernées. */ heure: number | null }
export function bilanEau(points: PointEau[]): BilanEau | null {
  if (!points.length) return null;
  const km = (l: PointEau[]) => Math.round(l.reduce((s, p) => s + p.km, 0));
  const lieux = lieuxEau(points, 0.5);
  const risque = points.filter((p) => p.mm >= RISQUE);
  const heures = Array.from({ length: 24 }, (_, h) => risque.reduce((s, p) => s + (h >= p.de && h < p.a ? p.km : 0), 0));
  return { axes: nomAxes(points), km: km(points), risque: km(risque), pire: lieux[0], ville: lieux.find((p) => p.lieu === 'Perpignan') ?? null, heure: risque.length ? heures.indexOf(Math.max(...heures)) : null };
}

const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
const milliers = (n: number) => n.toLocaleString('fr-FR');
export const ecrireMm = (mm: number) => (mm < 0.2 ? '0' : mm < 10 ? mm.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : String(Math.round(mm)));
export const quandEau = (p: PointEau) => (p.mm < 0.2 ? '' : `de ${p.de} h à ${p.a} h`);
const article = (route: string) => (route[0] === 'A' ? `l’${route}` : `la ${route}`);
export const titreEau = (b: BilanEau) =>
  typographieFr(`Aquaplanage : où lever le pied ?\n${b.pire.mm < 0.2 ? 'Nulle part, routes sèches' : b.pire.mm < RISQUE ? 'Pas de pluie forte prévue' : `${b.pire.route}, ${b.pire.lieu} : ${ecrireMm(b.pire.mm)} mm/h`}`);
export const sousEau = (v: AquaplanagePrevu, lieu: string) => typographieFr(`${joursEnClair([v.jour])}, de ${v.de} h à ${v.a} h, ${ou(lieu)}`);
export const sourceEau = (v: AquaplanagePrevu) => {
  const p = new Date(v.passage);
  const quand = Number.isNaN(p.getTime()) ? '' : `, calcul du ${p.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ')}`;
  return typographieFr(`Prévision Météo-France (${v.modele}${quand}). Tracé des routes : © contributeurs OpenStreetMap. Estimation, ne remplace pas la vigilance officielle.`);
};
export function casesEau(b: BilanEau): CasesClimat {
  const ville = b.ville && b.ville.lieu !== b.pire.lieu ? b.ville : null;
  return {
    annee: [
      { nom: 'Pluie la plus forte', valeur: `${ecrireMm(b.pire.mm)} mm/h`, detail: b.pire.mm < 0.2 ? 'routes sèches' : `${b.pire.route}, ${b.pire.lieu}`, ton: 'chaleur' },
      ville ? { nom: `${ville.route} à Perpignan`, valeur: ville.mm < 0.2 ? 'sec' : `${ecrireMm(ville.mm)} mm/h`, detail: ville.mm < 0.2 ? 'pas de pluie prévue' : quandEau(ville), ton: 'soleil' } : { nom: 'Pluie de la journée', valeur: `${ecrireMm(b.pire.total)} mm`, detail: `${b.pire.route}, ${b.pire.lieu}`, ton: 'soleil' },
      { nom: 'Routes à risque', valeur: `${milliers(b.risque)} km`, detail: `sur ${milliers(b.km)}, à ${RISQUE} mm/h ou plus`, ton: 'pluie' },
      { nom: 'Moment le plus risqué', valeur: b.heure == null ? 'aucun' : `vers ${b.heure} h`, detail: b.heure == null ? 'pas de pluie forte' : 'le plus de routes touchées', ton: 'vent' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanEau) => [
  b.pire.mm < 0.2 ? `Aucune pluie prévue sur les ${b.axes[0]}.` : `Pluie la plus forte : ${ecrireMm(b.pire.mm)} mm en une heure sur ${article(b.pire.route)} vers ${b.pire.lieu} (${niveauEau(b.pire)}), avec une pluie ${b.pire.mm < SOUTENUE ? 'maximale' : 'soutenue'} ${quandEau(b.pire)}.`,
  b.ville && b.ville.lieu !== b.pire.lieu ? `Près de Perpignan, sur l’${b.ville.route} : ${b.ville.mm < 0.2 ? 'temps sec' : `${ecrireMm(b.ville.mm)} mm en une heure, ${niveauEau(b.ville)}`}.` : '',
  b.risque ? `${milliers(b.risque)} km ${b.axes[1]} à risque, surtout vers ${b.heure} h.` : '',
].filter(Boolean).join(' ');
export const texteEau = (v: AquaplanagePrevu, b: BilanEau, lieu: string, lieux: PointEau[]) => {
  const mouilles = lieux.filter((p) => p.mm >= 0.2);
  return typographieFr([
    `Risque d’aquaplanage ${ou(lieu)} : ${joursEnClair([v.jour]).toLowerCase()}, de ${v.de} h à ${v.a} h`, '', phrases(b),
    ...(mouilles.length ? ['', `Route par route : ${mouilles.map((p) => `${p.route} ${p.lieu}, ${ecrireMm(p.mm)} mm/h ${quandEau(p)}`).join(' ; ')}.`] : []),
    ...(b.pire.mm >= SOUTENUE ? ['', 'Par temps de pluie, la vitesse est limitée à 110 km/h sur autoroute et à 100 km/h sur les voies express à chaussées séparées (50 km/h si l’on voit à moins de 50 m). Doublez les distances. Si la voiture flotte : lâchez l’accélérateur en douceur, gardez le volant droit, ne freinez pas brusquement.'] : []),
    '', `Prévision Météo-France. La vigilance officielle reste la référence.${ancienNumero(lieux)}`,
  ].join('\n'));
};

/** Studio Presse : sujet du jour dès 8 mm en une heure, ou 300 km de routes à risque. */
export function sujetEau(jour: string, b: BilanEau | null, lieu: string): Sujet[] {
  if (!b || (b.pire.mm < 8 && b.risque < 300)) return [];
  return [{
    id: 'aquaplanage', note: Math.round(Math.min(86, 50 + b.pire.mm * 0.8 + Math.min(16, b.risque / 100))), rubrique: 'Routes', couleur: '#cf2a1c', carte: 'aquaplanage',
    titre: typographieFr(`Aquaplanage : ${niveauEau(b.pire)} sur ${article(b.pire.route)} vers ${b.pire.lieu}`),
    texte: typographieFr(`${joursEnClair([jour])}. ${phrases(b)} La carte montre où et quand lever le pied ${ou(lieu)}.`),
  }];
}

const pointEau = (p: PointEau): PointAnnee => ({ nom: `${p.route} ${p.lieu}`, lat: p.lat, lon: p.lon, alt: 0, couleur: CLASSES_EAU[rang(p.mm)].couleur, grand: p.mm < 0.2 ? 'Sec' : `${ecrireMm(p.mm)} mm/h`, petit: p.mm < 0.2 ? '' : `${p.de}-${p.a} h` });
/** Les tronçons secs d'abord : les plus arrosés restent au-dessus. */
export const carteEau = (points: PointEau[], lieux: PointEau[], b: BilanEau): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: [], villes: lieux.map(pointEau), cases: casesEau(b), legende: CLASSES_EAU, pastille: 'ROUTES',
  lignes: [...points].sort((a, c) => a.mm - c.mm).map((p) => ({ d: cheminRoute(p.trace), couleur: CLASSES_EAU[rang(p.mm)].couleur })),
});
