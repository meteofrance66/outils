import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { instantParis, jourParis } from './obs-pictos';

/**
 * Postes qui ne sont pas dans les relevés Météo-France (Cerbère, Tuchan - Mont Tauch…), lus sur Météo-Ciel, source citée sur l'affiche.
 * La liste vient des classements des rafales et de la pluie (postes hors réseau Météo-France : en italique). Les valeurs viennent du
 * tableau horaire de chaque poste, pour coller à la période de l'affiche : le classement, lui, porte sur 24 h glissantes.
 * Seuls les postes demandés sont lus, et chaque page est gardée dix minutes.
 */
const BASE = 'https://www.meteociel.fr';
const AGENT = 'Mozilla/5.0 (compatible; AlertesMeteo-Outils/1.0; +https://outils.alertes-meteo.com)';
const CACHE_MS = 10 * 60_000;
const H = 3600_000;

export type GrandeurPoste = 'rafales' | 'pluie' | 'direct' | 'maxi';
export const GRANDEURS_POSTE: GrandeurPoste[] = ['rafales', 'pluie', 'direct', 'maxi'];

export interface PosteManquant {
  code: string;
  nom: string;
  dep: string;
  /** Position de la commune : Météo-Ciel ne donne pas celle du poste. */
  lat: number;
  lon: number;
  /** Rafale maximale et pluie sur 24 h glissantes (classements), pour choisir. */
  rafale24: number | null;
  pluie24: number | null;
}
export interface ValeurPoste {
  code: string;
  /** Nul : le poste ne mesure pas cette grandeur, ou n'a rien transmis sur la période. */
  v: number | null;
  h: string | null;
  alt: number | null;
}

/** Postes dont le nom n'est pas celui d'une commune actuelle : position de la commune (geo.api.gouv.fr). */
const POSITIONS: Record<string, [number, number]> = {
  461: [44.269, 6.63], 760: [44.812, 4.024], 712: [44.812, 4.024], 709: [44.591, 3.959], 346: [48.821, -1.102], 388: [46.194, -1.184],
  28: [48.486, -2.52], 54: [44.651, 5.403], 469: [48.444, 1.818], 221: [44.065, 3.925], 51: [47.213, 0.827], 267: [45.341, 6.129],
  698: [45.131, 5.535], 137: [44.557, 3.132], 10: [48.959, -1.417], 484: [48.954, 7.64], 483: [48.954, 7.64], 611: [46.973, -0.823],
  53: [42.711, 2.89], 146: [42.686, 2.937], 100: [43.919, 5.059], 5: [48.629, 2.431], 48: [44.669, 3.453], 217: [46.261, -0.531],
};

const normaliser = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[-'’]/g, ' ')
    .replace(/\bSAINTE\b/g, 'STE')
    .replace(/\bSAINT\b/g, 'ST')
    .replace(/\s+/g, ' ')
    .trim();

const pages = new Map<string, { lu: number; html: Promise<string> }>();
function lirePage(chemin: string): Promise<string> {
  const garde = pages.get(chemin);
  if (garde && Date.now() - garde.lu < CACHE_MS) return garde.html;
  const html = fetch(`${BASE}${chemin}`, { headers: { 'User-Agent': AGENT }, cache: 'no-store', signal: AbortSignal.timeout(20_000) }).then(async (r) => {
    if (!r.ok) throw new Error(`Météo-Ciel ${chemin} : ${r.status}`);
    return new TextDecoder('windows-1252').decode(await r.arrayBuffer());
  });
  html.catch(() => pages.delete(chemin));
  pages.set(chemin, { lu: Date.now(), html });
  if (pages.size > 400) for (const [k, v] of pages) if (Date.now() - v.lu > CACHE_MS) pages.delete(k);
  return html;
}

let communes: Promise<Record<string, [string, number, number, number][]>> | null = null;
const lireCommunes = () => (communes ??= readFile(path.join(process.cwd(), 'public/geo/communes.json'), 'utf8').then((t) => JSON.parse(t)));

function situer(code: string, nom: string, liste: [string, number, number, number][]): [number, number] | null {
  if (POSITIONS[code]) return POSITIONS[code];
  const complet = normaliser(nom);
  const debut = normaliser(nom.split(/\s+-\s+|\s*\/\s*|\s*\(/)[0]);
  let choix: [string, number, number, number] | null = null;
  for (const c of liste) {
    const n = normaliser(c[0]);
    if (n === complet) return [c[1], c[2]];
    if (n === debut || complet.startsWith(`${n} `)) if (!choix || n.length > normaliser(choix[0]).length) choix = c;
  }
  return choix ? [choix[1], choix[2]] : null;
}

/** Tous les postes hors réseau Météo-France que l'on sait placer sur la carte. */
export async function postesManquants(): Promise<PosteManquant[]> {
  const [rafales, pluies, com] = await Promise.all([
    lirePage('/obs/classement.php?mode=21&all=1&u2=1&ua=1&ud=1'),
    lirePage('/obs/classement.php?mode=32&all=1&u2=1&ud=1&ua=1'),
    lireCommunes(),
  ]);
  const postes = new Map<string, PosteManquant>();
  for (const [html, champ] of [[rafales, 'rafale24'], [pluies, 'pluie24']] as const) {
    for (const m of html.matchAll(/code2=(\d+)'><i>([^<]+?)\s*\((\w{2,3})\)(?:<\/[^>]+>)*<\/a><\/td><td[^>]*>\s*(-?\d+(?:[.,]\d+)?)\s*(?:km\/h|mm)/g)) {
      const [, code, nomLu, d, valeur] = m;
      let p = postes.get(code);
      if (!p) {
        const nom = nomLu.replace(/&#0?39;/g, '’').replace(/&amp;/g, '&').trim();
        const dep = d.padStart(2, '0');
        const pos = situer(code, nom, com[dep] ?? []);
        if (!pos) continue;
        p = { code, nom, dep, lat: pos[0], lon: pos[1], rafale24: null, pluie24: null };
        postes.set(code, p);
      }
      p[champ] = Number(valeur.replace(',', '.'));
    }
  }
  if (!postes.size) throw new Error('Météo-Ciel : aucun poste lu dans les classements');
  return [...postes.values()].sort((a, b) => a.dep.localeCompare(b.dep) || a.nom.localeCompare(b.nom, 'fr'));
}

interface LigneHoraire {
  t: number;
  temperature: number | null;
  rafale: number | null;
  pluie: number | null;
}

const texteDe = (cellule: string) => cellule.replace(/<img[^>]*'\);"[^>]*>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;?/g, ' ').replace(/\s+/g, ' ').trim();

/** Tableau horaire d'une page : heure de Paris, température, rafale maximale et pluie de l'heure écoulée. */
export function lireTableau(html: string, jour: string): LigneHoraire[] {
  const lignes: LigneHoraire[] = [];
  for (const m of html.matchAll(/<tr[^>]*>\s*<td[^>]*>\s*(\d{1,2})\s*h\s*<\/td>([\s\S]*?)<\/tr>/g)) {
    // Colonnes : temps, température, humidité, point de rosée, humidex, windchill, direction, vent (rafales), pression, précipitations.
    const c = m[2].split('</td>');
    if (c.length < 10) continue;
    const temperature = texteDe(c[1]).match(/^(-?\d+(?:\.\d+)?)\s*(?:°|&deg;)\s*C/);
    const vent = texteDe(c[7]);
    const rafale = vent.match(/\((\d+(?:\.\d+)?)\s*km\/h\)/);
    const pluie = texteDe(c[9]);
    const mm = pluie.match(/^(\d+(?:\.\d+)?)\s*mm/);
    lignes.push({
      t: instantParis(jour, Number(m[1])),
      temperature: temperature ? Number(temperature[1]) : null,
      rafale: rafale ? Number(rafale[1]) : null,
      pluie: mm ? Number(mm[1]) : /^(aucune|traces)/i.test(pluie) ? 0 : null,
    });
  }
  return lignes;
}

const lireAltitude = (html: string) => {
  const m = html.match(/<small>\s*\(\s*(-?\d+)\s*m\s*\)/);
  return m ? Number(m[1]) : null;
};
/** « Température Maxi. (6h-6h UTC) » : première valeur du bandeau des extrêmes. */
const lireMaxi = (html: string) => {
  const m = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').match(/Maxi\. \(6h-6h UTC\)[\s\S]{0,250}?Ensoleillement \(0h-0h UTC\)\s*(-?\d+(?:\.\d+)?)\s*(?:°|&deg;)\s*C/);
  return m ? Number(m[1]) : null;
};

function cheminJour(code: string, jour: string): string {
  const [a, m, j] = jour.split('-').map(Number);
  // Météo-Ciel numérote les mois à partir de 0. Le jour même : page sans date.
  return `/temps-reel/obs_villes.php?code2=${code}${jour === jourParis(Date.now()) ? '' : `&jour2=${j}&mois2=${m - 1}&annee2=${a}`}`;
}

/**
 * Valeur d'un poste sur la période de l'affiche (`debut` exclu, `fin` comprise) : plus forte rafale, cumul de pluie, dernière température
 * (deux heures au plus) ou maximale de la journée climatologique (6 h UTC → 6 h UTC).
 */
export async function valeurPoste(code: string, grandeur: GrandeurPoste, debut: number, fin: number): Promise<ValeurPoste> {
  if (grandeur === 'maxi') {
    const html = await lirePage(cheminJour(code, new Date(debut).toISOString().slice(0, 10)));
    const v = lireMaxi(html);
    return { code, v: v != null && v > -45 && v < 56 ? v : null, h: null, alt: lireAltitude(html) };
  }
  const jours = [...new Set([jourParis(debut + H), jourParis(fin)])];
  const html = await Promise.all(jours.map((j) => lirePage(cheminJour(code, j))));
  const lignes = html.flatMap((h, i) => lireTableau(h, jours[i])).filter((l) => l.t > debut && l.t <= fin);
  const alt = lireAltitude(html[html.length - 1]);
  let v: number | null = null;
  let quand: number | null = null;
  for (const l of lignes) {
    if (grandeur === 'rafales' && l.rafale != null && l.rafale <= 320 && (v == null || l.rafale > v)) {
      v = l.rafale;
      quand = l.t;
    }
    if (grandeur === 'pluie' && l.pluie != null && l.pluie <= 250) v = Math.round(((v ?? 0) + l.pluie) * 10) / 10;
    if (grandeur === 'direct' && l.temperature != null && l.temperature > -45 && l.temperature < 56 && (quand == null || l.t > quand)) {
      v = l.temperature;
      quand = l.t;
    }
  }
  return { code, v: grandeur === 'rafales' && v != null ? Math.round(v) : v, h: quand ? new Date(quand).toISOString() : null, alt };
}
