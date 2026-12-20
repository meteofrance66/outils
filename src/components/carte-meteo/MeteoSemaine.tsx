'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { capturerCanevas } from '@/lib/carte-meteo/ExportJpg';
import { encoderMp4Anime, telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { cheminPictoImage } from '@/lib/carte-meteo/pictos';
import { angleFleche } from '@/lib/carte-meteo/vent';
import { CODES_DEPARTEMENTS, ECHEANCE_MAX, MODELES as MODELES_METEO, modeleDisponible } from '@/lib/carte-meteo/previsions-modeles';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { GROUPES_THEMES, PALETTES_CLUB, THEMES_SEMAINE, type CouleursClub, type IdThemeSemaine, type ThemeSemaine, type ZoneLibre } from '@/lib/carte-meteo/themes-semaine';
import { PARTICULES, preparerParticules, type TypeParticule } from '@/lib/carte-meteo/particules-video';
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
const DUREES_FIN = [4, 8, 12, 20, 30];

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

/** Décorations de l'aperçu : animées (environ 30 images par seconde) quand `anime`, sinon au repos. */
function DecorApercu(props: { theme: ThemeSemaine; zone: ZoneLibre; coupes: Set<string>; L: number; H: number; anime: boolean }) {
  const [t, setT] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (!props.anime) {
      setT(undefined);
      return;
    }
    let id = 0;
    let dernier = 0;
    const debut = performance.now();
    const image = (maintenant: number) => {
      if (maintenant - dernier > 32) {
        dernier = maintenant;
        setT((maintenant - debut) / 1000);
      }
      id = requestAnimationFrame(image);
    };
    id = requestAnimationFrame(image);
    return () => cancelAnimationFrame(id);
  }, [props.anime]);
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
const dureeEntree = (n: number) => ENTREE.premierJour + Math.max(0, n - 1) * ENTREE.pas + ENTREE.jour;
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
function miseEnPage(L: number, H: number, avecLogo = false) {
  const vertical = H > L * 1.2;
  const s = Math.min(L, H) / 1080;
  // Hauteurs des stories (1080×1920) ramenées au portrait 1080×1350.
  const kv = vertical ? Math.min(1, H / 1920) : 1;
  const pad = Math.round((vertical ? 56 : H < 700 ? 34 : 56) * (vertical ? 1 : Math.max(0.7, s)));
  const hTitre = vertical ? Math.round(300 * Math.max(0.75, kv)) : H < 700 ? 118 : Math.round(200 * s);
  // Pied plus haut quand le logo y est posé (en bas à droite), pour qu'il reste lisible.
  const hPied = (vertical ? Math.round(230 * kv) : H < 700 ? 52 : Math.round(110 * s)) + (avecLogo && !vertical ? Math.round(34 * Math.max(0.7, s)) : 0);
  const jours = { x: pad, y: pad + hTitre, w: L - 2 * pad, h: H - pad - hTitre - hPied };
  return { vertical, kv, s, pad, hTitre, hPied, jours, titre: { x: 0, y: Math.round(pad * 0.7), w: pad + L * (vertical ? 0.86 : 0.62), h: Math.round(pad * 0.3) + hTitre - 10 } };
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
  const [dureeFin, setDureeFin] = useState(8);
  const [apercuAnime, setApercuAnime] = useState(true);
  const musique = useMusique();
  const calqueAnime = useRef<HTMLCanvasElement>(null);
  const [formatId, setFormatId] = useState<IdFormat>('facebook');
  const [voir, setVoir] = useState({ temperatures: true, pictos: true, rafales: true, direction: true, pluie: false, deco: true, logo: true });
  const [calquesCoupes, setCalquesCoupes] = useState<Set<string>>(new Set());
  const [titreSaisi, setTitre] = useState<string | null>(null);
  const [sousTitreSaisi, setSousTitre] = useState<string | null>(null);
  const [secteurSaisi, setSecteurSaisi] = useState<string | null>(null);
  const [retouches, setRetouches] = useState<Record<string, Partial<Pick<Jour, 'mini' | 'maxi' | 'rafale' | 'pluie'>>>>({});
  /** Jours retirés de l'affiche (dates) : on choisit les jours à montrer. */
  const [joursRetires, setJoursRetires] = useState<Set<string>>(new Set());
  const [couche, setCouche] = useState<Couche>('tout');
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
  const titre = titreSaisi ?? (debutLundi || !jours.length ? 'Météo de la semaine' : 'Météo des prochains jours');
  // Ligne des dates sous le titre, modifiable elle aussi.
  const sousTitre = sousTitreSaisi ?? (jours.length ? periode(jours[0].date, jours[jours.length - 1].date) : '');
  const themeBrut = THEMES_SEMAINE.find((t) => t.id === themeId)!;
  // Thèmes Foot et Rugby : fond, couleur unie et surlignage viennent des couleurs du club.
  const theme = themeBrut.selonClub ? { ...themeBrut, ...themeBrut.selonClub(club) } : themeBrut;
  const particules = particulesSaisies ?? theme.particules;
  const palette = theme.selonClub ? [club[0], club[1], '#ffffff'] : theme.palette;
  const format = FORMATS.find((f) => f.id === formatId)!;
  const { L, H } = format;
  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);
  const logoUrl = voir.logo ? logo?.fichier ?? null : null;
  const m = miseEnPage(L, H, !!logoUrl);
  const zone: ZoneLibre = { L, H, jours: m.jours, titre: m.titre, club };
  // Hauteur du logo : tient dans le pied de l'affiche.
  const hLogo = m.vertical ? 110 * m.kv : Math.min((H < 700 ? 62 : 96) * Math.max(0.75, m.s), m.hPied - 12);
  const modelesCites = [...new Set(jours.flatMap((j) => j.modeles))].join(', ');
  // Calques de la vidéo (voir `Couche`) : ce qui reste visible pendant leur capture.
  const avecFond = couche === 'tout' || couche === 'fond';
  const avecPied = couche === 'tout' || couche === 'pied';
  const avecTitre = couche === 'tout' || couche === 'titre';
  const avecJours = couche === 'tout' || typeof couche === 'number';
  // Cases des jours : elles se partagent la largeur (ou la hauteur), sans devenir démesurées quand il n'y a que 1 à 3 jours.
  const nCases = Math.max(1, jours.length);
  const ecartJours = m.vertical ? 16 : Math.round(12 * Math.max(0.7, m.s));
  const lCase = (m.jours.w - (Math.max(3, nCases) - 1) * ecartJours) / Math.max(3, nCases);
  const hCase = (m.jours.h - (Math.max(4, nCases) - 1) * ecartJours) / Math.max(4, nCases);
  const facteur = Math.min(1, largeurDispo / L, (m.vertical ? 760 : 620) / H);

  // Aperçu animé : les éléments de la vidéo passent devant l'affiche (calque à part, jamais pris dans les images JPEG, PNG, WEBP).
  const cleParticules = particules.join(',');
  useEffect(() => {
    const c = calqueAnime.current;
    if (!c || !apercuAnime || !particules.length) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const dessiner = preparerParticules(particules, L, H, intensite, palette);
    let id = 0;
    const debut = performance.now();
    const image = (maintenant: number) => {
      ctx.clearRect(0, 0, L, H);
      dessiner(ctx, (maintenant - debut) / 1000);
      id = requestAnimationFrame(image);
    };
    id = requestAnimationFrame(image);
    return () => {
      cancelAnimationFrame(id);
      ctx.clearRect(0, 0, L, H);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleParticules, L, H, intensite, apercuAnime, palette?.join(','), jours.length > 0]);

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
    return typographieFr([`${titre} à ${secteur}, ${periode(jours[0].date, jours[jours.length - 1].date).replace(/^Du/, 'du')}.`, ...lignes].join('\n'));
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
      titre,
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

  async function exporter(type: 'jpeg' | 'png' | 'webp' | 'mp4') {
    if (!affiche.current) return;
    const nom = `meteo-semaine-${secteur.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}-${donnees?.debut ?? ''}-${format.id}`;
    try {
      if (type === 'mp4') {
        // Entrée animée : le titre glisse depuis la gauche, puis les jours arrivent un par un (avec un léger rebond) au-dessus du fond ;
        // l'affiche complète reste ensuite `dureeFin` secondes. Neige, pluie, feuilles… passent devant l'écran tout du long, la musique
        // choisie est ajoutée. Chaque calque est capturé à part puis assemblé image par image.
        const n = jours.length;
        const capture = async (c: Couche, k: number) => {
          setExport(`Images de la vidéo… ${k}/${n + 3}`);
          flushSync(() => setCouche(c));
          await new Promise((r) => setTimeout(r, 120));
          return capturerCanevas(affiche.current!, L, H, 1, c === 'fond' ? theme.uni : 'transparent');
        };
        const fond = await capture('fond', 1);
        const pied = await capture('pied', 2);
        const calqueTitre = await capture('titre', 3);
        const calquesJours: HTMLCanvasElement[] = [];
        for (let i = 0; i < n; i++) calquesJours.push(await capture(i, i + 4));
        setCouche('tout');
        // Décorations : redessinées à chaque image, elles bougent (soleil qui tourne, drapeau qui flotte, bateaux qui tanguent…).
        const decor = voir.deco ? await preparerDecor(theme, zone, calquesCoupes, L, H) : null;
        const surcouche = particules.length ? preparerParticules(particules, L, H, intensite, palette) : undefined;
        const blob = await encoderMp4Anime(
          dureeEntree(n) + dureeFin,
          L,
          H,
          async (ctx, t) => {
            ctx.drawImage(fond, 0, 0, L, H);
            if (decor) await decor(ctx, t);
            ctx.drawImage(pied, 0, 0, L, H);
            const pt = borne(t / ENTREE.titre);
            if (pt > 0) {
              ctx.globalAlpha = pt;
              ctx.drawImage(calqueTitre, -(1 - sortieDouce(pt)) * m.titre.w * 0.5, 0, L, H);
            }
            calquesJours.forEach((c, i) => {
              const p = borne((t - ENTREE.premierJour - i * ENTREE.pas) / ENTREE.jour);
              if (p <= 0) return;
              const d = 1 - rebond(p);
              ctx.globalAlpha = borne(p * 1.8);
              // Stories : les lignes arrivent de la droite ; colonnes : elles montent du bas.
              ctx.drawImage(c, m.vertical ? d * L * 0.3 : 0, m.vertical ? 0 : d * H * 0.16, L, H);
            });
            ctx.globalAlpha = 1;
          },
          {
            musique: musique.musique,
            surcouche,
            fonduNoir: fonduNoir ? 0.8 : 0,
            progres: (p) => setExport(`Encodage de la vidéo… ${Math.round(p * 100)} %`),
          },
        );
        telechargerBlob(blob, `${nom}.mp4`);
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
        <div className="grid gap-1.5" role="group" aria-label="Thème">
          {GROUPES_THEMES.map((g) => (
            <div key={g} className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 w-28 text-sm font-medium">{g === 'Classiques' ? 'Thème' : g}</span>
              {THEMES_SEMAINE.filter((t) => t.groupe === g).map((t) => (
                <button key={t.id} type="button" aria-pressed={t.id === themeId} onClick={() => { setThemeId(t.id); setParticules(null); }} className={bouton(t.id === themeId)}>
                  <span aria-hidden className="mr-1">{t.icone}</span>
                  {t.nom}
                </button>
              ))}
            </div>
          ))}
        </div>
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
          {([['temperatures', 'Températures mini et maxi'], ['pictos', 'Pictos'], ['rafales', 'Rafales'], ['direction', 'Direction du vent'], ['pluie', 'Cumuls de pluie'], ['deco', 'Décorations'], ['logo', 'Logo']] as const).map(([k, libelle]) => (
            <label key={k} className="flex items-center gap-1.5">
              <input type="checkbox" checked={voir[k]} onChange={(e) => setVoir((v) => ({ ...v, [k]: e.target.checked }))} />
              {libelle}
            </label>
          ))}
        </div>
        {voir.deco && theme.calques.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            <span className="font-medium text-text">Décorations :</span>
            {theme.calques.map((c) => (
              <label key={c.id} className="flex items-center gap-1.5">
                <input type="checkbox" checked={!calquesCoupes.has(`${theme.id}:${c.id}`)} onChange={() => setCalquesCoupes((s) => { const n = new Set(s); const k = `${theme.id}:${c.id}`; if (n.has(k)) n.delete(k); else n.add(k); return n; })} />
                {c.nom}
              </label>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-medium">
            <span className="mb-1 block">Titre</span>
            <input value={titre} onChange={(e) => setTitre(e.target.value)} className={`${champ} w-64`} />
          </label>
          <label className="text-sm font-medium">
            <span className="mb-1 block">Dates (sous le titre)</span>
            <input value={sousTitre} onChange={(e) => setSousTitre(e.target.value)} className={`${champ} w-72`} />
          </label>
          {(titreSaisi != null || sousTitreSaisi != null) && (
            <button
              type="button"
              onClick={() => {
                setTitre(null);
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
            <label className="flex items-center gap-2">
              Affiche complète pendant
              <select value={dureeFin} onChange={(e) => setDureeFin(Number(e.target.value))} className={champ}>
                {DUREES_FIN.map((d) => (
                  <option key={d} value={d}>{d} s</option>
                ))}
              </select>
            </label>
            <span className="text-muted">Durée totale : {Math.round(dureeEntree(jours.length) + dureeFin)} s</span>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={fonduNoir} onChange={(e) => setFonduNoir(e.target.checked)} />
              Fondu au noir à la fin
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={apercuAnime} onChange={(e) => setApercuAnime(e.target.checked)} />
              Aperçu animé
            </label>
          </div>
          <ChoixMusique etat={musique} />
          <div>
            <button type="button" disabled={!jours.length || !!export_} onClick={() => exporter('mp4')} className="rounded-lg bg-[#e00020] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
              🎞️ Créer la vidéo MP4 ({format.nom} {L}×{H})
            </button>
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
                    <th className="pr-3">Jour</th><th className="pr-3">Mini</th><th className="pr-3">Maxi</th><th className="pr-3">Rafale</th><th className="pr-3">Pluie</th><th>Modèles</th>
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
        <div style={{ width: L * facteur, height: H * facteur, margin: '0 auto', overflow: 'hidden', borderRadius: 8, position: 'relative' }}>
          {/* Texte posé sur l'affiche : seulement sur le calque du pied de la vidéo. */}
          {!avecPied && <style>{'.cmap-annotation{visibility:hidden}'}</style>}
          <div ref={affiche} style={{ width: L, height: H, transform: `scale(${facteur})`, transformOrigin: 'top left', position: 'relative', overflow: 'hidden', background: avecFond ? theme.fond : 'transparent', color: '#fff', fontFamily: TITRE }}>
            {voir.deco && couche === 'tout' && <DecorApercu theme={theme} zone={zone} coupes={calquesCoupes} L={L} H={H} anime={apercuAnime} />}

            {/* Titre */}
            <div style={{ position: 'absolute', left: m.pad, top: m.pad - (m.vertical ? 0 : 6), width: m.titre.w - m.pad, visibility: avecTitre ? undefined : 'hidden' }}>
              <div style={{ fontSize: Math.min((m.vertical ? 82 : H < 700 ? 46 : 74) * (m.vertical ? Math.max(0.85, m.kv) : Math.max(0.75, m.s)), (m.titre.w - m.pad) / (Math.max(8, titre.length) * 0.7)), whiteSpace: 'nowrap', fontWeight: 900, lineHeight: 1, letterSpacing: -0.5, textTransform: 'uppercase', textShadow: '0 3px 14px rgba(0,0,0,0.45)' }}>{titre}</div>
              <div style={{ marginTop: m.vertical ? 16 : 8, fontSize: (m.vertical ? 40 : H < 700 ? 23 : 34) * (m.vertical ? Math.max(0.85, m.kv) : Math.max(0.75, m.s)), fontWeight: 700, textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}>
                {sousTitre}
              </div>
              <div style={{ marginTop: m.vertical ? 14 : 8, display: 'inline-block', background: theme.accent, color: '#1a1300', borderRadius: 999, padding: m.vertical ? '6px 22px' : '3px 14px', fontSize: (m.vertical ? 34 : H < 700 ? 19 : 28) * (m.vertical ? Math.max(0.85, m.kv) : Math.max(0.75, m.s)), fontWeight: 800, boxShadow: '0 3px 10px rgba(0,0,0,0.3)' }}>
                📍 {secteur}
              </div>
            </div>
            {logoUrl && avecPied && (
              // eslint-disable-next-line @next/next/no-img-element
              // Logo en bas à droite, dans le pied (au-dessus de la source en stories).
              <img src={logoUrl} alt="" style={{ position: 'absolute', right: m.pad, bottom: m.vertical ? 100 * m.kv : (m.hPied - hLogo) / 2, height: hLogo, background: logo?.fondBlanc === false ? 'transparent' : '#fff', borderRadius: 12, padding: logo?.fondBlanc === false ? 0 : 6 }} />
            )}

            {/* Les sept jours : colonnes (paysage et carré) ou lignes (stories). */}
            <div style={{ position: 'absolute', left: m.jours.x, top: m.jours.y, width: m.jours.w, height: m.jours.h, visibility: avecJours ? undefined : 'hidden', display: 'grid', gap: m.vertical ? 16 : Math.round(12 * Math.max(0.7, m.s)), justifyContent: 'center', alignContent: 'center', ...(m.vertical ? { gridTemplateRows: `repeat(${nCases}, ${hCase}px)` } : { gridTemplateColumns: `repeat(${nCases}, ${lCase}px)` }) }}>
              {jours.map((j, i) => {
                const o = couche === 'tout' || couche === i ? 1 : 0;
                return (
                  <Colonne key={j.date} j={j} vertical={m.vertical} l={m.vertical ? m.jours.w : lCase} h={m.vertical ? hCase : m.jours.h} voir={voir} opacite={o} />
                );
              })}
            </div>

            {/* Pied : source, sur une pastille sombre pour rester lisible sur les décorations. */}
            <div style={{ position: 'absolute', left: m.pad, right: m.pad, bottom: m.vertical ? 40 * m.kv : Math.round(14 * Math.max(0.7, m.s)), visibility: avecPied ? undefined : 'hidden', display: 'flex', justifyContent: logoUrl && !m.vertical ? 'flex-start' : 'center' }}>
              <span style={{ background: 'rgba(5,12,28,0.62)', borderRadius: 999, padding: '4px 16px', fontFamily: "'Inter Meteo', Arial, sans-serif", fontSize: m.vertical ? 24 : H < 700 ? 14 : 19 * Math.max(0.75, m.s), fontWeight: 600 }}>
                Prévisions {modelesCites} · www.alertes-meteo.com
              </span>
            </div>
          </div>
          {apercuAnime && particules.length > 0 && (
            <canvas ref={calqueAnime} width={L} height={H} aria-hidden style={{ position: 'absolute', left: 0, top: 0, width: L * facteur, height: H * facteur, pointerEvents: 'none' }} />
          )}
        </div>
      )}
    </div>
  );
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
