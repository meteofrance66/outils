/**
 * Vent sur le littoral : rafales, vent moyen (échelle de Beaufort) et direction aux repères des côtes françaises, toutes les 3 heures
 * sur 3 jours (modèles de Météo-France AROME puis ARPEGE, via Open-Meteo), avec la hauteur des vagues du modèle MFWAM aux mêmes heures.
 * Partagé par le serveur, l'affiche et le texte à publier.
 */
import type { CasesClimat } from './fiche-climat';
import { COTES, hauteurCote, metres, momentVagues, type VaguesFrance } from './vagues-france';

export interface PointLittoral {
  nom: string;
  secteur: 'Manche' | 'Atlantique' | 'Méditerranée';
  lat: number;
  lon: number;
  /** Vent moyen et rafales (km/h), direction d'où vient le vent (°), à chaque heure de `heures`. */
  v: (number | null)[];
  r: (number | null)[];
  d: (number | null)[];
}
export interface VentLittoral {
  genere: string;
  source: string;
  /** Heures ISO (UTC, « …Z »), toutes les 3 heures. */
  heures: string[];
  points: PointLittoral[];
}

/** Échelle de Beaufort : limite basse du vent moyen (km/h) et nom, comme dans les bulletins marine. */
export const BEAUFORT: [number, string][] = [
  [0, 'calme'], [1, 'très légère brise'], [6, 'légère brise'], [12, 'petite brise'], [20, 'jolie brise'], [29, 'bonne brise'],
  [39, 'vent frais'], [50, 'grand frais'], [62, 'coup de vent'], [75, 'fort coup de vent'], [89, 'tempête'], [103, 'violente tempête'], [118, 'ouragan'],
];
export function beaufort(kmh: number): { force: number; nom: string } {
  let force = 0;
  BEAUFORT.forEach(([s], k) => kmh >= s && (force = k));
  return { force, nom: BEAUFORT[force][1] };
}

/** Classes de rafales (km/h) et leurs couleurs. */
export const CLASSES_RAFALES: [number, string][] = [
  [0, '#5aa9e6'], [50, '#34b27b'], [70, '#f4c430'], [90, '#f08a24'], [110, '#e03b2f'], [130, '#a3174f'], [150, '#5b1a87'],
];
export const couleurRafale = (kmh: number) => CLASSES_RAFALES.reduce((c, [s, couleur]) => (kmh >= s ? couleur : c), CLASSES_RAFALES[0][1]);

/** Hauteur des vagues (m) au repère, à l'échéance MFWAM la plus proche de l'heure (à 2 heures près), sinon null. */
export function vagueA(vagues: VaguesFrance | null, iso: string, c: { lat: number; lon: number }): number | null {
  if (!vagues) return null;
  const t = Date.parse(iso);
  let [k, ecart] = [-1, Infinity];
  vagues.index.echeances.forEach((e, i) => {
    const x = Math.abs(Date.parse(e) - t);
    if (x < ecart) [k, ecart] = [i, x];
  });
  return k >= 0 && ecart <= 2 * 3_600_000 ? hauteurCote(vagues, k, c) : null;
}

/** « vendredi 13h00 ». */
export const jourHeure = (iso: string) => momentVagues(iso).replace(/^(\S+) .*, /, '$1 ');
const kmh = (v: number) => `${Math.round(v)}\u00a0km/h`;
const ou = (s: string) => (s === 'Manche' ? 'en Manche' : s === 'Atlantique' ? 'sur l’Atlantique' : 'en Méditerranée');

export interface BilanLittoral {
  rafale: { nom: string; secteur: string; v: number; quand: string };
  moyen: { nom: string; v: number; quand: string; force: number; nomForce: string };
  /** Le plus fort de chaque secteur (rafales). */
  secteurs: { secteur: string; nom: string; v: number; quand: string }[];
  /** Repères à 100 km/h ou plus au moins une fois. */
  cent: number;
  vague: { nom: string; h: number; quand: string } | null;
  du: string;
  au: string;
  /** Heure où la rafale la plus forte souffle (image fixe). */
  pic: number;
}

export function bilanLittoral(l: VentLittoral, vagues: VaguesFrance | null): BilanLittoral | null {
  let rafale: BilanLittoral['rafale'] | null = null;
  let moyen: { nom: string; v: number; quand: string } | null = null;
  let pic = 0;
  const secteurs = new Map<string, BilanLittoral['secteurs'][number]>();
  let cent = 0;
  let vague: BilanLittoral['vague'] = null;
  for (const p of l.points) {
    let centIci = false;
    l.heures.forEach((quand, k) => {
      const r = p.r[k];
      const v = p.v[k];
      if (r != null) {
        if (!rafale || r > rafale.v) [rafale, pic] = [{ nom: p.nom, secteur: p.secteur, v: r, quand }, k];
        const s = secteurs.get(p.secteur);
        if (!s || r > s.v) secteurs.set(p.secteur, { secteur: p.secteur, nom: p.nom, v: r, quand });
        if (r >= 100) centIci = true;
      }
      if (v != null && (!moyen || v > moyen.v)) moyen = { nom: p.nom, v, quand };
      const h = vagueA(vagues, quand, p);
      if (h != null && (!vague || h > vague.h)) vague = { nom: p.nom, h, quand };
    });
    if (centIci) cent++;
  }
  if (!rafale || !moyen) return null;
  const m = moyen as { nom: string; v: number; quand: string };
  const b = beaufort(m.v);
  return {
    rafale,
    moyen: { ...m, force: b.force, nomForce: b.nom },
    secteurs: ['Manche', 'Atlantique', 'Méditerranée'].flatMap((s) => (secteurs.has(s) ? [secteurs.get(s)!] : [])),
    cent,
    vague,
    du: l.heures[0],
    au: l.heures[l.heures.length - 1],
    pic,
  };
}

export const titreLittoral = (b: BilanLittoral) =>
  b.rafale.v >= 90 ? `Vent sur le littoral : rafales jusqu’à ${kmh(b.rafale.v)} ${b.rafale.nom === 'Ouessant' ? 'à Ouessant' : `vers ${b.rafale.nom}`}` : `Vent sur les côtes : jusqu’à ${kmh(b.rafale.v)} ${ou(b.rafale.secteur)}`;
export const sousLittoral = (b: BilanLittoral) => `Rafales, vent moyen et vagues, du ${momentVagues(b.du)} au ${momentVagues(b.au)}`;
export const sourceLittoral = (l: VentLittoral, avecVagues: boolean) =>
  `Vent : modèles AROME et ARPEGE de Météo-France (Open-Meteo), aux repères des côtes.${avecVagues ? ' Vagues : modèle MFWAM de Météo-France, hauteur significative.' : ''} Force du vent moyen sur l’échelle de Beaufort.`;

export function casesLittoral(b: BilanLittoral): CasesClimat {
  const c: CasesClimat['annee'] = [
    { nom: 'Rafale la plus forte', valeur: kmh(b.rafale.v), detail: `${b.rafale.nom}, ${jourHeure(b.rafale.quand)}`, ton: 'vent' },
    { nom: `Vent moyen, force ${b.moyen.force}`, valeur: kmh(b.moyen.v), detail: `${b.moyen.nomForce}, ${b.moyen.nom}`, ton: 'vent' },
  ];
  if (b.vague) c.push({ nom: 'Vagues', valeur: `${metres(b.vague.h)}\u00a0m`, detail: `${b.vague.nom}, ${jourHeure(b.vague.quand)}`, ton: 'pluie' });
  // 100 km/h ou plus sur plusieurs repères ; sinon, le plus fort d'un autre secteur.
  const autre = b.secteurs.find((s) => s.secteur !== b.rafale.secteur);
  if (b.cent) c.push({ nom: '100 km/h ou plus', valeur: `${b.cent}`, detail: `repère${b.cent > 1 ? 's' : ''} sur ${COTES.length}`, ton: 'chaleur' });
  else if (autre) c.push({ nom: autre.secteur, valeur: kmh(autre.v), detail: `rafales, ${autre.nom}`, ton: 'vent' });
  return { annee: c.slice(0, 4), jours: [], records: [] };
}

export function texteLittoral(b: BilanLittoral): string {
  return [
    `💨 ${titreLittoral(b)}`,
    '',
    `D’après les modèles de Météo-France, la rafale la plus forte sur les côtes est attendue vers ${b.rafale.nom} : ${kmh(b.rafale.v)} le ${momentVagues(b.rafale.quand)}.`,
    `Vent moyen jusqu’à ${kmh(b.moyen.v)} (${b.moyen.nom}), force ${b.moyen.force} sur l’échelle de Beaufort : ${b.moyen.nomForce}.`,
    ...b.secteurs.map((s) => `${s.secteur} : rafales jusqu’à ${kmh(s.v)} (${s.nom}, ${momentVagues(s.quand)}).`),
    ...(b.vague ? [`Vagues : jusqu’à ${metres(b.vague.h)} m vers ${b.vague.nom} (${momentVagues(b.vague.quand)}).`] : []),
    '',
    'Prudence sur les digues, les jetées et le bord de mer. Suivez les vigilances de Météo-France et les bulletins marine avant de prendre la mer.',
  ].join('\n');
}

export { COTES };
