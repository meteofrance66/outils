'use client';

import SelecteurZone from './SelecteurZone';
import SelecteurZonage from './SelecteurZonage';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ordreRepartition } from '@/lib/carte-meteo/echantillonnage';
import { exporterAuFormat, exporterEnJpg } from '@/lib/carte-meteo/ExportJpg';
import { LARGEUR_IMPRESSION_DEFAUT_CM, suffixeFichier, tailleExport, type IdFormatExport } from '@/lib/carte-meteo/formats-export';
import { ChoixFormatExport } from './FormatExport';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { PALIERS_TEMPERATURE, palierDe } from '@/lib/carte-meteo/cartes-info';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { REGIONS_FR, REGION_PAR_DEPARTEMENT } from '@/lib/carte-meteo/regions-fr';
import { NIVEAUX_DETAIL } from '@/lib/carte-meteo/niveaux-detail';
import { cheminPictoImage, estPictoImage, estPictoNeige } from '@/lib/carte-meteo/pictos';
import { selonJeu, useJeuAlertes } from '@/lib/carte-meteo/jeu-alertes';
import ChoixJeuAlertes from './ChoixJeuAlertes';
import { angleFleche, couleurRafale } from '@/lib/carte-meteo/vent';
import { DUREES_TENDANCES, ECHEANCE_MAX, MODELES, ajouterJours, type ModeleMeteo, type ModeleSource, type PointCarte } from '@/lib/carte-meteo/previsions-modeles';
import { MATRICE_RELIEF, CREDITS_COUCHES, LIBELLES_COUCHES, coucheParDefaut, tuilesVisibles, type Couche } from '@/lib/carte-meteo/tuiles';
import { ajusterVue, unirBoites, versEcran, versMonde } from '@/lib/carte-meteo/projection-france';
import { cellulesProximite } from '@/lib/carte-meteo/zonage-fin';
import { PERIODES_PLANCHE, ECART_MAX_REGION, placerPres, pictoDuJour, pointDeLaPeriode, pointsParQuart, pointsParRegion, versPointJour, type PeriodePlanche, type BoitePicto, type PointJour } from '@/lib/carte-meteo/planches-jours';
import { ChoixPicto, FenetrePicto } from './ChoixPicto';
import { TuileFond } from './CarteRendu';
import { DecorStyle, FondStyleSvg, positionMer, useTerres } from './FondStyle';
import { ORDRE_STYLES_FOND, STYLES_FOND, estStyleFond, type StyleFond } from '@/lib/carte-meteo/styles-fond';
import TableauPrevisions, { type CelluleJour, type LigneTableau } from './TableauPrevisions';
import { BOITE_FRANCE, codesDeLaZone, normaliser, useContours, useFleuves, FICHIERS_CONTOURS } from './CarteMeteo';
import { statsDe, type CarteTexte, type RubriqueTexte } from '@/lib/carte-meteo/texte-ia';
import TexteSurCarte from './TexteSurCarte';
import cheminsPictosSauge from '@/lib/carte-meteo/pictos-sauge.json';
import { GRAISSES_PLANCHE, POLICE_INTER, TYPOS_PLANCHE, contourBlanc, tailleAjustee, texteTemperature, useInterPret, type TypoPlanche } from '@/lib/carte-meteo/typo-planche';
import { attendreInter } from '@/lib/carte-meteo/styles-tableau';
import { useBasTransparentPictos } from '@/lib/carte-meteo/marge-picto';

const PICTOS_SAUGE: Record<string, string> = cheminsPictosSauge;

/** Coordonnées des communes du jeu local public/climat/communes/66.json. */
const REPERES_66 = [
  { nom: 'Perpignan', lat: 42.698, lon: 2.889 },
  { nom: 'Font-Romeu', lat: 42.505, lon: 2.029 },
  { nom: 'Le Boulou', lat: 42.528, lon: 2.830 },
];

/**
 * Formats de la planche (pixels de conception, l'export les agrandit de moitié) : paysage (hauteur selon le nombre de cartes), 16:9 pour YouTube ou X,
 * carré, 4:5 pour Facebook ou Instagram, 9:16 pour TikTok, Reels ou Stories. Hauteur 0 : calculée d'après les cartes.
 */
const FORMATS_PLANCHE = {
  paysage: { libelle: '🖼️ Paysage (1600 px, hauteur automatique)', l: 1600, h: 0, ech: 1 },
  youtube: { libelle: '▶️ YouTube / X 16:9 (1920 × 1080)', l: 1920, h: 1080, ech: 1.8 },
  // Formats vus sur un téléphone (image de 1080 px affichée sur environ 390 px) : pictos et textes nettement plus grands (`ech` : grossissement des pictos).
  carre: { libelle: '⬜ Carré 1:1 (1080 × 1080)', l: 1080, h: 1080, ech: 1.9 },
  facebook: { libelle: '👍 Facebook / Instagram 4:5 (1080 × 1350)', l: 1080, h: 1350, ech: 1.9 },
  tiktok: { libelle: '📱 TikTok / Reels / Stories 9:16 (1080 × 1920)', l: 1080, h: 1920, ech: 1.9 },
} as const;
type FormatPlanche = keyof typeof FORMATS_PLANCHE;
/** Mise en page de chacun des formats communs (4:5, 16:9, 9:16, presse imprimée) ; « paysage » (hauteur automatique) et « carré » restent proposés à part. */
const MISE_DU_FORMAT: Record<IdFormatExport, FormatPlanche> = { '4x5': 'facebook', '16x9': 'youtube', '9x16': 'tiktok', print: 'facebook' };
const FORMAT_COMMUN_DE: Partial<Record<FormatPlanche, IdFormatExport>> = { facebook: '4x5', youtube: '16x9', tiktok: '9x16' };
const FORMATS_PROPRES = [
  { id: 'paysage', titre: 'Paysage', detail: '1600 px de large, hauteur selon les cartes', vignette: [40, 22] as [number, number] },
  { id: 'carre', titre: 'Carré 1:1', detail: '1080 × 1080 px, exporté ×1,5', vignette: [30, 30] as [number, number] },
];
const MARGE = 24;
const ECART = 14;
const HAUTEUR_TITRE = 120;
const HAUTEUR_PIED = 64;
const HAUTEUR_JOUR = 36;
/** Colonnes de la grille selon le nombre de cartes : 2 cartes côte à côte, 16 cartes en 4 × 4… */
const COLONNES: Record<number, number> = { 2: 2, 4: 2, 6: 3, 8: 4, 10: 5, 12: 4, 14: 5, 16: 4 };
const LARGEUR_TABLEAU_JPG = 1280;
const POLICE = "Impact, 'Arial Narrow Bold', 'Arial Black', sans-serif";
/** Niveau d'info supplémentaire (réservé à la France) : quatre pictos seulement, un par quart (NO, NE, SO, SE). */
const NIVEAU_QUATRE_PICTOS = 5;
/** Risque d'orage (0 à 4) à partir duquel la pastille s'affiche, et neige (cm) minimale. */
const SEUIL_ORAGE = 2;
const SEUIL_NEIGE = 1;
const NIVEAUX_ORAGE = ['', 'FAIBLE', 'MODÉRÉ', 'FORT', 'SÉVÈRE'];
const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';

/** Jour en toutes lettres : « MERCREDI 11 NOVEMBRE » (le 1er du mois : « 1ER »). */
/** « SAMEDI 14 NOVEMBRE 2026 » : le jour avec son année. */
const jourLibelleAnnee = (dateISO: string) => `${jourLibelle(dateISO)} ${dateISO.slice(0, 4)}`;
const jourLibelle = (dateISO: string) =>
  new Date(`${dateISO}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').toUpperCase().replace(/ 1 /, ' 1ER ');
/** Cours d'eau : tracés arrondis d'épaisseur constante à l'écran. */
const COURS_EAU = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round', vectorEffect: 'non-scaling-stroke' } as const;

interface Props {
  aujourdhui: string;
  modele: { id: string; libelle: string; fournisseur: string };
  /** France : un point par département et par jour (null : jour que le modèle ne couvre pas). */
  jours: Record<string, PointJour[] | null>;
  /** Zone choisie d'office : « dep:66 », « reg:Occitanie »… (France par défaut). */
  zoneInitiale?: string;
  /** Fond des autres cartes (relief satellite NASA, territoire violet uni, reste assombri) au lieu du style « rouge et or ». */
  fondCarteMeteo?: boolean;
  /** Premier jour choisi d'office : 0 = aujourd'hui, 1 = demain (par défaut), 2 = J2… */
  departInitial?: number;
  /** Logo choisi d'office (identifiant de LOGOS_PRESETS). */
  logoInitial?: string;
  /** Style choisi à l'ouverture de la page. */
  styleInitial?: StyleFond;
  /** Modèles proposés au choix (zone département) ; le premier choix est le modèle de `modele`. Sans cette liste : modèle imposé. */
  modelesChoix?: ModeleSource[];
  /** Format choisi à l'ouverture de la page (paysage par défaut). */
  formatInitial?: FormatPlanche;
  /** Durées proposées (nombre de jours) ; toutes celles des planches tendances par défaut. */
  durees?: readonly number[];
  /** Moment de la journée choisi à l'ouverture de la page (« journée » par défaut). */
  periodeInitiale?: PeriodePlanche;
  /** Bouton à côté de l'export qui mène à une autre section de la page (ancre et texte). */
  lienVers?: { ancre: string; texte: string };
  /** Typographie choisie à l'ouverture de la page (« standard » par défaut). */
  typoInitiale?: TypoPlanche;
}

/**
 * Planches « jours » : un seul JPG avec une carte par jour (2 cartes pour 2 jours, 4 pour 4… 16 pour 16 jours), pour la France, une
 * région ou un département, avec un seul picto par point (le temps de la journée) et ses températures.
 */
export default function PlanchesJours({ aujourdhui, modele, jours: joursBruts, zoneInitiale = 'france', fondCarteMeteo = false, departInitial = 1, logoInitial = 'alertesmeteo', styleInitial, modelesChoix, formatInitial = 'paysage', durees = DUREES_TENDANCES, periodeInitiale = 'journee', lienVers, typoInitiale = 'standard' }: Props) {
  const [jeuAlertes, setJeuAlertes] = useJeuAlertes();
  const [modeleId, setModeleId] = useState<string>(modele.id);
  const [formatId, setFormatId] = useState<string>(FORMAT_COMMUN_DE[formatInitial] ?? formatInitial);
  const [largeurCm, setLargeurCm] = useState(LARGEUR_IMPRESSION_DEFAUT_CM);
  const formatCommun = formatId !== 'paysage' && formatId !== 'carre';
  const formatChoisi: FormatPlanche = formatCommun ? MISE_DU_FORMAT[formatId as IdFormatExport] : (formatId as FormatPlanche);
  const format = FORMATS_PLANCHE[formatChoisi];
  /** Typographie « Facebook » : Inter partout (titres, températures, mentions), pensée pour la lecture sur smartphone. */
  const [typo, setTypo] = useState<TypoPlanche>(typoInitiale);
  const fb = typo === 'facebook';
  const interPret = useInterPret(fb);
  /** Largeur utile (px) du cadre du titre, mesurée : le titre et le sous-titre s'y ajustent. */
  const [largeurBoiteTitre, setLargeurBoiteTitre] = useState(0);
  const boiteTitreRef = useRef<HTMLDivElement>(null);
  const LARGEUR: number = format.l;
  /** Format étroit (vertical ou carré, lu sur téléphone) : en-tête plus haut, titre sur deux lignes, textes très grands. */
  const etroit = LARGEUR < 1300;
  /** Tailles des textes et des bandeaux : celles de la planche paysage (1600 px), proportionnelles à la largeur en 16:9, très grandes sur téléphone. */
  const tx = (() => {
    // Formats étroits : la hauteur de l'en-tête (hTitre) dépend des lignes affichées, voir hauteurTitre ; le pied est discret (crédits en petit).
    if (etroit) return { titre: 62, sous: 34, sousSeul: 52, jour: 40, pied: 18, logo: 104, hTitre: 150, hPied: 56, hJour: 56 };
    const e = LARGEUR / 1600;
    return { titre: 42 * e, sous: 22 * e, sousSeul: 34 * e, jour: 22 * e, pied: 16 * e, logo: 84 * e, hTitre: Math.round(HAUTEUR_TITRE * e), hPied: Math.round(HAUTEUR_PIED * e), hJour: Math.round(HAUTEUR_JOUR * e) };
  })();
  const hauteurPied = tx.hPied;
  const hauteurJour = tx.hJour;
  /** Modèle des prévisions (celui choisi, sinon celui de la page). */
  const modeleActif = MODELES.find((m) => m.id === modeleId) ?? modele;
  const [dureeChoisie, setDuree] = useState<number>(durees.includes(4) ? 4 : durees[0]);
  const [nombreVillesTableau, setNombreVillesTableau] = useState(10); // 0 : toutes les villes.
  /** Premier jour des cartes : 0 = aujourd'hui, 1 = demain (planche sans la carte du jour). */
  const [departChoisi, setDepart] = useState(departInitial);
  /** Week-end : deux cartes, le samedi et le dimanche à venir (le jour même s'il s'agit d'un samedi). */
  const [weekEnd, setWeekEnd] = useState(false);
  const jourSemaine = new Date(`${aujourdhui}T12:00:00Z`).getUTCDay(); // 0 = dimanche … 6 = samedi
  const departWeekEnd = jourSemaine === 6 ? 0 : jourSemaine === 0 ? 6 : 6 - jourSemaine;
  const duree = weekEnd ? 2 : dureeChoisie;
  const depart = weekEnd ? departWeekEnd : departChoisi;
  const tableauRef = useRef<HTMLDivElement>(null);
  /** Passage (run) du modèle en pied de planche : « 13/11/2026 à 00 h UTC » ; rien si le modèle n'en a pas (moyenne des modèles). */
  const [run, setRun] = useState<{ modele: string; z: string; date: string } | null>(null);
  useEffect(() => {
    if (modeleActif.id === 'moyenne') return;
    let actif = true;
    fetch(`/api/carte-meteo/run/?modele=${modeleActif.id}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ z?: string | null; date?: string | null }>) : Promise.reject()))
      .then((j) => actif && j.z && j.date && setRun({ modele: modeleActif.id, z: j.z, date: j.date }))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [modeleActif.id]);
  const runTexte = run && run.modele === modeleActif.id ? `${run.date.slice(8, 10)}/${run.date.slice(5, 7)}/${run.date.slice(0, 4)} à ${run.z.slice(0, 2)} h UTC` : '';
  /** Date d'élaboration de la planche (Paris), en bas à droite. */
  const dateElaboree = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' });
  /** Grosseur de la pastille de rafale (%), plus petite par défaut. */
  const [risques, setRisques] = useState(true);
  const [tailleRafale, setTailleRafale] = useState(70);
  /** Taille des pictos, en pourcentage de la taille automatique. */
  const [tailleIcones, setTailleIcones] = useState(100);
  /** Rafale (km/h) à partir de laquelle la pastille de vent s'ajoute au picto. */
  const [seuilRafale, setSeuilRafale] = useState(80);
  const [periode, setPeriode] = useState<PeriodePlanche>(periodeInitiale);
  /** Titre « TENDANCE SUR 4 JOURS : … » dans l'en-tête : affiché d'office. */
  const [avecTitre, setAvecTitre] = useState(true);
  /** Zone dans le titre (« … : Pyrénées-Orientales »), ligne des dates et mention « Mer Méditerranée » : null = selon le format, voir `epure`. */
  const [zoneTitreChoisie, setZoneTitreChoisie] = useState<boolean | null>(null);
  const [datesTitreChoisies, setDatesTitreChoisies] = useState<boolean | null>(null);
  const [merChoisie, setMerChoisie] = useState<boolean | null>(null);
  const [niveauDetail, setNiveauDetail] = useState<number>(4);
  const [zone, setZone] = useState(zoneInitiale);
  // Réseaux sociaux (formats étroits) pour le 66 : titre épuré (« MÉTÉO DU WEEK-END »), sans le département (le logo le dit), sans la ligne des dates
  // (les bandeaux des jours les donnent) et sans « Mer Méditerranée » : plus de place pour la carte. Les cases à cocher permettent de les remettre.
  const epure = etroit && zone === 'dep:66';
  const avecZoneTitre = zoneTitreChoisie ?? !epure;
  const avecDatesTitre = datesTitreChoisies ?? !epure;
  const avecMer = merChoisie ?? !epure;
  /** Hauteur de l'en-tête : fixe sur les planches larges ; sur les formats étroits, selon les lignes affichées (titre sur 1 ou 2 lignes, dates). */
  const lignesTitre = !avecTitre ? 0 : etroit && avecZoneTitre ? 2 : 1;
  const momentAffiche = periode !== 'journee';
  const tailleSousTitre = avecTitre ? tx.sous : tx.sousSeul;
  // Inter est plus large qu'Impact : le sous-titre passe plus tôt sur deux lignes.
  const lignesSousTitre = avecDatesTitre || momentAffiche ? ((avecDatesTitre ? 40 : 0) + (momentAffiche ? 18 : 0)) * tailleSousTitre * (fb ? 0.58 : 0.43) > 800 ? 2 : 1 : 0;
  const tailleTitre = etroit && lignesTitre === 1 ? tx.titre * 1.2 : tx.titre;
  const hauteurTitre = etroit ? Math.max(tx.hTitre, Math.round(40 + lignesTitre * tailleTitre * 1.08 + lignesSousTitre * tailleSousTitre * 1.15 + (lignesTitre && lignesSousTitre ? 6 : 0))) : tx.hTitre;
  const [logoId, setLogoId] = useState(logoInitial);
  const fleuves = useFleuves(true);
  const [donneesDepBrutes, setDonneesDep] = useState<Record<string, PointJour[] | null>>({});
  // Valeurs du moment choisi (matin, après-midi…) : pictos, températures, rafales et tableau suivent la période.
  const auMoment = useMemo(() => (liste: PointJour[] | null | undefined) => (liste ? liste.map((p) => pointDeLaPeriode(p, periode)) : liste), [periode]);
  const donneesDep = useMemo(() => Object.fromEntries(Object.entries(donneesDepBrutes).map(([k, v]) => [k, auMoment(v) ?? null])), [donneesDepBrutes, auMoment]);
  const jours = useMemo(() => Object.fromEntries(Object.entries(joursBruts).map(([k, v]) => [k, auMoment(v) ?? null])), [joursBruts, auMoment]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enExport, setEnExport] = useState(false);
  const [facteur, setFacteur] = useState(1);
  // Pictos changés ou déplacés à la main, par « date|code » ('' = retiré).
  const [surcharges, setSurcharges] = useState<Record<string, string>>({});
  const [lpns, setLpns] = useState<Record<string, string>>({});
  const [decalages, setDecalages] = useState<Record<string, [number, number]>>({});
  const [choix, setChoix] = useState<string | null>(null);
  const [partout, setPartout] = useState(false);
  const ancre = useRef<HTMLElement | null>(null);
  const pictoActuel = (cle: string) => {
    for (const c of cartes) for (const { p } of c.points) if (`${c.date}|${p.code}` === cle) return pictoDuJour(p);
    return undefined;
  };
  const appliquer = (picto: string) => {
    if (!choix) return;
    const actuel = surcharges[choix] ?? pictoActuel(choix);
    const suivants: Record<string, string> = { [choix]: picto };
    if (partout) for (const c of cartes) for (const { p } of c.points) {
      const cle = `${c.date}|${p.code}`;
      if ((surcharges[cle] ?? pictoDuJour(p)) === actuel) suivants[cle] = picto;
    }
    setSurcharges((s) => ({ ...s, ...suivants }));
    setChoix(null);
  };
  const debutPicto = (e: React.PointerEvent<HTMLImageElement>, cle: string) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget;
    const [x0, y0] = decalages[cle] ?? [0, 0];
    const sx = e.clientX;
    const sy = e.clientY;
    let deplace = false;
    el.setPointerCapture(e.pointerId);
    const bouge = (m: PointerEvent) => {
      if (!deplace && Math.hypot(m.clientX - sx, m.clientY - sy) < 4) return;
      deplace = true;
      setDecalages((d) => ({ ...d, [cle]: [x0 + (m.clientX - sx) / facteur, y0 + (m.clientY - sy) / facteur] }));
    };
    const fin = () => {
      el.removeEventListener('pointermove', bouge);
      el.removeEventListener('pointerup', fin);
      el.removeEventListener('pointercancel', fin);
      if (!deplace) {
        ancre.current = el;
        setChoix(cle);
      }
    };
    el.addEventListener('pointermove', bouge);
    el.addEventListener('pointerup', fin);
    el.addEventListener('pointercancel', fin);
  };
  const colonneRef = useRef<HTMLDivElement>(null);
  const planchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const c = colonneRef.current;
    if (!c) return;
    const o = new ResizeObserver(() => setFacteur(Math.min(1, c.clientWidth / LARGEUR)));
    o.observe(c);
    return () => o.disconnect();
  }, [LARGEUR]);

  // Largeur utile du cadre du titre (hors marges intérieures) : sert à ajuster la taille des textes en Inter.
  useEffect(() => {
    const b = boiteTitreRef.current;
    if (!b || !fb) return;
    const o = new ResizeObserver((entrees) => setLargeurBoiteTitre(entrees[0].contentRect.width));
    o.observe(b);
    return () => o.disconnect();
  }, [fb, LARGEUR, avecTitre, avecDatesTitre, periode, logoId]);

  const enDepartement = zone.startsWith('dep:');
  /** France en quatre quarts (NO, NE, SO, SE) : un seul picto et la moyenne par quart. */
  const parQuarts = zone === 'quarts' || (zone === 'france' && niveauDetail === NIVEAU_QUATRE_PICTOS);
  const zoneCarte = parQuarts ? 'france' : zone;
  const dates = useMemo(() => Array.from({ length: duree }, (_, k) => ajouterJours(aujourdhui, depart + k)), [aujourdhui, duree, depart]);

  // Département : prévisions des villes, jour par jour (le serveur ne publie que la France entière).
  useEffect(() => {
    if (!enDepartement) return;
    const dep = zone.slice(4);
    const controleur = new AbortController();
    setErreur(null);
    (async () => {
      for (const date of dates) {
        const cle = `${modeleActif.id}|${dep}|${date}`;
        if (donneesDepBrutes[cle] !== undefined) continue;
        try {
          const r = await fetch(`/api/carte-meteo/previsions/?modele=${modeleActif.id}&date=${date}&dep=${dep}`, { signal: controleur.signal });
          const points = r.ok ? ((await r.json()) as { points: PointCarte[] }).points.map(versPointJour).filter((p): p is PointJour => p != null) : null;
          setDonneesDep((d) => ({ ...d, [cle]: points }));
        } catch (e) {
          if ((e as Error).name === 'AbortError') return;
          setErreur('Prévisions des villes momentanément indisponibles.');
          return;
        }
      }
    })();
    return () => controleur.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enDepartement, zone, dates, modeleActif.id]);

  const contours = useContours(FICHIERS_CONTOURS.departements);
  /** Fond des autres cartes : frontières des régions (et non des départements). */
  const [zonageRegion, setZonageRegion] = useState(false);
  /** Une teinte et un picto par région (France entière), aux valeurs du tableau ; Perpignan garde en plus son propre picto. */
  const parRegion = zonageRegion && zone === 'france' && !parQuarts;
  const contoursRegions = useContours(fondCarteMeteo || parRegion ? FICHIERS_CONTOURS.regions : null);
  const codes = useMemo(() => new Set(codesDeLaZone(zoneCarte)), [zoneCarte]);
  // Zonage fin (jusqu'à 864 zones) : une teinte par zone au lieu d'une par département, pour la France entière.
  const [zonageFin, setZonageFin] = useState(false);
  /** Fond de carte : automatique (relief ou photos pour un département ou une région, uni pour la France), uni, relief NASA ou photos IGN. */
  const [fondChoisi, setFondChoisi] = useState<'auto' | 'uni' | Couche>(fondCarteMeteo ? 'relief' : 'auto');
  const [styleFond, setStyleFond] = useState<StyleFond | null>(styleInitial ?? (fondCarteMeteo ? null : 'rouge-or'));
  const typoModerne = styleFond === 'mediterranee-sauge-typo';
  const styleSauge = styleFond === 'mediterranee-sauge' || typoModerne;
  const policeTitres = fb ? POLICE_INTER : typoModerne ? "'Barlow Condensed Meteo', sans-serif" : POLICE;
  const policeValeurs = fb ? POLICE_INTER : typoModerne ? "'Montserrat Meteo', sans-serif" : POLICE;
  /** Cadres du titre et bandeaux des jours en bleu marine (texte clair) : style sauge, ou typographie Facebook (titres en blanc pur sur tous les styles). */
  const bandeauSombre = styleSauge || fb;
  const terresEurope = useTerres(styleFond != null);
  const fin = zonageFin && zone === 'france' && !parQuarts;
  type PointZone = { dep: string; lat: number; lon: number; maxi: number | null };
  const [zonesBrutes, setZonesBrutes] = useState<Record<string, PointZone[] | null>>({});
  useEffect(() => {
    if (!fin) return;
    const controleur = new AbortController();
    (async () => {
      for (const date of dates) {
        const cle = `${modeleActif.id}|${date}`;
        if (zonesBrutes[cle] !== undefined) continue;
        try {
          const r = await fetch(`/api/carte-meteo/previsions/?modele=${modeleActif.id}&date=${date}&zones=9`, { signal: controleur.signal });
          const points = r.ok ? ((await r.json()) as { points: PointZone[] }).points : null;
          setZonesBrutes((z) => ({ ...z, [cle]: points }));
        } catch (e) {
          if ((e as Error).name === 'AbortError') return;
          setZonesBrutes((z) => ({ ...z, [cle]: null }));
        }
      }
    })();
    return () => controleur.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fin, dates, modeleActif.id]);
  /** Cellules colorées de chaque jour (zonage fin), dans le repère du monde comme les contours. */
  const cellulesJours = useMemo(() => {
    const r: Record<string, { code: string; dep: string; d: string; couleur: string }[]> = {};
    if (!fin) return r;
    for (const date of dates) {
      const points = zonesBrutes[`${modeleActif.id}|${date}`];
      if (!points) continue;
      r[date] = contours.flatMap((c) => {
        const locaux = points.filter((p) => p.dep === c.code && p.maxi != null && Number.isFinite(p.maxi));
        const centres = locaux.map((p) => versMonde(p.lat, p.lon));
        return cellulesProximite(centres, c.boite).flatMap((poly, i) => poly.length ? [{
          code: `${c.code}-${i}`, dep: c.code,
          d: poly.map((q, j) => `${j ? 'L' : 'M'}${q.x},${q.y}`).join(' ') + 'Z',
          couleur: palierDe(PALIERS_TEMPERATURE, locaux[i].maxi as number).fond,
        }] : []);
      });
    }
    return r;
  }, [fin, dates, zonesBrutes, contours, modeleActif.id]);
  // Le 66 est allongé d'ouest en est : un format paysage évite les grandes plages vides
  // au nord et au sud. Le bandeau du jour conserve sa hauteur pour toutes les durées.
  const rapportCarte = zoneCarte === 'dep:66' ? 1 / 0.64 : zoneCarte === 'france' ? 1 : 1 / 0.92;
  const hauteurDeCarte = (l: number) => (zoneCarte === 'dep:66' ? hauteurJour + Math.round(l * 0.64) : Math.round(l * (zoneCarte === 'france' ? 1 : 0.92)));
  /**
   * Hauteur automatique (paysage) : grille choisie selon le nombre de cartes. Format imposé (carré, 4:5, 9:16, 16:9) : on retient le nombre de colonnes
   * qui donne la plus grande carte pour la place disponible, et la carte prend toute la hauteur de sa ligne.
   */
  const { colonnes, largeurCarte, hauteurCarte, hauteur } = (() => {
    if (format.h === 0) {
      const colonnes = COLONNES[duree];
      const largeurCarte = (LARGEUR - 2 * MARGE - (colonnes - 1) * ECART) / colonnes;
      const hauteurCarte = hauteurDeCarte(largeurCarte);
      return { colonnes, largeurCarte, hauteurCarte, hauteur: hauteurTitre + Math.ceil(duree / colonnes) * (hauteurCarte + ECART) + hauteurPied };
    }
    const dispo = format.h - hauteurTitre - hauteurPied;
    let meilleur = { score: -1, colonnes: 1, largeurCarte: LARGEUR - 2 * MARGE, hauteurCarte: dispo };
    for (let c = 1; c <= duree; c++) {
      const lignes = Math.ceil(duree / c);
      const l = (LARGEUR - 2 * MARGE - (c - 1) * ECART) / c;
      const h = Math.floor(dispo / lignes - ECART);
      const carte = h - hauteurJour;
      if (carte < 60) continue;
      // Surface réellement utile : la carte du territoire garde ses proportions dans le cadre. Les cartes empilées (une colonne) sont préférées à surface proche.
      const score = Math.min(l, carte * rapportCarte) * Math.min(carte, l / rapportCarte) * (c === 1 ? 1.15 : 1);
      if (score > meilleur.score) meilleur = { score, colonnes: c, largeurCarte: l, hauteurCarte: h };
    }
    return { colonnes: meilleur.colonnes, largeurCarte: meilleur.largeurCarte, hauteurCarte: meilleur.hauteurCarte, hauteur: format.h };
  })();

  const vue = useMemo(() => {
    let boite = unirBoites(contours.filter((c) => codes.has(c.code)).map((c) => c.boite)) ?? BOITE_FRANCE;
    const departement = zoneCarte === 'dep:66' ? contours.find((c) => c.code === '66') : undefined;
    if (departement) {
      // Centrer la surface du territoire sous le bandeau du jour, sans couper ses extrémités.
      const { x, y } = departement.centreSurface;
      const demiLargeur = Math.max(x - boite.minX, boite.maxX - x);
      const demiHauteur = Math.max(y - boite.minY, boite.maxY - y);
      boite = { minX: x - demiLargeur, maxX: x + demiLargeur, minY: y - demiHauteur, maxY: y + demiHauteur };
    }
    return ajusterVue(boite, { gauche: 8, haut: hauteurJour + 6, droite: largeurCarte - 8, bas: hauteurCarte - 8 }, zoneCarte === 'france' ? 0.01 : 0.05);
  }, [contours, codes, largeurCarte, hauteurCarte, zoneCarte, hauteurJour]);
  /** Fond de la carte : tuiles de relief ou de photos aériennes (null = fond uni bleu). Automatique : pour un département ou une région seulement. */
  const couche: Couche | null = styleFond ? null : fondChoisi === 'uni' ? null : fondChoisi === 'auto' ? (zoneCarte === 'france' ? null : coucheParDefaut(vue)) : fondChoisi;
  const merVisible = useMemo(() => (styleFond ? positionMer(terresEurope, vue, largeurCarte, hauteurCarte) : null), [styleFond, terresEurope, vue, largeurCarte, hauteurCarte]);

  // Par région : toujours un picto par région, à une taille qui les laisse tenir tous (le niveau de détail ne joue pas).
  const partDetail = parRegion ? 1 : niveauDetail === NIVEAU_QUATRE_PICTOS ? 0.22 : (NIVEAUX_DETAIL.find((n) => n.id === niveauDetail)?.part ?? 1);
  // Format imposé : la carte du territoire garde ses proportions dans le cadre et n'en occupe qu'une partie ; pictos et nombre de points suivent
  // la largeur réellement utilisée par le territoire (même proportion que la planche paysage), sinon ils se chevauchent et cachent les températures.
  const largeurUtile = format.h === 0 ? largeurCarte : Math.min(largeurCarte, (hauteurCarte - hauteurJour) * rapportCarte);
  // Format imposé : même proportion que la planche paysage, grossie par `ech` (téléphone), sans plafond.
  const tailleBase = (format.h === 0 ? Math.max(24, Math.min(54, Math.round(largeurCarte * 0.09))) : Math.max(20, Math.round(largeurUtile * 0.07)) * format.ech) * (parQuarts ? 2.6 : 1) * (tailleIcones / 100);
  // Moins il y a de points, plus les pictos grossissent (jusqu'à environ deux fois au niveau 4).
  const tailleVoulue = tailleBase * (parQuarts ? 1 : 1 / Math.sqrt(partDetail));
  /** Nombre de points affichés par carte : ce que la carte peut porter sans chevauchement. */
  const nombreMax = Math.max(3, Math.floor((largeurUtile / (tailleBase * 1.7)) ** 2 * (zone === 'france' ? 0.55 : enDepartement ? 0.14 : 0.3)));

  /** Points de chaque jour, dans la zone, répartis sur la carte (les premiers sont toujours bien espacés). */
  const { cartes, echelleRegions } = useMemo(() => {
    // Hauteur des pastilles sous le picto (rafale, gel, orage, neige) : le point est décalé vers le haut pour que tout tienne dans la carte,
    // avec la même marge d'un jour à l'autre (le maximum de la période) pour que le picto reste au même endroit.
    const hauteurPastilles = (p: PointJour, taille = tailleVoulue) =>
      (p.rafale != null && p.rafale >= seuilRafale ? taille * 0.42 * (tailleRafale / 100) * 1.3 + 6 : 0) +
      (risques ? ((p.orage != null && p.orage >= SEUIL_ORAGE ? 1 : 0) + (p.neige != null && p.neige >= SEUIL_NEIGE ? 1 : 0) + (p.gel ? 1 : 0)) * (taille * 0.36 + 10) : 0);
    const margesBas = new Map<string, number>();
    if (format.h !== 0) {
      for (const date of dates) {
        for (const p of (enDepartement ? donneesDep[`${modeleActif.id}|${zone.slice(4)}|${date}`] : jours[date]) ?? []) margesBas.set(p.code, Math.max(margesBas.get(p.code) ?? 0, hauteurPastilles(p)));
      }
    }
    // Par région : une seule pastille par picto, la plus importante (sinon neige, gel et rafale de régions voisines se recouvrent).
    const unSeulRisque = (p: PointJour): PointJour => {
      const rafale = p.rafale != null && p.rafale >= seuilRafale;
      const sans = { ...p, rafale: null, orage: null, neige: null, gel: false };
      if (rafale && (!risques || p.rafale! >= 100)) return { ...sans, rafale: p.rafale };
      if (p.orage != null && p.orage >= SEUIL_ORAGE) return { ...sans, orage: p.orage };
      if (p.neige != null && p.neige >= SEUIL_NEIGE) return { ...sans, neige: p.neige };
      return rafale ? { ...sans, rafale: p.rafale } : { ...sans, gel: p.gel };
    };
    const enRegions = (liste: PointJour[]) => [...pointsParRegion(liste), ...liste.filter((p) => p.code === '66')].map(unSeulRisque);
    const jourCarte = dates.map((date) => {
      const brut = enDepartement ? donneesDep[`${modeleActif.id}|${zone.slice(4)}|${date}`] : jours[date];
      const dansZone = parQuarts ? pointsParQuart(brut ?? []) : parRegion ? enRegions(brut ?? []) : (brut ?? []).filter((p) => enDepartement || codes.has(p.code));
      // 4 zones : les quatre pictos sont toujours gardés (le Sud-Est, près du bord, était écarté quand les pictos sont gros).
      const enEcran = dansZone.map((p) => ({ p, ...versEcran(versMonde(p.lat, p.lon), vue) }));
      // Le picto, ses températures et la pastille de rafale doivent tenir dans la carte. Planche paysage : les villes trop près du bord sont écartées.
      // Format imposé (pictos bien plus grands) : elles sont décalées vers l'intérieur de quelques pixels, sinon les villes du sud et des bords
      // (Font-Romeu, Banyuls…) disparaîtraient et les pictos restants se chevaucheraient.
      const ecran = format.h === 0 || parRegion
        ? enEcran.filter((e) => parQuarts || parRegion || (e.x > tailleVoulue * 0.95 && e.x < largeurCarte - tailleVoulue * 0.95 && e.y > hauteurJour + tailleVoulue * 0.7 && e.y < hauteurCarte - tailleVoulue * 1.3))
        : enEcran.map((e) => {
            const [xMin, xMax] = [tailleVoulue * 0.6, largeurCarte - tailleVoulue * 0.6];
            const haut = hauteurJour + tailleVoulue * 0.5 + 6;
            const bas = hauteurCarte - tailleVoulue * 0.9 - (margesBas.get(e.p.code) ?? 0) - 6;
            return { ...e, x: Math.min(Math.max(e.x, xMin), Math.max(xMin, xMax)), y: Math.min(Math.max(e.y, haut), Math.max(haut, bas)) };
          });
      return { date, brut, ecran };
    });
    // Répartition calculée une seule fois sur l'ensemble des jours : les pictos sont aux mêmes endroits d'une carte à l'autre
    // (bien répartis, par exemple ouest, centre et est du département), même si un jour a moins de villes disponibles.
    const union = new Map<string, { code: string; x: number; y: number }>();
    for (const j of jourCarte) for (const e of j.ecran) if (!union.has(e.p.code)) union.set(e.p.code, { code: e.p.code, x: e.x, y: e.y });
    const rang = new Map(ordreRepartition([...union.values()]).map((c, i) => [c, i]));
    const nombre = parQuarts ? 4 : parRegion ? union.size : Math.max(3, Math.round(Math.min(nombreMax, union.size) * partDetail));
    // Par région : Perpignan passe en premier, il reste affiché quand on réduit le nombre de pictos.
    let echelleRegions = 1;
    if (parRegion) {
      rang.set('66', -1);
      // Une seule place par région pour toute la planche : la boîte la plus haute de la période (avec sa pastille s'il y en a une) sert à l'écartement.
      const boitesA = (echelle: number) => {
        const t = tailleVoulue * echelle;
        const boites = new Map<string, BoitePicto>();
        for (const j of jourCarte) {
          for (const { p, x, y } of j.ecran) {
            const pastille = hauteurPastilles(p, t);
            const b = boites.get(p.code) ?? { code: p.code, x, y, demi: 0, haut: t * 0.5, bas: 0 };
            b.demi = Math.max(b.demi, t * (p.rafale != null ? 0.9 : pastille ? 0.8 : 0.7));
            b.bas = Math.max(b.bas, t * 0.95 + pastille);
            boites.set(p.code, b);
          }
        }
        return [...boites.values()];
      };
      const { echelle, places } = placerPres(boitesA, { gauche: 4, haut: hauteurJour + 4, droite: largeurCarte - 4, bas: hauteurCarte - 4 }, largeurUtile * ECART_MAX_REGION);
      echelleRegions = echelle;
      for (const j of jourCarte) j.ecran = j.ecran.map((e) => ({ ...e, ...places.get(e.p.code)! }));
    }
    const cartes = jourCarte.map(({ date, brut, ecran }) => ({
      date,
      charge: brut !== undefined,
      vide: brut === null,
      points: [...ecran].sort((a, b) => (rang.get(a.p.code) ?? 0) - (rang.get(b.p.code) ?? 0)).slice(0, nombre),
    }));
    return { cartes, echelleRegions };
  }, [dates, jours, donneesDep, enDepartement, parQuarts, parRegion, zone, codes, vue, largeurCarte, hauteurCarte, largeurUtile, nombreMax, partDetail, tailleVoulue, modeleActif.id, format.h, hauteurJour, risques, seuilRafale, tailleRafale]);
  /** Taille réelle : réduite par région quand la place manque. */
  const taillePicto = tailleVoulue * echelleRegions;
  // Planche paysage de 2 ou 4 jours : pictos doublés (le grossissement des formats imposés tient déjà ce rôle).
  const tailleImagePicto = taillePicto * (format.h === 0 && zoneCarte === 'dep:66' && !weekEnd && (duree === 2 || duree === 4) ? 2 : 1);

  /** Fichier image du picto d'un point (surcharge manuelle, jeu choisi, version « sauge ») ; undefined : pas de picto. */
  const sourceImagePicto = (cle: string, p: PointJour): string | undefined => {
    const pictoId = surcharges[cle] ?? pictoDuJour(p);
    const chemin = pictoId ? cheminPictoImage(selonJeu(pictoId, jeuAlertes), !!lpns[cle]) ?? '' : undefined;
    return styleSauge && chemin ? PICTOS_SAUGE[chemin.split('?')[0]] ?? chemin : chemin;
  };
  // Vide transparent sous chaque picto, mesuré : la température se place juste sous le dessin.
  const basTransparent = useBasTransparentPictos(cartes.flatMap((c) => c.points.flatMap(({ p }) => sourceImagePicto(`${c.date}|${p.code}`, p) ?? [])));

  /** Lignes du tableau : régions pour la France (moyenne de leurs départements), départements pour une région, villes pour un département. */
  const lignesTableau: LigneTableau[] = useMemo(() => {
    const brutDuJour = (date: string) => (enDepartement ? donneesDep[`${modeleActif.id}|${zone.slice(4)}|${date}`] : jours[date]) ?? [];
    const cellule = (liste: PointJour[]): CelluleJour | null => {
      if (!liste.length) return null;
      const moy = (v: (number | null)[]) => {
        const n = v.filter((x): x is number => x != null);
        return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null;
      };
      const comptes = new Map<string, number>();
      for (const p of liste) comptes.set(pictoDuJour(p), (comptes.get(pictoDuJour(p)) ?? 0) + 1);
      const pictoBrut = [...comptes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      const picto = pictoBrut ? selonJeu(pictoBrut, jeuAlertes) : null;
      const rafales = liste.map((p) => p.rafale ?? 0);
      return { maxi: moy(liste.map((p) => p.maxi)), mini: moy(liste.map((p) => p.mini)), picto, rafale: Math.max(...rafales) || null };
    };
    if (zone === 'france' || parQuarts) {
      return REGIONS_FR.map((r) => ({ nom: r, cellules: dates.map((d) => cellule(brutDuJour(d).filter((p) => REGION_PAR_DEPARTEMENT[p.code] === r))) })).filter((l) => l.cellules.some(Boolean));
    }
    const noms = new Map<string, string>();
    for (const d of dates) for (const p of brutDuJour(d)) if (enDepartement || codes.has(p.code)) noms.set(p.code, p.nom);
    return [...noms.entries()]
      .map(([code, nom]) => ({ nom, cellules: dates.map((d) => cellule(brutDuJour(d).filter((p) => p.code === code))) }))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  }, [zone, parQuarts, enDepartement, dates, jours, donneesDep, codes, jeuAlertes, modeleActif.id]);

  const lignesTableauAffichees = enDepartement && nombreVillesTableau > 0
    ? lignesTableau.slice(0, nombreVillesTableau)
    : lignesTableau;
  const nomZone = parQuarts ? 'France' : zone === 'france' ? 'France' : zone.startsWith('reg:') ? zone.slice(4) : `${DEPARTEMENTS_FR[zone.slice(4)] ?? zone.slice(4)} (${zone.slice(4)})`;
  /** Données du texte automatique : températures maximales des premiers jours de la planche. */
  const donneesTexte = (lignes = lignesTableau): CarteTexte | null => {
    const jourLong = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ');
    const rubriques = dates.slice(0, 4).flatMap((d, k): RubriqueTexte[] => {
      const valeurs = lignes.flatMap((l) => (l.cellules[k]?.maxi != null ? [{ lieu: l.nom, valeur: l.cellules[k]!.maxi as number }] : []));
      if (valeurs.length === 0) return [];
      valeurs.sort((a, b) => b.valeur - a.valeur);
      return [{
        nom: `Températures maximales du ${jourLong(d)}`,
        unite: '°C',
        sens: 'plus hautes',
        preposition: enDepartement ? 'à' : 'pour',
        classement: valeurs.slice(0, 5),
        stats: statsDe(valeurs.map((v) => v.valeur)),
      }];
    });
    return rubriques.length === 0 ? null : { type: 'Prévisions', titre: weekEnd ? 'Météo du week-end' : `Tendance sur ${duree} jours`, periode: dates.length > 1 ? `du ${jourLong(dates[0])} au ${jourLong(dates[dates.length - 1])}` : jourLong(dates[0]), zone: nomZone, source: `modèle ${modeleActif.libelle ?? modeleActif.id}`, rubriques };
  };
  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);
  const titre = weekEnd ? `MÉTÉO DU WEEK-END : ${nomZone.toUpperCase()}` : `TENDANCE SUR ${duree} JOURS : ${nomZone.toUpperCase()}`;
  const moment = periode === 'journee' ? '' : ` · ${(PERIODES_PLANCHE.find((x) => x.id === periode)?.libelle ?? '').replace(/ \(.*\)$/, '').toUpperCase()}`;
  // Les années ne sont écrites qu'une fois (sur le dernier jour) quand la période tient dans une même année.
  const memeAnnee = dates[0].slice(0, 4) === dates[dates.length - 1].slice(0, 4);
  const premierJour = memeAnnee ? jourLibelle(dates[0]) : jourLibelleAnnee(dates[0]);
  const sousTitre = (weekEnd && dates.length === 2 ? `${premierJour} ET ${jourLibelleAnnee(dates[1])}` : `DU ${premierJour} AU ${jourLibelleAnnee(dates[dates.length - 1])}`) + moment;
  // Formats lus sur téléphone : le mois n'est écrit qu'une fois (« SAMEDI 28 ET DIMANCHE 29 NOVEMBRE 2026 ») pour que le sous-titre tienne sur une ligne.
  const memeMois = dates[0].slice(0, 7) === dates[dates.length - 1].slice(0, 7);
  const debutCourt = etroit && memeMois ? jourLibelle(dates[0]).replace(/ \S+$/, '') : premierJour;
  const sousTitreCarte = (weekEnd && dates.length === 2 ? `${debutCourt} ET ${jourLibelleAnnee(dates[1])}` : `DU ${debutCourt} AU ${jourLibelleAnnee(dates[dates.length - 1])}`) + moment;
  // Titre sans la zone quand elle est masquée ; ligne sous le titre : les dates, ou seulement le moment de la journée (« APRÈS-MIDI ») si les dates sont masquées.
  const titreCarte = avecZoneTitre ? titre : weekEnd ? 'MÉTÉO DU WEEK-END' : `TENDANCE SUR ${duree} JOURS`;
  const sousAffiche = avecDatesTitre ? sousTitreCarte : moment.replace(/^ · /, '');
  // Typographie Facebook : Inter, plus large qu'Impact. Les tailles se réduisent d'elles-mêmes (jamais de lettres écrasées) pour que rien ne déborde.
  const lignesTitreTexte = etroit && titreCarte.includes(' : ') ? [`${titreCarte.split(' : ')[0]} :`, titreCarte.split(' : ').slice(1).join(' : ')] : [titreCarte];
  const tailleTitreFb = useMemo(
    () => (fb ? tailleAjustee(lignesTitreTexte, GRAISSES_PLANCHE.titre, tailleTitre, largeurBoiteTitre, 0.55, 0.01) : tailleTitre),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fb, interPret, titreCarte, etroit, tailleTitre, largeurBoiteTitre]
  );
  const sousSurUneLigne = !etroit || lignesSousTitre < 2;
  const tailleSousFb = useMemo(
    () => (fb && sousSurUneLigne ? tailleAjustee([sousAffiche], GRAISSES_PLANCHE.sousTitre, tailleSousTitre, largeurBoiteTitre, 0.6, 0.005) : tailleSousTitre),
    [fb, interPret, sousAffiche, sousSurUneLigne, tailleSousTitre, largeurBoiteTitre]
  );
  const tailleJourBase = etroit ? Math.round(Math.max(22, Math.min(tx.jour + 4, largeurCarte * 0.078))) : (typoModerne ? 24 : 22) * (LARGEUR / 1600);
  const tailleJour = useMemo(
    () => (fb ? tailleAjustee(dates.map(jourLibelle), GRAISSES_PLANCHE.jour, tailleJourBase, largeurCarte - 24, 0.6, 0.02) : tailleJourBase),
    [fb, interPret, dates, tailleJourBase, largeurCarte]
  );

  async function exporterTableau() {
    const noeud = tableauRef.current;
    if (!noeud) return;
    setEnExport(true);
    try {
      const choix: IdFormatExport = formatCommun ? (formatId as IdFormatExport) : '16x9';
      await exporterAuFormat(noeud, `tableau-${weekEnd ? 'week-end' : `${duree}-jours`}-${normaliser(nomZone).replace(/ /g, '-')}-${aujourdhui}-${modeleActif.id}-${suffixeFichier(choix, largeurCm)}`, LARGEUR_TABLEAU_JPG, noeud.scrollHeight, tailleExport(choix, largeurCm));
    } catch (e) {
      console.error('Export du tableau en JPG', e);
      setErreur("L'export a échoué. Réessayez dans un instant.");
    } finally {
      setEnExport(false);
    }
  }

  async function exporter() {
    if (!planchRef.current) return;
    const taille = tailleExport(formatCommun ? (formatId as IdFormatExport) : '16x9', largeurCm);
    setEnExport(true);
    try {
      if (typoModerne) {
        // Attendre les vraies graisses avant de figer l'image, même après un changement de style.
        const polices = await Promise.all([
          ...[600, 700, 800].map((graisse) => document.fonts.load(`${graisse} 24px "Barlow Condensed Meteo"`)),
          ...[600, 800].map((graisse) => document.fonts.load(`${graisse} 24px "Montserrat Meteo"`)),
        ]);
        if (polices.some((liste) => liste.length === 0)) throw new Error('Polices de la carte indisponibles');
      }
      if (fb) await attendreInter();
      await exporterEnJpg(planchRef.current, `${weekEnd ? 'week-end' : `tendance-${duree}-jours${depart ? `-des-j${depart}` : ''}`}-${normaliser(nomZone).replace(/ /g, '-')}-${aujourdhui}-${modeleActif.id}-${formatCommun ? suffixeFichier(formatId as IdFormatExport, largeurCm) : formatId}${fb ? '-inter' : ''}`, LARGEUR, hauteur, undefined, formatCommun ? taille.largeur / LARGEUR : 1.5, formatCommun ? taille.dpi : undefined);
    } catch (e) {
      console.error('Export de la planche en JPG', e);
      setErreur("L'export a échoué. Réessayez dans un instant.");
    } finally {
      setEnExport(false);
    }
  }

  return (
    <section id="planches-jours" className="scroll-mt-4">
      <h2 className="text-2xl font-extrabold">Une planche JPG : une carte par jour</h2>
      <p className="mt-1 max-w-3xl text-sm text-muted">
        {durees === DUREES_TENDANCES
          ? "Un seul JPG avec les cartes de chaque jour : 2 cartes pour 2 jours, 4 pour 4 jours… jusqu'à 16 cartes pour 16 jours, pour la France, une région ou un département."
          : `Un seul JPG avec une carte par jour : ${durees.map((d) => `${d} cartes pour ${d} jours`).join(', ')}, pour la France, une région ou un département.`}
        Un seul picto par point (le temps de la journée), avec la maximale et la minimale.
      </p>
      {modelesChoix && modelesChoix.length > 1 && (
        <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Modèle">
          <span className="text-sm font-semibold">Modèle :</span>
          {modelesChoix.map((id) => {
            const m = MODELES.find((x) => x.id === id);
            if (!m) return null;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={id === modeleActif.id}
                onClick={() => setModeleId(id)}
                className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${id === modeleActif.id ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`}
              >
                {m.libelle} ({m.fournisseur})
              </button>
            );
          })}
        </div>
      )}
      {depart + duree - 1 > (ECHEANCE_MAX[modeleActif.id as ModeleMeteo] ?? 15) && (
        <p role="status" className="mt-2 text-sm text-orange-500">
          {modeleActif.libelle} ne couvre que jusqu&apos;à J+{ECHEANCE_MAX[modeleActif.id as ModeleMeteo]} : les cartes suivantes resteront vides. Choisissez moins de jours ou un modèle à plus longue échéance (CEP, GFS).
        </p>
      )}
      {modeleActif.id.startsWith('harmonie') && depart + duree - 1 >= ECHEANCE_MAX[modeleActif.id as ModeleMeteo] && (
        <p role="status" className="mt-2 text-sm text-muted">
          {modeleActif.libelle} (60 h) : la carte de J+{ECHEANCE_MAX[modeleActif.id as ModeleMeteo]} n&apos;est couverte que jusqu&apos;à la fin du modèle (le samedi vers 14 h pour le passage de 01 h UTC).
        </p>
      )}
      <ChoixFormatExport className="mt-4" format={formatId} onFormat={setFormatId} largeurCm={largeurCm} onLargeurCm={setLargeurCm} supplementaires={FORMATS_PROPRES} />
      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Typographie">
        <span className="text-sm font-semibold">Typographie :</span>
        {TYPOS_PLANCHE.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={t.id === typo}
            onClick={() => setTypo(t.id)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${t.id === typo ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`}
          >
            {t.libelle}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Durée">
        {durees.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={!weekEnd && d === duree}
            onClick={() => {
              setWeekEnd(false);
              setDuree(d);
            }}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${!weekEnd && d === duree ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`}
          >
            {d} jours
          </button>
        ))}
        <button
          type="button"
          aria-pressed={weekEnd}
          onClick={() => setWeekEnd(true)}
          className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${weekEnd ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`}
        >
          🏖️ Week-end
        </button>
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-3 rounded-xl border border-border bg-surface p-4">
        <label className="text-sm font-medium">
          <span className="mb-1 block">Quantité d&apos;infos</span>
          <select value={niveauDetail} onChange={(e) => setNiveauDetail(Number(e.target.value))} className={selectBarre}>
            {NIVEAUX_DETAIL.map((n) => (
              <option key={n.id} value={n.id}>
                {n.libelle}
              </option>
            ))}
            <option value={NIVEAU_QUATRE_PICTOS}>5 · 4 pictos (NO, NE, SO, SE) — France</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-sm font-medium">
          <input type="checkbox" checked={risques} onChange={(e) => setRisques(e.target.checked)} />
          Risques : gel, orage, neige
        </label>
        <ChoixJeuAlertes jeu={jeuAlertes} onChange={setJeuAlertes} />
        <label className="text-sm font-medium">
          <span className="mb-1 block">Période</span>
          <select value={periode} onChange={(e) => setPeriode(e.target.value as PeriodePlanche)} className={selectBarre}>
            {PERIODES_PLANCHE.map((x) => (
              <option key={x.id} value={x.id}>
                {x.libelle}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Taille des pictos : {tailleIcones} %</span>
          <input type="range" min={50} max={200} step={5} value={tailleIcones} onChange={(e) => setTailleIcones(Number(e.target.value))} className="block w-40" aria-label="Taille des pictos en pourcentage" />
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Taille des rafales : {tailleRafale} %</span>
          <input type="range" min={50} max={200} step={5} value={tailleRafale} onChange={(e) => setTailleRafale(Number(e.target.value))} className="block w-40" aria-label="Taille des pastilles de rafale en pourcentage" />
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Rafales à partir de (km/h)</span>
          <input type="number" min={0} max={200} step={5} value={seuilRafale} onChange={(e) => setSeuilRafale(Math.max(0, Number(e.target.value) || 0))} className={`${selectBarre} w-24`} />
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Premier jour</span>
          <select value={depart} disabled={weekEnd} onChange={(e) => setDepart(Number(e.target.value))} className={selectBarre}>
            <option value={0}>Avec aujourd&apos;hui (J0)</option>
            <option value={1}>Sans la carte J0 (dès demain, J1)</option>
            <option value={2}>À partir de J2</option>
            <option value={3}>À partir de J3</option>
            <option value={4}>À partir de J4</option>
          </select>
        </label>
        <SelecteurZone valeur={zone} onChange={setZone} supplements={[{ valeur: 'quarts', libelle: 'France en 4 zones : NO, NE, SO, SE (moyenne)' }]} />
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={avecTitre} onChange={(e) => setAvecTitre(e.target.checked)} />
          Afficher le titre « Tendance sur … jours : zone »
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={avecZoneTitre} disabled={!avecTitre} onChange={(e) => setZoneTitreChoisie(e.target.checked)} />
          Zone dans le titre (« … : Pyrénées-Orientales »)
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={avecDatesTitre} onChange={(e) => setDatesTitreChoisies(e.target.checked)} />
          Ligne des dates sous le titre
        </label>
        {zone === 'dep:66' && styleSauge && (
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={avecMer} onChange={(e) => setMerChoisie(e.target.checked)} />
            Mention « Mer Méditerranée »
          </label>
        )}
        {zone === 'france' && niveauDetail !== NIVEAU_QUATRE_PICTOS && (
          <SelecteurZonage
            fin={zonageFin}
            region={zonageRegion}
            aideRegion="Une couleur et un picto par région : moyenne des températures et temps le plus fréquent de ses départements, rafale et neige les plus fortes. Une seule alerte par région, la plus importante. Perpignan garde son picto."
            onChange={(f, r) => {
              setZonageFin(f);
              setZonageRegion(r);
            }}
          />
        )}
        <label className="text-sm font-medium">
          <span className="mb-1 block">Style de fond</span>
          <select value={styleFond ?? ''} onChange={(e) => setStyleFond(estStyleFond(e.target.value) ? e.target.value : null)} className={selectBarre}>
            <option value="">Aucun (fond de carte ci-dessous)</option>
            {ORDRE_STYLES_FOND.filter((s) => s !== 'parchemin').map((s) => (
              <option key={s} value={s}>
                {STYLES_FOND[s].libelle}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Fond de carte</span>
          <select value={fondChoisi} onChange={(e) => setFondChoisi(e.target.value as 'auto' | 'uni' | Couche)} className={selectBarre}>
            <option value="auto">Automatique (relief ou photos pour une région ou un département)</option>
            <option value="uni">Uni (bleu)</option>
            {(Object.keys(LIBELLES_COUCHES) as Couche[]).map((c) => (
              <option key={c} value={c}>
                {LIBELLES_COUCHES[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Logo</span>
          <select value={logoId} onChange={(e) => setLogoId(e.target.value)} className={selectBarre}>
            {LOGOS_PRESETS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nom}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={exporter} disabled={enExport || contours.length === 0} className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {enExport ? 'Export en cours…' : 'Exporter la planche en JPG'}
        </button>
        {lienVers && (
          <a href={`#${lienVers.ancre}`} className="rounded-lg border-2 border-primary bg-surface px-5 py-2 text-sm font-semibold text-primary hover:bg-primary hover:text-white">
            {lienVers.texte}
          </a>
        )}
      </div>
      <div className="mt-3">
        <TexteSurCarte cible={planchRef} donnees={donneesTexte} />
      </div>
      {erreur && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {erreur}
        </p>
      )}

      <p className="mt-2 text-sm text-muted">
        Cliquez sur un picto pour le changer, glissez-le pour le déplacer.{' '}
        {(Object.keys(surcharges).length > 0 || Object.keys(decalages).length > 0 || Object.keys(lpns).length > 0) && (
          <button type="button" className="underline" onClick={() => { setSurcharges({}); setDecalages({}); setLpns({}); }}>
            Rétablir les pictos d&apos;origine
          </button>
        )}
      </p>
      <div ref={colonneRef} className="mt-4 min-w-0" style={{ maxWidth: format.h > format.l ? 600 : format.h === format.l ? 760 : undefined }}>
        <div style={{ height: hauteur * facteur }}>
          <div
            ref={planchRef}
            style={{
              width: LARGEUR,
              height: hauteur,
              transform: `scale(${facteur})`,
              transformOrigin: 'top left',
              background: styleSauge ? '#102F4C' : 'linear-gradient(160deg, #0b2a4a 0%, #123c6b 100%)',
              color: '#fff',
              fontFamily: typoModerne || fb ? policeValeurs : 'Arial, Helvetica, sans-serif',
              fontWeight: fb ? GRAISSES_PLANCHE.source : typoModerne ? 600 : 400,
              // Inter dans sa version « texte » : lettres plus ouvertes, plus lisibles quand l'image est réduite.
              fontOpticalSizing: fb ? 'none' : undefined,
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div style={{ height: hauteurTitre, display: 'flex', alignItems: 'center', gap: 24, padding: `0 ${MARGE}px` }}>
              {logo?.fichier ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logo.fichier} alt="" style={{ height: zoneCarte === 'dep:66' ? tx.logo * 1.15 : tx.logo, background: logo.fondBlanc === false ? 'transparent' : '#fff', borderRadius: 8 }} />
              ) : null}
              {(avecTitre || sousAffiche) && (
                <div ref={boiteTitreRef} style={{ background: bandeauSombre ? '#102F4C' : 'rgba(255,255,255,0.94)', borderRadius: 12, padding: '10px 26px', flex: 1, minWidth: 0 }}>
                  {avecTitre && (fb ? (
                    // Titre en blanc pur, Inter ExtraBold ; chaque ligne reste entière, la taille s'ajuste à la largeur du cadre.
                    <div style={{ fontFamily: policeTitres, fontWeight: GRAISSES_PLANCHE.titre, letterSpacing: '0.01em', fontSize: tailleTitreFb, lineHeight: 1.08, color: '#FFFFFF', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                      {lignesTitreTexte.map((ligne) => <div key={ligne}>{ligne}</div>)}
                    </div>
                  ) : (
                    <div style={{ fontFamily: policeTitres, fontWeight: typoModerne ? 800 : undefined, letterSpacing: typoModerne ? -0.5 : undefined, fontSize: tailleTitre, lineHeight: 1.05, color: styleSauge ? '#FFF0D2' : '#0b2a4a', whiteSpace: etroit ? 'normal' : 'nowrap', overflow: 'hidden' }}>
                      {/* Formats étroits : retour à la ligne après « : » (sinon la coupure tombait sur le trait d'union de « Pyrénées-Orientales »). */}
                      {etroit && titreCarte.includes(' : ') ? <>{titreCarte.split(' : ')[0]} :<br />{titreCarte.split(' : ').slice(1).join(' : ')}</> : titreCarte}
                    </div>
                  ))}
                  {sousAffiche && <div style={{ fontFamily: policeTitres, fontWeight: fb ? GRAISSES_PLANCHE.sousTitre : typoModerne ? 600 : undefined, letterSpacing: fb ? '0.005em' : undefined, fontSize: fb ? tailleSousFb : tailleSousTitre, lineHeight: etroit ? 1.1 : undefined, color: bandeauSombre ? '#EAF3F8' : '#2563a8', marginTop: avecTitre ? 2 : 0, whiteSpace: fb && sousSurUneLigne ? 'nowrap' : undefined, overflow: fb && sousSurUneLigne ? 'hidden' : undefined }}>{sousAffiche}</div>}
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${colonnes}, ${largeurCarte}px)`, gap: ECART, padding: `0 ${MARGE}px`, justifyContent: 'center' }}>
              {cartes.map(({ date, charge, vide, points }) => {
                const premier = points[0]?.p;
                return (
                  <div key={date} style={{ position: 'relative', width: largeurCarte, height: hauteurCarte, borderRadius: 10, overflow: 'hidden', background: '#0a2342', border: '2px solid rgba(255,255,255,0.7)' }}>
                    <svg width={largeurCarte} height={hauteurCarte} style={{ position: 'absolute', left: 0, top: 0 }}>
                      <g transform={`translate(${vue.tx} ${vue.ty}) scale(${vue.echelle})`}>
                        {styleFond && <FondStyleSvg style={styleFond} vue={vue} largeur={largeurCarte} hauteur={hauteurCarte} terres={terresEurope} departements={contours} />}
                        {couche && (
                          <>
                            {couche === 'relief' && (
                              <filter id={`fond-relief-${date}`} colorInterpolationFilters="sRGB">
                                <feColorMatrix type="matrix" values={MATRICE_RELIEF} />
                              </filter>
                            )}
                            <g filter={couche === 'relief' ? `url(#fond-relief-${date})` : undefined}>
                              {tuilesVisibles(couche, vue, largeurCarte, hauteurCarte).map((t) => (
                                <TuileFond key={t.cle} t={t} couche={couche} />
                              ))}
                            </g>
                          </>
                        )}
                        {contours.map((c) => {
                          const dedans = codes.has(c.code);
                          const point = (enDepartement ? [] : jours[date] ?? []).find((p) => p.code === c.code);
                          const fond = dedans && point?.maxi != null ? palierDe(PALIERS_TEMPERATURE, point.maxi).fond : dedans ? '#6f86d6' : '#061428';
                          // Avec un fond de carte : le territoire est teinté en transparence (le relief reste visible), le reste assombri.
                          if (styleFond) return <path key={c.code} d={c.d} fill={dedans ? enDepartement ? STYLES_FOND[styleFond].territoire : fond : 'none'} fillOpacity={dedans && !enDepartement ? 0.92 : 1} stroke={dedans ? STYLES_FOND[styleFond].contour : STYLES_FOND[styleFond].voisins} strokeOpacity={1} strokeWidth={(dedans ? STYLES_FOND[styleFond].epaisseurContour ?? 1.6 : 1) / vue.echelle} />;
                          if (couche && fondCarteMeteo) return <path key={c.code} d={c.d} fill={dedans ? '#8f9ee8' : '#061428'} fillOpacity={dedans ? 0.9 : 0.5} stroke="none" />;
                          if (couche) return <path key={c.code} d={c.d} fill={dedans ? fond : '#061428'} fillOpacity={dedans ? 0.5 : 0.55} stroke="#fff" strokeOpacity={dedans ? 0.9 : 0.25} strokeWidth={(dedans ? 1.4 : 0.7) / vue.echelle} />;
                          return <path key={c.code} d={c.d} fill={fond} fillOpacity={dedans ? 0.88 : 0.4} stroke="#fff" strokeOpacity={dedans ? 0.55 : 0.2} strokeWidth={0.7 / vue.echelle} />;
                        })}
                        {parRegion && (() => {
                          const teintes = new Map(pointsParRegion(jours[date] ?? []).map((p) => [p.code, p.maxi]));
                          return contours.filter((c) => codes.has(c.code)).map((c) => {
                            const maxi = teintes.get(REGION_PAR_DEPARTEMENT[c.code]);
                            if (maxi == null) return null;
                            const teinte = palierDe(PALIERS_TEMPERATURE, maxi).fond;
                            return <path key={`tr-${c.code}`} d={c.d} fill={teinte} stroke={teinte} strokeWidth={0.8 / vue.echelle} />;
                          });
                        })()}
                        {(parRegion || (fondCarteMeteo && couche)) && contoursRegions.map((c) => (
                          <path key={`reg-${c.code}`} d={c.d} fill="none" stroke="#fff" strokeOpacity={0.9} strokeWidth={1.5 / vue.echelle} strokeLinejoin="round" />
                        ))}
                        {fin && cellulesJours[date] && (
                          <g>
                            <defs>
                              {contours.filter((c) => codes.has(c.code)).map((c) => (
                                <clipPath key={c.code} id={`zf-${date}-${c.code}`}><path d={c.d} /></clipPath>
                              ))}
                            </defs>
                            {cellulesJours[date].map((c) => (
                              <path key={c.code} d={c.d} clipPath={`url(#zf-${date}-${c.dep})`} fill={c.couleur} stroke={c.couleur} strokeWidth={0.35} vectorEffect="non-scaling-stroke" />
                            ))}
                            {contours.filter((c) => codes.has(c.code)).map((c) => (
                              <path key={`l${c.code}`} d={c.d} fill="none" stroke="#fff" strokeOpacity={0.55} strokeWidth={0.7 / vue.echelle} />
                            ))}
                          </g>
                        )}
                        {fleuves && (
                          <>
                            <clipPath id={`fleuves-${date}`}>
                              {contours.filter((c) => codes.has(c.code)).map((c) => <path key={c.code} d={c.d} />)}
                            </clipPath>
                            {/* Département : fleuves et rivières principales ; France et région : les quatre grands fleuves. */}
                            <g clipPath={`url(#fleuves-${date})`}>
                              {enDepartement && vue.echelle >= 1.2 && (
                                <>
                                  <path d={fleuves.d3} {...COURS_EAU} stroke="#ffffff" strokeOpacity={styleSauge ? 0 : 0.55} strokeWidth={4} />
                                  <path d={fleuves.d3} {...COURS_EAU} stroke={styleSauge ? '#5C92BD' : '#2f62c9'} strokeWidth={styleSauge ? 1.1 : 2.2} />
                                </>
                              )}
                              {zoneCarte !== 'france' && (
                                <>
                                  <path d={fleuves.d2} {...COURS_EAU} stroke="#ffffff" strokeOpacity={styleSauge ? 0 : 0.55} strokeWidth={vue.echelle >= 1.2 ? 4.8 : 2.2} />
                                  <path d={fleuves.d2} {...COURS_EAU} stroke={styleSauge ? '#5C92BD' : '#2f62c9'} strokeWidth={styleSauge ? 1.2 : vue.echelle >= 1.2 ? 2.8 : 1.1} />
                                  <path d={fleuves.d1} {...COURS_EAU} stroke="#ffffff" strokeOpacity={styleSauge ? 0 : 0.6} strokeWidth={vue.echelle >= 1.2 ? 6 : 3.2} />
                                  <path d={fleuves.d1} {...COURS_EAU} stroke={styleSauge ? '#5C92BD' : '#2a58b8'} strokeWidth={styleSauge ? 1.55 : vue.echelle >= 1.2 ? 3.6 : 1.8} />
                                </>
                              )}
                              <path d={fleuves.d0} {...COURS_EAU} stroke="#ffffff" strokeOpacity={styleSauge ? 0 : 0.6} strokeWidth={vue.echelle >= 1.2 ? 6 : 3.2} />
                              <path d={fleuves.d0} {...COURS_EAU} stroke={styleSauge ? '#5C92BD' : '#2a58b8'} strokeWidth={styleSauge ? 1.55 : vue.echelle >= 1.2 ? 3.6 : 1.8} />
                            </g>
                          </>
                        )}
                      </g>
                    </svg>
                    {styleFond && <DecorStyle style={styleFond} largeur={largeurCarte} hauteur={hauteurCarte} mer={null} bandes={false} />}
                    <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: hauteurJour, background: bandeauSombre ? '#102F4C' : 'rgba(255,255,255,0.94)', color: fb ? '#FFFFFF' : styleSauge ? '#FFF0D2' : '#0b2a4a', fontFamily: policeTitres, fontWeight: fb ? GRAISSES_PLANCHE.jour : typoModerne ? 700 : undefined, fontSize: tailleJour, display: 'flex', alignItems: 'center', justifyContent: 'center', letterSpacing: fb ? '0.02em' : 0.5, whiteSpace: 'nowrap' }}>
                      {jourLibelle(date)}
                    </div>
                    {styleSauge && zoneCarte === 'dep:66' && (() => {
                      // Mentions « ESPAGNE » et « MER MÉDITERRANÉE » : lisibles sur téléphone, sans dépasser sur le bandeau du jour.
                      // Inter est plus large qu'Arial : « MER MÉDITERRANÉE » (vertical) occupe environ 12 fois la taille au lieu de 10.
                      const taillePays = etroit ? Math.max(16, Math.min(30, largeurCarte * 0.03, ((hauteurCarte - hauteurJour) * 0.8) / (fb ? 12.5 : 10))) : Math.max(10, Math.min(fb ? 15 : 16, largeurCarte * (fb ? 0.024 : 0.027)));
                      const yMer = etroit ? hauteurJour + (hauteurCarte - hauteurJour) * 0.5 : hauteurCarte * 0.4;
                      const xMer = largeurCarte - (etroit ? 24 : 20);
                      return (
                        <svg width={largeurCarte} height={hauteurCarte} aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
                          <g fontFamily={typoModerne || fb ? policeValeurs : "Arial, Helvetica, sans-serif"} fontSize={taillePays} fontWeight={fb ? GRAISSES_PLANCHE.geo : 600} letterSpacing={fb ? 1 : 1.5} textAnchor="middle" style={fb ? { fontOpticalSizing: 'none' } : undefined}>
                            <text x={largeurCarte * 0.48} y={hauteurCarte - (etroit ? 20 : 16)} fill="#52634F" opacity={0.85}>ESPAGNE</text>
                            {avecMer && <text x={xMer} y={yMer} transform={`rotate(-90 ${xMer} ${yMer})`} fill="#EAF3F8" opacity={0.85} letterSpacing={fb ? 0.6 : typoModerne ? 0.5 : 1.5}>MER MÉDITERRANÉE</text>}
                          </g>
                        </svg>
                      );
                    })()}
                    {points.map(({ p, x, y }) => {
                      const cle = `${date}|${p.code}`;
                      const pictoId = surcharges[cle] ?? pictoDuJour(p);
                      const sourcePicto = sourceImagePicto(cle, p);
                      const dec = decalages[cle];
                      // Température collée au dessin : on retire le vide transparent sous le picto et l'interligne du texte, en gardant un petit espace.
                      const tailleTemp = Math.round(taillePicto * (parRegion ? 0.48 : 0.36) * (fb && !etroit ? 0.9 : 1));
                      const remontee = pictoId && sourcePicto ? Math.max(0, Math.round(basTransparent(sourcePicto) * tailleImagePicto + tailleTemp * 0.12 - tailleImagePicto * 0.05)) : 0;
                      const avecLpn = !!(pictoId && estPictoNeige(pictoId) && lpns[cle]);
                      return (
                      <div key={p.code} style={{ position: 'absolute', left: x, top: y, transform: `${parQuarts ? 'translate(-50%, -50%)' : `translate(-50%, ${-taillePicto / 2}px)`}${dec ? ` translate(${dec[0]}px, ${dec[1]}px)` : ''}`, display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={sourcePicto}
                          alt=""
                          draggable={false}
                          title="Cliquer pour changer le picto, glisser pour déplacer le picto et ses températures"
                          onPointerDown={(e) => debutPicto(e, cle)}
                          style={{ width: tailleImagePicto, height: tailleImagePicto, maxWidth: 'none', flexShrink: 0, marginTop: taillePicto - tailleImagePicto, filter: styleSauge ? 'drop-shadow(0 1px 1.5px rgba(16,47,76,0.22))' : 'drop-shadow(0 1px 3px rgba(0,0,0,0.55))', cursor: 'grab', touchAction: 'none', visibility: pictoId ? 'visible' : 'hidden' }}
                        />
                        {avecLpn && (
                          <span style={{ marginTop: -remontee, fontFamily: policeValeurs, fontWeight: fb ? GRAISSES_PLANCHE.libelle : 700, fontSize: Math.max(12, Math.round(taillePicto * 0.22)), color: '#0c4a6e', background: '#f0f9ff', borderRadius: 4, padding: '2px 5px', whiteSpace: 'nowrap' }}>LPN : {lpns[cle]} m</span>
                        )}
                        {/* Maximale en rouge, minimale en bleu à droite : le « / » n'est plus entouré d'espaces mais d'une petite marge régulière. */}
                        <span style={{ fontFamily: policeValeurs, fontWeight: fb ? GRAISSES_PLANCHE.maxi : typoModerne ? 800 : undefined, fontVariantNumeric: fb ? 'tabular-nums' : undefined, marginTop: avecLpn ? 0 : -remontee, fontSize: tailleTemp, color: '#d4101a', textShadow: fb ? contourBlanc(tailleTemp) : etroit ? '0 0 3px #fff, 0 0 3px #fff, 0 0 6px rgba(255,255,255,0.9), 2px 2px 0 #fff, -2px -2px 0 #fff, 2px -2px 0 #fff, -2px 2px 0 #fff' : styleSauge ? '0 0 1px #fff, 0 1px 1px rgba(255,255,255,0.7)' : '0 0 3px #fff, 0 0 3px #fff, 1px 1px 0 #fff, -1px -1px 0 #fff', whiteSpace: 'nowrap' }}>
                          {p.maxi != null ? `${fb ? texteTemperature(p.maxi) : Math.round(p.maxi)}°` : ''}
                          {p.mini != null ? (
                            <span style={{ color: '#1f6fe0', fontWeight: fb ? GRAISSES_PLANCHE.mini : undefined, fontSize: fb ? '0.75em' : typoModerne ? '0.8em' : '0.72em' }}>
                              {p.maxi != null ? <span style={{ fontWeight: fb ? GRAISSES_PLANCHE.separateur : undefined, margin: fb ? '0 0.05em 0 0.03em' : '0 0.08em 0 0.04em' }}>/</span> : null}
                              {fb ? texteTemperature(p.mini) : Math.round(p.mini)}°
                            </span>
                          ) : null}
                        </span>
                        {p.rafale != null && p.rafale >= seuilRafale && (() => {
                          const kmh = Math.round(p.rafale / 5) * 5;
                          const c = couleurRafale(kmh);
                          const angle = angleFleche(p.direction);
                          return (
                            <span style={{ marginTop: 2, display: 'inline-flex', alignItems: 'center', gap: 4, background: c.fond, color: c.texte, border: '2px solid #fff', borderRadius: 999, padding: '1px 8px', fontFamily: policeTitres, fontWeight: fb ? GRAISSES_PLANCHE.pastille : undefined, fontVariantNumeric: fb ? 'tabular-nums' : undefined, fontSize: Math.round(taillePicto * 0.42 * (tailleRafale / 100) * (fb ? 0.88 : 1)), whiteSpace: 'nowrap', boxShadow: '0 1px 4px rgba(0,0,0,0.5)' }}>
                              {angle != null && (
                                <svg viewBox="-12 -12 24 24" width={Math.round(taillePicto * 0.42 * (tailleRafale / 100))} height={Math.round(taillePicto * 0.42 * (tailleRafale / 100))} aria-hidden>
                                  <path d="M0 -11 L8.5 0 L3.4 0 L3.4 11 L-3.4 11 L-3.4 0 L-8.5 0 Z" fill={c.texte} transform={`rotate(${angle})`} />
                                </svg>
                              )}
                              {kmh}
                              <span style={{ fontSize: '0.6em', fontWeight: fb ? GRAISSES_PLANCHE.geo : undefined }}>km/h</span>
                            </span>
                          );
                        })()}
                        {risques && (() => {
                          // Inter étant plus large qu'Impact, les libellés (« ORAGE MODÉRÉ ») sont un peu réduits pour garder l'encombrement d'origine.
                          const t = Math.round(taillePicto * 0.36 * (fb ? 0.85 : 1));
                          const pastille = (fond: string, texte: string, icone: React.ReactNode, libelle: string) => (
                            <span key={libelle} style={{ marginTop: 2, display: 'inline-flex', alignItems: 'center', gap: 3, background: fond, color: texte, border: '2px solid #fff', borderRadius: 999, padding: '0 7px', fontFamily: policeTitres, fontWeight: fb ? GRAISSES_PLANCHE.pastille : undefined, fontSize: t, whiteSpace: 'nowrap', boxShadow: '0 1px 4px rgba(0,0,0,0.5)' }}>
                              <svg viewBox="-12 -12 24 24" width={t} height={t} aria-hidden>{icone}</svg>
                              {libelle}
                            </span>
                          );
                          return (
                            <>
                              {p.orage != null && p.orage >= SEUIL_ORAGE &&
                                pastille('#ffd400', '#111', <path d="M3 -11 L-7 2 L-1 2 L-4 11 L8 -3 L1 -3 Z" fill="#111" />, `ORAGE ${NIVEAUX_ORAGE[Math.min(4, Math.round(p.orage))]}`)}
                              {p.neige != null && p.neige >= SEUIL_NEIGE &&
                                pastille('#e6f1ff', '#0b2a4a', <g stroke="#0b2a4a" strokeWidth={2.4} strokeLinecap="round"><path d="M0 -10V10M-8.7 -5L8.7 5M-8.7 5L8.7 -5" /></g>, `${parRegion ? '' : 'NEIGE '}${Math.round(p.neige)} cm`)}
                              {p.gel &&
                                pastille('#1f6fe0', '#fff', <g stroke="#fff" strokeWidth={2.4} strokeLinecap="round"><path d="M0 -10V10M-8.7 -5L8.7 5M-8.7 5L8.7 -5" /></g>, 'GEL')}
                            </>
                          );
                        })()}
                      </div>
                      );
                    })}
                    {zoneCarte === 'dep:66' && contours.some((c) => c.code === '66') && (
                      <svg width={largeurCarte} height={hauteurCarte} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} role="img" aria-label="Repères : Perpignan, Font-Romeu et Le Boulou">
                        {REPERES_66.map((ville) => {
                          const { x, y } = versEcran(versMonde(ville.lat, ville.lon), vue);
                          return <circle key={ville.nom} cx={x} cy={y} r={etroit ? Math.max(5, Math.min(8, largeurCarte * 0.012)) : Math.max(2.5, Math.min(4, largeurCarte * 0.006))} fill="#000" stroke="#FFF0D2" strokeWidth={etroit ? 1.6 : 0.8}><title>{ville.nom}</title></circle>;
                        })}
                      </svg>
                    )}
                    {premier == null && (!charge || vide) && (
                      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 20 }}>
                        {/* Pastille sombre : le message restait illisible sur le fond clair du département. */}
                        <span style={{ background: 'rgba(11,42,74,0.88)', color: '#fff', fontSize: etroit ? 34 : Math.round(18 * (LARGEUR / 1600)), lineHeight: 1.2, fontWeight: fb ? GRAISSES_PLANCHE.message : undefined, padding: etroit ? '12px 24px' : '8px 16px', borderRadius: 12, border: '2px solid rgba(255,255,255,0.7)' }}>
                          {!charge ? 'Chargement…' : 'Pas encore de prévision pour ce jour'}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: hauteurPied, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: `0 ${MARGE}px`, gap: 16, fontSize: tx.pied, lineHeight: etroit ? 1.25 : undefined, color: '#cfe3fa' }}>
              <span style={{ minWidth: 0, fontWeight: fb ? GRAISSES_PLANCHE.source : undefined }}>
                Prévisions {modeleActif.libelle} ({modeleActif.fournisseur}){runTexte ? ` · modèle du ${runTexte}` : ''}{parRegion ? ' · T° moyennes par région, neige et vent au plus fort' : ''}{couche ? ` · Fond : ${CREDITS_COUCHES[couche]}` : ''}
              </span>
              <span style={{ fontWeight: fb ? GRAISSES_PLANCHE.elaboration : 700, color: '#fff', whiteSpace: 'nowrap' }}>Carte élaborée le : {dateElaboree}</span>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-xl font-extrabold">Tableau : {zone === 'france' || parQuarts ? 'une ligne par région' : enDepartement ? 'une ligne par ville' : 'une ligne par département'}</h3>
        <button type="button" onClick={exporterTableau} disabled={enExport || lignesTableau.length === 0} className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {enExport ? 'Export en cours…' : 'Exporter le tableau en JPG'}
        </button>
      </div>
      <div className="mt-3">
        <TexteSurCarte cible={tableauRef} donnees={() => donneesTexte(lignesTableauAffichees)} />
      </div>
      {enDepartement && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2">
            Nombre de villes
            <select value={nombreVillesTableau} onChange={(e) => setNombreVillesTableau(Number(e.target.value))} className={selectBarre} disabled={enExport}>
              {Array.from({ length: Math.max(10, lignesTableau.length, nombreVillesTableau) }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
              <option value={0}>Toutes les villes</option>
            </select>
          </label>
          <span className="text-muted" aria-live="polite">
            {lignesTableauAffichees.length} sur {lignesTableau.length} villes · ordre alphabétique · même sélection dans le JPG
          </span>
        </div>
      )}
      <div className="mt-3 overflow-x-auto">
        <TableauPrevisions ref={tableauRef} dates={dates} lignes={lignesTableauAffichees} titre={titre} sousTitre={sousTitre} logoUrl={logo?.fichier || null} logoFondBlanc={logo?.fondBlanc !== false} />
      </div>

      {choix && (
        <FenetrePicto ancre={ancre}>
          <ChoixPicto
            titre="Changer le picto"
            actuel={surcharges[choix] ?? pictoActuel(choix)}
            onFermer={() => setChoix(null)}
            onChoisir={(id) => estPictoImage(id) && appliquer(id)}
            entete={
              <div className="flex flex-col gap-1 text-xs">
                <label className="flex items-center gap-2">
                  LPN de ce point (m)
                  <input type="number" min={0} max={9000} step={100} placeholder="Non renseignée" value={lpns[choix] ?? ''} className="w-32 rounded border border-border bg-surface p-1" onChange={(e) => {
                    const valeur = e.target.value;
                    if (!/^\d{0,4}$/.test(valeur) || Number(valeur) > 9000) return;
                    setLpns((actuelles) => {
                      const suivantes = { ...actuelles };
                      if (valeur) suivantes[choix] = valeur;
                      else delete suivantes[choix];
                      return suivantes;
                    });
                  }} />
                </label>
                <span className="text-muted">Affichée uniquement sous un picto de neige. Vide : aucune altitude indiquée.</span>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={partout} onChange={(e) => setPartout(e.target.checked)} />
                  Remplacer ce picto sur tous les jours
                </label>
                <button type="button" className="self-start underline" onClick={() => appliquer('')}>
                  Retirer ce picto
                </button>
                <span className="text-muted">Les emojis ne s&apos;affichent pas sur les planches : choisissez un picto image.</span>
              </div>
            }
          />
        </FenetrePicto>
      )}
    </section>
  );
}
