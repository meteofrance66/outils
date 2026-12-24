/**
 * Secteurs de la neige en 3D (Pyrénées-Orientales, Aude, Ariège) : cadre, angle de vue de départ et lieux nommés. Les reliefs et les photos de
 * chaque secteur sont préparés par scripts/relief-3d.mts (public/geo/neige-3d/).
 */
export type IdSecteur3D =
  | 'ensemble'
  | 'po' | 'cerdagne-capcir' | 'canigou-vallespir' | 'madres-conflent'
  | 'aude' | 'pays-de-sault' | 'corbieres' | 'montagne-noire'
  | 'ariege' | 'haute-ariege' | 'couserans';

export type GenreLieu = 'ski' | 'ville' | 'sommet' | 'col';

export interface Lieu3D {
  nom: string;
  lat: number;
  lon: number;
  genre: GenreLieu;
  /** Altitude (m) du lieu ; bas du domaine pour une station de ski. */
  alt: number;
  /** Haut du domaine skiable (m). */
  haut?: number;
}

export interface Vue3D {
  /** Direction d'où l'on regarde (degrés, 0 = depuis le nord, 90 = depuis l'est). */
  azimut: number;
  /** Hauteur du regard au-dessus de l'horizon (degrés). */
  hauteur: number;
  /** Distance au centre, en largeurs de secteur (la plus grande des deux). */
  distance: number;
}

export interface Secteur3D {
  id: IdSecteur3D;
  nom: string;
  groupe: string;
  /** Fin du titre : « Neige [en Cerdagne et en Capcir] ». */
  ou: string;
  nord: number;
  sud: number;
  ouest: number;
  est: number;
  /** Zoom des tuiles d'altitude (10 ≈ 112 m, 11 ≈ 56 m par point) et de la photo. */
  zoom: number;
  zoomPhoto: number;
  /** Exagération du relief. */
  relief: number;
  vue: Vue3D;
  /** Noms des lieux, les plus importants d'abord. */
  lieux: string[];
}

const ski = (nom: string, lat: number, lon: number, alt: number, haut: number): Lieu3D => ({ nom, lat, lon, genre: 'ski', alt, haut });
const ville = (nom: string, lat: number, lon: number, alt: number): Lieu3D => ({ nom, lat, lon, genre: 'ville', alt });
const sommet = (nom: string, lat: number, lon: number, alt: number): Lieu3D => ({ nom, lat, lon, genre: 'sommet', alt });
const col = (nom: string, lat: number, lon: number, alt: number): Lieu3D => ({ nom, lat, lon, genre: 'col', alt });

export const LIEUX_3D: Lieu3D[] = [
  // Pyrénées-Orientales
  ski('Font-Romeu', 42.5145, 2.0135, 1750, 2213), ski('Les Angles', 42.5665, 2.049, 1600, 2400), ski('Formiguères', 42.6135, 2.0605, 1700, 2350),
  ski('Porté-Puymorens', 42.5505, 1.816, 1600, 2500), ski('Cambre d’Aze', 42.474, 2.127, 1640, 2400),
  sommet('Pic Carlit', 42.5705, 1.9319, 2921), sommet('Canigou', 42.519, 2.4566, 2784), sommet('Puigmal', 42.3831, 2.1166, 2910), sommet('Madrès', 42.6524, 2.1921, 2469),
  sommet('Pic du Géant', 42.4262, 2.2333, 2881),
  ville('Mont-Louis', 42.508, 2.123, 1570), ville('Saillagouse', 42.458, 2.039, 1300), ville('Bourg-Madame', 42.434, 1.945, 1140), ville('Olette', 42.555, 2.271, 610),
  ville('Prades', 42.617, 2.421, 350), ville('Vernet-les-Bains', 42.549, 2.39, 680), ville('Prats-de-Mollo', 42.404, 2.479, 740), ville('Arles-sur-Tech', 42.455, 2.635, 280),
  ville('Céret', 42.486, 2.749, 170), ville('Perpignan', 42.699, 2.895, 30), ville('Argelès-sur-Mer', 42.549, 3.021, 10), ville('Thuir', 42.633, 2.756, 100),
  ville('Banyuls-sur-Mer', 42.481, 3.13, 0), ville('Mosset', 42.668, 2.348, 700), ville('Sournia', 42.728, 2.442, 540), ville('Saint-Paul-de-Fenouillet', 42.811, 2.503, 250),
  ville('Le Perthus', 42.464, 2.863, 290),
  col('Col de Puymorens', 42.5605, 1.8125, 1920), col('Col de Jau', 42.6888, 2.256, 1506), col('Col de la Llose', 42.555, 2.1365, 1866),
  // Aude
  ski('Camurac', 42.776, 1.92, 1400, 1800), sommet('Pic de Nore', 43.4249, 2.463, 1211), sommet('Bugarach', 42.8641, 2.3789, 1230), sommet('Dourmidou', 42.7084, 2.2656, 1843),
  ville('Belcaire', 42.815, 1.958, 1010), ville('Quillan', 42.875, 2.185, 290), ville('Axat', 42.805, 2.234, 400), ville('Espezel', 42.821, 2.021, 900),
  ville('Roquefort-de-Sault', 42.739, 2.201, 990), ville('Escouloubre', 42.739, 2.126, 990), ville('Mouthoumet', 42.96, 2.527, 540), ville('Carcassonne', 43.212, 2.353, 110),
  ville('Narbonne', 43.184, 3.004, 10), ville('Limoux', 43.053, 2.218, 170), ville('Castelnaudary', 43.317, 1.953, 180), ville('Lézignan-Corbières', 43.2, 2.758, 50),
  ville('Couiza', 42.943, 2.255, 230), ville('Rennes-le-Château', 42.928, 2.264, 510), ville('Tuchan', 42.889, 2.719, 160), ville('Cuxac-Cabardès', 43.371, 2.283, 520),
  ville('Mas-Cabardès', 43.371, 2.363, 320), ville('Pradelles-Cabardès', 43.409, 2.446, 840), ville('Mazamet', 43.49, 2.376, 250), ville('Caunes-Minervois', 43.327, 2.528, 200),
  // Ariège
  ski('Ax 3 Domaines', 42.692, 1.807, 1400, 2400), ski('Ascou-Pailhères', 42.7255, 1.9285, 1500, 2030), ski('Monts d’Olmes', 42.836, 1.785, 1400, 2000), ski('Guzet', 42.78, 1.302, 1100, 2100),
  ski('Plateau de Beille', 42.7255, 1.6945, 1650, 2000),
  sommet('Mont Valier', 42.7975, 1.0857, 2838), sommet('Pique d’Estats', 42.6669, 1.3978, 3143), sommet('Saint-Barthélemy', 42.8185, 1.7725, 2348), sommet('Dent d’Orlu', 42.662, 1.9346, 2222),
  sommet('Crabère', 42.8254, 0.858, 2630),
  ville('Foix', 42.964, 1.605, 390), ville('Saint-Girons', 42.983, 1.146, 390), ville('Pamiers', 43.115, 1.608, 290), ville('Mirepoix', 43.088, 1.874, 310),
  ville('Lavelanet', 42.938, 1.852, 510), ville('Tarascon-sur-Ariège', 42.849, 1.605, 470), ville('Ax-les-Thermes', 42.72, 1.837, 710), ville('Aulus-les-Bains', 42.791, 1.339, 760),
  ville('Massat', 42.889, 1.348, 660), ville('Seix', 42.864, 1.202, 510), ville('Castillon-en-Couserans', 42.921, 1.033, 570), ville('L’Hospitalet', 42.588, 1.798, 1430),
  ville('Vicdessos', 42.768, 1.499, 720), ville('Pas de la Case', 42.5425, 1.7335, 2085),
  col('Col de Pailhères', 42.7335, 1.989, 2001), col('Port de Lers', 42.8065, 1.4155, 1517), col('Col de la Core', 42.8575, 1.1025, 1395),
];

export const lieu3D = (nom: string): Lieu3D => {
  const l = LIEUX_3D.find((x) => x.nom === nom);
  if (!l) throw new Error(`Lieu inconnu : ${nom}`);
  return l;
};

const PO = 'Pyrénées-Orientales';
const AUDE = 'Aude';
const ARIEGE = 'Ariège';

export const SECTEURS_3D: Secteur3D[] = [
  {
    id: 'ensemble', nom: 'Les 3 départements', groupe: 'Vue d’ensemble', ou: 'dans les PO, l’Aude et l’Ariège',
    nord: 43.5, sud: 42.3, ouest: 0.8, est: 3.25, zoom: 10, zoomPhoto: 11, relief: 3, vue: { azimut: 20, hauteur: 34, distance: 1.05 },
    lieux: ['Font-Romeu', 'Ax 3 Domaines', 'Guzet', 'Canigou', 'Camurac', 'Perpignan', 'Carcassonne', 'Foix', 'Pic de Nore', 'Les Angles', 'Saint-Girons', 'Narbonne', 'Monts d’Olmes', 'Porté-Puymorens', 'Quillan', 'Pamiers', 'Prades', 'Céret'],
  },
  {
    id: 'po', nom: 'Tout le département', groupe: PO, ou: 'dans les Pyrénées-Orientales',
    nord: 42.95, sud: 42.3, ouest: 1.7, est: 3.2, zoom: 10, zoomPhoto: 11, relief: 2.4, vue: { azimut: 55, hauteur: 30, distance: 1 },
    lieux: ['Font-Romeu', 'Canigou', 'Les Angles', 'Perpignan', 'Porté-Puymorens', 'Formiguères', 'Cambre d’Aze', 'Prades', 'Céret', 'Pic Carlit', 'Puigmal', 'Prats-de-Mollo', 'Madrès', 'Argelès-sur-Mer', 'Saint-Paul-de-Fenouillet', 'Mont-Louis', 'Vernet-les-Bains'],
  },
  {
    id: 'cerdagne-capcir', nom: 'Cerdagne et Capcir', groupe: PO, ou: 'en Cerdagne et en Capcir',
    nord: 42.68, sud: 42.36, ouest: 1.69, est: 2.22, zoom: 11, zoomPhoto: 12, relief: 1.7, vue: { azimut: 145, hauteur: 28, distance: 1.05 },
    lieux: ['Font-Romeu', 'Les Angles', 'Formiguères', 'Porté-Puymorens', 'Cambre d’Aze', 'Pic Carlit', 'Puigmal', 'Mont-Louis', 'Saillagouse', 'Bourg-Madame', 'Col de Puymorens', 'Madrès', 'Pas de la Case', 'Col de la Llose'],
  },
  {
    id: 'canigou-vallespir', nom: 'Canigou et Vallespir', groupe: PO, ou: 'au Canigou et en Vallespir',
    nord: 42.66, sud: 42.35, ouest: 2.2, est: 2.8, zoom: 11, zoomPhoto: 12, relief: 1.7, vue: { azimut: 35, hauteur: 26, distance: 1 },
    lieux: ['Canigou', 'Prats-de-Mollo', 'Prades', 'Vernet-les-Bains', 'Céret', 'Pic du Géant', 'Arles-sur-Tech', 'Olette', 'Thuir'],
  },
  {
    id: 'madres-conflent', nom: 'Madrès et Conflent', groupe: PO, ou: 'au Madrès et en Conflent',
    nord: 42.8, sud: 42.5, ouest: 2.01, est: 2.55, zoom: 11, zoomPhoto: 12, relief: 1.8, vue: { azimut: 60, hauteur: 27, distance: 1.05 },
    lieux: ['Madrès', 'Prades', 'Col de Jau', 'Canigou', 'Formiguères', 'Les Angles', 'Mosset', 'Olette', 'Dourmidou', 'Vernet-les-Bains', 'Sournia', 'Mont-Louis', 'Roquefort-de-Sault'],
  },
  {
    id: 'aude', nom: 'Tout le département', groupe: AUDE, ou: 'dans l’Aude',
    nord: 43.47, sud: 42.63, ouest: 1.68, est: 3.25, zoom: 10, zoomPhoto: 11, relief: 3, vue: { azimut: 30, hauteur: 32, distance: 1.05 },
    lieux: ['Camurac', 'Pic de Nore', 'Carcassonne', 'Quillan', 'Narbonne', 'Madrès', 'Belcaire', 'Limoux', 'Bugarach', 'Castelnaudary', 'Mouthoumet', 'Roquefort-de-Sault', 'Lézignan-Corbières'],
  },
  {
    id: 'pays-de-sault', nom: 'Pays de Sault et Camurac', groupe: AUDE, ou: 'en Pays de Sault',
    nord: 42.95, sud: 42.68, ouest: 1.8, est: 2.3, zoom: 11, zoomPhoto: 12, relief: 1.9, vue: { azimut: 35, hauteur: 28, distance: 1.05 },
    lieux: ['Camurac', 'Belcaire', 'Quillan', 'Col de Pailhères', 'Roquefort-de-Sault', 'Axat', 'Espezel', 'Dourmidou', 'Escouloubre', 'Ascou-Pailhères', 'Ax-les-Thermes', 'Lavelanet'],
  },
  {
    id: 'corbieres', nom: 'Corbières et Bugarach', groupe: AUDE, ou: 'dans les Corbières',
    nord: 43.1, sud: 42.78, ouest: 2.15, est: 2.8, zoom: 11, zoomPhoto: 12, relief: 2.4, vue: { azimut: 130, hauteur: 27, distance: 1 },
    lieux: ['Bugarach', 'Mouthoumet', 'Quillan', 'Limoux', 'Saint-Paul-de-Fenouillet', 'Tuchan', 'Rennes-le-Château', 'Couiza'],
  },
  {
    id: 'montagne-noire', nom: 'Montagne Noire', groupe: AUDE, ou: 'en Montagne Noire',
    nord: 43.55, sud: 43.27, ouest: 2.12, est: 2.75, zoom: 11, zoomPhoto: 12, relief: 3, vue: { azimut: 160, hauteur: 27, distance: 1 },
    lieux: ['Pic de Nore', 'Pradelles-Cabardès', 'Mazamet', 'Mas-Cabardès', 'Cuxac-Cabardès', 'Caunes-Minervois'],
  },
  {
    id: 'ariege', nom: 'Tout le département', groupe: ARIEGE, ou: 'en Ariège',
    nord: 43.32, sud: 42.55, ouest: 0.8, est: 2.18, zoom: 10, zoomPhoto: 11, relief: 2.3, vue: { azimut: 15, hauteur: 30, distance: 1.05 },
    lieux: ['Ax 3 Domaines', 'Guzet', 'Foix', 'Monts d’Olmes', 'Mont Valier', 'Saint-Girons', 'Ascou-Pailhères', 'Pique d’Estats', 'Pamiers', 'Plateau de Beille', 'Tarascon-sur-Ariège', 'Mirepoix', 'Ax-les-Thermes', 'Saint-Barthélemy', 'Lavelanet', 'Aulus-les-Bains'],
  },
  {
    id: 'haute-ariege', nom: 'Haute-Ariège (Ax, Beille, Olmes)', groupe: ARIEGE, ou: 'en Haute-Ariège',
    nord: 42.88, sud: 42.52, ouest: 1.45, est: 2.03, zoom: 11, zoomPhoto: 12, relief: 1.7, vue: { azimut: 20, hauteur: 28, distance: 1.05 },
    lieux: ['Ax 3 Domaines', 'Plateau de Beille', 'Monts d’Olmes', 'Ascou-Pailhères', 'Ax-les-Thermes', 'Saint-Barthélemy', 'L’Hospitalet', 'Pas de la Case', 'Tarascon-sur-Ariège', 'Col de Pailhères', 'Dent d’Orlu', 'Porté-Puymorens', 'Vicdessos', 'Camurac'],
  },
  {
    id: 'couserans', nom: 'Couserans (Guzet, Valier)', groupe: ARIEGE, ou: 'en Couserans',
    nord: 43.0, sud: 42.66, ouest: 0.88, est: 1.47, zoom: 11, zoomPhoto: 12, relief: 1.7, vue: { azimut: 15, hauteur: 28, distance: 1.05 },
    lieux: ['Guzet', 'Mont Valier', 'Saint-Girons', 'Aulus-les-Bains', 'Pique d’Estats', 'Massat', 'Seix', 'Col de la Core', 'Port de Lers', 'Castillon-en-Couserans'],
  },
];

export const secteur3D = (id: string | null | undefined): Secteur3D => SECTEURS_3D.find((s) => s.id === id) ?? SECTEURS_3D[1];
