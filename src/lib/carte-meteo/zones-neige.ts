import { versMonde, type Boite } from './projection-france';
import { COORDS_DEPARTEMENTS } from './departements-coords';

/**
 * Zones des vidéos (neige, pluie / neige, total des précipitations) : départements calculés, cadre de la carte, stations de ski
 * (bas et haut du domaine, altitudes arrondies), villes et sommets (une seule altitude), villes repères et lieux des cumuls totaux.
 */

export type IdZoneNeige = 'france' | 'pyrenees' | 'alpes' | 'pyrenees-est' | 'po' | 'aude' | 'ariege' | 'mediterranee';

export interface StationSki {
  nom: string;
  lat: number;
  lon: number;
  bas: number;
  haut: number;
  /** Ville ou sommet : une seule altitude, une seule valeur dans la bulle. */
  simple?: boolean;
  /** Complément de lieu (« au Canigou »), quand « à … » ne convient pas. */
  a?: string;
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
  /** Bulles de la vidéo « pluie / neige » : des villes (la pluie en plaine) et des stations (la neige). Défaut : `stations`. */
  stationsPluie?: StationSki[];
  villes: Lieu[];
  /** Villes choisies par l'utilisateur : les seules en bulle quand il y en a. */
  choisies?: StationSki[];
  /** Bulles de la vidéo du total des précipitations : des villes, où le cumul ne dépend pas d'un domaine skiable. */
  lieux: Lieu[];
  /** Grande zone : maille (degrés) des points du modèle, un seul gardé par case (données plus légères). */
  maille?: number;
  /**
   * Zone de plaine (France) : les bulles vont d'abord aux villes les plus enneigées (ou arrosées), et les textes parlent de la neige
   * en plaine et de l'altitude où elle commence.
   */
  plaine?: boolean;
}

const boite = (nord: number, ouest: number, sud: number, est: number): Boite => {
  const no = versMonde(nord, ouest);
  const se = versMonde(sud, est);
  return { minX: no.x, minY: no.y, maxX: se.x, maxY: se.y };
};

const ski = (nom: string, lat: number, lon: number, bas: number, haut: number): StationSki => ({ nom, lat, lon, bas, haut });

/** Ville ou sommet à une altitude donnée. */
const endroit = (nom: string, lat: number, lon: number, alt: number, a?: string): StationSki => ({ nom, lat, lon, bas: alt, haut: alt, simple: true, ...(a ? { a } : {}) });

const PIERRE = ski('La Pierre Saint-Martin', 42.976, -0.746, 1500, 2200);
const AX = ski('Ax 3 Domaines', 42.695, 1.81, 1400, 2400);
const FONT_ROMEU = ski('Font-Romeu', 42.505, 2.035, 1750, 2213);
const GUZET = ski('Guzet', 42.785, 1.305, 1100, 2100);
const ANGLES = ski('Les Angles', 42.57, 2.075, 1600, 2400);
const PORTE = ski('Porté-Puymorens', 42.548, 1.832, 1600, 2500);
const CAMURAC = ski('Camurac', 42.788, 1.915, 1400, 1800);
const OLMES = ski('Les Monts d’Olmes', 42.843, 1.808, 1400, 2000);
const ASCOU = ski('Ascou-Pailhères', 42.72, 1.89, 1500, 2030);
const FORMIGUERES = ski('Formiguères', 42.614, 2.104, 1700, 2350);
const CAMBRE = ski('Cambre d’Aze', 42.49, 2.11, 1640, 2400);
const CAUTERETS = ski('Cauterets', 42.868, -0.137, 1730, 2415);
const SAINT_LARY = ski('Saint-Lary', 42.812, 0.318, 1700, 2515);
const GOURETTE = ski('Gourette', 42.958, -0.33, 1400, 2400);
const ISOLA = ski('Isola 2000', 44.186, 7.157, 1800, 2610);
const AURON = ski('Auron', 44.227, 6.929, 1600, 2450);
const AVORIAZ = ski('Avoriaz', 46.193, 6.773, 1800, 2460);
const VAL_DISERE = ski('Val d’Isère', 45.448, 6.98, 1850, 3450);
const DEUX_ALPES = ski('Les Deux Alpes', 45.01, 6.124, 1650, 3600);
const CHAMONIX = ski('Chamonix', 45.96, 6.945, 1250, 3300);
const SERRE_CHEVALIER = ski('Serre Chevalier', 44.947, 6.562, 1200, 2800);
const VALBERG = ski('Valberg', 44.096, 6.93, 1430, 2100);

const CANIGOU = endroit('Canigou', 42.519, 2.456, 2784, 'au Canigou');
const AIGOUAL = endroit('Mont Aigoual', 44.121, 3.581, 1565, 'au mont Aigoual');
const PERPIGNAN = endroit('Perpignan', 42.699, 2.895, 40);
const FOIX = endroit('Foix', 42.965, 1.607, 380);
const SAINT_GIRONS = endroit('Saint-Girons', 42.985, 1.145, 400);
const QUILLAN = endroit('Quillan', 42.874, 2.182, 290);
const CERET = endroit('Céret', 42.486, 2.748, 150);
const PRADES = endroit('Prades', 42.617, 2.422, 360);

/** Villes de la vidéo de France (altitude du centre-ville), de la plus grande à la plus petite, bien réparties. */
const VILLES_FRANCE: StationSki[] = [
  endroit('Paris', 48.857, 2.352, 35), endroit('Marseille', 43.296, 5.37, 40), endroit('Lyon', 45.764, 4.836, 170), endroit('Toulouse', 43.604, 1.444, 150),
  endroit('Lille', 50.629, 3.057, 20), endroit('Bordeaux', 44.838, -0.579, 10), endroit('Strasbourg', 48.573, 7.752, 140), endroit('Nantes', 47.218, -1.554, 10),
  endroit('Brest', 48.39, -4.486, 50), endroit('Clermont-Ferrand', 45.778, 3.087, 400), endroit('Nice', 43.71, 7.262, 20), endroit('Dijon', 47.322, 5.041, 250),
  endroit('Limoges', 45.834, 1.261, 300), endroit('Metz', 49.12, 6.176, 180), endroit('Montpellier', 43.611, 3.877, 40), endroit('Rouen', 49.443, 1.1, 20),
  endroit('Ajaccio', 41.927, 8.737, 20), endroit('Rennes', 48.117, -1.678, 40), endroit('Reims', 49.258, 4.032, 90), endroit('Tours', 47.394, 0.685, 60),
  endroit('Grenoble', 45.188, 5.724, 215), endroit('Besançon', 47.238, 6.024, 260), endroit('Caen', 49.182, -0.371, 30), endroit('Perpignan', 42.699, 2.895, 40),
  endroit('Orléans', 47.903, 1.909, 110), endroit('Poitiers', 46.58, 0.34, 120), endroit('Mulhouse', 47.75, 7.336, 240), endroit('Amiens', 49.894, 2.296, 30),
  endroit('Bastia', 42.697, 9.451, 30), endroit('Pau', 43.295, -0.371, 200), endroit('Saint-Étienne', 45.44, 4.387, 520), endroit('Le Mans', 48.006, 0.199, 50),
  endroit('Troyes', 48.297, 4.074, 110), endroit('Nancy', 48.692, 6.184, 210), endroit('Bourges', 47.081, 2.399, 150), endroit('La Rochelle', 46.16, -1.151, 10),
  endroit('Bayonne', 43.493, -1.475, 10), endroit('Le Puy-en-Velay', 45.043, 3.885, 630), endroit('Aurillac', 44.926, 2.44, 620), endroit('Rodez', 44.35, 2.575, 570),
  endroit('Mende', 44.518, 3.501, 730), endroit('Gap', 44.559, 6.079, 740), endroit('Chambéry', 45.564, 5.918, 270), endroit('Épinal', 48.173, 6.449, 330),
  endroit('Langres', 47.862, 5.333, 460), endroit('Guéret', 46.171, 1.871, 430), endroit('Avignon', 43.949, 4.806, 30), endroit('Agen', 44.203, 0.616, 50),
];
/** Montagnes de la vidéo de France (neige, pluie / neige) : une station ou un sommet par massif, à l'altitude de la station. */
const MONTAGNES_FRANCE: StationSki[] = [
  endroit('Courchevel', 45.415, 6.634, 1850), endroit('Font-Romeu', 42.505, 2.035, 1750), endroit('Le Lioran', 45.087, 2.744, 1250), endroit('Le Markstein', 47.925, 7.03, 1200),
  endroit('Val Thorens', 45.298, 6.58, 2300), endroit('Saint-Lary', 42.812, 0.318, 1700), endroit('Métabief', 46.769, 6.35, 1000), AIGOUAL,
  endroit('Isola 2000', 44.186, 7.157, 2000), endroit('Super-Besse', 45.508, 2.857, 1350), endroit('Col de Vergio', 42.29, 8.886, 1477, 'au col de Vergio'),
  endroit('Chamonix', 45.923, 6.869, 1035), endroit('Les Deux Alpes', 45.01, 6.124, 1650), endroit('Cauterets', 42.868, -0.137, 1730), endroit('Les Rousses', 46.485, 6.063, 1120),
  endroit('Mont Lozère', 44.435, 3.747, 1650, 'au mont Lozère'),
];

export const ZONES_NEIGE: ZoneNeige[] = [
  {
    id: 'france',
    nom: 'France',
    titre: 'FRANCE',
    deps: Object.keys(COORDS_DEPARTEMENTS),
    latitude: 46.5,
    reliefs: ['relief-pyrenees', 'relief-alpes', 'relief-france'],
    boite: boite(51.15, -5.25, 41.3, 9.65),
    maille: 0.1,
    plaine: true,
    stations: [...VILLES_FRANCE, ...MONTAGNES_FRANCE],
    villes: [
      ['Paris', 48.857, 2.352], ['Lyon', 45.764, 4.836], ['Marseille', 43.296, 5.37], ['Toulouse', 43.604, 1.444], ['Bordeaux', 44.838, -0.579],
      ['Lille', 50.629, 3.057], ['Nantes', 47.218, -1.554], ['Strasbourg', 48.573, 7.752], ['Rennes', 48.117, -1.678], ['Brest', 48.39, -4.486],
      ['Nice', 43.71, 7.262], ['Montpellier', 43.611, 3.877], ['Clermont-Ferrand', 45.778, 3.087], ['Dijon', 47.322, 5.041], ['Limoges', 45.834, 1.261],
      ['Rouen', 49.443, 1.1], ['Metz', 49.12, 6.176], ['Reims', 49.258, 4.032], ['Tours', 47.394, 0.685], ['Orléans', 47.903, 1.909], ['Caen', 49.182, -0.371],
      ['Grenoble', 45.188, 5.724], ['Perpignan', 42.699, 2.895], ['Ajaccio', 41.927, 8.737], ['Bastia', 42.697, 9.451], ['Poitiers', 46.58, 0.34], ['Besançon', 47.238, 6.024],
    ],
    lieux: VILLES_FRANCE.map((v): Lieu => [v.nom, v.lat, v.lon]),
  },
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
      PIERRE, AX, CAUTERETS, FONT_ROMEU, SAINT_LARY, GOURETTE,
      ski('Luchon-Superbagnères', 42.758, 0.57, 1440, 2260), GUZET, ANGLES, ski('Grand Tourmalet', 42.909, 0.163, 1400, 2500), ski('Peyragudes', 42.792, 0.455, 1600, 2400),
      PORTE, ski('Piau-Engaly', 42.785, 0.158, 1850, 2600), ski('Luz-Ardiden', 42.874, -0.068, 1680, 2500), ski('Le Mourtis', 42.917, 0.765, 1350, 1850), CAMURAC,
    ],
    // Villes du piémont (la pluie) et stations (la neige), en alternance.
    stationsPluie: [
      endroit('Saint-Jean-Pied-de-Port', 43.163, -1.237, 160), PIERRE, FOIX, SAINT_LARY, PERPIGNAN, AX, endroit('Lourdes', 43.095, -0.046, 420), CAUTERETS,
      endroit('Bagnères-de-Luchon', 42.789, 0.593, 630), FONT_ROMEU, endroit('Pau', 43.295, -0.371, 200), QUILLAN, CERET, GUZET, SAINT_GIRONS, GOURETTE,
      endroit('Saint-Gaudens', 43.108, 0.723, 400),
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
      AVORIAZ, ISOLA, VAL_DISERE,
      DEUX_ALPES, CHAMONIX, SERRE_CHEVALIER,
      ski('Villard-de-Lans', 45.05, 5.55, 1150, 2170), ski('Pra Loup', 44.371, 6.607, 1500, 2500), ski('Val Thorens', 45.298, 6.58, 2300, 3230),
      ski('La Clusaz', 45.904, 6.423, 1100, 2500), ski('Les Arcs', 45.572, 6.829, 1600, 3220), ski('Vars', 44.575, 6.688, 1650, 2750),
      ski('L’Alpe d’Huez', 45.092, 6.069, 1860, 3330), ski('Chamrousse', 45.127, 5.877, 1400, 2250), ski('Auron', 44.227, 6.929, 1600, 2450),
      ski('Superdévoluy', 44.682, 5.933, 1500, 2500), ski('Flaine', 46.006, 6.689, 1600, 2500), ski('Valberg', 44.096, 6.93, 1430, 2100),
    ],
    stationsPluie: [
      endroit('Grenoble', 45.188, 5.724, 215), VAL_DISERE, endroit('Nice', 43.71, 7.262, 20), DEUX_ALPES, endroit('Annecy', 45.899, 6.129, 450), ISOLA,
      endroit('Gap', 44.559, 6.079, 740), CHAMONIX, endroit('Chambéry', 45.564, 5.918, 270), SERRE_CHEVALIER, endroit('Digne', 44.092, 6.236, 600), AVORIAZ,
      endroit('Albertville', 45.676, 6.392, 340), endroit('Briançon', 44.897, 6.643, 1320), endroit('Barcelonnette', 44.387, 6.652, 1130),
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
      AX, FONT_ROMEU, GUZET, ANGLES, OLMES, FORMIGUERES, PORTE, CAMURAC,
      ASCOU, CAMBRE,
    ],
    stationsPluie: [
      PERPIGNAN, AX, endroit('Carcassonne', 43.213, 2.351, 110), FONT_ROMEU, FOIX, CANIGOU, endroit('Narbonne', 43.184, 3.003, 10), GUZET, QUILLAN,
      ANGLES, PRADES, SAINT_GIRONS, PORTE, CERET, endroit('Limoux', 43.055, 2.219, 170), CAMURAC, endroit('Pamiers', 43.115, 1.612, 290),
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
  {
    id: 'po',
    nom: 'Pyrénées-Orientales',
    titre: 'PYRÉNÉES-ORIENTALES',
    deps: ['66'],
    latitude: 42.6,
    reliefs: ['relief-pyrenees', 'relief-france'],
    boite: boite(42.96, 1.68, 42.3, 3.25),
    stations: [FONT_ROMEU, CANIGOU, PORTE, ANGLES, FORMIGUERES, CAMBRE],
    stationsPluie: [
      PERPIGNAN, FONT_ROMEU, CERET, PRADES, CANIGOU, endroit('Argelès-sur-Mer', 42.546, 3.023, 20),
      ANGLES, endroit('Prats-de-Mollo', 42.404, 2.479, 750), PORTE,
    ],
    villes: [
      ['Perpignan', 42.699, 2.895], ['Prades', 42.617, 2.422], ['Céret', 42.486, 2.748], ['Port-Vendres', 42.518, 3.106], ['Bourg-Madame', 42.433, 1.944],
      ['Le Barcarès', 42.788, 3.036], ['Latour-de-France', 42.768, 2.656], ['Puigcerdà', 42.432, 1.928], ['Figueras', 42.267, 2.961],
    ],
    lieux: [
      ['Perpignan', 42.699, 2.895], ['Céret', 42.486, 2.748], ['Font-Romeu', 42.505, 2.035], ['Banyuls-sur-Mer', 42.483, 3.129], ['Prades', 42.617, 2.422],
      ['Prats-de-Mollo', 42.404, 2.479], ['Le Barcarès', 42.788, 3.036], ['Latour-de-France', 42.768, 2.656], ['Les Angles', 42.57, 2.075],
      ['Bourg-Madame', 42.433, 1.944], ['Vernet-les-Bains', 42.548, 2.387],
    ],
  },
  {
    id: 'aude',
    nom: 'Aude',
    titre: 'AUDE',
    deps: ['11'],
    latitude: 43.1,
    reliefs: ['relief-pyrenees', 'relief-france'],
    boite: boite(43.5, 1.64, 42.6, 3.29),
    stations: [CAMURAC, endroit('Pic de Nore', 43.425, 2.463, 1210, 'au pic de Nore'), endroit('Belcaire', 42.817, 1.957, 1000), QUILLAN, endroit('Mouthoumet', 42.962, 2.53, 540)],
    stationsPluie: [
      endroit('Carcassonne', 43.213, 2.351, 110), endroit('Narbonne', 43.184, 3.003, 10), QUILLAN, CAMURAC, endroit('Castelnaudary', 43.318, 1.954, 170),
      endroit('Limoux', 43.055, 2.219, 170), endroit('Pic de Nore', 43.425, 2.463, 1210, 'au pic de Nore'), endroit('Lézignan-Corbières', 43.2, 2.759, 50),
      endroit('Mouthoumet', 42.962, 2.53, 540), endroit('Leucate', 42.911, 3.029, 20),
    ],
    villes: [
      ['Carcassonne', 43.213, 2.351], ['Narbonne', 43.184, 3.003], ['Castelnaudary', 43.318, 1.954], ['Limoux', 43.055, 2.219], ['Quillan', 42.874, 2.182],
      ['Lézignan-Corbières', 43.2, 2.759], ['Gruissan', 43.107, 3.086], ['Perpignan', 42.699, 2.895],
    ],
    lieux: [
      ['Carcassonne', 43.213, 2.351], ['Narbonne', 43.184, 3.003], ['Quillan', 42.874, 2.182], ['Castelnaudary', 43.318, 1.954], ['Limoux', 43.055, 2.219],
      ['Lézignan-Corbières', 43.2, 2.759], ['Mouthoumet', 42.962, 2.53], ['Leucate', 42.911, 3.029], ['Belcaire', 42.817, 1.957], ['Mas-Cabardès', 43.37, 2.371],
    ],
  },
  {
    id: 'ariege',
    nom: 'Ariège',
    titre: 'ARIÈGE',
    deps: ['09'],
    latitude: 42.9,
    reliefs: ['relief-pyrenees', 'relief-france'],
    boite: boite(43.36, 0.77, 42.53, 2.24),
    stations: [AX, GUZET, OLMES, ASCOU, FOIX, SAINT_GIRONS],
    stationsPluie: [FOIX, AX, GUZET, endroit('Pamiers', 43.115, 1.612, 290), SAINT_GIRONS, OLMES, endroit('Mirepoix', 43.088, 1.874, 310), endroit('Tarascon-sur-Ariège', 42.847, 1.605, 480), ASCOU],
    villes: [
      ['Foix', 42.965, 1.607], ['Pamiers', 43.115, 1.612], ['Saint-Girons', 42.985, 1.145], ['Mirepoix', 43.088, 1.874], ['Lavelanet', 42.934, 1.849],
      ['Ax-les-Thermes', 42.72, 1.838], ['Tarascon-sur-Ariège', 42.847, 1.605], ['Andorre-la-Vieille', 42.507, 1.522],
    ],
    lieux: [
      ['Foix', 42.965, 1.607], ['Pamiers', 43.115, 1.612], ['Saint-Girons', 42.985, 1.145], ['Ax-les-Thermes', 42.72, 1.838], ['Mirepoix', 43.088, 1.874],
      ['Lavelanet', 42.934, 1.849], ['Aulus-les-Bains', 42.79, 1.335], ['Tarascon-sur-Ariège', 42.847, 1.605], ['Castillon-en-Couserans', 42.921, 1.033],
    ],
  },
  {
    id: 'mediterranee',
    nom: 'Pourtour méditerranéen',
    titre: 'MÉDITERRANÉE',
    // Du Roussillon à la Côte d'Azur, avec les Cévennes, le Vaucluse et la Corse.
    deps: ['66', '11', '34', '30', '48', '07', '84', '13', '83', '06', '2A', '2B'],
    latitude: 43.4,
    reliefs: ['relief-pyrenees', 'relief-alpes', 'relief-france'],
    boite: boite(45.38, 1.69, 41.35, 9.57),
    stations: [AIGOUAL, ISOLA, FONT_ROMEU, endroit('Mont Ventoux', 44.174, 5.279, 1900, 'au mont Ventoux'), endroit('Col de Vizzavona', 42.117, 9.133, 1160, 'au col de Vizzavona'), endroit('Mont Lozère', 44.435, 3.747, 1650, 'au mont Lozère'), CANIGOU, AURON, ANGLES, VALBERG],
    stationsPluie: [
      PERPIGNAN, endroit('Montpellier', 43.611, 3.877, 40), endroit('Marseille', 43.296, 5.37, 40), endroit('Nice', 43.71, 7.262, 20), endroit('Ajaccio', 41.927, 8.737, 20),
      AIGOUAL, endroit('Aubenas', 44.62, 4.39, 300), endroit('Toulon', 43.124, 5.928, 20), endroit('Bastia', 42.697, 9.451, 30), endroit('Nîmes', 43.837, 4.36, 60), ISOLA,
      endroit('Béziers', 43.344, 3.216, 60), endroit('Avignon', 43.949, 4.806, 30),
    ],
    villes: [
      ['Perpignan', 42.699, 2.895], ['Narbonne', 43.184, 3.003], ['Béziers', 43.344, 3.216], ['Montpellier', 43.611, 3.877], ['Nîmes', 43.837, 4.36],
      ['Avignon', 43.949, 4.806], ['Marseille', 43.296, 5.37], ['Toulon', 43.124, 5.928], ['Nice', 43.71, 7.262], ['Ajaccio', 41.927, 8.737],
      ['Bastia', 42.697, 9.451], ['Carcassonne', 43.213, 2.351], ['Alès', 44.125, 4.081], ['Mende', 44.518, 3.501], ['Privas', 44.735, 4.599],
    ],
    lieux: [
      ['Perpignan', 42.699, 2.895], ['Montpellier', 43.611, 3.877], ['Marseille', 43.296, 5.37], ['Nice', 43.71, 7.262], ['Ajaccio', 41.927, 8.737],
      ['Villefort', 44.44, 3.933], ['Aubenas', 44.62, 4.39], ['Toulon', 43.124, 5.928], ['Bastia', 42.697, 9.451], ['Nîmes', 43.837, 4.36],
      ['Béziers', 43.344, 3.216], ['Avignon', 43.949, 4.806], ['Narbonne', 43.184, 3.003], ['Porto-Vecchio', 41.591, 9.279],
    ],
  },
];

export const zoneNeige = (id: string | null | undefined): ZoneNeige => ZONES_NEIGE.find((z) => z.id === id) ?? ZONES_NEIGE[0];
