/**
 * Texte à publier avec l'image, la vidéo ou le GIF de la neige en 3D : la neige du secteur, puis lieu par lieu, comme le tableau sous l'affiche.
 */
import { typographieFr } from '@/lib/carte-meteo/affiche-textes';
import { ecrireNeige } from './calcul';
import type { GenreLieu, Lieu3D } from './secteurs';

type Epaisseur = { bas: number; haut: number | null };
export interface LigneNeige3D {
  l: Lieu3D;
  /** Neige aujourd'hui (neige au sol) ; début de la prévision. */
  debut: Epaisseur;
  /** Neige à la fin de la prévision. */
  fin: Epaisseur;
}

const PICTOS: Record<GenreLieu, string> = { ski: '⛷️', sommet: '🏔️', col: '⛰️', ville: '🏘️' };
/** Au plus tant de lieux dans le texte : les plus importants, dans l'ordre du secteur. */
export const LIEUX_TEXTE = 12;

const neige = (n: Epaisseur) => {
  const s = ecrireNeige(n);
  return s === '0 cm' ? 'pas de neige' : s;
};
const altitude = (l: Lieu3D) => `${l.alt}${l.haut ? ` à ${l.haut}` : ''} m`;
const minuscule = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function texteNeige3D(o: { auSol: boolean; ou: string; sousTitre: string; jourFin: string; lignes: LigneNeige3D[]; source: string }): string {
  const { auSol, ou, sousTitre, jourFin, source } = o;
  const lignes = o.lignes.slice(0, LIEUX_TEXTE);
  const tete = `${auSol ? '❄️ Neige au sol' : '🌨️ Neige fraîche attendue'} ${ou}${sousTitre ? ` : ${minuscule(sousTitre)}` : ''}.`;
  const lieux = lignes.map(({ l, debut, fin }) => {
    const [a, b] = [neige(debut), neige(fin)];
    const valeur = !auSol || a === b ? (a === b && b !== 'pas de neige' ? `${b}, sans changement` : b) : `${a} → ${b}`;
    return `${PICTOS[l.genre]} ${l.nom} (${altitude(l)}) : ${valeur}`;
  });
  return typographieFr([
    tete,
    [auSol ? `📍 Aujourd’hui → ${jourFin} :` : `📍 Lieu par lieu, d’ici ${jourFin} :`, ...lieux].join('\n'),
    auSol
      ? '⚠️ C’est une estimation : l’épaisseur change beaucoup selon le vent, l’ombre et la pente. Pour les pistes, voyez le bulletin de la station.'
      : '⚠️ 1 mm d’eau compté pour 1 cm de neige : moins en neige lourde et mouillée, davantage en neige poudreuse.',
    source,
  ].join('\n\n'));
}
