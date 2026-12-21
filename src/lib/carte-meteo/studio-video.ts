/**
 * Studio vidéo météo : description d'un projet de montage (couverture, séquences, conclusion, bandeau permanent) et dessin de chaque image
 * sur un canevas. Module indépendant du moteur de prévisions : il ne fait que mettre en scène des images, animations et vidéos importées.
 * Aucune donnée météo n'est produite ici ; les modèles de projet ne contiennent que des titres génériques, sans chiffres.
 */

import { DESCENTE, jouerEnBoucle, MONTEE } from './video-musique';

export type FormatStudio = 'paysage' | 'portrait' | 'carre' | 'insta';
export const FORMATS_STUDIO: Record<FormatStudio, { nom: string; L: number; H: number }> = {
  paysage: { nom: 'YouTube / TV (16:9, 1920×1080)', L: 1920, H: 1080 },
  portrait: { nom: 'TikTok / Reels / Shorts (9:16, 1080×1920)', L: 1080, H: 1920 },
  carre: { nom: 'Carré (1:1, 1080×1080)', L: 1080, H: 1080 },
  insta: { nom: 'Instagram portrait (4:5, 1080×1350)', L: 1080, H: 1350 },
};

export type StyleBandeau = 'info' | 'bulletin' | 'evenement' | 'catalan';
export const STYLES_BANDEAU: Record<StyleBandeau, { nom: string; mention: string; region: string }> = {
  info: { nom: 'Chaîne d’information premium', mention: 'MÉTÉO INFO', region: 'FRANCE' },
  bulletin: { nom: 'Bulletin moderne', mention: 'MÉTÉO', region: 'PRÉVISIONS' },
  evenement: { nom: 'Événement majeur', mention: 'POINT MÉTÉOROLOGIQUE', region: 'ANALYSE ET PRÉVISIONS' },
  catalan: { nom: 'Pays catalan', mention: 'MÉTÉO 66', region: 'PAYS CATALAN' },
};

export type TransitionStudio = 'fondu' | 'glisse-g' | 'glisse-v' | 'zoom' | 'balayage' | 'revelation' | 'jt' | 'logo' | 'coupe';
export const TRANSITIONS: Record<TransitionStudio, string> = {
  fondu: 'Fondu enchaîné',
  'glisse-g': 'Glissement horizontal',
  'glisse-v': 'Glissement vertical',
  zoom: 'Zoom progressif',
  balayage: 'Balayage lumineux',
  revelation: 'Révélation progressive',
  jt: 'Volet journal télévisé',
  logo: 'Passage par le logo',
  coupe: 'Coupe franche',
};

export type Cadrage = 'ajuste' | 'plein' | 'zoom' | 'cote';
export const CADRAGES: Record<Cadrage, string> = {
  ajuste: 'Ajusté (rien n’est coupé)',
  plein: 'Plein cadre (bords coupés)',
  zoom: 'Zoom lent sur l’image',
  cote: 'Côte à côte (2 images)',
};

export type Vigilance = '' | 'jaune' | 'orange' | 'rouge';
export const COULEUR_VIGILANCE: Record<Exclude<Vigilance, ''>, string> = { jaune: '#ffe100', orange: '#ff8c00', rouge: '#e0191b' };

export interface SequenceStudio {
  id: string;
  /** Nom du fichier importé (clé du média), vide si aucun. */
  media: string;
  /** Second média, pour le cadrage côte à côte. */
  media2: string;
  duree: number;
  titre: string;
  texte: string;
  transition: TransitionStudio;
  cadrage: Cadrage;
  /** Vitesse de lecture des vidéos et GIF. */
  vitesse: number;
  /** Lecture en boucle (sinon : arrêt sur la dernière image). */
  boucle: boolean;
  vigilance: Vigilance;
  /** Texte lu par la voix de synthèse pendant la séquence. */
  narration: string;
}

export interface CouvertureStudio {
  actif: boolean;
  media: string;
  duree: number;
  titre: string;
  sousTitre: string;
  periode: string;
  zone: string;
  narration: string;
}

export interface ConclusionStudio {
  actif: boolean;
  media: string;
  duree: number;
  titre: string;
  texte: string;
  narration: string;
}

export interface AudioStudio {
  /** Voix off : aucune, fichier enregistré, ou voix de synthèse (un texte par séquence). */
  mode: 'aucune' | 'fichier' | 'synthese';
  voixId: string;
  vitesse: number;
  /** Décalage (s) du début du fichier de voix off après le début de la première séquence. */
  decalageFichier: number;
  /** Les séquences s'allongent pour laisser finir la voix de synthèse. */
  calerSurVoix: boolean;
  volumeVoix: number;
  volumeMusique: number;
  volumeJingle: number;
}

export interface ProjetStudio {
  version: 1;
  nom: string;
  format: FormatStudio;
  style: StyleBandeau;
  mention: string;
  region: string;
  /** Titre principal permanent : seul le texte secondaire change d'une séquence à l'autre. Vide : titre de chaque séquence. */
  titreFixe: string;
  /** Texte défilant sous le bandeau (vide : pas de défilement). */
  defilant: string;
  logoId: string;
  /** Fond d'écran de toute la vidéo (nom d'un média : fichier, fond ou photo de la bibliothèque), vide : dégradé du style. */
  fond: string;
  /** Part de noir posée sur le fond d'écran (0 à 0,7) pour garder le bandeau et les cartes lisibles. */
  fondVoile: number;
  fps: 25 | 30;
  qualite: 'hd' | '4k';
  couverture: CouvertureStudio;
  sequences: SequenceStudio[];
  conclusion: ConclusionStudio;
  audio: AudioStudio;
}

export function nouvelId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function nouvelleSequence(partiel: Partial<SequenceStudio> = {}): SequenceStudio {
  return {
    id: nouvelId(),
    media: '',
    media2: '',
    duree: 6,
    titre: '',
    texte: '',
    transition: 'fondu',
    cadrage: 'ajuste',
    vitesse: 1,
    boucle: true,
    vigilance: '',
    narration: '',
    ...partiel,
  };
}

export function projetVide(): ProjetStudio {
  return {
    version: 1,
    nom: 'Nouvelle vidéo météo',
    format: 'paysage',
    style: 'info',
    mention: STYLES_BANDEAU.info.mention,
    region: STYLES_BANDEAU.info.region,
    titreFixe: '',
    defilant: '',
    logoId: 'aucun',
    fond: '',
    fondVoile: 0.25,
    fps: 30,
    qualite: 'hd',
    couverture: { actif: true, media: '', duree: 4, titre: 'La météo', sousTitre: 'Les dernières tendances météorologiques', periode: '', zone: '', narration: '' },
    sequences: [nouvelleSequence({ titre: 'Situation générale', texte: 'Les dernières tendances météorologiques' })],
    conclusion: { actif: true, media: '', duree: 4, titre: 'Restez informés', texte: 'Retrouvez toutes nos prévisions sur alertes-meteo.com', narration: '' },
    audio: { mode: 'aucune', voixId: 'el-daniel', vitesse: 1, decalageFichier: 0.5, calerSurVoix: true, volumeVoix: 1, volumeMusique: 0.35, volumeJingle: 0.8 },
  };
}

/** Relit un projet enregistré (JSON) en complétant les champs manquants ; null s'il n'est pas reconnu. */
export function lireProjet(brut: unknown): ProjetStudio | null {
  if (!brut || typeof brut !== 'object') return null;
  const p = brut as Partial<ProjetStudio>;
  if (p.version !== 1 || !Array.isArray(p.sequences)) return null;
  const base = projetVide();
  return {
    ...base,
    ...p,
    format: p.format && p.format in FORMATS_STUDIO ? p.format : base.format,
    style: p.style && p.style in STYLES_BANDEAU ? p.style : base.style,
    couverture: { ...base.couverture, ...(p.couverture ?? {}) },
    conclusion: { ...base.conclusion, ...(p.conclusion ?? {}) },
    audio: { ...base.audio, ...(p.audio ?? {}) },
    sequences: p.sequences.map((s) => nouvelleSequence({ ...s, id: s.id || nouvelId() })),
  } as ProjetStudio;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Modèles de projet : uniquement des titres et textes génériques, que l'on complète avec ses propres cartes et données.

export interface ModeleStudio {
  id: string;
  nom: string;
  appliquer: (p: ProjetStudio) => ProjetStudio;
}

function modele(id: string, nom: string, style: StyleBandeau | null, couverture: [string, string], seqs: [string, string, Partial<SequenceStudio>?][]): ModeleStudio {
  return {
    id,
    nom,
    appliquer: (p) => ({
      ...p,
      nom,
      ...(style ? { style, mention: style === p.style ? p.mention : STYLES_BANDEAU[style].mention, region: style === p.style ? p.region : STYLES_BANDEAU[style].region } : {}),
      couverture: { ...p.couverture, actif: true, titre: couverture[0], sousTitre: couverture[1] },
      sequences: seqs.map(([titre, texte, reste]) => nouvelleSequence({ titre, texte, ...(reste ?? {}) })),
    }),
  };
}

export const MODELES_STUDIO: ModeleStudio[] = [
  modele('jour', 'Météo du jour', null, ['La météo du jour', 'Ce qui vous attend aujourd’hui'], [
    ['Ce matin', 'Le temps au lever du jour'],
    ['Cet après-midi', 'Évolution au fil de la journée'],
    ['Températures', 'Les maximales attendues'],
    ['Vent', 'Les rafales attendues'],
  ]),
  modele('demain', 'Météo de demain', null, ['La météo de demain', 'Les prévisions pour la journée'], [
    ['Demain matin', 'Le temps au réveil'],
    ['Demain après-midi', 'Évolution au fil de la journée'],
    ['Températures', 'Minimales et maximales'],
    ['Vent et pluie', 'Ce qu’il faut prévoir'],
  ]),
  modele('weekend', 'Météo du week-end', null, ['La météo du week-end', 'Samedi et dimanche'], [
    ['Samedi', 'Le temps de la journée'],
    ['Dimanche', 'Le temps de la journée'],
    ['Températures', 'Minimales et maximales du week-end'],
    ['La semaine prochaine', 'Les premières tendances'],
  ]),
  modele('tendance', 'Tendance à 7 jours', 'bulletin', ['Prévisions à 7 jours', 'Analyse des dernières sorties des modèles'], [
    ['Prévisions à 7 jours', 'Analyse des dernières sorties des modèles'],
    ['Températures', 'Évolution jour après jour'],
    ['Précipitations', 'Les jours les plus arrosés'],
    ['Comparaison des modèles', 'Ce que montrent les différents modèles', { cadrage: 'cote' }],
    ['Ce qu’il faut retenir', 'La tendance de la semaine'],
  ]),
  modele('tendance15', 'Tendance à 15 jours', 'bulletin', ['Tendance à 15 jours', 'Les grandes lignes de la quinzaine'], [
    ['La semaine prochaine', 'Les grandes lignes'],
    ['La semaine suivante', 'Une tendance encore incertaine'],
    ['Comparaison des modèles', 'Les scénarios possibles', { cadrage: 'cote' }],
    ['Ce qu’il faut retenir', 'Une tendance à confirmer'],
  ]),
  modele('tempete', 'Risque de tempête', 'info', ['Risque de tempête', 'Les dernières tendances météorologiques'], [
    ['Risque de tempête', 'Les dernières tendances météorologiques', { transition: 'balayage' }],
    ['Situation générale', 'Une dépression se creuse', { transition: 'glisse-g' }],
    ['Le jet stream', 'Un courant d’altitude très actif', { transition: 'zoom' }],
    ['Rafales attendues', 'Les zones les plus exposées', { transition: 'jt', vigilance: 'orange' }],
    ['Comparaison des modèles', 'Ce que montrent les différents modèles', { cadrage: 'cote', transition: 'revelation' }],
    ['Précipitations', 'Les cumuls attendus', { transition: 'fondu' }],
    ['Ce qu’il faut retenir', 'Restez informés des vigilances', { transition: 'balayage' }],
  ]),
  modele('mediterraneen', 'Épisode méditerranéen', 'evenement', ['Épisode méditerranéen', 'Évolution des conditions météorologiques'], [
    ['Situation à surveiller', 'Évolution des conditions météorologiques', { vigilance: 'orange' }],
    ['Flux de sud-est', 'Des remontées humides depuis la mer'],
    ['Cumuls de pluie', 'Les secteurs les plus exposés'],
    ['Vigilances', 'Les départements concernés', { vigilance: 'orange' }],
    ['Ce qu’il faut retenir', 'Prudence sur les routes'],
  ]),
  modele('neige', 'Épisode neigeux', 'evenement', ['Épisode neigeux', 'Neige attendue en montagne et en plaine'], [
    ['Situation à surveiller', 'Arrivée de l’air froid', { vigilance: 'jaune' }],
    ['Limite pluie-neige', 'Jusqu’où descendra la neige'],
    ['Hauteurs de neige', 'Les secteurs les plus concernés'],
    ['Ce qu’il faut retenir', 'Prudence sur les routes'],
  ]),
  modele('canicule', 'Canicule', 'evenement', ['Fortes chaleurs', 'Un épisode de chaleur durable'], [
    ['Situation à surveiller', 'La chaleur s’installe', { vigilance: 'orange' }],
    ['Maximales', 'Les températures de l’après-midi'],
    ['Nuits', 'Les minimales restent élevées'],
    ['Ce qu’il faut retenir', 'Les bons gestes face à la chaleur'],
  ]),
  modele('catalan', 'Météo du Pays catalan', 'catalan', ['La météo des Pyrénées-Orientales', 'Du littoral méditerranéen au Canigou'], [
    ['La météo des Pyrénées-Orientales', 'Du littoral méditerranéen au Canigou'],
    ['Plaine du Roussillon', 'Le temps sur la plaine et le littoral'],
    ['Montagne', 'Le temps sur le Canigou et la Cerdagne'],
    ['Vent', 'La Tramontane'],
    ['Ce qu’il faut retenir', 'Les prochains jours'],
  ]),
  modele('bilan', 'Bilan météo', 'bulletin', ['Bilan météo', 'Retour sur la période écoulée'], [
    ['Températures', 'Comparées aux normales'],
    ['Précipitations', 'Les cumuls relevés'],
    ['Records', 'Les valeurs marquantes'],
    ['Ce qu’il faut retenir', 'Le bilan en bref'],
  ]),
];

// ---------------------------------------------------------------------------------------------------------------------------------
// Géométrie et thèmes

export interface Geometrie {
  L: number;
  H: number;
  /** Hauteur du bandeau permanent. */
  hb: number;
  /** Zone principale, au-dessus du bandeau (environ 85 % de la hauteur). */
  zone: { x: number; y: number; w: number; h: number };
  portrait: boolean;
  /** Unité : 1 pour un côté court de 1080 px. */
  u: number;
}

export function geometrie(L: number, H: number): Geometrie {
  const portrait = L < H;
  const hb = Math.round(portrait ? H * 0.13 : H * 0.15);
  return { L, H, hb, zone: { x: 0, y: 0, w: L, h: H - hb }, portrait, u: Math.min(L, H) / 1080 };
}

interface Theme {
  fond: [string, string];
  accent: string;
}
const THEMES: Record<StyleBandeau, Theme> = {
  info: { fond: ['#10244d', '#050b1a'], accent: '#ffd34d' },
  bulletin: { fond: ['#0d3b7a', '#061a38'], accent: '#8ec9ff' },
  evenement: { fond: ['#1c1c1c', '#050505'], accent: '#ffcc00' },
  catalan: { fond: ['#2a1a14', '#0d0a08'], accent: '#ffd200' },
};
export const couleurAccent = (s: StyleBandeau) => THEMES[s].accent;

const TITRE = '"Montserrat Meteo", Montserrat, "Arial Black", Arial, sans-serif';
const TEXTE = '"Inter Meteo", Inter, Arial, sans-serif';
const police = (poids: number, taille: number, famille = TITRE) => `${poids} ${Math.round(taille)}px ${famille}`;

const borne = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const doux = (x: number) => {
  const v = borne(x);
  return v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2;
};
const sortie = (x: number) => 1 - (1 - borne(x)) ** 3;

/** Taille de police et découpage en lignes pour que `texte` tienne en largeur `maxW` sur `nbMax` lignes au plus. */
export function ajusterLignes(ctx: CanvasRenderingContext2D, texte: string, maxW: number, poids: number, tMax: number, tMin: number, nbMax: number, famille = TITRE): { taille: number; lignes: string[] } {
  const mots = texte.split(/\s+/).filter(Boolean);
  let taille = tMax;
  for (; taille >= tMin; taille *= 0.94) {
    ctx.font = police(poids, taille, famille);
    const lignes: string[] = [];
    let ligne = '';
    let ok = true;
    for (const mot of mots) {
      const essai = ligne ? `${ligne} ${mot}` : mot;
      if (ctx.measureText(essai).width <= maxW) ligne = essai;
      else {
        if (ligne) lignes.push(ligne);
        ligne = mot;
        if (ctx.measureText(mot).width > maxW) ok = false;
      }
    }
    if (ligne) lignes.push(ligne);
    if (ok && lignes.length <= nbMax) return { taille, lignes };
  }
  ctx.font = police(poids, tMin, famille);
  return { taille: tMin, lignes: [texte] };
}

/** Une ligne de texte réduite pour tenir en largeur. */
function ligneAjustee(ctx: CanvasRenderingContext2D, texte: string, x: number, y: number, maxW: number, poids: number, taille: number, famille = TITRE) {
  ctx.font = police(poids, taille, famille);
  const w = ctx.measureText(texte).width;
  if (w > maxW && w > 0) ctx.font = police(poids, (taille * maxW) / w, famille);
  ctx.fillText(texte, x, y);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Images à dessiner

export interface Dessinable {
  source: CanvasImageSource;
  w: number;
  h: number;
}

/** Image contenue (mode « ajusté ») ou couvrante dans un rectangle, avec un facteur de zoom autour du centre. */
function dessinerDans(ctx: CanvasRenderingContext2D, d: Dessinable, x: number, y: number, w: number, h: number, couvrir: boolean, zoom = 1) {
  if (!d.w || !d.h) return;
  const e = (couvrir ? Math.max(w / d.w, h / d.h) : Math.min(w / d.w, h / d.h)) * zoom;
  const dw = d.w * e;
  const dh = d.h * e;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(d.source, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function fondTheme(ctx: CanvasRenderingContext2D, g: Geometrie, style: StyleBandeau, fond?: Dessinable | null, voile = 0) {
  const [a, b] = THEMES[style].fond;
  const grad = ctx.createRadialGradient(g.L * 0.35, g.H * 0.3, 0, g.L * 0.5, g.H * 0.5, Math.hypot(g.L, g.H) * 0.7);
  grad.addColorStop(0, a);
  grad.addColorStop(1, b);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, g.L, g.H);
  if (fond) {
    dessinerDans(ctx, fond, 0, 0, g.L, g.H, true);
    if (voile > 0) {
      ctx.fillStyle = `rgba(0,0,0,${Math.min(0.7, voile)})`;
      ctx.fillRect(0, 0, g.L, g.H);
    }
  }
}

function cadreManquant(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, nom: string, u: number) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.setLineDash([14 * u, 10 * u]);
  ctx.lineWidth = 3 * u;
  ctx.strokeRect(x + 30 * u, y + 30 * u, w - 60 * u, h - 60 * u);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ligneAjustee(ctx, nom ? `Fichier à ajouter : ${nom}` : 'Aucune image : ajoutez un fichier', x + w / 2, y + h / 2, w - 100 * u, 600, 40 * u, TEXTE);
  ctx.restore();
}

function dessinerLogo(ctx: CanvasRenderingContext2D, logo: Dessinable & { fondBlanc?: boolean }, x: number, y: number, hauteur: number, alignDroite: boolean) {
  const w = (logo.w / logo.h) * hauteur;
  const x0 = alignDroite ? x - w : x;
  ctx.save();
  if (logo.fondBlanc) {
    const m = hauteur * 0.12;
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.roundRect(x0 - m, y - m, w + 2 * m, hauteur + 2 * m, m);
    ctx.fill();
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = hauteur * 0.12;
  }
  ctx.drawImage(logo.source, x0, y, w, hauteur);
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Scènes : couverture, séquences, conclusion

export type TypeScene = 'couverture' | 'sequence' | 'conclusion';
export interface ScenePlan {
  type: TypeScene;
  /** Clé : « couverture », « conclusion » ou identifiant de la séquence. */
  cle: string;
  /** Rang de la séquence (−1 pour couverture et conclusion). */
  rang: number;
  debut: number;
  duree: number;
  transition: TransitionStudio;
}

/** Durée (s) de la transition vers la scène `k`. */
export function dureeTransition(plan: ScenePlan[], k: number): number {
  if (k <= 0) return 0;
  const tr = plan[k].transition;
  if (tr === 'coupe') return 0;
  return Math.min(tr === 'logo' || tr === 'jt' ? 1 : 0.6, plan[k].duree / 2, plan[k - 1].duree / 2);
}

/**
 * Plan de la vidéo : couverture, séquences et conclusion bout à bout. `dureesVoix` (clé de scène → durée de la voix en s) allonge les
 * scènes trop courtes pour leur voix quand `calerSurVoix` est coché.
 */
export function planifier(p: ProjetStudio, dureesVoix: Record<string, number> = {}): { scenes: ScenePlan[]; total: number } {
  const scenes: ScenePlan[] = [];
  let t = 0;
  const duree = (cle: string, d: number) => {
    const v = p.audio.mode === 'synthese' && p.audio.calerSurVoix ? dureesVoix[cle] : undefined;
    return Math.max(0.5, v ? Math.max(d, v + DEBUT_VOIX + 0.6) : d);
  };
  const ajouter = (type: TypeScene, cle: string, rang: number, d: number, transition: TransitionStudio) => {
    scenes.push({ type, cle, rang, debut: t, duree: d, transition });
    t += d;
  };
  if (p.couverture.actif) ajouter('couverture', 'couverture', -1, duree('couverture', p.couverture.duree), 'fondu');
  p.sequences.forEach((s, i) => ajouter('sequence', s.id, i, duree(s.id, s.duree), s.transition));
  if (p.conclusion.actif) ajouter('conclusion', 'conclusion', -1, duree('conclusion', p.conclusion.duree), 'fondu');
  return { scenes, total: t };
}
/** Silence avant la voix au début de chaque scène (s). */
export const DEBUT_VOIX = 0.35;

/** Scènes à dessiner à l'instant `t` : la scène courante, et la précédente pendant une transition. */
export function scenesVisibles(plan: ScenePlan[], t: number): { k: number; tau: number; avant?: { k: number; tau: number }; p: number } {
  let k = plan.findIndex((s) => t < s.debut + s.duree);
  if (k < 0) k = plan.length - 1;
  const tau = t - plan[k].debut;
  const td = dureeTransition(plan, k);
  if (td > 0 && tau < td) return { k, tau, avant: { k: k - 1, tau: plan[k - 1].duree + tau }, p: tau / td };
  return { k, tau, p: 1 };
}

export interface Contexte {
  projet: ProjetStudio;
  plan: ScenePlan[];
  g: Geometrie;
  logo: (Dessinable & { fondBlanc?: boolean }) | null;
  /** Fond d'écran de toute la vidéo (déjà décodé), null : dégradé du style. */
  fond?: Dessinable | null;
  /** Image du média de la scène `k` (emplacement 0 ou 1) au temps local `tau`. */
  media: (k: number, emplacement: 0 | 1, tau: number) => Dessinable | null;
}

function dessinerSequence(ctx: CanvasRenderingContext2D, c: Contexte, k: number, tau: number) {
  const { g, projet } = c;
  const s = projet.sequences[c.plan[k].rang];
  const z = g.zone;
  fondTheme(ctx, g, projet.style, c.fond, projet.fondVoile);
  const m1 = c.media(k, 0, tau);
  const duree = c.plan[k].duree;
  // Côte à côte sans second fichier : la carte seule prend toute la place (au lieu d'un cadre vide à côté).
  const coteSeule = s.cadrage === 'cote' && !s.media2 && !!m1;
  if (s.cadrage === 'cote' && !coteSeule) {
    const ecart = 16 * g.u;
    const m2 = c.media(k, 1, tau);
    const pad = 24 * g.u;
    if (g.portrait) {
      const h = (z.h - ecart - 2 * pad) / 2;
      if (m1) dessinerDans(ctx, m1, z.x + pad, z.y + pad, z.w - 2 * pad, h, false);
      else cadreManquant(ctx, z.x, z.y, z.w, h + 2 * pad, s.media, g.u);
      if (m2) dessinerDans(ctx, m2, z.x + pad, z.y + pad + h + ecart, z.w - 2 * pad, h, false);
      else cadreManquant(ctx, z.x, z.y + h + ecart, z.w, h + 2 * pad, s.media2, g.u);
    } else {
      const w = (z.w - ecart - 2 * pad) / 2;
      if (m1) dessinerDans(ctx, m1, z.x + pad, z.y + pad, w, z.h - 2 * pad, false);
      else cadreManquant(ctx, z.x, z.y, w + 2 * pad, z.h, s.media, g.u);
      if (m2) dessinerDans(ctx, m2, z.x + pad + w + ecart, z.y + pad, w, z.h - 2 * pad, false);
      else cadreManquant(ctx, z.x + w + ecart, z.y, w + 2 * pad, z.h, s.media2, g.u);
    }
  } else if (m1) {
    if (s.cadrage === 'ajuste' || coteSeule) dessinerDans(ctx, m1, z.x, z.y, z.w, z.h, false);
    else dessinerDans(ctx, m1, z.x, z.y, z.w, z.h, true, s.cadrage === 'zoom' ? 1 + 0.12 * borne(tau / duree) : 1);
  } else cadreManquant(ctx, z.x, z.y, z.w, z.h, s.media, g.u);
  if (c.logo) dessinerLogo(ctx, c.logo, g.L - 28 * g.u, 26 * g.u, (g.portrait ? 110 : 95) * g.u, true);
}

function dessinerCouverture(ctx: CanvasRenderingContext2D, c: Contexte, k: number, tau: number) {
  const { g, projet } = c;
  const cv = projet.couverture;
  const duree = c.plan[k].duree;
  const m = c.media(k, 0, tau);
  fondTheme(ctx, g, projet.style, c.fond, projet.fondVoile);
  // Léger zoom progressif sur la photo (effet Ken Burns).
  if (m) dessinerDans(ctx, m, 0, 0, g.L, g.H, true, 1 + 0.08 * borne(tau / Math.max(duree, 1)));
  const voile = ctx.createLinearGradient(0, g.H * 0.25, 0, g.H);
  voile.addColorStop(0, 'rgba(0,0,0,0)');
  voile.addColorStop(1, 'rgba(0,0,0,0.82)');
  ctx.fillStyle = voile;
  ctx.fillRect(0, 0, g.L, g.H);
  if (c.logo) dessinerLogo(ctx, c.logo, 40 * g.u, 40 * g.u, (g.portrait ? 170 : 140) * g.u, false);

  const marge = (g.portrait ? 60 : 90) * g.u;
  const maxW = g.L - 2 * marge;
  const accent = THEMES[projet.style].accent;
  const titre = ajusterLignes(ctx, cv.titre.toUpperCase(), maxW, 800, (g.portrait ? 120 : 112) * g.u, 40 * g.u, 3);
  const st = cv.sousTitre ? ajusterLignes(ctx, cv.sousTitre, maxW, 600, 50 * g.u, 26 * g.u, 2, TEXTE) : { taille: 0, lignes: [] };
  const bas = [cv.periode, cv.zone].filter(Boolean).join('  •  ');
  const hTitre = titre.lignes.length * titre.taille * 1.08;
  const hSt = st.lignes.length * st.taille * 1.3;
  const hBas = bas ? 44 * g.u : 0;
  let y = g.H - (g.portrait ? 300 : 110) * g.u - hBas - hSt - hTitre;
  const apparition = (retard: number) => sortie((tau - retard) / 0.7);

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  // Étiquette du bandeau (mention) au-dessus du titre.
  let a = apparition(0.1);
  ctx.globalAlpha = a;
  ctx.font = police(800, 30 * g.u);
  const etiquette = projet.mention.toUpperCase();
  const we = ctx.measureText(etiquette).width + 36 * g.u;
  ctx.fillStyle = projet.style === 'bulletin' ? '#1565d8' : projet.style === 'evenement' ? '#d0021b' : '#c8102e';
  ctx.fillRect(marge - (1 - a) * 60 * g.u, y - 74 * g.u, we, 50 * g.u);
  ctx.fillStyle = projet.style === 'catalan' ? '#ffd200' : '#fff';
  ctx.fillText(etiquette, marge + 18 * g.u - (1 - a) * 60 * g.u, y - 64 * g.u);

  a = apparition(0.25);
  ctx.globalAlpha = a;
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18 * g.u;
  ctx.font = police(800, titre.taille);
  for (const l of titre.lignes) {
    ctx.fillText(l, marge, y + (1 - a) * 40 * g.u);
    y += titre.taille * 1.08;
  }
  a = apparition(0.45);
  ctx.globalAlpha = a;
  ctx.fillStyle = accent;
  ctx.fillRect(marge, y + 10 * g.u, Math.min(maxW, 260 * g.u) * a, 6 * g.u);
  y += 28 * g.u;
  ctx.fillStyle = '#f2f5fa';
  ctx.font = police(600, st.taille, TEXTE);
  for (const l of st.lignes) {
    ctx.fillText(l, marge, y);
    y += st.taille * 1.3;
  }
  if (bas) {
    a = apparition(0.6);
    ctx.globalAlpha = a;
    ctx.fillStyle = accent;
    ligneAjustee(ctx, bas.toUpperCase(), marge, y + 10 * g.u, maxW, 700, 34 * g.u);
  }
  ctx.restore();
}

function dessinerConclusion(ctx: CanvasRenderingContext2D, c: Contexte, k: number, tau: number) {
  const { g, projet } = c;
  const cc = projet.conclusion;
  fondTheme(ctx, g, projet.style, c.fond, projet.fondVoile);
  const m = c.media(k, 0, tau);
  if (m) {
    dessinerDans(ctx, m, 0, 0, g.L, g.H, true, 1.04);
    ctx.fillStyle = 'rgba(5,10,25,0.62)';
    ctx.fillRect(0, 0, g.L, g.H);
  }
  const a = (r: number) => sortie((tau - r) / 0.7);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  let y = g.H * (g.portrait ? 0.3 : 0.2);
  if (c.logo) {
    ctx.globalAlpha = a(0);
    const h = (g.portrait ? 300 : 240) * g.u * (0.9 + 0.1 * a(0));
    const w = (c.logo.w / c.logo.h) * h;
    dessinerLogo(ctx, c.logo, g.L / 2 - w / 2, y, h, false);
    y += h + 60 * g.u;
  }
  const marge = 80 * g.u;
  const titre = ajusterLignes(ctx, cc.titre.toUpperCase(), g.L - 2 * marge, 800, 84 * g.u, 36 * g.u, 2);
  ctx.globalAlpha = a(0.2);
  ctx.fillStyle = '#fff';
  ctx.font = police(800, titre.taille);
  for (const l of titre.lignes) {
    ctx.fillText(l, g.L / 2, y);
    y += titre.taille * 1.1;
  }
  ctx.fillStyle = THEMES[projet.style].accent;
  ctx.fillRect(g.L / 2 - 120 * g.u * a(0.3), y + 14 * g.u, 240 * g.u * a(0.3), 5 * g.u);
  y += 44 * g.u;
  if (cc.texte) {
    const t = ajusterLignes(ctx, cc.texte, g.L - 2 * marge, 600, 44 * g.u, 24 * g.u, 3, TEXTE);
    ctx.globalAlpha = a(0.4);
    ctx.fillStyle = '#e8eef8';
    ctx.font = police(600, t.taille, TEXTE);
    for (const l of t.lignes) {
      ctx.fillText(l, g.L / 2, y);
      y += t.taille * 1.3;
    }
  }
  ctx.restore();
}

function dessinerScene(ctx: CanvasRenderingContext2D, c: Contexte, k: number, tau: number) {
  const type = c.plan[k].type;
  if (type === 'couverture') dessinerCouverture(ctx, c, k, tau);
  else if (type === 'conclusion') dessinerConclusion(ctx, c, k, tau);
  else dessinerSequence(ctx, c, k, tau);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Transitions (en pixels du canevas de sortie)

function composer(ctx: CanvasRenderingContext2D, A: HTMLCanvasElement, B: HTMLCanvasElement, tr: TransitionStudio, p0: number, c: Contexte, echelle: number) {
  const W = A.width;
  const H = A.height;
  const p = doux(p0);
  ctx.save();
  switch (tr) {
    case 'glisse-g':
      ctx.drawImage(A, -p * W, 0);
      ctx.drawImage(B, (1 - p) * W, 0);
      break;
    case 'glisse-v':
      ctx.drawImage(A, 0, -p * H);
      ctx.drawImage(B, 0, (1 - p) * H);
      break;
    case 'zoom': {
      const ea = 1 + 0.25 * p;
      ctx.drawImage(A, (W - W * ea) / 2, (H - H * ea) / 2, W * ea, H * ea);
      const eb = 1.2 - 0.2 * p;
      ctx.globalAlpha = p;
      ctx.drawImage(B, (W - W * eb) / 2, (H - H * eb) / 2, W * eb, H * eb);
      break;
    }
    case 'balayage': {
      ctx.drawImage(A, 0, 0);
      const pente = H * 0.35;
      const x = -pente + p * (W + 2 * pente);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(x + pente, 0);
      ctx.lineTo(x - pente, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(B, 0, 0);
      ctx.restore();
      // Reflet lumineux le long du bord.
      const larg = W * 0.08;
      const grad = ctx.createLinearGradient(x - larg, 0, x + larg, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, `rgba(255,255,255,${0.7 * Math.sin(Math.PI * p0)})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.setTransform(1, 0, -(2 * pente) / H, 1, pente, 0);
      ctx.fillRect(x - larg, 0, 2 * larg, H);
      break;
    }
    case 'revelation': {
      ctx.drawImage(A, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2, H * 0.45, p * Math.hypot(W, H) * 0.6, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(B, 0, 0);
      ctx.restore();
      break;
    }
    case 'jt': {
      // Volet coloré qui traverse l'écran avec un liseré doré.
      const couleur = c.projet.style === 'bulletin' ? '#1565d8' : c.projet.style === 'evenement' ? '#d0021b' : '#c8102e';
      const x = p0 < 0.5 ? -W + doux(p0 * 2) * W : doux((p0 - 0.5) * 2) * W;
      ctx.drawImage(p0 < 0.5 ? A : B, 0, 0);
      ctx.fillStyle = couleur;
      ctx.fillRect(x, 0, W, H);
      ctx.fillStyle = '#d4af37';
      ctx.fillRect(p0 < 0.5 ? x + W - 10 * echelle : x - 10 * echelle, 0, 20 * echelle, H);
      if (c.logo && p0 > 0.3 && p0 < 0.7) {
        ctx.globalAlpha = Math.sin(Math.PI * (p0 - 0.3) / 0.4);
        const h = 180 * c.g.u * echelle;
        const w = (c.logo.w / c.logo.h) * h;
        ctx.drawImage(c.logo.source, x + W / 2 - w / 2, H / 2 - h / 2, w, h);
      }
      break;
    }
    case 'logo': {
      const [f1] = THEMES[c.projet.style].fond;
      const voile = p0 < 0.5 ? p0 * 2 : (1 - p0) * 2;
      ctx.drawImage(p0 < 0.5 ? A : B, 0, 0);
      ctx.globalAlpha = Math.min(1, voile * 1.2);
      ctx.fillStyle = f1;
      ctx.fillRect(0, 0, W, H);
      if (c.logo) {
        const h = 260 * c.g.u * echelle * (0.8 + 0.3 * Math.sin(Math.PI * p0));
        const w = (c.logo.w / c.logo.h) * h;
        ctx.globalAlpha = voile;
        ctx.drawImage(c.logo.source, W / 2 - w / 2, H * 0.43 - h / 2, w, h);
      }
      break;
    }
    case 'coupe':
      ctx.drawImage(B, 0, 0);
      break;
    default:
      ctx.drawImage(A, 0, 0);
      ctx.globalAlpha = p;
      ctx.drawImage(B, 0, 0);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Bandeau permanent

interface TextesBandeau {
  titre: string;
  texte: string;
}

function textesSequence(p: ProjetStudio, rang: number): TextesBandeau {
  let titre = p.titreFixe;
  if (!titre) for (let i = rang; i >= 0 && !titre; i--) titre = p.sequences[i]?.titre ?? '';
  return { titre: titre.toUpperCase(), texte: p.sequences[rang]?.texte ?? '' };
}

const DUREE_CHANGEMENT = 0.55;

/** Bloc de textes (titre, filet, texte secondaire) du bandeau, avec l'animation de changement entre deux séquences. */
function blocTextes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  t: TextesBandeau,
  ancien: TextesBandeau | null,
  p: number,
  couleurs: { titre: string; texte: string; filet: string },
  g: Geometrie,
) {
  const pad = (g.portrait ? 22 : 30) * g.u;
  const maxW = w - 2 * pad;
  const tTitre = Math.min(h * 0.4, 76 * g.u);
  const tTexte = Math.min(h * 0.24, 44 * g.u);
  const yTitre = y + h * 0.36;
  const yFilet = y + h * 0.6;
  const yTexte = y + h * 0.8;
  const ligne = (texte: string, yy: number, decal: number, alpha: number, estTitre: boolean) => {
    if (!texte || alpha <= 0) return;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = estTitre ? couleurs.titre : couleurs.texte;
    ligneAjustee(ctx, texte, x + pad, yy + decal, maxW, estTitre ? 800 : 600, estTitre ? tTitre : tTexte, estTitre ? TITRE : TEXTE);
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const d = h * 0.45;
  // Chaque texte glisse dans sa propre bande, sans passer sur le filet.
  const anime = (nouveau: string, vieux: string | undefined, yy: number, estTitre: boolean, haut: number, bas: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, haut, w, bas - haut);
    ctx.clip();
    if (ancien && p < 1 && vieux !== nouveau) {
      const q = doux(p);
      ligne(vieux ?? '', yy, -q * d, 1 - q, estTitre);
      ligne(nouveau, yy, (1 - q) * d, q, estTitre);
    } else ligne(nouveau, yy, 0, 1, estTitre);
    ctx.restore();
  };
  anime(t.titre, ancien?.titre, yTitre, true, y, yFilet - 3 * g.u);
  ctx.globalAlpha = 1;
  ctx.fillStyle = couleurs.filet;
  ctx.fillRect(x + pad, yFilet - 1.5 * g.u, Math.min(maxW, 340 * g.u), 3 * g.u);
  anime(t.texte, ancien?.texte, yTexte, false, yFilet + 3 * g.u, y + h);
  // Balayage lumineux au changement de texte.
  if (ancien && p < 1 && (ancien.titre !== t.titre || ancien.texte !== t.texte)) {
    const xl = x - w * 0.3 + p * w * 1.6;
    const grad = ctx.createLinearGradient(xl - w * 0.12, 0, xl + w * 0.12, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, `rgba(255,255,255,${0.32 * Math.sin(Math.PI * p)})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

function blocMention(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, mention: string, region: string, couleurs: { mention: string; region: string }, vigilance: Vigilance, t: number, g: Geometrie) {
  const pad = 20 * g.u;
  let x0 = x + pad;
  if (vigilance) {
    // Picto de vigilance pulsant.
    const r = Math.min(h * 0.2, 30 * g.u) * (1 + 0.08 * Math.sin(t * 2 * Math.PI * 1.1));
    const cx = x + pad + r;
    ctx.save();
    ctx.fillStyle = COULEUR_VIGILANCE[vigilance];
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3 * g.u;
    ctx.beginPath();
    ctx.arc(cx, y + h / 2, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = vigilance === 'jaune' ? '#111' : '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = police(900, r * 1.5);
    ctx.fillText('!', cx, y + h / 2 + r * 0.06);
    ctx.restore();
    x0 = cx + r + 14 * g.u;
  }
  const maxW = x + w - pad - x0;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = couleurs.mention;
  ligneAjustee(ctx, mention.toUpperCase(), x0, y + h * (region ? 0.4 : 0.5), maxW, 800, Math.min(h * 0.27, 46 * g.u));
  if (region) {
    ctx.fillStyle = couleurs.region;
    ligneAjustee(ctx, region.toUpperCase(), x0, y + h * 0.7, maxW, 700, Math.min(h * 0.17, 28 * g.u));
  }
  ctx.restore();
}

function defilement(ctx: CanvasRenderingContext2D, texte: string, x: number, y: number, w: number, h: number, t: number, fond: string, couleur: string, g: Geometrie) {
  ctx.save();
  ctx.fillStyle = fond;
  ctx.fillRect(x, y, w, h);
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.font = police(700, h * 0.52, TEXTE);
  ctx.fillStyle = couleur;
  ctx.textBaseline = 'middle';
  const ecart = '      •      ';
  const motif = texte + ecart;
  const lm = ctx.measureText(motif).width;
  // Le texte entre par la droite puis se répète sans trou.
  const parcouru = Math.max(0, t) * 140 * g.u;
  let xx = parcouru < w ? x + w - parcouru : x - ((parcouru - w) % lm);
  while (xx < x + w) {
    ctx.fillText(motif, xx, y + h / 2 + h * 0.03);
    xx += lm;
  }
  ctx.restore();
}

interface EtatBandeau {
  entree: number;
  /** Temps écoulé depuis l'arrivée du bandeau (s). */
  depuis: number;
  textes: TextesBandeau;
  ancien: TextesBandeau | null;
  p: number;
  vigilance: Vigilance;
}

function etatBandeau(c: Contexte, t: number): EtatBandeau | null {
  const seqs = c.plan.filter((s) => s.type === 'sequence');
  if (seqs.length === 0) return null;
  const premiere = seqs[0];
  const derniere = seqs[seqs.length - 1];
  const fin = derniere.debut + derniere.duree;
  if (t < premiere.debut || t > fin + 0.6) return null;
  const entree = Math.min(sortie((t - premiere.debut) / 0.7), 1 - doux((t - fin) / 0.5));
  const courante = [...seqs].reverse().find((s) => t >= s.debut) ?? premiere;
  const rang = courante.rang;
  const textes = textesSequence(c.projet, rang);
  const tau = t - courante.debut;
  const ancien = rang > 0 && tau < DUREE_CHANGEMENT ? textesSequence(c.projet, rang - 1) : null;
  return { entree, depuis: t - premiere.debut, textes, ancien, p: tau / DUREE_CHANGEMENT, vigilance: c.projet.sequences[rang]?.vigilance ?? '' };
}

function dessinerBandeau(ctx: CanvasRenderingContext2D, c: Contexte, e: EtatBandeau, t: number) {
  const { g, projet } = c;
  const style = projet.style;
  const defil = projet.defilant.trim();
  const y0 = g.H - g.hb + (1 - e.entree) * g.hb * 1.15;
  const hd = style === 'evenement' || defil ? Math.round(g.hb * 0.25) : 0;
  const hm = g.hb - hd;
  const wl = Math.round(g.portrait ? g.L * 0.34 : g.L * 0.22);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 20 * g.u;
  ctx.fillStyle = 'rgba(0,0,0,0.01)';
  ctx.fillRect(0, y0, g.L, g.hb);
  ctx.restore();

  if (style === 'info' || style === 'catalan') {
    const catalan = style === 'catalan';
    // Bloc gauche rouge.
    const gr = ctx.createLinearGradient(0, y0, 0, y0 + hm);
    gr.addColorStop(0, '#e3192b');
    gr.addColorStop(1, '#a10b1a');
    ctx.fillStyle = gr;
    ctx.fillRect(0, y0, wl, hm);
    if (catalan) {
      // Liseré sang et or en haut du bloc rouge.
      const n = 9;
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ffd200' : '#c8102e';
        ctx.fillRect((i * wl) / n, y0, wl / n + 1, 7 * g.u);
      }
    }
    blocMention(ctx, 0, y0 + (catalan ? 4 * g.u : 0), wl, hm, projet.mention, projet.region, { mention: catalan ? '#ffd200' : '#fff', region: '#fff' }, e.vigilance, t, g);
    // Bloc droit sombre semi-transparent.
    ctx.fillStyle = catalan ? 'rgba(18,22,29,0.94)' : 'rgba(10,24,58,0.9)';
    ctx.fillRect(wl, y0, g.L - wl, hm);
    ctx.fillStyle = catalan ? '#d9a520' : '#d4af37';
    ctx.fillRect(0, y0 - 3 * g.u, g.L, 3 * g.u);
    ctx.strokeStyle = 'rgba(212,175,55,0.55)';
    ctx.lineWidth = 1.5 * g.u;
    ctx.strokeRect(wl + 0.75 * g.u, y0 + 0.75 * g.u, g.L - wl - 1.5 * g.u, hm - 1.5 * g.u);
    blocTextes(ctx, wl, y0, g.L - wl, hm, e.textes, e.ancien, e.p, { titre: '#fff', texte: catalan ? '#e8b84a' : '#ffd34d', filet: catalan ? '#d9a520' : '#d4af37' }, g);
    if (hd) defilement(ctx, defil, 0, y0 + hm, g.L, hd, e.depuis, '#050c1f', '#ffd34d', g);
  } else if (style === 'bulletin') {
    const m = 14 * g.u;
    const gb = ctx.createLinearGradient(0, y0, g.L, y0);
    gb.addColorStop(0, '#1e73e8');
    gb.addColorStop(1, '#0b3f99');
    ctx.fillStyle = gb;
    ctx.fillRect(0, y0, g.L, hm);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.roundRect(m, y0 + m, wl - 2 * m, hm - 2 * m, 8 * g.u);
    ctx.fill();
    blocMention(ctx, m, y0 + m, wl - 2 * m, hm - 2 * m, projet.mention, projet.region, { mention: '#0d2a5c', region: '#1565d8' }, e.vigilance, t, g);
    blocTextes(ctx, wl, y0, g.L - wl, hm, e.textes, e.ancien, e.p, { titre: '#fff', texte: '#d6e8ff', filet: 'rgba(255,255,255,0.85)' }, g);
    if (hd) defilement(ctx, defil, 0, y0 + hm, g.L, hd, e.depuis, '#ffffff', '#0d2a5c', g);
  } else {
    // Événement majeur : bandeau noir, titre jaune avec triangle d'alerte, bande rouge en bas.
    ctx.fillStyle = 'rgba(8,8,8,0.95)';
    ctx.fillRect(0, y0, g.L, hm);
    ctx.fillStyle = '#ffcc00';
    ctx.fillRect(0, y0 - 3 * g.u, g.L, 3 * g.u);
    const tri = Math.min(hm * 0.5, 80 * g.u) * (1 + 0.06 * Math.sin(t * 2 * Math.PI));
    const cx = 30 * g.u + tri / 2;
    const cy = y0 + hm / 2;
    ctx.save();
    ctx.fillStyle = e.vigilance ? COULEUR_VIGILANCE[e.vigilance] : '#ffcc00';
    ctx.beginPath();
    ctx.moveTo(cx, cy - tri * 0.48);
    ctx.lineTo(cx + tri * 0.55, cy + tri * 0.45);
    ctx.lineTo(cx - tri * 0.55, cy + tri * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = police(900, tri * 0.55);
    ctx.fillText('!', cx, cy + tri * 0.12);
    ctx.restore();
    const xt = cx + tri * 0.55 + 6 * g.u;
    blocTextes(ctx, xt, y0, g.L - xt, hm, e.textes, e.ancien, e.p, { titre: '#ffcc00', texte: '#fff', filet: '#d0021b' }, g);
    const bande = defil || [projet.mention, projet.region].filter(Boolean).join('  •  ').toUpperCase();
    if (defil) defilement(ctx, defil, 0, y0 + hm, g.L, hd, e.depuis, '#c4001a', '#fff', g);
    else {
      ctx.fillStyle = '#c4001a';
      ctx.fillRect(0, y0 + hm, g.L, hd);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ligneAjustee(ctx, bande, g.L / 2, y0 + hm + hd / 2, g.L - 40 * g.u, 800, hd * 0.5);
      ctx.textAlign = 'left';
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Image complète

export interface Tampons {
  a: HTMLCanvasElement;
  b: HTMLCanvasElement;
}

export function creerTampons(w: number, h: number): Tampons {
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  return { a: mk(), b: mk() };
}

/** Dessine l'image de l'instant `t` sur `ctx` (canevas de g.L × g.H fois `echelle`). */
export function dessinerImage(ctx: CanvasRenderingContext2D, c: Contexte, t: number, tampons: Tampons, echelle: number) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  if (c.plan.length === 0) return;
  const v = scenesVisibles(c.plan, t);
  const rendre = (cv: HTMLCanvasElement, k: number, tau: number) => {
    const x = cv.getContext('2d')!;
    x.setTransform(echelle, 0, 0, echelle, 0, 0);
    x.clearRect(0, 0, c.g.L, c.g.H);
    dessinerScene(x, c, k, tau);
  };
  rendre(tampons.b, v.k, v.tau);
  if (v.avant) {
    rendre(tampons.a, v.avant.k, v.avant.tau);
    composer(ctx, tampons.a, tampons.b, c.plan[v.k].transition, v.p, c, echelle);
  } else ctx.drawImage(tampons.b, 0, 0);
  const e = etatBandeau(c, t);
  if (e && e.entree > 0) {
    ctx.setTransform(echelle, 0, 0, echelle, 0, 0);
    dessinerBandeau(ctx, c, e, t);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Son

export interface PisteAudio {
  buffer: AudioBuffer;
  debut: number;
  volume: number;
}

/**
 * Mixage hors ligne (48 kHz, stéréo) : voix off, musique de fond en boucle (sur toute la durée, baissée pendant la voix),
 * jingles d'ouverture et de fermeture. null s'il n'y a aucun son.
 */
export async function mixerAudio(duree: number, o: { voix: PisteAudio[]; musique?: { buffer: AudioBuffer; volume: number }; jingleDebut?: PisteAudio; jingleFin?: { buffer: AudioBuffer; volume: number } }): Promise<AudioBuffer | null> {
  if (!o.voix.length && !o.musique && !o.jingleDebut && !o.jingleFin) return null;
  const SR = 48_000;
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(duree * SR)), SR);
  if (o.musique) {
    const gain = ctx.createGain();
    const v = o.musique.volume;
    const bas = v * 0.35;
    gain.gain.setValueAtTime(0, 0);
    gain.gain.linearRampToValueAtTime(v, Math.min(MONTEE, duree / 4));
    // Musique baissée pendant la voix.
    for (const piste of o.voix) {
      const a = Math.max(0, piste.debut - 0.3);
      const b = Math.min(duree, piste.debut + piste.buffer.duration + 0.3);
      if (a < 0.1) {
        // Voix dès le début : la musique part déjà baissée.
        gain.gain.setValueAtTime(bas, 0.1);
        gain.gain.setValueAtTime(bas, b - 0.3);
        gain.gain.linearRampToValueAtTime(v, b);
        continue;
      }
      gain.gain.setValueAtTime(v, a);
      gain.gain.linearRampToValueAtTime(bas, a + 0.3);
      gain.gain.setValueAtTime(bas, Math.max(a + 0.3, b - 0.3));
      gain.gain.linearRampToValueAtTime(v, b);
    }
    const fondu = Math.min(DESCENTE, duree / 4);
    const debutFondu = Math.max(0, duree - fondu);
    const sousVoix = o.voix.some((piste) => piste.debut - 0.3 <= debutFondu && piste.debut + piste.buffer.duration + 0.3 >= debutFondu);
    gain.gain.setValueAtTime(sousVoix ? bas : v, debutFondu);
    gain.gain.linearRampToValueAtTime(0, duree);
    gain.connect(ctx.destination);
    jouerEnBoucle(ctx, o.musique.buffer, duree, gain);
  }
  const jouer = (buffer: AudioBuffer, debut: number, volume: number) => {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(ctx.destination);
    src.start(Math.max(0, debut));
  };
  for (const piste of o.voix) jouer(piste.buffer, piste.debut, piste.volume);
  if (o.jingleDebut) jouer(o.jingleDebut.buffer, o.jingleDebut.debut, o.jingleDebut.volume);
  if (o.jingleFin) jouer(o.jingleFin.buffer, duree - o.jingleFin.buffer.duration, o.jingleFin.volume);
  return ctx.startRendering();
}
