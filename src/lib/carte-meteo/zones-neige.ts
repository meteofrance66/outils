import { versMonde, type Boite } from './projection-france';

/**
 * Zones des vidéos de montagne (neige, pluie / neige, total des précipitations) : départements calculés, cadre de la carte,
 * stations de ski (bas et haut du domaine, altitudes arrondies), villes repères et lieux des cumuls totaux.
 */

export type IdZoneNeige = 'pyrenees' | 'alpes' | 'pyrenees-est';

export interface StationSki {
  nom: string;
  lat: number;
  lon: number;
  bas: number;
  haut: number;
}

type Lieu = [string, number, number];

export interface ZoneNeige {
  id: IdZoneNeige;
  /** Libellé du bouton. */
  nom: string;
  /** Début du titre de la vidéo. */
  titre: string;
  /** Départements colorés (et dont les points du modèle sont chargés). */
  deps: string[];
  /** Latitude moyenne : mètres au sol par pixel (ombrage du relief). */
  latitude: number;
  /** Fichiers de relief (public/geo/), du plus fin au plus large. */
  reliefs: string[];
  boite: Boite;
  /** Dans l'ordre où elles sont étiquetées (bien réparties). */
  stations: StationSki[];
  villes: Lieu[];
  /** Bulles de la vidéo du total des précipitations : des villes, où le cumul ne dépend pas d'un domaine skiable. */
  lieux: Lieu[];
}

const boite = (nord: number, ouest: number, sud: number, est: number): Boite => {
  const no = versMonde(nord, ouest);
  const se = versMonde(sud, est);
  return { minX: no.x, minY: no.y, maxX: se.x, maxY: se.y };
};

const ski = (nom: string, lat: number, lon: number, bas: number, haut: number): StationSki => ({ nom, lat, lon, bas, haut });

const PIERRE = ski('La Pierre Saint-Martin', 42.976, -0.746, 1500, 2200);
const AX = ski('Ax 3 Domaines', 42.695, 1.81, 1400, 2400);
const FONT_ROMEU = ski('Font-Romeu', 42.505, 2.035, 1750, 2213);
const GUZET = ski('Guzet', 42.785, 1.305, 1100, 2100);
const ANGLES = ski('Les Angles', 42.57, 2.075, 1600, 2400);
const PORTE = ski('Porté-Puymorens', 42.548, 1.832, 1600, 2500);
const CAMURAC = ski('Camurac', 42.788, 1.915, 1400, 1800);

export const ZONES_NEIGE: ZoneNeige[] = [
  {
    id: 'pyrenees',
    nom: 'Pyrénées',
    titre: 'PYRÉNÉES',
    deps: ['64', '65', '31', '09', '11', '66'],
    latitude: 42.9,
    reliefs: ['relief-pyrenees', 'relief-france'],
    // La chaîne, du Pays basque à la Méditerranée, centrée sur les crêtes.
    boite: boite(43.15, -1.55, 42.45, 3.08),
    stations: [
      PIERRE, AX, ski('Cauterets', 42.868, -0.137, 1730, 2415), FONT_ROMEU, ski('Saint-Lary', 42.812, 0.318, 1700, 2515), ski('Gourette', 42.958, -0.33, 1400, 2400),
      ski('Luchon-Superbagnères', 42.758, 0.57, 1440, 2260), GUZET, ANGLES, ski('Grand Tourmalet', 42.909, 0.163, 1400, 2500), ski('Peyragudes', 42.792, 0.455, 1600, 2400),
      PORTE, ski('Piau-Engaly', 42.785, 0.158, 1850, 2600), ski('Luz-Ardiden', 42.874, -0.068, 1680, 2500), ski('Le Mourtis', 42.917, 0.765, 1350, 1850), CAMURAC,
    ],
    villes: [
      ['Toulouse', 43.604, 1.444], ['Pau', 43.295, -0.371], ['Perpignan', 42.699, 2.895], ['Tarbes', 43.233, 0.078], ['Bayonne', 43.493, -1.475],
      ['Foix', 42.965, 1.607], ['Carcassonne', 43.213, 2.351], ['Saint-Gaudens', 43.108, 0.723], ['Andorre-la-Vieille', 42.507, 1.522],
      ['Pampelune', 42.812, -1.645], ['Huesca', 42.136, -0.408], ['Lourdes', 43.095, -0.046],
    ],
    lieux: [
      ['Pau', 43.295, -0.371], ['Perpignan', 42.699, 2.895], ['Foix', 42.965, 1.607], ['Bayonne', 43.493, -1.475], ['Carcassonne', 43.213, 2.351],
      ['Bagnères-de-Luchon', 42.789, 0.593], ['Tarbes', 43.233, 0.078], ['Font-Romeu', 42.505, 2.035], ['Oloron', 43.194, -0.606], ['Saint-Girons', 42.985, 1.145],
      ['Lourdes', 43.095, -0.046], ['Céret', 42.486, 2.748],
    ],
  },
  {
    id: 'alpes',
    nom: 'Alpes',
    titre: 'ALPES',
    deps: ['74', '73', '38', '26', '05', '04', '06'],
    latitude: 45,
    reliefs: ['relief-alpes', 'relief-france'],
    boite: boite(46.4, 5.15, 43.4, 7.65),
    stations: [
      ski('Avoriaz', 46.193, 6.773, 1800, 2460), ski('Isola 2000', 44.186, 7.157, 1800, 2610), ski('Val d’Isère', 45.448, 6.98, 1850, 3450),
      ski('Les Deux Alpes', 45.01, 6.124, 1650, 3600), ski('Chamonix', 45.96, 6.945, 1250, 3300), ski('Serre Chevalier', 44.947, 6.562, 1200, 2800),
      ski('Villard-de-Lans', 45.05, 5.55, 1150, 2170), ski('Pra Loup', 44.371, 6.607, 1500, 2500), ski('Val Thorens', 45.298, 6.58, 2300, 3230),
      ski('La Clusaz', 45.904, 6.423, 1100, 2500), ski('Les Arcs', 45.572, 6.829, 1600, 3220), ski('Vars', 44.575, 6.688, 1650, 2750),
      ski('L’Alpe d’Huez', 45.092, 6.069, 1860, 3330), ski('Chamrousse', 45.127, 5.877, 1400, 2250), ski('Auron', 44.227, 6.929, 1600, 2450),
      ski('Superdévoluy', 44.682, 5.933, 1500, 2500), ski('Flaine', 46.006, 6.689, 1600, 2500), ski('Valberg', 44.096, 6.93, 1430, 2100),
    ],
    villes: [
      ['Genève', 46.204, 6.143], ['Annecy', 45.899, 6.129], ['Chambéry', 45.564, 5.918], ['Grenoble', 45.188, 5.724], ['Gap', 44.559, 6.079],
      ['Nice', 43.71, 7.262], ['Digne', 44.092, 6.236], ['Briançon', 44.897, 6.643], ['Valence', 44.933, 4.892], ['Lyon', 45.764, 4.836], ['Turin', 45.07, 7.687],
    ],
    lieux: [
      ['Annecy', 45.899, 6.129], ['Nice', 43.71, 7.262], ['Grenoble', 45.188, 5.724], ['Gap', 44.559, 6.079], ['Chamonix', 45.923, 6.869],
      ['Digne', 44.092, 6.236], ['Chambéry', 45.564, 5.918], ['Briançon', 44.897, 6.643], ['Valence', 44.933, 4.892], ['Bourg-Saint-Maurice', 45.618, 6.769],
      ['Barcelonnette', 44.387, 6.652],
    ],
  },
  {
    id: 'pyrenees-est',
    nom: 'Pyrénées-Orientales, Aude, Ariège',
    titre: 'PYRÉNÉES-ORIENTALES, AUDE, ARIÈGE',
    deps: ['66', '11', '09'],
    latitude: 42.9,
    reliefs: ['relief-pyrenees', 'relief-france'],
    boite: boite(43.48, 0.8, 42.32, 3.28),
    stations: [
      AX, FONT_ROMEU, GUZET, ANGLES, ski('Les Monts d’Olmes', 42.843, 1.808, 1400, 2000), ski('Formiguères', 42.614, 2.104, 1700, 2350), PORTE, CAMURAC,
      ski('Ascou-Pailhères', 42.72, 1.89, 1500, 2030), ski('Cambre d’Aze', 42.49, 2.11, 1640, 2400),
    ],
    villes: [
      ['Perpignan', 42.699, 2.895], ['Carcassonne', 43.213, 2.351], ['Foix', 42.965, 1.607], ['Narbonne', 43.184, 3.003], ['Prades', 42.617, 2.422],
      ['Céret', 42.486, 2.748], ['Limoux', 43.055, 2.219], ['Pamiers', 43.115, 1.612], ['Saint-Girons', 42.985, 1.145], ['Quillan', 42.874, 2.182],
      ['Andorre-la-Vieille', 42.507, 1.522], ['Toulouse', 43.604, 1.444],
    ],
    lieux: [
      ['Perpignan', 42.699, 2.895], ['Carcassonne', 43.213, 2.351], ['Foix', 42.965, 1.607], ['Narbonne', 43.184, 3.003], ['Céret', 42.486, 2.748],
      ['Saint-Girons', 42.985, 1.145], ['Quillan', 42.874, 2.182], ['Prades', 42.617, 2.422], ['Font-Romeu', 42.505, 2.035], ['Limoux', 43.055, 2.219],
      ['Port-Vendres', 42.518, 3.106],
    ],
  },
];

export const zoneNeige = (id: string | null | undefined): ZoneNeige => ZONES_NEIGE.find((z) => z.id === id) ?? ZONES_NEIGE[0];
