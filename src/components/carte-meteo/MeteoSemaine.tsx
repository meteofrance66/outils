'use client';

import { clicPause } from '@/lib/clic-pause';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { capturerCanevas } from '@/lib/carte-meteo/ExportJpg';
import { avancementVideo, encoderAnime } from '@/lib/carte-meteo/video-gif';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { cheminPictoImage } from '@/lib/carte-meteo/pictos';
import { angleFleche } from '@/lib/carte-meteo/vent';
import { CODES_DEPARTEMENTS, ECHEANCE_MAX, MODELES as MODELES_METEO, modeleDisponible } from '@/lib/carte-meteo/previsions-modeles';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { GROUPES_THEMES, PALETTES_CLUB, THEMES_SEMAINE, type CouleursClub, type IdThemeSemaine, type ThemeSemaine, type ZoneLibre } from '@/lib/carte-meteo/themes-semaine';
import { PARTICULES, preparerParticules, type TypeParticule } from '@/lib/carte-meteo/particules-video';
import { aPicto3d, dessinerPicto3d, imagePicto3d } from '@/lib/carte-meteo/pictos-3d';
import BoutonGif from './BoutonGif';
import ChoixFin, { policesFin, useEcranFin } from './ChoixFin';
import { DUREE_FIN, avecFin, sousPanneau } from '@/lib/carte-meteo/ecran-fin';
import ChoixVitesse, { useVitesse } from './ChoixVitesse';
import ChoixMusique, { useMusique } from './ChoixMusique';
import type { CarteTexte, RubriqueTexte } from '@/lib/carte-meteo/texte-ia';
import { typographieFr } from '@/lib/carte-meteo/affiche-textes';
import TexteSurCarte from './TexteSurCarte';

/** Formats de publication : chaque format a sa propre mise en page (colonnes, ou lignes pour les stories). */
const FORMATS = [
  { id: 'facebook', nom: 'Facebook', L: 1200, H: 630 },
  { id: 'instagram', nom: 'Instagram', L: 1080, H: 1080 },
  { id: 'portrait', nom: 'Instagram portrait', L: 1080, H: 1350 },
  { id: 'tiktok', nom: 'TikTok / Reels', L: 1080, H: 1920 },
  { id: 'tv', nom: 'TV / YouTube', L: 1920, H: 1080 },
] as const;
type IdFormat = (typeof FORMATS)[number]['id'];

/**
 * Choix des prévisions : le mélange selon l'échéance, la moyenne de tous les modèles, ou chacun des modèles publiés pour le département.
 * Un modèle qui ne va pas jusqu'au 7e jour est complété par le CEP (les modèles de chaque jour sont cités sur l'affiche).
 */
function modelesProposes(dep: string) {
  return [
    { id: 'melange', nom: 'Les meilleurs modèles selon le jour (AROME, Harmonie, WRF, puis ARPEGE et CEP)' },
    { id: 'tous', nom: 'Moyenne de tous les modèles disponibles chaque jour' },
    ...MODELES_METEO.filter((m) => m.id !== 'moyenne' && modeleDisponible(m.id, dep)).map((m) => ({
      id: m.id as string,
      nom: `${m.libelle} (${m.fournisseur.split(',')[0]})${ECHEANCE_MAX[m.id] < 6 ? ` – jusqu'à J+${ECHEANCE_MAX[m.id]}, puis CEP` : ''}`,
    })),
  ];
}

/** Durée de l'affiche complète à la fin de la vidéo (secondes). */
const DUREES_FIN = [4, 6, 8, 10, 12, 20, 30];
/** Durée totale réglable (secondes) quand la vidéo se règle « par durée ». */
const DUREE_MIN = 5;
const DUREE_MAX = 180;
/** Entre deux boucles, les jours s'effacent en fondu avant de revenir (secondes). */
const FONDU_BOUCLE = 0.5;

/**
 * Ce que montre l'affiche : tout, ou un seul calque de la vidéo, capturé à part puis assemblé image par image. De bas en haut : le fond
 * (couleurs seules), les décorations (redessinées à chaque image pour qu'elles bougent), le pied (source, logo, texte posé), le titre
 * (qui glisse), et chaque jour (qui arrive à son tour). Tous sauf le fond sont capturés sur fond transparent.
 */
type Couche = 'tout' | 'fond' | 'pied' | 'titre' | number;

/** Décorations du thème (SVG). `zone.t` présent : l'instant de la vidéo, les décorations bougent. */
function DecorSemaine({ theme, zone, coupes, L, H }: { theme: ThemeSemaine; zone: ZoneLibre; coupes: Set<string>; L: number; H: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={L} height={H} viewBox={`0 0 ${L} ${H}`} style={{ position: 'absolute', inset: 0 }} aria-hidden>
      <defs>
        <radialGradient id="reflet-boule" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="60%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.35" />
        </radialGradient>
        {/* Jamais de décoration sur les jours ni sur le titre. */}
        <mask id="hors-donnees">
          <rect width={L} height={H} fill="#fff" />
          <rect x={zone.jours.x - 8} y={zone.jours.y - 8} width={zone.jours.w + 16} height={zone.jours.h + 16} rx={26} fill="#000" />
          <rect x={zone.titre.x} y={zone.titre.y} width={zone.titre.w} height={zone.titre.h - 10} fill="#000" />
        </mask>
      </defs>
      <g mask="url(#hors-donnees)">
        {theme.calques.filter((c) => !coupes.has(`${theme.id}:${c.id}`)).map((c) => (
          <g key={c.id}>{c.dessin(zone)}</g>
        ))}
      </g>
    </svg>
  );
}

/** Décorations de l'aperçu : animées (environ 30 images par seconde) quand `anime`, sinon au repos ; `pause` les fige où elles en sont. */
function DecorApercu(props: { theme: ThemeSemaine; zone: ZoneLibre; coupes: Set<string>; L: number; H: number; anime: boolean; pause: boolean }) {
  const [t, setT] = useState<number | undefined>(undefined);
  const ecoule = useRef(0);
  useEffect(() => {
    if (!props.anime) {
      setT(undefined);
      ecoule.current = 0;
      return;
    }
    if (props.pause) return;
    let id = 0;
    let dernier = 0;
    const debut = performance.now() - ecoule.current * 1000;
    const image = (maintenant: number) => {
      if (maintenant - dernier > 32) {
        dernier = maintenant;
        ecoule.current = Math.max(0, maintenant - debut) / 1000;
        setT(ecoule.current);
      }
      id = requestAnimationFrame(image);
    };
    id = requestAnimationFrame(image);
    return () => cancelAnimationFrame(id);
  }, [props.anime, props.pause]);
  return <DecorSemaine theme={props.theme} zone={t == null ? props.zone : { ...props.zone, t }} coupes={props.coupes} L={props.L} H={props.H} />;
}

/**
 * Prépare le dessin des décorations à l'instant `t` sur un canevas : le SVG est rendu en texte, puis chargé comme image (la même image
 * resservant tant que rien ne bouge).
 */
async function preparerDecor(theme: ThemeSemaine, zone: ZoneLibre, coupes: Set<string>, L: number, H: number) {
  const { renderToStaticMarkup } = await import('react-dom/server');
  let dernier = '';
  let image: HTMLImageElement | null = null;
  return async (ctx: CanvasRenderingContext2D, t: number) => {
    const svg = renderToStaticMarkup(<DecorSemaine theme={theme} zone={{ ...zone, t }} coupes={coupes} L={L} H={H} />);
    if (svg !== dernier) {
      const im = new Image();
      im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      await im.decode();
      image = im;
      dernier = svg;
    }
    if (image) ctx.drawImage(image, 0, 0, L, H);
  };
}

/** Calendrier de l'entrée animée : titre, puis les jours un par un (secondes). */
const ENTREE = { titre: 0.6, premierJour: 0.45, pas: 0.32, jour: 0.7 };
/** TikTok : le titre s'écrit mot par mot, le chiffre fort arrive en zoom, puis les jours entrent par la gauche et par la droite. */
const MOT = { pas: 0.13, duree: 0.28, zoom: 0.45 };
function calendrier(n: number, tiktok: boolean, mots: number, vitesse: number) {
  const e = tiktok ? { titre: 0, premierJour: Math.min(1.7, 0.25 + mots * MOT.pas + 0.3), pas: n <= 3 ? 0.6 : 0.34, jour: 0.75 } : ENTREE;
  // Les chiffres finissent de défiler 1,2 s après l'arrivée du dernier jour.
  const total = e.premierJour + Math.max(0, n - 1) * e.pas + (tiktok ? 1.2 : e.jour);
  return { premierJour: e.premierJour / vitesse, pas: e.pas / vitesse, jour: e.jour / vitesse, total: total / vitesse };
}
/** Rectangle source d'un calque (repère de l'affiche → pixels du calque). */
const source = (c: HTMLCanvasElement, x: number, y: number, w: number, h: number, L = 1080): [number, number, number, number] => [(x * c.width) / L, (y * c.width) / L, (w * c.width) / L, (h * c.width) / L];
const borne = (x: number) => Math.max(0, Math.min(1, x));
const sortieDouce = (p: number) => 1 - (1 - p) ** 3;
/** Arrivée avec un léger dépassement, puis retour en place. */
const rebond = (p: number) => 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2;

interface Jour {
  date: string;
  mini: number | null;
  maxi: number | null;
  pluie: number | null;
  rafale: number | null;
  direction: number | null;
  picto: string | null;
  modeles: string[];
}
interface Ville {
  code: string;
  nom: string;
  prioritaire?: boolean;
  jours: Jour[];
}

const TITRE = "'Montserrat Meteo', 'Inter Meteo', 'Segoe UI', Arial, sans-serif";
const CHIFFRES = "'Barlow Condensed Meteo', 'Arial Narrow', Arial, sans-serif";
const ROUGE = '#ff5a4f';
const BLEU = '#7cc7ff';
const JOURS = ['DIM.', 'LUN.', 'MAR.', 'MER.', 'JEU.', 'VEN.', 'SAM.'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const dateUtc = (iso: string) => new Date(`${iso}T12:00:00Z`);
/** Flèche du vent, pointe en haut (repère de -10 à 10). */
const FLECHE = 'M0 -9 L6.2 1.5 L2.2 0.4 L2.2 9 L-2.2 9 L-2.2 0.4 L-6.2 1.5 Z';
const JOURS_LONGS = ['DIMANCHE', 'LUNDI', 'MARDI', 'MERCREDI', 'JEUDI', 'VENDREDI', 'SAMEDI'];
const jourLongSeul = (iso: string) => JOURS_LONGS[dateUtc(iso).getUTCDay()];
const jourCourt = (iso: string) => JOURS[dateUtc(iso).getUTCDay()];
const dateCourte = (iso: string) => `${dateUtc(iso).getUTCDate()} ${MOIS_COURT[dateUtc(iso).getUTCMonth()]}`;
/** « Du 14 au 20 décembre 2026 », ou « Du 28 décembre 2026 au 3 janvier 2027 ». */
function periode(debut: string, fin: string) {
  const a = dateUtc(debut);
  const b = dateUtc(fin);
  const jb = `${b.getUTCDate()} ${MOIS[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
  if (a.getUTCFullYear() !== b.getUTCFullYear()) return `Du ${a.getUTCDate()} ${MOIS[a.getUTCMonth()]} ${a.getUTCFullYear()} au ${jb}`;
  if (a.getUTCMonth() !== b.getUTCMonth()) return `Du ${a.getUTCDate()} ${MOIS[a.getUTCMonth()]} au ${jb}`;
  return `Du ${a.getUTCDate()} au ${jb}`;
}
const degres = (v: number | null) => (v == null ? '–' : `${Math.round(v)}°`);
const mm = (v: number | null) => (v == null ? '–' : `${String(v).replace('.', ',')} mm`);

/** Direction d'où vient le vent (degrés), en toutes lettres. */
const directionVent = (deg: number) => ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'][Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/** Le vent pour le texte : dans les Pyrénées-Orientales et l'Aude, un vent de nord-ouest ou de nord est la Tramontane. */
const nomVent = (deg: number, dep: string) => {
  const d = directionVent(deg);
  return (dep === '66' || dep === '11') && (d === 'nord-ouest' || d === 'nord') ? 'Tramontane' : `vent de ${d}`;
};

/** Mise en page d'un format : zone du titre, zone des sept jours, tailles de police. */
function miseEnPage(L: number, H: number, avecLogo = false, tiktok = false, sapins = false) {
  const vertical = H > L * 1.2;
  if (tiktok) {
    // Tout l'essentiel dans la zone que TikTok ne recouvre pas : sous la barre du haut, au-dessus de la description, à gauche des boutons.
    const s = 1;
    const kv = 1;
    const pad = SURE.gauche;
    const hTitre = 325;
    const hPied = 112;
    const jours = { x: pad, y: SURE.haut + hTitre, w: L - pad - SURE.droite, h: H - SURE.bas - hPied - SURE.haut - hTitre };
    return { vertical, kv, s, pad, hTitre, hPied, jours, titre: { x: 0, y: SURE.haut - 14, w: L - SURE.droite + 10, h: hTitre } };
  }
  const s = Math.min(L, H) / 1080;
  // Hauteurs des stories (1080×1920) ramenées au portrait 1080×1350.
  const kv = vertical ? Math.min(1, H / 1920) : 1;
  const pad = Math.round((vertical ? 56 : H < 700 ? 34 : 56) * (vertical ? 1 : Math.max(0.7, s)));
  const hTitre = vertical ? Math.round(300 * Math.max(0.75, kv)) : H < 700 ? 118 : Math.round(200 * s);
  // Pied plus haut quand le logo y est posé (en bas à droite), pour qu'il reste lisible.
  // Avec des sapins (thème Noël), le bas est plus haut : rien ne peut dépasser sur les jours, leur cime serait coupée.
  const hPied = Math.max(sapins && !vertical ? Math.round(150 * s) : 0, vertical ? Math.round(230 * kv) : H < 700 ? 52 : Math.round(110 * s)) + (avecLogo && !vertical ? Math.round(34 * Math.max(0.7, s)) : 0);
  const jours = { x: pad, y: pad + hTitre, w: L - 2 * pad, h: H - pad - hTitre - hPied };
  // En hauteur, le titre laisse une bande libre à droite pour les décorations (boules de Noël…).
  return { vertical, kv, s, pad, hTitre, hPied, jours, titre: { x: 0, y: Math.round(pad * 0.7), w: vertical ? L - 130 : pad + L * 0.62, h: Math.round(pad * 0.3) + hTitre - 10 } };
}

/** Zones de sécurité TikTok (1080×1920) : barre du haut, description et navigation en bas, boutons à droite. */
const SURE = { haut: 170, bas: 335, gauche: 56, droite: 150 };

const DIRECTIONS_COURTES = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
const directionCourte = (deg: number) => DIRECTIONS_COURTES[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/**
 * Accroche du format TikTok, tirée des prévisions : le fait marquant de la période (vent fort, grosse pluie, chaleur, gel), sinon la
 * température la plus haute. Modifiable dans le champ « Titre ».
 */
function accrocheSemaine(jours: Jour[], dep: string): string {
  const jourDe = (j: Jour) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long' }).format(dateUtc(j.date));
  const plus = (k: 'rafale' | 'pluie' | 'maxi') => jours.filter((j) => j[k] != null).sort((a, b) => b[k]! - a[k]!)[0];
  const froid = jours.filter((j) => j.mini != null).sort((a, b) => a.mini! - b.mini!)[0];
  const r = plus('rafale');
  const p = plus('pluie');
  const c = plus('maxi');
  const vent = (j: Jour) => {
    const nom = j.direction != null ? nomVent(j.direction, dep) : '';
    return `${nom === 'Tramontane' ? 'Tramontane' : 'Rafales'} jusqu’à ${Math.round(j.rafale!)} km/h ${jourDe(j)}`;
  };
  const pluie = (j: Jour) => `Jusqu’à ${String(Math.round(j.pluie!)).replace('.', ',')} mm de pluie ${jourDe(j)}`;
  const chaleur = (j: Jour) => `Chaleur : ${Math.round(j.maxi!)}°C ${jourDe(j)}`;
  const gel = (j: Jour) => `Gel : ${Math.round(j.mini!)}°C ${jourDe(j)} matin`;
  if (r && r.rafale! >= 70) return vent(r);
  if (p && p.pluie! >= 20) return pluie(p);
  if (c && c.maxi! >= 33) return chaleur(c);
  if (froid && froid.mini! <= -2) return gel(froid);
  if (r && r.rafale! >= 50) return vent(r);
  if (p && p.pluie! >= 10) return pluie(p);
  if (c && c.maxi! >= 30) return chaleur(c);
  if (froid && froid.mini! <= 0) return gel(froid);
  return c ? `Jusqu’à ${Math.round(c.maxi!)}°C ${jourDe(c)}` : 'Météo des prochains jours';
}

/** Chiffre fort d'un titre (« 75 km/h », « 17°C », « 20 mm ») : mis en couleur, et agrandi en zoom dans la vidéo. */
const CHIFFRE_FORT = /(-?\d+(?:,\d+)?\s?(?:km\/h|°C?|mm|cm))/;
const JAUNE_FORT = '#ffc629';
/** Les morceaux du titre : mots et chiffres forts. */
function morceaux(titre: string): { texte: string; fort: boolean }[] {
  return titre.split('\n').flatMap((l) => l.split(CHIFFRE_FORT).flatMap((x, k): { texte: string; fort: boolean }[] => (k % 2 ? [{ texte: x, fort: true }] : x.split(' ').filter(Boolean).map((mot) => ({ texte: mot, fort: false })))));
}

/**
 * Trois titres de Noël tirés des prévisions des 24 et 25 décembre : proposés seulement quand le vent (et la douceur) annoncés les
 * justifient. `surtitre` : la ligne au-dessus du titre, à la place de la commune et des dates.
 */
function titresDeNoel(jours: Jour[], dep: string, secteur: string): { surtitre: string; titre: string; dates: string[] }[] {
  const fete = jours.filter((j) => /-12-2[45]$/.test(j.date));
  const venteux = fete.filter((j) => j.rafale != null).sort((a, b) => b.rafale! - a.rafale!)[0];
  if (!venteux || venteux.rafale! < 50) return [];
  const lieu = secteur.toUpperCase();
  const vent = `${Math.round(venteux.rafale!)} km/h`;
  const maxi = Math.max(...fete.map((j) => j.maxi ?? -99));
  const dates = fete.map((j) => j.date);
  const tramontane = venteux.direction != null && nomVent(venteux.direction, dep) === 'Tramontane';
  const reveillon = venteux.date.endsWith('24');
  const quand = fete.length === 2 ? '24 ET 25 DÉCEMBRE' : `${Number(dates[0].slice(8))} DÉCEMBRE`;
  return [
    { surtitre: `SPÉCIAL NOËL • ${lieu}`, titre: `${tramontane ? 'LA TRAMONTANE' : 'LE VENT'}\nS’INVITE ${reveillon ? 'AU RÉVEILLON' : 'À NOËL'} !\n${vent}`, dates },
    ...(maxi >= 15 ? [{ surtitre: `MÉTÉO ${dep}`, titre: `NOËL AU BALCON\nMAIS DANS LE VENT !\n${Math.round(maxi)}°C • ${vent}`, dates }] : []),
    { surtitre: `${lieu} • ${quand}`, titre: `UN NOËL\nBIEN VENTEUX !\nJusqu’à ${vent}`, dates },
  ];
}

/** Ce que la vidéo TikTok anime elle-même : chiffres qui défilent et pictos qui flottent, repérés sur l'affiche. */
interface Anime {
  jour: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** `droite` : calé à droite, contre son unité. `fort` : la plus forte rafale, qui grossit brièvement de temps en temps. */
  compteur?: { valeur: number; police: string; couleur: string; droite: boolean; fort: boolean };
  /** Flèche du vent : angle et taille, elle vibre dans la vidéo. */
  fleche?: { angle: number; taille: number };
  image?: HTMLImageElement;
  /** Picto en relief, redessiné à chaque image (soleil qui tourne, nuages qui dérivent). */
  picto?: string;
}

export default function MeteoSemaine({ logoId }: { logoId: string }) {
  const [dep, setDep] = useState('66');
  const [modeleChoisi, setModele] = useState('melange');
  const [donnees, setDonnees] = useState<{ cle: string; debut: string; villes: Ville[] } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [codeVille, setCodeVille] = useState<string | null>(null);
  const [themeId, setThemeId] = useState<IdThemeSemaine>('noel');
  const [club, setClub] = useState<CouleursClub>(PALETTES_CLUB[0].couleurs);
  // Vidéo : éléments qui passent devant l'écran (ceux du thème tant qu'on n'a rien changé), intensité, durée de la fin, aperçu animé.
  const [particulesSaisies, setParticules] = useState<TypeParticule[] | null>(null);
  const [intensite, setIntensite] = useState(1);
  const [dureeFinSaisie, setDureeFin] = useState<number | null>(null);
  // Longueur de la vidéo : l'animation rejouée 1 à 10 fois, ou une durée totale (l'animation se joue une fois, puis l'affiche reste).
  const [reglageDuree, setReglageDuree] = useState<'boucle' | 'duree'>('boucle');
  const [boucles, setBoucles] = useState(1);
  const [dureeSaisie, setDureeSaisie] = useState('15');
  const [apercuAnime, setApercuAnime] = useState(true);
  /** Aperçu figé par un clic sur l'affiche. */
  const [enPause, setEnPause] = useState(false);
  const ecouleApercu = useRef(0);
  const musique = useMusique();
  const calqueAnime = useRef<HTMLCanvasElement>(null);
  /** Traînées de vent de l'aperçu, sous les textes. */
  const calqueVent = useRef<HTMLCanvasElement>(null);
  const [formatId, setFormatId] = useState<IdFormat>('facebook');
  const [voir, setVoir] = useState({ temperatures: true, pictos: true, relief: true, rafales: true, direction: true, pluie: false, deco: true, logo: true });
  const [calquesCoupes, setCalquesCoupes] = useState<Set<string>>(new Set());
  const [titreSaisi, setTitre] = useState<string | null>(null);
  /** TikTok : ligne au-dessus du titre, à la place de la commune et des dates. */
  const [surtitre, setSurtitre] = useState('');
  const [sousTitreSaisi, setSousTitre] = useState<string | null>(null);
  const [secteurSaisi, setSecteurSaisi] = useState<string | null>(null);
  const [retouches, setRetouches] = useState<Record<string, Partial<Pick<Jour, 'mini' | 'maxi' | 'rafale' | 'pluie'>>>>({});
  /** Jours retirés de l'affiche (dates) : on choisit les jours à montrer. */
  const [joursRetires, setJoursRetires] = useState<Set<string>>(new Set());
  const [couche, setCouche] = useState<Couche>('tout');
  /** Vidéo TikTok : chiffres et pictos masqués sur les calques des jours, la vidéo les dessine elle-même (compteurs, pictos qui flottent). */
  const [animesCaches, setAnimesCaches] = useState(false);
  const [fonduNoir, setFonduNoir] = useState(true);
  const [export_, setExport] = useState<string | null>(null);
  const [largeurDispo, setLargeurDispo] = useState(900);
  const colonne = useRef<HTMLDivElement>(null);
  const affiche = useRef<HTMLDivElement>(null);

  const modeles = useMemo(() => modelesProposes(dep), [dep]);
  const modele = modeles.some((m) => m.id === modeleChoisi) ? modeleChoisi : 'melange';
  const cle = `${dep}|${modele}`;
  useEffect(() => {
    if (donnees?.cle === cle) return;
    const c = new AbortController();
    setErreur(null);
    fetch(`/api/carte-meteo/semaine/?dep=${dep}&modele=${modele}`, { signal: c.signal })
      .then(async (r) => {
        const j = (await r.json().catch(() => null)) as { debut?: string; villes?: Ville[]; erreur?: string } | null;
        if (!r.ok || !j?.villes) throw new Error(j?.erreur ?? 'Prévisions indisponibles.');
        setDonnees({ cle, debut: j.debut!, villes: j.villes });
        setRetouches({});
      })
      .catch((e: Error) => e.name !== 'AbortError' && setErreur(e.message));
    return () => c.abort();
  }, [cle, dep, modele, donnees?.cle]);

  useEffect(() => {
    const n = colonne.current;
    if (!n) return;
    const o = new ResizeObserver(() => setLargeurDispo(n.clientWidth));
    o.observe(n);
    return () => o.disconnect();
  }, []);

  const villes = useMemo(() => (donnees?.villes ?? []).slice().sort((a, b) => Number(!!b.prioritaire) - Number(!!a.prioritaire) || a.nom.localeCompare(b.nom, 'fr')), [donnees]);
  const ville = villes.find((v) => v.code === codeVille) ?? villes.find((v) => v.nom === 'Perpignan') ?? villes[0];
  const tousJours: Jour[] = (ville?.jours ?? []).map((j) => ({ ...j, ...retouches[j.date] }));
  const jours = tousJours.filter((j) => !joursRetires.has(j.date));
  const secteur = secteurSaisi ?? ville?.nom ?? '';
  // « Météo de la semaine » seulement quand les jours partent d'un lundi ; sinon « Météo des prochains jours ».
  const debutLundi = !!jours[0] && dateUtc(jours[0].date).getUTCDay() === 1;
  const titreClassique = titreSaisi?.replace(/\n/g, ' ') ?? (debutLundi || !jours.length ? 'Météo de la semaine' : 'Météo des prochains jours');
  // Ligne des dates sous le titre, modifiable elle aussi.
  const sousTitre = sousTitreSaisi ?? (jours.length ? periode(jours[0].date, jours[jours.length - 1].date) : '');
  const themeBrut = THEMES_SEMAINE.find((t) => t.id === themeId)!;
  // Thèmes Foot et Rugby : fond, couleur unie et surlignage viennent des couleurs du club.
  const theme = themeBrut.selonClub ? { ...themeBrut, ...themeBrut.selonClub(club) } : themeBrut;
  const palette = theme.selonClub ? [club[0], club[1], '#ffffff'] : theme.palette;
  const format = FORMATS.find((f) => f.id === formatId)!;
  const tiktok = format.id === 'tiktok';
  // TikTok : une accroche tirée des prévisions à la place du titre générique.
  const titre = tiktok ? titreSaisi ?? (jours.length ? accrocheSemaine(jours, dep) : titreClassique) : titreClassique;
  // TikTok : des traînées de vent s'ajoutent quand de fortes rafales sont annoncées.
  const ventMax = Math.max(0, ...jours.map((j) => j.rafale ?? 0));
  const particules = particulesSaisies ?? (tiktok && ventMax >= 50 && !theme.particules.includes('vent') ? [...theme.particules, 'vent' as const] : theme.particules);
  const nbMots = morceaux(titre).length;
  const allure = useVitesse();
  const { vitesse } = allure;
  const entree = calendrier(jours.length, tiktok, nbMots, vitesse);
  const propositions = themeId === 'noel' ? titresDeNoel(tousJours, dep, secteur) : [];
  const { L, H } = format;
  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);
  const final = useEcranFin(titre, logoId);
  const logoUrl = voir.logo ? logo?.fichier ?? null : null;
  const m = miseEnPage(L, H, !!logoUrl, tiktok, theme.id === 'noel' && voir.deco && !calquesCoupes.has('noel:sapins'));
  const zone: ZoneLibre = { L, H, jours: m.jours, titre: m.titre, club, catalan: dep === '66', vent: ventMax };
  // Hauteur du logo : tient dans le pied de l'affiche.
  const hLogo = tiktok ? 84 : m.vertical ? 110 * m.kv : Math.min((H < 700 ? 62 : 96) * Math.max(0.75, m.s), m.hPied - 12);
  const modelesCites = [...new Set(jours.flatMap((j) => j.modeles))].join(', ');
  // Calques de la vidéo (voir `Couche`) : ce qui reste visible pendant leur capture.
  const avecFond = couche === 'tout' || couche === 'fond';
  const avecPied = couche === 'tout' || couche === 'pied';
  const avecTitre = couche === 'tout' || couche === 'titre';
  const avecJours = couche === 'tout' || typeof couche === 'number';
  // Cases des jours : elles se partagent la largeur (ou la hauteur), sans devenir démesurées quand il n'y a que 1 à 3 jours.
  const nCases = Math.max(1, jours.length);
  const ecartJours = tiktok ? 14 : m.vertical ? 16 : Math.round(12 * Math.max(0.7, m.s));
  const lCase = (m.jours.w - (Math.max(3, nCases) - 1) * ecartJours) / Math.max(3, nCases);
  // TikTok : les cases prennent toute la hauteur libre, même avec deux ou trois jours.
  const hCase = tiktok ? (m.jours.h - (nCases - 1) * ecartJours) / nCases : (m.jours.h - (Math.max(4, nCases) - 1) * ecartJours) / Math.max(4, nCases);
  // TikTok : 12 à 15 secondes en tout.
  const dureeFin = dureeFinSaisie ?? (tiktok ? 10 : 8);
  const enBoucle = reglageDuree === 'boucle';
  const dureeChoisie = Math.max(DUREE_MIN, Math.ceil(entree.total + 4), Math.min(DUREE_MAX, Math.round(Number(dureeSaisie)) || DUREE_MIN));
  const dureeBoucle = enBoucle ? entree.total + dureeFin : dureeChoisie;
  const nbBoucles = enBoucle ? boucles : 1;
  const dureeTotale = dureeBoucle * nbBoucles;
  const dureeVideo = dureeTotale + (final.fin ? DUREE_FIN : 0);
  const facteur = Math.min(1, largeurDispo / L, (m.vertical ? 760 : 620) / H);

  // Aperçu animé : les éléments de la vidéo passent devant l'affiche (calque à part, jamais pris dans les images JPEG, PNG, WEBP).
  const cleParticules = particules.join(',');
  useEffect(() => {
    const c = calqueAnime.current;
    if (!c || !apercuAnime || !particules.length) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const dessiner = preparerDevant(particules, L, H, intensite, palette, zone);
    const vent = preparerVent(particules, L, H, intensite);
    let id = 0;
    const debut = performance.now() - ecouleApercu.current * 1000;
    const peindre = (t: number) => {
      ctx.clearRect(0, 0, L, H);
      dessiner(ctx, t);
      const sous = calqueVent.current?.getContext('2d');
      if (sous) {
        sous.clearRect(0, 0, L, H);
        vent?.(sous, t);
      }
    };
    const image = (maintenant: number) => {
      ecouleApercu.current = Math.max(0, maintenant - debut) / 1000;
      peindre(ecouleApercu.current);
      id = requestAnimationFrame(image);
    };
    // En pause : l'image du moment, figée.
    if (enPause) {
      peindre(ecouleApercu.current);
      return () => ctx.clearRect(0, 0, L, H);
    }
    id = requestAnimationFrame(image);
    return () => {
      cancelAnimationFrame(id);
      ctx.clearRect(0, 0, L, H);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleParticules, L, H, intensite, apercuAnime, enPause, palette?.join(','), jours.length > 0, m.jours.y, m.jours.h]);

  const jourLong = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric' }).format(dateUtc(iso));

  /** « Générer le texte » : une ligne par jour (températures arrondies, pluie, rafales notables). */
  const redigerSemaine = async () => {
    if (!jours.length) return null;
    const lignes = jours.map((j) => {
      const faits = [
        j.mini != null && j.maxi != null ? `${Math.round(j.mini)} à ${Math.round(j.maxi)}°C` : '',
        j.pluie == null ? '' : j.pluie >= 1 ? `pluie ${Math.round(j.pluie)} mm` : 'temps sec',
        j.rafale != null && j.rafale >= 40 ? `rafales à ${Math.round(j.rafale)} km/h` : '',
      ].filter(Boolean);
      const jour = jourLong(j.date);
      return `${jour.charAt(0).toUpperCase()}${jour.slice(1)} : ${faits.join(', ')}.`;
    });
    return typographieFr([`${titreClassique} à ${secteur}, ${periode(jours[0].date, jours[jours.length - 1].date).replace(/^Du/, 'du')}.`, ...lignes].join('\n'));
  };

  /** Données du « Texte IA » : les sept jours de l'affiche, retouches comprises. */
  const donneesTexte = (): CarteTexte | null => {
    if (!jours.length) return null;
    const rubrique = (nom: string, unite: string, k: 'mini' | 'maxi' | 'rafale' | 'pluie', sens: RubriqueTexte['sens'] = 'plus hautes'): RubriqueTexte => {
      const classement = jours
        .filter((j) => j[k] != null)
        // Rafales : la direction d'où vient le vent, pour que le texte puisse nommer la Tramontane ou le Mistral.
        .map((j) => ({ lieu: k === 'rafale' && j.direction != null ? `${jourLong(j.date)} (${nomVent(j.direction, dep)})` : jourLong(j.date), valeur: Math.round(j[k]!) }))
        .sort((a, b) => (sens === 'plus hautes' ? b.valeur - a.valeur : a.valeur - b.valeur));
      return { nom, unite, sens, preposition: 'pour', classement };
    };
    return {
      type: 'Prévision météo sur 7 jours',
      titre: titreClassique,
      periode: periode(jours[0].date, jours[jours.length - 1].date),
      zone: secteur,
      source: `Modèles ${modelesCites}`,
      rubriques: [
        rubrique('Températures maximales', '°C', 'maxi'),
        rubrique('Températures minimales', '°C', 'mini', 'plus basses'),
        rubrique('Rafales de vent', 'km/h', 'rafale'),
        rubrique('Cumuls de pluie', 'mm', 'pluie'),
      ].filter((r) => r.classement.length),
    };
  };

  async function exporter(type: 'jpeg' | 'png' | 'webp' | 'mp4' | 'gif') {
    if (!affiche.current) return;
    const nom = `meteo-semaine-${secteur.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}-${donnees?.debut ?? ''}-${format.id}`;
    try {
      if (type === 'mp4' || type === 'gif') {
        // Entrée animée : le titre glisse depuis la gauche, puis les jours arrivent un par un (avec un léger rebond) au-dessus du fond ;
        // l'affiche complète reste ensuite affichée, et le tout se rejoue `nbBoucles` fois. Neige, pluie, feuilles… passent devant l'écran tout du long, la musique
        // choisie est ajoutée. Chaque calque est capturé à part puis assemblé image par image.
        const n = jours.length;
        const capture = async (c: Couche, k: number) => {
          setExport(`Images de la vidéo… ${k}/${n + 3}`);
          flushSync(() => setCouche(c));
          await new Promise((r) => setTimeout(r, 120));
          return capturerCanevas(affiche.current!, L, H, 1, c === 'fond' ? theme.uni : 'transparent');
        };
        // TikTok : repérage des chiffres et des pictos que la vidéo anime, puis capture des jours sans eux.
        const animes: Anime[] = [];
        const mots: { x: number; y: number; w: number; h: number; fort: boolean }[] = [];
        if (tiktok) {
          const base = affiche.current.getBoundingClientRect();
          affiche.current.querySelectorAll<HTMLElement>('[data-anime-jour]').forEach((e) => {
            const r = e.getBoundingClientRect();
            const a: Anime = { jour: Number(e.dataset.animeJour), x: (r.left - base.left) / facteur, y: (r.top - base.top) / facteur, w: r.width / facteur, h: r.height / facteur };
            if (e.dataset.picto) a.picto = e.dataset.picto;
            else if (e.dataset.fleche) a.fleche = { angle: Number(e.dataset.fleche), taille: Number(e.dataset.taille) };
            else if (e instanceof HTMLImageElement) a.image = e;
            else {
              const st = getComputedStyle(e);
              a.compteur = { valeur: Number(e.dataset.compteur), police: `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`, couleur: st.color, droite: e.dataset.droite != null, fort: e.dataset.fort != null };
            }
            animes.push(a);
          });
          affiche.current.querySelectorAll<HTMLElement>('[data-mot]').forEach((e) => {
            const r = e.getBoundingClientRect();
            mots.push({ x: (r.left - base.left) / facteur, y: (r.top - base.top) / facteur, w: r.width / facteur, h: r.height / facteur, fort: e.dataset.mot === 'fort' });
          });
          flushSync(() => setAnimesCaches(true));
        }
        const fond = await capture('fond', 1);
        const pied = await capture('pied', 2);
        const calqueTitre = await capture('titre', 3);
        const calquesJours: HTMLCanvasElement[] = [];
        for (let i = 0; i < n; i++) calquesJours.push(await capture(i, i + 4));
        setCouche('tout');
        setAnimesCaches(false);
        // Décorations : redessinées à chaque image, elles bougent (soleil qui tourne, drapeau qui flotte, bateaux qui tanguent…).
        const decor = voir.deco ? await preparerDecor(theme, zone, calquesCoupes, L, H) : null;
        const vent = preparerVent(particules, L, H, intensite);
        const surcouche = particules.length ? preparerDevant(particules, L, H, intensite, palette, zone) : undefined;
        if (final.fin) await policesFin();
        // Le GIF tourne en boucle tout seul : une seule fois l'animation suffit.
        const dureeAffiche = type === 'gif' ? dureeBoucle : dureeTotale;
        const anime = avecFin(
          dureeAffiche,
          async (ctx, t) => {
            // `tb` : instant dans la boucle en cours ; décorations et pictos suivent `t`, sans à-coup d'une boucle à l'autre.
            const boucle = Math.min(nbBoucles - 1, Math.floor(t / dureeBoucle + 1e-6));
            const tb = Math.max(0, t - boucle * dureeBoucle);
            const visible = boucle < nbBoucles - 1 && type === 'mp4' ? borne((dureeBoucle - tb) / FONDU_BOUCLE) : 1;
            ctx.drawImage(fond, 0, 0, L, H);
            if (decor) await decor(ctx, t);
            // Le vent passe derrière tous les textes : titre, jours et pied sont dessinés ensuite.
            vent?.(ctx, t);
            ctx.drawImage(pied, 0, 0, L, H);
            const pt = borne(((tiktok ? t : tb) * vitesse) / ENTREE.titre);
            if (tiktok) {
              // Mot par mot, le premier visible dès la première image ; le chiffre fort arrive en zoom rapide, puis bat de temps en temps.
              // D'une boucle à l'autre, le titre reste en place.
              const debutBattement = entree.total + 0.6;
              const u = t > debutBattement ? (t - debutBattement) % 3.5 : 9;
              const battement = u < 0.5 ? 0.07 * Math.sin((u / 0.5) * Math.PI) : 0;
              mots.forEach((w, i) => {
                const p = borne((t * vitesse - (i ? i - 0.6 : -3) * MOT.pas) / (w.fort ? MOT.zoom : MOT.duree));
                if (p <= 0) return;
                const z = w.fort ? 1 + 1.3 * (1 - sortieDouce(p)) + battement : 1;
                const cx = w.x + (w.fort ? (w.w * w.x) / L : 0); // le zoom ne sort pas de l'image
                const cy = w.y + w.h / 2;
                const b = w.fort ? 12 : 9;
                ctx.save();
                ctx.globalAlpha = borne(p * 2);
                ctx.translate(cx, cy + (w.fort ? 0 : (1 - sortieDouce(p)) * 26));
                ctx.scale(z, z);
                ctx.drawImage(calqueTitre, ...source(calqueTitre, w.x - b, w.y - 4, w.w + 2 * b, w.h + 8), w.x - b - cx, w.y - 4 - cy, w.w + 2 * b, w.h + 8);
                ctx.restore();
              });
            } else if (pt > 0) {
              ctx.globalAlpha = pt * visible;
              ctx.drawImage(calqueTitre, -(1 - sortieDouce(pt)) * m.titre.w * 0.5, 0, L, H);
            }
            calquesJours.forEach((c, i) => {
              const p = borne((tb - entree.premierJour - i * entree.pas) / entree.jour);
              if (p <= 0) return;
              const d = 1 - rebond(p);
              ctx.globalAlpha = borne(p * 1.8) * visible;
              // TikTok : une ligne par la gauche, la suivante par la droite ; stories : de la droite ; colonnes : du bas.
              const dx = tiktok ? d * L * 0.75 * (i % 2 ? 1 : -1) : m.vertical ? d * L * 0.3 : 0;
              ctx.drawImage(c, dx, m.vertical ? 0 : d * H * 0.16, L, H);
              // TikTok : pictos qui flottent, chiffres qui défilent jusqu'à leur valeur.
              const debutJour = entree.premierJour + i * entree.pas;
              for (const a of animes) {
                if (a.jour !== i) continue;
                if (a.picto) {
                  const w = a.w * (0.7 + 0.3 * rebond(p));
                  dessinerPicto3d(ctx, a.picto, a.x + dx + (a.w - w) / 2, a.y + (a.h - w) / 2, w, t + 0.01, i * 1.3);
                } else if (a.fleche) {
                  // La flèche tremble par à-coups, comme une girouette, d'autant plus que le vent est fort.
                  const force = borne(((jours[i].rafale ?? 0) - 25) / 50);
                  const secousse = force * (0.35 + 0.65 * Math.max(0, Math.sin(t * 2 + i)));
                  const u = a.fleche.taille / 20;
                  ctx.save();
                  ctx.translate(a.x + dx + a.w / 2, a.y + a.h / 2);
                  ctx.rotate(((a.fleche.angle + Math.sin(t * 26 + i * 2) * 5 * secousse) * Math.PI) / 180);
                  ctx.translate(0, Math.sin(t * 19 + i) * 0.5 * secousse * u);
                  ctx.scale(u, u);
                  ctx.fillStyle = JAUNE_FORT;
                  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
                  ctx.lineWidth = 0.8;
                  const f = new Path2D(FLECHE);
                  ctx.fill(f);
                  ctx.stroke(f);
                  ctx.restore();
                } else if (a.image) {
                  const zoom = 0.7 + 0.3 * rebond(p);
                  const flotte = Math.sin((t / 2.6 + i * 0.37) * 2 * Math.PI) * a.h * 0.04;
                  const w = a.w * zoom;
                  const h = a.h * zoom;
                  ctx.save();
                  ctx.filter = 'drop-shadow(0 6px 10px rgba(0,0,0,0.45))';
                  ctx.drawImage(a.image, a.x + dx + (a.w - w) / 2, a.y + (a.h - h) / 2 + flotte, w, h);
                  ctx.restore();
                } else if (a.compteur) {
                  const q = sortieDouce(borne(((tb - debutJour) * vitesse - 0.1) / 1.1));
                  ctx.save();
                  ctx.font = a.compteur.police;
                  ctx.fillStyle = a.compteur.couleur;
                  ctx.textAlign = a.compteur.droite ? 'right' : 'center';
                  ctx.textBaseline = 'middle';
                  ctx.shadowColor = 'rgba(0,0,0,0.55)';
                  ctx.shadowBlur = 6;
                  ctx.shadowOffsetY = 2;
                  // La plus forte rafale grossit un court instant, en alternance avec le chiffre du titre.
                  const v = t - (entree.total + 2.3);
                  const pouls = a.compteur.fort && v > 0 && v % 3.5 < 0.6 ? 1 + 0.2 * Math.sin(((v % 3.5) / 0.6) * Math.PI) : 1;
                  ctx.translate(a.x + dx + (a.compteur.droite ? a.w : a.w / 2), a.y + a.h / 2);
                  ctx.scale(pouls, pouls);
                  ctx.fillText(`${Math.round(a.compteur.valeur * q)}`, 0, 0);
                  ctx.restore();
                }
              }
            });
            ctx.globalAlpha = 1;
          },
          final.fin,
          L,
          H,
          1,
        );
        const blob = await encoderAnime(
          type,
          anime.duree,
          L,
          H,
          anime.dessiner,
          {
            musique: type === 'mp4' ? await musique.prete() : null,
            surcouche: final.fin ? sousPanneau(surcouche, dureeAffiche, L, H) : surcouche,
            fonduNoir: fonduNoir ? 0.8 : 0,
            progres: (p) => setExport(avancementVideo(type, p)),
          },
        );
        telechargerBlob(blob, `${nom}.${type}`);
      } else {
        setExport('Export…');
        const c = await capturerCanevas(affiche.current, L, H, 1, theme.uni);
        const blob = await new Promise<Blob | null>((r) => c.toBlob(r, `image/${type}`, 0.93));
        if (!blob) throw new Error("Ce format d'image n'est pas pris en charge par ce navigateur.");
        telechargerBlob(blob, `${nom}.${type === 'jpeg' ? 'jpg' : type}`);
      }
      setExport(null);
    } catch (e) {
      console.error('Météo de la semaine', e);
      setExport(e instanceof Error && e.message ? e.message : "L'export a échoué. Réessayez dans un instant.");
    } finally {
      setCouche('tout');
    }
  }

  const choisirProposition = (p: (typeof propositions)[number]) => {
    setSurtitre(p.surtitre);
    setTitre(p.titre);
    setJoursRetires(new Set(tousJours.filter((j) => !p.dates.includes(j.date)).map((j) => j.date)));
  };

  const bouton = (actif: boolean) => `rounded-full border px-3 py-1 text-[13px] font-semibold ${actif ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-bg hover:border-[#e00020]'}`;
  const champ = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
  const retoucher = (date: string, k: 'mini' | 'maxi' | 'rafale' | 'pluie', v: string) =>
    setRetouches((r) => ({ ...r, [date]: { ...r[date], [k]: v === '' ? null : Number(v.replace(',', '.')) } }));

  return (
    <div className="min-w-0" ref={colonne}>
      <div className="mb-3 grid gap-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-medium">
            <span className="mb-1 block">Département</span>
            <select value={dep} onChange={(e) => { setDep(e.target.value); setCodeVille(null); setSecteurSaisi(null); }} className={champ}>
              {CODES_DEPARTEMENTS.map((d) => (
                <option key={d} value={d}>{d} – {DEPARTEMENTS_FR[d] ?? d}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            <span className="mb-1 block">Commune</span>
            <select value={ville?.code ?? ''} onChange={(e) => { setCodeVille(e.target.value); setSecteurSaisi(null); setRetouches({}); }} className={champ} disabled={!villes.length}>
              {villes.map((v) => (
                <option key={v.code} value={v.code}>{v.nom}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            <span className="mb-1 block">Modèle</span>
            <select value={modele} onChange={(e) => setModele(e.target.value)} className={`${champ} max-w-[26rem]`}>
              {modeles.map((x) => (
                <option key={x.id} value={x.id}>{x.nom}</option>
              ))}
            </select>
          </label>
        </div>
        {tousJours.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Jours">
            <span className="mr-1 w-28 text-sm font-medium">Jours</span>
            {tousJours.map((j) => {
              const actif = !joursRetires.has(j.date);
              return (
                <button
                  key={j.date}
                  type="button"
                  aria-pressed={actif}
                  // Au moins un jour reste sur l'affiche.
                  disabled={actif && jours.length === 1}
                  onClick={() => setJoursRetires((x) => { const n = new Set(x); if (n.has(j.date)) n.delete(j.date); else n.add(j.date); return n; })}
                  className={bouton(actif)}
                >
                  {jourCourt(j.date)} {Number(j.date.slice(8, 10))}
                </button>
              );
            })}
            {joursRetires.size > 0 && (
              <button type="button" onClick={() => setJoursRetires(new Set())} className="text-sm text-primary underline">
                Tous
              </button>
            )}
          </div>
        )}
        <label className="flex items-center gap-2 text-sm font-medium">
          <span>Thème</span>
          <select value={themeId} onChange={(e) => { setThemeId(e.target.value as IdThemeSemaine); setParticules(null); }} className={champ}>
            {GROUPES_THEMES.map((g) => (
              <optgroup key={g} label={g}>
                {THEMES_SEMAINE.filter((t) => t.groupe === g).map((t) => (
                  <option key={t.id} value={t.id}>{t.icone} {t.nom}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {themeBrut.selonClub && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Couleurs du club">
            <span className="mr-1 text-sm font-medium">Couleurs du club</span>
            {PALETTES_CLUB.map((p) => {
              const actif = p.couleurs[0] === club[0] && p.couleurs[1] === club[1];
              return (
                <button key={p.nom} type="button" aria-pressed={actif} onClick={() => setClub(p.couleurs)} className={bouton(actif)}>
                  <span aria-hidden className="mr-1 inline-block h-3 w-3 rounded-full align-[-1px]" style={{ background: `linear-gradient(90deg, ${p.couleurs[0]} 50%, ${p.couleurs[1]} 50%)`, boxShadow: '0 0 0 1px rgba(0,0,0,0.25)' }} />
                  {p.nom}
                </button>
              );
            })}
            <label className="flex items-center gap-1 text-sm">
              Sur mesure
              <input type="color" value={club[0]} onChange={(e) => setClub([e.target.value, club[1]])} aria-label="Couleur principale" className="h-7 w-9 cursor-pointer rounded border border-border" />
              <input type="color" value={club[1]} onChange={(e) => setClub([club[0], e.target.value])} aria-label="Couleur secondaire" className="h-7 w-9 cursor-pointer rounded border border-border" />
            </label>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Format">
          <span className="mr-1 text-sm font-medium">Format</span>
          {FORMATS.map((f) => (
            <button key={f.id} type="button" aria-pressed={f.id === formatId} onClick={() => setFormatId(f.id)} className={bouton(f.id === formatId)} title={`${f.L} × ${f.H} px`}>
              {f.nom} <span className="opacity-70">{f.L}×{f.H}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {([['temperatures', 'Températures mini et maxi'], ['pictos', 'Pictos'], ...(tiktok ? ([['relief', 'Pictos 3D animés']] as const) : []), ['rafales', 'Rafales'], ['direction', 'Direction du vent'], ['pluie', 'Cumuls de pluie'], ['deco', 'Décorations'], ['logo', 'Logo']] as const).map(([k, libelle]) => (
            <label key={k} className="flex items-center gap-1.5">
              <input type="checkbox" checked={voir[k]} onChange={(e) => setVoir((v) => ({ ...v, [k]: e.target.checked }))} />
              {libelle}
            </label>
          ))}
        </div>
        {voir.deco && theme.calques.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            <span className="font-medium text-text">Décorations :</span>
            {theme.calques.filter((c) => !c.catalan || (dep === '66' && m.vertical)).map((c) => (
              <label key={c.id} className="flex items-center gap-1.5">
                <input type="checkbox" checked={!calquesCoupes.has(`${theme.id}:${c.id}`)} onChange={() => setCalquesCoupes((s) => { const n = new Set(s); const k = `${theme.id}:${c.id}`; if (n.has(k)) n.delete(k); else n.add(k); return n; })} />
                {c.nom}
              </label>
            ))}
          </div>
        )}
        {tiktok && propositions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Titres de Noël">
            <span className="mr-1 text-sm font-medium">Titres de Noël (24 et 25)</span>
            {propositions.map((p) => (
              <button key={p.titre} type="button" aria-pressed={titreSaisi === p.titre} onClick={() => choisirProposition(p)} className={bouton(titreSaisi === p.titre)}>
                {p.titre.replace(/\n/g, ' ')}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-medium">
            <span className="mb-1 block">Titre</span>
            {tiktok ? (
              <textarea rows={3} value={titre} onChange={(e) => setTitre(e.target.value)} className={`${champ} w-72`} />
            ) : (
              <input value={titre} onChange={(e) => setTitre(e.target.value)} className={`${champ} w-64`} />
            )}
          </label>
          {tiktok && (
            <label className="text-sm font-medium">
              <span className="mb-1 block">Au-dessus du titre (facultatif)</span>
              <input value={surtitre} onChange={(e) => setSurtitre(e.target.value)} placeholder="SPÉCIAL NOËL • PERPIGNAN" className={`${champ} w-72`} />
            </label>
          )}
          <label className="text-sm font-medium">
            <span className="mb-1 block">Dates (sous le titre)</span>
            <input value={sousTitre} onChange={(e) => setSousTitre(e.target.value)} className={`${champ} w-72`} />
          </label>
          {(titreSaisi != null || sousTitreSaisi != null || surtitre !== '') && (
            <button
              type="button"
              onClick={() => {
                setTitre(null);
                setSurtitre('');
                setSousTitre(null);
              }}
              className="pb-1.5 text-sm text-muted underline"
            >
              Revenir aux textes proposés
            </button>
          )}
          <label className="text-sm font-medium">
            <span className="mb-1 block">Secteur</span>
            <input value={secteur} onChange={(e) => setSecteurSaisi(e.target.value)} className={`${champ} w-56`} />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(['jpeg', 'png', 'webp'] as const).map((t) => (
              <button key={t} type="button" disabled={!jours.length || !!export_?.endsWith('…')} onClick={() => exporter(t)} className="rounded-lg bg-[#e00020] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
                {t === 'jpeg' ? 'JPEG' : t.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <fieldset className="grid gap-2 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-semibold">🎬 Vidéo animée</legend>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Ce qui passe devant l'écran">
            <span className="mr-1 text-sm font-medium">Devant l’écran</span>
            {PARTICULES.map((p) => {
              const actif = particules.includes(p.id);
              return (
                <button key={p.id} type="button" aria-pressed={actif} onClick={() => setParticules(actif ? particules.filter((x) => x !== p.id) : [...particules, p.id])} className={bouton(actif)}>
                  <span aria-hidden className="mr-1">{p.icone}</span>
                  {p.nom}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              Quantité
              <input type="range" min={0.3} max={2} step={0.1} value={intensite} onChange={(e) => setIntensite(Number(e.target.value))} />
              <span className="w-10 tabular-nums">{Math.round(intensite * 100)} %</span>
            </label>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Longueur de la vidéo">
              <span className="font-medium">Longueur</span>
              <button type="button" aria-pressed={enBoucle} onClick={() => setReglageDuree('boucle')} className={bouton(enBoucle)}>🔁 En boucle</button>
              <button type="button" aria-pressed={!enBoucle} onClick={() => setReglageDuree('duree')} className={bouton(!enBoucle)}>⏱️ Par durée</button>
              {enBoucle ? (
                <>
                  <select value={boucles} onChange={(e) => setBoucles(Number(e.target.value))} aria-label="Nombre de boucles" className={champ}>
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((b) => (
                      <option key={b} value={b}>{b} fois</option>
                    ))}
                  </select>
                  <label className="flex items-center gap-2">
                    Affiche complète pendant
                    <select value={dureeFin} onChange={(e) => setDureeFin(Number(e.target.value))} className={champ}>
                      {DUREES_FIN.map((d) => (
                        <option key={d} value={d}>{d} s</option>
                      ))}
                    </select>
                  </label>
                </>
              ) : (
                <label className="flex items-center gap-2">
                  <input type="number" min={DUREE_MIN} max={DUREE_MAX} value={dureeSaisie} onChange={(e) => setDureeSaisie(e.target.value)} onBlur={() => setDureeSaisie(String(dureeChoisie))} aria-label="Durée totale en secondes" className={`${champ} w-20`} />
                  secondes ({DUREE_MIN} à {DUREE_MAX})
                </label>
              )}
            </div>
            <span className="text-muted">
              Durée totale : {dureeVideo >= 60 ? `${Math.floor(Math.round(dureeVideo) / 60)} min ${String(Math.round(dureeVideo) % 60).padStart(2, '0')} s` : `${Math.round(dureeVideo)} s`}
            </span>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={fonduNoir} onChange={(e) => setFonduNoir(e.target.checked)} />
              Fondu au noir à la fin
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={apercuAnime} onChange={(e) => { setApercuAnime(e.target.checked); setEnPause(false); }} />
              Aperçu animé (cliquez sur l’affiche pour la mettre en pause)
            </label>
          </div>
          <ChoixVitesse etat={allure} />
          <ChoixFin etat={final} mise={{ L, H }} />
          <ChoixMusique etat={musique} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!jours.length || !!export_} onClick={() => exporter('mp4')} className="rounded-lg bg-[#e00020] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
              🎞️ Créer la vidéo MP4 ({format.nom} {L}×{H})
            </button>
            <BoutonGif disabled={!jours.length || !!export_} onClick={() => exporter('gif')} />
          </div>
        </fieldset>
        {export_ && <p className="text-sm text-muted" aria-live="polite">{export_}</p>}
        <TexteSurCarte cible={affiche} donnees={donneesTexte} redacteur={redigerSemaine} />
        {jours.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer font-medium">Retoucher les valeurs avant export</summary>
            <div className="mt-2 overflow-x-auto">
              <table className="text-sm">
                <thead>
                  <tr className="text-left text-muted">
                    <th className="pr-3">Jour</th><th className="pr-3">Mini</th><th className="pr-3">Maxi</th><th className="pr-3">Rafale (8 h à 18 h)</th><th className="pr-3">Pluie</th><th>Modèles</th>
                  </tr>
                </thead>
                <tbody>
                  {jours.map((j) => (
                    <tr key={j.date}>
                      <td className="pr-3">{jourCourt(j.date)} {dateCourte(j.date)}</td>
                      {(['mini', 'maxi', 'rafale', 'pluie'] as const).map((k) => (
                        <td key={k} className="pr-3">
                          <input type="number" step="0.1" value={j[k] ?? ''} onChange={(e) => retoucher(j.date, k, e.target.value)} className="w-20 rounded border border-border bg-surface px-1.5 py-0.5" />
                        </td>
                      ))}
                      <td className="text-muted">{j.modeles.join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </div>

      {erreur && <p role="alert" className="mb-2 text-sm text-danger">{erreur}</p>}
      {!donnees && !erreur && <p className="text-sm text-muted">Chargement des prévisions…</p>}

      {jours.length > 0 && (
        <div
          {...clicPause(apercuAnime && !enPause, () => (apercuAnime ? setEnPause((p) => !p) : setApercuAnime(true)), !export_?.includes('…') && !export_?.includes('%'))}
          style={{ width: L * facteur, height: H * facteur, margin: '0 auto', overflow: 'hidden', borderRadius: 8, position: 'relative' }}>
          {/* Texte posé sur l'affiche : seulement sur le calque du pied de la vidéo. */}
          {!avecPied && <style>{'.cmap-annotation{visibility:hidden}'}</style>}
          <div ref={affiche} style={{ width: L, height: H, transform: `scale(${facteur})`, transformOrigin: 'top left', position: 'relative', overflow: 'hidden', background: avecFond ? theme.fond : 'transparent', color: '#fff', fontFamily: TITRE }}>
            {voir.deco && couche === 'tout' && <DecorApercu theme={theme} zone={zone} coupes={calquesCoupes} L={L} H={H} anime={apercuAnime} pause={enPause} />}
            {apercuAnime && couche === 'tout' && particules.includes('vent') && (
              <canvas ref={calqueVent} className="cmap-sans-export" width={L} height={H} aria-hidden style={{ position: 'absolute', inset: 0, width: L, height: H, pointerEvents: 'none' }} />
            )}

            {/* Titre (TikTok : l'accroche, sur deux lignes au plus, dans la zone sûre) */}
            {tiktok ? (
              <div style={{ position: 'absolute', left: m.pad, top: SURE.haut, width: m.jours.w, height: m.hTitre - 20, display: 'flex', flexDirection: 'column', justifyContent: 'center', visibility: avecTitre ? undefined : 'hidden' }}>
                {surtitre && (
                  <div style={{ marginBottom: 12 }}>
                    <span data-mot="" style={{ display: 'inline-flex', alignItems: 'center', gap: 14, background: theme.accent, color: '#1a1300', borderRadius: 999, padding: '6px 22px', fontSize: Math.min(32, (m.jours.w - 120) / (surtitre.length * 0.74)), fontWeight: 800, whiteSpace: 'nowrap', boxShadow: '0 3px 10px rgba(0,0,0,0.3)' }}>
                      {zone.catalan && <SangEtOr />}
                      {surtitre}
                    </span>
                  </div>
                )}
                {lignesTitre(titre, m.jours.w, m.hTitre - 90).map((l, i) => (
                  <div key={i} style={{ fontSize: l.taille, fontWeight: 900, lineHeight: 1.06, letterSpacing: -0.5, whiteSpace: 'nowrap', textShadow: '0 4px 10px rgba(0,0,0,0.5)' }}>
                    {morceaux(l.texte).map((x, k) => (
                      <Fragment key={k}>
                        <span data-mot={x.fort ? 'fort' : ''} style={{ display: 'inline-block', color: x.fort ? JAUNE_FORT : undefined }}>{x.texte}</span>{' '}
                      </Fragment>
                    ))}
                  </div>
                ))}
                {!surtitre && <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                  <span data-mot="" style={{ display: 'inline-flex', alignItems: 'center', gap: 12, background: theme.accent, color: '#1a1300', borderRadius: 999, padding: '6px 22px', fontSize: 34, fontWeight: 800, boxShadow: '0 3px 10px rgba(0,0,0,0.3)' }}>{zone.catalan ? <SangEtOr /> : '📍'} {secteur}</span>
                  <span data-mot="" style={{ fontSize: 32, fontWeight: 700, textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}>{sousTitre}</span>
                </div>}
              </div>
            ) : (
            <div style={{ position: 'absolute', left: m.pad, top: m.pad - (m.vertical ? 0 : 6), width: m.titre.w - m.pad, visibility: avecTitre ? undefined : 'hidden' }}>
              <div style={{ fontSize: Math.min((m.vertical ? 82 : H < 700 ? 46 : 74) * (m.vertical ? Math.max(0.85, m.kv) : Math.max(0.75, m.s)), (m.titre.w - m.pad) / (Math.max(8, titre.length) * 0.7)), whiteSpace: 'nowrap', fontWeight: 900, lineHeight: 1, letterSpacing: -0.5, textTransform: 'uppercase', textShadow: '0 3px 14px rgba(0,0,0,0.45)' }}>{titre}</div>
              <div style={{ marginTop: m.vertical ? 16 : 8, fontSize: (m.vertical ? 40 : H < 700 ? 23 : 34) * (m.vertical ? Math.max(0.85, m.kv) : Math.max(0.75, m.s)), fontWeight: 700, textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}>
                {sousTitre}
              </div>
              <div style={{ marginTop: m.vertical ? 14 : 8, display: 'inline-block', background: theme.accent, color: '#1a1300', borderRadius: 999, padding: m.vertical ? '6px 22px' : '3px 14px', fontSize: (m.vertical ? 34 : H < 700 ? 19 : 28) * (m.vertical ? Math.max(0.85, m.kv) : Math.max(0.75, m.s)), fontWeight: 800, boxShadow: '0 3px 10px rgba(0,0,0,0.3)' }}>
                📍 {secteur}
              </div>
            </div>
            )}
            {logoUrl && avecPied && !tiktok && (
              // eslint-disable-next-line @next/next/no-img-element
              // Logo en bas à droite, dans le pied (au-dessus de la source en stories).
              <img src={logoUrl} alt="" style={{ position: 'absolute', right: m.pad, bottom: m.vertical ? 100 * m.kv : (m.hPied - hLogo) / 2, height: hLogo, background: logo?.fondBlanc === false ? 'transparent' : '#fff', borderRadius: 12, padding: logo?.fondBlanc === false ? 0 : 6 }} />
            )}

            {/* Les sept jours : colonnes (paysage et carré) ou lignes (stories). */}
            <div style={{ position: 'absolute', left: m.jours.x, top: m.jours.y, width: m.jours.w, height: m.jours.h, visibility: avecJours ? undefined : 'hidden', display: 'grid', gap: m.vertical ? 16 : Math.round(12 * Math.max(0.7, m.s)), justifyContent: 'center', alignContent: 'center', ...(m.vertical ? { gridTemplateRows: `repeat(${nCases}, ${hCase}px)` } : { gridTemplateColumns: `repeat(${nCases}, ${lCase}px)` }) }}>
              {jours.map((j, i) => {
                const o = couche === 'tout' || couche === i ? 1 : 0;
                if (tiktok) return <CaseTikTok key={j.date} j={j} i={i} l={m.jours.w} h={hCase} voir={voir} dep={dep} opacite={o} caches={animesCaches} fort={j.rafale === ventMax && ventMax >= 50} lettres={Math.max(...jours.map((x) => jourLongSeul(x.date).length))} />;
                return (
                  <Colonne key={j.date} j={j} vertical={m.vertical} l={m.vertical ? m.jours.w : lCase} h={m.vertical ? hCase : m.jours.h} voir={voir} opacite={o} />
                );
              })}
            </div>

            {/* Pied : source, sur une pastille sombre pour rester lisible sur les décorations (TikTok : avec le logo, au-dessus de la description). */}
            {tiktok ? (
              <div style={{ position: 'absolute', left: m.pad, width: m.jours.w, top: H - SURE.bas - m.hPied + 10, height: m.hPied - 10, visibility: avecPied ? undefined : 'hidden', display: 'flex', alignItems: 'center', gap: 16 }}>
                {logoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logoUrl} alt="" style={{ height: hLogo, background: logo?.fondBlanc === false ? 'transparent' : '#fff', borderRadius: 12, padding: logo?.fondBlanc === false ? 0 : 6 }} />
                )}
                <span style={{ background: 'rgba(5,12,28,0.62)', borderRadius: 18, padding: '8px 20px', fontFamily: "'Inter Meteo', Arial, sans-serif", fontSize: 22, fontWeight: 600, lineHeight: 1.3 }}>
                  <span style={{ display: 'block', fontSize: 31, fontWeight: 800, lineHeight: 1.2 }}>www.alertes-meteo.com</span>
                  Prévisions {modelesCites}
                </span>
              </div>
            ) : (
            <div style={{ position: 'absolute', left: m.pad, right: m.pad, bottom: m.vertical ? 40 * m.kv : Math.round(14 * Math.max(0.7, m.s)), visibility: avecPied ? undefined : 'hidden', display: 'flex', justifyContent: logoUrl && !m.vertical ? 'flex-start' : 'center' }}>
              <span style={{ background: 'rgba(5,12,28,0.62)', borderRadius: 999, padding: '4px 16px', fontFamily: "'Inter Meteo', Arial, sans-serif", fontSize: m.vertical ? 24 : H < 700 ? 14 : 19 * Math.max(0.75, m.s), fontWeight: 600 }}>
                Prévisions {modelesCites} · www.alertes-meteo.com
              </span>
            </div>
            )}
          </div>
          {apercuAnime && particules.length > 0 && (
            <canvas ref={calqueAnime} width={L} height={H} aria-hidden style={{ position: 'absolute', left: 0, top: 0, width: L * facteur, height: H * facteur, pointerEvents: 'none' }} />
          )}
        </div>
      )}
    </div>
  );
}

/** Petit écusson rayé Sang et Or, à côté de la commune (Pyrénées-Orientales). */
function SangEtOr() {
  return <span aria-hidden style={{ display: 'inline-block', width: 40, height: 27, borderRadius: 5, border: '1.5px solid rgba(26,19,0,0.55)', background: 'repeating-linear-gradient(180deg, #ffd23f 0 3px, #c8102e 3px 6px)', backgroundSize: '100% 27px' }} />;
}

/**
 * Lignes du titre TikTok et taille de chacune : la plus grande possible dans `largeur` × `hauteur`. Un titre d'un seul tenant est coupé
 * entre les mots ; une ligne qui commence par un chiffre fort (« 75 km/h ») est écrite plus gros que les autres.
 */
function lignesTitre(titre: string, largeur: number, hauteur: number): { texte: string; taille: number }[] {
  // Largeur d'une ligne en Montserrat 900, en parts de la taille des lettres.
  const mesure = (l: string) => Math.max(3, l.length) * (l === l.toUpperCase() ? 0.62 : 0.585);
  const saisies = titre.split('\n').filter((l) => l.trim());
  if (saisies.length > 1) {
    const lignes = saisies.map((texte) => ({ texte, taille: Math.min(new RegExp(`^${CHIFFRE_FORT.source}`).test(texte) ? 104 : 84, largeur / mesure(texte)) }));
    const f = Math.min(1, hauteur / (lignes.reduce((t, l) => t + l.taille, 0) * 1.06));
    return lignes.map((l) => ({ ...l, taille: l.taille * f }));
  }
  const mots = morceaux(titre).map((x) => x.texte);
  for (let taille = 96; ; taille -= 2) {
    const lignes: string[] = [];
    for (const mot of mots) {
      const suite = lignes.length ? `${lignes[lignes.length - 1]} ${mot}` : mot;
      if (lignes.length && mesure(suite) * taille <= largeur) lignes[lignes.length - 1] = suite;
      else lignes.push(mot);
    }
    if (taille <= 30 || (lignes.length * taille * 1.06 <= hauteur && lignes.every((l) => mesure(l) * taille <= largeur))) return lignes.map((texte) => ({ texte, taille }));
  }
}

/**
 * Ce qui passe devant l'écran, par type : la neige est réduite de moitié et ne tombe jamais devant le titre ni les prévisions (un décor
 * de Noël ne doit pas gêner la lecture ni passer pour de la neige annoncée). Le vent est à part (`preparerVent`).
 */
function preparerDevant(types: TypeParticule[], L: number, H: number, intensite: number, palette: string[] | undefined, zone: ZoneLibre) {
  const autres = types.filter((x) => x !== 'neige' && x !== 'vent');
  const neige = types.includes('neige') ? preparerParticules(['neige'], L, H, intensite * 0.5) : null;
  const reste = autres.length ? preparerParticules(autres, L, H, intensite, palette) : null;
  const hors = new Path2D();
  hors.rect(0, 0, L, H);
  hors.roundRect(zone.jours.x, zone.jours.y, zone.jours.w, zone.jours.h, 26);
  hors.rect(zone.titre.x, zone.titre.y, zone.titre.w, zone.titre.h - 10);
  return (ctx: CanvasRenderingContext2D, t: number) => {
    if (neige) {
      ctx.save();
      ctx.clip(hors, 'evenodd');
      neige(ctx, t);
      ctx.restore();
    }
    reste?.(ctx, t);
  };
}

/** Traînées de vent, légères, dessinées sous les textes. */
function preparerVent(types: TypeParticule[], L: number, H: number, intensite: number) {
  return types.includes('vent') ? preparerParticules(['vent'], L, H, intensite * (types.length > 1 ? 0.7 : 1)) : null;
}

/** Une journée : carte « verre dépoli » (fond sombre translucide, bord clair lumineux, ombre douce). */
function Colonne({ j, vertical, l, h, voir, opacite }: { j: Jour; vertical: boolean; l: number; h: number; voir: Record<string, boolean>; opacite: number }) {
  const picto = j.picto ? cheminPictoImage(j.picto) : undefined;
  const fleche = angleFleche(j.direction);
  const verre: React.CSSProperties = {
    background: 'linear-gradient(180deg, rgba(255,255,255,0.20) 0%, rgba(10,22,48,0.42) 38%, rgba(6,14,32,0.55) 100%)',
    border: '2px solid rgba(255,255,255,0.6)',
    borderRadius: vertical ? 26 : Math.max(16, l * 0.14),
    boxShadow: '0 12px 30px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.5)',
    opacity: opacite,
    transform: `translateY(${(1 - opacite) * 40}px)`,
    overflow: 'hidden',
  };
  const ombre = '0 2px 6px rgba(0,0,0,0.55)';
  const Vent = ({ taille }: { taille: number }) =>
    voir.rafales || voir.direction ? (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: taille * 0.15 }}>
        {voir.direction && fleche != null && (
          <svg width={taille} height={taille} viewBox="-10 -10 20 20" style={{ transform: `rotate(${fleche}deg)` }} aria-hidden>
            <path d="M0 -8 L5 2 L1.5 1 L1.5 8 L-1.5 8 L-1.5 1 L-5 2 Z" fill="#ffffff" stroke="rgba(0,0,0,0.45)" strokeWidth={0.8} />
          </svg>
        )}
        {voir.rafales && j.rafale != null && (
          <span style={{ fontFamily: CHIFFRES, fontWeight: 700, fontSize: taille * 0.82, textShadow: ombre, whiteSpace: 'nowrap' }}>
            {j.rafale} <span style={{ fontSize: taille * 0.5 }}>km/h</span>
          </span>
        )}
      </div>
    ) : null;

  if (vertical) {
    const t = h;
    return (
      <div style={{ ...verre, display: 'grid', gridTemplateColumns: '1.25fr 1fr 1.3fr 1.2fr', alignItems: 'center', padding: '0 26px', gap: 10 }}>
        <div>
          <div style={{ fontSize: t * 0.3, fontWeight: 900, lineHeight: 1 }}>{jourCourt(j.date)}</div>
          <div style={{ fontSize: t * 0.17, fontWeight: 600, opacity: 0.9 }}>{dateCourte(j.date)}</div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          {voir.pictos && picto && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picto} alt="" style={{ width: t * 0.78, height: t * 0.78, filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.45))' }} />
          )}
        </div>
        {voir.temperatures ? (
          <div style={{ fontFamily: CHIFFRES, textAlign: 'center', lineHeight: 1 }}>
            <span style={{ color: BLEU, fontSize: t * 0.36, fontWeight: 800, textShadow: ombre }}>{degres(j.mini)}</span>
            <span style={{ opacity: 0.6, fontSize: t * 0.3, margin: '0 8px' }}>/</span>
            <span style={{ color: ROUGE, fontSize: t * 0.44, fontWeight: 800, textShadow: ombre }}>{degres(j.maxi)}</span>
          </div>
        ) : <div />}
        <div style={{ display: 'grid', gap: 4, justifyItems: 'center' }}>
          <Vent taille={t * 0.24} />
          {voir.pluie && <span style={{ fontFamily: CHIFFRES, fontWeight: 700, fontSize: t * 0.2, color: '#bfe3ff', textShadow: ombre }}>💧 {mm(j.pluie)}</span>}
        </div>
      </div>
    );
  }

  const u = Math.min(l / 128, h / 400);
  return (
    <div style={{ ...verre, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-evenly', padding: `${10 * u}px ${6 * u}px` }}>
      <div style={{ textAlign: 'center', lineHeight: 1.05 }}>
        <div style={{ fontSize: 30 * u, fontWeight: 900 }}>{jourCourt(j.date)}</div>
        <div style={{ fontSize: 19 * u, fontWeight: 600, opacity: 0.9 }}>{dateCourte(j.date)}</div>
      </div>
      {voir.pictos && picto && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={picto} alt="" style={{ width: 100 * u, height: 100 * u, filter: 'drop-shadow(0 5px 9px rgba(0,0,0,0.45))' }} />
      )}
      {voir.temperatures && (
        <div style={{ fontFamily: CHIFFRES, textAlign: 'center', lineHeight: 0.95 }}>
          <div style={{ color: ROUGE, fontSize: 62 * u, fontWeight: 800, textShadow: ombre }}>{degres(j.maxi)}</div>
          <div style={{ color: BLEU, fontSize: 46 * u, fontWeight: 800, textShadow: ombre }}>{degres(j.mini)}</div>
        </div>
      )}
      <Vent taille={26 * u} />
      {voir.pluie && <div style={{ fontFamily: CHIFFRES, fontWeight: 700, fontSize: 24 * u, color: '#bfe3ff', textShadow: ombre }}>💧 {mm(j.pluie)}</div>}
    </div>
  );
}

/**
 * Une journée au format TikTok : jour, picto agrandi, puis mini, maxi et rafales bien séparés (chacun avec son intitulé), la direction du
 * vent en flèche et en toutes lettres. Case haute (2 à 4 jours) : picto à côté du jour, valeurs dessous ; case basse : tout sur une ligne.
 * `fort` : jour de la plus forte rafale. `lettres` : longueur du plus long nom de jour affiché (même taille sur toutes les cases).
 * `caches` : chiffres, flèche et picto invisibles (la vidéo les dessine elle-même, à leur place).
 */
function CaseTikTok({ j, i, l, h, voir, dep, opacite, caches, fort, lettres }: { j: Jour; i: number; l: number; h: number; voir: Record<string, boolean>; dep: string; opacite: number; caches: boolean; fort: boolean; lettres: number }) {
  const relief = voir.relief && aPicto3d(j.picto) ? j.picto : null;
  const picto = relief ? imagePicto3d(relief) : j.picto ? cheminPictoImage(j.picto) : undefined;
  const fleche = angleFleche(j.direction);
  const haute = h >= 300;
  const t = haute ? Math.min(h, 520) : h;
  const ombre = '0 2px 6px rgba(0,0,0,0.55)';
  const verre: React.CSSProperties = {
    background: 'linear-gradient(180deg, rgba(255,255,255,0.20) 0%, rgba(10,22,48,0.45) 38%, rgba(6,14,32,0.6) 100%)',
    border: '2px solid rgba(255,255,255,0.6)',
    borderRadius: 28,
    boxShadow: '0 12px 30px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.5)',
    opacity: opacite,
    overflow: 'hidden',
    width: l,
  };
  const cache: React.CSSProperties = caches ? { color: 'transparent', textShadow: 'none' } : {};
  // Chiffre animé dans la vidéo : repéré par data-anime-jour et sa valeur. L'unité, plus petite, ne bouge pas.
  const Chiffre = ({ v, suffixe, couleur, taille }: { v: number | null; suffixe: string; couleur: string; taille: number }) =>
    v == null ? (
      <span style={{ fontSize: taille, color: couleur }}>–</span>
    ) : (
      <span style={{ display: 'inline-flex', alignItems: 'flex-start', fontFamily: CHIFFRES, fontWeight: 800, fontSize: taille, lineHeight: 1, color: couleur, textShadow: ombre, whiteSpace: 'nowrap' }}>
        <span data-anime-jour={i} data-compteur={Math.round(v)} data-droite={suffixe ? '' : undefined} data-fort={!suffixe && fort ? '' : undefined} style={cache}>{Math.round(v)}</span>
        {suffixe && <span style={{ fontSize: taille * 0.56, marginTop: taille * 0.07, marginLeft: taille * 0.02 }}>{suffixe}</span>}
      </span>
    );
  const Intitule = ({ children, taille }: { children: React.ReactNode; taille: number }) => (
    <div style={{ fontFamily: "'Inter Meteo', Arial, sans-serif", fontSize: taille, fontWeight: 800, letterSpacing: 2.5, opacity: 0.85, textTransform: 'uppercase', marginBottom: taille * 0.25 }}>{children}</div>
  );
  const nomDir = j.direction != null ? nomVent(j.direction, dep) : '';
  const dirTexte = j.direction == null ? '' : haute ? (nomDir === 'Tramontane' ? 'Tramontane' : directionVent(j.direction).replace(/^./, (c) => c.toUpperCase())) : directionCourte(j.direction);
  const kv = haute ? t / 440 : t / 130;
  const tailleVal = haute ? 116 * kv : 66 * kv;
  const tailleLib = haute ? 26 * kv : 17 * kv;
  // Les rafales (flèche et chiffre) prennent plus de place que les températures.
  const colonnes: React.CSSProperties = { display: 'grid', gridTemplateColumns: [...(voir.temperatures ? ['1fr', '1fr'] : []), ...(voir.rafales || voir.direction ? ['1.55fr'] : []), ...(voir.pluie ? ['1.1fr'] : [])].join(' ') };
  const blocs = (
    <>
      {voir.temperatures && (
        <div style={{ textAlign: 'center' }}>
          <Intitule taille={tailleLib}>Mini</Intitule>
          <Chiffre v={j.mini} suffixe="°C" couleur={BLEU} taille={tailleVal} />
        </div>
      )}
      {voir.temperatures && (
        <div style={{ textAlign: 'center' }}>
          <Intitule taille={tailleLib}>Maxi</Intitule>
          <Chiffre v={j.maxi} suffixe="°C" couleur={ROUGE} taille={tailleVal} />
        </div>
      )}
      {(voir.rafales || voir.direction) && (
        <div style={{ textAlign: 'center' }}>
          <Intitule taille={tailleLib}>Rafales</Intitule>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: tailleVal * 0.1 }}>
            {voir.direction && fleche != null && (
              <svg data-anime-jour={i} data-fleche={fleche} data-taille={tailleVal * 0.92} width={tailleVal * 0.92} height={tailleVal * 0.92} viewBox="-10 -10 20 20" style={{ transform: `rotate(${fleche}deg)`, visibility: caches ? 'hidden' : undefined }} aria-hidden>
                <path d={FLECHE} fill={JAUNE_FORT} stroke="rgba(0,0,0,0.5)" strokeWidth={0.8} />
              </svg>
            )}
            {voir.rafales && <Chiffre v={j.rafale} suffixe="" couleur="#ffffff" taille={tailleVal * 0.85} />}
          </div>
          <div style={{ fontFamily: "'Inter Meteo', Arial, sans-serif", fontSize: tailleLib * 1.05, fontWeight: 700, opacity: 0.92, marginTop: 2, whiteSpace: 'nowrap' }}>
            {voir.rafales && j.rafale != null ? 'km/h' : ''}{voir.direction && dirTexte ? `${voir.rafales && j.rafale != null ? ' · ' : ''}${dirTexte}` : ''}
          </div>
        </div>
      )}
      {voir.pluie && (
        <div style={{ textAlign: 'center' }}>
          <Intitule taille={tailleLib}>Pluie</Intitule>
          <span style={{ fontFamily: CHIFFRES, fontWeight: 800, fontSize: tailleVal * 0.7, color: '#bfe3ff', textShadow: ombre }}>{mm(j.pluie)}</span>
        </div>
      )}
    </>
  );
  const image = (taille: number) =>
    voir.pictos && picto ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img data-anime-jour={i} data-picto={relief ?? undefined} src={picto} alt="" style={{ width: taille, height: taille, margin: `${-taille * 0.08}px 0`, filter: relief ? undefined : 'drop-shadow(0 6px 10px rgba(0,0,0,0.45))', visibility: caches ? 'hidden' : undefined }} />
    ) : null;
  // `entier` : JEUDI plutôt que JEU., quand la case a la place.
  const jour = (taille: number, tailleDate: number, entier = false) => (
    <div style={{ lineHeight: 1 }}>
      <div style={{ fontSize: taille, fontWeight: 900, whiteSpace: 'nowrap' }}>{entier ? jourLongSeul(j.date) : jourCourt(j.date)}</div>
      <div style={{ fontSize: tailleDate, fontWeight: 600, opacity: 0.9, marginTop: taille * 0.12 }}>{dateCourte(j.date)}</div>
    </div>
  );

  if (haute) {
    const tPicto = Math.min(226 * kv, l * 0.375);
    const tJour = Math.min(96 * kv, (l - 60 * kv - (voir.pictos ? tPicto : 0) - 10) / (lettres * 0.76));
    return (
      <div style={{ ...verre, display: 'grid', gridTemplateRows: 'auto auto', alignContent: 'space-evenly', padding: `${18 * kv}px ${30 * kv}px` }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {jour(tJour, 53 * kv, true)}
          {image(tPicto)}
        </div>
        <div style={{ ...colonnes, alignItems: 'start', gap: 22 * kv }}>{blocs}</div>
      </div>
    );
  }
  return (
    <div style={{ ...verre, display: 'grid', gridTemplateColumns: 'auto auto 1fr', alignItems: 'center', padding: `0 ${20 * kv}px`, gap: 14 * kv }}>
      {jour(38 * kv, 21 * kv)}
      {image(Math.min(t * 1.06, 141 * kv))}
      <div style={{ ...colonnes, alignItems: 'start', gap: 14 * kv }}>{blocs}</div>
    </div>
  );
}
