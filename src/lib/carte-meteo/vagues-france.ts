/**
 * Vagues prévues autour de la France (Manche, Atlantique, Méditerranée) : MFWAM 0,025° de Météo-France, publié par le serveur de données
 * (/opt/vagues-france sur le VPS3.1 → data.alertes-meteo.com/vagues-france/). Une image toutes les 3 heures sur 48 h : hauteur significative
 * (0,1 m) en grille de 0,05° et direction d'où viennent les vagues en grille de 0,2°. Lecture, valeurs le long des côtes et textes.
 */
import type { CasesClimat } from './fiche-climat';

export const ADRESSE_VAGUES_FRANCE = process.env.NEXT_PUBLIC_VAGUES_FRANCE ?? 'https://data.alertes-meteo.com/vagues-france/';

export interface IndexVagues {
  run: string;
  source: string;
  fichier: string;
  ouest: number;
  est: number;
  nord: number;
  sud: number;
  hauteur: { pas: number; largeur: number; hauteur: number; unite: number };
  direction: { pas: number; largeur: number; hauteur: number; pleinTour: number };
  echeances: string[];
  maximum: number[];
}

export interface VaguesFrance {
  index: IndexVagues;
  /** Hauteur (octets, 255 = terre) de chaque échéance. */
  hauteurs: Uint8Array[];
  /** Direction d'où viennent les vagues (octets, 255 = terre) de chaque échéance. */
  directions: Uint8Array[];
}

/** Découpe le fichier des grilles ; null s'il ne correspond pas à sa description. */
export function lireVagues(index: IndexVagues, octets: ArrayBuffer): VaguesFrance | null {
  const nh = index.hauteur.largeur * index.hauteur.hauteur;
  const nd = index.direction.largeur * index.direction.hauteur;
  const n = index.echeances.length;
  if (!n || octets.byteLength !== n * (nh + nd)) return null;
  const tout = new Uint8Array(octets);
  return {
    index,
    hauteurs: Array.from({ length: n }, (_, k) => tout.subarray(k * (nh + nd), k * (nh + nd) + nh)),
    directions: Array.from({ length: n }, (_, k) => tout.subarray(k * (nh + nd) + nh, (k + 1) * (nh + nd))),
  };
}

/** Hauteur (m) au point, interpolée entre les quatre mailles voisines ; null à terre ou hors du domaine. */
export function hauteurEn(v: VaguesFrance, k: number, lat: number, lon: number): number | null {
  const { ouest, nord, hauteur: g } = v.index;
  const x = (lon - ouest) / g.pas;
  const y = (nord - lat) / g.pas;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  if (x0 < 0 || y0 < 0 || x0 >= g.largeur - 1 || y0 >= g.hauteur - 1) return null;
  const h = v.hauteurs[k];
  let somme = 0;
  let poids = 0;
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const b = h[(y0 + dy) * g.largeur + x0 + dx];
    if (b === 255) continue;
    const p = (dx ? x - x0 : 1 - (x - x0)) * (dy ? y - y0 : 1 - (y - y0));
    somme += b * g.unite * p;
    poids += p;
  }
  return poids > 0.05 ? somme / poids : null;
}

/** Direction de propagation (degrés, vers où vont les vagues) à la maille de direction la plus proche ; null à terre. */
export function directionEn(v: VaguesFrance, k: number, lat: number, lon: number): number | null {
  const { ouest, nord, direction: g } = v.index;
  const x = Math.round((lon - ouest) / g.pas);
  const y = Math.round((nord - lat) / g.pas);
  if (x < 0 || y < 0 || x >= g.largeur || y >= g.hauteur) return null;
  const b = v.directions[k][y * g.largeur + x];
  return b === 255 ? null : ((b / g.pleinTour) * 360 + 180) % 360;
}

/** Repères de la côte : un point au large de chaque grand port ou cap, avec le secteur. */
export const COTES: { nom: string; lat: number; lon: number; secteur: 'Manche' | 'Atlantique' | 'Méditerranée' }[] = [
  { nom: 'Dunkerque', lat: 51.15, lon: 2.15, secteur: 'Manche' },
  { nom: 'Boulogne-sur-Mer', lat: 50.73, lon: 1.42, secteur: 'Manche' },
  { nom: 'Dieppe', lat: 50.0, lon: 1.0, secteur: 'Manche' },
  { nom: 'Le Havre', lat: 49.55, lon: -0.05, secteur: 'Manche' },
  { nom: 'Cherbourg', lat: 49.78, lon: -1.6, secteur: 'Manche' },
  { nom: 'Saint-Malo', lat: 48.75, lon: -2.1, secteur: 'Manche' },
  { nom: 'Roscoff', lat: 48.8, lon: -4.0, secteur: 'Manche' },
  { nom: 'Pointe du Raz', lat: 48.05, lon: -4.85, secteur: 'Atlantique' },
  { nom: 'Ouessant', lat: 48.45, lon: -5.25, secteur: 'Atlantique' },
  { nom: 'Lorient', lat: 47.62, lon: -3.5, secteur: 'Atlantique' },
  { nom: 'Saint-Nazaire', lat: 47.18, lon: -2.45, secteur: 'Atlantique' },
  { nom: 'Les Sables-d’Olonne', lat: 46.45, lon: -1.9, secteur: 'Atlantique' },
  { nom: 'Île de Ré', lat: 46.15, lon: -1.6, secteur: 'Atlantique' },
  { nom: 'Arcachon', lat: 44.65, lon: -1.35, secteur: 'Atlantique' },
  { nom: 'Biarritz', lat: 43.52, lon: -1.65, secteur: 'Atlantique' },
  { nom: 'Leucate', lat: 42.9, lon: 3.15, secteur: 'Méditerranée' },
  { nom: 'Sète', lat: 43.32, lon: 3.75, secteur: 'Méditerranée' },
  { nom: 'Marseille', lat: 43.2, lon: 5.25, secteur: 'Méditerranée' },
  { nom: 'Toulon', lat: 42.98, lon: 6.0, secteur: 'Méditerranée' },
  { nom: 'Nice', lat: 43.6, lon: 7.35, secteur: 'Méditerranée' },
  { nom: 'Ajaccio', lat: 41.85, lon: 8.58, secteur: 'Méditerranée' },
  { nom: 'Bastia', lat: 42.7, lon: 9.62, secteur: 'Méditerranée' },
];

/** Hauteur la plus forte autour d'un repère (0,15° à la ronde), à une échéance ; null si le point n'a que de la terre. */
export function hauteurCote(v: VaguesFrance, k: number, c: { lat: number; lon: number }): number | null {
  let max: number | null = null;
  for (let dy = -3; dy <= 3; dy++)
    for (let dx = -3; dx <= 3; dx++) {
      const h = hauteurEn(v, k, c.lat + dy * 0.05, c.lon + dx * 0.05);
      if (h != null && (max == null || h > max)) max = h;
    }
  return max;
}

/** Hauteur au repère, interpolée entre deux échéances (`f` : position fractionnaire dans la liste). */
export function hauteurCoteA(v: VaguesFrance, f: number, c: { lat: number; lon: number }): number | null {
  const k = Math.max(0, Math.min(v.index.echeances.length - 1, Math.floor(f)));
  const a = hauteurCote(v, k, c);
  const b = k + 1 < v.index.echeances.length ? hauteurCote(v, k + 1, c) : a;
  if (a == null || b == null) return a ?? b;
  return a + (b - a) * (f - k);
}

/** Couleurs de la hauteur des vagues (m). */
export const ECHELLE_VAGUES: [number, [number, number, number]][] = [
  [0, [205, 232, 246]],
  [0.5, [150, 203, 234]],
  [1, [92, 166, 219]],
  [1.5, [55, 128, 196]],
  [2, [48, 166, 160]],
  [3, [128, 199, 92]],
  [4, [244, 204, 64]],
  [5, [243, 148, 40]],
  [6, [226, 78, 42]],
  [7, [192, 28, 58]],
  [8, [142, 18, 92]],
  [10, [88, 20, 112]],
];
export function couleurVague(h: number): [number, number, number] {
  const e = ECHELLE_VAGUES;
  if (h <= e[0][0]) return e[0][1];
  for (let i = 1; i < e.length; i++) {
    if (h <= e[i][0]) {
      const [h0, c0] = e[i - 1];
      const [h1, c1] = e[i];
      const r = (h - h0) / (h1 - h0);
      return [0, 1, 2].map((j) => c0[j] + (c1[j] - c0[j]) * r) as [number, number, number];
    }
  }
  return e[e.length - 1][1];
}

/** « 4,5 » ; un chiffre après la virgule sous 10 m. */
export const metres = (h: number) => (h >= 10 ? String(Math.round(h)) : (Math.round(h * 10) / 10).toLocaleString('fr-FR'));

const paris = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }).format(new Date(iso));
/** « vendredi 1er janvier, 15h00 ». */
export function momentVagues(iso: string): string {
  const jour = paris(iso, { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^(\S+) 1 /, '$1 1er ');
  const h = paris(iso, { hour: 'numeric', hourCycle: 'h23' }).replace(/\D/g, '');
  return `${jour}, ${Number(h)}h00`;
}

export interface BilanVagues {
  /** Hauteur la plus forte le long des côtes françaises, son repère et son heure. */
  cote: { nom: string; secteur: string; h: number; quand: string };
  /** Le plus fort de chaque secteur. */
  secteurs: { secteur: string; nom: string; h: number; quand: string }[];
  /** Le plus fort de tout le domaine (au large compris). */
  large: number;
  du: string;
  au: string;
  /** Échéance où la côte la plus exposée est au plus fort (image fixe par défaut). */
  pic: number;
}

export function bilanVagues(v: VaguesFrance): BilanVagues | null {
  const n = v.index.echeances.length;
  let cote: BilanVagues['cote'] | null = null;
  let pic = 0;
  const secteurs = new Map<string, BilanVagues['secteurs'][number]>();
  for (let k = 0; k < n; k++)
    for (const c of COTES) {
      const h = hauteurCote(v, k, c);
      if (h == null) continue;
      const quand = v.index.echeances[k];
      if (!cote || h > cote.h) {
        cote = { nom: c.nom, secteur: c.secteur, h, quand };
        pic = k;
      }
      const s = secteurs.get(c.secteur);
      if (!s || h > s.h) secteurs.set(c.secteur, { secteur: c.secteur, nom: c.nom, h, quand });
    }
  if (!cote) return null;
  return {
    cote,
    secteurs: ['Manche', 'Atlantique', 'Méditerranée'].flatMap((s) => (secteurs.has(s) ? [secteurs.get(s)!] : [])),
    large: Math.max(...v.index.maximum),
    du: v.index.echeances[0],
    au: v.index.echeances[n - 1],
    pic,
  };
}

const ou = (s: string) => (s === 'Manche' ? 'en Manche' : s === 'Atlantique' ? 'sur l’Atlantique' : 'en Méditerranée');
export const titreVagues = (b: BilanVagues) => (b.cote.h >= 4 ? `Des vagues jusqu’à ${metres(b.cote.h)} m ${ou(b.cote.secteur)}` : `Hauteur des vagues : jusqu’à ${metres(b.cote.h)} m ${ou(b.cote.secteur)}`);
export const sousVagues = (b: BilanVagues) => `Prévision du ${momentVagues(b.du)} au ${momentVagues(b.au)}`;
export const sourceVagues = (v: VaguesFrance) => `Météo-France, modèle de vagues MFWAM (prévision du ${momentVagues(v.index.run)}). Hauteur significative.`;

export function casesVagues(b: BilanVagues): CasesClimat {
  /** « vendredi 10h00 ». */
  const jour = (iso: string) => momentVagues(iso).replace(/^(\S+) .*, /, '$1 ');
  return {
    annee: [
      { nom: 'Côte la plus exposée', valeur: `${metres(b.cote.h)} m`, detail: `${b.cote.nom}, ${jour(b.cote.quand)}`, ton: 'vent' },
      ...b.secteurs.filter((s) => s.nom !== b.cote.nom).slice(0, 2).map((s) => ({ nom: s.secteur, valeur: `${metres(s.h)} m`, detail: s.nom, ton: s.secteur === 'Méditerranée' ? ('soleil' as const) : ('pluie' as const) })),
      { nom: 'Au large', valeur: `${metres(b.large)} m`, detail: 'le plus fort du domaine', ton: 'chaleur' },
    ],
    jours: [],
    records: [],
  };
}

/** Texte à publier. */
export function texteVagues(b: BilanVagues): string {
  return [
    `🌊 ${titreVagues(b)}`,
    '',
    `D’après le modèle de vagues de Météo-France, la mer la plus forte près des côtes est attendue vers ${b.cote.nom} : ${metres(b.cote.h)} m le ${momentVagues(b.cote.quand)}.`,
    ...b.secteurs.map((s) => `${s.secteur} : jusqu’à ${metres(s.h)} m (${s.nom}, ${momentVagues(s.quand)}).`),
    '',
    'Il s’agit de la hauteur significative, la moyenne du tiers des plus hautes vagues : certaines vagues isolées peuvent être bien plus hautes. Prudence sur les digues, les jetées et le bord de mer.',
  ].join('\n');
}
