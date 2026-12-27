import { listeEnClair } from './liste';
import { typographieFr } from './affiche-textes';
import { distanceKm } from './radar';

/** « Températures de deux journées » : la maximale ou la minimale de deux jours qui se suivent, ville par ville, et l'écart. */
export type Mesure2J = 'x' | 'n';
export interface Ville2J { nom: string; dep: string; x: [number | null, number | null]; n: [number | null, number | null] }
export interface DeuxJours {
  /** Les deux dates (AAAA-MM-JJ). */
  jours: [string, string];
  /** Jour du calendrier au moment du calcul, et heure de Paris. */
  aujourdhui: string;
  heure: number;
  /** Modèles moyennés pour la prévision. */
  modeles: string[];
  villes: Ville2J[];
}
export interface Ligne2J { nom: string; dep: string; a: number; b: number; ecart: number }
export type Tri2J = 'ecart' | 'temperature' | 'nom';
export const TRIS_2J: [Tri2J, string][] = [['ecart', 'Plus gros écarts d’abord'], ['temperature', 'De la plus haute à la plus basse'], ['nom', 'Ordre alphabétique']];
export const NB_2J = [10, 15, 20, 30];

export const cleVille = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\bst(e?)\b/g, 'saint$1');
type Lieu2J = { nom: string; lat: number; lon: number; alt: number | null };
/**
 * Mesure d'une ville : la station qui porte son nom (18 km et 300 m de dénivelé au plus), sinon la voisine la plus comparable, où 25 m de
 * dénivelé comptent comme 1 km (15 km et une note de 16 au plus) : Thuir, en plaine, ne prend pas la mesure de Caixas, 250 m plus haut.
 */
export function mesureDeVille(stations: (Lieu2J & { v: number })[], ville: Lieu2J): number | null {
  let mieux: { v: number; note: number } | null = null;
  for (const s of stations) {
    if (Math.abs(s.lat - ville.lat) > 0.17 || Math.abs(s.lon - ville.lon) > 0.26) continue;
    const km = distanceKm(ville.lat, ville.lon, s.lat, s.lon);
    const denivele = ville.alt != null && s.alt != null ? Math.abs(s.alt - ville.alt) : 0;
    const memeNom = ` ${cleVille(s.nom)} `.includes(` ${cleVille(ville.nom)} `);
    const ecart = km + denivele / 25;
    if (memeNom ? km > 18 || denivele > 300 : km > 15 || ecart > 16) continue;
    const note = ecart - (memeNom ? 100 : 0);
    if (!mieux || note < mieux.note) mieux = { v: s.v, note };
  }
  return mieux?.v ?? null;
}

const midi = (d: string) => new Date(`${d}T12:00:00Z`);
export const jourSemaine = (d: string) => midi(d).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'UTC' });
const quantieme = (d: string) => (Number(d.slice(8)) === 1 ? '1er' : String(Number(d.slice(8))));
export const jourCourt2J = (d: string) => `${jourSemaine(d)} ${quantieme(d)}`;
export const jourEntier = (d: string) => `${jourSemaine(d)} ${quantieme(d)} ${midi(d).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' })}`;
export const deg = (v: number) => `${v < 0 ? '−' : ''}${Math.abs(v)}°C`;
export const ecartTexte = (e: number) => (e === 0 ? 'pareil' : `${e > 0 ? '+' : '−'}${Math.abs(e)}°C`);

/** Températures arrondies au degré, écart entre les deux valeurs écrites ; Perpignan est toujours gardée quand elle est dans la zone. */
export function lignes2J(d: DeuxJours, mesure: Mesure2J, nb: number, tri: Tri2J): Ligne2J[] {
  const toutes = d.villes.flatMap((v): Ligne2J[] => {
    const [a, b] = v[mesure];
    if (a == null || b == null) return [];
    // « −0 » n'existe pas.
    const [ra, rb] = [Math.round(a) + 0, Math.round(b) + 0];
    return [{ nom: v.nom, dep: v.dep, a: ra, b: rb, ecart: rb - ra }];
  });
  const gardees = toutes.slice(0, nb);
  const perpignan = toutes.find((v) => v.nom === 'Perpignan');
  if (perpignan && !gardees.includes(perpignan)) gardees[gardees.length - 1] = perpignan;
  const alpha = (u: Ligne2J, v: Ligne2J) => u.nom.localeCompare(v.nom, 'fr');
  return gardees.sort((u, v) => (tri === 'nom' ? alpha(u, v) : tri === 'temperature' ? v.b - u.b || v.a - u.a || alpha(u, v) : Math.abs(v.ecart) - Math.abs(u.ecart) || v.ecart - u.ecart || v.b - u.b || alpha(u, v)));
}

const nomMesure = (m: Mesure2J) => (m === 'x' ? 'maximales' : 'minimales');
export const titre2J = (d: DeuxJours, m: Mesure2J) => typographieFr(`Températures ${nomMesure(m)}\n${jourSemaine(d.jours[0])} et ${jourSemaine(d.jours[1])}`);
/** Bilan des villes montrées : « Plus forte baisse : Lyon, −6°C… ». */
export function sous2J(l: Ligne2J[], d: DeuxJours): string {
  const plus = l.reduce((m, v) => (v.ecart > m.ecart ? v : m), l[0]);
  const moins = l.reduce((m, v) => (v.ecart < m.ecart ? v : m), l[0]);
  const parts = [plus.ecart > 0 ? `Plus forte hausse : ${plus.nom}, ${ecartTexte(plus.ecart)}` : '', moins.ecart < 0 ? `Plus forte baisse : ${moins.nom}, ${ecartTexte(moins.ecart)}` : ''].filter(Boolean);
  if (Math.abs(moins.ecart) > plus.ecart) parts.reverse();
  return typographieFr(parts.length ? parts.join(' · ') : `Aucun changement ${jourSemaine(d.jours[1])} dans ces villes`);
}
/** La valeur du jour même est mesurée une fois l'heure de l'extrême passée. */
export const mesuree = (d: DeuxJours, i: 0 | 1, m: Mesure2J) => d.jours[i] < d.aujourdhui || (d.jours[i] === d.aujourdhui && d.heure >= (m === 'x' ? 17 : 9));
/** « Maximales relevées de 7 h à 7 h le lendemain » (8 h en été) : la journée de Météo-France. */
function journee2J(d: DeuxJours, m: Mesure2J): string {
  if (m !== 'x' || !mesuree(d, 0, m)) return '';
  const h = Number(new Date(`${d.jours[0]}T06:00:00Z`).toLocaleString('fr-FR', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Paris' }).replace(/\D/g, ''));
  return ` Maximales de ${h} h à ${h} h le lendemain.`;
}
export function source2J(d: DeuxJours, m: Mesure2J): string {
  const [a, b] = [mesuree(d, 0, m), mesuree(d, 1, m)];
  if (!a && !b) return typographieFr(`Prévisions : moyenne ${listeEnClair(d.modeles)}. Écart entre les valeurs arrondies au degré.`);
  if (a && b && d.jours[1] < d.aujourdhui) return typographieFr(`Mesures de Météo-France.${journee2J(d, m)} Écart entre les valeurs arrondies au degré.`);
  const nature = ([0, 1] as const).map((i) => `${jourSemaine(d.jours[i])} : ${(i ? b : a) ? `mesures de Météo-France${d.jours[i] === d.aujourdhui ? `, provisoires à ${d.heure} h` : ''}` : 'prévision'}`);
  const prevu = !a || !b;
  return typographieFr(`${nature.join(' ; ')}.${prevu && d.modeles.length ? ` Prévision : moyenne ${listeEnClair(d.modeles)}.` : ''}${journee2J(d, m)} Écart entre les valeurs arrondies au degré.`.replace(/^./, (c) => c.toUpperCase()));
}
export function texte2J(l: Ligne2J[], d: DeuxJours, m: Mesure2J, lieu: string): string {
  const [a, b] = d.jours;
  const moy = l.reduce((t, v) => t + v.ecart, 0) / l.length;
  const verbe = mesuree(d, 1, m) ? 'Il a fait' : 'Il fera';
  const sens = Math.abs(moy) < 0.5 ? `Peu de changement ${jourSemaine(b)}` : `${verbe} ${moy > 0 ? 'plus' : 'moins'} doux ${jourSemaine(b)} que ${jourSemaine(a)}`;
  return typographieFr([
    `🌡️ Températures ${nomMesure(m)} ${lieu} : ${jourEntier(a)} et ${jourEntier(b)}`,
    `${sens} : ${moy >= 0 ? '+' : '−'}${Math.abs(moy).toFixed(1).replace('.', ',')}°C en moyenne sur ${l.length} villes. ${sous2J(l, d)}.`,
    l.map((v) => `${v.ecart > 0 ? '🔺' : v.ecart < 0 ? '🔻' : '➖'} ${v.nom} : ${deg(v.a)} puis ${deg(v.b)} (${ecartTexte(v.ecart)})`).join('\n'),
    source2J(d, m),
  ].join('\n\n'));
}
