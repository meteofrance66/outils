/**
 * « Tour météo » : une ville après l'autre, le temps du jour (picto, maxi, mini). France : les 13 capitales régionales dans l'ordre
 * d'un tour ; région ou grande zone : une grande ville par département ; département : six communes bien réparties.
 * Calcul pur : le choix des villes, l'ordre du parcours et les textes. Le serveur fournit la prévision de chaque ville.
 */
import type { CasesClimat } from './fiche-climat';
import { pictoDepuisCodeMeteo } from './pictos';

export interface VilleTour {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
}

/** Prévision du jour d'une ville. */
export interface PrevisionTour {
  code: number | null;
  tx: number | null;
  tn: number | null;
  pluie: number | null;
  rafale: number | null;
}

export interface DonneesTour {
  /** AAAA-MM-JJ, heure de Paris. */
  jour: string;
  previsions: PrevisionTour[];
  source: string;
}

export type EtapeTour = VilleTour & PrevisionTour;

export interface Tour {
  jour: string;
  /** « samedi 2 janvier ». */
  date: string;
  /** « en France », « dans les Pyrénées-Orientales »… */
  lieu: string;
  france: boolean;
  etapes: EtapeTour[];
  source: string;
}

/** Les capitales régionales, dans l'ordre du tour (dans le sens des aiguilles d'une montre, depuis Paris). */
export const TOUR_DE_FRANCE: VilleTour[] = [
  { nom: 'Paris', dep: '75', lat: 48.857, lon: 2.352 },
  { nom: 'Lille', dep: '59', lat: 50.629, lon: 3.057 },
  { nom: 'Strasbourg', dep: '67', lat: 48.573, lon: 7.752 },
  { nom: 'Dijon', dep: '21', lat: 47.322, lon: 5.041 },
  { nom: 'Lyon', dep: '69', lat: 45.764, lon: 4.836 },
  { nom: 'Marseille', dep: '13', lat: 43.296, lon: 5.37 },
  { nom: 'Ajaccio', dep: '2A', lat: 41.919, lon: 8.738 },
  { nom: 'Toulouse', dep: '31', lat: 43.604, lon: 1.444 },
  { nom: 'Bordeaux', dep: '33', lat: 44.838, lon: -0.579 },
  { nom: 'Nantes', dep: '44', lat: 47.218, lon: -1.554 },
  { nom: 'Rennes', dep: '35', lat: 48.117, lon: -1.678 },
  { nom: 'Rouen', dep: '76', lat: 49.443, lon: 1.099 },
  { nom: 'Orléans', dep: '45', lat: 47.902, lon: 1.909 },
];

const rad = Math.PI / 180;
/** Distance (km). */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6371;
}

/** Les villes dans l'ordre donné (les plus importantes d'abord), en gardant `ecart` km entre deux villes ; au plus `n`. */
export function villesEspacees(candidates: VilleTour[], n: number, ecart: number): VilleTour[] {
  const l: VilleTour[] = [];
  for (const c of candidates) {
    if (l.length >= n) break;
    if (l.some((v) => v.nom === c.nom || distanceKm(v, c) < ecart)) continue;
    l.push(c);
  }
  return l;
}

/** Ordre du parcours : de la ville la plus au nord, toujours vers la plus proche qui reste. */
export function ordreDuTour(villes: VilleTour[]): VilleTour[] {
  if (villes.length < 3) return villes;
  const reste = [...villes];
  let i = reste.reduce((k, v, j) => (v.lat > reste[k].lat ? j : k), 0);
  const l: VilleTour[] = [];
  while (reste.length) {
    const v = reste.splice(i, 1)[0];
    l.push(v);
    i = reste.reduce((k, w, j) => (distanceKm(v, w) < distanceKm(v, reste[k]) ? j : k), 0);
  }
  // Puis on décroise le trajet : un tronçon inversé tant que le parcours raccourcit (2-opt, premier point fixe).
  for (let encore = true, tours = 0; encore && tours < 50; tours++) {
    encore = false;
    for (let a = 1; a < l.length - 1; a++)
      for (let b = a + 1; b < l.length; b++) {
        const avant = distanceKm(l[a - 1], l[a]) + (b + 1 < l.length ? distanceKm(l[b], l[b + 1]) : 0);
        const apres = distanceKm(l[a - 1], l[b]) + (b + 1 < l.length ? distanceKm(l[a], l[b + 1]) : 0);
        if (apres < avant - 0.01) {
          l.splice(a, b - a + 1, ...l.slice(a, b + 1).reverse());
          encore = true;
        }
      }
  }
  return l;
}

/** « de Paris », « du Barcarès », « des Angles », « de La Rochelle ». */
export function deVille(nom: string): string {
  if (/^Le /.test(nom)) return `du ${nom.slice(3)}`;
  if (/^Les /.test(nom)) return `des ${nom.slice(4)}`;
  return /^[AEIOUYÉÈÂÎH]/i.test(nom) ? `d’${nom}` : `de ${nom}`;
}
/** « à Paris », « au Barcarès », « aux Angles ». */
export function aVille(nom: string): string {
  if (/^Le /.test(nom)) return `au ${nom.slice(3)}`;
  if (/^Les /.test(nom)) return `aux ${nom.slice(4)}`;
  return `à ${nom}`;
}

const JOURS = 'dimanche lundi mardi mercredi jeudi vendredi samedi'.split(' ');
const MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ');
export function dateTour(j: string): string {
  const d = new Date(`${j}T12:00:00Z`);
  const n = d.getUTCDate();
  return `${JOURS[d.getUTCDay()]} ${n === 1 ? '1er' : n} ${MOIS[d.getUTCMonth()]}`;
}
/** « 15,1 », « -2,3 », jamais « -0,0 ». */
export const virgule = (x: number) => (Object.is(Math.round(x * 10) / 10, -0) ? 0 : x).toFixed(1).replace('.', ',').replace(/^-(0,0)$/, '$1');
export const degres = (x: number | null) => (x == null ? '–' : `${virgule(x)}°C`);

export function calculerTour(villes: VilleTour[], d: DonneesTour, lieu: string, france: boolean): Tour | null {
  const etapes = villes.map((v, i) => ({ ...v, ...(d.previsions[i] ?? { code: null, tx: null, tn: null, pluie: null, rafale: null }) })).filter((e) => e.tx != null && e.tn != null);
  if (etapes.length < 2) return null;
  return { jour: d.jour, date: dateTour(d.jour), lieu, france, etapes, source: d.source };
}

/** Picto en relief du temps du jour (jeu Alertes Météo ramené aux scènes dessinées). */
export function pictoTour(code: number | null): string {
  const p = pictoDepuisCodeMeteo(code, 'alertes');
  const proche: Record<string, string> = { 'am:bruine': 'am:pluie-faible', 'am:pluie-verglacante': 'am:pluie', 'am:neige-faible': 'am:neige', 'am:averses-gris': 'am:averses' };
  return proche[p] ?? p;
}
/** Emoji du temps, pour le texte des réseaux. */
export const emojiTour = (code: number | null) => pictoDepuisCodeMeteo(code, 'emoji');

/** Temps en clair, sous le nom de la ville. */
export function cielTour(code: number | null): string {
  if (code == null || code === 0) return 'Grand soleil';
  if (code === 1) return 'Beau temps';
  if (code === 2) return 'Éclaircies';
  if (code === 3) return 'Ciel couvert';
  if (code === 45 || code === 48) return 'Brouillard';
  if (code >= 51 && code <= 55) return 'Bruine';
  if (code === 56 || code === 57 || code === 66 || code === 67) return 'Pluie verglaçante';
  if (code >= 61 && code <= 65) return code === 65 ? 'Forte pluie' : 'Pluie';
  if (code >= 80 && code <= 82) return 'Averses';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Neige';
  if (code >= 95) return 'Orages';
  return 'Nuages et pluie';
}

const extreme = (t: Tour, cle: 'tx' | 'tn', plus: boolean) => t.etapes.reduce((a, b) => (((b[cle] as number) > (a[cle] as number)) === plus ? b : a));

export function titreTour(t: Tour): string {
  return t.france ? 'Le tour de France de la météo' : `La météo ville par ville ${t.lieu}`;
}
export function sousTour(t: Tour): string {
  const a = t.etapes[0].nom;
  const b = t.etapes[t.etapes.length - 1].nom;
  return `${t.date[0].toUpperCase()}${t.date.slice(1)} : ${t.etapes.length} villes, ${deVille(a)} ${aVille(b)}`;
}
export function sourceTour(t: Tour): string {
  return `Prévisions ${t.source}. Temps dominant de la journée, maxi et mini.`;
}

export function casesTour(t: Tour): CasesClimat {
  const chaud = extreme(t, 'tx', true);
  const froid = extreme(t, 'tn', false);
  const mouille = t.etapes.reduce((a, b) => ((b.pluie ?? 0) > (a.pluie ?? 0) ? b : a));
  const annee: CasesClimat['annee'] = [
    { nom: 'Le plus doux', valeur: chaud.nom, detail: `${degres(chaud.tx)} de maxi`, ton: 'chaleur' },
    { nom: 'Le plus froid', valeur: froid.nom, detail: `${degres(froid.tn)} de mini`, ton: 'gel' },
  ];
  if ((mouille.pluie ?? 0) >= 1) annee.push({ nom: 'Le plus arrosé', valeur: mouille.nom, detail: `${virgule(mouille.pluie!)} mm`, ton: 'pluie' });
  return { annee, jours: [], records: [] };
}

export function texteTour(t: Tour): string {
  const chaud = extreme(t, 'tx', true);
  const froid = extreme(t, 'tn', false);
  const lignes = t.etapes.map((e) => `${emojiTour(e.code)} ${e.nom} : ${degres(e.tn)} au petit matin, ${degres(e.tx)} l’après-midi`);
  return [
    `🗺️ ${titreTour(t)}, ${t.date} :`,
    '',
    ...lignes,
    '',
    `🌡️ Le plus doux : ${chaud.nom} avec ${degres(chaud.tx)}. ❄️ Le plus froid au lever du jour : ${froid.nom} avec ${degres(froid.tn)}.`,
    '',
    'Et chez vous, quel temps fait-il ? 👇',
  ].join('\n');
}
