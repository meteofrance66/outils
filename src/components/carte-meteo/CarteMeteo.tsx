'use client';

import { rangGrandeVille } from '@/lib/carte-meteo/grandes-villes';
import OptionsZonesFrance from './OptionsZonesFrance';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useAnnuler } from './useAnnuler';
import { COORDS_DEPARTEMENTS } from '@/lib/carte-meteo/departements-coords';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { REGIONS_FR, departementsDeLaRegion } from '@/lib/carte-meteo/regions-fr';
import { grandeZone } from '@/lib/carte-meteo/grandes-zones';
import { CHEF_LIEU_PAR_DEPARTEMENT } from '@/lib/carte-meteo/chefs-lieux';
import { ordreRepartition } from '@/lib/carte-meteo/echantillonnage';
import { placerSansChevauchement, type Rect } from '@/lib/carte-meteo/placement';
import { saisieAcceptee } from '@/lib/carte-meteo/limites';
import { DIRECTIONS_VENT, angleFleche, ressenti as calculerRessenti } from '@/lib/carte-meteo/vent';
import { LOGOS_PRESETS, logoParDefaut } from '@/lib/carte-meteo/logos';
import { ChoixPicto } from './ChoixPicto';
import ChoixThemeCarte, { useThemePage } from './ChoixThemeCarte';
import { themeCarte } from '@/lib/carte-meteo/themes-carte';
import EtatRunModele from './EtatRunModele';
import { THEMES_CARTE, averseNuageGris, estPictoImage, estPictoNeige, pictoDepuisPrevision, type JeuPictos, type PictoMeteo } from '@/lib/carte-meteo/pictos';
import { useFormatExport } from './FormatExport';
import { CalqueAnnotations, PanneauAnnotations, type Annotation, type ReglagesAnnotation, type TypeAnnotation } from './Annotations';
import { DEPARTEMENTS_MER_A_L_EST, ORDRE_STYLES_FOND, STYLES_FOND, estStyleFond, type StyleFond } from '@/lib/carte-meteo/styles-fond';
import { CREDITS_COUCHES, LIBELLES_COUCHES, coucheParDefaut, type Couche } from '@/lib/carte-meteo/tuiles';
import {
  LATITUDE_SEUIL_NORD_SUD,
  ajusterVue,
  moyenne,
  unirBoites,
  versEcran,
  versMonde,
  type Boite,
  type Zone,
} from '@/lib/carte-meteo/projection-france';
import type { PositionsMers } from './FondStyle';
import TexteSurCarte from './TexteSurCarte';
import { statsDe, type CarteTexte, type RubriqueTexte } from '@/lib/carte-meteo/texte-ia';
import { CODES_DEPARTEMENTS, ECHEANCE_MAX, MODELES, ajouterJours, modeleDisponible, modeleParDefautJ0, type ModeleMeteo, type PointCarte } from '@/lib/carte-meteo/previsions-modeles';
import { DUREES_TENDANCE_CARTE, agregerTendance, dureeMaxPermise, estDureeTendance, joursDeLaTendance, libellePeriode, pictoDominant, type DureeTendanceCarte } from '@/lib/carte-meteo/tendance-jours';
import CarteRendu, {
  ECHELLE_VENT_REDUIT,
  LARGEUR_VENT,
  SEUIL_VENT_REDUIT, type Fleuves, type DensiteFleuves, HAUTEUR_CARTE, HAUTEUR_RESSENTI, HAUTEUR_VENT, LARGEUR_CARTE, type BoiteMoyenne, type Contour, type Marqueur, type StyleVent, valeurRafaleSaisie } from './CarteRendu';
import { texteRafaleIles } from '@/lib/carte-meteo/communes-iles';

type Periode = 'matin' | 'apres-midi' | 'journee' | 'soiree' | 'nuit';
type NiveauNoms = 'departement' | 'ville';
type FondContours = 'aucun' | 'departements' | 'regions';
type Niveau = 'france' | 'region' | 'departement';
type Densite = 'leger' | 'moyen' | 'eleve';

/** Nombre de points affichés : part des départements (France, région) ou nombre de villes (vue département). */
/** Régions et départements : pictos et températures agrandis (mêmes valeurs que `.cmap-local` dans globals.css). */
const ECHELLE_PICTO_LOCAL = 1.05;
const ECHELLE_TEMP_LOCAL = 1.15;
/** Départements : températures encore 7 % plus grandes (`.cmap-local.cmap-gros` dans globals.css). */
const ECHELLE_TEMP_DEPARTEMENT = ECHELLE_TEMP_LOCAL * 1.07;
/** Départements : pictos 5 % plus petits que les régions (`.cmap-local.cmap-gros` dans globals.css). */
const ECHELLE_PICTO_DEPARTEMENT = ECHELLE_PICTO_LOCAL * 0.95;
const DENSITES: Record<Densite, { libelle: string; part: number; villes: number }> = {
  leger: { libelle: 'Léger', part: 0.3, villes: 7 },
  moyen: { libelle: 'Moyen', part: 0.6, villes: 14 },
  eleve: { libelle: 'Élevé', part: 1, villes: 18 },
};
/** Vue département : nombre de villes ajusté pour certains départements (écart par rapport à `villes` de la densité). */
const AJUSTEMENT_VILLES: Record<string, Partial<Record<Densite, number>>> = {
  '66': { leger: 1, moyen: -3 }, // +1 en léger et moyen : Rivesaltes, gardée d'office (sources.ts)
};

export interface DonneesCarte {
  modele: ModeleMeteo;
  dateISO: string;
  points: PointCarte[];
  /** Tendance : nombre de jours que couvrent les points (à partir de `dateISO`) ; absent = un seul jour. */
  duree?: number;
}

export interface DonneesVilles extends DonneesCarte {
  departement: string;
}

interface Edition {
  tempM: string;
  tempAM: string;
  mini: string;
  maxi: string;
  pictoM: PictoMeteo;
  pictoAM: PictoMeteo;
  pictoJ: PictoMeteo;
  /** Soirée et nuit : absents des cartes mémorisées avant leur ajout. */
  tempS?: string;
  tempN?: string;
  pictoS?: PictoMeteo;
  pictoN?: PictoMeteo;
  /** Périodes dont le picto a été choisi à la main : jamais remplacé automatiquement (ex. pluie → pluie à nuage gris). */
  choisis?: Partial<Record<Periode, boolean>>;
}

/** Villes ajoutées d'office sur la carte de France (valeurs de leur département). */
const VILLES_IMPOSEES = [
  { code: '34', lat: 43.611, lon: 3.877 }, // Montpellier
  { code: '13', lat: 43.296, lon: 5.37 }, // Marseille
  { code: '75', lat: 48.857, lon: 2.352 }, // Paris
  { code: '59', lat: 50.629, lon: 3.057 }, // Lille
  { code: '66', lat: 42.699, lon: 2.895 }, // Perpignan
];
/** Date du titre de la carte des Pyrénées-Orientales : rouge de la senyera. */
const COULEUR_TITRE_PO = '#da121a';
/**
 * Carte des Pyrénées-Orientales : places des pictos choisies à la main (centre du bloc picto + températures, en pixels de la carte de
 * 1 280 × 720). Chaque ville affichée prend la place la plus proche ; elle reste déplaçable à la souris.
 */
const PLACES_PO: { x: number; y: number }[] = [
  { x: 647, y: 225 },
  { x: 942, y: 160 },
  { x: 956, y: 336 },
  { x: 667, y: 412 },
  { x: 351, y: 537 },
  { x: 657, y: 608 },
  { x: 873, y: 535 },
  { x: 1107, y: 465 },
];
/** Hauteur du logo (px de la carte) : agrandi sur la carte des Pyrénées-Orientales (logo rond Météo Pays Catalan). */
const HAUTEUR_LOGO = 83;
const HAUTEUR_LOGO_PO = 105;
const SEUIL_RAFALES_DEFAUT = 50; // France et région : vent fort (la tramontane à 50-60 km/h doit apparaître)
/** Vue département : rafales signalées dès 35 km/h par défaut (les villes sont proches, les rafales plus faibles). */
const SEUIL_RAFALES_DEPARTEMENT = 35;
/** Distance minimale (pixels de la carte) entre deux villes affichées en vue département. */
const DISTANCE_MIN_VILLES = 90;
/** Régions et départements : on laisse libres le haut (logo, date) et la gauche (moyennes). */
export const ZONE_UTILE: Zone = { gauche: 215, haut: 80, droite: LARGEUR_CARTE - 28, bas: HAUTEUR_CARTE - 30 };
/** Département : cadré au maximum, centré sur toute la carte. */
const ZONE_DEPARTEMENT: Zone = { gauche: 14, haut: 72, droite: LARGEUR_CARTE - 14, bas: HAUTEUR_CARTE - 34 };
/**
 * Nombre de valeurs de rafales affichées (les plus fortes à partir du seuil). Par défaut : toutes en vue département
 * (une par ville affichée), les 4 plus fortes en France et en région (elles y ajoutent des points à la carte).
 */
type NombreRafales = 'aucune' | '4' | '8' | '12' | 'toutes';
const NOMBRES_RAFALES: { valeur: NombreRafales; libelle: string }[] = [
  { valeur: 'aucune', libelle: 'Aucune' },
  { valeur: '4', libelle: 'Les 4 plus fortes' },
  { valeur: '8', libelle: 'Les 8 plus fortes' },
  { valeur: '12', libelle: 'Les 12 plus fortes' },
  { valeur: 'toutes', libelle: 'Toutes' },
];
/**
 * France : grandes zones de vent, pour qu'une pastille de rafale revienne à chaque régime (tempête atlantique, tramontane,
 * mistral, Corse…) avant de compléter avec les plus fortes. Départements absents de la liste : « nord-est » (et centre).
 */
const ZONES_VENT: Record<string, string[]> = {
  corse: ['2A', '2B'],
  // Tramontane (Roussillon, Languedoc) et mistral (vallée du Rhône, Provence) : deux régimes, deux zones.
  tramontane: ['66', '11', '34'],
  mistral: ['30', '48', '13', '83', '84', '04', '05', '06', '26', '07'],
  ouest: ['29', '22', '56', '35', '50', '14', '61', '27', '76', '44', '85', '49', '53', '72'],
  'sud-ouest': ['17', '33', '40', '64', '24', '47', '16', '79', '86', '87', '19', '23', '31', '32', '65', '09', '81', '82', '46', '12'],
};
const zoneVent = (dep: string) => Object.entries(ZONES_VENT).find(([, deps]) => deps.includes(dep))?.[0] ?? 'nord-est';
const maximumRafales = (n: NombreRafales) => (n === 'aucune' ? 0 : n === 'toutes' ? Infinity : Number(n));
/** France entière (Corse comprise) : quasi pleine hauteur, centrée sur la carte. */
export const LARGEUR_FRANCE = 960;
export const ZONE_FRANCE: Zone = { gauche: 0, haut: 72, droite: LARGEUR_FRANCE, bas: HAUTEUR_CARTE - 30 };
/** Zone de la France sur une carte plus large que 960 px (16:9) : la France reste centrée, le fond de carte s'étend de chaque côté. */
export function zoneFranceLargeur(largeur: number): Zone {
  const d = Math.max(0, (largeur - LARGEUR_FRANCE) / 2);
  return { ...ZONE_FRANCE, gauche: d, droite: LARGEUR_FRANCE + d };
}
/** Largeur des pavés « Moyenne » (voir .cmap-moyenne dans globals.css : 162 px + bordures). */
const LARGEUR_MOYENNES = 128;
/** Carte de France : les moyennes Nord et Sud sont à droite, décalées de ce nombre de pixels vers la gauche. */
const DECALAGE_MOYENNES = 35;
/** En vue « France entière », les départements de la petite couronne se superposent à Paris : on ne garde que Paris. */
export const MASQUES_FRANCE = new Set(['92', '93', '94']);

/**
 * France entière : départements retenus par défaut (densité « Moyen »), relevés sur la carte de référence —
 * un point tous les ~100 km, du Nord-Pas-de-Calais à la Corse. « Léger » en garde une partie, « Élevé » en ajoute.
 */
const REFERENCE_FRANCE = [
  '62', '59', '02', '76', '50', '08', '78', '54', '67', '29', '72', '35', '85', '86', '18', '58', '21', '25', '74', '39',
  '63', '87', '69', '26', '05', '33', '17', '47', '31', '64', '65', '12', '66', '34', '84', '04', '13', '06', '2B', '2A',
];
const COEFFICIENT_FRANCE: Record<Densite, number> = { leger: 0.65, moyen: 1, eleve: 1.5 };

/**
 * France entière, densité « Moyen » : les 35 points de la carte de référence (capture fournie), à la même place. Positions
 * relevées sur la capture (centre du picto) puis converties en lat/lon ; données du département qui contient le point
 * (Paris pour la petite couronne, Pyrénées-Atlantiques pour Bayonne-Biarritz). Perpignan à sa position exacte.
 */
const CAPTURE_FRANCE: { code: string; lat: number; lon: number }[] = [
  // Lille et Amiens resserrés de 2-3 px (marge du relevé) : sinon le « 13° » d'Amiens touche le picto de Lille et Amiens est repoussé.
  { code: '59', lat: 50.631, lon: 3.196 }, { code: '80', lat: 49.852, lon: 2.623 }, { code: '50', lat: 49.639, lon: -1.591 },
  // Rouen (Seine-Maritime) : le point de la capture était dans l'Eure, entre Rouen et Les Andelys.
  { code: '76', lat: 49.443, lon: 1.099 }, { code: '51', lat: 49.211, lon: 4.14 }, { code: '57', lat: 49.103, lon: 6.231 },
  { code: '75', lat: 48.779, lon: 2.589 }, { code: '67', lat: 48.626, lon: 7.748 }, { code: '29', lat: 48.408, lon: -4.289 },
  { code: '35', lat: 48.189, lon: -1.591 }, { code: '61', lat: 48.452, lon: 0.162 }, { code: '52', lat: 48.057, lon: 5.219 },
  { code: '90', lat: 47.682, lon: 6.905 }, { code: '89', lat: 47.837, lon: 3.601 }, { code: '44', lat: 47.259, lon: -1.524 },
  { code: '37', lat: 47.393, lon: 0.769 }, { code: '18', lat: 47.125, lon: 2.454 }, { code: '71', lat: 46.788, lon: 4.882 },
  { code: '17', lat: 46.267, lon: -1.018 }, { code: '87', lat: 45.947, lon: 1.241 }, { code: '03', lat: 46.175, lon: 3.466 },
  { code: '69', lat: 45.809, lon: 4.882 }, { code: '73', lat: 45.665, lon: 6.41 }, { code: '33', lat: 44.884, lon: -0.512 },
  { code: '15', lat: 44.954, lon: 2.522 }, { code: '26', lat: 44.65, lon: 4.815 }, { code: '05', lat: 44.65, lon: 6.163 },
  // Hautes-Pyrénées sur Tarbes et Haute-Garonne sur Toulouse (le relevé de la capture les mettait entre les deux villes).
  { code: '64', lat: 43.538, lon: -1.423 }, { code: '65', lat: 43.233, lon: 0.078 }, { code: '31', lat: 43.605, lon: 1.444 },
  { code: '34', lat: 43.658, lon: 3.938 }, { code: '13', lat: 43.296, lon: 5.37 }, { code: '06', lat: 43.777, lon: 7.31 },
  { code: '66', lat: 42.699, lon: 2.895 }, { code: '2A', lat: 42.016, lon: 8.759 },
];

/**
 * France « Léger » : 24 points répartis de façon homogène parmi ceux de « Moyen » et d'« Élevé » (au moins 120 km entre
 * deux pictos, aucun endroit à plus de 125 km d'un picto), grandes villes comprises.
 */
const LEGER_FRANCE = new Set([
  '59', '50', '76', '75', '08', '57', '67', '29', '61', '52', '44', '18', '86', '69', '33', '15', '05', '64', '31', '34', '13', '06', '66', '2A',
]);

/**
 * France « Élevé » : les points de la carte de référence, plus des chefs-lieux dans les vides (par ordre d'intérêt).
 * Pictos un peu plus petits (ECHELLE_FRANCE_ELEVE) ; un ajout qui ne trouve pas de place près de sa ville est écarté.
 */
const AJOUTS_ELEVE: { code: string; lat: number; lon: number }[] = [
  { code: '40', lat: 43.89, lon: -0.5 }, { code: '47', lat: 44.203, lon: 0.616 }, { code: '12', lat: 44.35, lon: 2.575 },
  { code: '2B', lat: 42.697, lon: 9.45 }, { code: '56', lat: 47.658, lon: -2.76 }, { code: '14', lat: 49.183, lon: -0.371 },
  { code: '86', lat: 46.58, lon: 0.34 }, { code: '24', lat: 45.184, lon: 0.721 }, { code: '21', lat: 47.322, lon: 5.041 },
  { code: '38', lat: 45.188, lon: 5.725 }, { code: '04', lat: 44.092, lon: 6.236 }, { code: '11', lat: 43.213, lon: 2.351 },
  { code: '85', lat: 46.67, lon: -1.426 }, { code: '22', lat: 48.514, lon: -2.765 }, { code: '08', lat: 49.773, lon: 4.72 },
  { code: '68', lat: 48.079, lon: 7.358 }, { code: '43', lat: 45.043, lon: 3.885 }, { code: '46', lat: 44.448, lon: 1.441 },
  { code: '16', lat: 45.649, lon: 0.156 }, { code: '10', lat: 48.297, lon: 4.074 }, { code: '72', lat: 48.006, lon: 0.199 },
  { code: '45', lat: 47.903, lon: 1.909 }, { code: '02', lat: 49.564, lon: 3.62 }, { code: '30', lat: 43.837, lon: 4.36 },
  { code: '84', lat: 43.949, lon: 4.806 }, { code: '63', lat: 45.778, lon: 3.087 }, { code: '54', lat: 48.692, lon: 6.184 },
  { code: '09', lat: 42.965, lon: 1.607 }, { code: '01', lat: 46.205, lon: 5.226 }, { code: '27', lat: 49.018, lon: 1.141 },
];
const CODES_AJOUTS_ELEVE = new Set(AJOUTS_ELEVE.map((a) => a.code));
/** Taille des marqueurs de la carte de France (em = 22 px × cette échelle) ; plus petite en « Élevé » pour loger les ajouts. */
const ECHELLE_FRANCE = 1.15;
const ECHELLE_FRANCE_ELEVE = 0.9;

/** France entière : pas de la grille (px, horizontal et vertical) sur laquelle les points sont répartis à égale distance. */
const GRILLE_FRANCE: Record<Densite, [number, number]> = { leger: [165, 100], moyen: [126, 74], eleve: [104, 62] };

const FRANCE_NO = versMonde(51.1, -4.8);
const FRANCE_SE = versMonde(41.3, 9.6);
export const BOITE_FRANCE: Boite = { minX: FRANCE_NO.x, minY: FRANCE_NO.y, maxX: FRANCE_SE.x, maxY: FRANCE_SE.y };

export const FICHIERS_CONTOURS: Record<'departements' | 'regions', string> = {
  departements: '/geo/departements.geojson?v=2', // v2 : contours plus fins (IGN, ~100 m)
  regions: '/geo/regions.geojson',
};

interface ContourBoite extends Contour {
  boite: Boite;
  centreSurface: { x: number; y: number };
  nom: string;
}

type GeoJsonContours = {
  features: { properties: { code: string; nom?: string }; geometry: { type: string; coordinates: unknown } }[];
};

function construireContours(geojson: GeoJsonContours): ContourBoite[] {
  return geojson.features.map((f) => {
    let d = '';
    const boite: Boite = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    let aireTotale = 0;
    let centreX = 0;
    let centreY = 0;
    const polygones = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as [number, number][][][];
    for (const polygone of polygones) {
      // Centre de surface : anneau extérieur positif, trous négatifs, quel que soit leur sens.
      polygone.forEach((anneau, index) => {
        const points = anneau.map(([lon, lat]) => versMonde(lat, lon));
        const origine = points[0];
        if (!origine) return;
        let aire = 0;
        let sx = 0;
        let sy = 0;
        points.forEach((p, i) => {
          const q = points[(i + 1) % points.length];
          const px = p.x - origine.x, py = p.y - origine.y;
          const qx = q.x - origine.x, qy = q.y - origine.y;
          const produit = px * qy - qx * py;
          aire += produit;
          sx += (px + qx) * produit;
          sy += (py + qy) * produit;
        });
        if (Math.abs(aire) < 1e-10) return;
        const poids = Math.abs(aire) * (index === 0 ? 1 : -1);
        aireTotale += poids;
        centreX += (origine.x + sx / (3 * aire)) * poids;
        centreY += (origine.y + sy / (3 * aire)) * poids;
      });
      for (const anneau of polygone) {
        anneau.forEach(([lon, lat], i) => {
          const { x, y } = versMonde(lat, lon);
          boite.minX = Math.min(boite.minX, x);
          boite.minY = Math.min(boite.minY, y);
          boite.maxX = Math.max(boite.maxX, x);
          boite.maxY = Math.max(boite.maxY, y);
          d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
        });
        d += 'Z';
      }
    }
    const centreSurface = aireTotale > 0
      ? { x: centreX / aireTotale, y: centreY / aireTotale }
      : { x: (boite.minX + boite.maxX) / 2, y: (boite.minY + boite.maxY) / 2 };
    return { code: f.properties.code, nom: f.properties.nom ?? '', d, boite, centreSurface };
  });
}

const cacheContours = new Map<string, Promise<ContourBoite[]>>();

function chargerContours(fichier: string): Promise<ContourBoite[]> {
  let promesse = cacheContours.get(fichier);
  if (!promesse) {
    promesse = fetch(fichier)
      .then((r) => r.json())
      .then(construireContours);
    promesse.catch(() => cacheContours.delete(fichier));
    cacheContours.set(fichier, promesse);
  }
  return promesse;
}

let promesseFleuves: Promise<Fleuves> | null = null;

/** Cours d'eau principaux (public/geo/cours-eau.json, généré par scripts/cours-eau.mjs) en tracés SVG « monde ». */
function chargerFleuves(): Promise<Fleuves> {
  promesseFleuves ??= fetch('/geo/cours-eau.json?v=2') // v2 : niveau 0 (quatre grands fleuves)
    .then((r) => r.json())
    .then((g: Record<string, [number, number][][]>) => {
      const tracer = (lignes: [number, number][][] = []) =>
        lignes
          .map((l) =>
            l
              .map(([lon, lat], i) => {
                const { x, y } = versMonde(lat, lon);
                return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
              })
              .join('')
          )
          .join('');
      return { d0: tracer(g['0']), d1: tracer(g['1']), d2: tracer(g['2']), d3: tracer(g['3']) };
    });
  promesseFleuves.catch(() => (promesseFleuves = null));
  return promesseFleuves;
}

export function useFleuves(actif: boolean): Fleuves | null {
  const [d, setD] = useState<Fleuves | null>(null);
  useEffect(() => {
    if (!actif) return;
    let vivant = true;
    chargerFleuves().then((v) => vivant && setD(v)).catch(() => {});
    return () => {
      vivant = false;
    };
  }, [actif]);
  return actif ? d : null;
}

export function useContours(fichier: string | null): ContourBoite[] {
  const [etat, setEtat] = useState<{ fichier: string; contours: ContourBoite[] } | null>(null);
  useEffect(() => {
    if (!fichier) return;
    let actif = true;
    chargerContours(fichier)
      .then((contours) => actif && setEtat({ fichier, contours }))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [fichier]);
  return etat && etat.fichier === fichier ? etat.contours : [];
}

const texte = (v: number | null) => (v == null ? '' : String(Math.round(v)));

/** Pictos de l'après-midi et de la journée d'un point, d'après la nébulosité et les précipitations de la période. */
/** Pas de picto de pluie en dessous de 1 mm de précipitations (cumul de la période) : la pluie n'est retenue qu'au-delà. */
const pluiePicto = (mm: number | null | undefined) => (mm == null ? null : mm > 1 ? mm : 0);

function pictosDuPoint(p: PointCarte, jeu: JeuPictos): { pictoM: PictoMeteo; pictoAM: PictoMeteo; pictoJ: PictoMeteo; pictoS: PictoMeteo; pictoN: PictoMeteo } {
  const pictos = pictosDuJour(p, jeu);
  // Tendance sur 2 ou 4 jours : le picto de l'après-midi et celui de la journée sont celui qui domine sur toute la période.
  if (p.tendanceJours && p.tendanceJours.length > 1) {
    const dominant = pictoDominant(p.tendanceJours, (j) => averseNuageGris(pictoDepuisPrevision({ code: j.codeJournee, nuages: j.nuagesJournee, pluie: pluiePicto(j.pluieJournee), temperature: j.maxi, voile: j.voileJournee }, jeu), jeu));
    return { ...pictos, pictoAM: dominant, pictoJ: dominant };
  }
  return pictos;
}

function pictosDuJour(p: PointCarte, jeu: JeuPictos): { pictoM: PictoMeteo; pictoAM: PictoMeteo; pictoJ: PictoMeteo; pictoS: PictoMeteo; pictoN: PictoMeteo } {
  return {
    pictoS: averseNuageGris(pictoDepuisPrevision({ code: p.codeSoiree ?? null, nuages: p.nuagesSoiree ?? null, pluie: pluiePicto(p.pluieSoiree ?? null), temperature: p.tempSoiree ?? null, voile: p.voileSoiree, nuit: true }, jeu), jeu),
    pictoN: averseNuageGris(pictoDepuisPrevision({ code: p.codeNuit ?? null, nuages: p.nuagesNuit ?? null, pluie: pluiePicto(p.pluieNuit ?? null), temperature: p.tempNuit ?? null, voile: p.voileNuit, nuit: true }, jeu), jeu),
    pictoM: averseNuageGris(pictoDepuisPrevision({ code: p.codeMatin, nuages: p.nuagesMatin, pluie: pluiePicto(p.pluieMatin), temperature: p.tempMatin, voile: p.voileMatin }, jeu), jeu),
    pictoAM: averseNuageGris(pictoDepuisPrevision({ code: p.codeApresMidi, nuages: p.nuagesApresMidi, pluie: pluiePicto(p.pluieApresMidi), temperature: p.tempApresMidi, voile: p.voileApresMidi }, jeu), jeu),
    pictoJ: averseNuageGris(pictoDepuisPrevision({ code: p.codeJournee, nuages: p.nuagesJournee, pluie: pluiePicto(p.pluieJournee), temperature: p.maxi, voile: p.voileJournee }, jeu), jeu),
  };
}

function construireEditions(points: PointCarte[], jeu: JeuPictos = 'emoji'): Record<string, Edition> {
  const editions: Record<string, Edition> = {};
  for (const p of points) {
    editions[p.code] = {
      tempM: texte(p.tempMatin),
      tempAM: texte(p.tempApresMidi),
      tempS: texte(p.tempSoiree ?? null),
      tempN: texte(p.tempNuit ?? null),
      mini: texte(p.mini),
      maxi: texte(p.maxi),
      ...pictosDuPoint(p, jeu),
    };
  }
  return editions;
}

const majPicto = (e: Edition, periode: Periode, v: string): Edition => majPictoBrut({ ...e, choisis: { ...e.choisis, [periode]: true } }, periode, v);
const majPictoBrut = (e: Edition, periode: Periode, v: string): Edition =>
  periode === 'matin'
    ? { ...e, pictoM: v as PictoMeteo }
    : periode === 'apres-midi'
      ? { ...e, pictoAM: v as PictoMeteo }
      : periode === 'soiree'
        ? { ...e, pictoS: v as PictoMeteo }
        : periode === 'nuit'
          ? { ...e, pictoN: v as PictoMeteo }
          : { ...e, pictoJ: v as PictoMeteo };

/** Picto et température affichés d'une période (la journée affiche le maxi ; l'après-midi aussi avec « mini et maxi »). */
const pictoDe = (e: Edition | undefined, periode: Periode): PictoMeteo =>
  (periode === 'matin' ? e?.pictoM : periode === 'apres-midi' ? e?.pictoAM : periode === 'soiree' ? e?.pictoS : periode === 'nuit' ? e?.pictoN : e?.pictoJ) ?? '☀️';
const tempDe = (e: Edition, periode: Periode, miniMaxiAM: boolean): string =>
  periode === 'matin' ? e.tempM : periode === 'apres-midi' && !miniMaxiAM ? e.tempAM : periode === 'soiree' ? e.tempS ?? '' : periode === 'nuit' ? e.tempN ?? '' : e.maxi;
const majTemp = (e: Edition, periode: Periode, miniMaxiAM: boolean, v: string): Edition =>
  periode === 'matin' ? { ...e, tempM: v } : periode === 'apres-midi' && !miniMaxiAM ? { ...e, tempAM: v } : periode === 'soiree' ? { ...e, tempS: v } : periode === 'nuit' ? { ...e, tempN: v } : { ...e, maxi: v };
const SOUS_TITRES: Record<Periode, string> = { matin: 'MATIN', 'apres-midi': 'APRÈS-MIDI', journee: 'JOURNÉE', soiree: 'SOIRÉE', nuit: 'NUIT' };

export const normaliser = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Coordonnées d'un point : celles de la ville (vue département) ou le centre du département. */
const coordsDe = (p: PointCarte) => (p.lat != null && p.lon != null ? { lat: p.lat, lon: p.lon } : COORDS_DEPARTEMENTS[p.code]);

export function codesDeLaZone(zone: string): string[] {
  if (zone === 'france') return CODES_DEPARTEMENTS;
  if (zone.startsWith('reg:')) return departementsDeLaRegion(zone.slice(4));
  if (zone.startsWith('gz:')) return grandeZone(zone.slice(3))?.departements ?? CODES_DEPARTEMENTS;
  return [zone.slice(4)];
}

const nombre = (s: string): number | null => {
  const n = Number(s.replace(',', '.'));
  return s.trim() !== '' && Number.isFinite(n) ? n : null;
};

export function libelleJour(dateISO: string): string {
  return new Date(`${dateISO}T12:00:00Z`)
    .toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .toUpperCase();
}

export const SECOURS: Partial<Record<ModeleMeteo, ModeleMeteo>> = { harmonie2km: 'arome', arome: 'harmonie', harmonie: 'cep', arpege: 'cep', aromeifs: 'cep', arpege025: 'cep', icon: 'cep', ukmo: 'cep', iconeu: 'cep', iconch1: 'arome', iconch2: 'cep', wrf: 'arome', aifs: 'cep' };
export const NOM_ECHEANCE = (n: number) => (n === 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : `J+${n}`);

/** Libellé d'échéance à écrire SUR une carte : jamais « demain », on met le jour de la semaine (« Lundi »). */
export function nomEcheanceCarte(n: number, dateISO: string): string {
  if (n === 1) {
    const jour = new Date(`${dateISO}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'UTC' });
    return jour.charAt(0).toUpperCase() + jour.slice(1);
  }
  return NOM_ECHEANCE(n);
}

const champLabel = 'block text-sm font-medium';
const champSelect = 'mt-1 w-full rounded-lg border border-border bg-surface p-2 text-sm';
const champInput = 'mt-1 w-full rounded-lg border border-border bg-surface p-2 text-sm';
const titreGroupe = 'text-xs font-bold uppercase tracking-wide text-muted';

interface Props {
  aujourdhui: string;
  initial: DonneesCarte | null;
  /** Prévisions des villes d'un département déjà chargées côté serveur (carte préréglée sur un département). */
  initialVilles?: DonneesVilles | null;
  /** Réglages de départ : la carte peut être préréglée (ex. un département, demain). */
  /** `modele` : modèle par défaut au-delà d'aujourd'hui (ex. « Moyenne des modèles » pour la carte des Pyrénées-Orientales). */
  /** `densite`, `periode` et `tailleIcones` : réglages de départ (ex. carte des Pyrénées-Orientales : peu de pictos, grands, mini et maxi de la journée). */
  reglages?: { niveau?: Niveau; departement?: string; jour?: number; miniMaxi?: boolean; modele?: ModeleMeteo; densite?: Densite; periode?: Periode; tailleIcones?: number; jeuPictos?: JeuPictos };
  /** Vignette : seulement la carte et son bouton d'export (page des 16 jours), sans les menus de réglage. */
  compact?: boolean;
  /** Habillage léger aux couleurs catalanes (page Pyrénées-Orientales). */
  habillage?: 'catalan' | null;
  /** Thème réglé par le menu du haut de la page (ChoixThemePage, à côté du titre), pour toutes les cartes : pas de menu dans la carte. */
  themeEnHaut?: boolean;
}

/** Une sauvegarde par carte de la page (chacune a ses réglages de départ). */
const cleCarteFigee = (reglages: unknown) => `carte-meteo-figee-v1:${JSON.stringify(reglages ?? {})}`;
/** Paramètres mémorisés : un jeu par carte de la page, comme la carte figée. */
const cleParametres = (reglages: unknown) => `carte-meteo-parametres-v1:${JSON.stringify(reglages ?? {})}`;

export default function CarteMeteo({ aujourdhui, initial, initialVilles = null, reglages, compact = false, habillage = null, themeEnHaut = false }: Props) {
  const idCarte = useId();
  const nom = (base: string) => `${base}-${idCarte}`;
  const [modele, setModele] = useState<ModeleMeteo>(initial?.modele ?? initialVilles?.modele ?? 'arome');
  /** Modèle choisi à la main (ou imposé par un repli) : le modèle par défaut du jour ne le remplace plus. */
  const [modeleTouche, setModeleTouche] = useState(false);
  const [jour, setJour] = useState(reglages?.jour ?? 0);
  const [niveau, setNiveau] = useState<Niveau>(reglages?.niveau ?? 'france');
  const [region, setRegion] = useState(REGIONS_FR[0]);
  const [departement, setDepartement] = useState(reglages?.departement ?? '29');
  const [densite, setDensite] = useState<Densite>(reglages?.densite ?? 'moyen');
  const [donneesVilles, setDonneesVilles] = useState<DonneesVilles | null>(initialVilles);
  // Emojis par défaut, quelle que soit la zone (France, région, département) et sur la page des 16 jours.
  const jeuInitial: JeuPictos = reglages?.jeuPictos ?? 'alertes';
  const [jeuPictos, setJeuPictos] = useState<JeuPictos>(jeuInitial);
  /** Taille des icônes (%), températures inchangées. */
  const [tailleIcones, setTailleIcones] = useState(reglages?.tailleIcones ?? 100);
  const jeuRef = useRef<JeuPictos>(jeuInitial);
  jeuRef.current = jeuPictos;
  const [periode, setPeriode] = useState<Periode>(reglages?.periode ?? 'apres-midi');
  /** Thème de la carte (themes-carte.ts), choisi dans le menu ; aucun par défaut. */
  const [theme, setTheme] = useState<string | null>(null);
  /** Après-midi : afficher aussi le mini et le maxi de la journée (picto de l'après-midi), au lieu de la T° de l'après-midi. */
  const [miniMaxi, setMiniMaxi] = useState(reglages?.miniMaxi ?? false);
  const miniMaxiAM = miniMaxi && periode === 'apres-midi';
  /** Tendance : nombre de jours (1, 2 ou 4) à partir du jour choisi, pour les cartes « mini et maxi » (après-midi avec mini et maxi, ou journée). */
  const [duree, setDuree] = useState<DureeTendanceCarte>(1);
  const [donnees, setDonnees] = useState<DonneesCarte | null>(initial);
  const [editions, setEditions] = useState<Record<string, Edition>>(() => ({
    ...(initial ? construireEditions(initial.points, jeuInitial) : {}),
    ...(initialVilles ? construireEditions(initialVilles.points, jeuInitial) : {}),
  }));
  const [erreur, setErreur] = useState<string | null>(null);

  const [fond, setFond] = useState<FondContours>('aucun');
  const [niveauNoms, setNiveauNoms] = useState<NiveauNoms>('departement');
  const [afficherNoms, setAfficherNoms] = useState(false);
  /** Seuil des rafales saisi à la main ; sinon celui par défaut de la zone (voir seuilRafales). */
  const [seuilChoisi, setSeuilChoisi] = useState<number | null>(null);
  const [choixRafales, setChoixRafales] = useState<NombreRafales | null>(null);
  const [styleVent, setStyleVent] = useState<StyleVent>('pastille');
  const [afficherRessenti, setAfficherRessenti] = useState(false);
  /** Carte de France : rafale des îles (Belle-Île, Ouessant…) écrite « Loc. » sous la pastille, quand elle est nettement plus forte. */
  const [afficherLocIles, setAfficherLocIles] = useState(false);
  /** Taille des pastilles de rafale (%), toutes zones. */
  const [tailleVentChoisie, setTailleVent] = useState<number | null>(null);
  /** Carte de France : 115 % par défaut (régions et départements : 160 %). */
  const tailleVent = tailleVentChoisie ?? (niveau === 'france' ? 115 : 160);
  const [logoPresetId, setLogoPresetId] = useState<string | null>(null);
  const [logoPersonnalise, setLogoPersonnalise] = useState<string | null>(null);
  const [titreManuel, setTitreManuel] = useState<string | null>(null);
  const [sousTitreManuel, setSousTitreManuel] = useState<string | null>(null);
  const [moyennesManuelles, setMoyennesManuelles] = useState<Record<string, string>>({});
  /** Rafales corrigées à la main, par période et par point (clé « période|code »). */
  const [rafalesManuelles, setRafalesManuelles] = useState<Record<string, string>>({});
  /** Rafales retirées à la main (clé « période|code »). */
  const [rafalesRetirees, setRafalesRetirees] = useState<Set<string>>(new Set());
  /** Pastilles de rafale déplacées à la main : décalage par rapport à leur ville, par « période|ville ». */
  const [ventsDeplaces, setVentsDeplaces] = useState<Record<string, { dx: number; dy: number }>>({});
  /** Pictos du modèle glissés à la souris : nouvelle position du centre (pixels de la carte), par zone. */
  const [pictosDeplaces, setPictosDeplaces] = useState<Record<string, { x: number; y: number }>>({});
  /** Pictos ajoutés à la main (clic sur la carte), propres à chaque zone. */
  /** Pictos du modèle retirés à la main (croix au survol), par zone : `zone|code`. Pas de ville de remplacement. */
  const [pictosRetires, setPictosRetires] = useState<Set<string>>(new Set());
  const [ajouts, setAjouts] = useState<{ id: number; zone: string; x: number; y: number; picto: PictoMeteo; valeur: string }[]>([]);
  const [modeAjout, setModeAjout] = useState(false);
  /** Rafales ajoutées à la main (clic sur la carte), avec la direction du vent, propres à chaque zone. */
  const [rafalesAjoutees, setRafalesAjoutees] = useState<{ id: number; zone: string; x: number; y: number; texte: string; provenance: number }[]>([]);
  const [modeAjoutRafale, setModeAjoutRafale] = useState(false);
  /** Textes et icônes posés à la main (clic sur la carte), propres à chaque zone ; réglages des prochains ajouts. */
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [modeAnnotation, setModeAnnotation] = useState<TypeAnnotation | null>(null);
  const [annotationChoisie, setAnnotationChoisie] = useState<number | null>(null);
  const [texteNouveau, setTexteNouveau] = useState('Texte');
  const [iconeNouvelle, setIconeNouvelle] = useState('vigi:orange:orages');
  const [reglagesTexte, setReglagesTexte] = useState<ReglagesAnnotation>({ couleur: '#ffffff', taille: 36, gras: true, fond: 'contour', police: 'impact' });
  const [tailleIcone, setTailleIcone] = useState(56);
  /** Prochaine flèche blanche (vers le nord-est) et prochain trait pointillé (noir). */
  const [angleFlecheBlanche, setAngleFlecheBlanche] = useState(45);
  const [reglagesTrait, setReglagesTrait] = useState({ couleur: '#111111', taille: 6 });
  /** Valeur et direction des prochaines rafales posées (tramontane / mistral par défaut : vent de nord-ouest). */
  const [rafaleNouvelle, setRafaleNouvelle] = useState('80');
  const [provenanceNouvelle, setProvenanceNouvelle] = useState(315);
  /** Altitude affichée sous les pictos de neige : par défaut pour toute la carte, et corrigée picto par picto (clé « période|code »). */
  const [altitudeNeige, setAltitudeNeige] = useState('');
  const [altitudes, setAltitudes] = useState<Record<string, string>>({});
  const [paletteOuvertePour, setPaletteOuvertePour] = useState<string | null>(null);
  const [pictosSelectionnes, setPictosSelectionnes] = useState<Set<string>>(new Set());
  const [modeMultiple, setModeMultiple] = useState(false);
  const [pied, setPied] = useState(habillage === 'catalan' ? 'www.alertes-meteo.com' : 'alertes-meteo.com');
  /** Date (titre) à gauche de la carte, bien visible ; d'office sur la carte catalane. */
  const [dateGauche, setDateGauche] = useState(habillage === 'catalan');
  const [deplacerMers, setDeplacerMers] = useState(false);
  const [resetMers, setResetMers] = useState(0);
  /** « La Manche » et « Mer du Nord » écrites sur la carte. */
  const [mersNord, setMersNord] = useState(true);
  /** Noms des mers figés : positions mémorisées au moment où l'on coche, puis fixes quel que soit le cadrage. */
  const [mersFigees, setMersFigees] = useState<PositionsMers | null>(null);
  const positionsMers = useRef<PositionsMers>({});
  /** « Réinitialiser » avec des noms figés : les noms reprennent leur place automatique (rapportée par leurs effets, qui passent
   *  avant celui-ci), puis sont figés de nouveau à cette place. */
  const refigerMers = useRef(false);
  useEffect(() => {
    if (!refigerMers.current || mersFigees != null) return;
    refigerMers.current = false;
    setMersFigees({ ...positionsMers.current });
  }, [mersFigees, resetMers]);
  const [afficherFleuves, setAfficherFleuves] = useState(true);
  /** Densité choisie dans le menu ; null = par défaut selon la zone (voir densiteFleuves). */
  const [densiteChoisie, setDensiteFleuves] = useState<DensiteFleuves | null>(null);
  const [opaciteFleuves, setOpaciteFleuves] = useState(100);
  const [afficherFleches, setAfficherFleches] = useState(true);
  const [afficherRelief, setAfficherRelief] = useState(true);
  const [reliefPourcent, setReliefPourcent] = useState(28);
  /** Fond de carte choisi ; nul = selon le zoom (relief NASA pour la France et les régions, photos IGN pour un département). */
  const [fondChoisi, setFondChoisi] = useState<Couche | null>(null);
  /** Style de fond (couleurs, dégradés, mer dessinée) ; nul = fond de carte en tuiles. */
  const [styleFond, setStyleFond] = useState<StyleFond | null>(null);
  const [enExport, setEnExport] = useState(false);
  const [erreurExport, setErreurExport] = useState<string | null>(null);

  const [facteur, setFacteur] = useState(1);
  const colonneRef = useRef<HTMLDivElement>(null);
  const carteRef = useRef<HTMLDivElement>(null);
  const racineRef = useRef<HTMLDivElement>(null);

  const zone = niveau === 'france' ? 'france' : niveau === 'region' ? `reg:${region}` : `dep:${departement}`;
  const enDepartement = niveau === 'departement';
  const seuilRafales = seuilChoisi ?? (enDepartement ? SEUIL_RAFALES_DEPARTEMENT : SEUIL_RAFALES_DEFAUT);
  // Département : tous les fleuves et les principales rivières (Têt, Tech, Agly pour le 66) ; France et région : les quatre grands fleuves.
  const densiteFleuves: DensiteFleuves = densiteChoisie ?? (enDepartement ? 'moyen' : 'faible');
  const nombreRafales: NombreRafales = choixRafales ?? (enDepartement ? 'toutes' : '4');
  const maxRafales = maximumRafales(nombreRafales);
  const dateISO = ajouterJours(aujourdhui, jour);
  // La tendance n'existe que pour les cartes de France ou de région qui montrent le mini et le maxi ; ailleurs, un seul jour.
  const tendancePossible = !enDepartement && (miniMaxiAM || periode === 'journee');
  const dureeEff: DureeTendanceCarte = tendancePossible ? duree : 1;
  const aJour = donnees?.modele === modele && donnees.dateISO === dateISO && (donnees.duree ?? 1) === dureeEff;
  const villesAJour = donneesVilles?.modele === modele && donneesVilles.dateISO === dateISO && donneesVilles.departement === departement;
  const depVue = enDepartement ? departement : null;

  // Paramètres mémorisés : tous les réglages (zone, modèle, tailles, rafales, fond, logo, textes à poser…), gardés dans le navigateur
  // et rétablis à la prochaine ouverture. Pas les prévisions ni les retouches faites sur la carte (voir « Figer la carte »).
  const [memoriser, setMemoriser] = useState(false);
  const [erreurMemo, setErreurMemo] = useState<string | null>(null);
  const parametres = JSON.stringify({ modele, modeleTouche, niveau, region, departement, densite, jeuPictos, theme, tailleIcones, tailleVent, periode, miniMaxi, duree, fond, niveauNoms, afficherNoms, seuilChoisi, choixRafales, styleVent, afficherRessenti, afficherLocIles, logoPresetId, pied, afficherFleuves, densiteChoisie, opaciteFleuves, afficherFleches, afficherRelief, reliefPourcent, fondChoisi, styleFond, altitudeNeige, reglagesTexte, tailleIcone, texteNouveau, iconeNouvelle, rafaleNouvelle, provenanceNouvelle, mersFigees, mersNord });
  useEffect(() => {
    if (compact) return;
    try {
      const brut = localStorage.getItem(cleParametres(reglages));
      if (!brut) return;
      const e = JSON.parse(brut) as Record<string, unknown>;
      if ('modele' in e) setModele(e.modele as never);
      if ('modeleTouche' in e) setModeleTouche(e.modeleTouche as never);
      if ('niveau' in e) setNiveau(e.niveau as never);
      if ('region' in e) setRegion(e.region as never);
      if ('departement' in e) setDepartement(e.departement as never);
      if ('densite' in e) setDensite(e.densite as never);
      // Thème gardé, sauf quand le menu du haut de la page règle toutes les cartes (ni le thème ni ses pictos dessinés).
      if ('theme' in e && !themeEnHaut) setTheme(e.theme as never);
      const pictosDeTheme = THEMES_CARTE.some((t) => t.id === e.jeuPictos);
      if ('jeuPictos' in e && e.jeuPictos !== jeuRef.current && !(themeEnHaut && pictosDeTheme)) changerJeuPictos(e.jeuPictos as JeuPictos);
      if ('tailleIcones' in e) setTailleIcones(e.tailleIcones as never);
      if ('tailleVent' in e) setTailleVent(e.tailleVent as never);
      if ('periode' in e) setPeriode(e.periode as never);
      if ('miniMaxi' in e) setMiniMaxi(e.miniMaxi as never);
      if (estDureeTendance(e.duree)) setDuree(e.duree);
      if ('fond' in e) setFond(e.fond as never);
      if ('niveauNoms' in e) setNiveauNoms(e.niveauNoms as never);
      if ('afficherNoms' in e) setAfficherNoms(e.afficherNoms as never);
      if ('seuilChoisi' in e) setSeuilChoisi(e.seuilChoisi as never);
      if ('choixRafales' in e) setChoixRafales(e.choixRafales as never);
      if ('styleVent' in e) setStyleVent(e.styleVent as never);
      if ('afficherRessenti' in e) setAfficherRessenti(e.afficherRessenti as never);
      if ('afficherLocIles' in e) setAfficherLocIles(e.afficherLocIles as never);
      if ('logoPresetId' in e) setLogoPresetId(e.logoPresetId as never);
      if ('pied' in e) setPied(e.pied as never);
      if ('afficherFleuves' in e) setAfficherFleuves(e.afficherFleuves as never);
      if ('densiteChoisie' in e) setDensiteFleuves(e.densiteChoisie as never);
      if ('opaciteFleuves' in e) setOpaciteFleuves(e.opaciteFleuves as never);
      if ('afficherFleches' in e) setAfficherFleches(e.afficherFleches as never);
      if ('afficherRelief' in e) setAfficherRelief(e.afficherRelief as never);
      if ('reliefPourcent' in e) setReliefPourcent(e.reliefPourcent as never);
      if ('fondChoisi' in e) setFondChoisi(e.fondChoisi as never);
      if ('styleFond' in e) setStyleFond(estStyleFond(e.styleFond) ? e.styleFond : null);
      if ('altitudeNeige' in e) setAltitudeNeige(e.altitudeNeige as never);
      if ('reglagesTexte' in e) setReglagesTexte(e.reglagesTexte as never);
      if ('tailleIcone' in e) setTailleIcone(e.tailleIcone as never);
      if ('texteNouveau' in e) setTexteNouveau(e.texteNouveau as never);
      if ('iconeNouvelle' in e) setIconeNouvelle(e.iconeNouvelle as never);
      if ('rafaleNouvelle' in e) setRafaleNouvelle(e.rafaleNouvelle as never);
      if ('provenanceNouvelle' in e) setProvenanceNouvelle(e.provenanceNouvelle as never);
      if ('mersNord' in e) setMersNord(e.mersNord as never);
      if ('mersFigees' in e) {
        const f = e.mersFigees as PositionsMers | null;
        setMersFigees(f);
        if (f) positionsMers.current = { ...f };
      }
      setMemoriser(true);
    } catch {
      // Sauvegarde illisible ou stockage bloqué : réglages par défaut.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (compact || !memoriser) return;
    const minuteur = setTimeout(() => {
      try {
        localStorage.setItem(cleParametres(reglages), parametres);
        setErreurMemo(null);
      } catch {
        setErreurMemo('Sauvegarde impossible dans ce navigateur (navigation privée ou stockage plein).');
      }
    }, 400);
    return () => clearTimeout(minuteur);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parametres, memoriser, compact]);
  function basculerMemoriser(actif: boolean) {
    setMemoriser(actif);
    if (actif) return;
    setErreurMemo(null);
    try {
      localStorage.removeItem(cleParametres(reglages));
    } catch {
      // rien à effacer
    }
  }

  // Carte figée : prévisions et retouches gardées dans le navigateur (même page fermée), plus de rechargement des prévisions.
  const [figee, setFigee] = useState(false);
  const [figeeLe, setFigeeLe] = useState<string | null>(null);
  const [erreurFiger, setErreurFiger] = useState<string | null>(null);
  useEffect(() => {
    if (compact) return;
    try {
      const brut = localStorage.getItem(cleCarteFigee(reglages));
      if (!brut) return;
      const e = JSON.parse(brut) as Record<string, unknown>;
      if (typeof e.dateISO !== 'string') return;
      if ('modele' in e) setModele(e.modele as never);
      if ('modeleTouche' in e) setModeleTouche(e.modeleTouche as never);
      if ('niveau' in e) setNiveau(e.niveau as never);
      if ('region' in e) setRegion(e.region as never);
      if ('departement' in e) setDepartement(e.departement as never);
      if ('densite' in e) setDensite(e.densite as never);
      if ('donneesVilles' in e) setDonneesVilles(e.donneesVilles as never);
      if ('jeuPictos' in e) setJeuPictos(e.jeuPictos as never);
      // Carte figée : son thème à elle (les anciennes sauvegardes le déduisent de leurs pictos), pas le thème du jour.
      setTheme('theme' in e ? (e.theme as never) : THEMES_CARTE.find((t) => t.id === e.jeuPictos)?.id ?? null);
      if ('tailleIcones' in e) setTailleIcones(e.tailleIcones as never);
      if ('periode' in e) setPeriode(e.periode as never);
      if ('miniMaxi' in e) setMiniMaxi(e.miniMaxi as never);
      if (estDureeTendance(e.duree)) setDuree(e.duree);
      if ('donnees' in e) setDonnees(e.donnees as never);
      if ('editions' in e) setEditions(e.editions as never);
      if ('fond' in e) setFond(e.fond as never);
      if ('niveauNoms' in e) setNiveauNoms(e.niveauNoms as never);
      if ('afficherNoms' in e) setAfficherNoms(e.afficherNoms as never);
      if ('seuilChoisi' in e) setSeuilChoisi(e.seuilChoisi as never);
      if ('choixRafales' in e) setChoixRafales(e.choixRafales as never);
      if ('styleVent' in e) setStyleVent(e.styleVent as never);
      if ('tailleVent' in e) setTailleVent(e.tailleVent as never);
      if ('afficherRessenti' in e) setAfficherRessenti(e.afficherRessenti as never);
      if ('afficherLocIles' in e) setAfficherLocIles(e.afficherLocIles as never);
      if ('logoPresetId' in e) setLogoPresetId(e.logoPresetId as never);
      if ('logoPersonnalise' in e) setLogoPersonnalise(e.logoPersonnalise as never);
      if ('titreManuel' in e) setTitreManuel(e.titreManuel as never);
      if ('sousTitreManuel' in e) setSousTitreManuel(e.sousTitreManuel as never);
      if ('moyennesManuelles' in e) setMoyennesManuelles(e.moyennesManuelles as never);
      if ('rafalesManuelles' in e) setRafalesManuelles(e.rafalesManuelles as never);
      if ('ventsDeplaces' in e) setVentsDeplaces(e.ventsDeplaces as never);
      if ('pictosDeplaces' in e) setPictosDeplaces(e.pictosDeplaces as never);
      if ('ajouts' in e) setAjouts(e.ajouts as never);
      if ('rafalesAjoutees' in e) setRafalesAjoutees(e.rafalesAjoutees as never);
      if ('annotations' in e) setAnnotations(e.annotations as never);
      if ('altitudeNeige' in e) setAltitudeNeige(e.altitudeNeige as never);
      if ('altitudes' in e) setAltitudes(e.altitudes as never);
      if ('pied' in e) setPied(e.pied as never);
      if ('afficherFleuves' in e) setAfficherFleuves(e.afficherFleuves as never);
      if ('densiteChoisie' in e) setDensiteFleuves(e.densiteChoisie as never);
      if ('opaciteFleuves' in e) setOpaciteFleuves(e.opaciteFleuves as never);
      if ('afficherFleches' in e) setAfficherFleches(e.afficherFleches as never);
      if ('afficherRelief' in e) setAfficherRelief(e.afficherRelief as never);
      if ('reliefPourcent' in e) setReliefPourcent(e.reliefPourcent as never);
      if ('fondChoisi' in e) setFondChoisi(e.fondChoisi as never);
      if ('mersNord' in e) setMersNord(e.mersNord as never);
      if ('styleFond' in e) setStyleFond(estStyleFond(e.styleFond) ? e.styleFond : null);
      if (Array.isArray(e.rafalesRetirees)) setRafalesRetirees(new Set(e.rafalesRetirees as string[]));
      if (Array.isArray(e.pictosRetires)) setPictosRetires(new Set(e.pictosRetires as string[]));
      setJour(Math.round((Date.parse(e.dateISO) - Date.parse(aujourdhui)) / 86400000));
      setFigeeLe(typeof e.figeeLe === 'string' ? e.figeeLe : null);
      setFigee(true);
    } catch {
      // Sauvegarde illisible ou stockage bloqué : carte normale.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!figee || compact) return;
    const minuteur = setTimeout(() => {
      try {
        localStorage.setItem(cleCarteFigee(reglages), JSON.stringify({ modele, modeleTouche, niveau, region, departement, densite, donneesVilles, jeuPictos, theme, tailleIcones, periode, miniMaxi, duree, donnees, editions, fond, niveauNoms, afficherNoms, seuilChoisi, choixRafales, styleVent, tailleVent, afficherRessenti, afficherLocIles, logoPresetId, logoPersonnalise, titreManuel, sousTitreManuel, moyennesManuelles, rafalesManuelles, ventsDeplaces, pictosDeplaces, ajouts, rafalesAjoutees, annotations, altitudeNeige, altitudes, pied, mersNord, afficherFleuves, densiteChoisie, opaciteFleuves, afficherFleches, afficherRelief, reliefPourcent, fondChoisi, styleFond, rafalesRetirees: [...rafalesRetirees], pictosRetires: [...pictosRetires], dateISO, figeeLe }));
        setErreurFiger(null);
      } catch {
        setErreurFiger('Sauvegarde impossible dans ce navigateur (navigation privée ou stockage plein, logo importé trop lourd ?).');
      }
    }, 400);
    return () => clearTimeout(minuteur);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modele, modeleTouche, niveau, region, departement, densite, donneesVilles, jeuPictos, theme, tailleIcones, periode, miniMaxi, duree, donnees, editions, fond, niveauNoms, afficherNoms, seuilChoisi, choixRafales, styleVent, tailleVent, afficherRessenti, afficherLocIles, logoPresetId, logoPersonnalise, titreManuel, sousTitreManuel, moyennesManuelles, rafalesManuelles, ventsDeplaces, pictosDeplaces, ajouts, rafalesAjoutees, annotations, altitudeNeige, altitudes, pied, mersNord, afficherFleuves, densiteChoisie, opaciteFleuves, afficherFleches, afficherRelief, reliefPourcent, fondChoisi, styleFond, rafalesRetirees, pictosRetires, dateISO, figee, compact, figeeLe]);
  function basculerFiger() {
    if (figee) {
      setFigee(false);
      setFigeeLe(null);
      setErreurFiger(null);
      try {
        localStorage.removeItem(cleCarteFigee(reglages));
      } catch {
        // rien à effacer
      }
    } else {
      setFigee(true);
      setFigeeLe(new Date().toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }));
    }
  }

  useEffect(() => {
    if (figee) return;
    // Modèle non publié pour cette zone (Harmonie 2 km hors du 66, ou en France / région) : AROME.
    if (!modeleDisponible(modele, depVue)) {
      setModele('arome');
      setErreur(null);
      return;
    }
    if (modeleTouche || !['arome', 'harmonie2km', 'moyenne'].includes(modele)) return;
    // Par défaut : Harmonie 2 km aujourd'hui sur le 66 (le plus fin) ; les autres jours, le modèle des réglages de la carte
    // (moyenne des modèles pour celle des Pyrénées-Orientales) s'il est disponible, sinon AROME.
    const reglage = reglages?.modele && modeleDisponible(reglages.modele, depVue) ? reglages.modele : 'arome';
    const defaut = jour === 0 ? modeleParDefautJ0(depVue) : reglage;
    if (modele !== defaut) {
      setModele(defaut);
      setErreur(null);
    }
  }, [depVue, jour, modele, modeleTouche, reglages?.modele, figee]);

  // Filet de sécurité : une tendance (réglage mémorisé, retour au modèle par défaut…) qui dépasse l'échéance du modèle passe au CEP.
  useEffect(() => {
    if (!figee && dureeEff > 1 && jour + dureeEff - 1 > ECHEANCE_MAX[modele]) setModele('cep');
  }, [figee, dureeEff, jour, modele]);

  useEffect(() => {
    if (figee || enDepartement || aJour || erreur) return;
    const controleur = new AbortController();
    // Tendance : un chargement par jour de la période, regroupés ensuite (un seul jour : la carte habituelle).
    Promise.all(
      joursDeLaTendance(dateISO, dureeEff).map((date) =>
        fetch(`/api/carte-meteo/previsions/?modele=${modele}&date=${date}`, { signal: controleur.signal }).then(async (r) => {
          if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { erreur?: string } | null)?.erreur ?? 'Prévisions momentanément indisponibles');
          return (await r.json()) as { points: PointCarte[] };
        })
      )
    )
      .then((jours) => {
        const points = agregerTendance(jours.map((j) => j.points));
        setDonnees({ modele, dateISO, points, ...(dureeEff > 1 && { duree: dureeEff }) });
        setEditions((prev) => ({ ...prev, ...construireEditions(points, jeuRef.current) }));
        setMoyennesManuelles({});
        setRafalesManuelles({});
        setRafalesRetirees(new Set());
        setVentsDeplaces({});
      })
      .catch((e: Error) => {
        if (e.name === 'AbortError') return;
        // AROME (18 h) et Harmonie (60 h) n'ont pas toujours le jour demandé : on passe au modèle suivant, puis au CEP.
        const suivant = SECOURS[modele];
        // Harmonie DMI 2 km choisi à la main : pas de repli silencieux sur AROME, on le dit.
        if (e.message.startsWith('Pas de prévision') && modele === 'harmonie2km' && modeleTouche) setErreur('Harmonie DMI 2 km ne couvre pas ce jour : choisissez AROME ou un autre jour.');
        else if (e.message.startsWith('Pas de prévision') && suivant) {
          setModele(suivant);
          // Le modèle par défaut (Harmonie 2 km aujourd'hui sur le 66) ne doit pas être reproposé aussitôt.
          setModeleTouche(true);
        }
        else setErreur(e.message.endsWith('.') ? e.message : `${e.message}.`);
      });
    return () => controleur.abort();
  }, [figee, enDepartement, aJour, erreur, modele, dateISO, dureeEff]);

  useEffect(() => {
    if (figee || !enDepartement || villesAJour || erreur) return;
    const controleur = new AbortController();
    fetch(`/api/carte-meteo/previsions/?modele=${modele}&date=${dateISO}&dep=${departement}`, { signal: controleur.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { erreur?: string } | null)?.erreur ?? 'Prévisions momentanément indisponibles');
        return r.json() as Promise<{ points: PointCarte[] }>;
      })
      .then((json) => {
        setDonneesVilles({ modele, dateISO, departement, points: json.points });
        setRafalesManuelles({});
        setRafalesRetirees(new Set());
        setVentsDeplaces({});
        setEditions((prev) => ({ ...prev, ...construireEditions(json.points, jeuRef.current) }));
      })
      .catch((e: Error) => {
        if (e.name === 'AbortError') return;
        // AROME (18 h) et Harmonie (60 h) n'ont pas toujours le jour demandé : on passe au modèle suivant, puis au CEP.
        const suivant = SECOURS[modele];
        // Harmonie DMI 2 km choisi à la main : pas de repli silencieux sur AROME, on le dit.
        if (e.message.startsWith('Pas de prévision') && modele === 'harmonie2km' && modeleTouche) setErreur('Harmonie DMI 2 km ne couvre pas ce jour : choisissez AROME ou un autre jour.');
        else if (e.message.startsWith('Pas de prévision') && suivant) {
          setModele(suivant);
          // Le modèle par défaut (Harmonie 2 km aujourd'hui sur le 66) ne doit pas être reproposé aussitôt.
          setModeleTouche(true);
        }
        else setErreur(e.message.endsWith('.') ? e.message : `${e.message}.`);
      });
    return () => controleur.abort();
  }, [figee, enDepartement, villesAJour, erreur, modele, dateISO, departement]);

  const contoursDep = useContours(FICHIERS_CONTOURS.departements);
  const fleuves = useFleuves(afficherFleuves);
  const contoursReg = useContours(fond === 'regions' ? FICHIERS_CONTOURS.regions : null);

  const codes = useMemo(() => codesDeLaZone(zone), [zone]);
  const selection = useMemo(() => new Set(codes), [codes]);

  const departementsAffiches = useMemo(
    () => (zone === 'france' || styleFond ? contoursDep : contoursDep.filter((c) => selection.has(c.code))),
    [contoursDep, selection, zone, styleFond]
  );
  const regionsAffichees = useMemo(() => {
    if (fond === 'aucun') return []; // liste vide : pas de contours (les départements ne sont alors tracés que par leur remplissage)
    if (fond !== 'regions' || enDepartement) return null;
    return niveau === 'france' ? contoursReg : contoursReg.filter((c) => normaliser(c.nom) === normaliser(region));
  }, [fond, enDepartement, niveau, contoursReg, region]);

  const formatExport = useFormatExport('origine', { compact: true });
  /** France : 960 × 720 (4:3) ; en 16:9, carte pleine largeur (1280 × 720) pour remplir tout le cadre. */
  const largeurFrance = formatExport.en16x9 ? LARGEUR_CARTE : LARGEUR_FRANCE;
  const vue = useMemo(() => {
    const boites = contoursDep
      .filter((c) => selection.has(c.code))
      .map((c) => c.boite);
    const boite = unirBoites(boites) ?? BOITE_FRANCE;
    if (zone === 'france') return ajusterVue(boite, zoneFranceLargeur(largeurFrance), 0.01);
    // Style de fond sur un département du littoral méditerranéen : bande de mer à droite (la mer apparaît toujours).
    if (zone.startsWith('dep:')) return ajusterVue(boite, styleFond && DEPARTEMENTS_MER_A_L_EST.includes(zone.slice(4)) ? { ...ZONE_DEPARTEMENT, droite: LARGEUR_CARTE - 170 } : ZONE_DEPARTEMENT, 0.02);
    return ajusterVue(boite, ZONE_UTILE);
  }, [contoursDep, selection, zone, styleFond, largeurFrance]);
  const couche = fondChoisi ?? coucheParDefaut(vue);

  const logoDefaut = useMemo(() => logoParDefaut(codes), [codes]);
  const logoId = logoPresetId ?? logoDefaut.id;
  const logoFondBlanc = !logoPersonnalise && LOGOS_PRESETS.find((l) => l.id === logoId)?.fondBlanc !== false;
  const logoUrl = logoPersonnalise ?? (LOGOS_PRESETS.find((l) => l.id === logoId)?.fichier || null);
  const hauteurLogo = zone === 'dep:66' ? HAUTEUR_LOGO_PO : HAUTEUR_LOGO;
  /** Carte de France : date et sous-titre en haut à gauche, logo en haut à droite. */
  const xTitreFrance = 28;
  const largeurLogo = Math.max(205, hauteurLogo);

  const enFrance = zone === 'france';
  const largeurCarte = enFrance ? largeurFrance : LARGEUR_CARTE;
  useEffect(() => {
    const colonne = colonneRef.current;
    if (!colonne) return;
    // La carte remplit sa colonne, agrandie au besoin.
    const ajuster = () => {
      setFacteur(colonne.clientWidth / largeurCarte);
    };
    const observateur = new ResizeObserver(ajuster);
    observateur.observe(colonne);
    window.addEventListener('resize', ajuster);
    return () => {
      observateur.disconnect();
      window.removeEventListener('resize', ajuster);
    };
  }, [largeurCarte]);
  const points = useMemo(() => {
    if (enDepartement) return donneesVilles?.departement === departement ? donneesVilles.points : [];
    return (donnees?.points ?? []).filter((p) => selection.has(p.code) && !(enFrance && MASQUES_FRANCE.has(p.code)));
  }, [enDepartement, donneesVilles, departement, donnees, selection, enFrance]);

  /**
   * Vue département : ramène vers l'intérieur un point (pixels de la carte) qui tombe en mer ou hors du département
   * (villes du littoral dont les coordonnées sortent du contour simplifié). Nul tant que les contours ne sont pas chargés.
   */
  const terre = useMemo(() => {
    if (!(enDepartement || enFrance) || typeof document === 'undefined' || contoursDep.length === 0) return null;
    const retenus = contoursDep.filter((c) => selection.has(c.code));
    const ctx = document.createElement('canvas').getContext('2d');
    const boite = unirBoites(retenus.map((c) => c.boite));
    if (!ctx || !boite) return null;
    // « Sur terre » = sur le territoire affiché (département sélectionné, ou toute la France) : un picto de ville frontalière ne
    // déborde pas sur le département voisin.
    const chemins = retenus.map((c) => new Path2D(c.d));
    const dedans = (x: number, y: number) => chemins.some((ch) => ctx.isPointInPath(ch, (x - vue.tx) / vue.echelle, (y - vue.ty) / vue.echelle));
    const centre = versEcran({ x: (boite.minX + boite.maxX) / 2, y: (boite.minY + boite.maxY) / 2 }, vue);
    // Le picto est à gauche de la température : son centre est ~0,7 em à gauche du centre du marqueur et son bord gauche ~1,8 em
    // (`decalagePicto` vaut 1,5 em). Les deux doivent être sur le territoire : un picto à cheval sur la côte est ramené vers l'intérieur.
    const surTerre = (qx: number, qy: number, decalagePicto: number) => dedans(qx - decalagePicto * 0.47, qy) && dedans(qx - decalagePicto * 1.2, qy);
    // Règle souple pour les positions de repli (anti-chevauchement) : le centre du picto sur la terre suffit, sinon les villes
    // du littoral (Le Barcarès, Saint-Cyprien…) n'auraient plus aucune place et disparaîtraient.
    const centreSurTerre = (qx: number, qy: number, decalagePicto: number) => dedans(qx - decalagePicto * 0.47, qy);
    // France entière : chaque point est ramené vers le centre de son propre département (une ville de Corse reste en Corse).
    const centreDe = (code: string) => {
      const c = enFrance ? retenus.find((r) => r.code === code) : undefined;
      return c ? versEcran({ x: (c.boite.minX + c.boite.maxX) / 2, y: (c.boite.minY + c.boite.maxY) / 2 }, vue) : centre;
    };
    // `souple` (villes retouchées à la main, ex. Bourg-Madame sur la frontière) : seul le centre du picto doit être sur le
    // territoire, sinon la ville est repoussée de plusieurs kilomètres vers l'intérieur.
    const ramener = (x: number, y: number, decalagePicto: number, code = '', souple = false) => {
      const centre = centreDe(code);
      const test = souple ? centreSurTerre : surTerre;
      let px = x;
      let py = y;
      // Le picto est à gauche du centre du marqueur (la température est à droite) : c'est lui qui doit être sur terre.
      for (let k = 0; k < 120 && !test(px, py, decalagePicto); k++) {
        const d = Math.hypot(centre.x - px, centre.y - py) || 1;
        px += ((centre.x - px) / d) * 3;
        py += ((centre.y - py) / d) * 3;
      }
      return { x: px, y: py };
    };
    return { ramener, surTerre, centreSurTerre };
  }, [enDepartement, enFrance, contoursDep, selection, vue]);

  const valeurPrincipale = (code: string): number | null => {
    const e = editions[code];
    return e ? nombre(tempDe(e, periode, miniMaxiAM)) : null;
  };

  /** Rafale affichée : la valeur corrigée à la main si c'est un nombre (elle donne aussi la couleur), sinon celle du modèle. */
  const rafaleAffichee = (code: string, modele: number) => {
    const manuelle = Number(rafalesManuelles[`${periode}|${code}`]?.replace(',', '.'));
    return rafalesManuelles[`${periode}|${code}`]?.trim() && Number.isFinite(manuelle) ? Math.round(manuelle) : modele;
  };

  const rafaleDe = (p: PointCarte) => (periode === 'matin' ? p.rafaleMatin : periode === 'apres-midi' ? p.rafaleApresMidi : periode === 'soiree' ? p.rafaleSoiree ?? null : periode === 'nuit' ? p.rafaleNuit ?? null : p.rafaleJournee);
  /** Rafale des îles du département, arrondie de 5 en 5, si elle dépasse nettement celle affichée (texteRafaleIles). */
  const locIles = (p: PointCarte, terre: number) => {
    const iles = periode === 'matin' ? p.rafaleIlesMatin : periode === 'apres-midi' ? p.rafaleIlesApresMidi : periode === 'soiree' ? p.rafaleIlesSoiree : periode === 'nuit' ? p.rafaleIlesNuit : p.rafaleIlesJournee;
    const cinq = iles == null ? null : Math.round(iles / 5) * 5;
    return texteRafaleIles(terre, cinq) ? cinq : null;
  };
  const ventDe = (p: PointCarte) => (periode === 'matin' ? p.ventMatin : periode === 'apres-midi' ? p.ventApresMidi : periode === 'soiree' ? p.ventSoiree ?? null : periode === 'nuit' ? p.ventNuit ?? null : p.ventJournee);

  /**
   * Codes des points dont la rafale est signalée : au plus `maxRafales`, les plus fortes à partir du seuil. En France, d'abord la
   * plus forte de chaque zone de vent (ZONES_VENT) : la tramontane ou le mistral ne disparaissent plus derrière quatre pastilles de
   * la même tempête atlantique. Puis on complète avec les plus fortes restantes.
   */
  const plusFortesRafales = (liste: PointCarte[]) => {
    const triees = liste
      .map((p) => ({ p, r: rafaleDe(p) }))
      .filter((x): x is { p: PointCarte; r: number } => x.r != null && x.r >= seuilRafales)
      // Disposition de référence (France « Moyen ») : seuls ses points ont un picto ; une rafale ailleurs (Bastia) serait perdue.
      .filter((x) => !(enFrance && periode !== 'journee' && !miniMaxiAM) || CAPTURE_FRANCE.some((c) => c.code === x.p.code))
      .sort((a, b) => b.r - a.r);
    if (!enFrance || !Number.isFinite(maxRafales)) return new Set(triees.slice(0, maxRafales).map((x) => x.p.code));
    const retenues: PointCarte[] = [];
    const zones = new Set<string>();
    for (const { p } of triees) {
      if (retenues.length >= maxRafales || zones.has(zoneVent(p.code))) continue;
      retenues.push(p);
      zones.add(zoneVent(p.code));
    }
    for (const { p } of triees) if (retenues.length < maxRafales && !retenues.includes(p)) retenues.push(p);
    return new Set(retenues.map((p) => p.code));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const codesRafales = useMemo(() => plusFortesRafales(points), [points, periode, seuilRafales, maxRafales, enFrance, miniMaxiAM]);

  /**
   * France entière : les points sont posés sur une grille régulière (lignes décalées d'une demi-case) limitée au territoire,
   * donc à égale distance les uns des autres ; chaque nœud affiche les valeurs du département le plus proche encore libre.
   * Reste nul tant que les contours ne sont pas chargés (rendu serveur) : on retombe alors sur les départements de référence.
   */
  // France (matin, après-midi) : disposition et style de la carte de référence (CAPTURE_FRANCE ; une partie en « Léger »,
  // des ajouts en « Élevé »). La journée, avec mini et maxi empilés, garde la grille habituelle (deux valeurs ne tiennent pas
  // entre les points de la capture).
  const modeCapture = enFrance && periode !== 'journee' && !miniMaxiAM;
  const grilleFrance = useMemo(() => {
    if (!enFrance || typeof document === 'undefined' || points.length === 0 || contoursDep.length === 0) return null;
    // Disposition fixe de la carte de référence (pas de grille). L'ordre compte : il est aussi celui du placement.
    if (modeCapture) {
      const fixe = new Map<string, { x: number; y: number }>();
      const liste = densite === 'leger' ? [...CAPTURE_FRANCE, ...AJOUTS_ELEVE].filter((c) => LEGER_FRANCE.has(c.code)) : densite === 'eleve' ? [...CAPTURE_FRANCE, ...AJOUTS_ELEVE] : CAPTURE_FRANCE;
      for (const c of liste) if (points.some((p) => p.code === c.code)) fixe.set(c.code, versEcran(versMonde(c.lat, c.lon), vue));
      return fixe;
    }
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return null;
    const chemins = contoursDep.map((c) => new Path2D(c.d));
    const dans = (x: number, y: number) => {
      const wx = (x - vue.tx) / vue.echelle;
      const wy = (y - vue.ty) / vue.echelle;
      return chemins.some((ch) => ctx.isPointInPath(ch, wx, wy));
    };
    const [dx, dy] = GRILLE_FRANCE[densite];
    const libres = points.map((p) => ({ code: p.code, ...versEcran(versMonde(coordsDe(p).lat, coordsDe(p).lon), vue) }));
    const resultat = new Map<string, { x: number; y: number }>();
    let ligne = 0;
    for (let y = 40; y < HAUTEUR_CARTE - 20; y += dy, ligne++) {
      for (let x = 30 + (ligne % 2) * (dx / 2); x < largeurCarte - 30; x += dx) {
        if (!dans(x, y)) continue;
        let meilleur = -1;
        let distance = Infinity;
        libres.forEach((l, i) => {
          const d = Math.hypot(l.x - x, l.y - y);
          if (d < distance) { distance = d; meilleur = i; }
        });
        if (meilleur < 0 || distance > dx * 1.4) continue;
        resultat.set(libres[meilleur].code, { x, y });
        libres.splice(meilleur, 1);
      }
    }
    // Zones désertes (Corse, bords, trous de la grille) : un point au centre de chaque département resté sans voisin proche.
    const loin = (x: number, y: number) =>
      [...resultat.values()].every((n) => ((n.x - x) / dx) ** 2 + ((n.y - y) / dy) ** 2 >= 0.55);
    for (const l of [...libres].sort((a, b) => Number(b.code.startsWith('2')) - Number(a.code.startsWith('2')))) {
      if (!dans(l.x, l.y) || !loin(l.x, l.y)) continue;
      resultat.set(l.code, { x: l.x, y: l.y });
    }
    // La Corse doit toujours avoir au moins un point.
    if (!['2A', '2B'].some((c) => resultat.has(c))) {
      const corse = points.find((q) => q.code === '2A' || q.code === '2B');
      if (corse) resultat.set(corse.code, versEcran(versMonde(coordsDe(corse).lat, coordsDe(corse).lon), vue));
    }
    // Villes imposées (Montpellier, Marseille, Paris, Lille…) : à leur vraie position ; les nœuds de la grille trop proches s'effacent.
    for (const v of VILLES_IMPOSEES) {
      if (!points.some((q) => q.code === v.code)) continue;
      const pos = versEcran(versMonde(v.lat, v.lon), vue);
      for (const [code, n] of [...resultat]) if (code !== v.code && !VILLES_IMPOSEES.some((o) => o.code === code) && ((n.x - pos.x) / dx) ** 2 + ((n.y - pos.y) / dy) ** 2 < 0.8) resultat.delete(code);
      resultat.set(v.code, pos);
    }
    // Rafales à signaler : un département absent de la grille prend la place du nœud voisin (sinon ses rafales n'apparaîtraient pas).
    for (const code of Number.isFinite(maxRafales) ? codesRafales : []) {
      if (resultat.has(code)) continue;
      const p = points.find((q) => q.code === code);
      if (!p) continue;
      const pos = versEcran(versMonde(coordsDe(p).lat, coordsDe(p).lon), vue);
      const proche = (n: { x: number; y: number }) => ((n.x - pos.x) / dx) ** 2 + ((n.y - pos.y) / dy) ** 2 < 0.8;
      // Une ville imposée (Perpignan, Marseille…) tout près : on ne force pas ce département, sinon les deux pictos se gênent et
      // l'un est repoussé loin de sa place (l'Aude, juste au-dessus de Perpignan, poussait les Pyrénées-Orientales vers le Tarn).
      if (VILLES_IMPOSEES.some((o) => o.code !== code && resultat.has(o.code) && proche(resultat.get(o.code)!))) continue;
      for (const [c, n] of [...resultat]) if (!VILLES_IMPOSEES.some((o) => o.code === c) && !codesRafales.has(c) && proche(n)) resultat.delete(c);
      resultat.set(code, pos);
    }
    return resultat;
  }, [enFrance, points, contoursDep, vue, densite, codesRafales, maxRafales, modeCapture]);

  /** Points affichés : les plus répartis selon la densité, plus toujours les extrêmes et les rafales à signaler. */
  const pointsAffiches = useMemo(() => {
    if (points.length === 0) return points;
    if (grilleFrance) {
      // Dans l'ordre de la grille : en « Élevé », les points de référence sont placés avant les ajouts.
      const rang = new Map([...grilleFrance.keys()].map((code, i) => [code, i]));
      return points.filter((p) => grilleFrance.has(p.code)).sort((a, b) => rang.get(a.code)! - rang.get(b.code)!);
    }
    const reglage = DENSITES[densite];
    // Vue département : les plus grandes villes, en écartant celles trop proches d'une ville déjà choisie (leurs
    // pictos se chevaucheraient). On garde la plus grande distance minimale qui permet d'atteindre le nombre voulu.
    const choisirVilles = (nombreVoulu: number): string[] => {
      // Les villes sont triées par population : on part de la plus grande, puis on ajoute à chaque fois celle qui comble le
      // mieux les zones vides (grande distance aux villes déjà choisies, pondérée par la taille de la ville).
      const candidates = points.map((p, rang) => ({ code: p.code, fixe: p.prioritaire === true, rang: rangGrandeVille(p.nom, departement), poids: 1 / (1 + rang) ** 0.1, ...versMonde(coordsDe(p).lat, coordsDe(p).lon) }));
      for (const seuil of [DISTANCE_MIN_VILLES, 78, 66, 55, 45, 0]) {
        const choisies = [...candidates.slice(0, 1), ...candidates.slice(1).filter((c) => c.fixe)];
        const distance = (c: (typeof candidates)[number]) => Math.min(...choisies.map((o) => Math.hypot(o.x - c.x, o.y - c.y) * vue.echelle));
        // Les grandes villes du département d'abord (sauf liste réglée à la main), puis celles qui comblent les vides.
        if (!candidates.some((c) => c.fixe)) {
          for (const c of candidates.filter((x) => x.rang < Infinity).sort((a, b) => a.rang - b.rang)) if (choisies.length < nombreVoulu && !choisies.includes(c) && distance(c) >= Math.min(seuil, 60)) choisies.push(c);
        }
        while (choisies.length < nombreVoulu) {
          let meilleure: (typeof candidates)[number] | null = null;
          let score = -1;
          for (const c of candidates) {
            if (choisies.includes(c)) continue;
            const d = distance(c);
            if (d < seuil || d * c.poids <= score) continue;
            meilleure = c;
            score = d * c.poids;
          }
          if (!meilleure) break;
          choisies.push(meilleure);
        }
        if (choisies.length >= nombreVoulu || seuil === 0) return choisies.map((c) => c.code);
      }
      return [];
    };
    const repartis = (liste: PointCarte[]) => ordreRepartition(liste.map((p) => ({ code: p.code, ...versMonde(coordsDe(p).lat, coordsDe(p).lon) })));
    // France : les départements de référence d'abord (répartis de façon à pouvoir couper pour « Léger »), puis les autres.
    const ordreFrance = (): string[] => {
      if (!enFrance) return repartis(points);
      const reference = points.filter((p) => REFERENCE_FRANCE.includes(p.code));
      return [...repartis(reference), ...repartis(points.filter((p) => !REFERENCE_FRANCE.includes(p.code)))];
    };
    const cible = enDepartement ? reglage.villes + (AJUSTEMENT_VILLES[departement]?.[densite] ?? 0) : enFrance ? Math.round(REFERENCE_FRANCE.length * COEFFICIENT_FRANCE[densite]) : Math.max(1, Math.ceil(reglage.part * points.length));
    // Candidats en réserve : si le placement sans chevauchement écarte un marqueur, le suivant le remplace.
    const ordre = enDepartement
      ? choisirVilles(cible + 4)
      : ordreFrance();
    const candidats = ordre.slice(0, enDepartement ? ordre.length : Math.min(ordre.length, Math.ceil(cible * 1.4)));
    const gardes = new Set(candidats);
    const valeurs = points
      .map((p) => ({ code: p.code, v: valeurPrincipale(p.code) }))
      .filter((x): x is { code: string; v: number } => x.v != null);
    if (!enDepartement && valeurs.length > 1) {
      gardes.add(valeurs.reduce((a, b) => (b.v > a.v ? b : a)).code);
      gardes.add(valeurs.reduce((a, b) => (b.v < a.v ? b : a)).code);
    }
    // France et régions : les rafales à signaler sont toujours affichées. Département : seulement parmi les villes choisies.
    if (!enDepartement) codesRafales.forEach((code) => gardes.add(code));
    // Triés par priorité (réserve en dernier) : le placement et la coupe au nombre voulu suivent cet ordre.
    const rang = new Map(candidats.map((c, i) => [c, i]));
    return points.filter((p) => gardes.has(p.code)).sort((a, b) => (rang.get(a.code) ?? -1) - (rang.get(b.code) ?? -1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, enDepartement, densite, editions, periode, codesRafales, vue, grilleFrance, miniMaxiAM]);

  const nomsVisibles = afficherNoms;
  const echelleFrance = modeCapture && densite === 'eleve' ? ECHELLE_FRANCE_ELEVE : ECHELLE_FRANCE;
  const echelleMarqueurs = enFrance ? echelleFrance : Math.min(enDepartement ? 1.15 : 1.2, Math.max(0.7, vue.echelle * 1.4));

  const marqueurs: Marqueur[] = useMemo(() => {
    const reglage = DENSITES[densite];
    const cible = grilleFrance ? Infinity : enDepartement ? reglage.villes + (AJUSTEMENT_VILLES[departement]?.[densite] ?? 0) : enFrance ? Math.round(REFERENCE_FRANCE.length * COEFFICIENT_FRANCE[densite]) : Math.max(1, Math.ceil(reglage.part * points.length));
    // Vue département : plus chaud, plus froid et rafales se jugent parmi les villes visées, pas parmi la réserve.
    const reference = enDepartement ? pointsAffiches.slice(0, cible) : pointsAffiches;
    const valeurs = pointsAffiches.map((p) => valeurPrincipale(p.code));
    const numeriques = reference.map((p) => valeurPrincipale(p.code)).filter((v): v is number => v != null);
    // Maxi en rouge, mini en bleu : toutes les villes à la valeur la plus haute (ou la plus basse), même à égalité ;
    // rien ne se détache seulement si toutes les valeurs sont égales.
    const max = numeriques.length > 1 ? Math.max(...numeriques) : null;
    const min = numeriques.length > 1 ? Math.min(...numeriques) : null;
    const plusChaud = max != null && max !== min ? max : null;
    const plusFroid = min != null && max !== min ? min : null;
    // Toutes les rafales : y compris celles des villes de réserve, qui peuvent remplacer une ville sans place.
    const rafalesSignalees = enDepartement ? plusFortesRafales(maxRafales === Infinity ? pointsAffiches : reference) : codesRafales;
    // Distance (px) du centre du picto au centre du marqueur, pour les tests « sur la terre » (France : pictos plus petits).
    const decalagePicto = (enFrance ? 1.2 : 1.5) * 22 * echelleMarqueurs * (tailleIcones / 100);
    // France « Moyen » : points à la place exacte de la carte de référence (ni rapprochement de la terre, ni décalage).
    const dispositionFixe = modeCapture && grilleFrance != null;
    const bruts: Marqueur[] = pointsAffiches.map((p, i) => {
      const e = editions[p.code];
      const brut = grilleFrance?.get(p.code) ?? versEcran(versMonde(coordsDe(p).lat, coordsDe(p).lon), vue);
      const { x, y } = terre && !dispositionFixe ? terre.ramener(brut.x, brut.y, decalagePicto, p.code, enDepartement && p.placeExacte === true) : brut;
      const rafale = rafaleDe(p);
      const v = valeurs[i];
      return {
        code: p.code,
        x,
        y,
        nom: niveauNoms === 'ville' ? p.ville ?? CHEF_LIEU_PAR_DEPARTEMENT[p.code] ?? p.nom : p.nom,
        // Carte de France : la ville du picto, puis le département (« Marseille — Bouches-du-Rhône »).
        infoBulle: p.ville && p.ville !== p.nom ? `${p.ville} — ${p.nom}` : undefined,
        picto: pictoDe(e, periode),
        valeur: e ? tempDe(e, periode, miniMaxiAM) : '',
        mini: periode === 'journee' || miniMaxiAM ? e?.mini ?? '' : null,
        // Rafale arrondie de 5 en 5 km/h pour l'affichage.
        rafale: rafalesSignalees.has(p.code) && rafale != null && !rafalesRetirees.has(`${periode}|${p.code}`) ? rafaleAffichee(p.code, Math.round(rafale / 5) * 5) : null,
        rafaleTexte: rafalesManuelles[`${periode}|${p.code}`],
        // Direction choisie à la main (rose des vents au clic sur la rafale) : prioritaire, flèche affichée même sans l'option.
        direction: rafalesManuelles[`${periode}|${p.code}|dir`] ? angleFleche(Number(rafalesManuelles[`${periode}|${p.code}|dir`])) : afficherFleches ? angleFleche(periode === 'matin' ? p.directionRafaleMatin : periode === 'apres-midi' ? p.directionRafaleApresMidi : periode === 'soiree' ? p.directionRafaleSoiree ?? null : periode === 'nuit' ? p.directionRafaleNuit ?? null : p.directionRafaleJournee) : null,
        // Ressenti avec la température affichée (donc modifiable) et le vent moyen à l'heure de la rafale maximale.
        ressenti: afficherRessenti && rafalesSignalees.has(p.code) && rafale != null ? calculerRessenti(v, ventDe(p)) : null,
        rafaleLoc: afficherLocIles && enFrance && rafalesSignalees.has(p.code) && rafale != null && !rafalesRetirees.has(`${periode}|${p.code}`) ? locIles(p, Math.round(rafale / 5) * 5) : null,
        ton: periode !== 'journee' && v != null ? (v === plusChaud ? 'chaud' : v === plusFroid ? 'froid' : null) : null,
      };
    });

    // Jamais de chevauchement : un marqueur gênant est décalé au plus près, ou écarté s'il n'y a plus de place.
    // Le logo, la date et les moyennes sont des obstacles (positions de la mise en page, voir globals.css).
    const em = 22 * echelleMarqueurs;
    const logoDroite = 29 + Math.max(205, hauteurLogo);
    const moyennesGauche = largeurCarte - 29 - LARGEUR_MOYENNES - DECALAGE_MOYENNES;
    const obstacles: Rect[] = [
      enFrance ? { x: largeurCarte - 28 - largeurLogo, y: 21, w: largeurLogo, h: hauteurLogo + 1 } : { x: 29, y: HAUTEUR_CARTE - 21 - hauteurLogo - 1, w: logoDroite - 29, h: hauteurLogo + 1 },
      enFrance ? { x: xTitreFrance, y: 6, w: 410, h: 67 } : { x: largeurCarte - 28 - 460, y: 6, w: 460, h: 67 },
      ...(!enFrance && habillage === 'catalan' ? [{ x: 0, y: 0, w: 560, h: 150 }] : []),
      ...(pied ? [{ x: 29, y: HAUTEUR_CARTE - 36, w: 300, h: 36 }] : []),
      ...(enFrance ? [{ x: moyennesGauche, y: 305, w: LARGEUR_MOYENNES, h: 125 }] : []),
    ];
    const elements = bruts.map((m, i) => {
      // Dimensions mesurées dans le rendu : picto ≈ 2,35 em de large + température ≈ 2,4 em ; 1,8 em de haut
      // (3,4 em avec mini et maxi empilés) ; pastille de rafale ≈ 1 em ; étiquette de nom ≈ 0,3 em par lettre.
      const gros = enDepartement ? 0.6 : 0; // pictos 1,6 fois plus grands : +1,4 em de large, +1,1 em de haut
      // Régions et départements : températures 15 % et pictos 5 % plus grands (`.cmap-local`).
      const kPicto = (enFrance ? 1 : enDepartement ? ECHELLE_PICTO_DEPARTEMENT : ECHELLE_PICTO_LOCAL) * (tailleIcones / 100);
      const kTemp = enFrance ? 1 : enDepartement ? ECHELLE_TEMP_DEPARTEMENT : ECHELLE_TEMP_LOCAL;
      // Régions et départements : « ° » après la température (+0,4 em sur une ligne simple).
      const largeurLigne = 2.35 * (1 + gros) * kPicto + (m.mini == null ? (enFrance ? 1.85 : 2.25) : 2.55) * kTemp;
      // Vue département : la température dépasse un peu la largeur mesurée (« ° » compris) et les pictos agrandis débordent : marge en plus,
      // sinon le nuage d'une ville cache la température de sa voisine.
      const margeDep = enDepartement ? 0.9 * em * Math.max(1, tailleIcones / 100) : 0;
      const demiLargeur = (Math.max(largeurLigne * em, nomsVisibles ? m.nom.length * 0.32 * em : 0) + 4 + margeDep) / 2;
      // Un picto image (1,3 × 1,7 ≈ 2,2 em) est un peu plus haut qu'un emoji (≈ 1,8 em).
      const hautLigne = Math.max((m.mini != null ? 3.4 * kTemp : 2.6 * kPicto) + gros * 1.8 * kPicto, estPictoImage(m.picto) ? 2.3 * (1 + gros) * kPicto : 0);
      // La rafale n'en fait plus partie : elle est placée ensuite, là où il y a de la place, sans déplacer le picto.
      const hauteur = hautLigne * em + (enDepartement ? 0.4 * em : 0);
      // Disposition fixe (style de la capture) : picto centré sur le point, température au-dessus, un peu à droite.
      if (dispositionFixe) {
        const lignes = m.mini == null ? 1 : 2;
        // Dimensions mesurées à la taille de pictos de 100 % : elles suivent le curseur « Taille des pictos » (sinon les pictos agrandis
        // se chevauchent et cachent la température du voisin).
        const kf = Math.max(1, tailleIcones / 100);
        const hautTexte = ((1.32 + 0.98 * (lignes - 1)) * kf) * em + (nomsVisibles ? 0.9 * em : 0);
        return {
          code: m.code,
          x: m.x,
          y: m.y,
          // Mesuré dans le rendu (picto 1,13 em, température 0,72 em, agrandis de 30 % par `.cmap-capture`) : dessin du picto
          // ±0,74 em ; température de -0,22 à 1,27 em (« ° » compris) en x, de 1,32 à 0,42 em au-dessus du centre.
          gauche: 0.74 * kf * em,
          droite: 1.27 * kf * em,
          haut: hautTexte,
          bas: 0.74 * kf * em,
          // Forme en « L » : un voisin peut se loger sous la température ou au-dessus du picto à gauche (avec le seul rectangle
          // englobant, la moitié des points de la carte de référence étaient repoussés, jusqu'à 80 px, ou écartés).
          parties: [
            { gauche: 0.74 * kf * em, haut: 0.74 * kf * em, droite: 0.74 * kf * em, bas: 0.74 * kf * em },
            { gauche: 0.22 * kf * em, haut: hautTexte, droite: 1.27 * kf * em, bas: -0.42 * kf * em },
          ],
          // Villes imposées (Perpignan, Montpellier, Marseille, Paris, Lille) : jamais déplacées.
          // Villes ajoutées en « Élevé » : après les points de référence, et seulement près de leur ville.
          priorite: VILLES_IMPOSEES.some((v) => v.code === m.code) ? -1 : CODES_AJOUTS_ELEVE.has(m.code) ? 3 : 2,
        };
      }
      return {
        code: m.code,
        x: m.x,
        y: m.y,
        gauche: demiLargeur,
        droite: demiLargeur,
        haut: hauteur / 2 + (nomsVisibles ? 0.9 * em : 0),
        bas: hauteur / 2,
        // Rafales signalées en petit nombre : prioritaires (jamais écartées). « Toutes » : elles suivent simplement les pictos affichés.
        // Vue département : les villes sont déjà choisies, la rafale ne change pas l'ordre de placement (sinon une ville
        // venteuse prend la place d'une autre et des pictos disparaissent dès qu'on affiche les rafales).
        // France : les villes imposées (Perpignan, Montpellier, Marseille, Paris, Lille) sont placées en tout premier, à leur place :
        // elles ne sont jamais écartées ni repoussées par un picto voisin.
        // Département : une ville de réserve à la valeur extrême ne passe pas devant les villes visées (Opoul-Périllos à 19°
        // prenait la place de Rivesaltes et du Barcarès, puis était elle-même coupée au nombre voulu).
        priorite: enDepartement ? (m.ton != null && i < cible ? 1 : 2) : enFrance && VILLES_IMPOSEES.some((v) => v.code === m.code) ? -1 : m.rafale != null && Number.isFinite(maxRafales) ? 0 : m.ton != null || m.rafale != null ? 1 : 2,
      };
    });
    // Taille de la pastille de rafale d'un marqueur (plus petite sous SEUIL_VENT_REDUIT).
    const tailleVentDe = (m: Marqueur) => {
      const reduit = (m.rafale ?? 0) < SEUIL_VENT_REDUIT;
      const k = (reduit ? ECHELLE_VENT_REDUIT : 1) * em * (tailleVent / 100);
      return { reduit, w: LARGEUR_VENT[styleVent] * k, h: (HAUTEUR_VENT[styleVent] + (m.ressenti != null ? HAUTEUR_RESSENTI : 0) + (m.rafaleLoc != null ? HAUTEUR_RESSENTI : 0)) * k };
    };
    // France et départements : aucune position de repli en mer (le décalage anti-chevauchement reste sur la terre).
    // Disposition fixe : chaque point reste à sa place de la carte de référence, sauf s'il touche un voisin ; il est alors
    // décalé du strict nécessaire (3,2 em au plus), sans test « sur la terre » (les points de la capture sont déjà sur terre).
    const places = dispositionFixe
      ? placerSansChevauchement(elements, obstacles, { largeur: largeurCarte, hauteur: HAUTEUR_CARTE }, 3.2 * em)
      : placerSansChevauchement(elements, obstacles, { largeur: largeurCarte, hauteur: HAUTEUR_CARTE }, (enDepartement ? 4 : 2.4) * em, (e, x, y) =>
          !terre || terre.centreSurTerre(x, y, decalagePicto)
        );
    // On s'arrête au nombre voulu : les candidats en réserve ne servent qu'à remplacer ceux qui n'ont pas trouvé de place.
    // France et régions : les extrêmes et les rafales à signaler sont toujours gardés (et comptent dans le total).
    // Vue département : après décalage anti-chevauchement, un picto qui se retrouve en mer est écarté (une ville de réserve le remplace).
    const placesOk = bruts.filter((m) => {
      const pos = places.get(m.code);
      return pos != null && (dispositionFixe || !terre || terre.centreSurTerre(pos.x, pos.y, decalagePicto));
    });
    const imposes = new Set(enDepartement ? [] : placesOk.filter((m) => m.rafale != null || m.ton != null).map((m) => m.code));
    let restantes = Math.max(0, cible - imposes.size);
    const retenus = placesOk.filter((m) => imposes.has(m.code) || restantes-- > 0).map((m) => ({ ...m, ...places.get(m.code)! }));

    // Pyrénées-Orientales : chaque ville prend la place voulue la plus proche de sa position calculée (les plus proches d'abord).
    // À faire avant de poser les rafales : sinon leurs pastilles, calculées pour l'ancienne position, se chevauchent.
    if (zone === 'dep:66' && !grilleFrance) {
      const paires = retenus.flatMap((m, i) => PLACES_PO.map((c, j) => ({ i, j, d: Math.hypot(m.x - c.x, m.y - c.y) })));
      const villes = new Set<number>();
      const pris = new Set<number>();
      for (const { i, j, d } of paires.sort((a, b) => a.d - b.d)) {
        if (d > 260 || villes.has(i) || pris.has(j)) continue;
        Object.assign(retenus[i], PLACES_PO[j]);
        villes.add(i);
        pris.add(j);
      }
    }

    // Indicateurs de rafale : sous le picto de préférence, sinon à côté ou au-dessus, sans chevaucher pictos, textes ni autres rafales.
    const elementDe = new Map(elements.map((e) => [e.code, e]));
    const rectsMarqueurs = new Map(
      retenus.map((m) => {
        const e = elementDe.get(m.code)!;
        return [m.code, { x: m.x - e.gauche, y: m.y - e.haut, w: e.gauche + e.droite, h: e.haut + e.bas } as Rect];
      })
    );
    // Les rafales ajoutées à la main sont posées par l'utilisateur : les pastilles automatiques les évitent.
    const ajouteesIci = rafalesAjoutees
      .filter((r) => r.zone === zone)
      .map((r) => {
        const k = (valeurRafaleSaisie(r.texte) < SEUIL_VENT_REDUIT ? ECHELLE_VENT_REDUIT : 1) * em * (tailleVent / 100);
        const w = LARGEUR_VENT[styleVent] * k;
        const h = HAUTEUR_VENT[styleVent] * k;
        return { x: r.x - w / 2, y: r.y - h / 2, w, h };
      });
    const occupes: Rect[] = [...obstacles, ...rectsMarqueurs.values(), ...ajouteesIci];
    // Deux pastilles de rafale ne se touchent jamais : au moins ~0,7 em entre elles (4 px avec le reste).
    const pastilles: Rect[] = [];
    const MARGE_PASTILLES = 0.7 * em;
    const touche = (r: Rect, o: Rect, marge: number) => r.x < o.x + o.w + marge && r.x + r.w + marge > o.x && r.y < o.y + o.h + marge && r.y + r.h + marge > o.y;
    const libre = (r: Rect) =>
      r.x >= 2 && r.y >= 2 && r.x + r.w <= largeurCarte - 2 && r.y + r.h <= HAUTEUR_CARTE - 2 &&
      !occupes.some((o) => touche(r, o, 4)) && !pastilles.some((o) => touche(r, o, MARGE_PASTILLES));
    // Les plus fortes d'abord : ce sont elles qui gardent la meilleure place.
    const avecVent = retenus.filter((m) => m.rafale != null).sort((a, b) => (b.rafale ?? 0) - (a.rafale ?? 0));
    const positions = new Map<string, { dx: number; dy: number; reduit: boolean }>();
    for (const m of avecVent) {
      const { reduit, w, h } = tailleVentDe(m);
      const e = elementDe.get(m.code)!;
      // La pastille est toujours collée à son picto (dessous de préférence, sinon dessus, à droite ou à gauche) : on ne la pose jamais
      // ailleurs, sinon on ne sait plus à quel picto elle appartient. Le rectangle du picto est retiré des zones occupées
      // le temps de la recherche ; faute de place, c'est le picto qui se décale un peu avec sa pastille (jusqu'à ~4 em).
      // Places collées au picto, par ordre de préférence : dessous, dessus, puis à droite ou à gauche (à hauteur du picto).
      const collees: [number, number][] = [
        [0, e.bas + h / 2 + 2],
        [0, -(e.haut + h / 2 + 2)],
        [e.droite + w / 2 + 2, 0],
        [-(e.gauche + w / 2 + 2), 0],
      ];
      const propre = rectsMarqueurs.get(m.code)!;
      occupes.splice(occupes.indexOf(propre), 1);
      const essai = (ox: number, oy: number, [dx, dy]: [number, number]): [number, number] | null => {
        const rectPicto = { x: propre.x + ox, y: propre.y + oy, w: propre.w, h: propre.h };
        const rectPastille = { x: m.x + ox + dx - w / 2, y: m.y + oy + dy - h / 2, w, h };
        // Le picto n'est re-testé que s'il bouge : à sa place, il est déjà validé (avec une marge plus faible que `libre`).
        if (((ox || oy) && !libre(rectPicto)) || !libre(rectPastille)) return null;
        // Vue département : un picto décalé doit rester sur la terre (pas sur la mer ni hors du département).
        if (terre && (ox || oy) && !terre.centreSurTerre(m.x + ox, m.y + oy, decalagePicto)) return null;
        m.x += ox;
        m.y += oy;
        propre.x = rectPicto.x;
        propre.y = rectPicto.y;
        return [dx, dy];
      };
      // Dessous / dessus d'abord, même s'il faut décaler un peu le picto ; à droite / à gauche seulement en dernier recours.
      let choix: [number, number] | null = null;
      for (const places of [collees.slice(0, 2), collees.slice(2)]) {
        const essais = (ox: number, oy: number) => {
          for (const c of places) {
            const r = essai(ox, oy, c);
            if (r) return r;
          }
          return null;
        };
        choix ??= essais(0, 0);
        for (let r = 0.5; !choix && r <= 4; r += 0.5) {
          for (let a = 0; !choix && a < 16; a++) {
            const ox = Math.cos((a * Math.PI) / 8) * r * em;
            const oy = Math.sin((a * Math.PI) / 8) * r * em;
            choix = essais(ox, oy);
          }
        }
      }
      occupes.push(propre);
      // Chevauchement interdit : sans place libre, la pastille n'est pas affichée (plutôt que de mordre sur un picto ou une autre pastille).
      if (!choix) continue;
      const rect = { x: m.x + choix[0] - w / 2, y: m.y + choix[1] - h / 2, w, h };
      occupes.push(rect);
      pastilles.push(rect);
      positions.set(m.code, { dx: Math.round(choix[0]), dy: Math.round(choix[1]), reduit });
    }
    // Pluie faible (nuage blanc) seulement s'il y a des éclaircies à côté (sauf picto choisi à la main) ; sinon, sous un ciel gris, la pluie prend le nuage gris.
    const eclaircie = /^(am|ap):(soleil|peu-nuageux|eclaircies|eclaircies-gris|ciel-voile|averses|averses-gris)$/;
    const rayonVoisins = 5 * em;
    const avecPluie = retenus.map((m) => {
      const pluie = /^(am|ap):pluie-faible$/.exec(m.picto);
      if (!pluie || editions[m.code]?.choisis?.[periode]) return m;
      const voisinEclaircie = retenus.some((v) => v !== m && eclaircie.test(v.picto) && Math.hypot(v.x - m.x, v.y - m.y) <= rayonVoisins);
      return voisinEclaircie ? m : { ...m, picto: `${m.picto}-gris` as PictoMeteo };
    });
    return avecPluie.map((m) => {
      const p = positions.get(m.code);
      if (p) return { ...m, vent: { dx: p.dx, dy: p.dy }, ventReduit: p.reduit };
      // Rafale sans place : le picto reste, sans pastille.
      return m.rafale != null ? { ...m, rafale: null, ressenti: null } : m;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointsAffiches, points, editions, vue, periode, niveauNoms, codesRafales, enDepartement, seuilRafales, nomsVisibles, echelleMarqueurs, zone, densite, largeurCarte, grilleFrance, pied, afficherFleches, terre, maxRafales, styleVent, afficherRessenti, afficherLocIles, hauteurLogo, rafalesManuelles, rafalesRetirees, rafalesAjoutees, miniMaxiAM, xTitreFrance, tailleIcones, tailleVent]);

  const altitudeDe = (code: string, picto: string) => (estPictoNeige(picto) ? altitudes[`${periode}|${code}`] ?? altitudeNeige : undefined);
  const marqueursAffiches: Marqueur[] = [
    ...marqueurs
      .filter((m) => !pictosRetires.has(`${zone}|${m.code}`))
      .map((m) => ({
        ...m,
        ...(pictosDeplaces[`${zone}|${m.code}`] ?? {}),
        neige: estPictoNeige(m.picto),
        altitude: altitudeDe(m.code, m.picto),
        // Pastille de rafale déplacée à la main : sa position remplace celle du placement automatique.
        ...(m.vent && ventsDeplaces[`${periode}|${m.code}`] ? { vent: ventsDeplaces[`${periode}|${m.code}`] } : {}),
      })),
    ...ajouts
      .filter((a) => a.zone === zone)
      .map((a) => ({
        code: `ajout:${a.id}`,
        x: a.x,
        y: a.y,
        nom: '',
        picto: a.picto,
        valeur: a.valeur,
        mini: null,
        rafale: null,
        ton: null,
        ajoute: true,
        neige: estPictoNeige(a.picto),
        altitude: altitudeDe(`ajout:${a.id}`, a.picto),
      })),
  ];

  /** Mode « ajouter un picto » : un clic sur la carte pose un picto (soleil par défaut) et ouvre sa palette. */
  function ajouterPicto(x: number, y: number) {
    const id = Date.now();
    setAjouts((liste) => [...liste, { id, zone, x: Math.round(x), y: Math.round(y), picto: jeuPictos === 'images' ? 'img:1' : jeuPictos === 'meteocons' ? 'mc:clear-day' : jeuPictos === 'alertes' ? 'am:soleil' : jeuPictos === 'alertes-pro' ? 'ap:soleil' : THEMES_CARTE.some((t) => t.id === jeuPictos) ? `${THEMES_CARTE.find((t) => t.id === jeuPictos)!.prefixe}:clair` : '☀️', valeur: '' }]);
    setPictosSelectionnes(new Set());
    setPaletteOuvertePour(`ajout:${id}`);
  }

  /** Mode « ajouter du texte / une icône » : un clic sur la carte le pose avec les réglages en cours, et le sélectionne. */
  function ajouterAnnotation(x: number, y: number) {
    if (!modeAnnotation) return;
    const id = Date.now();
    const reglages = modeAnnotation === 'trait' ? { ...reglagesTexte, ...reglagesTrait, dx: 90, dy: -80, cx: 0, cy: 0 } : modeAnnotation === 'texte' ? reglagesTexte : { ...reglagesTexte, taille: tailleIcone, angle: angleFlecheBlanche };
    setAnnotations((liste) => [...liste, { id, zone, x: Math.round(x), y: Math.round(y), type: modeAnnotation, contenu: modeAnnotation === 'trait' ? '' : modeAnnotation === 'texte' ? texteNouveau : iconeNouvelle, ...reglages }]);
    setAnnotationChoisie(id);
  }
  /** Bouton « Ajouter un trait pointillé », au-dessus de la carte : le trait apparaît au milieu, sélectionné, prêt à être étiré et courbé. */
  function poserTrait() {
    choisirModeAnnotation(null);
    setModeAjout(false);
    setModeAjoutRafale(false);
    setPaletteOuvertePour(null);
    const id = Date.now();
    // Chaque nouveau trait est un peu plus bas : il ne se pose pas exactement sur le précédent.
    const decalage = (annotations.filter((a) => a.zone === zone && a.type === 'trait').length % 5) * 36;
    setAnnotations((liste) => [...liste, { id, zone, x: Math.round(largeurCarte / 2), y: Math.round(HAUTEUR_CARTE / 2) + decalage, type: 'trait', contenu: '', ...reglagesTexte, ...reglagesTrait, dx: 150, dy: 0, cx: 0, cy: 0 }]);
    setAnnotationChoisie(id);
  }
  const annotationSelectionnee = annotations.find((a) => a.id === annotationChoisie && a.zone === zone) ?? null;
  const modifierAnnotation = (champs: Partial<Annotation>) =>
    annotationSelectionnee && setAnnotations((liste) => liste.map((a) => (a.id === annotationSelectionnee.id ? { ...a, ...champs } : a)));
  /** Épaisseur ou couleur du trait sélectionné, gardées pour les suivants. */
  const reglerTrait = (r: { couleur?: string; taille?: number }) => {
    setReglagesTrait((x) => ({ ...x, ...r }));
    modifierAnnotation(r);
  };
  /** Choisit le mode d'ajout (pictos, rafales, textes et icônes) : un seul à la fois. */
  function choisirModeAnnotation(mode: TypeAnnotation | null) {
    setModeAnnotation(mode);
    setAnnotationChoisie(null);
    if (mode) {
      setModeAjout(false);
      setModeAjoutRafale(false);
      setPaletteOuvertePour(null);
    }
  }

  /** Mode « ajouter une rafale » : un clic sur la carte pose une pastille avec la valeur et la direction choisies. */
  function ajouterRafale(x: number, y: number) {
    setRafalesAjoutees((liste) => [...liste, { id: Date.now(), zone, x: Math.round(x), y: Math.round(y), texte: rafaleNouvelle, provenance: provenanceNouvelle }]);
  }

  const moyennesCalculees = useMemo(() => {
    const groupe = (filtre: (lat: number) => boolean) => {
      const sel = points.filter((p) => filtre(coordsDe(p).lat));
      const principales = sel.map((p) => valeurPrincipale(p.code)).filter((v): v is number => v != null);
      const minis = sel.map((p) => nombre(editions[p.code]?.mini ?? '')).filter((v): v is number => v != null);
      const entier = (v: number | null) => (v == null ? null : Math.round(v));
      return { valeur: entier(moyenne(principales)), mini: entier(moyenne(minis)) };
    };
    return {
      nord: groupe((lat) => lat >= LATITUDE_SEUIL_NORD_SUD),
      sud: groupe((lat) => lat < LATITUDE_SEUIL_NORD_SUD),
      zone: groupe(() => true),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, editions, periode, miniMaxiAM]);

  const cleMoyenne = (nom: string) => `${periode}|${zone}|${nom}`;
  const valeurMoyenne = (nom: 'nord' | 'sud' | 'zone') => {
    const manuelle = moyennesManuelles[cleMoyenne(nom)];
    if (manuelle != null) {
      const n = nombre(manuelle);
      return n == null ? '—' : String(Math.round(n));
    }
    const v = moyennesCalculees[nom].valeur;
    return v == null ? '—' : String(v);
  };
  const miniMoyenne = (nom: 'nord' | 'sud' | 'zone') => {
    const v = moyennesCalculees[nom].mini;
    return (periode === 'journee' || miniMaxiAM) && v != null ? String(v) : undefined;
  };

  // Seule la vue France affiche des moyennes (Nord et Sud) ; régions et départements n'en ont pas.
  const moyennes: BoiteMoyenne[] = enFrance
    ? [
        { id: 'nord', libelle: 'MOYENNE NORD', valeur: valeurMoyenne('nord'), mini: miniMoyenne('nord'), couleur: 'nord' },
        { id: 'sud', libelle: 'MOYENNE SUD', valeur: valeurMoyenne('sud'), mini: miniMoyenne('sud'), couleur: 'sud' },
      ]
    : [];

  const titre = titreManuel ?? (dureeEff > 1 ? libellePeriode(dateISO, ajouterJours(dateISO, dureeEff - 1)) : libelleJour(dateISO));
  const sousTitre = sousTitreManuel ?? (dureeEff > 1 ? `TENDANCE SUR ${dureeEff} JOURS` : SOUS_TITRES[periode]);
  const nomZone = enFrance ? 'France' : zone.startsWith('reg:') ? zone.slice(4) : DEPARTEMENTS_FR[zone.slice(4)];

  /** Données du texte automatique : températures et rafales des villes affichées sur la carte. */
  const donneesTexte = (): CarteTexte | null => {
    const num = (v: string | null) => {
      const n = parseFloat(String(v ?? '').replace(',', '.'));
      return Number.isFinite(n) ? n : null;
    };
    const maxi = marqueurs.flatMap((m) => { const v = num(m.valeur); return v == null ? [] : [{ lieu: m.nom, valeur: v }]; }).sort((a, b) => b.valeur - a.valeur);
    const mini = marqueurs.flatMap((m) => { const v = num(m.mini); return v == null ? [] : [{ lieu: m.nom, valeur: v }]; }).sort((a, b) => a.valeur - b.valeur);
    const rafales = marqueurs.flatMap((m) => (m.rafale != null && m.rafale >= 50 ? [{ lieu: m.nom, valeur: m.rafale }] : [])).sort((a, b) => b.valeur - a.valeur);
    const rubriques: RubriqueTexte[] = [];
    if (maxi.length) rubriques.push({ nom: mini.length ? 'Températures maximales' : 'Températures', unite: '°C', sens: 'plus hautes', classement: maxi.slice(0, 6), stats: statsDe(maxi.map((x) => x.valeur)) });
    if (mini.length) rubriques.push({ nom: 'Températures minimales', unite: '°C', sens: 'plus basses', classement: mini.slice(0, 5), stats: statsDe(mini.map((x) => x.valeur)) });
    if (rafales.length) rubriques.push({ nom: 'Rafales de vent', unite: 'km/h', sens: 'plus hautes', classement: rafales.slice(0, 4) });
    return rubriques.length === 0 ? null : { type: 'Prévisions météo', titre, periode: sousTitre, zone: nomZone, source: '', rubriques };
  };

  /** Modèle quitté pour le CEP quand une tendance dépasse son échéance : rétabli au retour à un seul jour (sauf modèle rechoisi entre-temps). */
  const modeleAvantTendance = useRef<ModeleMeteo | null>(null);

  function changerModele(m: ModeleMeteo) {
    modeleAvantTendance.current = null;
    setModele(m);
    setModeleTouche(true);
    // Un modèle à courte échéance raccourcit le jour de départ, puis la durée de la tendance (elle doit tenir dans son échéance).
    const premier = Math.min(jour, ECHEANCE_MAX[m]);
    setJour(premier);
    setDuree((d) => dureeMaxPermise(d, premier, ECHEANCE_MAX[m]));
    setErreur(null);
    setTitreManuel(null);
    setSousTitreManuel(null);
  }

  function changerJour(j: number) {
    // Au-delà de l'échéance du modèle (AROME, Harmonie : J+1), on passe au CEP, qui va jusqu'à J+15 ; une tendance compte jusqu'à son dernier jour.
    if (j + dureeEff - 1 > ECHEANCE_MAX[modele]) setModele('cep');
    setJour(j);
    setErreur(null);
    setTitreManuel(null);
  }

  function changerDuree(d: DureeTendanceCarte) {
    if (d > 1 && jour + d - 1 > ECHEANCE_MAX[modele]) {
      modeleAvantTendance.current ??= modele;
      setModele('cep');
    } else if (d === 1 && modeleAvantTendance.current) {
      setModele(modeleAvantTendance.current);
      modeleAvantTendance.current = null;
    }
    setDuree(d);
    setErreur(null);
    setTitreManuel(null);
    setSousTitreManuel(null);
  }

  function modifier(code: string, champ: 'valeur' | 'mini' | 'picto' | 'rafale' | 'direction' | 'altitude', valeur: string, partout = false) {
    // Direction de la rafale (d'où vient le vent, en degrés) : rangée avec les rafales saisies.
    if (champ === 'direction') {
      setRafalesManuelles((r) => ({ ...r, [`${periode}|${code}|dir`]: valeur }));
      return;
    }
    // Saisie hors limites (température hors de -25 à 47°C, rafale au-delà de 250 km/h) : refusée, la valeur précédente reste.
    if ((champ === 'valeur' || champ === 'mini') && !saisieAcceptee(valeur, 'temperature')) return;
    if (champ === 'rafale' && !saisieAcceptee(valeur, 'vent')) return;
    if (champ === 'rafale') {
      setRafalesManuelles((r) => ({ ...r, [`${periode}|${code}`]: valeur }));
      return;
    }
    if (champ === 'altitude') {
      setAltitudes((a) => ({ ...a, [`${periode}|${code}`]: valeur }));
      return;
    }
    // Pictos ajoutés à la main (et ceux de la sélection, s'il y en a) : ils vivent dans « ajouts », pas dans les éditions.
    if (champ !== 'mini') {
      const vises = new Set(champ === 'picto' && (partout || pictosSelectionnes.size > 0) ? (partout ? ajouts.map((a) => `ajout:${a.id}`) : [...pictosSelectionnes, code]) : [code]);
      if ([...vises].some((c) => c.startsWith('ajout:'))) {
        setAjouts((liste) => liste.map((a) => (vises.has(`ajout:${a.id}`) ? (champ === 'picto' ? { ...a, picto: valeur as PictoMeteo } : { ...a, valeur }) : a)));
      }
      if (code.startsWith('ajout:') && !partout && !(champ === 'picto' && pictosSelectionnes.has(code))) {
        if (champ === 'picto') {
          setPaletteOuvertePour(null);
          setPictosSelectionnes(new Set());
        }
        return;
      }
    }
    setEditions((prev) => {
      if (champ === 'picto' && (partout || (pictosSelectionnes.size > 0 && pictosSelectionnes.has(code)))) {
        const toutes: Record<string, Edition> = { ...prev };
        for (const [c, e] of Object.entries(prev)) if (partout || pictosSelectionnes.has(c)) toutes[c] = majPicto(e, periode, valeur);
        return toutes;
      }
      const e = prev[code];
      if (!e) return prev;
      if (champ === 'picto') return { ...prev, [code]: majPicto(e, periode, valeur) };
      if (champ === 'mini') return { ...prev, [code]: { ...e, mini: valeur } };
      return { ...prev, [code]: majTemp(e, periode, miniMaxiAM, valeur) };
    });
    if (champ === 'picto') {
      setPaletteOuvertePour(null);
      setPictosSelectionnes(new Set());
    }
  }

  /** Mode « plusieurs pictos » : applique le picto choisi à tous les pictos sélectionnés (période affichée). */
  function appliquerALaSelection(picto: string) {
    setEditions((prev) => {
      const suite = { ...prev };
      pictosSelectionnes.forEach((c) => {
        const e = prev[c];
        if (e) suite[c] = majPicto(e, periode, picto);
      });
      return suite;
    });
    setAjouts((liste) => liste.map((a) => (pictosSelectionnes.has(`ajout:${a.id}`) ? { ...a, picto: picto as PictoMeteo } : a)));
  }

  /**
   * Change le thème de la carte. Halloween, Noël et Pâques apportent leurs pictos (citrouille, bonhomme de neige, poussin…) ;
   * en les quittant, retour aux icônes de départ. Les autres thèmes gardent les pictos choisis.
   */
  function appliquerTheme(valeur: string | null) {
    setTheme(valeur);
    const pictos = themeCarte(valeur)?.pictos;
    if (pictos) changerJeuPictos(pictos);
    else if (THEMES_CARTE.some((t) => t.id === jeuRef.current)) changerJeuPictos(reglages?.jeuPictos ?? 'alertes');
  }
  // Menu du haut de la page : chaque choix s'applique à cette carte (pas au chargement, pour garder une carte figée).
  const themePage = useThemePage();
  const themePageVu = useRef<string | null>(null);
  useEffect(() => {
    if (!themeEnHaut || themePage === themePageVu.current) return;
    themePageVu.current = themePage;
    appliquerTheme(themePage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themePage, themeEnHaut]);

  /** Applique un jeu de pictos à toute la carte, d'après la prévision (les modifications faites picto par picto sont remplacées). */
  function changerJeuPictos(jeu: JeuPictos) {
    setJeuPictos(jeu);
    const tous = [...(donnees?.points ?? []), ...(donneesVilles?.points ?? [])];
    setEditions((prev) => {
      const suite = { ...prev };
      for (const p of tous) {
        const e = suite[p.code];
        if (e) suite[p.code] = { ...e, ...pictosDuPoint(p, jeu) };
      }
      return suite;
    });
  }

  function surLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    if (fichier) setLogoPersonnalise(URL.createObjectURL(fichier));
  }

  async function exporter() {
    if (!carteRef.current) return;
    setPaletteOuvertePour(null);
    setErreurExport(null);
    setEnExport(true);
    try {
      // Laisse React retirer la palette ; requestAnimationFrame ne se déclenche pas dans un onglet masqué : délai de secours.
      await new Promise((r) => {
        const secours = setTimeout(r, 250);
        requestAnimationFrame(() => requestAnimationFrame(() => (clearTimeout(secours), r(null))));
      });
      const nom = `carte-meteo-${normaliser(nomZone).replace(/ /g, '-')}-${dateISO}-${periode}${dureeEff > 1 ? `-tendance-${dureeEff}-jours` : ''}`;
      await formatExport.exporter(carteRef.current, nom, largeurCarte, HAUTEUR_CARTE);
    } catch (e) {
      console.error('Export de la carte', e);
      setErreurExport("L'export a échoué (fond de carte injoignable ?). Réessayez dans un instant.");
    } finally {
      setEnExport(false);
    }
  }

  const chargement = !figee && !(enDepartement ? villesAJour : aJour) && !erreur;
  const departementsTries = CODES_DEPARTEMENTS.map((code) => ({ code, nom: DEPARTEMENTS_FR[code] }));

  const retouches = useAnnuler(
    { editions, jeuPictos, moyennesManuelles, rafalesManuelles, rafalesRetirees, ventsDeplaces, pictosDeplaces, pictosRetires, ajouts, rafalesAjoutees, annotations, altitudes },
    [donnees, donneesVilles],
    (e) => {
      setEditions(e.editions);
      setJeuPictos(e.jeuPictos);
      setMoyennesManuelles(e.moyennesManuelles);
      setRafalesManuelles(e.rafalesManuelles);
      setRafalesRetirees(e.rafalesRetirees);
      setVentsDeplaces(e.ventsDeplaces);
      setPictosDeplaces(e.pictosDeplaces);
      setPictosRetires(e.pictosRetires);
      setAjouts(e.ajouts);
      setRafalesAjoutees(e.rafalesAjoutees);
      setAnnotations(e.annotations);
      setAltitudes(e.altitudes);
      setPaletteOuvertePour(null);
      setPictosSelectionnes(new Set());
    },
    racineRef,
    !enExport,
  );
  /** Efface les pictos sélectionnés, ou tous ceux de la carte affichée ; « Annuler » les fait revenir. */
  function effacerPictos() {
    const choisis = marqueursAffiches.filter((m) => pictosSelectionnes.size === 0 || pictosSelectionnes.has(m.code)).map((m) => m.code);
    const codes = new Set(choisis);
    setAjouts((liste) => liste.filter((a) => a.zone !== zone || !codes.has(`ajout:${a.id}`)));
    setPictosRetires((r) => new Set([...r, ...choisis.filter((c) => !c.startsWith('ajout:')).map((c) => `${zone}|${c}`)]));
    setPictosSelectionnes(new Set());
    setPaletteOuvertePour(null);
  }
  const boutonRetouche = 'rounded-md border border-border bg-bg px-3 py-1.5 hover:border-primary disabled:cursor-not-allowed disabled:opacity-40';

  const legendeBarre = 'mb-1 block text-sm font-medium';
  const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';

  /** Taille des pictos, bien visible au-dessus de la carte (même réglage que « Taille des icônes » du menu). */
  const barreTaillePictos = (
    <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold">
      <div role="group" aria-label="Retouches de la carte" className="flex w-full flex-wrap items-center gap-2 border-b border-border pb-2">
        <button type="button" onClick={retouches.annuler} disabled={!retouches.nbAnnuler} className={boutonRetouche} title="Revenir en arrière : picto effacé, déplacé ou changé, valeur, rafale, texte… (Ctrl+Z)">
          ↩️ Annuler
        </button>
        <button type="button" onClick={retouches.retablir} disabled={!retouches.nbRetablir} className={boutonRetouche} title="Refaire ce qui vient d’être annulé (Ctrl+Y)">
          ↪️ Rétablir
        </button>
        <button type="button" onClick={effacerPictos} disabled={!marqueursAffiches.length} className={boutonRetouche} title="Retire les pictos et leurs températures ; « Annuler » les fait revenir">
          {pictosSelectionnes.size ? `🗑️ Effacer les pictos sélectionnés (${pictosSelectionnes.size})` : '🗑️ Effacer tous les pictos'}
        </button>
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={deplacerMers} onChange={(e) => setDeplacerMers(e.target.checked)} />
        Déplacer les noms des mers
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={mersFigees != null} onChange={(e) => setMersFigees(e.target.checked ? { ...positionsMers.current } : null)} />
        Figer les noms des mers
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={mersNord} onChange={(e) => setMersNord(e.target.checked)} />
        La Manche et Mer du Nord
      </label>
      {deplacerMers && (
        <button
          type="button"
          className="rounded-md border border-border px-2 py-1"
          onClick={() => {
            // Noms figés : on revient aux positions automatiques du cadrage actuel, puis on les fige à nouveau (voir l'effet plus haut).
            if (mersFigees) {
              refigerMers.current = true;
              setMersFigees(null);
            }
            setResetMers((n) => n + 1);
          }}
        >
          Réinitialiser les positions
        </button>
      )}
      <span>Taille des pictos : {tailleIcones} %</span>
      <button type="button" onClick={() => setTailleIcones((t) => Math.max(40, t - 10))} className="rounded-md border border-border px-3 py-1 text-base leading-none" aria-label="Réduire les pictos">
        −
      </button>
      <input type="range" min={40} max={200} step={5} value={tailleIcones} onChange={(e) => setTailleIcones(Number(e.target.value))} className="w-40 sm:w-56" aria-label="Taille des pictos en pourcentage" />
      <button type="button" onClick={() => setTailleIcones((t) => Math.min(200, t + 10))} className="rounded-md border border-border px-3 py-1 text-base leading-none" aria-label="Agrandir les pictos">
        +
      </button>
      {tailleIcones !== (reglages?.tailleIcones ?? 100) && (
        <button type="button" onClick={() => setTailleIcones(reglages?.tailleIcones ?? 100)} className="btn-ghost rounded-md px-2 py-1 text-xs">
          Taille d&apos;origine
        </button>
      )}
      <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 border-t border-border pt-2">
        <button type="button" onClick={poserTrait} className="flex items-center gap-2 rounded-md border border-border bg-bg px-3 py-1.5 hover:border-primary">
          <svg width={44} height={8} aria-hidden="true">
            <path d="M3 4H41" stroke={reglagesTrait.couleur === '#ffffff' ? 'currentColor' : reglagesTrait.couleur} strokeWidth={4} strokeLinecap="round" strokeDasharray="8 8" />
          </svg>
          Ajouter un trait pointillé
        </button>
        {annotationSelectionnee?.type === 'trait' && (
          <>
            <label className="flex items-center gap-2 font-medium">
              Épaisseur
              <input type="range" min={2} max={20} value={annotationSelectionnee.taille} onChange={(e) => reglerTrait({ taille: Number(e.target.value) })} className="w-28" />
            </label>
            <label className="flex items-center gap-2 font-medium">
              Couleur
              <input type="color" value={annotationSelectionnee.couleur} onChange={(e) => reglerTrait({ couleur: e.target.value })} className="h-7 w-9 cursor-pointer rounded border border-border bg-surface p-0" />
            </label>
            <span className="text-xs font-normal text-muted">Tire les ronds orange pour l’allonger ou le tourner, le rond blanc pour le courber ; la croix rouge le retire.</span>
          </>
        )}
      </div>
    </div>
  );

  const rendu = (
    <CarteRendu
      carteRef={carteRef}
      facteur={facteur}
      largeur={largeurCarte}
      fleuves={fleuves}
      densiteFleuves={densiteFleuves}
      opaciteFleuves={opaciteFleuves / 100}
      afficherRelief={afficherRelief}
      reliefVisible={reliefPourcent / 100}
      fond={couche}
      styleFond={styleFond}
      sansBandes={!zone.startsWith('dep:')}
      vue={vue}
      departements={departementsAffiches}
      regions={regionsAffichees}
      selection={selection}
      marqueurs={marqueursAffiches}
      onClicCarte={enExport ? undefined : modeAjout ? ajouterPicto : modeAjoutRafale ? ajouterRafale : modeAnnotation ? ajouterAnnotation : undefined}
      rafalesAjoutees={rafalesAjoutees.filter((r) => r.zone === zone).map((r) => ({ code: `rafale:${r.id}`, x: r.x, y: r.y, texte: r.texte, provenance: r.provenance }))}
      onModifierRafaleAjoutee={(code, champ, valeur) =>
        (champ !== 'texte' || saisieAcceptee(valeur, 'vent')) &&
        setRafalesAjoutees((liste) =>
          liste.map((r) => (`rafale:${r.id}` !== code ? r : champ === 'texte' ? { ...r, texte: valeur } : { ...r, provenance: Number(valeur) }))
        )
      }
      onSupprimerRafaleAjoutee={enExport ? undefined : (code) => setRafalesAjoutees((liste) => liste.filter((r) => `rafale:${r.id}` !== code))}
      onDeplacerRafaleAjoutee={
        enExport ? undefined : (code, x, y) => setRafalesAjoutees((liste) => liste.map((r) => (`rafale:${r.id}` === code ? { ...r, x, y } : r)))
      }
      onDeplacerRafale={enExport ? undefined : (code, dx, dy) => setVentsDeplaces((v) => ({ ...v, [`${periode}|${code}`]: { dx, dy } }))}
      onSupprimerRafale={enExport ? undefined : (code) => setRafalesRetirees((r) => new Set(r).add(`${periode}|${code}`))}
      onSupprimer={
        enExport
          ? undefined
          : (code) =>
              code.startsWith('ajout:')
                ? setAjouts((liste) => liste.filter((a) => `ajout:${a.id}` !== code))
                : setPictosRetires((r) => new Set(r).add(`${zone}|${code}`))
      }
      onDeplacerPicto={
        enExport
          ? undefined
          : (code, x, y) =>
              code.startsWith('ajout:')
                ? setAjouts((liste) => liste.map((a) => (`ajout:${a.id}` === code ? { ...a, x, y } : a)))
                : setPictosDeplaces((d) => ({ ...d, [`${zone}|${code}`]: { x, y } }))
      }
      echelleMarqueurs={echelleMarqueurs}
      echellePictos={tailleIcones / 100}
      afficherNoms={nomsVisibles}
      titre={titre}
      sousTitre={sousTitre}
      logoUrl={logoUrl}
      logoFondBlanc={logoFondBlanc}
      hauteurLogo={hauteurLogo}
      pied={pied}
      titreGauche={enFrance ? xTitreFrance : dateGauche ? 14 : undefined}
      piedGauche={enFrance}
      titreADroite={!enFrance && !dateGauche}
      logoEnBas={!enFrance}
      etiquetteMer
      mersNord={mersNord}
      deplacerMers={deplacerMers && !enExport}
      mersFigees={mersFigees}
      onPositionMer={(cle, p) => {
        if (p) positionsMers.current[cle] = p;
        else delete positionsMers.current[cle];
      }}
      onDeplacerMerFigee={(cle, p) => setMersFigees((f) => (f ? { ...f, [cle]: p } : f))}
      resetMers={resetMers}
      logoDroite={enFrance ? largeurCarte - 28 : null}
      grosPictos={enDepartement}
      carteLocale={!enFrance}
      styleCapture={modeCapture}
      miniMaxiFrance={enFrance && miniMaxiAM}
      pictosEmoji={jeuPictos === 'emoji'}
      theme={theme}
      habillage={habillage}
      styleVent={styleVent}
      echelleVent={tailleVent / 100}
      couleurTitre={zone === 'dep:66' && !theme ? COULEUR_TITRE_PO : undefined}
      moyennes={moyennes}
      moyennesGauche={enFrance ? largeurCarte - 29 - LARGEUR_MOYENNES - DECALAGE_MOYENNES : undefined}
      onModifierMoyenne={(id, v) => saisieAcceptee(v, 'temperature') && setMoyennesManuelles((m) => ({ ...m, [cleMoyenne(id)]: v }))}
      paletteOuvertePour={paletteOuvertePour}
      pictosSelectionnes={enExport ? undefined : pictosSelectionnes}
      onBasculerPalette={(code, multiple) => {
        if (multiple || modeMultiple) {
          // Ctrl/Maj + clic : ajoute ou retire le picto de la sélection ; la palette s'ouvre sur le dernier ajouté.
          const suivante = new Set(pictosSelectionnes);
          if (suivante.has(code)) suivante.delete(code);
          else suivante.add(code);
          setPictosSelectionnes(suivante);
          setPaletteOuvertePour(modeMultiple || !suivante.has(code) ? null : code);
        } else {
          if (!pictosSelectionnes.has(code)) setPictosSelectionnes(new Set());
          setPaletteOuvertePour((c) => (c === code ? null : code));
        }
      }}
      onModifier={modifier}
    >
      <CalqueAnnotations
        annotations={annotations.filter((a) => a.zone === zone)}
        facteur={facteur}
        selection={annotationChoisie}
        enExport={enExport}
        onSelectionner={setAnnotationChoisie}
        onModifier={(id, champs) => setAnnotations((liste) => liste.map((a) => (a.id === id ? { ...a, ...champs } : a)))}
        onSupprimer={(id) => {
          setAnnotations((liste) => liste.filter((a) => a.id !== id));
          if (annotationChoisie === id) setAnnotationChoisie(null);
        }}
      />
    </CarteRendu>
  );

  if (compact) {
    return (
      <div className="min-w-0" ref={(e) => { colonneRef.current = e; racineRef.current = e; }}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-base font-bold">
            {nomEcheanceCarte(jour, dateISO)} <span className="font-normal text-muted">({dateISO.split('-').reverse().join('/')})</span>
          </p>
          <button
            type="button"
            onClick={exporter}
            disabled={enExport || !donnees}
            className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium disabled:opacity-60"
          >
            {enExport ? 'Export…' : 'Exporter en JPG'}
          </button>
        </div>
        <div className="mb-2">{formatExport.selecteur}</div>
        <TexteSurCarte cible={carteRef} donnees={donneesTexte} />
        {erreurExport && (
          <p role="alert" className="mb-2 text-sm text-danger">
            {erreurExport}
          </p>
        )}
        {erreur && (
          <p role="alert" className="mb-2 text-sm text-danger">
            {erreur}
          </p>
        )}
        {barreTaillePictos}
        <div className="relative">
          <div className={chargement ? 'opacity-60 transition-opacity' : 'transition-opacity'}>{formatExport.apercu(rendu)}</div>
          {chargement && <p className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-lg bg-surface px-3 py-1.5 text-sm shadow">Chargement…</p>}
        </div>
      </div>
    );
  }

  return (
    <div ref={racineRef} className="grid items-start gap-4 lg:grid-cols-[230px_minmax(0,1fr)_230px]">
      <aside className="order-2 flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 lg:order-1">
        {/* Export tout en haut de la colonne, près de la carte. */}
        <div className="flex flex-col gap-2 border-b border-border pb-4">
          <TexteSurCarte cible={carteRef} donnees={donneesTexte} />
          <button
            type="button"
            onClick={exporter}
            disabled={enExport || !(enDepartement ? donneesVilles : donnees)}
            className="rounded-lg bg-primary px-5 py-2.5 font-medium text-white disabled:opacity-60"
          >
            {enExport ? 'Export en cours…' : 'Exporter en JPG'}
          </button>
          {formatExport.selecteur}
          {erreurExport && (
            <p role="alert" className="text-sm text-danger">
              {erreurExport}
            </p>
          )}
        </div>
        {!themeEnHaut && (
          <div>
            <label htmlFor={nom('theme')} className={`${titreGroupe} block`}>
              Thème
            </label>
            <ChoixThemeCarte id={nom('theme')} valeur={theme} onChange={appliquerTheme} className={champSelect} />
          </div>
        )}
        <div>
          <p className={titreGroupe}>Pictos</p>
          <fieldset className="mt-2">
            <legend className="sr-only">Jeu de pictos</legend>
            {(
              [
                ['alertes', 'Icônes Alertes Météo'],
                ['alertes-pro', 'Alertes-meteo-Pro (contours épais)'],
                ['emoji', 'Emojis'],
                ['images', 'Mes pictos (images)'],
                ['meteocons', 'Meteocons (icônes libres)'],
              ] as const
            ).map(([valeur, libelle]) => (
              <label key={valeur} className="mt-1 block text-sm">
                <input type="radio" name={nom('pictos')} checked={jeuPictos === valeur} onChange={() => changerJeuPictos(valeur)} className="mr-2" />
                {libelle}
              </label>
            ))}
          </fieldset>
          <label className="mt-3 block text-sm font-medium">
            Taille des icônes : {tailleIcones} %
            <input type="range" min={40} max={200} step={5} value={tailleIcones} onChange={(e) => setTailleIcones(Number(e.target.value))} className="block w-full" aria-label="Taille des icônes en pourcentage" />
          </label>
          {tailleIcones !== 100 && (
            <button type="button" className="btn-ghost rounded-md px-2 py-1 text-xs" onClick={() => setTailleIcones(100)}>
              Revenir à 100 %
            </button>
          )}
          <div className="mt-3 rounded-lg border border-border p-2">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={modeAjout}
                onChange={(e) => {
                  setModeAjout(e.target.checked);
                  if (e.target.checked) setModeAjoutRafale(false);
                  if (e.target.checked) choisirModeAnnotation(null);
                  setPaletteOuvertePour(null);
                }}
              />
              Ajouter des pictos sur la carte
            </label>
            {modeAjout && <p className="mt-1 text-xs text-muted">Clique sur la carte à l&apos;endroit voulu : un picto apparaît, choisis son icône (et une température si besoin). La croix rouge le retire (elle n&apos;apparaît pas sur l&apos;image).</p>}
            {ajouts.some((a) => a.zone === zone) && (
              <button type="button" className="btn-ghost mt-2 rounded-md px-2 py-1 text-xs" onClick={() => setAjouts((liste) => liste.filter((a) => a.zone !== zone))}>
                Retirer les pictos ajoutés ({ajouts.filter((a) => a.zone === zone).length})
              </button>
            )}
            <p className="mt-1 text-xs text-muted">Clic sur un picto : changer son icône ou le retirer. Glisser un picto : le déplacer.</p>
            {Object.keys(pictosDeplaces).some((c) => c.startsWith(`${zone}|`)) && (
              <button
                type="button"
                className="btn-ghost mt-2 rounded-md px-2 py-1 text-xs"
                onClick={() => setPictosDeplaces((d) => Object.fromEntries(Object.entries(d).filter(([c]) => !c.startsWith(`${zone}|`))))}
              >
                Remettre les pictos déplacés à leur place ({Object.keys(pictosDeplaces).filter((c) => c.startsWith(`${zone}|`)).length})
              </button>
            )}
            {[...pictosRetires].some((c) => c.startsWith(`${zone}|`)) && (
              <button type="button" className="btn-ghost mt-2 rounded-md px-2 py-1 text-xs" onClick={() => setPictosRetires((r) => new Set([...r].filter((c) => !c.startsWith(`${zone}|`))))}>
                Réafficher les pictos retirés ({[...pictosRetires].filter((c) => c.startsWith(`${zone}|`)).length})
              </button>
            )}
          </div>
          <div className="mt-3 rounded-lg border border-border p-2">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={modeAjoutRafale}
                onChange={(e) => {
                  setModeAjoutRafale(e.target.checked);
                  if (e.target.checked) setModeAjout(false);
                  if (e.target.checked) choisirModeAnnotation(null);
                  setPaletteOuvertePour(null);
                }}
              />
              Ajouter des rafales sur la carte
            </label>
            {modeAjoutRafale && (
              <>
                <div className="mt-2 flex items-end gap-2">
                  <label className="text-xs font-medium">
                    Rafale (km/h)
                    <input
                      type="text"
                      inputMode="numeric"
                      value={rafaleNouvelle}
                      onChange={(e) => saisieAcceptee(e.target.value, 'vent') && setRafaleNouvelle(e.target.value)}
                      className="mt-0.5 block w-16 rounded-md border border-border bg-surface p-1 text-sm"
                    />
                  </label>
                  <label className="text-xs font-medium">
                    Vent de
                    <select value={provenanceNouvelle} onChange={(e) => setProvenanceNouvelle(Number(e.target.value))} className="mt-0.5 block rounded-md border border-border bg-surface p-1 text-sm">
                      {DIRECTIONS_VENT.map((d) => (
                        <option key={d.degres} value={d.degres}>
                          {d.libelle}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <p className="mt-1 text-xs text-muted">
                  Clique sur la carte : une pastille apparaît avec cette valeur et cette direction. Sa valeur se modifie dessus ; un clic sur la pastille change la direction. La croix rouge la retire.
                </p>
              </>
            )}
            {rafalesAjoutees.some((r) => r.zone === zone) && (
              <button type="button" className="btn-ghost mt-2 rounded-md px-2 py-1 text-xs" onClick={() => setRafalesAjoutees((liste) => liste.filter((r) => r.zone !== zone))}>
                Retirer les rafales ajoutées ({rafalesAjoutees.filter((r) => r.zone === zone).length})
              </button>
            )}
          </div>
          <PanneauAnnotations
            mode={modeAnnotation}
            onMode={choisirModeAnnotation}
            texte={texteNouveau}
            onTexte={(t) => {
              setTexteNouveau(t);
              modifierAnnotation({ contenu: t });
            }}
            icone={iconeNouvelle}
            onIcone={(i) => {
              setIconeNouvelle(i);
              if (annotationSelectionnee?.type === 'icone') modifierAnnotation({ contenu: i });
            }}
            reglages={
              annotationSelectionnee
                ? annotationSelectionnee
                : modeAnnotation === 'icone'
                  ? { ...reglagesTexte, taille: tailleIcone, angle: angleFlecheBlanche }
                  : modeAnnotation === 'trait'
                    ? { ...reglagesTexte, ...reglagesTrait }
                    : reglagesTexte
            }
            onReglages={(r) => {
              const type = annotationSelectionnee?.type ?? modeAnnotation;
              if (type === 'icone') {
                if (r.taille != null) setTailleIcone(r.taille);
                if (r.angle != null) setAngleFlecheBlanche(r.angle);
              } else if (type === 'trait') {
                reglerTrait({ ...(r.couleur != null ? { couleur: r.couleur } : {}), ...(r.taille != null ? { taille: r.taille } : {}) });
                return;
              } else setReglagesTexte((x) => ({ ...x, ...r }));
              modifierAnnotation(r);
            }}
            selection={annotationSelectionnee}
            onDeselectionner={() => setAnnotationChoisie(null)}
            nombre={annotations.filter((a) => a.zone === zone).length}
            onToutRetirer={() => {
              setAnnotations((liste) => liste.filter((a) => a.zone !== zone));
              setAnnotationChoisie(null);
            }}
          />
          <label className="mt-3 block text-sm font-medium">
            Altitude de la neige (m)
            <input
              type="text"
              inputMode="numeric"
              value={altitudeNeige}
              onChange={(e) => setAltitudeNeige(e.target.value)}
              placeholder="ex. 2000 (vide = aucune)"
              className="mt-1 w-full rounded-lg border border-border bg-surface p-1.5 text-sm"
            />
            <span className="mt-1 block text-xs font-normal text-muted">Affichée sous chaque picto de neige ; modifiable picto par picto dans sa palette.</span>
          </label>
          <div className="mt-3 rounded-lg border border-border p-2">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={modeMultiple}
                onChange={(e) => {
                  setModeMultiple(e.target.checked);
                  setPaletteOuvertePour(null);
                  if (!e.target.checked) setPictosSelectionnes(new Set());
                }}
              />
              Modifier plusieurs pictos
            </label>
            {modeMultiple && (
              <div className="mt-2">
                <p className="text-xs text-muted">Clique sur les pictos de la carte pour les sélectionner (cadre jaune), puis choisis l&apos;icône ci-dessous.</p>
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  <button type="button" className="btn-ghost rounded-md px-2 py-1" onClick={() => setPictosSelectionnes(new Set(marqueursAffiches.map((m) => m.code)))}>
                    Tout sélectionner
                  </button>
                  <button type="button" className="btn-ghost rounded-md px-2 py-1" onClick={() => setPictosSelectionnes(new Set())}>
                    Aucun
                  </button>
                  <span className="self-center text-muted">{pictosSelectionnes.size} sélectionné(s)</span>
                </div>
                <div className="mt-2">
                  <ChoixPicto titre="Icône des pictos sélectionnés" onChoisir={appliquerALaSelection} autoFocus={false} desactive={pictosSelectionnes.size === 0} />
                </div>
              </div>
            )}
          </div>
          <p className="mt-2 text-xs text-muted">
            Choisit les pictos de toute la carte d&apos;après la prévision. Pour changer un picto seul, clique dessus sur la carte : emojis et images au choix.
          </p>
        </div>

        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <button
            type="button"
            onClick={basculerFiger}
            className={`rounded-lg px-5 py-2.5 text-sm font-medium ${figee ? 'border border-amber-500 bg-amber-50 text-amber-900' : 'border border-border'}`}
            title="Garde la carte telle quelle (prévisions et retouches), même après fermeture de la page"
          >
            {figee ? '🔓 Défiger la carte' : '🔒 Figer la carte'}
          </button>
          {erreurFiger && (
            <p role="alert" className="text-sm text-danger">
              {erreurFiger}
            </p>
          )}
          <label className="flex items-start gap-2 text-sm" title="Garde tous les réglages de la carte (zone, modèle, tailles, rafales, fond, logo…) pour la prochaine ouverture, sans les prévisions">
            <input type="checkbox" checked={memoriser} onChange={(e) => basculerMemoriser(e.target.checked)} className="mt-1" />
            <span>
              💾 Sauvegarder tous les paramètres
              <span className="block text-xs text-muted">Rétablis à chaque ouverture de cette carte, sur cet appareil.</span>
            </span>
          </label>
          {erreurMemo && (
            <p role="alert" className="text-sm text-danger">
              {erreurMemo}
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              setEditions({
                ...(donnees ? construireEditions(donnees.points, jeuPictos) : {}),
                ...(donneesVilles ? construireEditions(donneesVilles.points, jeuPictos) : {}),
              });
              setMoyennesManuelles({});
        setRafalesManuelles({});
        setRafalesRetirees(new Set());
        setVentsDeplaces({});
              setTitreManuel(null);
              setSousTitreManuel(null);
            }}
            className="rounded-lg border border-border px-5 py-2.5 text-sm font-medium"
          >
            Rétablir les valeurs du modèle
          </button>
          <p className="text-xs text-muted">Les températures et les moyennes Nord / Sud sont modifiables directement sur la carte.</p>
        </div>
      </aside>

      <div className="order-1 min-w-0 lg:order-2" ref={colonneRef}>
        {figee && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
            <span>
              🔒 Carte figée{figeeLe ? ` le ${figeeLe}` : ''} : prévisions et retouches gardées, même en fermant la page. Les pictos, textes et valeurs restent modifiables.
            </span>
            <button type="button" onClick={basculerFiger} className="rounded-lg border border-amber-500 bg-white px-3 py-1 font-medium">
              Défiger
            </button>
          </div>
        )}
        <div inert={figee || undefined} className={`mb-3 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 ${figee ? 'opacity-50' : ''}`}>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <p className={`${titreGroupe} w-full`}>Prévision</p>
            <fieldset>
              <legend className={legendeBarre}>Modèle</legend>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {MODELES.filter((m) => modeleDisponible(m.id, depVue) || m.departements).map((m) => {
                  const disponible = modeleDisponible(m.id, depVue);
                  return (
                    <label key={m.id} className={`text-sm ${disponible ? '' : 'opacity-50'}`} title={disponible ? `${m.libelle} — ${m.fournisseur}` : `${m.libelle} : publié pour ${m.departements?.length === 1 && m.departements[0] === '66' ? 'les Pyrénées-Orientales seulement' : 'certains départements (vue département)'}`}>
                      <input type="radio" name={nom('modele')} checked={modele === m.id} disabled={!disponible} onChange={() => changerModele(m.id)} className="mr-1.5" />
                      {m.libelle} ({m.fournisseur})
                    </label>
                  );
                })}
              </div>
              <div className="mt-2">
                <EtatRunModele modele={modele} />
              </div>
            </fieldset>
            <fieldset>
              <legend className={legendeBarre}>Zone</legend>
              <div className="flex flex-wrap items-center gap-3">
                {(
                  [
                    ['france', 'France entière'],
                    ['region', 'Par région'],
                    ['departement', 'Par département'],
                  ] as const
                ).map(([valeur, libelle]) => (
                  <label key={valeur} className="text-sm">
                    <input
                      type="radio"
                      name={nom('niveau')}
                      checked={niveau === valeur}
                      onChange={() => {
                        setNiveau(valeur);
                        setErreur(null);
                      }}
                      className="mr-1.5"
                    />
                    {libelle}
                  </label>
                ))}
                {niveau === 'region' && (
                  <select value={region} onChange={(e) => setRegion(e.target.value)} className={selectBarre} aria-label="Région">
                    <OptionsZonesFrance grandesZones="reg" />
                  </select>
                )}
                {niveau === 'departement' && (
                  <select
                    value={departement}
                    onChange={(e) => {
                      setDepartement(e.target.value);
                      setErreur(null);
                    }}
                    className={selectBarre}
                    aria-label="Département"
                  >
                    {departementsTries.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.nom}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </fieldset>
            <label className="text-sm font-medium">
              <span className={legendeBarre}>Jour</span>
              <select value={jour} onChange={(e) => changerJour(Number(e.target.value))} className={selectBarre}>
                {Array.from({ length: ECHEANCE_MAX.cep + 2 - dureeEff }, (_, n) => (
                  <option key={n} value={n}>
                    {NOM_ECHEANCE(n)}
                    {n + dureeEff - 1 > ECHEANCE_MAX[modele] ? ' (CEP)' : ''}
                  </option>
                ))}
              </select>
            </label>
            {tendancePossible && (
              <label className="text-sm font-medium">
                <span className={legendeBarre}>Tendance</span>
                <select value={duree} onChange={(e) => changerDuree(Number(e.target.value) as DureeTendanceCarte)} className={selectBarre} aria-label="Nombre de jours de la carte, à partir du jour choisi">
                  {DUREES_TENDANCE_CARTE.map((d) => (
                    <option key={d} value={d} disabled={jour + d - 1 > ECHEANCE_MAX.cep}>
                      {d === 1 ? 'Un seul jour' : `${d} jours à partir de ce jour${jour + d - 1 > ECHEANCE_MAX[modele] ? ' (CEP)' : ''}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <fieldset>
              <legend className={legendeBarre}>Période</legend>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                <label className="text-sm">
                  <input
                    type="radio"
                    name={nom('periode')}
                    checked={periode === 'matin'}
                    onChange={() => {
                      setPeriode('matin');
                      setTitreManuel(null);
                      setSousTitreManuel(null);
                    }}
                    className="mr-1.5"
                  />
                  Matin (T° et rafales)
                </label>
                <label className="text-sm">
                  <input
                    type="radio"
                    name={nom('periode')}
                    checked={periode === 'apres-midi'}
                    onChange={() => {
                      setPeriode('apres-midi');
                      setTitreManuel(null);
                      setSousTitreManuel(null);
                    }}
                    className="mr-1.5"
                  />
                  Après-midi (T° et rafales)
                </label>
                {periode === 'apres-midi' && (
                  <label className="text-sm">
                    <input type="checkbox" checked={miniMaxi} onChange={(e) => setMiniMaxi(e.target.checked)} className="mr-1.5" />
                    avec mini et maxi
                  </label>
                )}
                <label className="text-sm">
                  <input
                    type="radio"
                    name={nom('periode')}
                    checked={periode === 'journee'}
                    onChange={() => {
                      setPeriode('journee');
                      setTitreManuel(null);
                      setSousTitreManuel(null);
                    }}
                    className="mr-1.5"
                  />
                  Journée (mini / maxi)
                </label>
                {(['soiree', 'nuit'] as const).map((p) => (
                  <label key={p} className="text-sm">
                    <input
                      type="radio"
                      name={nom('periode')}
                      checked={periode === p}
                      onChange={() => {
                        setPeriode(p);
                        setTitreManuel(null);
                        setSousTitreManuel(null);
                      }}
                      className="mr-1.5"
                    />
                    {p === 'soiree' ? 'Soirée (T° à 21 h et rafales)' : 'Nuit (T° mini et rafales)'}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

        </div>

        <div className="relative">
          {erreur && (
            <p role="alert" className="mb-3 flex items-center gap-3 rounded-lg border border-border bg-surface p-3 text-danger">
              {erreur}
              <button type="button" onClick={() => setErreur(null)} className="rounded-lg border border-border px-3 py-1 text-sm text-text">
                Réessayer
              </button>
            </p>
          )}
          {barreTaillePictos}
          <div className={chargement ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
            {formatExport.apercu(rendu)}
          </div>
          {chargement && <p className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-lg bg-surface px-4 py-2 text-sm shadow">Chargement des prévisions…</p>}
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-3 rounded-xl border border-border bg-surface p-4">
          <p className={`${titreGroupe} w-full`}>Affichage</p>
          <fieldset>
            <legend className={legendeBarre}>Nombre de pictos et de T°</legend>
            <div className="flex gap-3">
              {(Object.keys(DENSITES) as Densite[]).map((d) => (
                <label key={d} className="text-sm">
                  <input type="radio" name={nom('densite')} checked={densite === d} onChange={() => setDensite(d)} className="mr-1.5" />
                  {DENSITES[d].libelle}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="text-sm font-medium">
            <span className={legendeBarre}>Contours</span>
            <select value={fond} onChange={(e) => setFond(e.target.value as FondContours)} className={selectBarre}>
              <option value="aucun">Aucun</option>
              <option value="departements">Départements</option>
              <option value="regions">Régions</option>
            </select>
          </label>
          <label className="flex items-center gap-2 pb-1.5 text-sm">
            <input type="checkbox" checked={afficherFleches} onChange={(e) => setAfficherFleches(e.target.checked)} />
            Flèches de vent
          </label>
          <label className="flex items-center gap-2 pb-1.5 text-sm">
            <input type="checkbox" checked={afficherFleuves} onChange={(e) => setAfficherFleuves(e.target.checked)} />
            Fleuves
          </label>
          {afficherFleuves && (
            <>
              <label className="flex items-center gap-2 pb-1.5 text-sm">
                <select value={densiteFleuves} onChange={(e) => setDensiteFleuves(e.target.value as DensiteFleuves)} className={selectBarre} aria-label="Densité des fleuves">
                  <option value="faible">Faible (4 grands fleuves)</option>
                  <option value="moyen">Moyen (fleuves et rivières en département)</option>
                  <option value="dense">Dense</option>
                </select>
              </label>
              <label className="flex items-center gap-2 pb-1.5 text-sm">
                Opacité des fleuves
                <input type="range" min={10} max={100} step={5} value={opaciteFleuves} onChange={(e) => setOpaciteFleuves(Number(e.target.value))} aria-label="Opacité des fleuves" />
                <span className="w-9 tabular-nums text-muted">{opaciteFleuves} %</span>
              </label>
            </>
          )}
          <label className="text-sm font-medium">
            <span className={legendeBarre}>Style de fond</span>
            <select value={styleFond ?? ''} onChange={(e) => setStyleFond(estStyleFond(e.target.value) ? e.target.value : null)} className={selectBarre}>
              <option value="">Aucun (fond de carte ci-dessous)</option>
              {ORDRE_STYLES_FOND.map((s) => (
                <option key={s} value={s}>
                  {STYLES_FOND[s].libelle}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            <span className={legendeBarre}>Fond de carte</span>
            <select value={couche} onChange={(e) => setFondChoisi(e.target.value as Couche)} className={selectBarre}>
              {(Object.keys(LIBELLES_COUCHES) as Couche[]).map((c) => (
                <option key={c} value={c}>
                  {LIBELLES_COUCHES[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 pb-1.5 text-sm">
            <input type="checkbox" checked={afficherRelief} onChange={(e) => setAfficherRelief(e.target.checked)} />
            Reliefs
          </label>
          {afficherRelief && (
            <label className="flex items-center gap-2 pb-1.5 text-sm">
              Opacité du relief
              <input type="range" min={0} max={90} step={5} value={reliefPourcent} onChange={(e) => setReliefPourcent(Number(e.target.value))} aria-label="Opacité du relief" />
              <span className="w-9 tabular-nums text-muted">{reliefPourcent} %</span>
            </label>
          )}
          <label className="text-sm font-medium">
            <span className={legendeBarre}>Noms</span>
            <select value={niveauNoms} onChange={(e) => setNiveauNoms(e.target.value as NiveauNoms)} className={selectBarre}>
              <option value="departement">Départements</option>
              <option value="ville">Villes (chefs-lieux)</option>
            </select>
          </label>
          <label className="flex items-center gap-2 pb-1.5 text-sm">
            <input type="checkbox" checked={nomsVisibles} onChange={(e) => setAfficherNoms(e.target.checked)} />
            Afficher les noms sur la carte
          </label>
          <label className="text-sm font-medium">
            <span className={legendeBarre}>Valeurs de rafales</span>
            <select value={nombreRafales} onChange={(e) => setChoixRafales(e.target.value as NombreRafales)} className={selectBarre}>
              {NOMBRES_RAFALES.map((n) => (
                <option key={n.valeur} value={n.valeur}>
                  {n.libelle}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs font-normal text-muted">Survole une rafale sur la carte : la croix rouge la retire.</span>
            {[...rafalesRetirees].some((c) => c.startsWith(`${periode}|`)) && (
              <button type="button" className="btn-ghost mt-1 rounded-md px-2 py-1 text-xs" onClick={() => setRafalesRetirees((r) => new Set([...r].filter((c) => !c.startsWith(`${periode}|`))))}>
                Réafficher les rafales retirées ({[...rafalesRetirees].filter((c) => c.startsWith(`${periode}|`)).length})
              </button>
            )}
          </label>
          <label className="text-sm font-medium">
            <span className={legendeBarre}>Rafales à partir de (km/h)</span>
            <input
              type="number"
              min={0}
              max={200}
              step={5}
              value={seuilRafales}
              onChange={(e) => {
                const n = Number(e.target.value);
                setSeuilChoisi(e.target.value === '' || !Number.isFinite(n) ? null : Math.min(200, Math.max(0, n)));
                // Changer le seuil, c'est vouloir voir toutes les rafales au-dessus (sauf si un nombre a été choisi exprès).
                if (choixRafales == null) setChoixRafales('toutes');
              }}
              className={`${selectBarre} w-24`}
            />
          </label>
          <label className="text-sm font-medium">
            <span className={legendeBarre}>Style du vent</span>
            <select value={styleVent} onChange={(e) => setStyleVent(e.target.value as StyleVent)} className={selectBarre}>
              <option value="pastille">Pastille (flèche + valeur)</option>
              <option value="rond">Rond fléché</option>
            </select>
          </label>
          <label className="text-sm font-medium">
            <span className={legendeBarre}>Taille des rafales : {tailleVent} %</span>
            <input type="range" min={50} max={200} step={5} value={tailleVent} onChange={(e) => setTailleVent(Number(e.target.value))} className="block w-40" aria-label="Taille des pictos de vent en pourcentage" />
            {tailleVentChoisie != null && (
              <button type="button" className="btn-ghost mt-1 rounded-md px-2 py-1 text-xs" onClick={() => setTailleVent(null)}>
                Revenir à {niveau === 'france' ? 115 : 160} %
              </button>
            )}
          </label>
          <label className="flex items-center gap-2 pb-1.5 text-sm">
            <input type="checkbox" checked={afficherRessenti} onChange={(e) => setAfficherRessenti(e.target.checked)} />
            Ressenti (windchill) avec le vent
          </label>
          {enFrance && (
            <label className="flex items-center gap-2 pb-1.5 text-sm" title="Belle-Île, Ouessant, Ré… : leur rafale ne compte pas dans celle du département ; cochée, elle est écrite « Loc. » sous la pastille quand elle la dépasse d'au moins 10 km/h.">
              <input type="checkbox" checked={afficherLocIles} onChange={(e) => setAfficherLocIles(e.target.checked)} />
              Îles : « Loc. » sous la rafale
            </label>
          )}
        </div>
        <p className="mt-3 text-xs text-muted">
          Prévisions : {MODELES.find((m) => m.id === modele)?.libelle} ({MODELES.find((m) => m.id === modele)?.fournisseur}), paquets départementaux Alertes Météo. Fond de carte : {CREDITS_COUCHES[couche]}. Cours d'eau : © IGN (Géoplateforme, Licence ouverte).
          Contours : IGN Admin Express (Licence ouverte Etalab).{enDepartement && ' Communes : prévisions au point de commune.'}
        </p>
      </div>

      <aside className="order-3 rounded-xl border border-border bg-surface p-4 lg:col-start-3 lg:row-start-1">
          <p className={titreGroupe}>Textes et logo</p>
          <label className={`${champLabel} mt-2`}>
            Date
            <input type="text" value={titre} onChange={(e) => setTitreManuel(e.target.value)} className={champInput} />
          </label>
          <label className={`${champLabel} mt-3`}>
            Sous-titre
            <input type="text" value={sousTitre} onChange={(e) => setSousTitreManuel(e.target.value)} className={champInput} />
          </label>
          {enFrance && (
            <>
              <label className={`${champLabel} mt-3`}>
                Moyenne Nord
                <input
                  type="text"
                  value={valeurMoyenne('nord')}
                  onChange={(e) => saisieAcceptee(e.target.value, 'temperature') && setMoyennesManuelles((m) => ({ ...m, [cleMoyenne('nord')]: e.target.value }))}
                  className={champInput}
                />
              </label>
              <label className={`${champLabel} mt-3`}>
                Moyenne Sud
                <input
                  type="text"
                  value={valeurMoyenne('sud')}
                  onChange={(e) => saisieAcceptee(e.target.value, 'temperature') && setMoyennesManuelles((m) => ({ ...m, [cleMoyenne('sud')]: e.target.value }))}
                  className={champInput}
                />
              </label>
            </>
          )}
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={dateGauche} onChange={(e) => setDateGauche(e.target.checked)} />
            Date à gauche, bien visible
          </label>
          <label className={`${champLabel} mt-3`}>
            Texte du bas (à droite sur la carte catalane, sinon centré)
            <input type="text" value={pied} onChange={(e) => setPied(e.target.value)} className={champInput} />
          </label>
          <label className={`${champLabel} mt-3`}>
            Logo
            <select
              value={logoPersonnalise ? 'personnalise' : logoId}
              onChange={(e) => {
                if (e.target.value === 'personnalise') return;
                setLogoPersonnalise(null);
                setLogoPresetId(e.target.value);
              }}
              className={champSelect}
            >
              {LOGOS_PRESETS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nom}
                  {l.id === logoDefaut.id ? ' (suggéré)' : ''}
                </option>
              ))}
              {logoPersonnalise && <option value="personnalise">Image importée</option>}
            </select>
            <input type="file" accept="image/*" onChange={surLogo} className="mt-1.5 text-xs" />
          </label>
      </aside>
    </div>
  );
}
