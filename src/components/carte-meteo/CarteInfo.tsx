'use client';

import { rangGrandeVille } from '@/lib/carte-meteo/grandes-villes';
import type { CSSProperties } from 'react';
import { REGION_PAR_DEPARTEMENT } from '@/lib/carte-meteo/regions-fr';
import { cellulesProximite } from '@/lib/carte-meteo/zonage-fin';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ajusterVue, unirBoites, versEcran, versMonde } from '@/lib/carte-meteo/projection-france';
import { placerSansChevauchement, type Rect } from '@/lib/carte-meteo/placement';
import { ordreRepartition } from '@/lib/carte-meteo/echantillonnage';
import { useFormatExport } from './FormatExport';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { cheminPictoImage } from '@/lib/carte-meteo/pictos';
import type { Couche } from '@/lib/carte-meteo/tuiles';
import type { StyleFond } from '@/lib/carte-meteo/styles-fond';
import { angleFleche } from '@/lib/carte-meteo/vent';
import { PALIERS_NEIGE, palierDe, texteInfo, titreCarte, valeurPlausible, type ThemeInfo } from '@/lib/carte-meteo/cartes-info';
import CarteRendu, { HAUTEUR_CARTE, LARGEUR_CARTE } from './CarteRendu';
import { BOITE_FRANCE, FICHIERS_CONTOURS, LARGEUR_FRANCE, ZONE_UTILE, codesDeLaZone, normaliser, useContours, useFleuves, zoneFranceLargeur } from './CarteMeteo';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { statsDe } from '@/lib/carte-meteo/texte-ia';
import { useTexteIA } from './TexteIA';
import { useNomZone } from './NomZone';
import { texteReleves } from '@/lib/carte-meteo/texte-releves';
import { estStationGrandeVille, sousPlafondAltitude } from '@/lib/carte-meteo/stations-bilan';
import { grandeZone } from '@/lib/carte-meteo/grandes-zones';
import TexteSurCarte from './TexteSurCarte';
import { PictoZone, largeurPicto } from './PictosZones';
import { ARRONDI_ZONES_DEFAUT, lisserContoursZones } from '@/lib/carte-meteo/lissage-zones';
import { estPluiePro, habillerPluiePro, plagePluie, POLICE_PLUIE_PRO } from '@/lib/carte-meteo/pluie-pro';
import {
  GRIS_HORS_ZONE,
  accepteZones,
  calculerZones,
  enClassesTemperature,
  estBulletinTemperature,
  pictoZones,
  reglesPaliers,
  sousTitreZones,
  texteFourchette,
  texteFourchetteTheme,
  texteLocal,
  texteLocalTheme,
  titreDateZones,
  type PictoZones,
  type StyleCarte,
} from '@/lib/carte-meteo/zones-fourchettes';

/** Réglages d'affichage communs aux cartes d'une page (fond, relief, fleuves, contours, thème) ; absents = réglages habituels. */
export interface AffichageCarte {
  /** Thème visuel (themes-carte.ts : fêtes, saisons, régions…) ; null = aucun. */
  theme: string | null;
  /** Fond de carte ; null = selon le zoom. */
  fond: Couche | null;
  /** Style de fond (couleurs, mer dessinée) à la place des tuiles ; null = aucun. */
  styleFond?: StyleFond | null;
  /** Couleur du territoire (code CSS) ; null = celle du style de fond ou la teinte habituelle. */
  couleurFrance?: string | null;
  relief: boolean;
  /** Part du relief qui transparaît (0 à 90). */
  reliefPourcent: number;
  /** Relief accentué (fond plus contrasté, territoire plus transparent). */
  reliefAccentue?: boolean;
  /** Cours d'eau : aucun, ou densité ; null = selon la zone. */
  fleuves: 'aucun' | 'faible' | 'moyen' | 'dense' | null;
  opaciteFleuves: number;
  contours: 'defaut' | 'aucun' | 'regions';
  /** Cartes en mm (pluie) : valeurs affichées à partir de ce cumul ; 0 = toutes. */
  seuilPluie?: number;
  /** Cartes en mm (pluie) : seules les valeurs strictement inférieures à ce cumul sont affichées (< 5, < 10, < 20 mm) ; 0 ou absent = toutes. */
  seuilPluieMax?: number;
  /** Seuil d'affichage par grandeur (« mm », « km/h », « cm », « niveau » pour les cartes de risque en niveaux) : les valeurs plus basses sont masquées. */
  seuils?: Record<string, number>;
  /** Nom de la ville sous chaque valeur, et flèche vers la station quand la valeur est décalée. */
  reperes?: boolean;
  /** Police des chiffres des pastilles : Impact (très gras), condensée grasse ou normale. */
  policeValeurs?: PoliceValeurs;
  /** Taille des noms de villes (1 = normale). */
  tailleNoms?: number;
  /** Heure du run du modèle dans le sous-titre : « AROME (12z) ». */
  heureRun?: boolean;
  /** « Carte élaborée le : JJ/MM/AAAA » en bas à droite. */
  dateElaboration?: boolean;
  /** Ajoute l'heure à « Carte élaborée le » (décochée par défaut). */
  heureElaboration?: boolean;
  /** Carte figée : instant (ISO) où elle l'a été ; « Carte élaborée le » indique alors cet instant et non l'heure de l'ouverture de la page. */
  elaboreeLe?: string;
  /** Style des cartes : valeurs (habituel) ou zones et fourchettes (cartes qui teintent les départements) ; absent = valeurs. */
  styleCarte?: StyleCarte;
  /** Zones et fourchettes : rayon (px de la carte) de l'adoucissement des limites de zones ; 0 = contours bruts des départements ; absent = léger. */
  arrondiZones?: number;
}
export const AffichageContexte = createContext<AffichageCarte | null>(null);

/** Retouches faites à la main sur une carte (valeurs corrigées ou retirées, titres réécrits) : gardées avec la carte figée. */
export interface RetouchesCarte {
  corrections: Record<string, number>;
  retires: string[];
  titre: string | null;
  sousTitre: string | null;
  titreTop: string | null;
}

export type PoliceValeurs = 'impact' | 'condensee' | 'normale';
const FAMILLES_VALEURS: Record<PoliceValeurs, { fam: string; poids: number }> = {
  impact: { fam: "Impact, 'Arial Narrow Bold', 'Arial Black', sans-serif", poids: 400 },
  condensee: { fam: "'Arial Narrow', 'Roboto Condensed', 'Helvetica Neue', Arial, sans-serif", poids: 700 },
  normale: { fam: 'Arial, sans-serif', poids: 600 },
};

/** « GIUNCAGGIO_SAPC » → « Giuncaggio Sapc » : nom de station lisible sous la valeur. */
const nomLisible = (nom: string) => nom.replace(/_/g, ' ').toLowerCase().replace(/(^|[\s'-])\S/g, (m) => m.toUpperCase());

/** Une valeur à placer sur la carte : point de prévision (département, ville) ou station d'observation. */
export interface PointInfo {
  code: string;
  nom: string;
  /** Département du point (code des contours : 2A / 2B pour la Corse). */
  dep: string;
  lat: number;
  lon: number;
  /** Altitude (m) : stations d'observation (contrôle de cohérence avec les voisines). */
  alt?: number | null;
  valeur: number;
  /** Direction d'où vient le vent (degrés) : flèche dans la pastille (rafales). */
  direction?: number | null;
  /** Neige fraîche (cm) sur une carte mixte pluie + neige : couleurs et unité de la neige. */
  neige?: boolean;
}

interface Props {
  zonageFin?: boolean;
  /** Une teinte et une valeur par région (France entière) au lieu d'une par département. */
  zonageRegion?: boolean;
  theme: ThemeInfo;
  zone: string;
  points: PointInfo[];
  /** Ligne sous le titre (date du jour prévu, période du bilan). */
  sousTitre: string;
  /** Jour prévu (AAAA-MM-JJ) : titre « Samedi 14/11/26 » du style « zones et fourchettes ». */
  dateCarte?: string;
  /** Modèle et heure de son passage (UTC, « 12z »), pour l'option « heure du run ». */
  run?: { modele: string; z: string };
  /** Modèle et fournisseur réellement utilisés, même sans heure de run disponible. */
  modelePrevision?: string;
  periodePrevision?: string;
  logoId: string;
  /** Début du nom du fichier exporté. */
  prefixeFichier: string;
  /** Valeur de chaque département pour sa teinte, quand elle ne se déduit pas des points (projections régionales). */
  valeursDepartements?: Record<string, number>;
  /** Valeurs par région (moyenne des départements) : le nom de la région remplace le numéro du département. */
  parRegion?: boolean;
  /** Nature et source des données (texte IA) : « Prévision du modèle AROME (Météo-France) »… */
  contexte?: string;
  /** Mention discrète en bas à gauche de la carte (source de valeurs complémentaires). */
  mention?: string;
  /** Altitude retenue (cartes de risque « Relief ») : « 300 m et moins », écrite dans la légende. */
  legendeAltitude?: string;
  /** Texte d'alerte en gros caractères rouges sur la carte (ex. « ÉPISODE MÉDITERRANÉEN »). */
  bandeau?: string;
  /** Agrandissement du tableau « Les plus fortes » (1 = taille habituelle) et son habillage rouge, bien lisible. */
  echelleTop?: number;
  topRouge?: boolean;
  /** Titre en haut à droite (le tableau « Les plus fortes » reste à gauche). */
  titreDroite?: boolean;
  /** Taille des pastilles (1 = normale ; plus petites = plus de valeurs placées sans chevauchement). */
  echelleValeurs?: number;
  /** Picto à poser au-dessus de la pastille de chaque point (identifiant de picto Alertes Météo, par code de point). */
  pictos?: Record<string, string>;
  /** Clic sur un picto de la carte (pour le changer) : code du point et élément cliqué. */
  onPictoClick?: (code: string, el: HTMLElement) => void;
  /** Décalage (px de la carte) des pictos déplacés à la main, par code de point ; onPictoMove le met à jour. */
  decalagesPictos?: Record<string, [number, number]>;
  /** Valeurs (bulles) déplaçables à la main : décalage en px par point, et rappel appelé pendant le glissement. */
  decalagesValeurs?: Record<string, [number, number]>;
  /** Seules les valeurs d'au moins ce niveau sont affichées (ex. pluie à partir de 10 mm) ; absent = toutes. */
  valeurMin?: number;
  /** Si le seuil masque toutes les stations : bouton « Afficher toutes les valeurs » (la page remet son seuil à zéro). */
  surAfficherTout?: () => void;
  /** Style de fond de cette carte (sinon celui de la page). */
  styleFond?: StyleFond | null;
  /** Sans les bandes de la senyera en coin. */
  sansBandes?: boolean;
  /** Nom de la ville sous chaque valeur et flèche vers la station (sinon : réglage du bloc « Affichage de la carte »). */
  reperes?: boolean;
  policeValeurs?: PoliceValeurs;
  tailleNoms?: number;
  /** Masque le tableau du classement (« Les plus fortes… »), en plus des cartes qui n'en ont pas. */
  sansTableau?: boolean;
  /** Masque l'encadré « Légende » sur la carte. */
  sansLegende?: boolean;
  /** Découpage automatique : nombre de zones par département (plusieurs points par département en vue France). */
  zonesParDepartement?: number;
  onValeurMove?: (code: string, dx: number, dy: number) => void;
  onPictoMove?: (code: string, dx: number, dy: number) => void;
  /** Part du nombre maximal de valeurs affichées (1 = tout ce qui tient ; 0,22 = l'essentiel). */
  partValeurs?: number;
  /** Autorise les pastilles sur la mer (sinon elles sont ramenées ou écartées vers la terre). */
  valeursEnMer?: boolean;
  /** Classement (tableau « Les plus froides… ») : seules les stations situées jusqu'à cette altitude (m) y figurent, comme dans le texte IA ; 0 ou absent = toutes. */
  altitudeMaxTableau?: number;
  /** « Générer le texte » liste les relevés (« On a pu relever : ») au lieu de rédiger des phrases. */
  listeReleves?: boolean;
  /** `altitudeMaxTableau` s'applique aussi aux valeurs de la carte. */
  plafondSurCarte?: boolean;
  /** Deux pastilles voisines de même valeur : une seule est gardée (la plus prioritaire). */
  sansDoublons?: boolean;
  /** Seules les valeurs inférieures ou égales sont montrées (gelées : 0). */
  valeurMax?: number;
  /** Carte figée rouverte : retouches à rétablir à l'ouverture (lues une seule fois). */
  retouchesInitiales?: RetouchesCarte;
  /** Appelé à chaque retouche (et quand elles sont remises à zéro), pour que la page puisse les garder avec la carte figée. */
  onRetouches?: (retouches: RetouchesCarte) => void;
  /** Région (ou grande zone) : carte au format carré 1:1 (1280 × 1280) au lieu de 16:9. Sans effet pour la France et les départements. */
  carre?: boolean;
}

/** Taille (em de la pastille) du picto posé au-dessus d'une valeur. */
const TAILLE_PICTO = 2.4;

const NOP = () => {};
const AUCUN = new Set<string>();
const MARGE_COLONNE = 22;
const LARGEUR_ENCADRE = 178;
const NOMBRE_TOP = 5;
/** Vue département : stations de quartier dont la pastille est posée sur le centre de la ville (El Vernet → centre de Perpignan). */
const ANCRES_VILLE = [{ nom: /^Perpignan - El Vernet$/i, lat: 42.6986, lon: 2.8948 }];
/** Cartes de toutes les stations : nombre de valeurs les plus remarquables (les plus froides, les plus fortes…) toujours affichées. */
const NOMBRE_MARQUANTES_TOUTES = 15;
/** Nombre maximal de valeurs affichées, et stations retenues par département avant la répartition. */
const PLAFOND = { france: 48, region: 36, departement: 24 };
const PAR_DEPARTEMENT = { france: 1, region: 4, departement: Infinity };

const moyenne = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/** Cartes de toutes les stations dont les deux bouts du classement comptent : températures du moment (plus chaudes et plus froides), variations (hausses et baisses). */
const deuxExtremites = (theme: ThemeInfo) => !!theme.signe || theme.id === 'obs-t' || theme.id === 't-direct';

/**
 * Cartes de toutes les stations : valeurs extrêmes, toujours affichées et placées les premières, de la plus extrême à la moins
 * extrême — 15 en densité maximale, 5 au moins sur une carte allégée (le reste de la carte se répartit alors sur toute la zone).
 * Quand les deux bouts du classement comptent, ils alternent : la plus chaude, la plus froide, la 2e plus chaude…
 */
function extremesToutes(theme: ThemeInfo, classement: PointInfo[], partValeurs: number): PointInfo[] {
  const nombre = Math.max(NOMBRE_TOP, Math.round(NOMBRE_MARQUANTES_TOUTES * Math.min(1, partValeurs)));
  const valables = classement.filter((p) => !p.neige && !palierDe(theme.paliers, p.valeur).neutre);
  if (!deuxExtremites(theme)) return valables.slice(0, nombre);
  const resultat: PointInfo[] = [];
  for (let i = 0, j = valables.length - 1; resultat.length < nombre && i <= j; i++, j--) {
    resultat.push(valables[i]);
    if (resultat.length < nombre && j > i) resultat.push(valables[j]);
  }
  return resultat;
}

/** Zones et fourchettes, vue France : cadrage laissant la colonne de gauche au grand picto (thermomètre…) et le haut au titre. */
const ZONE_FRANCE_ZONES = { gauche: 150, haut: 100, droite: LARGEUR_FRANCE - 12, bas: HAUTEUR_CARTE - 34 };
/** Région en format carré : même colonne de gauche (classement, légende) que le 16:9, cadrage sur toute la hauteur. */
const ZONE_UTILE_CARRE = { gauche: 215, haut: 80, droite: LARGEUR_CARTE - 28, bas: LARGEUR_CARTE - 30 };
/**
 * Région ou grande zone très large en format carré (Nord, Sud, Occitanie, Bretagne…) : elle prend tout le cadre et se centre au milieu. La colonne
 * de gauche n'a pas à lui être réservée : le classement et la légende trouvent leur place dans les bandes libres au-dessus et au-dessous.
 */
const ZONE_CARRE_LARGE = { gauche: 28, haut: 50, droite: LARGEUR_CARTE - 28, bas: LARGEUR_CARTE - 50 };
/** Une zone prend tout le cadre carré si, ainsi cadrée, elle occupe au plus cette part de sa hauteur (sinon : colonne de gauche réservée). */
const PART_HAUTEUR_CARRE_LARGE = 0.6;
const POLICE_ZONES = 'Arial, Helvetica, sans-serif';

/** Titre d'une carte en zones (hors bulletins de températures) : titre du thème en minuscules (« Cumuls de pluie »). */
function titreEnMinuscules(titre: string): string {
  const t = titre.toLowerCase().replace(/°c/g, '°C').replace(/\butc\b/g, 'UTC');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Valeur d'une pastille dans son champ de saisie : nombre arrondi comme à l'affichage, virgule décimale, sans unité. */
const saisieDe = (theme: ThemeInfo, v: number) => (theme.decimales ? v.toFixed(theme.decimales) : String(Math.round(v))).replace('.', ',').replace(/,0+$/, '');

export default function CarteInfo({ zonageRegion = false, listeReleves, plafondSurCarte, sansDoublons, valeurMax, theme, zone, points, sousTitre, dateCarte, run, modelePrevision, periodePrevision, logoId, prefixeFichier, valeursDepartements, parRegion = false, contexte = '', mention = '', legendeAltitude = '', bandeau = '', echelleTop = 1, topRouge = false, titreDroite = false, echelleValeurs = 1, pictos, onPictoClick, decalagesPictos: decalagesPictosPage, onPictoMove: onPictoMovePage, decalagesValeurs: decalagesValeursPage, onValeurMove: onValeurMovePage, zonesParDepartement = 1, partValeurs = 1, valeursEnMer = false, altitudeMaxTableau, valeurMin, surAfficherTout, reperes, policeValeurs, tailleNoms, sansTableau = false, sansLegende = false, zonageFin = false, styleFond: styleFondCarte, sansBandes = false, retouchesInitiales, onRetouches, carre = false }: Props) {
  const affichage = useContext(AffichageContexte);
  const fleuves = useFleuves(affichage?.fleuves !== 'aucun');
  const contoursReg = useContours(zonageFin || zonageRegion || affichage?.contours === 'regions' ? FICHIERS_CONTOURS.regions : null);
  const carteRef = useRef<HTMLDivElement>(null);
  const emplacementTexte = useRef<HTMLDivElement>(null);
  const colonneRef = useRef<HTMLDivElement>(null);
  const [facteur, setFacteur] = useState(1);
  // Texte « On a pu relever » : le département entre parenthèses, ou non (choix gardé dans le navigateur).
  const [avecDep, setAvecDep] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem('releves-sans-dep') === '1') setAvecDep(false);
    } catch {}
  }, []);
  const changerAvecDep = (v: boolean) => {
    setAvecDep(v);
    try {
      if (v) localStorage.removeItem('releves-sans-dep');
      else localStorage.setItem('releves-sans-dep', '1');
    } catch {}
  };
  const [enExport, setEnExport] = useState(false);
  // Minimales de la nuit et de ce matin : « (PROVISOIRES) » disparaît à 8 h, puis à 10 h (heure de Paris). Heure lue après l'affichage (pas de décalage serveur / navigateur), revue toutes les 5 minutes.
  const [heureLue, setHeureLue] = useState<number | null>(null);
  useEffect(() => {
    const lire = () => setHeureLue(Date.now());
    lire();
    const minuteur = setInterval(lire, 300_000);
    return () => clearInterval(minuteur);
  }, []);
  // Valeurs et pictos déplaçables à la souris (ou au doigt) sur toutes les cartes : si la page ne gère pas elle-même les décalages,
  // la carte garde les siens (remis à zéro avec de nouvelles données ou par « Remettre à leur place »).
  const [valeursDeplacees, setValeursDeplacees] = useState<Record<string, [number, number]>>({});
  const [pictosDeplaces, setPictosDeplaces] = useState<Record<string, [number, number]>>({});
  const decalagesValeurs = decalagesValeursPage ?? valeursDeplacees;
  const decalagesPictos = decalagesPictosPage ?? pictosDeplaces;
  const onValeurMove = onValeurMovePage ?? ((code: string, dx: number, dy: number) => setValeursDeplacees((d) => ({ ...d, [code]: [dx, dy] })));
  const onPictoMove = onPictoMovePage ?? ((code: string, dx: number, dy: number) => setPictosDeplaces((d) => ({ ...d, [code]: [dx, dy] })));
  const nbDeplaces = Object.keys(valeursDeplacees).length + Object.keys(pictosDeplaces).length;
  // Clic = changer le picto ; glisser (plus de 4 px) = le déplacer. Les pixels écran sont ramenés à ceux de la carte (facteur).
  const debutPicto = (e: React.PointerEvent<HTMLElement>, code: string, decalages = decalagesPictos, onMove = onPictoMove, onClic: typeof onPictoClick = onPictoClick) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget;
    const [x0, y0] = decalages?.[code] ?? [0, 0];
    const sx = e.clientX;
    const sy = e.clientY;
    let deplace = false;
    // Dans l'aperçu d'un format, la carte est réduite une seconde fois : les déplacements à la souris en tiennent compte.
    const echelleApercu = Number(el.closest<HTMLElement>('[data-echelle-apercu]')?.dataset.echelleApercu ?? 1) || 1;
    el.setPointerCapture(e.pointerId);
    const bouge = (m: PointerEvent) => {
      if (!deplace && Math.hypot(m.clientX - sx, m.clientY - sy) < 4) return;
      deplace = true;
      onMove?.(code, x0 + (m.clientX - sx) / (facteur * echelleApercu), y0 + (m.clientY - sy) / (facteur * echelleApercu));
    };
    const fin = () => {
      el.removeEventListener('pointermove', bouge);
      el.removeEventListener('pointerup', fin);
      el.removeEventListener('pointercancel', fin);
      if (!deplace) onClic?.(code, el);
    };
    el.addEventListener('pointermove', bouge);
    el.addEventListener('pointerup', fin);
    el.addEventListener('pointercancel', fin);
  };
  const [erreurExport, setErreurExport] = useState<string | null>(null);

  // Édition à la main : valeurs corrigées ou retirées (par point), titres réécrits ; null = texte d'origine.
  const [edition, setEdition] = useState(false);
  const [corrections, setCorrections] = useState<Record<string, number>>({});
  const [retires, setRetires] = useState<Set<string>>(() => new Set());
  const [titreSaisi, setTitreSaisi] = useState<string | null>(null);
  const [sousTitreSaisi, setSousTitreSaisi] = useState<string | null>(null);
  const [titreTopSaisi, setTitreTopSaisi] = useState<string | null>(null);
  // Nouvelles données (autre jour, autre mois…) : les corrections ne s'appliquent plus.
  useEffect(() => {
    setCorrections({});
    setRetires(new Set());
    setValeursDeplacees({});
    setPictosDeplaces({});
  }, [points]);
  // Carte figée rouverte : retouches rétablies une seule fois, à l'ouverture (après la remise à zéro ci-dessus, déclarée avant).
  useEffect(() => {
    if (!retouchesInitiales) return;
    setCorrections(retouchesInitiales.corrections);
    setRetires(new Set(retouchesInitiales.retires));
    setTitreSaisi(retouchesInitiales.titre);
    setSousTitreSaisi(retouchesInitiales.sousTitre);
    setTitreTopSaisi(retouchesInitiales.titreTop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // La page garde les retouches (carte figée) : elle est prévenue à chaque changement, pas à l'ouverture.
  const retouchesSignalees = useRef(false);
  useEffect(() => {
    if (!retouchesSignalees.current) {
      retouchesSignalees.current = true;
      return;
    }
    onRetouches?.({ corrections, retires: [...retires], titre: titreSaisi, sousTitre: sousTitreSaisi, titreTop: titreTopSaisi });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [corrections, retires, titreSaisi, sousTitreSaisi, titreTopSaisi]);
  // Style « zones et fourchettes » : départements regroupés en zones de même classe de valeurs, une fourchette par zone.
  // Projections par région (valeurs des départements fournies) et zonage fin : restent en valeurs.
  const enZones = (affichage?.styleCarte === 'zones' || affichage?.styleCarte === 'pluie-pro') && accepteZones(theme) && !valeursDepartements && !zonageFin && !zonageRegion;
  const pluiePro = enZones && affichage?.styleCarte === 'pluie-pro' && estPluiePro(theme);
  const policeZones = pluiePro ? POLICE_PLUIE_PRO : POLICE_ZONES;
  // Minimales, maximales, matin : titre = jour prévu, sous-titre = nature des valeurs ; les autres : nom de la carte et date / période.
  const bulletinTemperature = enZones && estBulletinTemperature(theme.id);
  const zonesTemperature = enZones && enClassesTemperature(theme);
  const picto: PictoZones = zonesTemperature ? 'thermometre' : pictoZones(theme);
  const titreTheme = titreCarte(theme, heureLue);
  const titre = titreSaisi ?? (pluiePro ? 'RISQUE DE FORTES PLUIES' : enZones ? (bulletinTemperature ? (dateCarte ? titreDateZones(dateCarte) : theme.court) : titreEnMinuscules(titreTheme)) : titreTheme);
  // Heure du run : « AROME (12z) » à la place du nom du modèle quand le sous-titre le contient, sinon ajouté à la fin.
  const sousTitreAvecRun = (() => {
    if (!affichage?.heureRun || !run) return sousTitre;
    const nomRun = `${run.modele} (${run.z})`;
    const i = sousTitre.toUpperCase().indexOf(run.modele);
    return i >= 0 ? `${sousTitre.slice(0, i)}${nomRun}${sousTitre.slice(i + run.modele.length)}` : `${sousTitre} · ${nomRun}`;
  })();
  // Région et département : leur nom en tête du sous-titre, sinon la carte exportée ne dit pas quelle zone elle montre.
  const { prefixe: prefixeZone, caseNom } = useNomZone(zone);
  const sousTitreAffiche = sousTitreSaisi ?? `${prefixeZone}${bulletinTemperature ? sousTitreZones(theme.id) : sousTitreAvecRun}`;
  const periodePluie = sousTitreSaisi ?? `${prefixeZone}${periodePrevision ?? sousTitre}`;
  /** Date d'élaboration de la carte (Paris), en bas à droite. */
  const maintenant = affichage?.elaboreeLe ? new Date(affichage.elaboreeLe) : new Date();
  const dateElaboree =
    maintenant.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' }) +
    (affichage?.heureElaboration ? ` à ${maintenant.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).replace(':', 'h')}` : '');
  const titreTop = titreTopSaisi ?? theme.titreTop;
  const pointsCorriges = useMemo(
    () => points.filter((p) => !retires.has(p.code)).map((p) => (corrections[p.code] != null ? { ...p, valeur: corrections[p.code] } : p)),
    [points, corrections, retires]
  );
  const modifiee = Object.keys(corrections).length > 0 || retires.size > 0 || nbDeplaces > 0 || titreSaisi != null || sousTitreSaisi != null || titreTopSaisi != null;
  function retablir() {
    setCorrections({});
    setRetires(new Set());
    setValeursDeplacees({});
    setPictosDeplaces({});
    setTitreSaisi(null);
    setSousTitreSaisi(null);
    setTitreTopSaisi(null);
  }
  /** Valeur saisie dans une pastille : nombre (virgule acceptée) et plausible, sinon la saisie est ignorée. */
  function corriger(code: string, texte: string, origine: number) {
    const v = Number(texte.replace(',', '.').replace(/[^0-9.+-]/g, ''));
    if (texte.trim() === '' || !Number.isFinite(v) || !valeurPlausible(theme, v)) return;
    setCorrections((c) => {
      const suite = { ...c };
      const initiale = points.find((p) => p.code === code)?.valeur ?? origine;
      if (v === initiale) delete suite[code];
      else suite[code] = v;
      return suite;
    });
  }

  const enFrance = zone === 'france';
  const enDepartement = zone.startsWith('dep:');
  const niveau = enFrance ? 'france' : enDepartement ? 'departement' : 'region';
  const formatExport = useFormatExport('origine');
  // France : 960 × 720 (4:3) ; en 16:9, carte pleine largeur (1280 × 720) pour remplir tout le cadre.
  const largeur = enFrance ? (formatExport.en16x9 ? LARGEUR_CARTE : LARGEUR_FRANCE) : LARGEUR_CARTE;
  // Région en 1:1 : carte carrée (la hauteur devient celle de la largeur).
  const carreActif = carre && !enFrance && !enDepartement;
  const hauteurCarte = carreActif ? LARGEUR_CARTE : HAUTEUR_CARTE;

  useEffect(() => {
    const colonne = colonneRef.current;
    if (!colonne) return;
    const observateur = new ResizeObserver(() => setFacteur(Math.min(1, colonne.clientWidth / largeur)));
    observateur.observe(colonne);
    return () => observateur.disconnect();
  }, [largeur]);

  const contoursDep = useContours(FICHIERS_CONTOURS.departements);
  const codes = useMemo(() => codesDeLaZone(zone), [zone]);
  const selection = useMemo(() => new Set(codes), [codes]);
  const styleFond = styleFondCarte ?? affichage?.styleFond ?? null;
  // Avec un style de fond : tous les départements (voisins en contours, côte et frontières).
  const departements = useMemo(() => (enFrance || styleFond ? contoursDep : contoursDep.filter((c) => selection.has(c.code))), [contoursDep, selection, enFrance, styleFond]);
  // Contours : « Aucun » = liste vide (seul le remplissage trace les départements) ; « Régions » = leurs contours ; sinon, réglage habituel.
  const regionsAffichees = useMemo(() => {
    if (zonageFin || zonageRegion) return contoursReg;
    if (affichage?.contours === 'aucun') return [];
    if (affichage?.contours !== 'regions' || enDepartement) return null;
    return zone.startsWith('reg:') ? contoursReg.filter((c) => normaliser(c.nom) === normaliser(zone.slice(4))) : contoursReg;
  }, [affichage?.contours, enDepartement, zone, contoursReg, zonageFin, zonageRegion]);
  const vueCentree = useMemo(() => {
    const boite = unirBoites(contoursDep.filter((c) => selection.has(c.code)).map((c) => c.boite)) ?? BOITE_FRANCE;
    // Régions et départements : la colonne de gauche reste libre pour le classement et la légende.
    // Zones et fourchettes, France : la colonne de gauche reste libre pour le grand thermomètre, le haut pour le titre.
    if (pluiePro) return ajusterVue(boite, { gauche: 190, haut: 150, droite: largeur - 18, bas: hauteurCarte - 62 }, 0.01);
    if (enZones && enFrance) return ajusterVue(boite, { ...ZONE_FRANCE_ZONES, droite: largeur - 12 }, 0.01);
    if (carreActif) {
      const pleine = ajusterVue(boite, ZONE_CARRE_LARGE, 0.06);
      return (boite.maxY - boite.minY) * pleine.echelle <= PART_HAUTEUR_CARRE_LARGE * LARGEUR_CARTE ? pleine : ajusterVue(boite, ZONE_UTILE_CARRE, 0.06);
    }
    return enFrance ? ajusterVue(boite, zoneFranceLargeur(largeur), 0.01) : ajusterVue(boite, ZONE_UTILE, enDepartement ? 0.03 : 0.06);
  }, [contoursDep, selection, enFrance, enDepartement, enZones, pluiePro, largeur, carreActif]);

  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);
  const logoUrl = logo?.fichier || null;
  const hauteurLogo = logoUrl ? (zone === 'dep:66' && logoId.startsWith('pays-catalan') ? 150 : 83) : 0;

  // Seuil d'affichage : celui de la page (valeurMin) ou, pour les cartes en mm, celui du bloc « Affichage de la carte ».
  const avecReperes = reperes ?? affichage?.reperes ?? false;
  const avecNoms = enDepartement || avecReperes;
  const policeV = policeValeurs ?? affichage?.policeValeurs ?? 'condensee';
  const echNoms = tailleNoms ?? affichage?.tailleNoms ?? 1.2;
  const seuil = valeurMin ?? affichage?.seuils?.[theme.texteValeur ? 'niveau' : theme.unite] ?? (theme.unite === 'mm' ? affichage?.seuilPluie ?? 0 : 0);
  // Plafond (cartes en mm) : « moins de 5 mm », « moins de 10 mm », « moins de 20 mm ».
  const seuilMax = theme.unite === 'mm' ? affichage?.seuilPluieMax ?? 0 : 0;
  const dansZone = useMemo(() => {
    const retenus = pointsCorriges.filter((p) => selection.has(p.dep) && Number.isFinite(p.valeur) && valeurPlausible(theme, p.valeur) && (!seuil || p.neige || p.valeur >= seuil) && (!seuilMax || p.neige || p.valeur < seuilMax));
    // L'altitude d'abord, les gelées ensuite : une zone sans gelée en plaine ne doit pas faire réapparaître les sommets.
    const bas = plafondSurCarte ? sousPlafondAltitude(retenus, altitudeMaxTableau) : retenus;
    return valeurMax == null ? bas : bas.filter((p) => p.valeur <= valeurMax);
  }, [pointsCorriges, selection, theme, seuil, seuilMax, plafondSurCarte, altitudeMaxTableau, valeurMax]);
  // Du « meilleur » (le plus chaud, le plus arrosé…) au moins remarquable.
  const tries = useMemo(
    () => {
      // Carte d'un département : à valeur affichée égale (« 10° »), la plus grande ville passe devant.
      const grandes = zone.startsWith('dep:') && !theme.toutes;
      const pas = 10 ** (theme.decimales ?? 0);
      const affichee = (p: PointInfo) => (grandes ? Math.round(p.valeur * pas) / pas : p.valeur);
      const rang = (p: PointInfo) => (grandes ? Math.min(99, rangGrandeVille(p.nom, p.dep)) : 0);
      return [...dansZone].sort(
        (a, b) =>
          (theme.ordre === 'desc' ? affichee(b) - affichee(a) : affichee(a) - affichee(b)) ||
          rang(a) - rang(b) ||
          (theme.ordre === 'desc' ? b.valeur - a.valeur : a.valeur - b.valeur) ||
          a.nom.localeCompare(b.nom, 'fr')
      );
    },
    [dansZone, theme, zone]
  );
  /**
   * Zonage par région : le point qui représente chaque région. C'est toujours une vraie valeur (jamais un calcul) : la plus
   * marquante de la région, ou celle du milieu pour les écarts, les nuages et les températures à une heure donnée.
   */
  const pointsRegions = useMemo(() => {
    if (!zonageRegion) return null;
    const parRegions = new Map<string, PointInfo[]>();
    for (const p of tries) {
      const nom = REGION_PAR_DEPARTEMENT[p.dep];
      if (nom) parRegions.set(nom, [...(parRegions.get(nom) ?? []), p]);
    }
    const auMilieu = theme.signe || theme.id === 'nuages' || theme.id === 't';
    return new Map([...parRegions].map(([nom, liste]) => {
      const sansNeige = liste.filter((p) => !p.neige);
      const choix = sansNeige.length ? sansNeige : liste;
      return [nom, choix[auMilieu ? Math.floor((choix.length - 1) / 2) : 0]] as const;
    }));
  }, [zonageRegion, tries, theme]);
  /** L'image exportée dit elle-même comment lire une carte par région. */
  const mentionCarte = [mention, zonageRegion ? (theme.signe || theme.id === 'nuages' || theme.id === 't' ? 'Par région : valeur du département du milieu' : 'Par région : valeur du département le plus marquant') : ''].filter(Boolean).join(' · ');
  // Cartes froid et gel en chiffres : les 3 températures les plus élevées passent en rouge.
  const codesRouges = useMemo(() => {
    if (!(theme.id.startsWith('risque-froid') || theme.id.startsWith('risque-gel')) || theme.texteValeur) return new Set<string>();
    return new Set([...dansZone].filter((p) => !p.neige).sort((a, b) => b.valeur - a.valeur || a.nom.localeCompare(b.nom, 'fr')).slice(0, 3).map((p) => p.code));
  }, [dansZone, theme.id, theme.texteValeur]);
  // Classement : stations jusqu'à l'altitude demandée (sinon les sommets écrasent le classement des températures).
  const triesClassement = useMemo(() => sousPlafondAltitude(tries, altitudeMaxTableau), [tries, altitudeMaxTableau]);
  const top = useMemo(() => triesClassement.filter((p) => !p.neige && !palierDe(theme.paliers, p.valeur).neutre).slice(0, NOMBRE_TOP), [triesClassement, theme.paliers]);

  /**
   * Zones et fourchettes : valeur la plus marquante de chaque département (la plus basse pour les minimales ; moyenne pour les
   * écarts et les nuages, comme la teinte habituelle), regroupées en zones. Températures : classes de 5°C ; autres cartes :
   * classes tirées des paliers du thème.
   */
  const valeursZones = useMemo(() => {
    const parDep = new Map<string, number[]>();
    for (const p of dansZone) {
      if (p.neige) continue;
      const liste = parDep.get(p.dep) ?? [];
      liste.push(p.valeur);
      parDep.set(p.dep, liste);
    }
    const enMoyenne = !zonesTemperature && (theme.signe || theme.id === 'nuages' || theme.id === 't');
    const valeurs: Record<string, number> = {};
    for (const [dep, v] of parDep) valeurs[dep] = enMoyenne ? moyenne(v) : theme.ordre === 'desc' ? Math.max(...v) : Math.min(...v);
    return valeurs;
  }, [dansZone, theme, zonesTemperature]);
  const zonesOrigine = useMemo(() => {
    if (!enZones || contoursDep.length === 0) return [];
    return calculerZones(contoursDep, valeursZones, theme.ordre, zonesTemperature ? undefined : reglesPaliers(theme, Object.values(valeursZones)));
  }, [enZones, contoursDep, valeursZones, theme, zonesTemperature]);
  const habillagePluie = useMemo(() => pluiePro ? habillerPluiePro(theme, zonesOrigine, valeursZones) : null, [pluiePro, theme, zonesOrigine, valeursZones]);
  const zonesTemp = habillagePluie?.zones ?? zonesOrigine;

  /**
   * Zones et fourchettes : contours des départements adoucis. Les limites de zones et les frontières entre départements perdent
   * leurs angles vifs ; la silhouette de la France (côtes, frontières) reste exacte (voir lissage-zones).
   */
  const arrondiZones = pluiePro ? 0 : affichage?.arrondiZones ?? ARRONDI_ZONES_DEFAUT;
  const departementsRendus = useMemo(() => {
    if (!enZones || arrondiZones <= 0 || contoursDep.length === 0) return departements;
    const zoneDe = new Map<string, string>();
    for (const z of zonesTemp) for (const dep of z.departements) zoneDe.set(dep, z.cle);
    const lisses = lisserContoursZones(contoursDep, (code) => (selection.has(code) ? zoneDe.get(code) ?? 'gris' : null), arrondiZones / vueCentree.echelle);
    return departements.map((c) => (lisses.has(c.code) ? { ...c, d: lisses.get(c.code)! } : c));
  }, [enZones, arrondiZones, zonesTemp, contoursDep, departements, selection, vueCentree.echelle]);

  /** Teinte des départements : valeur la plus marquante du département (moyenne pour les écarts et les nuages). */
  const remplissages = useMemo(() => {
    if (enZones) {
      // Départements sans donnée : gris ; les autres prennent la teinte unie de leur zone.
      const resultat: Record<string, string> = Object.fromEntries(codes.map((c) => [c, GRIS_HORS_ZONE]));
      for (const z of zonesTemp) for (const dep of z.departements) resultat[dep] = z.couleur;
      return resultat;
    }
    if (valeursDepartements) {
      return Object.fromEntries(Object.entries(valeursDepartements).map(([dep, v]) => [dep, palierDe(theme.paliers, v).fond]));
    }
    if (enDepartement || theme.sansTeinte) return undefined;
    if (pointsRegions) {
      return Object.fromEntries(codes.flatMap((dep) => {
        const p = pointsRegions.get(REGION_PAR_DEPARTEMENT[dep]);
        const palier = p && palierDe(p.neige ? PALIERS_NEIGE : theme.paliers, p.valeur);
        return palier && !(theme.neutresVisibles && palier.neutre) ? [[dep, palier.fond]] : [];
      }));
    }
    const parDep = new Map<string, number[]>();
    for (const p of dansZone) {
      // Palier neutre affiché (« 0 cm » en montagne) : pas de teinte pour autant.
      if (theme.neutresVisibles && palierDe(theme.paliers, p.valeur).neutre) continue;
      const liste = parDep.get(p.dep) ?? [];
      liste.push(p.valeur);
      parDep.set(p.dep, liste);
    }
    const enMoyenne = theme.signe || theme.id === 'nuages' || theme.id === 't';
    const resultat: Record<string, string> = {};
    for (const [dep, valeurs] of parDep) {
      const v = enMoyenne ? moyenne(valeurs) : theme.ordre === 'desc' ? Math.max(...valeurs) : Math.min(...valeurs);
      resultat[dep] = palierDe(theme.paliers, v).fond;
    }
    return resultat;
  }, [dansZone, enDepartement, theme, valeursDepartements, enZones, zonesTemp, codes, pointsRegions]);

  const cellules = useMemo(() => {
    if (!zonageFin || theme.sansTeinte) return undefined;
    return departements.flatMap((dep) => {
      const locaux = pointsCorriges.filter((p) => p.dep === dep.code && !p.neige && Number.isFinite(p.valeur) && valeurPlausible(theme, p.valeur));
      const centres = locaux.map((p) => versMonde(p.lat, p.lon));
      return cellulesProximite(centres, dep.boite).flatMap((poly, i) => poly.length ? [{
        code: locaux[i].code, dep: dep.code,
        d: poly.map((p, j) => `${j ? 'L' : 'M'}${p.x},${p.y}`).join(' ') + 'Z',
        couleur: palierDe(theme.paliers, locaux[i].valeur).fond,
      }] : []);
    });
  }, [zonageFin, theme, departements, pointsCorriges]);

  // Paliers de la légende : seulement ceux qui couvrent les valeurs de la carte (une échelle de 12 couleurs pour 3 utilisées encombre).
  const legende = useMemo(() => {
    const valeurs = cellules ? pointsCorriges.filter((p) => selection.has(p.dep) && Number.isFinite(p.valeur) && valeurPlausible(theme, p.valeur)) : pointsRegions ? [...pointsRegions.values()].filter((p) => !p.neige) : dansZone;
    if (valeurs.length === 0) return theme.paliers;
    const indices = valeurs.map((p) => theme.paliers.indexOf(palierDe(theme.paliers, p.valeur)));
    return theme.paliers.slice(Math.min(...indices), Math.max(...indices) + 1);
  }, [dansZone, theme, cellules, pointsCorriges, selection, pointsRegions]);

  // Carte mixte pluie + neige : les points de neige ont leur légende (cm) sous celle de la pluie.
  const legendeNeige = useMemo(() => {
    const valeurs = dansZone.filter((p) => p.neige).map((p) => p.valeur);
    if (valeurs.length === 0) return [];
    const indices = valeurs.map((v) => PALIERS_NEIGE.indexOf(palierDe(PALIERS_NEIGE, v)));
    return PALIERS_NEIGE.slice(Math.min(...indices), Math.max(...indices) + 1);
  }, [dansZone]);
  const uniteVisible = !theme.texteValeur && theme.unite && theme.unite !== '°' ? theme.unite : '';
  const uniteDe = (p: PointInfo) => (p.neige ? 'cm' : uniteVisible);
  // Encadrés : France → classement à droite (mer au large de l'Alsace et des Alpes) et légende en bas à gauche (golfe de Gascogne) ;
  // régions et départements → les deux dans la colonne de gauche laissée libre par le cadrage.

  const hauteurLegende = 30 + legende.length * 19 + (legendeNeige.length ? 30 + legendeNeige.length * 19 : 0) + (legendeAltitude ? 30 + 19 : 0);
  // Largeur du classement : rang + nom (17 caractères au plus) + département + valeur, en 13 px.
  const largeurTop0 = Math.max(
    LARGEUR_ENCADRE,
    // Nom en entier (jamais coupé), valeur en Impact 15 px et unité : marge pour que « 81 km/h » reste dans le cadre.
    ...top.map((p) => Math.round(40 + Math.min(32, p.nom.length) * 7.4 + texteInfo(theme, p.valeur).length * 10 + (uniteVisible ? 48 : 0)))
  );
  // Titre de l'encadré sur deux lignes s'il dépasse la largeur (≈ 9 px par lettre en 16 px condensé).
  const hauteurTop0 = top.length && !(theme.sansTop || sansTableau || enZones) ? 38 + top.length * 24 + (titreTop.length * 9 > largeurTop0 - 18 ? 18 : 0) : 0;
  // Agrandi (échelle du tableau) : l'encadré garde sa mise en page et est mis à l'échelle depuis son coin haut-gauche.
  const largeurTopVoulue = Math.round(largeurTop0 * echelleTop);
  const hauteurTopVoulue = Math.round(hauteurTop0 * echelleTop);
  // Sans logo, le titre prend le coin en haut à gauche (sinon : à droite en France, centré en région et en département).
  const titreAGauche = !logoUrl && !titreDroite;
  // Bandeau du titre : Impact 32 px (≈ 15,5 px par lettre) et sous-titre 19 px (≈ 10 px par lettre), plus les marges.
  const largeurTitre = Math.round(Math.max(titre.length * 15.5, sousTitreAffiche.length * 10) + 34);
  // Titre à droite et logo en haut à gauche : un titre plus large que la place libre (ex. « CUMULS DE PLUIE JUSQU'AU VENDREDI 13 NOVEMBRE À 13 H ») est réduit au lieu de passer sur le logo.
  const placeTitre = largeur - 28 - (29 + 240 + 14);
  const titreEchelle = logoUrl && ((enFrance && !titreAGauche) || titreDroite) ? Math.min(1, placeTitre / largeurTitre) : 1;
  const rectTitre: Rect = titreAGauche
    ? { x: MARGE_COLONNE, y: 6, w: largeurTitre, h: 76 }
    : titreDroite
      ? { x: largeur - 28 - largeurTitre, y: 6, w: largeurTitre, h: 76 }
    : enFrance
      ? { x: largeur - 28 - 430, y: 6, w: 430, h: 76 }
      : { x: largeur / 2 - 320, y: 6, w: 640, h: 76 };
  const rectTopVoulu: Rect = enFrance
    ? { x: largeur - MARGE_COLONNE - largeurTopVoulue, y: titreAGauche && rectTitre.x + rectTitre.w + 16 <= largeur - MARGE_COLONNE - largeurTopVoulue ? 24 : rectTitre.y + rectTitre.h + 14, w: largeurTopVoulue, h: hauteurTopVoulue }
    : { x: MARGE_COLONNE, y: logoUrl ? 21 + hauteurLogo + 14 : titreDroite ? 24 : rectTitre.y + rectTitre.h + 14, w: largeurTopVoulue, h: hauteurTopVoulue };
  // Seuils comptés (chaleur) : un encadré sous le classement, « N sur M ont atteint ou dépassé … ».
  const comptes = enZones ? [] : theme.seuils?.map((s) => ({ ...s, n: dansZone.filter((p) => p.valeur >= s.valeur).length })) ?? [];
  const hauteurSeuils = comptes.length ? 30 + comptes.length * 36 : 0;
  const largeurSeuils = 250;
  // Légende ajustée à son plus long libellé (pastille de couleur + texte en 13 px).
  const largeurLegende = Math.max(118, Math.round(48 + Math.max(...legende.map((x) => x.libelle.length), legendeAltitude.length) * 6.7));
  const rectLegende: Rect = { x: MARGE_COLONNE, y: hauteurCarte - 44 - hauteurLegende, w: largeurLegende, h: hauteurLegende };
  // France : le classement ne cache jamais la carte. Elle glisse d'abord vers la gauche (jusqu'au bord, sans toucher la légende) ;
  // si la place manque encore, le tableau est un peu réduit.
  const { decalageCarte, reductionTop } = (() => {
    const aucun = { decalageCarte: 0, reductionTop: 1 };
    if (!enFrance || enZones || (!hauteurTopVoulue && !hauteurSeuils)) return aucun;
    const boites = contoursDep.filter((c) => selection.has(c.code)).map(({ boite: b }) => ({
      gauche: b.minX * vueCentree.echelle + vueCentree.tx,
      droite: b.maxX * vueCentree.echelle + vueCentree.tx,
      haut: b.minY * vueCentree.echelle + vueCentree.ty,
      bas: b.maxY * vueCentree.echelle + vueCentree.ty,
    }));
    if (!boites.length) return aucun;
    const bordDroit = (haut: number, bas: number) => Math.max(-Infinity, ...boites.filter((b) => b.bas > haut - 6 && b.haut < bas + 6).map((b) => b.droite));
    const basTop = rectTopVoulu.y + hauteurTopVoulue;
    const terreTop = hauteurTopVoulue ? bordDroit(rectTopVoulu.y, basTop) : -Infinity;
    const terreSeuils = hauteurSeuils ? bordDroit(basTop, basTop + 10 + hauteurSeuils) : -Infinity;
    const voulu = Math.max(0, terreTop + 12 - rectTopVoulu.x, terreSeuils + 12 - (largeur - MARGE_COLONNE - largeurSeuils));
    const possible = Math.max(0, Math.min(
      ...boites.map((b) => b.gauche - 12),
      ...(sansLegende ? [] : boites.filter((b) => b.bas > rectLegende.y - 6).map((b) => b.gauche - rectLegende.x - rectLegende.w - 10))
    ));
    const glisse = Math.round(Math.min(voulu, possible));
    const place = largeur - MARGE_COLONNE - (terreTop - glisse + 12);
    return { decalageCarte: glisse, reductionTop: hauteurTopVoulue ? Math.max(0.35, Math.min(1, place / largeurTopVoulue)) : 1 };
  })();
  const vue = useMemo(() => (decalageCarte ? { ...vueCentree, tx: vueCentree.tx - decalageCarte } : vueCentree), [vueCentree, decalageCarte]);
  const echelleTopFinale = echelleTop * reductionTop;
  const largeurTop = Math.round(largeurTop0 * echelleTopFinale);
  const hauteurTop = Math.round(hauteurTop0 * echelleTopFinale);
  const rectTop: Rect = { ...rectTopVoulu, x: enFrance ? largeur - MARGE_COLONNE - largeurTop : rectTopVoulu.x, w: largeurTop, h: hauteurTop };
  const rectSeuils: Rect = enFrance
    ? { x: largeur - MARGE_COLONNE - largeurSeuils, y: rectTop.y + (hauteurTop ? hauteurTop + 10 : 0), w: largeurSeuils, h: hauteurSeuils }
    : { x: MARGE_COLONNE, y: rectTop.y + (hauteurTop ? hauteurTop + 10 : 0), w: largeurSeuils, h: hauteurSeuils };

  // Texte IA (à la demande) : posé en bas, à droite de la légende.
  const nomZone = enFrance ? 'France métropolitaine' : enDepartement ? `${DEPARTEMENTS_FR[zone.slice(4)]} (${zone.slice(4)})` : zone.startsWith('gz:') ? grandeZone(zone.slice(3))?.nom ?? zone.slice(3) : zone.slice(4);
  const xTexte = rectLegende.x + rectLegende.w + 16;
  const texteIA = useTexteIA(
    () =>
      tries.length === 0
        ? null
        : {
            type: contexte,
            titre,
            periode: sousTitreAffiche,
            zone: nomZone,
            source: contexte,
            rubriques: [
              {
                nom: theme.court,
                unite: theme.texteValeur ? 'niveau de 0 à 4 (1 faible, 2 modéré, 3 fort, 4 sévère)' : theme.unite === '°' ? '°C' : theme.unite,
                sens: theme.ordre === 'desc' ? 'plus hautes' : 'plus basses',
                classement: triesClassement.slice(0, 6).map((p) => ({ lieu: p.nom, departement: theme.maille ? undefined : p.dep, valeur: p.valeur })),
                stats: statsDe(triesClassement.map((p) => p.valeur)),
              },
              // L'autre bout du classement (le plus frais, le plus sec…) ; sans intérêt pour une carte de niveaux (orages).
              ...(theme.texteValeur ? [] : [{
                nom: `${theme.court} (autre extrémité)`,
                unite: theme.unite === '°' ? '°C' : theme.unite,
                sens: (theme.ordre === 'desc' ? 'plus basses' : 'plus hautes') as 'plus basses' | 'plus hautes',
                classement: triesClassement.slice(-3).reverse().map((p) => ({ lieu: p.nom, departement: theme.maille ? undefined : p.dep, valeur: p.valeur })),
              }]),
            ],
          },
    { x: xTexte, largeur: largeur - xTexte - MARGE_COLONNE }
  );
  const cleTexte = texteIA.rect ? `${texteIA.rect.y}|${texteIA.rect.h}` : '';

  // « Toutes les stations » : pastilles plus petites pour en placer le plus possible.
  const taille = Math.round((theme.toutes ? (enFrance ? 10 : 13) : enFrance ? 16 : enDepartement ? 19 : 17) * echelleValeurs * 10) / 10;
  // partValeurs = 0 : aucune valeur sur la carte.
  const plafond = partValeurs === 0 ? 0 : Math.max(4, Math.round((theme.toutes ? 500 : PLAFOND[zone.startsWith('gz:') ? 'france' : niveau] * zonesParDepartement) * partValeurs));
  const parDepartementMax = theme.toutes ? Infinity : PAR_DEPARTEMENT[niveau] * zonesParDepartement;
  const avecFleche = (p: PointInfo) => p.direction != null && Number.isFinite(p.direction);

  const places = useMemo(() => {
    if (contoursDep.length === 0 || plafond === 0 || enZones) return [];
    // Températures relevées (stations) : la station de la grande ville du département d'abord (Paris-Montsouris, Lyon-Bron,
    // Perpignan…), placée en priorité ; sinon la plus marquante. Le classement garde, lui, les vrais extrêmes.
    // Prévisions d'un département : ses grandes villes d'abord (Lille, Dunkerque, Valenciennes…), de la plus peuplée à la moins peuplée.
    const rangs = new Map(enDepartement && !theme.toutes ? tries.map((p) => [p.code, rangGrandeVille(p.nom, p.dep)] as const).filter(([, r]) => r < Infinity) : []);
    const codesRanges = [...rangs].sort((a, b) => a[1] - b[1]).slice(0, plafond).map(([code]) => code);
    const grandesVilles = new Set(
      codesRanges.length ? codesRanges :
      theme.unite === '°' && !theme.signe ? tries.filter((p) => p.alt !== undefined && estStationGrandeVille(p.nom, p.dep)).map((p) => p.code) : []
    );
    const ordre = grandesVilles.size ? [...tries].sort((a, b) => Number(grandesVilles.has(b.code)) - Number(grandesVilles.has(a.code))) : tries;
    // Candidats : les plus marquants de chaque département (un seul en vue France), et les extrêmes de la zone.
    const parDep = new Map<string, number>();
    const representants = pointsRegions && new Set(pointsRegions.values());
    const candidats = ordre.filter((p) => {
      if (representants && !representants.has(p)) return false;
      if (palierDe(p.neige ? PALIERS_NEIGE : theme.paliers, p.valeur).neutre && !theme.neutresVisibles) return false;
      const n = parDep.get(p.dep) ?? 0;
      parDep.set(p.dep, n + 1);
      return n < parDepartementMax;
    });
    // Valeurs marquantes : jamais écartées et placées avant les autres. Les 5 du classement ; sur les cartes de toutes les stations
    // (minimales, maximales, pluie, rafales…), les valeurs extrêmes de la zone (les plus froides, les plus fortes…), sinon elles
    // se perdaient derrière les grandes villes et les stations bien réparties sur la carte.
    const marquantes = representants ? candidats : theme.toutes ? extremesToutes(theme, triesClassement, partValeurs) : top;
    for (const p of marquantes) if (!candidats.includes(p)) candidats.push(p);
    const ecran = candidats.map((p) => ({ p, ...versEcran(versMonde(p.lat, p.lon), vue) })).filter((e) => e.x > 0 && e.x < largeur && e.y > 0 && e.y < hauteurCarte);
    const codesTop = new Set(marquantes.map((p) => p.code));
    // Toutes les stations : les 5 plus extrêmes sont garanties (et peuvent s'écarter davantage pour trouver une place) ; les
    // suivantes passent avant toutes les autres et hors densité, mais restent près de leur station : si la place manque, c'est
    // qu'une valeur plus extrême de la même zone est déjà affichée à côté (Haguenau à -5 ° partait à 130 km de la Moselle à -5,4 °).
    // Vue département : toutes les stations sont garanties, quitte à s'écarter un peu de leur station (serrées autour de Perpignan,
    // El Vernet, Cabestany, Canet ou Torreilles se masquaient l'une l'autre ; peu de pastilles, pas de dérive à 130 km).
    const garanties = theme.toutes
      ? new Set([...marquantes.slice(0, NOMBRE_TOP).map((p) => p.code), ...(enDepartement ? ecran.map((e) => e.p.code) : [])])
      : codesTop;
    // Puis répartis sur la zone : les N premiers sont toujours bien espacés. Toutes les stations : les grandes villes comblent
    // d'abord les vides laissés par les extrêmes, puis les autres stations ceux des grandes villes.
    const auPlan = (e: { p: PointInfo; x: number; y: number }) => ({ code: e.p.code, x: e.x, y: e.y });
    let ordreReparti: string[];
    if (theme.toutes) {
      const extremes = ecran.filter((e) => codesTop.has(e.p.code)).map(auPlan);
      const villes = ecran.filter((e) => !codesTop.has(e.p.code) && grandesVilles.has(e.p.code)).map(auPlan);
      const autres = ecran.filter((e) => !codesTop.has(e.p.code) && !grandesVilles.has(e.p.code)).map(auPlan);
      ordreReparti = [...ordreRepartition(villes, extremes), ...ordreRepartition(autres, [...extremes, ...villes])];
    } else if (codesRanges.length) {
      const villes = ecran.filter((e) => grandesVilles.has(e.p.code)).map(auPlan);
      ordreReparti = [...codesRanges, ...ordreRepartition(ecran.filter((e) => !grandesVilles.has(e.p.code)).map(auPlan), villes)];
    } else ordreReparti = ordreRepartition(ecran.map(auPlan));
    const rang = new Map(ordreReparti.map((code, i) => [code, i]));
    // Les marquantes d'abord, de la plus extrême à la moins extrême : en cas de voisines serrées (Moselle…), les plus froides gardent leur place.
    const rangMarquante = new Map(marquantes.map((p, i) => [p.code, i]));
    const triees = ecran.sort(
      (a, b) =>
        (codesRanges.length ? Number(grandesVilles.has(b.p.code)) - Number(grandesVilles.has(a.p.code)) || (grandesVilles.has(a.p.code) ? rang.get(a.p.code)! - rang.get(b.p.code)! : 0) : 0) ||
        (rangMarquante.get(a.p.code) ?? 1e9) - (rangMarquante.get(b.p.code) ?? 1e9) ||
        Number(grandesVilles.has(b.p.code)) - Number(grandesVilles.has(a.p.code)) ||
        (rang.get(a.p.code) ?? 0) - (rang.get(b.p.code) ?? 0)
    );
    // Les prioritaires (marquantes, grandes villes) sont toutes gardées ; la coupe à `plafond * 2` ne porte que sur les autres.
    // Toutes les stations : seules les valeurs garanties sont prioritaires. Les grandes villes passent après les extrêmes, mais comptent
    // dans la densité et restent près de leur station (prioritaires, une centaine de pastilles s'écartaient jusqu'à 130 km).
    const prioritaire = (e: { p: PointInfo }) => garanties.has(e.p.code) || (!theme.toutes && grandesVilles.has(e.p.code));
    const elements = [...triees.filter(prioritaire), ...triees.filter((e) => !prioritaire(e)).slice(0, theme.toutes ? Infinity : plafond * 2)]
      .map((e) => {
        const texte = texteInfo(theme, e.p.valeur);
        const largeurBulle = (texte.length * 0.56 + (uniteDe(e.p) ? uniteDe(e.p).length * 0.42 + 0.25 : 0) + 0.95 + (avecFleche(e.p) ? 1.05 : 0)) * taille;
        const hauteurBulle = 1.45 * taille;
        const largeurNom = avecNoms ? e.p.nom.length * 0.33 * echNoms * taille + 6 : 0;
        const avecPicto = !!pictos?.[e.p.code];
        // Flèches : de l'air autour de chaque étiquette pour que les valeurs d'une même zone (Corse…) s'éclatent.
        const air = avecReperes ? 0.7 * taille : 0;
        const demi = Math.max(largeurBulle, largeurNom, avecPicto ? TAILLE_PICTO * taille : 0) / 2 + air;
        // Vue département : une station de quartier (El Vernet) pose sa pastille pile sur le centre de sa ville, placée la première ;
        // les stations voisines (Perpignan - Rivesaltes, Cabestany) se rangent autour.
        const ancre = enDepartement ? ANCRES_VILLE.find((a) => a.nom.test(e.p.nom)) : undefined;
        const centre = ancre ? versEcran(versMonde(ancre.lat, ancre.lon), vue) : e;
        return {
          code: e.p.code,
          x: centre.x,
          // Flèches : la pastille est posée au-dessus de sa station, que la flèche désigne.
          y: centre.y - (avecReperes ? 3.4 * taille : 0),
          gauche: demi,
          droite: demi,
          haut: hauteurBulle / 2 + (avecPicto ? TAILLE_PICTO * taille : 0) + air * 0.6,
          bas: hauteurBulle / 2 + (avecNoms ? 0.85 * echNoms * taille : 0) + air * 0.6,
          priorite: ancre ? -1 : prioritaire(e) ? 0 : 1,
        };
      });
    const obstacles: Rect[] = [
      rectTitre,
      { x: largeur / 2 - 150, y: hauteurCarte - 36, w: 300, h: 36 },
      ...(affichage?.dateElaboration ? [{ x: largeur - 330, y: hauteurCarte - 34, w: 320, h: 34 }] : []),
      rectLegende,
      ...(hauteurTop ? [rectTop] : []),
      ...(hauteurSeuils ? [rectSeuils] : []),
      ...(logoUrl ? [{ x: 29, y: 21, w: 240, h: hauteurLogo }] : []),
      ...(texteIA.rect ? [texteIA.rect] : []),
    ];
    // Toutes les stations : une pastille peut s'écarter un peu plus de sa station pour trouver une place libre.
    // Valeurs en mer : par défaut, une pastille ne se pose jamais sur la mer (son centre doit être sur un département).
    let surTerre: ((e: unknown, x: number, y: number) => boolean) | undefined;
    const ctx = !valeursEnMer && typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
    if (ctx) {
      const chemins = contoursDep.map((c) => new Path2D(c.d));
      const surLaTerre = (x: number, y: number) => chemins.some((ch) => ctx.isPointInPath(ch, (x - vue.tx) / vue.echelle, (y - vue.ty) / vue.echelle));
      // Vue département : une station du littoral (mer à moins de 2 pastilles, 100 m d'altitude au plus) peut poser sa pastille sur la mer, ce qui laisse
      // la place aux stations de l'intérieur (Canet part en mer, Cabestany et Perpignan restent près de leur station).
      const rayonCote = 2 * taille;
      const parAltitude = new Map(ecran.map((e) => [e.p.code, e.p.alt ?? 0]));
      const cotieres = new Set<string>();
      if (enDepartement) {
        for (const e of elements) {
          // Altitude basse : une station de montagne près de la frontière (Espagne, hors des contours) n'est pas « en bord de mer ».
          if ((parAltitude.get(e.code) ?? 0) > 100) continue;
          const versMer = Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]).filter(([cx, cy]) => !surLaTerre(e.x + cx * rayonCote, e.y + cy * rayonCote));
          if (!versMer.length) continue;
          cotieres.add(e.code);
          // La pastille part un peu vers la mer (Canet), ce qui laisse la place à Cabestany et Perpignan près de leur station.
          const mx = versMer.reduce((a, [cx]) => a + cx, 0);
          const my = versMer.reduce((a, [, cy]) => a + cy, 0);
          const n = Math.hypot(mx, my);
          if (n > 0.01) {
            e.x += (mx / n) * (e.gauche + 0.3 * taille);
            e.y += (my / n) * (e.haut * 0.5);
          }
        }
      }
      surTerre = (e, x, y) => cotieres.has((e as { code: string }).code) || surLaTerre(x, y);
    }
    const positions = placerSansChevauchement(elements, obstacles, { largeur, hauteur: hauteurCarte }, taille * (avecReperes ? 7 : theme.toutes ? 1.6 : 0.9), surTerre, avecReperes);
    const parCode = new Map(ecran.map((e) => [e.p.code, e.p]));
    const origine = new Map(ecran.map((e) => [e.p.code, { ox: e.x, oy: e.y }]));
    let placees = elements.filter((e) => positions.has(e.code));
    if (sansDoublons) {
      const gardees: { texte: string; x: number; y: number }[] = [];
      placees = placees.filter((e) => {
        const texte = texteInfo(theme, parCode.get(e.code)!.valeur);
        const { x, y } = positions.get(e.code)!;
        if (gardees.some((g) => g.texte === texte && Math.hypot(g.x - x, g.y - y) < 4.5 * taille)) return false;
        gardees.push({ texte, x, y });
        return true;
      });
    }
    // Densité, toutes les stations : part de ce qui tient sur la carte (un nombre fixe de 500 ne coupait jamais rien), extrêmes
    // compris. Les premières placées sont gardées (extrêmes, grandes villes, puis les autres dans leur ordre de répartition) : le
    // placement se faisant dans cet ordre, chacune garde exactement la place qu'elle aurait seule avec celles d'avant.
    const horsDensite = (e: { code: string; priorite: number }) => e.priorite <= 0 || codesTop.has(e.code);
    let restantes = theme.toutes ? Math.round(placees.length * Math.min(1, partValeurs)) - placees.filter(horsDensite).length : plafond - placees.filter((e) => codesRanges.includes(e.code)).length;
    return placees
      .filter((e) => horsDensite(e) || restantes-- > 0)
      .map((e) => ({ p: parCode.get(e.code)!, ...positions.get(e.code)!, ...origine.get(e.code)! }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tries, top, triesClassement, vue, contoursDep.length, theme, niveau, largeur, taille, hauteurTop, hauteurLegende, logoUrl, hauteurLogo, enDepartement, enFrance, avecNoms, avecReperes, echNoms, cleTexte, largeurTitre, hauteurSeuils, plafond, parDepartementMax, pictos, enZones, valeursEnMer, partValeurs, sansDoublons, pointsRegions]);

  // Zones et fourchettes : une étiquette par zone (fourchette, avec un petit picto sur les grandes zones) et une par valeur
  // locale, posées au centre de leur zone puis écartées au besoin pour ne pas se chevaucher.
  // Titre en haut à gauche (gras) et sous-titre : réduits s'ils empiètent sur le logo, en haut à droite.
  const placeTitreZones = largeur - 14 - 24 - (logoUrl ? 240 + 24 : 0);
  const tailleTitreZones = Math.max(22, Math.min(40, placeTitreZones / (Math.max(1, titre.length) * 0.575)));
  const tailleSousTitreZones = Math.max(14, Math.min(23, placeTitreZones / (Math.max(1, sousTitreAffiche.length) * 0.54)));
  const rectTitreZones: Rect = {
    x: 14,
    y: 10,
    w: Math.round(Math.max(titre.length * 0.575 * tailleTitreZones, sousTitreAffiche.length * 0.54 * tailleSousTitreZones) + 24),
    h: pluiePro ? 138 : Math.round(tailleTitreZones * 1.1 + tailleSousTitreZones * 1.1 + 18),
  };
  // Grand picto à gauche : le thermomètre (étroit et haut), les autres en carré.
  const rectThermometre: Rect =
    picto === 'thermometre'
      ? { x: enFrance ? 40 : MARGE_COLONNE + 40, y: enFrance ? 250 : 300, w: 92, h: 230 }
      : { x: enFrance ? 22 : MARGE_COLONNE + 22, y: enFrance ? 300 : 340, w: 128, h: 128 };
  const etiquettesZones = useMemo(() => {
    if (!enZones) return [];
    // Hors températures : 3 valeurs locales au plus (les plus détachées de leur zone), pour ne pas encombrer la carte.
    const locauxRetenus = new Set(
      zonesTemp
        .filter((z) => z.local)
        .map((z) => ({ cle: z.cle, ecart: Math.abs(z.local!.valeur - (theme.ordre === 'asc' ? z.min : z.max)) / Math.max(1, Math.abs(theme.ordre === 'asc' ? z.min : z.max)) }))
        .sort((a, b) => b.ecart - a.ecart)
        .slice(0, zonesTemperature || pluiePro ? Infinity : 3)
        .map((x) => x.cle)
    );
    const elements = zonesTemp.flatMap((z) => {
      const grande = !z.petite;
      const fs = pluiePro ? 23 : grande ? 21 : 16;
      const texte = pluiePro ? plagePluie(z.min, z.max) : zonesTemperature ? texteFourchette(z.min, z.max) : texteFourchetteTheme(theme, z.min, z.max);
      const largeurPilule = texte.length * 0.6 * fs + 1.1 * fs;
      const thermo = pluiePro ? 24 : grande ? 1.9 * fs : 0;
      const centre = versEcran(z.centre, vue);
      const fourchette = { code: z.cle, texte, fs, thermo, couleur: z.couleurEtiquette, local: false, x: centre.x, y: centre.y, l: largeurPilule + (thermo ? largeurPicto(picto, thermo) + 4 : 0), h: pluiePro ? 42 : Math.max(1.5 * fs, thermo), priorite: grande ? 0 : 1 };
      if (!z.local || !locauxRetenus.has(z.cle)) return [fourchette];
      const c = versEcran(z.local.centre, vue);
      const t = pluiePro ? `loc. ${plagePluie(z.local.valeur, z.local.valeur)}` : zonesTemperature ? texteLocal(z.local.valeur) : texteLocalTheme(theme, z.local.valeur);
      const fsLocal = pluiePro ? 23 : 14;
      return [fourchette, { code: `loc-${z.local.departement}`, texte: t, fs: fsLocal, thermo: 0, couleur: z.couleurEtiquette, local: true, x: c.x, y: c.y, l: t.length * 0.6 * fsLocal + 25, h: pluiePro ? 42 : 21, priorite: 1 }];
    });
    const obstacles: Rect[] = [
      rectTitreZones,
      ...(pluiePro ? [{ x: 14, y: 310, w: 185, h: 280 }, { x: 0, y: hauteurCarte - 60, w: largeur, h: 60 }] : [rectThermometre]),
      { x: largeur / 2 - 150, y: hauteurCarte - 36, w: 300, h: 36 },
      ...(affichage?.dateElaboration ? [{ x: largeur - 330, y: hauteurCarte - 34, w: 320, h: 34 }] : []),
      ...(logoUrl ? [{ x: largeur - 24 - 240, y: 21, w: 240, h: hauteurLogo }] : []),
      ...(texteIA.rect ? [texteIA.rect] : []),
    ];
    // Un cartouche de pluie reste dans sa zone : aucune étiquette déplacée vers une zone voisine ou en mer.
    const ctx = pluiePro && typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
    const chemins = new Map<string, Path2D[]>();
    if (ctx) for (const z of zonesTemp) {
      chemins.set(z.cle, contoursDep.filter((d) => z.departements.includes(d.code)).map((d) => new Path2D(d.d)));
      if (z.local) chemins.set(`loc-${z.local.departement}`, contoursDep.filter((d) => d.code === z.local!.departement).map((d) => new Path2D(d.d)));
    }
    const positions = placerSansChevauchement(
      elements.map((e) => ({ code: e.code, x: e.x, y: e.y, gauche: e.l / 2, droite: e.l / 2, haut: e.h / 2, bas: e.h / 2, priorite: e.priorite })),
      obstacles,
      { largeur, hauteur: hauteurCarte },
      70,
      ctx ? (e, x, y) => (chemins.get(e.code) ?? []).some((ch) => ctx.isPointInPath(ch, (x - vue.tx) / vue.echelle, (y - vue.ty) / vue.echelle)) : undefined
    );
    // Une zone garde toujours son étiquette : sans place libre, elle reste au centre de la zone.
    return elements.map((e) => ({ ...e, ...(positions.get(e.code) ?? {}) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enZones, zonesTemp, vue, largeur, logoUrl, hauteurLogo, affichage?.dateElaboration, cleTexte, rectTitreZones.w, rectTitreZones.h, enFrance, theme, zonesTemperature, picto, pluiePro, contoursDep]);

  async function exporter() {
    if (!carteRef.current) return;
    setErreurExport(null);
    // Les champs de saisie ne sont pas exportés : la carte repasse en affichage le temps de la capture.
    const enEdition = edition;
    if (enEdition) flushSync(() => setEdition(false));
    setEnExport(true);
    try {
      if (pluiePro) await Promise.all([500, 600, 700, 800].map((poids) => document.fonts.load(`${poids} 24px "Montserrat Meteo"`)));
      await formatExport.exporter(carteRef.current, `${prefixeFichier}-${normaliser(theme.court).replace(/ /g, '-')}`, largeur, hauteurCarte);
    } catch (e) {
      console.error('Export de la carte info', e);
      setErreurExport("L'export a échoué (fond de carte injoignable ?). Réessayez dans un instant.");
    } finally {
      setEnExport(false);
      if (enEdition) setEdition(true);
    }
  }

  if (dansZone.length === 0) {
    // Des relevés existent, mais tous sous le seuil d'affichage (« à partir de 10 mm » un jour sec) : on le dit, plutôt que « pas de donnée ».
    const sousSeuil = seuil ? pointsCorriges.filter((p) => selection.has(p.dep) && Number.isFinite(p.valeur) && valeurPlausible(theme, p.valeur) && !p.neige) : [];
    const maxi = sousSeuil.length ? Math.max(...sousSeuil.map((p) => p.valeur)) : null;
    const toutSousSeuil = maxi != null && maxi < seuil;
    return (
      <div className="min-w-0" ref={colonneRef}>
        <p className="mb-2 text-base font-bold">{theme.court}</p>
        <div className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
          {toutSousSeuil ? (
            <>
              <p>
                Aucune station n&apos;a relevé {seuil.toLocaleString('fr-FR')} {theme.unite} ou plus sur la zone choisie (maximum : {maxi.toLocaleString('fr-FR', { maximumFractionDigits: theme.decimales ?? 1 })} {theme.unite}). Les relevés
                existent : baissez le seuil « afficher à partir de » pour les voir.
              </p>
              {surAfficherTout && (
                <button type="button" onClick={surAfficherTout} className="mt-3 rounded-lg border border-border bg-bg px-3 py-1.5 font-semibold text-text">
                  Afficher toutes les valeurs
                </button>
              )}
            </>
          ) : (
            <p>
              Pas de donnée pour cette carte sur la zone et la période choisies (par exemple les minimales d&apos;aujourd&apos;hui, déjà passées au moment du
              calcul du modèle, ou une donnée que ce modèle ne fournit pas).
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0" ref={colonneRef}>
      <div className="mb-2 flex flex-col gap-2">
        <p className="text-base font-bold">{theme.court}</p>
        <div className="flex flex-wrap gap-2 [&_button]:whitespace-nowrap">
          {caseNom}
          {texteIA.bouton}
          <TexteSurCarte cible={carteRef} donnees={texteIA.construire} redacteur={listeReleves ? () => texteReleves(triesClassement.filter((p) => !p.neige), theme.unite, theme.decimales, theme.signe, avecDep) : undefined} enLigne emplacement={emplacementTexte} />
          {listeReleves && (
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={avecDep} onChange={(e) => changerAvecDep(e.target.checked)} />
              Département entre parenthèses
            </label>
          )}
          <button
            type="button"
            aria-pressed={edition}
            onClick={() => setEdition((e) => !e)}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${edition ? 'border-primary bg-primary text-white' : 'border-border'}`}
          >
            {edition ? 'Terminer' : 'Modifier'}
          </button>
          {nbDeplaces > 0 && (
            <button
              type="button"
              onClick={() => {
                setValeursDeplacees({});
                setPictosDeplaces({});
              }}
              className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium"
            >
              Remettre à leur place ({nbDeplaces})
            </button>
          )}
          <button type="button" onClick={exporter} disabled={enExport || contoursDep.length === 0} className="rounded-lg border border-red-600 bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
            {enExport ? 'Export…' : 'Exporter en JPG'}
          </button>
        </div>
        <p className="text-xs text-muted">Glissez une valeur pour la déplacer ; « Modifier » pour corriger ou retirer des valeurs.</p>
      </div>
      {formatExport.selecteur}
      <div ref={emplacementTexte} />
      {erreurExport && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {erreurExport}
        </p>
      )}
      {edition && (
        <div className="mb-2 grid gap-2 rounded-lg border border-border bg-surface p-3 text-sm sm:grid-cols-3">
          <label className="flex flex-col gap-1 font-medium">
            Titre
            <input value={titre} onChange={(e) => setTitreSaisi(e.target.value.toUpperCase())} className="rounded-md border border-border bg-bg p-1.5 font-normal" />
          </label>
          <label className="flex flex-col gap-1 font-medium">
            Sous-titre
            <input value={sousTitreAffiche} onChange={(e) => setSousTitreSaisi(e.target.value.toUpperCase())} className="rounded-md border border-border bg-bg p-1.5 font-normal" />
          </label>
          {!(theme.sansTop || sansTableau) && (
            <label className="flex flex-col gap-1 font-medium">
              Titre du classement
              <input value={titreTop} onChange={(e) => setTitreTopSaisi(e.target.value)} className="rounded-md border border-border bg-bg p-1.5 font-normal" />
            </label>
          )}
          <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
            <p className="flex-1 text-xs text-muted">
              Cliquez sur une valeur de la carte pour la corriger (Entrée pour valider, Échap pour annuler) ; la croix rouge la retire. Le classement, les
              couleurs et la légende suivent.
            </p>
            <button type="button" onClick={retablir} disabled={!modifiee} className="rounded-lg border border-border px-3 py-1.5 font-medium disabled:opacity-50">
              Rétablir les valeurs
            </button>
          </div>
        </div>
      )}
      {formatExport.apercu(
<CarteRendu
        carteRef={carteRef}
        facteur={facteur}
        largeur={largeur}
        hauteur={hauteurCarte}
        fleuves={enZones ? null : fleuves}
        // Comme la carte météo : les quatre grands fleuves en France et en région, fleuves et rivières principales en département.
        densiteFleuves={affichage?.fleuves && affichage.fleuves !== 'aucun' ? affichage.fleuves : zone.startsWith('dep:') ? 'moyen' : 'faible'}
        opaciteFleuves={(affichage?.opaciteFleuves ?? 100) / 100}
        afficherRelief={affichage?.relief ?? true}
        reliefVisible={(affichage?.reliefPourcent ?? 22) / 100}
        reliefAccentue={!!affichage?.reliefAccentue}
        fond={affichage?.fond ?? undefined}
        styleFond={enZones ? 'epure' : styleFond}
        couleurTerritoire={enZones ? null : affichage?.couleurFrance ?? null}
        sansBandes={sansBandes}
        theme={enZones ? null : affichage?.theme ?? null}
        vue={vue}
        departements={departementsRendus}
        regions={pluiePro ? null : regionsAffichees}
        selection={selection}
        marqueurs={[]}
        echelleMarqueurs={1}
        afficherNoms={false}
        titre={titre}
        sousTitre={sousTitreAffiche}
        logoUrl={logoUrl}
        logoFondBlanc={logo?.fondBlanc !== false}
        hauteurLogo={hauteurLogo || undefined}
        logoDroite={enZones ? largeur - 24 : null}
        sansTitre={enZones}
        pied={pluiePro ? '' : 'www.alertes-meteo.com'}
        titreADroite={(enFrance && !titreAGauche) || titreDroite}
        titreEchelle={titreEchelle}
        titreGauche={titreAGauche ? MARGE_COLONNE : undefined}
        moyennes={[]}
        paletteOuvertePour={null}
        pictosSelectionnes={AUCUN}
        onBasculerPalette={NOP}
        onModifier={NOP}
        remplissages={cellules ? undefined : remplissages}
        cellules={cellules}
      >
        {affichage?.dateElaboration && !pluiePro && (
          <div style={{ position: 'absolute', right: 14, bottom: 10, zIndex: 6, color: '#fff', fontFamily: 'Arial, Helvetica, sans-serif', fontSize: 14, fontWeight: 700, textShadow: '0 1px 3px rgba(0,0,0,0.9), 0 0 4px rgba(0,0,0,0.7)' }}>
            Carte élaborée le : {dateElaboree}
          </div>
        )}
        {avecReperes && (
          <svg className="pointer-events-none absolute left-0 top-0" style={{ zIndex: 3 }} width={largeur} height={hauteurCarte} aria-hidden>
            <defs>
              <marker id="cinfo-pointe" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                <path d="M0 1 L10 5 L0 9 z" fill="#fff" stroke="#000" strokeWidth="1.2" />
              </marker>
            </defs>
            {places.map(({ p, x, y, ox, oy }) => {
              // Le trait part du bord de l'étiquette (pastille + nom) le plus proche de la station, et se voit toujours.
              const cx = x;
              const cy = y + 0.425 * echNoms * taille;
              const dx = ox - cx;
              const dy = oy - cy;
              const demiL = 2.2 * taille;
              const demiH = (0.725 + 0.425 * echNoms) * taille;
              const k = Math.min(demiL / (Math.abs(dx) || 1e-6), demiH / (Math.abs(dy) || 1e-6));
              const dehors = k < 1;
              const sx = cx + dx * k;
              const sy = cy + dy * k;
              const decale = dehors;
              return (
                <g key={p.code}>
                  {decale && <line x1={sx} y1={sy} x2={ox} y2={oy} stroke="#000" strokeWidth={Math.max(3.6, taille * 0.17)} strokeOpacity={0.65} strokeLinecap="round" />}
                  {decale && <line x1={sx} y1={sy} x2={ox} y2={oy} stroke="#fff" strokeWidth={Math.max(1.8, taille * 0.075)} strokeLinecap="round" />}
                  <circle cx={ox} cy={oy} r={Math.max(2.5, taille * 0.11)} fill="#fff" stroke="#000" strokeWidth="1" />
                </g>
              );
            })}
          </svg>
        )}
        {places.map(({ p, x, y }) => {
          const palier = palierDe(p.neige ? PALIERS_NEIGE : theme.paliers, p.valeur);
          const fichierPicto = pictos?.[p.code] ? cheminPictoImage(pictos[p.code]) : undefined;
          return (
            <div key={p.code} className="cinfo-point" style={{ left: x, top: y - 0.725 * taille - (fichierPicto ? TAILLE_PICTO * taille : 0), fontSize: taille, ['--pv-fam' as string]: FAMILLES_VALEURS[policeV].fam, ['--pv-poids' as string]: FAMILLES_VALEURS[policeV].poids, ['--nom-t' as string]: echNoms } as CSSProperties} title={`${p.nom} : ${texteInfo(theme, p.valeur)}${uniteDe(p).startsWith("°") ? "" : " "}${uniteDe(p)}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {fichierPicto && <img src={fichierPicto} alt="" draggable={false} crossOrigin="anonymous" onPointerDown={(e) => debutPicto(e, p.code)} title={onPictoClick ? 'Cliquer pour changer le picto, glisser pour le déplacer' : undefined} style={{ cursor: 'grab', touchAction: 'none', transform: decalagesPictos?.[p.code] ? `translate(${decalagesPictos[p.code][0]}px, ${decalagesPictos[p.code][1]}px)` : undefined, width: `${TAILLE_PICTO}em`, height: `${TAILLE_PICTO}em`, marginBottom: '-0.15em', filter: 'drop-shadow(0 0.04em 0.12em rgba(0,0,0,0.55))' }} />}
              <div
                className="cinfo-bulle"
                onPointerDown={!edition ? (e) => debutPicto(e, p.code, decalagesValeurs, onValeurMove, undefined) : undefined}
                title={!edition ? 'Glisser pour déplacer la valeur' : undefined}
                style={{ background: codesRouges.has(p.code) ? '#e5191e' : palier.couleurMot ? '#ffffff' : palier.fond, color: codesRouges.has(p.code) ? '#ffffff' : palier.couleurMot ?? palier.texte, fontWeight: palier.couleurMot ? 800 : undefined, cursor: !edition ? 'grab' : undefined, touchAction: !edition ? 'none' : undefined, transform: decalagesValeurs?.[p.code] ? `translate(${decalagesValeurs[p.code][0]}px, ${decalagesValeurs[p.code][1]}px)` : undefined }}
              >
                {avecFleche(p) && (
                  <svg viewBox="-12 -12 24 24" aria-hidden>
                    <path d="M0 -11 L8.5 0 L3.4 0 L3.4 11 L-3.4 11 L-3.4 0 L-8.5 0 Z" fill={palier.texte} transform={`rotate(${angleFleche(p.direction)})`} />
                  </svg>
                )}
                {edition ? (
                  <input
                    // Nouvelle clé à chaque valeur validée : le champ repart de la valeur affichée.
                    key={`${p.code}-${p.valeur}`}
                    className="cinfo-saisie"
                    defaultValue={saisieDe(theme, p.valeur)}
                    style={{ width: `${Math.max(1.6, saisieDe(theme, p.valeur).length * 0.62 + 0.3)}em` }}
                    inputMode="decimal"
                    aria-label={`Valeur pour ${p.nom}`}
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={(e) => corriger(p.code, e.currentTarget.value, p.valeur)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                      if (e.key === 'Escape') {
                        e.currentTarget.value = saisieDe(theme, p.valeur);
                        e.currentTarget.blur();
                      }
                    }}
                  />
                ) : (
                  <strong>{texteInfo(theme, p.valeur)}</strong>
                )}
                {uniteDe(p) && <small>{uniteDe(p)}</small>}
              </div>
              {avecNoms && <div className="cinfo-nom">{avecReperes ? nomLisible(p.nom) : p.nom}</div>}
              {edition && (
                <button
                  type="button"
                  className="cmap-supprimer cmap-sans-export"
                  title={`Retirer ${p.nom}`}
                  aria-label={`Retirer ${p.nom}`}
                  onClick={() => setRetires((r) => new Set(r).add(p.code))}
                >
                  ×
                </button>
              )}
            </div>
          );
        })}

        {enZones && (
          <>
            <div style={{ position: 'absolute', left: rectTitreZones.x + 10, top: rectTitreZones.y + 4, zIndex: 4, fontFamily: policeZones, whiteSpace: 'nowrap', lineHeight: 1.1 }}>
              <div style={{ fontSize: Math.round(pluiePro ? Math.min(34, tailleTitreZones) : tailleTitreZones), fontWeight: pluiePro ? 800 : 900, color: '#102F4C' }}>{titre}</div>
              {pluiePro ? <>
                <div style={{ marginTop: 8, fontSize: 20, fontWeight: 600, color: '#2468AD' }}>CUMULS PRÉVUS SUR LA PÉRIODE</div>
                <div style={{ marginTop: 10, width: placeTitreZones, whiteSpace: 'normal', fontSize: 18, fontWeight: 700, color: '#102F4C', lineHeight: 1.3 }}>{periodePluie}</div>
                <div style={{ marginTop: 6, maxWidth: placeTitreZones, whiteSpace: 'normal', fontSize: 15, fontWeight: 600, color: '#456078' }}>{modelePrevision ?? run?.modele ?? 'Modèle non renseigné'}{affichage?.heureRun && run ? ` · Run ${run.z}` : ''}</div>
              </> : <div style={{ marginTop: 3, fontSize: Math.round(tailleSousTitreZones), fontWeight: 700, color: '#1d5fae' }}>{sousTitreAffiche}</div>}
            </div>
            {!pluiePro && <div style={{ position: 'absolute', left: rectThermometre.x, top: rectThermometre.y, zIndex: 4, filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.25))' }}>
              <PictoZone type={picto} hauteur={rectThermometre.h} couleur={zonesTemperature && theme.ordre === 'desc' ? '#c4441c' : '#1d5fae'} graduations />
            </div>}
            {pluiePro && habillagePluie && <>
              <div style={{ position: 'absolute', left: 20, top: 325, width: 176, padding: '14px 12px', borderRadius: 10, background: '#ffffffed', color: '#102F4C', fontFamily: policeZones, fontWeight: 500, zIndex: 4 }}>
                <div style={{ fontSize: 16, marginBottom: 12 }}>CUMULS EN MM</div>
                {habillagePluie.legende.map((p) => <div key={p.couleur} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, fontSize: 15, whiteSpace: 'nowrap' }}><span style={{ width: 22, height: 22, flexShrink: 0, borderRadius: 4, background: p.couleur, border: '1px solid #102f4c20' }} />{p.texte}</div>)}
                <div style={{ marginTop: 14, fontSize: 12, lineHeight: 1.45 }}>Couleur selon le maximum de la zone.<br />Seuils de la carte sélectionnée.</div>
              </div>
              <div style={{ position: 'absolute', left: 20, right: 20, bottom: 12, zIndex: 4, borderTop: '1px solid #102f4c25', paddingTop: 9, display: 'flex', justifyContent: 'space-between', gap: 16, color: '#102F4C', fontFamily: policeZones, fontSize: 13, fontWeight: 500 }}>
                <span>www.alertes-meteo.com</span>
                {affichage?.dateElaboration && <span>Carte élaborée le : {dateElaboree}</span>}
              </div>
            </>}
            {zonesTemp.length === 0 && (
              // Aucune zone (pas de neige, pas de risque…) : on l'écrit, plutôt que de laisser une carte grise muette.
              <div style={{ position: 'absolute', left: largeur / 2 + (enFrance ? 60 : 0), top: hauteurCarte / 2, transform: 'translate(-50%, -50%)', zIndex: 4, fontFamily: POLICE_ZONES, fontSize: 22, fontWeight: 800, lineHeight: 1, padding: '0.3em 0.7em', borderRadius: 999, background: '#1d5fae', color: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.35)', whiteSpace: 'nowrap' }}>
                {pluiePro ? 'Aucune zone de pluie notable' : theme.paliers.find((x) => x.neutre)?.libelle ?? 'Aucune valeur notable'}
              </div>
            )}
            {etiquettesZones.map((e) => (
              <div key={e.code} style={{ position: 'absolute', left: e.x, top: e.y, transform: 'translate(-50%, -50%)', zIndex: 4, display: 'flex', alignItems: 'center', gap: 4, fontFamily: policeZones, whiteSpace: 'nowrap' }}>
                {e.thermo > 0 && <PictoZone type={picto} hauteur={e.thermo} couleur={e.couleur} />}
                <span
                  style={
                    pluiePro
                      ? { height: 42, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: e.fs, fontWeight: 800, lineHeight: 1, padding: '0 12px', borderRadius: 7, background: '#2468AD', color: '#ffffff', boxShadow: '0 2px 5px rgba(16,47,76,0.15)' }
                      : e.local
                      ? { fontSize: e.fs, fontWeight: 700, lineHeight: 1, padding: '0.18em 0.45em', borderRadius: 999, background: '#ffffff', color: e.couleur, border: `1.5px solid ${e.couleur}`, boxShadow: '0 1px 2px rgba(0,0,0,0.25)' }
                      : { fontSize: e.fs, fontWeight: 800, lineHeight: 1, padding: '0.22em 0.55em', borderRadius: 999, background: e.couleur, color: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.35)' }
                  }
                >
                  {e.texte}
                </span>
              </div>
            ))}
          </>
        )}

        {texteIA.calque}

        {hauteurTop > 0 && (
          <div className={`cinfo-encadre cinfo-classement ${topRouge ? 'cinfo-top-rouge' : ''}`} style={{ left: rectTop.x, top: rectTop.y, width: largeurTop0, ...(echelleTopFinale !== 1 ? { transform: `scale(${echelleTopFinale})`, transformOrigin: '0 0' } : {}) }}>
            <div className="cinfo-encadre-titre">{titreTop}</div>
            <ol>
              {top.map((p, i) => (
                <li key={p.code}>
                  <span>
                    {i + 1}. {p.nom}
                  </span>
                  <strong>
                    {texteInfo(theme, p.valeur)}
                    {uniteVisible && <small> {uniteVisible}</small>}
                  </strong>
                </li>
              ))}
            </ol>
          </div>
        )}

        {hauteurSeuils > 0 && (
          <div className="cinfo-encadre cinfo-seuils" style={{ left: rectSeuils.x, top: rectSeuils.y, width: rectSeuils.w }}>
            <div className="cinfo-encadre-titre">Stations</div>
            {comptes.map((c) => (
              <p key={c.valeur}>
                <strong>{c.n.toLocaleString('fr-FR')}</strong> sur {dansZone.length.toLocaleString('fr-FR')} ont atteint ou dépassé le {c.libelle}.
              </p>
            ))}
          </div>
        )}

        {mentionCarte && <div className="cinfo-mention" style={pluiePro ? { bottom: 42, color: '#456078', textShadow: 'none', fontFamily: policeZones, fontSize: 12, fontWeight: 500 } : zonageRegion ? { fontSize: 14, bottom: 8, color: '#fff' } : undefined}>{mentionCarte}</div>}
        {bandeau && (
          <div className="cinfo-bandeau" style={{ left: MARGE_COLONNE, top: logoUrl ? 21 + hauteurLogo + 8 : rectTitre.y + rectTitre.h + 6 }}>
            {bandeau}
          </div>
        )}

        {!enZones && !sansLegende && <div className="cinfo-encadre" style={{ left: rectLegende.x, top: rectLegende.y, width: rectLegende.w }}>
          <div className="cinfo-encadre-titre">{theme.unite && theme.unite !== '°' && !theme.texteValeur ? `Légende (${theme.unite})` : 'Légende'}</div>
          <ul>
            {legende.map((x) => (
              <li key={x.libelle}>
                <i style={{ background: x.fond }} />
                {x.libelle}
              </li>
            ))}
          </ul>
          {legendeNeige.length > 0 && (
            <>
              <div className="cinfo-encadre-titre" style={{ marginTop: 8 }}>
                Neige (cm)
              </div>
              <ul>
                {legendeNeige.map((x) => (
                  <li key={x.libelle}>
                    <i style={{ background: x.fond }} />
                    {x.libelle}
                  </li>
                ))}
              </ul>
            </>
          )}
          {legendeAltitude && (
            <>
              <div className="cinfo-encadre-titre" style={{ marginTop: 8 }}>
                Altitude
              </div>
              <ul>
                <li>{legendeAltitude}</li>
              </ul>
            </>
          )}
        </div>}
      </CarteRendu>
)}
      {texteIA.panneau}
    </div>
  );
}
