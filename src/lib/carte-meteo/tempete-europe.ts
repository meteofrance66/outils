/**
 * « Pluie, neige, isobares et vent » sur l'Europe de l'Ouest : prévision CEP animée sur 48 heures (grilles de /api/carte-meteo/europe/?tempete=1).
 * Couleurs des précipitations, bilan sur la France et textes de l'affiche.
 */
import type { CasesClimat } from './fiche-climat';
import { valeurEn, type GrilleEurope } from './isobares';

export const HEURES_TEMPETE = 48;

/** Pluie (mm sur les 3 heures qui précèdent l'image) : du vert pâle au rouge. */
export const ECHELLE_PLUIE: [number, [number, number, number]][] = [
  [0.5, [134, 214, 170]], [1, [52, 182, 112]], [2, [24, 150, 80]], [4, [196, 214, 40]], [7, [250, 190, 30]], [10, [245, 120, 30]], [15, [220, 40, 40]], [25, [170, 20, 110]],
];
/** Neige (même période) : du blanc bleuté au violet. */
export const ECHELLE_NEIGE: [number, [number, number, number]][] = [
  [0.3, [226, 236, 255]], [1, [170, 200, 255]], [2, [120, 150, 245]], [4, [150, 100, 230]], [7, [190, 70, 200]],
];
export function couleurEchelle(e: [number, [number, number, number]][], v: number): [number, number, number] | null {
  if (v < e[0][0]) return null;
  for (let i = e.length - 1; i > 0; i--)
    if (v >= e[i - 1][0]) {
      if (v >= e[i][0]) return e[i][1];
      const r = (v - e[i - 1][0]) / (e[i][0] - e[i - 1][0]);
      return [0, 1, 2].map((k) => e[i - 1][1][k] + (e[i][1][k] - e[i - 1][1][k]) * r) as [number, number, number];
    }
  return e[0][1];
}

/** Précipitation en un point : quantité (mm en 3 h) et nature (neige quand la neige fait au moins la moitié du total). */
export function precipitationEn(g: GrilleEurope, lon: number, lat: number): { mm: number; neige: boolean } | null {
  if (!g.pluie) return null;
  const p = valeurEn(g, g.pluie, lon, lat);
  if (p == null) return null;
  const n = g.neige ? valeurEn(g, g.neige, lon, lat) ?? 0 : 0;
  return { mm: Math.max(p, n), neige: n >= 0.05 && n >= 0.5 * p };
}

/** Grille à mi-chemin entre deux échéances (r de 0 à 1) : pression, pluie, neige et vent interpolés. */
export function melanger(a: GrilleEurope, b: GrilleEurope, r: number): GrilleEurope {
  if (r <= 0) return a;
  if (r >= 1) return b;
  const m = (x?: (number | null)[], y?: (number | null)[]) => (x && y ? x.map((v, k) => (v == null || y[k] == null ? null : v + ((y[k] as number) - v) * r)) : x);
  return { ...a, valide: r < 0.5 ? a.valide : b.valide, p: m(a.p, b.p)!, pluie: m(a.pluie, b.pluie), neige: m(a.neige, b.neige), vent: m(a.vent, b.vent) };
}

const paris = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }).format(new Date(iso));
/** « vendredi 1er janvier, 15h00 ». */
export function momentTempete(iso: string): string {
  const jour = paris(iso, { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^(\S+) 1 /, '$1 1er ');
  return `${jour}, ${Number(paris(iso, { hour: 'numeric', hourCycle: 'h23' }).replace(/\D/g, ''))}h00`;
}
const jourHeure = (iso: string) => momentTempete(iso).replace(/^(\S+) .*, /, '$1 ');

export interface BilanTempete {
  du: string;
  au: string;
  /** Pression la plus basse sur la carte, et son heure. */
  creux: { hpa: number; quand: string; lat: number; lon: number };
  /** Sur la France : vent moyen le plus fort, pluie la plus forte (mm/h), neige (oui / non). */
  vent: { kmh: number; quand: string } | null;
  pluie: { mm: number; quand: string } | null;
  neige: { mm: number; quand: string } | null;
}

/** Bilan des échéances ; `enFrance` : vrai pour un point de la métropole. */
export function bilanTempete(grilles: GrilleEurope[], enFrance: (lon: number, lat: number) => boolean, vue: { ouest: number; est: number; sud: number; nord: number }): BilanTempete | null {
  if (!grilles.length) return null;
  const g0 = grilles[0];
  // Points de la France, une fois : la grille est la même à chaque échéance.
  const france: number[] = [];
  for (let i = 0; i < g0.nLat; i++)
    for (let j = 0; j < g0.nLon; j++) if (enFrance(g0.lon0 + j * g0.pas, g0.lat0 + i * g0.pas)) france.push(i * g0.nLon + j);
  let creux: BilanTempete['creux'] | null = null;
  let vent: BilanTempete['vent'] = null;
  let pluie: BilanTempete['pluie'] = null;
  let neige: BilanTempete['neige'] = null;
  for (const g of grilles) {
    g.p.forEach((v, k) => {
      if (v == null) return;
      const [lat, lon] = [g.lat0 + Math.floor(k / g.nLon) * g.pas, g.lon0 + (k % g.nLon) * g.pas];
      if (lon < vue.ouest || lon > vue.est || lat < vue.sud || lat > vue.nord) return;
      if (!creux || v / 10 < creux.hpa) creux = { hpa: v / 10, quand: g.valide, lat, lon };
    });
    for (const k of france) {
      const w = g.vent?.[k];
      if (w != null && (!vent || w / 10 > vent.kmh)) vent = { kmh: w / 10, quand: g.valide };
      const p = g.pluie?.[k];
      const n = g.neige?.[k] ?? 0;
      if (p != null && n < 0.5 * p && (!pluie || p / 10 > pluie.mm)) pluie = { mm: p / 10, quand: g.valide };
      if (n != null && n >= 1 && n >= 0.5 * (p ?? 0) && (!neige || n / 10 > neige.mm)) neige = { mm: n / 10, quand: g.valide };
    }
  }
  if (!creux) return null;
  return { du: grilles[0].valide, au: grilles[grilles.length - 1].valide, creux, vent, pluie, neige };
}

const ent = (v: number) => Math.round(v).toLocaleString('fr-FR');
const dec = (v: number) => (Math.round(v * 10) / 10).toLocaleString('fr-FR');

export function titreTempete(b: BilanTempete): string {
  if (b.creux.hpa <= 990 && b.vent && b.vent.kmh >= 40) return `Tempête : un creux de ${ent(b.creux.hpa)} hPa et du vent fort`;
  if (b.creux.hpa <= 995) return `Une dépression de ${ent(b.creux.hpa)} hPa approche`;
  if (b.neige) return 'Pluie, neige et vent : les 48 prochaines heures';
  return 'Pluie et vent : les 48 prochaines heures';
}
export const sousTempete = (b: BilanTempete) => `Précipitations, isobares et vent, du ${momentTempete(b.du)} au ${momentTempete(b.au)}`;
export const sourceTempete = (g: GrilleEurope) => `Modèle du Centre européen (CEP), prévision du ${momentTempete(g.run)}. Vent moyen à 10 m ; les rafales sont plus fortes.`;

export function casesTempete(b: BilanTempete): CasesClimat {
  return {
    annee: [
      { nom: 'Pression la plus basse', valeur: `${ent(b.creux.hpa)} hPa`, detail: jourHeure(b.creux.quand), ton: 'vent' },
      b.vent ? { nom: 'Vent moyen en France', valeur: `${ent(b.vent.kmh)} km/h`, detail: `au plus fort, ${jourHeure(b.vent.quand)}`, ton: 'chaleur' } : { nom: 'Vent moyen en France', valeur: 'faible', detail: 'sur 48 heures', ton: 'chaleur' },
      b.pluie ? { nom: 'Pluie la plus forte', valeur: `${dec(b.pluie.mm)} mm`, detail: `en 3 h, ${jourHeure(b.pluie.quand)}`, ton: 'pluie' } : { nom: 'Pluie en France', valeur: 'faible', detail: 'sur 48 heures', ton: 'pluie' },
      b.neige ? { nom: 'Neige en France', valeur: 'oui', detail: `la plus forte ${jourHeure(b.neige.quand)}`, ton: 'gel' } : { nom: 'Neige en France', valeur: 'non', detail: 'pas de neige notable', ton: 'gel' },
    ],
    jours: [],
    records: [],
  };
}

export function texteTempete(b: BilanTempete): string {
  return [
    `🌀 ${titreTempete(b)}`,
    '',
    `D’après le modèle du Centre européen, la pression descend jusqu’à ${ent(b.creux.hpa)} hPa le ${momentTempete(b.creux.quand)}.`,
    b.vent ? `En France, le vent moyen atteint ${ent(b.vent.kmh)} km/h au plus fort (${momentTempete(b.vent.quand)}) ; les rafales vont bien au-delà.` : '',
    b.pluie ? `Les pluies les plus fortes donnent jusqu’à ${dec(b.pluie.mm)} mm en 3 heures (${momentTempete(b.pluie.quand)}).` : '',
    b.neige ? `De la neige est prévue, surtout le ${momentTempete(b.neige.quand)}.` : '',
    '',
    'Suivez les vigilances de Météo-France pour votre département.',
  ].filter((l, i, t) => l || (i > 0 && t[i - 1])).join('\n');
}
