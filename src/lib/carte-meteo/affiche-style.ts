import type { Zone } from './projection-france';
import { tailleExport } from './formats-export';

/**
 * Style commun des affiches d'observations (températures, radar, vidéos) : formats (mise en page de chaque format) et habillages (couleurs).
 */

export type IdFormat = '4x5' | '16x9' | '9x16' | 'print';

/**
 * Mise en page d'un format : taille logique de l'affiche (exportée à la taille réelle du réseau), zone où la France est ajustée,
 * cadre où se placent les bulles et les noms de villes, bloc de texte du haut (titre, sous-titre, pastilles) et pied (légende, source).
 * Le titre est toujours en haut ; en 16:9 le texte occupe la colonne de gauche et la carte la droite.
 */
export interface Mise {
  id: IdFormat;
  libelle: string;
  reseau: string;
  ratio: string;
  L: number;
  H: number;
  france: Zone;
  cadre: Zone;
  texte: { x: number; y: number; w: number; titre: number; interligne: number; sous: number };
  pied: { x: number; w: number; bas: number; legende: number };
  /** Taille de la vignette du sélecteur. */
  vignette: [number, number];
}

export const MISES: Mise[] = [
  {
    id: '4x5', libelle: '4:5', reseau: 'Facebook / Instagram', ratio: '4:5', L: 800, H: 1000,
    france: { gauche: 0, haut: 318, droite: 800, bas: 850 }, cadre: { gauche: 0, haut: 312, droite: 800, bas: 856 },
    texte: { x: 48, y: 30, w: 704, titre: 46, interligne: 54, sous: 20 }, pied: { x: 48, w: 704, bas: 20, legende: 560 }, vignette: [26, 32],
  },
  {
    id: '16x9', libelle: '16:9', reseau: 'Presse en ligne', ratio: '16:9', L: 1280, H: 720,
    france: { gauche: 570, haut: 24, droite: 1200, bas: 696 }, cadre: { gauche: 484, haut: 10, droite: 1276, bas: 710 },
    texte: { x: 48, y: 44, w: 426, titre: 46, interligne: 54, sous: 21 }, pied: { x: 48, w: 426, bas: 36, legende: 390 }, vignette: [44, 25],
  },
  {
    id: '9x16', libelle: '9:16', reseau: 'Stories / TikTok', ratio: '9:16', L: 720, H: 1280,
    france: { gauche: 0, haut: 384, droite: 720, bas: 1030 }, cadre: { gauche: 0, haut: 378, droite: 720, bas: 1040 },
    texte: { x: 48, y: 90, w: 624, titre: 44, interligne: 52, sous: 22 }, pied: { x: 48, w: 624, bas: 116, legende: 520 }, vignette: [22, 39],
  },
  {
    id: 'print', libelle: 'Presse imprimée', reseau: 'Presse imprimée', ratio: '4:5', L: 800, H: 1000,
    france: { gauche: 0, haut: 318, droite: 800, bas: 850 }, cadre: { gauche: 0, haut: 312, droite: 800, bas: 856 },
    texte: { x: 48, y: 30, w: 704, titre: 46, interligne: 54, sous: 20 }, pied: { x: 48, w: 704, bas: 20, legende: 560 }, vignette: [26, 32],
  },
];
/** Taille exportée : pixels, rapport à la taille logique et résolution (imprimé : 300 dpi à la largeur choisie). */
export function tailleSortie(m: Mise, largeurCm: number): { largeur: number; hauteur: number; ratio: number; dpi?: number } {
  const t = tailleExport(m.id, largeurCm);
  return { largeur: t.largeur, hauteur: t.hauteur, ratio: t.largeur / m.L, dpi: t.dpi };
}


/**
 * Habillage (couleurs) de l'affiche : fond de carte (mers, pays voisins, frontières), textes et encadrés. Les couleurs des températures
 * (palette météo) ne changent jamais : seul ce qui les entoure change.
 */
export type IdHabillage = 'journal' | 'chaud' | 'marine';
export interface Habillage {
  id: IdHabillage;
  libelle: string;
  /** Mers et océans (fond de l'affiche). */
  mer: string;
  /** Terre de la France quand aucun champ coloré ne la recouvre (vue radar). */
  france: string;
  /** Pays voisins, frontières internationales, contour de la France (trait sous le champ coloré), traits des départements. */
  terres: string;
  frontieres: string;
  contourFrance: string | null;
  departements: { couleur: string; opacite: number };
  /** Textes principaux et secondaires, signature, source. */
  titre: string;
  secondaire: string;
  source: string;
  signature: string;
  /** Texte des repères de la légende. */
  reperes: string;
  /** Texte d'une bulle sur teinte claire (sur teinte sombre : blanc). */
  encreSurClair: string;
  /** Encadrés : date (fond, texte, séparateur) et pastilles (fond, bord, texte, icônes). */
  date: { fond: string; texte: string; trait: string };
  puce: { fond: string; bord: string; texte: string };
  /** Bulles : bord, et mince anneau qui les détache d'un fond clair. */
  bordBulle: string;
  anneauBulle: string | null;
  /** Traits et points de station, noms de villes (remplissage, halo), nom des stations (ombre ou halo). */
  trait: { couleur: string; opacite: number };
  point: { fond: string; bord: string };
  ville: { fond: string; halo: string };
  ombreNom: string;
  /** Contour de la barre de légende. */
  contourLegende: string;
  surlignage: { bleu: string; jaune: string; texte: string };
}
export const HABILLAGES: Record<IdHabillage, Habillage> = {
  // Style des infographies de grands journaux : fonds clairs et neutres, textes anthracite, la France seule en couleurs.
  journal: {
    id: 'journal', libelle: 'Journal', mer: '#F5F3EE', france: '#FFFFFF', terres: '#D5D4CF', frontieres: '#A5A49D', contourFrance: '#A5A49D', departements: { couleur: '#ffffff', opacite: 0.4 },
    titre: '#202020', secondaire: '#525252', source: '#525252', signature: '#111111', reperes: '#202020', encreSurClair: '#202020',
    date: { fond: '#FFFFFF', texte: '#202020', trait: '#D5D4CF' }, puce: { fond: '#FFFFFF', bord: '#D5D4CF', texte: '#202020' },
    bordBulle: '#ffffff', anneauBulle: 'rgba(32,32,32,0.35)', trait: { couleur: '#202020', opacite: 0.75 }, point: { fond: '#ffffff', bord: '#202020' },
    ville: { fond: '#202020', halo: '#F5F3EE' }, ombreNom: '0 0 3px #F5F3EE, 0 0 3px #F5F3EE, 0 0 6px #F5F3EE', contourLegende: '#A5A49D',
    surlignage: { bleu: '#a4d6f9', jaune: '#ffd23f', texte: '#202020' },
  },
  // Rendu plus chaleureux : tons ivoire, sable et brun, sans bleu.
  chaud: {
    id: 'chaud', libelle: 'Chaleureux', mer: '#EFE6D8', france: '#F8F4EC', terres: '#D2C0A8', frontieres: '#A28F78', contourFrance: '#6F5D49', departements: { couleur: '#ffffff', opacite: 0.4 },
    titre: '#2E2A26', secondaire: '#5C5044', source: '#5C5044', signature: '#2E2A26', reperes: '#2E2A26', encreSurClair: '#2E2A26',
    date: { fond: '#F8F4EC', texte: '#2E2A26', trait: '#D2C0A8' }, puce: { fond: '#F8F4EC', bord: '#D2C0A8', texte: '#2E2A26' },
    bordBulle: '#F8F4EC', anneauBulle: 'rgba(46,42,38,0.35)', trait: { couleur: '#2E2A26', opacite: 0.75 }, point: { fond: '#F8F4EC', bord: '#2E2A26' },
    ville: { fond: '#2E2A26', halo: '#EFE6D8' }, ombreNom: '0 0 3px #EFE6D8, 0 0 3px #EFE6D8, 0 0 6px #EFE6D8', contourLegende: '#A28F78',
    surlignage: { bleu: '#b8d2e2', jaune: '#f2cf7a', texte: '#2E2A26' },
  },
  // Ancien rendu (fond bleu nuit), conservé.
  marine: {
    id: 'marine', libelle: 'Bleu nuit', mer: '#0b152e', france: '#26396a', terres: '#1b2a4d', frontieres: '#344a76', contourFrance: null, departements: { couleur: '#ffffff', opacite: 0.3 },
    titre: '#ffffff', secondaire: '#c3cee5', source: '#8fa0c2', signature: '#ffffff', reperes: '#dfe8f8', encreSurClair: '#0d1b3a',
    date: { fond: '#ffffff', texte: '#172145', trait: '#b9c2d8' }, puce: { fond: 'rgba(14,26,56,0.78)', bord: 'rgba(255,255,255,0.28)', texte: '#ffffff' },
    bordBulle: 'rgba(255,255,255,0.9)', anneauBulle: null, trait: { couleur: '#ffffff', opacite: 0.92 }, point: { fond: '#ffffff', bord: '#0b152e' },
    ville: { fond: '#ffffff', halo: 'rgba(8,16,40,0.6)' }, ombreNom: '0 1px 3px rgba(0,0,0,0.7)', contourLegende: 'rgba(255,255,255,0.18)',
    surlignage: { bleu: '#a4d6f9', jaune: '#ffd23f', texte: '#0f2347' },
  },
};
