/**
 * Texte IA des cartes infos : données d'une carte envoyées à /api/carte-meteo/texte/ pour que Claude rédige le texte qui
 * l'accompagne. Seuls ces champs (bornés) sont transmis au modèle : pas de texte libre de l'utilisateur.
 */

/** `narration` : texte parlé d'une vidéo (lu à voix haute), sans parenthèse, ni terres ni mer. */
/** « reseaux » / « reseauxCourt » : publication pour les réseaux sociaux, avec emojis et hashtags (les seuls formats qui gardent les emojis). */
export type FormatTexte = 'court' | 'long' | 'tiktok' | 'narration' | 'reseaux' | 'reseauxCourt';

export interface RubriqueTexte {
  /** Phénomène (« Températures maximales », « Rafales »…). */
  nom: string;
  unite: string;
  /** Sens du classement : les valeurs les plus hautes ou les plus basses en tête. */
  sens: 'plus hautes' | 'plus basses';
  classement: { lieu: string; departement?: string; valeur: number }[];
  /** Mot placé devant le lieu dans le texte automatique (« à » par défaut ; « pour » pour une période ou une zone). */
  preposition?: string;
  /** Écart à une référence : le signe + est écrit devant les valeurs positives. */
  ecart?: boolean;
  /** Décimales des valeurs (0 à 2) ; une par défaut. Deux pour les écarts de la température mondiale (+1,55°C). */
  decimales?: number;
  stats?: { nombre: number; min: number; max: number; moyenne: number };
}

export interface CarteTexte {
  /** Nature de la carte : prévision (modèle), bilan des stations, projection climatique, synthèse. */
  type: string;
  titre: string;
  periode: string;
  zone: string;
  source: string;
  rubriques: RubriqueTexte[];
  /** Ligne ajoutée telle quelle à la fin du texte (auto ou IA), hors rédaction : crédit de la musique d'une vidéo. */
  mention?: string;
}

/** Ajoute la mention de la carte (crédit de la musique…) à la fin d'un texte rédigé. */
export const avecMention = (texte: string, carte: CarteTexte | null) => (carte?.mention && texte ? `${texte.trimEnd()}\n\n${carte.mention}` : texte);

export interface DemandeTexte {
  format: FormatTexte;
  carte: CarteTexte;
}

const texte = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');
const nombre = (v: unknown, decimales = 1): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10 ** decimales) / 10 ** decimales : null);

/** Valide et borne une demande reçue (côté serveur) ; null si elle est inutilisable. */
export function lireDemandeTexte(brut: unknown): DemandeTexte | null {
  if (!brut || typeof brut !== 'object') return null;
  const d = brut as Record<string, unknown>;
  const c = (d.carte ?? {}) as Record<string, unknown>;
  const rubriques = (Array.isArray(c.rubriques) ? c.rubriques : []).slice(0, 6).flatMap((r): RubriqueTexte[] => {
    if (!r || typeof r !== 'object') return [];
    const x = r as Record<string, unknown>;
    const decimales = typeof x.decimales === 'number' && [0, 1, 2].includes(x.decimales) ? x.decimales : 1;
    const classement = (Array.isArray(x.classement) ? x.classement : []).slice(0, 8).flatMap((l) => {
      const ligne = (l ?? {}) as Record<string, unknown>;
      const valeur = nombre(ligne.valeur, decimales);
      const lieu = texte(ligne.lieu, 60);
      return valeur == null || !lieu ? [] : [{ lieu, departement: texte(ligne.departement, 4) || undefined, valeur }];
    });
    const s = (x.stats ?? null) as Record<string, unknown> | null;
    const stats =
      s && [s.nombre, s.min, s.max, s.moyenne].every((v) => nombre(v) != null)
        ? { nombre: nombre(s.nombre)!, min: nombre(s.min, decimales)!, max: nombre(s.max, decimales)!, moyenne: nombre(s.moyenne, decimales)! }
        : undefined;
    const nom = texte(x.nom, 60);
    return nom && classement.length ? [{ nom, unite: texte(x.unite, 70), sens: x.sens === 'plus basses' ? 'plus basses' : 'plus hautes', ...(x.ecart === true ? { ecart: true } : {}), ...(decimales !== 1 ? { decimales } : {}), classement, stats }] : [];
  });
  if (rubriques.length === 0) return null;
  return {
    format: d.format === 'long' || d.format === 'tiktok' || d.format === 'narration' || d.format === 'reseaux' || d.format === 'reseauxCourt' ? d.format : 'court',
    carte: {
      type: texte(c.type, 200),
      titre: texte(c.titre, 120),
      periode: texte(c.periode, 160),
      zone: texte(c.zone, 80),
      source: texte(c.source, 200),
      rubriques,
    },
  };
}

/**
 * Chiffres suivis d'une unité que le texte rédigé donne alors que les données envoyées ne les ont pas, à l'arrondi près de ce qui
 * est écrit (« 18,7°C » pour 18,74, « 21°C » pour 20,6, « 8 mm » pour 7,7) : moyenne inventée, arrondi de travers. Sont admis les
 * valeurs des rubriques, leurs écarts deux à deux dans une rubrique (« 5,3 jours de moins »), leurs statistiques et les nombres
 * écrits dans les libellés (titre, période, source, lieux). `jours` : vérifier aussi « N jours », valeurs des séries climatologiques
 * (sur une carte, « sur 7 jours » est une durée).
 */
export function chiffresAbsents(texte: string, carte: CarteTexte, { jours = false } = {}): string[] {
  const libelles = [carte.titre, carte.periode, carte.zone, carte.source, ...carte.rubriques.flatMap((r) => [r.nom, r.unite, ...r.classement.map((l) => l.lieu)])].join(' ');
  const admis = [
    ...carte.rubriques.flatMap((r) => {
      const v = r.classement.map((l) => l.valeur);
      return [...v, ...v.flatMap((x, i) => v.slice(i + 1).map((y) => Math.abs(x - y))), ...(r.stats ? [r.stats.min, r.stats.max, r.stats.moyenne] : [])];
    }),
    ...[...libelles.matchAll(/\d+(?:[,.]\d+)?/g)].map((m) => Number(m[0].replace(',', '.'))),
    // Avec leur signe (« −31 % » dans un titre), sauf un tiret entre deux nombres ou deux mots.
    ...[...libelles.matchAll(/(?<![\p{L}\d])[−-](\d+(?:[,.]\d+)?)/gu)].map((m) => -Number(m[1].replace(',', '.'))),
  ];
  const unites = jours ? '°C|mm|cm|%|km/h|jours?' : '°C|mm|cm|%|km/h';
  const motif = new RegExp(`(?<![\\d,.])([+\\-−]?)(\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+|\\d+)(?:,(\\d+))?\\s?(?:${unites})(?![\\p{L}\\d])`, 'gu');
  const absents: string[] = [];
  for (const m of texte.matchAll(motif)) {
    const signe = m[1] === '+' ? 1 : m[1] ? -1 : 0;
    const n = Number(`${m[2].replace(/\D/g, '')}.${m[3] ?? '0'}`) * (signe || 1);
    const marge = 0.5 * 10 ** -(m[3]?.length ?? 0) + 1e-9;
    // Sans signe écrit, « 6,2°C sous zéro » peut répondre à −6,2 : on compare aussi à la valeur absolue.
    const proche = (v: number) => Math.abs(v - n) <= marge || (!signe && Math.abs(Math.abs(v) - n) <= marge);
    const ecrit = m[0].trim();
    if (!admis.some(proche) && !absents.includes(ecrit)) absents.push(ecrit);
  }
  return absents;
}

/** Statistiques d'une série de valeurs (nombre de points, extrêmes, moyenne). */
export function statsDe(valeurs: number[]): RubriqueTexte['stats'] {
  if (valeurs.length === 0) return undefined;
  return {
    nombre: valeurs.length,
    min: Math.min(...valeurs),
    max: Math.max(...valeurs),
    moyenne: Math.round((valeurs.reduce((a, b) => a + b, 0) / valeurs.length) * 10) / 10,
  };
}

/**
 * Filet de sécurité sur le texte rédigé : aucune virgule décimale devant une unité (« 7,7 mm » devient « 8 mm »). Les températures
 * gardent leur décimale (valeur observée exacte : « 18,7°C »), sauf `temperatures: true` (narration, où « 20,5 » devient « 21 »).
 * Une quantité de pluie ou de neige non nulle ne tombe jamais à 0 (« 0,4 mm » devient « 1 mm »).
 */
export function sansDecimales(texte: string, { temperatures = false } = {}): string {
  const unites = temperatures ? /(\d+)[,.](\d+)(\s*)(mm|cm|°C|°|km\/h|m\/s|hPa|%)/g : /(\d+)[,.](\d+)(\s*)(mm|cm|km\/h|m\/s|hPa|%)/g;
  return texte.replace(unites, (_m, entier: string, decimales: string, espace: string, unite: string) => {
    const valeur = Number(`${entier}.${decimales}`);
    const arrondi = Math.round(valeur);
    return `${arrondi === 0 && valeur > 0 && (unite === 'mm' || unite === 'cm') ? 1 : arrondi}${espace}${unite}`;
  });
}

/**
 * Filet de sécurité d'un texte parlé : jamais de parenthèse ni de crochet. Un numéro de département entre parenthèses disparaît,
 * toute autre précision est fondue dans la phrase entre deux virgules (« Perpignan (ciel dégagé) » devient « Perpignan, ciel dégagé »).
 */
export function sansParentheses(texte: string): string {
  return texte
    .replace(/\s*[([]\s*\d{1,3}[AB]?\s*[)\]]/g, '')
    .replace(/\s*[([]([^()[\]]*)[)\]]/g, ', $1,')
    .replace(/[()[\]]/g, '')
    .replace(/,(\s*,)+/g, ',')
    .replace(/\s+,/g, ',')
    .replace(/,\s*([.!?…])/g, '$1')
    .replace(/,\s*$/gm, '')
    .replace(/[ 	]{2,}/g, ' ')
    .trim();
}

/** Texte de narration tel qu'il est proposé : nettoyé comme les autres textes, puis sans parenthèse. */
export function nettoyerNarration(texte: string): string {
  return sansParentheses(collerDegres(sansDecimales(sansIcones(texte), { temperatures: true })));
}

/**
 * Règle de tous les textes du site : jamais d'espace entre le nombre et « °C » (« 18,7°C »), virgule décimale française devant « °C »
 * (« 18.7°C » devient « 18,7°C »).
 */
export function collerDegres(texte: string): string {
  return texte.replace(/(\d)[   ]*°[   ]*C\b/g, '$1°C').replace(/(\d+)\.(\d+)°C/g, '$1,$2°C');
}

function sansIcones(texte: string): string {
  return texte
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{FE0F}\u{200D}]/gu, '')
    .replace(/[ 	]{2,}/g, ' ')
    .replace(/^[ 	]+|[ 	]+$/gm, '')
    .trim();
}

/**
 * Carte de prévision (ou projection climatique) : ses températures s'écrivent arrondies à l'entier. Les cartes d'observations
 * (« Observations… », « Bilan… », relevés) gardent la valeur exacte. Les cartes de prévision se déclarent toutes par « Prévision… ».
 */
export function estPrevision(type: string): boolean {
  return /pr[ée]vision|projection/i.test(type);
}

/**
 * Texte tel qu'il est publié : sans emoji ni pictogramme (même si l'IA en met), sans virgule décimale (pluie, vent…), « °C » collé
 * au nombre. Températures : arrondies pour une prévision (`arrondirTemperatures`), valeur exacte pour des observations.
 */
export function nettoyerTexte(texte: string, { arrondirTemperatures = false, garderEmojis = false } = {}): string {
  return collerDegres(sansDecimales(garderEmojis ? texte.trim() : sansIcones(texte), { temperatures: arrondirTemperatures }));
}
