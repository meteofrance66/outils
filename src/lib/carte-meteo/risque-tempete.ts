import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import type { Sujet } from './studio-presse';

/**
 * Carte « Risque de tempête sur 3, 5, 7 et 10 jours » : part des 50 simulations du Centre européen où la rafale maximale atteint le seuil au
 * moins une fois sur la période. Fichier préparé deux fois par jour sur le VPS (/opt/risque-tempete), grille de 0,25°.
 */
export interface PeriodeTempete { jours: number; /** Par seuil : % sur la grille, du nord au sud puis d'ouest en est. */ risque: number[][]; /** Rafale la plus forte de la période (km/h) : simulation du milieu, et une simulation sur dix au-dessus. */ mediane: number[]; haute: number[] }
export interface FichierRisque {
  run: string; membres: number; seuils: number[]; dates: string[];
  grille: { nord: number; ouest: number; pas: number; lignes: number; colonnes: number };
  periodes: PeriodeTempete[];
  /** Par jour puis par seuil : %. */
  jours: number[][][];
}
export type VilleGps = [nom: string, dep: string, lat: number, lon: number];

export const CLASSES_RISQUE = [
  { nom: 'moins de 5 %', couleur: '#5f83a3', max: 5 },
  { nom: '5 à 19 %', couleur: '#4f9a6a', max: 20 },
  { nom: '20 à 39 %', couleur: '#c9a500', max: 40 },
  { nom: '40 à 59 %', couleur: '#e5751c', max: 60 },
  { nom: '60 à 79 %', couleur: '#cf2a1c', max: 80 },
  { nom: '80 % et plus', couleur: '#7a1f6b', max: Infinity },
];
/** Sur la carte et la légende, le calme est plus clair que sur les étiquettes, où il porte du texte blanc. */
const CALME = '#bcd3e2';
const LEGENDE = CLASSES_RISQUE.map((c, i) => ({ nom: c.nom, couleur: i ? c.couleur : CALME }));
const NIVEAUX = ['très faible', 'faible', 'modéré', 'élevé', 'fort', 'très fort'];
const rang = (v: number) => CLASSES_RISQUE.findIndex((c) => v < c.max);
export const niveauRisque = (v: number) => NIVEAUX[rang(v)];

/** Lecture prudente : un fichier incomplet ou de plus de 40 heures n'est pas montré. */
export function lireRisque(brut: unknown, maintenant: number): FichierRisque | null {
  const f = brut as FichierRisque;
  const g = f?.grille;
  if (!g || !(f.membres >= 40) || !Array.isArray(f.dates) || f.dates.length !== 10 || !Array.isArray(f.seuils) || !Array.isArray(f.periodes) || f.jours?.length !== 10) return null;
  const age = maintenant - Date.parse(f.run);
  if (!(age >= 0 && age < 40 * 3_600_000)) return null;
  const n = g.lignes * g.colonnes;
  const pct = (l: unknown) => Array.isArray(l) && l.length === n && l.every((v) => typeof v === 'number' && v >= 0 && v <= 100);
  const vents = (l: unknown) => Array.isArray(l) && l.length === n && l.every((v) => typeof v === 'number' && v >= 0 && v <= 350);
  const seuils = (l: number[][]) => l?.length === f.seuils.length && l.every(pct);
  return [3, 5, 7, 10].every((j) => f.periodes.some((p) => p.jours === j)) && f.periodes.every((p) => seuils(p.risque) && vents(p.mediane) && vents(p.haute)) && f.jours.every(seuils) ? f : null;
}

/** Valeur entre les quatre mailles voisines. */
export function valeurEn(g: FichierRisque['grille'], v: number[], lat: number, lon: number): number {
  const y = Math.max(0, Math.min(g.lignes - 1.001, (g.nord - lat) / g.pas));
  const x = Math.max(0, Math.min(g.colonnes - 1.001, (lon - g.ouest) / g.pas));
  const [i, j] = [Math.floor(y), Math.floor(x)];
  const [a, b] = [y - i, x - j];
  const p = (k: number, l: number) => v[k * g.colonnes + l];
  return (1 - a) * ((1 - b) * p(i, j) + b * p(i, j + 1)) + a * ((1 - b) * p(i + 1, j) + b * p(i + 1, j + 1));
}

export interface VilleRisque { nom: string; dep: string; lat: number; lon: number; risque: number; mediane: number; haute: number; /** Jour où le risque est le plus fort ; nul si le risque est très faible. */ jour: string | null }
export interface BilanRisque { jours: number; seuil: number; du: string; au: string; ville: VilleRisque; pire: VilleRisque; /** Risque le plus fort de la carte, villes ou non. */ max: number; expose: string | null; /** Part de la zone à 20 % de risque ou plus. */ part: number }
export interface RisqueZone { villes: VilleRisque[]; points: { lat: number; lon: number; v: number }[]; /** Écart entre deux points (degrés de latitude). */ pas: number; bilan: BilanRisque }

const cinq = (v: number) => Math.round(v / 5) * 5;
/** Points serrés pour une carte lissée : tous les 0,06° en France, bien plus fins sur un département. `dans` : le point est-il dans la zone ? */
const PAS_FRANCE = 0.06;
export function risqueDeZone(f: FichierRisque, gps: VilleGps[], jours: number, seuil: number, deps: ReadonlySet<string> | null, dans: (lat: number, lon: number) => boolean): RisqueZone | null {
  const p = f.periodes.find((x) => x.jours === jours);
  const s = f.seuils.indexOf(seuil);
  if (!p || s < 0) return null;
  const g = f.grille;
  const villes = gps.filter((v) => !deps || deps.has(v[1])).map(([nom, dep, lat, lon]): VilleRisque => {
    const parJour = f.jours.slice(0, jours).map((j) => valeurEn(g, j[s], lat, lon));
    const haut = Math.max(...parJour);
    return { nom, dep, lat, lon, risque: Math.round(valeurEn(g, p.risque[s], lat, lon)), mediane: cinq(valeurEn(g, p.mediane, lat, lon)), haute: cinq(valeurEn(g, p.haute, lat, lon)), jour: haut >= 4.5 ? f.dates[parJour.indexOf(haut)] : null };
  });
  if (!villes.length) return null;
  const points: RisqueZone['points'] = [];
  // Autour des villes de la zone, avec assez de marge pour aller jusqu'aux limites du département.
  const bord = (l: number[], marge: number, min: number, max: number) => [Math.max(min, Math.min(...l) - marge), Math.min(max, Math.max(...l) + marge)];
  const [sud, nord] = deps ? bord(villes.map((v) => v.lat), 0.6, 41.2, 51.3) : [41.2, 51.3];
  const [ouest, est] = deps ? bord(villes.map((v) => v.lon), 0.85, -5.4, 9.8) : [-5.4, 9.8];
  const pas = Math.min(PAS_FRANCE, Math.max(nord - sud, (est - ouest) / 1.4) / 165);
  for (let lat = sud; lat < nord; lat += pas) for (let lon = ouest; lon < est; lon += pas * 1.4) points.push({ lat, lon, v: valeurEn(g, p.risque[s], lat, lon) });
  // Une maille sur neuf suffit pour le bilan de la zone.
  const zone = points.filter((x, i) => i % 9 === 0 && dans(x.lat, x.lon));
  const pire = villes.reduce((m, v) => (v.risque > m.risque || (v.risque === m.risque && v.haute > m.haute) ? v : m));
  const tete = deps ? [villes[0]] : villes;
  return {
    villes, points, pas,
    bilan: {
      jours, seuil, du: f.dates[0], au: f.dates[jours - 1], pire, ville: villes.find((v) => v.nom === 'Perpignan') ?? tete[0],
      max: Math.max(pire.risque, ...zone.map((x) => Math.round(x.v))), expose: pire.jour,
      part: zone.length ? Math.round((100 * zone.filter((x) => x.v >= 20).length) / zone.length) : 0,
    },
  };
}

/** Étiquettes : Perpignan et la ville la plus exposée d'abord, puis les plus grandes, une par département avant d'en prendre une deuxième. */
export function villesRisque(r: RisqueZone, reperes: string[]): VilleRisque[] {
  const rangs = new Map<VilleRisque, number>();
  const vus = new Map<string, number>();
  for (const v of r.villes) {
    const n = vus.get(v.dep) ?? 0;
    vus.set(v.dep, n + 1);
    const k = reperes.indexOf(v.nom);
    rangs.set(v, n * 1000 + (k < 0 ? 500 : k));
  }
  return [...new Set([r.bilan.ville, r.bilan.pire, ...[...r.villes].sort((a, b) => rangs.get(a)! - rangs.get(b)!)])];
}

const jour = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' }).replace(/\b1 (?=[a-zéû])/, '1er ');
export const jourLong = (iso: string) => jour(iso, { weekday: 'long', day: 'numeric', month: 'long' });
const periode = (b: BilanRisque) => `du ${b.du.slice(0, 7) === b.au.slice(0, 7) ? jour(b.du, { day: 'numeric' }).replace(/^1$/, '1er') : jour(b.du, { day: 'numeric', month: 'long' })} au ${jour(b.au, { day: 'numeric', month: 'long' })}`;
const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
const pc = (v: number) => (v < 2 ? 'moins de 2 %' : `${v} %`);

/** 80 km/h : un coup de vent, pas encore une tempête. */
const quoi = (seuil: number) => (seuil < 100 ? 'coup de vent' : seuil < 120 ? 'tempête' : 'forte tempête');
export const titreRisque = (b: BilanRisque) =>
  typographieFr(`Risque de ${quoi(b.seuil)} sur ${b.jours} jours\n${b.max < 5 ? 'Très faible partout' : b.pire.risque < 5 ? 'Très faible dans les villes' : `${b.pire.nom} : ${b.pire.risque} %`}`);
const court = (iso: string) => jour(iso, { day: 'numeric', month: 'short' });
/** Sous-titre de l'affiche hors France entière : assez court pour garder le nom de la zone. */
export const sousRisqueZone = (b: BilanRisque, nom: string) => typographieFr(`Rafales dès ${b.seuil} km/h, ${court(b.du)} au ${court(b.au)}, ${nom}`);
export const sousRisque = (b: BilanRisque, lieu: string) => typographieFr(`Rafales de ${b.seuil} km/h ou plus, ${periode(b)}, ${ou(lieu)}`);
export const sourceRisque = (f: FichierRisque) =>
  typographieFr(`${f.membres} simulations du Centre européen (CEP), calcul du ${new Date(f.run).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ')}. Estimation, ne remplace pas la vigilance de Météo-France.`);

export function casesRisque(b: BilanRisque): CasesClimat {
  return {
    annee: [
      { nom: 'Ville la plus exposée', valeur: b.pire.risque < 2 ? 'aucune' : `${b.pire.risque} %`, detail: b.pire.risque < 2 ? 'risque quasi nul' : b.pire.nom, ton: 'chaleur' },
      b.ville.nom === b.pire.nom ? { nom: 'Niveau de risque', valeur: niveauRisque(b.pire.risque), detail: b.ville.nom, ton: 'soleil' } : { nom: b.ville.nom, valeur: b.ville.risque < 2 ? '0 %' : `${b.ville.risque} %`, detail: `risque ${niveauRisque(b.ville.risque)}`, ton: 'soleil' },
      { nom: 'Rafale la plus probable', valeur: `${b.pire.mediane} km/h`, detail: `à ${b.pire.nom}`, ton: 'vent' },
      { nom: 'Jour le plus exposé', valeur: b.expose ? jour(b.expose, { weekday: 'long' }) : 'aucun', detail: b.expose ? jour(b.expose, { day: 'numeric', month: 'long' }) : 'risque très faible', ton: 'pluie' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanRisque) => [
  b.max < 5 ? `Risque très faible partout : moins d’une simulation sur vingt donne des rafales de ${b.seuil} km/h.` : '',
  b.pire.risque >= 5 ? `Ville la plus exposée : ${b.pire.nom}, avec ${b.pire.risque} % de risque (${niveauRisque(b.pire.risque)})${b.expose ? `, surtout ${jourLong(b.expose)}` : ''}.` : '',
  b.pire.risque >= 5 ? `La rafale la plus probable y est d’environ ${b.pire.mediane} km/h ; une simulation sur dix dépasse ${b.pire.haute} km/h.` : '',
  b.max >= 5 && b.max - b.pire.risque >= 10 ? `Hors des villes, le risque monte à ${b.max} % sur la côte ou en altitude.` : '',
  b.ville.nom !== b.pire.nom ? `${b.ville.nom} : ${pc(b.ville.risque)}, rafale la plus probable vers ${b.ville.mediane} km/h.` : '',
].filter(Boolean).join(' ');
export const texteRisque = (b: BilanRisque, lieu: string, villes: VilleRisque[]) =>
  typographieFr([
    `Risque de ${quoi(b.seuil)} sur ${b.jours} jours, ${ou(lieu)}`, `Rafales de ${b.seuil} km/h ou plus, ${periode(b)}`, '', phrases(b),
    ...(b.max >= 5 ? ['', `Ville par ville : ${[...villes].sort((x, y) => y.risque - x.risque).map((v) => `${v.nom}, ${pc(v.risque)}`).join(' ; ')}.`] : []),
    '', b.jours > 5 ? 'Au-delà de cinq jours, la carte montre une tendance : elle peut encore beaucoup changer.' : 'Cette tendance peut encore changer.', 'La vigilance de Météo-France reste la référence.',
  ].join('\n'));

/** Studio Presse : sujet dès 20 % de risque de rafales à 100 km/h dans une ville sur cinq jours. */
export function sujetRisque(b: BilanRisque | null, lieu: string): Sujet[] {
  if (!b || b.pire.risque < 20) return [];
  return [{
    id: 'risque-tempete', note: Math.round(Math.min(92, 58 + b.pire.risque * 0.4)), rubrique: 'Tempête', couleur: '#7a1f6b', carte: 'risque-tempete',
    titre: typographieFr(`Risque de tempête ${niveauRisque(b.pire.risque)} : ${b.pire.risque} % à ${b.pire.nom}`.replace('à Le ', 'au ').replace('à Les ', 'aux ')),
    texte: typographieFr(`${sousRisque(b, lieu)}. ${phrases(b)}`),
  }];
}

const etiquette = (v: VilleRisque): PointAnnee => ({ nom: v.nom, lat: v.lat, lon: v.lon, alt: 0, couleur: CLASSES_RISQUE[rang(v.risque)].couleur, grand: v.risque < 2 ? '0 %' : `${v.risque} %`, petit: `${v.mediane} km/h` });
export const carteRisque = (r: RisqueZone, villes: VilleRisque[]): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: r.points.map((p) => ({ nom: '', lat: p.lat, lon: p.lon, alt: 0, couleur: LEGENDE[rang(Math.round(p.v))].couleur, grand: '', petit: '' })),
  villes: villes.map(etiquette), cases: casesRisque(r.bilan), legende: LEGENDE, pastille: r.bilan.seuil < 100 ? 'VENT' : 'TEMPÊTE', aplat: r.pas, lisse: true,
});
