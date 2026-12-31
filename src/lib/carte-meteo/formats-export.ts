/**
 * Formats d'export communs à toutes les images, tableaux et graphiques du site : Facebook/Instagram 4:5, presse en ligne 16:9,
 * stories/TikTok 9:16 et presse imprimée (300 dpi à la largeur choisie).
 */
export type IdFormatExport = '4x5' | '16x9' | '9x16' | 'print';

export interface FormatExport {
  id: IdFormatExport;
  /** Rapport largeur:hauteur, tel qu'affiché. */
  ratio: string;
  /** Usage du format. */
  usage: string;
  /** Taille de la vignette du sélecteur (pixels). */
  vignette: [number, number];
  /** Taille exportée des formats numériques (pixels) ; la presse imprimée dépend de la largeur choisie. */
  largeur: number;
  hauteur: number;
}

export const DPI_IMPRESSION = 300;
export const LARGEUR_IMPRESSION_DEFAUT_CM = 15;
export const LARGEUR_IMPRESSION_MIN_CM = 5;
export const LARGEUR_IMPRESSION_MAX_CM = 40;

export const FORMATS_EXPORT: FormatExport[] = [
  { id: '4x5', ratio: '4:5', usage: 'Facebook / Instagram', vignette: [26, 32], largeur: 1080, hauteur: 1350 },
  { id: '16x9', ratio: '16:9', usage: 'Presse en ligne', vignette: [44, 25], largeur: 1920, hauteur: 1080 },
  { id: '9x16', ratio: '9:16', usage: 'Stories / TikTok', vignette: [22, 38], largeur: 1080, hauteur: 1920 },
  // Presse imprimée : même proportion que le 4:5 ; la largeur en pixels vient de la largeur d'impression (en cm).
  { id: 'print', ratio: '4:5', usage: 'Presse imprimée', vignette: [26, 32], largeur: 1772, hauteur: 2215 },
];

/**
 * Destinations proposées en accès rapide : chacune choisit l'un des quatre formats ci-dessus (plusieurs destinations partagent un format).
 * La destination ne change rien à l'image ; elle sert au choix et au nom affiché.
 */
export const DESTINATIONS_EXPORT = [
  { id: 'presse', libelle: 'Presse', format: 'print' },
  { id: 'site', libelle: 'Site', format: '16x9' },
  { id: 'facebook', libelle: 'Facebook', format: '4x5' },
  { id: 'instagram', libelle: 'Instagram', format: '4x5' },
  { id: 'tiktok', libelle: 'TikTok', format: '9x16' },
  { id: 'youtube', libelle: 'YouTube', format: '16x9' },
  { id: 'shorts', libelle: 'Shorts', format: '9x16' },
  { id: 'tv', libelle: 'TV', format: '16x9' },
] as const satisfies readonly { id: string; libelle: string; format: IdFormatExport }[];
export type IdDestination = (typeof DESTINATIONS_EXPORT)[number]['id'];
/** Dernière destination choisie, gardée dans le navigateur. */
export const CLE_DESTINATION = 'mo:destination';
/** « 1 » quand la destination vient d'un modèle (Mes modèles) : les outils ouverts ensuite prennent son format d'office. */
export const CLE_DESTINATION_MODELE = 'mo:destination-modele';
/** Événement envoyé quand un modèle change la destination : les choix de format ouverts sur la page suivent. */
export const EVT_DESTINATION = 'mo:destination';

export interface TailleExport {
  /** Taille de l'image exportée, en pixels. */
  largeur: number;
  hauteur: number;
  /** Résolution inscrite dans le fichier (presse imprimée seulement). */
  dpi?: number;
}

/** Largeur d'impression en cm, bornée (au-delà, le navigateur ne sait plus fabriquer l'image). */
export function largeurImpressionValide(cm: number): number {
  if (!Number.isFinite(cm)) return LARGEUR_IMPRESSION_DEFAUT_CM;
  return Math.min(LARGEUR_IMPRESSION_MAX_CM, Math.max(LARGEUR_IMPRESSION_MIN_CM, cm));
}

/** Taille exportée d'un format : fixe pour le numérique, 300 dpi à la largeur choisie pour la presse imprimée. */
export function tailleExport(id: IdFormatExport, largeurCm = LARGEUR_IMPRESSION_DEFAUT_CM): TailleExport {
  const f = FORMATS_EXPORT.find((x) => x.id === id) ?? FORMATS_EXPORT[0];
  if (f.id === 'print') {
    const largeur = Math.round((largeurImpressionValide(largeurCm) / 2.54) * DPI_IMPRESSION);
    return { largeur, hauteur: Math.round((largeur * 5) / 4), dpi: DPI_IMPRESSION };
  }
  return { largeur: f.largeur, hauteur: f.hauteur };
}

/** Texte de la vignette : taille en pixels (et largeur d'impression pour la presse imprimée). */
export function libelleTaille(id: IdFormatExport, largeurCm = LARGEUR_IMPRESSION_DEFAUT_CM): string {
  const t = tailleExport(id, largeurCm);
  return id === 'print' ? `${String(largeurImpressionValide(largeurCm)).replace('.', ',')} cm de large · ${t.largeur} × ${t.hauteur} px, ${DPI_IMPRESSION} dpi` : `${t.largeur} × ${t.hauteur} px`;
}

/** Suffixe de nom de fichier d'un format (« 4x5 », « presse-15cm »). */
export function suffixeFichier(id: IdFormatExport, largeurCm = LARGEUR_IMPRESSION_DEFAUT_CM): string {
  return id === 'print' ? `presse-${String(largeurImpressionValide(largeurCm)).replace('.', ',')}cm` : id;
}

/** Un format propre à un outil (ancien format conservé), proposé après les quatre formats communs. */
export interface FormatSupplementaire {
  id: string;
  /** Titre court de la vignette (« Carré 1:1 »). */
  titre: string;
  /** Taille en pixels, affichée sous le titre. */
  detail: string;
  vignette: [number, number];
}

/**
 * Pour les images dessinées directement sur un canevas : taille logique du dessin (en pixels) et échelle d'export.
 * Presse imprimée : le dessin du 4:5 (1080 × 1350) est refait à l'échelle voulue, donc net, sans agrandissement après coup.
 */
export function tailleCanevas(id: IdFormatExport, largeurCm = LARGEUR_IMPRESSION_DEFAUT_CM): { l: number; h: number; echelle: number; dpi?: number } {
  const t = tailleExport(id, largeurCm);
  if (id === 'print') return { l: 1080, h: 1350, echelle: t.largeur / 1080, dpi: t.dpi };
  return { l: t.largeur, h: t.hauteur, echelle: 1 };
}
