/**
 * Jeux d'accroche « 3D » : quarante-huit jeux dont les icônes sont des images PNG (rendu 3D premium, fond transparent) déposées dans
 * `public/accroche-3d/` (liste des fichiers et consignes : docs/ICONES_ACCROCHE_3D.md).
 *
 * Tant qu'une image manque (ou n'est pas encore chargée), l'emoji correspondant la remplace : les jeux sont utilisables tout de suite
 * et s'embellissent dès que les PNG arrivent, sans toucher au code. Le liseré blanc et l'ombre de l'autocollant, le jaillissement et le
 * flottement viennent du socle commun ; chaque icône ajoute un halo coloré et un petit mouvement propre (balancement, pulsation…).
 * L'ambiance plein écran reprend celle d'un jeu dessiné.
 */
import { boucle, clamp, lueur, rect, type Ambiance, type Ctx, type Icone, type JeuAccroche } from './commun';
import { jeu as alerte } from './set-alerte';
import { jeu as chaleur } from './set-chaleur';
import { jeu as couvert } from './set-couvert';
import { jeu as froid } from './set-froid';
import { jeu as matin } from './set-matin';
import { jeu as mer } from './set-mer';
import { jeu as neige } from './set-neige';
import { jeu as orage } from './set-orage';
import { jeu as pluie } from './set-pluie';
import { jeu as radar } from './set-radar';
import { jeu as soleil } from './set-soleil';
import { jeu as vent } from './set-vent';

/** Dossier public des images. */
export const DOSSIER_3D = '/accroche-3d';

/** Mouvement propre de l'icône, en plus du jaillissement et du flottement communs. */
type Mouvement = 'balance' | 'pulse' | 'tourne' | 'saute' | 'sonne' | 'clignote' | 'fixe';

interface Modele {
  /** Emoji de secours, dessiné tant que l'image manque. */
  emoji: string;
  mouvement: Mouvement;
  /** Couleur du halo derrière l'icône (aucun halo si absent). */
  halo?: string;
}

/** Les icônes : nom du fichier (sans « .png ») → emoji de secours, mouvement et halo. */
const MODELES = {
  soleil: { emoji: '☀️', mouvement: 'pulse', halo: '#ffcf3a' },
  'soleil-nuages': { emoji: '🌤️', mouvement: 'balance', halo: '#ffe08a' },
  couvert: { emoji: '☁️', mouvement: 'balance', halo: '#cfe6ff' },
  pluie: { emoji: '🌧️', mouvement: 'balance', halo: '#6ec6ff' },
  averses: { emoji: '🌦️', mouvement: 'balance', halo: '#9fd8ff' },
  orage: { emoji: '⛈️', mouvement: 'balance', halo: '#b48cff' },
  eclair: { emoji: '⚡', mouvement: 'clignote', halo: '#fff07a' },
  neige: { emoji: '❄️', mouvement: 'balance', halo: '#bfe9ff' },
  tramontane: { emoji: '🌬️', mouvement: 'balance', halo: '#bfe9ff' },
  thermometre: { emoji: '🌡️', mouvement: 'balance', halo: '#ff6b4a' },
  chaleur: { emoji: '🔥', mouvement: 'pulse', halo: '#ff7a00' },
  'visage-froid': { emoji: '🥶', mouvement: 'balance', halo: '#8fd8ff' },
  parapluie: { emoji: '☔', mouvement: 'balance', halo: '#6ec6ff' },
  lunettes: { emoji: '🕶️', mouvement: 'balance', halo: '#ffd23f' },
  alerte: { emoji: '⚠️', mouvement: 'clignote', halo: '#ff3b30' },
  gyrophare: { emoji: '🚨', mouvement: 'clignote', halo: '#ff3b30' },
  montagnes: { emoji: '⛰️', mouvement: 'fixe', halo: '#ffe08a' },
  'montagnes-neige': { emoji: '🏔️', mouvement: 'fixe', halo: '#bfe9ff' },
  mer: { emoji: '🌊', mouvement: 'balance', halo: '#4fc3f7' },
  palmier: { emoji: '🌴', mouvement: 'balance', halo: '#ffe08a' },
  localisation: { emoji: '📍', mouvement: 'saute', halo: '#ff3b30' },
  regard: { emoji: '👀', mouvement: 'balance' },
  question: { emoji: '❓', mouvement: 'balance', halo: '#ffd23f' },
  'couleurs-catalanes': { emoji: '', mouvement: 'balance', halo: '#fcdd09' },
  loupe: { emoji: '🔍', mouvement: 'balance', halo: '#9fd8ff' },
  globe: { emoji: '🌍', mouvement: 'balance', halo: '#4fc3f7' },
  chrono: { emoji: '⏱️', mouvement: 'pulse', halo: '#ffd23f' },
  'visage-surpris': { emoji: '😱', mouvement: 'pulse', halo: '#ffb03a' },
  cloche: { emoji: '🔔', mouvement: 'sonne', halo: '#ffd23f' },
  'chrono-soleil': { emoji: '⏱️', mouvement: 'pulse', halo: '#ffd23f' },
  'cloche-rayures': { emoji: '🔔', mouvement: 'sonne', halo: '#ffd23f' },
  'cloche-meteo': { emoji: '🔔', mouvement: 'sonne', halo: '#ffd23f' },
  'cloche-doree': { emoji: '🔔', mouvement: 'sonne', halo: '#ffd23f' },
  'cloche-barretina': { emoji: '🔔', mouvement: 'sonne', halo: '#ffd23f' },
  'cloche-beret': { emoji: '🔔', mouvement: 'sonne', halo: '#ffd23f' },
  'cloche-village': { emoji: '🔔', mouvement: 'sonne', halo: '#ffd23f' },
  'cloche-chateau': { emoji: '🔔', mouvement: 'sonne', halo: '#ffd23f' },
  'visage-froid-bonnet': { emoji: '🥶', mouvement: 'balance', halo: '#8fd8ff' },
  'visage-froid-catalan': { emoji: '🥶', mouvement: 'balance', halo: '#8fd8ff' },
  'globe-drapeau': { emoji: '🌍', mouvement: 'balance', halo: '#4fc3f7' },
  'gyrophare-catalan': { emoji: '🚨', mouvement: 'clignote', halo: '#ff3b30' },
  'gyrophare-bleu': { emoji: '🚨', mouvement: 'clignote', halo: '#ff3b30' },
  'palmier-ile': { emoji: '🌴', mouvement: 'balance', halo: '#ffe08a' },
  'orage-catalan': { emoji: '⛈️', mouvement: 'balance', halo: '#b48cff' },
  'soleil-pluie-chateau': { emoji: '🌦️', mouvement: 'balance', halo: '#9fd8ff' },
  'visage-surpris-thermometres': { emoji: '😱', mouvement: 'pulse', halo: '#ffb03a' },
  'loupe-paysage': { emoji: '🔍', mouvement: 'balance', halo: '#9fd8ff' },
  'nuage-pluie-gris': { emoji: '🌧️', mouvement: 'balance', halo: '#6ec6ff' },
  'village-neige': { emoji: '🏘️', mouvement: 'fixe', halo: '#bfe9ff' },
  'eclair-penche': { emoji: '⚡', mouvement: 'clignote', halo: '#fff07a' },
  'ane': { emoji: '🫏', mouvement: 'balance', halo: '#ffe08a' },
  'ane-assis': { emoji: '🫏', mouvement: 'saute', halo: '#ffd23f' },
  'ane-soleil': { emoji: '🫏', mouvement: 'balance', halo: '#ffcf3a' },
  'ane-vent': { emoji: '🫏', mouvement: 'balance', halo: '#bfe9ff' },
  'ane-neige': { emoji: '🫏', mouvement: 'balance', halo: '#bfe9ff' },
  'ane-chaleur': { emoji: '🫏', mouvement: 'pulse', halo: '#ff7a00' },
  'ane-canicule': { emoji: '🥵', mouvement: 'pulse', halo: '#ff7a00' },
  'ane-thermometres': { emoji: '🫏', mouvement: 'pulse', halo: '#ffb03a' },
  'escargot': { emoji: '🐌', mouvement: 'balance', halo: '#ffd23f' },
  'vent-catalan': { emoji: '🌬️', mouvement: 'balance', halo: '#bfe9ff' },
  'barretina': { emoji: '🎩', mouvement: 'balance', halo: '#ff3b30' },
  'canigou': { emoji: '🏔️', mouvement: 'fixe', halo: '#ffe08a' },
  'castillet': { emoji: '🏰', mouvement: 'fixe', halo: '#ffe08a' },
  'vague-catalane': { emoji: '🌊', mouvement: 'balance', halo: '#4fc3f7' },
  'glacon': { emoji: '🧊', mouvement: 'balance', halo: '#8fd8ff' },
  'cible-soleil': { emoji: '🎯', mouvement: 'pulse', halo: '#ffcf3a' },
  'bombe-orage': { emoji: '💣', mouvement: 'clignote', halo: '#ff3b30' },
  'boule-cristal': { emoji: '🔮', mouvement: 'balance', halo: '#b48cff' },
  'cadeau-soleil': { emoji: '🎁', mouvement: 'saute', halo: '#ffd23f' },
  'tete-explose': { emoji: '🤯', mouvement: 'pulse', halo: '#ffb03a' },
  'radar': { emoji: '📡', mouvement: 'fixe', halo: '#6dff8a' },
  'boussole': { emoji: '🧭', mouvement: 'balance', halo: '#ffd23f' },
  'calendrier': { emoji: '📅', mouvement: 'balance', halo: '#9fd8ff' },
  'de-meteo': { emoji: '🎲', mouvement: 'saute', halo: '#ffd23f' },
  'bouclier-orage': { emoji: '🛡️', mouvement: 'pulse', halo: '#ffd23f' },
  'roi-soleil': { emoji: '👑', mouvement: 'balance', halo: '#ffcf3a' },
  'ane-salut': { emoji: '🫏', mouvement: 'saute', halo: '#ffd23f' },
  'ane-parapluie': { emoji: '🫏', mouvement: 'balance', halo: '#6ec6ff' },
  'ane-orage': { emoji: '🫏', mouvement: 'balance', halo: '#b48cff' },
  'ane-bulletin': { emoji: '🫏', mouvement: 'fixe', halo: '#9fd8ff' },
  'ane-nuages': { emoji: '🫏', mouvement: 'balance', halo: '#cfe6ff' },
  'ane-brise': { emoji: '🫏', mouvement: 'balance', halo: '#bfe9ff' },
  'ane-pluie': { emoji: '🫏', mouvement: 'balance', halo: '#6ec6ff' },
  'ane-soleil-catalan': { emoji: '🫏', mouvement: 'balance', halo: '#ffcf3a' },
  'ane-frisson': { emoji: '🫏', mouvement: 'balance', halo: '#8fd8ff' },
} as const satisfies Record<string, Modele>;

export type NomIcone3D = keyof typeof MODELES;
/** Noms des fichiers attendus (sans « .png »), dans l'ordre de la documentation. */
export const NOMS_ICONES_3D = Object.keys(MODELES) as NomIcone3D[];

const chemin = (nom: NomIcone3D) => `${DOSSIER_3D}/${nom}.png`;

/** Noms affichés dans les menus « Icône du haut » et « Icône du bas ». */
const LIBELLES: Record<NomIcone3D, string> = {
  'soleil': 'Soleil',
  'soleil-nuages': 'Soleil et nuages',
  'couvert': 'Ciel couvert',
  'pluie': 'Nuage de pluie',
  'averses': 'Averses',
  'orage': 'Orage',
  'eclair': 'Éclair',
  'neige': 'Neige',
  'tramontane': 'Tramontane',
  'thermometre': 'Thermomètre',
  'chaleur': 'Flamme',
  'visage-froid': 'Visage gelé',
  'parapluie': 'Parapluie',
  'lunettes': 'Lunettes de soleil',
  'alerte': 'Panneau d’alerte',
  'gyrophare': 'Gyrophare',
  'montagnes': 'Montagnes',
  'montagnes-neige': 'Montagnes enneigées',
  'mer': 'Vague',
  'palmier': 'Palmier',
  'localisation': 'Repère de localisation',
  'regard': 'Regard intrigué',
  'question': 'Point d’interrogation',
  'couleurs-catalanes': 'Drapeau catalan',
  'loupe': 'Loupe',
  'globe': 'Globe',
  'chrono': 'Chronomètre',
  'visage-surpris': 'Visage surpris',
  'cloche': 'Cloche',
  'chrono-soleil': 'Chronomètre et soleil',
  'cloche-rayures': 'Cloche catalane',
  'cloche-meteo': 'Cloche et nuage',
  'cloche-doree': 'Cloche dorée à rayures',
  'cloche-barretina': 'Cloche à barretina',
  'cloche-beret': 'Cloche à béret et foulard',
  'cloche-village': 'Cloche et village côtier',
  'cloche-chateau': 'Cloche et château',
  'visage-froid-bonnet': 'Visage gelé à bonnet bleu',
  'visage-froid-catalan': 'Visage gelé catalan',
  'globe-drapeau': 'Globe et drapeau',
  'gyrophare-catalan': 'Gyrophare catalan',
  'gyrophare-bleu': 'Gyrophare à socle bleu',
  'palmier-ile': 'Palmier sur son île',
  'orage-catalan': 'Orage catalan',
  'soleil-pluie-chateau': 'Averses et château',
  'visage-surpris-thermometres': 'Visage surpris et thermomètres',
  'loupe-paysage': 'Loupe et paysage',
  'nuage-pluie-gris': 'Nuage gris de pluie',
  'village-neige': 'Village sous la neige',
  'eclair-penche': 'Éclair penché',
  'ane': 'Âne catalan',
  'ane-assis': 'Âne étonné',
  'ane-soleil': 'Âne au soleil',
  'ane-vent': 'Âne dans le vent',
  'ane-neige': 'Âne dans la neige',
  'ane-chaleur': 'Âne qui a trop chaud',
  'ane-canicule': 'Tête d’âne en canicule',
  'ane-thermometres': 'Âne et thermomètres',
  'escargot': 'Escargot catalan',
  'vent-catalan': 'Vent catalan',
  'barretina': 'Barretina envolée',
  'canigou': 'Canigou et genêts',
  'castillet': 'Castillet',
  'vague-catalane': 'Vague catalane',
  'glacon': 'Glaçon catalan',
  'cible-soleil': 'Cible soleil',
  'bombe-orage': 'Bombe orageuse',
  'boule-cristal': 'Boule de cristal',
  'cadeau-soleil': 'Cadeau ensoleillé',
  'tete-explose': 'Tête qui explose',
  'radar': 'Radar de pluie',
  'boussole': 'Boussole',
  'calendrier': 'Calendrier météo',
  'de-meteo': 'Dé météo',
  'bouclier-orage': 'Bouclier orage',
  'roi-soleil': 'Roi soleil',
  'ane-salut': 'Âne joyeux',
  'ane-parapluie': 'Âne sous le parapluie',
  'ane-orage': 'Âne sous l’orage',
  'ane-bulletin': 'Âne présentateur',
  'ane-nuages': 'Âne sous les nuages',
  'ane-brise': 'Âne dans la brise',
  'ane-pluie': 'Âne sous l’averse',
  'ane-soleil-catalan': 'Âne et soleil catalan',
  'ane-frisson': 'Âne qui grelotte',
};
/** Vrai pour les icônes de l’âne (en tête des menus). */
const estAne = (nom: string) => nom === 'ane' || nom.startsWith('ane-');
/** Les icônes 3D au choix, une par une : les ânes d’abord. */
export const ICONES_3D = [...NOMS_ICONES_3D].sort((a, b) => Number(estAne(b)) - Number(estAne(a))).map((nom) => ({ nom, libelle: `${MODELES[nom].emoji || '🟡'} ${LIBELLES[nom]}` }));

// ── Chargement des images ───────────────────────────────────────────────────────────────────────────────────────────
/** Images chargées (`null` : absente ou illisible, on garde l'emoji). */
const images = new Map<string, HTMLImageElement | null>();
const enCours = new Map<string, Promise<void>>();

function charger(src: string): Promise<void> {
  const deja = enCours.get(src);
  if (deja) return deja;
  const p = new Promise<void>((fin) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      images.set(src, img.naturalWidth > 0 ? img : null);
      fin();
    };
    img.onerror = () => {
      images.set(src, null);
      fin();
    };
    img.src = src;
  });
  enCours.set(src, p);
  return p;
}

/** Charge les images du jeu (une seule fois chacune) ; vrai si au moins une image nouvelle est arrivée (l'aperçu est à redessiner). */
export async function prechargerJeuAccroche(jeu: JeuAccroche): Promise<boolean> {
  if (typeof window === 'undefined' || !jeu.images?.length) return false;
  const nouvelles = jeu.images.filter((src) => !images.has(src));
  if (nouvelles.length === 0) return false;
  await Promise.all(nouvelles.map(charger));
  return nouvelles.some((src) => images.get(src));
}

// ── Dessin ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const TAU = Math.PI * 2;
const POLICE_EMOJI = "'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";

/** Senyera qui ondule (aucun emoji ne la représente) : neuf bandes, quatre rouges sur fond jaune, dans un drapeau arrondi. */
function senyera(ctx: Ctx, t: number) {
  const w = 96;
  const h = 66;
  const x0 = -w / 2;
  const y0 = -h / 2;
  const onde = (x: number) => Math.sin((x - x0) / w * TAU * 0.9 - t * 5) * 4 * ((x - x0) / w);
  // Silhouette ondulée : bord haut et bas suivent la même onde.
  const n = 24;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const x = x0 + (w * i) / n;
    ctx.lineTo(x, y0 + onde(x));
  }
  for (let i = n; i >= 0; i--) {
    const x = x0 + (w * i) / n;
    ctx.lineTo(x, y0 + h + onde(x));
  }
  ctx.closePath();
  ctx.fillStyle = '#fcdd09';
  ctx.fill();
  ctx.clip();
  for (let b = 0; b < 4; b++) {
    const y = y0 + h * (1 + 2 * b) / 9;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const x = x0 + (w * i) / n;
      ctx.lineTo(x, y + onde(x));
    }
    for (let i = n; i >= 0; i--) {
      const x = x0 + (w * i) / n;
      ctx.lineTo(x, y + h / 9 + onde(x));
    }
    ctx.closePath();
    ctx.fillStyle = '#da121a';
    ctx.fill();
  }
  // Volume : ombre dans les creux de l'onde et reflet en haut à gauche.
  const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
  for (let i = 0; i <= 8; i++) {
    const x = x0 + (w * i) / 8;
    const s = Math.sin((x - x0) / w * TAU * 0.9 - t * 5);
    g.addColorStop(i / 8, s > 0 ? `rgba(255,255,255,${0.18 * s})` : `rgba(60,0,0,${-0.22 * s})`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(x0, y0 - 8, w, h + 16);
  ctx.restore();
  // Hampe.
  rect(ctx, x0 - 7, y0 - 10, 6, h + 34, 3);
  ctx.fillStyle = '#6b4a2b';
  ctx.fill();
}

/** Transformation du mouvement propre de l'icône à l'instant `t`. */
function mouvoir(ctx: Ctx, m: Mouvement, t: number) {
  switch (m) {
    case 'balance':
      ctx.rotate(Math.sin(t * 2.6) * 0.07);
      break;
    case 'pulse': {
      const s = 1 + Math.sin(t * 4.2) * 0.04;
      ctx.scale(s, s);
      break;
    }
    case 'tourne':
      ctx.rotate(t * 0.6);
      break;
    case 'saute': {
      const b = boucle(t, 1.1);
      const h = b < 0.45 ? Math.sin((b / 0.45) * Math.PI) : 0;
      ctx.translate(0, -h * 7);
      ctx.scale(1 + (b > 0.45 && b < 0.6 ? 0.05 : 0), 1 - (b > 0.45 && b < 0.6 ? 0.05 : 0));
      break;
    }
    case 'sonne': {
      // Coups de cloche : trois oscillations rapides puis une pause.
      const b = boucle(t, 1.6);
      const a = b < 0.55 ? Math.sin((b / 0.55) * Math.PI * 3) * 0.22 * (1 - b / 0.55) : 0;
      ctx.translate(0, -40);
      ctx.rotate(a);
      ctx.translate(0, 40);
      break;
    }
    case 'clignote': {
      const s = 1 + (boucle(t, 0.9) < 0.12 ? 0.06 : 0);
      ctx.scale(s, s);
      break;
    }
    case 'fixe':
      break;
  }
}

/** L'icône `nom` : l'image PNG si elle est chargée, sinon l'emoji (ou la senyera dessinée). */
function icone3D(nom: NomIcone3D): Icone {
  const m: Modele = MODELES[nom];
  const src = chemin(nom);
  return {
    arriere: m.halo
      ? (ctx, t) => {
          // Halo qui respire ; plus vif et saccadé pour les alertes et les éclairs.
          const k = m.mouvement === 'clignote' ? (boucle(t, 0.9) < 0.12 ? 1 : 0.55) : 0.75 + 0.25 * Math.sin(t * 2.4);
          lueur(ctx, 0, 0, 74, m.halo as string, 0.55 * k);
        }
      : undefined,
    corps: (ctx, t) => {
      ctx.save();
      mouvoir(ctx, m.mouvement, t);
      const img = images.get(src);
      if (img) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        // L'image carrée occupe 104 unités (±52) : le liseré et le flottement restent dans le cadre de l'autocollant.
        ctx.drawImage(img, -52, -52, 104, 104);
      } else if (nom === 'couleurs-catalanes') {
        senyera(ctx, t);
      } else {
        ctx.font = `88px ${POLICE_EMOJI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000';
        ctx.fillText(m.emoji, 0, 4);
      }
      ctx.restore();
    },
    effets:
      m.mouvement === 'clignote'
        ? (ctx, t) => {
            // Éclat blanc bref par-dessus, au rythme du clignotement.
            const b = boucle(t, 0.9);
            if (b < 0.12) lueur(ctx, 0, 0, 60, '#ffffff', 0.35 * clamp(1 - b / 0.12));
          }
        : undefined,
  };
}

/** Le jeu `base` avec, au choix, une autre icône en haut et/ou en bas (nom inconnu ou vide : on garde celle du jeu). */
export function remplacerIcones(base: JeuAccroche, haut?: string, bas?: string): JeuAccroche {
  const h = NOMS_ICONES_3D.find((n) => n === haut);
  const b = NOMS_ICONES_3D.find((n) => n === bas);
  if (!h && !b) return base;
  return {
    ...base,
    haut: h ? icone3D(h) : base.haut,
    bas: b ? icone3D(b) : base.bas,
    images: [...(base.images ?? []), ...[h, b].flatMap((n) => (n ? [chemin(n)] : []))],
  };
}

// ── Les quarante-huit jeux ──────────────────────────────────────────────────────────────────────────────────────────────────
function jeu3D(id: string, libelle: string, haut: NomIcone3D, bas: NomIcone3D, ambiance: Ambiance | undefined): JeuAccroche {
  return { id: `3d-${id}`, libelle, haut: icone3D(haut), bas: icone3D(bas), ambiance, images: [chemin(haut), chemin(bas)] };
}

/** Les jeux 3D (ceux de l’âne sont repris en tête du menu), dans l'ordre (libellé : les deux emojis puis l'ambiance). */
export const JEUX_3D: readonly JeuAccroche[] = [
  jeu3D('soleil-pluie', '☀️🌧️ Soleil ou pluie', 'soleil', 'pluie', pluie.ambiance),
  jeu3D('curiosite', '🌤️👀 Curiosité météo', 'soleil-nuages', 'regard', soleil.ambiance),
  jeu3D('alerte', '🚨🌦️ Alerte météo', 'gyrophare', 'averses', alerte.ambiance),
  jeu3D('parapluie-lunettes', '☔🕶️ Parapluie ou lunettes', 'parapluie', 'lunettes', soleil.ambiance),
  jeu3D('chaleur', '🌡️🔥 Chaleur', 'thermometre', 'chaleur', chaleur.ambiance),
  jeu3D('froid', '🥶❄️ Froid', 'visage-froid', 'neige', froid.ambiance),
  jeu3D('soleil-po', '⛰️☀️ Soleil sur les PO', 'soleil', 'montagnes', soleil.ambiance),
  jeu3D('littoral', '🌊☀️ Météo du littoral', 'soleil', 'mer', mer.ambiance),
  jeu3D('tramontane', '💨🌬️ Tramontane', 'tramontane', 'couleurs-catalanes', vent.ambiance),
  jeu3D('orage', '⚡⛈️ Risque d’orage', 'orage', 'eclair', orage.ambiance),
  jeu3D('incertaine', '🌦️❓ Météo incertaine', 'averses', 'question', couvert.ambiance),
  jeu3D('locale', '📍🌤️ Météo locale', 'localisation', 'soleil-nuages', soleil.ambiance),
  jeu3D('previsions', '🔍🌍 Prévisions météo', 'loupe', 'globe', radar.ambiance),
  jeu3D('express', '⏱️🌦️ Météo express', 'chrono', 'averses', radar.ambiance),
  jeu3D('surprise', '😱🌡️ Températures surprenantes', 'visage-surpris', 'thermometre', chaleur.ambiance),
  jeu3D('neige-pyrenees', '🏔️❄️ Neige sur les Pyrénées', 'neige', 'montagnes-neige', neige.ambiance),
  jeu3D('mediterranee', '🌴☀️ Ambiance méditerranéenne', 'soleil', 'palmier', mer.ambiance),
  jeu3D('bulletin', '🔔🌦️ Bulletin météo', 'cloche', 'averses', matin.ambiance),
  jeu3D('attention', '👀⚠️ Attirer l’attention', 'regard', 'alerte', alerte.ambiance),
  jeu3D('catalane', '🟡🌤️ Identité catalane', 'couleurs-catalanes', 'soleil-nuages', soleil.ambiance),
  jeu3D('orage-catalan', '⛈️🚨 Orage catalan', 'orage-catalan', 'gyrophare-catalan', orage.ambiance),
  jeu3D('chateau', '🌦️🔍 Ciel catalan', 'soleil-pluie-chateau', 'loupe-paysage', soleil.ambiance),
  jeu3D('village-neige', '🏘️🥶 Village sous la neige', 'village-neige', 'visage-froid-catalan', neige.ambiance),
  jeu3D('grisaille', '🌧️🥶 Pluie et froid', 'nuage-pluie-gris', 'visage-froid-bonnet', froid.ambiance),
  jeu3D('urgence', '🚨⚡ Urgence orage', 'gyrophare-bleu', 'eclair-penche', alerte.ambiance),
  jeu3D('tour-du-ciel', '⏱️🌍 Tour du ciel', 'chrono-soleil', 'globe-drapeau', radar.ambiance),
  jeu3D('ecart', '🔔😱 Coup de théâtre', 'cloche-rayures', 'visage-surpris-thermometres', matin.ambiance),
  jeu3D('plage', '🌴☀️ Journée plage', 'soleil', 'palmier-ile', mer.ambiance),
  jeu3D('ane', '🫏📅 L’âne et le calendrier', 'ane', 'calendrier', matin.ambiance),
  jeu3D('ane-soleil', '🫏👑 Âne au soleil', 'ane-soleil', 'roi-soleil', soleil.ambiance),
  jeu3D('ane-vent', '🫏🌬️ Âne dans le vent', 'ane-vent', 'vent-catalan', vent.ambiance),
  jeu3D('ane-neige', '🫏🧊 Âne frigorifié', 'ane-neige', 'glacon', froid.ambiance),
  jeu3D('ane-chaleur', '🥵🎯 Coup de chaud', 'ane-canicule', 'cible-soleil', chaleur.ambiance),
  jeu3D('ane-ecart', '🫏🤯 Écart de températures', 'ane-thermometres', 'tete-explose', chaleur.ambiance),
  jeu3D('ane-surprise', '🫏🎲 Pile ou face', 'ane-assis', 'de-meteo', couvert.ambiance),
  jeu3D('ane-canicule', '🫏🏰 Chaleur à Perpignan', 'ane-chaleur', 'castillet', chaleur.ambiance),
  jeu3D('ane-pluie', '🫏📡 Âne sous la pluie', 'ane-parapluie', 'radar', pluie.ambiance),
  jeu3D('ane-orage', '🫏💣 Âne sous l’orage', 'ane-orage', 'bombe-orage', orage.ambiance),
  jeu3D('ane-bulletin', '🫏🔮 Le bulletin de l’âne', 'ane-bulletin', 'boule-cristal', radar.ambiance),
  jeu3D('ane-fete', '🫏🎁 Bonne nouvelle', 'ane-salut', 'cadeau-soleil', soleil.ambiance),
  jeu3D('ane-nuages', '🫏📅 Âne sous les nuages', 'ane-nuages', 'calendrier', couvert.ambiance),
  jeu3D('ane-brise', '🫏🎩 Âne dans la brise', 'ane-brise', 'barretina', vent.ambiance),
  jeu3D('ane-averse', '🫏🎲 Averse surprise', 'ane-pluie', 'de-meteo', pluie.ambiance),
  jeu3D('ane-catalan', '🫏🌊 Soleil catalan', 'ane-soleil-catalan', 'vague-catalane', mer.ambiance),
  jeu3D('ane-frisson', '🫏🏔️ Frissons au Canigou', 'ane-frisson', 'canigou', neige.ambiance),
  jeu3D('canigou', '🏔️🐌 Doucement vers le Canigou', 'canigou', 'escargot', matin.ambiance),
  jeu3D('bourrasques', '🎩🧭 Gare à la barretina', 'barretina', 'boussole', vent.ambiance),
  jeu3D('vagues', '🌊🛡️ Coup de mer', 'bouclier-orage', 'vague-catalane', mer.ambiance),
];
