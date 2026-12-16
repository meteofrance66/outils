import { versMonde, type Boite } from './projection-france';

/**
 * Zones des vidéos (neige, pluie / neige, total des précipitations) : départements calculés, cadre de la carte, stations de ski
 * (bas et haut du domaine, altitudes arrondies), villes et sommets (une seule altitude), villes repères et lieux des cumuls totaux.
 */

export type IdZoneNeige = 'pyrenees' | 'alpes' | 'pyrenees-est' | 'po' | 'mediterranee';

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
  /** Bulles de la vidéo « pluie / neige », quand les stations de ski seules ne diraient rien de la pluie en plaine (défaut : `stations`). */
  stationsPluie?: StationSki[];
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

/** Ville ou sommet à une altitude donnée. */
const endroit = (nom: string, lat: number, lon: number, alt: number, a?: string): StationSki => ({ nom, lat, lon, bas: alt, haut: alt, simple: true, ...(a ? { a } : {}) });

const PIERRE = ski('La Pierre Saint-Martin', 42.976, -0.746, 1500, 2200);
const AX = ski('Ax 3 Domaines', 42.695, 1.81, 1400, 2400);
const FONT_ROMEU = ski('Font-Romeu', 42.505, 2.035, 1750, 2213);
const GUZET = ski('Guzet', 42.785, 1.305, 1100, 2100);
const ANGLES = ski('Les Angles', 42.57, 2.075, 1600, 2400);
const PORTE = ski('Porté-Puymorens', 42.548, 1.832, 1600, 2500);
const CAMURAC = ski('Camurac', 42.788, 1.915, 1400, 1800);
const FORMIGUERES = ski('Formiguères', 42.614, 2.104, 1700, 2350);
const CAMBRE = ski('Cambre d’Aze', 42.49, 2.11, 1640, 2400);
const ISOLA = ski('Isola 2000', 44.186, 7.157, 1800, 2610);
const AURON = ski('Auron', 44.227, 6.929, 1600, 2450);
const VALBERG = ski('Valberg', 44.096, 6.93, 1430, 2100);

const CANIGOU = endroit('Canigou', 42.519, 2.456, 2784, 'au Canigou');
const AIGOUAL = endroit('Mont Aigoual', 44.121, 3.581, 1565, 'au mont Aigoual');
const PERPIGNAN = endroit('Perpignan', 42.699, 2.895, 40);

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
      AX, FONT_ROMEU, GUZET, ANGLES, ski('Les Monts d’Olmes', 42.843, 1.808, 1400, 2000), FORMIGUERES, PORTE, CAMURAC,
      ski('Ascou-Pailhères', 42.72, 1.89, 1500, 2030), CAMBRE,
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
      PERPIGNAN, FONT_ROMEU, endroit('Céret', 42.486, 2.748, 150), endroit('Prades', 42.617, 2.422, 360), CANIGOU, endroit('Argelès-sur-Mer', 42.546, 3.023, 20),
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
