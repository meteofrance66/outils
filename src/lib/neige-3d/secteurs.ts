/**
 * Secteurs de la neige en 3D (les Pyrénées, du Pays basque à la Méditerranée) : cadre, angle de vue de départ et lieux nommés. Les reliefs et
 * les photos de chaque secteur sont préparés par scripts/relief-3d.mts (public/geo/neige-3d/).
 */
export type IdSecteur3D =
  | 'chaine' | 'ensemble'
  | 'po' | 'cerdagne-capcir' | 'canigou-vallespir' | 'madres-conflent'
  | 'aude' | 'pays-de-sault' | 'corbieres' | 'montagne-noire'
  | 'ariege' | 'haute-ariege' | 'couserans'
  | 'luchonnais'
  | 'hautes-pyrenees' | 'tourmalet' | 'cauterets-gavarnie' | 'aure-louron'
  | 'pyrenees-atlantiques' | 'ossau' | 'aspe-baretous' | 'pays-basque';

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
  /** Vue de départ en 16:9, si la vue ordinaire y laisse trop de vide (chaîne très allongée). */
  vueLarge?: Vue3D;
  /** Noms des lieux, les plus importants d'abord. */
  lieux: string[];
  /**
   * Zone des prévisions (zones-neige.ts) : « pyrenees-est » (PO, Aude, Ariège) par défaut, « pyrenees » (les six départements) pour un
   * secteur qui déborde à l'ouest de l'Ariège.
   */
  massif?: 'pyrenees';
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
  // Haute-Garonne, Hautes-Pyrénées et Pyrénées-Atlantiques. Positions de l'IGN (mairies d'ADMIN EXPRESS, points du géocodeur). Altitudes : cote
  // de la BD CARTO de l'IGN pour les sommets et les cols ; RGE ALTI de l'IGN au point pour les villes et pour les cols sans cote (Soulor,
  // Pierre Saint-Martin, Marie-Blanque) ; la Rhune : Wikidata. Domaines skiables : ceux de zones-neige.ts, et Skiinfo pour Artouste,
  // Val Louron, Hautacam et Gavarnie.
  ski('Superbagnères', 42.7683, 0.5771, 1440, 2260), ski('Le Mourtis', 42.9134, 0.7664, 1350, 1850),
  sommet('Pic Perdiguère', 42.6921, 0.5186, 3222), sommet('Pic de Sauvegarde', 42.6951, 0.6308, 2738), sommet('Pic de Cagire', 42.9466, 0.7659, 1912), sommet('Pic de Maubermé', 42.7937, 0.9188, 2880),
  ville('Luchon', 42.7892, 0.5926, 627), ville('Saint-Gaudens', 43.1069, 0.7236, 401), ville('Montréjeau', 43.0861, 0.5669, 465), ville('Saint-Béat-Lez', 42.915, 0.6923, 499),
  ville('Aspet', 43.0151, 0.8033, 469), ville('Bourg-d’Oueil', 42.8593, 0.4985, 1371),
  col('Port de Balès', 42.8743, 0.5008, 1755), col('Col de Menté', 42.9195, 0.7617, 1343), col('Col du Portillon', 42.7689, 0.66, 1293),
  ski('Grand Tourmalet', 42.9093, 0.1696, 1400, 2500), ski('Saint-Lary', 42.8134, 0.2966, 1700, 2515), ski('Piau-Engaly', 42.784, 0.1592, 1850, 2600), ski('Peyragudes', 42.7863, 0.4593, 1600, 2400),
  ski('Val Louron', 42.7909, 0.3902, 1450, 2100), ski('Cauterets', 42.8862, -0.163, 1730, 2415), ski('Luz-Ardiden', 42.8878, -0.0617, 1680, 2500), ski('Gavarnie', 42.7294, -0.031, 1850, 2400),
  ski('Hautacam', 43.0024, -0.0148, 1500, 1730),
  sommet('Vignemale', 42.774, -0.1476, 3298), sommet('Pic du Midi de Bigorre', 42.9371, 0.1412, 2876), sommet('Pic Long', 42.8008, 0.1004, 3192), sommet('Néouvielle', 42.8352, 0.1151, 3091),
  sommet('Le Taillon', 42.6938, -0.0513, 3144), sommet('Arbizon', 42.8761, 0.2725, 2831), sommet('Pic de Montaigu', 42.9838, 0.0689, 2339),
  ville('Tarbes', 43.2331, 0.0781, 311), ville('Lourdes', 43.0917, -0.0459, 402), ville('Bagnères-de-Bigorre', 43.0681, 0.1506, 542), ville('Argelès-Gazost', 43.0053, -0.101, 461),
  ville('Luz-Saint-Sauveur', 42.872, -0.0043, 705), ville('Barèges', 42.8964, 0.0646, 1230), ville('Gèdre', 42.7854, 0.0205, 1014), ville('Arreau', 42.9049, 0.3593, 701),
  ville('Vielle-Aure', 42.8298, 0.3269, 791), ville('Loudenvielle', 42.7954, 0.4127, 976), ville('Lannemezan', 43.1254, 0.384, 590), ville('Campan', 43.0169, 0.1777, 659),
  ville('Arrens-Marsous', 42.9565, -0.2155, 876),
  col('Col du Tourmalet', 42.9089, 0.1454, 2115), col('Col d’Aspin', 42.9426, 0.3278, 1489), col('Col de Peyresourde', 42.8022, 0.463, 1569), col('Col du Soulor', 42.9608, -0.2618, 1465),
  ski('Gourette', 42.9579, -0.3313, 1400, 2400), ski('Artouste', 42.8985, -0.3969, 1400, 2100), ski('La Pierre Saint-Martin', 42.977, -0.7447, 1500, 2200),
  sommet('Pic du Midi d’Ossau', 42.8431, -0.4382, 2884), sommet('Balaïtous', 42.8392, -0.2903, 3144), sommet('Pic d’Anie', 42.9444, -0.7208, 2504), sommet('Pic d’Orhy', 42.9885, -1.0061, 2017),
  sommet('Pic du Ger', 42.9366, -0.3543, 2613), sommet('La Rhune', 43.3093, -1.6354, 905),
  ville('Pau', 43.2948, -0.3708, 208), ville('Oloron-Sainte-Marie', 43.1944, -0.6052, 227), ville('Laruns', 42.9877, -0.4263, 525), ville('Eaux-Bonnes', 42.9719, -0.3913, 751),
  ville('Arudy', 43.1055, -0.4285, 412), ville('Accous', 42.9744, -0.599, 465), ville('Lescun', 42.9342, -0.635, 891), ville('Bedous', 42.999, -0.6002, 414), ville('Arette', 43.0952, -0.7162, 325),
  ville('Mauléon-Licharre', 43.22, -0.8895, 138), ville('Tardets-Sorholus', 43.1172, -0.8643, 216), ville('Larrau', 43.0188, -0.9556, 628), ville('Saint-Jean-Pied-de-Port', 43.1633, -1.2381, 164),
  ville('Bayonne', 43.4934, -1.4752, 3), ville('Biarritz', 43.4832, -1.5585, 23), ville('Saint-Jean-de-Luz', 43.3875, -1.6641, 3), ville('Hendaye', 43.3585, -1.7745, 26),
  ville('Espelette', 43.3402, -1.4459, 64), ville('Sare', 43.3127, -1.5805, 75), ville('Cambo-les-Bains', 43.3612, -1.3993, 66), ville('Saint-Étienne-de-Baïgorry', 43.1787, -1.3406, 154),
  ville('Mendive', 43.126, -1.1348, 293), ville('Chalets d’Iraty', 43.0361, -1.0355, 1335),
  col('Col d’Aubisque', 42.9765, -0.3398, 1709), col('Col du Pourtalet', 42.8059, -0.4183, 1794), col('Col du Somport', 42.7959, -0.5259, 1632),
  col('Col de la Pierre Saint-Martin', 42.9699, -0.7665, 1768), col('Col de Marie-Blanque', 43.0706, -0.5072, 1040), col('Col d’Organbidexka', 43.0353, -1.0229, 1284),
];

export const lieu3D = (nom: string): Lieu3D => {
  const l = LIEUX_3D.find((x) => x.nom === nom);
  if (!l) throw new Error(`Lieu inconnu : ${nom}`);
  return l;
};

const PO = 'Pyrénées-Orientales';
const AUDE = 'Aude';
const ARIEGE = 'Ariège';
const HG = 'Haute-Garonne';
const HP = 'Hautes-Pyrénées';
const PA = 'Pyrénées-Atlantiques';

export const SECTEURS_3D: Secteur3D[] = [
  {
    id: 'chaine', nom: 'Toute la chaîne', groupe: 'Vue d’ensemble', ou: 'dans les Pyrénées', massif: 'pyrenees',
    nord: 43.56, sud: 42.3, ouest: -1.85, est: 3.25, zoom: 9, zoomPhoto: 10, relief: 4,
    // En hauteur, la chaîne se voit dans sa longueur, depuis la Méditerranée ; en 16:9, de face, depuis le nord.
    vue: { azimut: 75, hauteur: 31, distance: 0.675 }, vueLarge: { azimut: 0, hauteur: 38, distance: 0.8 },
    lieux: ['Font-Romeu', 'Cauterets', 'Saint-Lary', 'Ax 3 Domaines', 'Gourette', 'La Pierre Saint-Martin', 'Superbagnères', 'Grand Tourmalet', 'Guzet', 'Perpignan', 'Pau', 'Tarbes', 'Bayonne', 'Foix', 'Canigou', 'Vignemale', 'Pic du Midi de Bigorre', 'Les Angles', 'Carcassonne'],
  },
  {
    id: 'ensemble', nom: 'PO, Aude et Ariège', groupe: 'Vue d’ensemble', ou: 'dans les PO, l’Aude et l’Ariège',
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
  {
    id: 'luchonnais', nom: 'Luchon et Comminges (Superbagnères, Mourtis)', groupe: HG, ou: 'à Luchon et en Comminges', massif: 'pyrenees',
    nord: 43.15, sud: 42.66, ouest: 0.38, est: 0.98, zoom: 11, zoomPhoto: 12, relief: 1.8, vue: { azimut: 15, hauteur: 28, distance: 1.05 },
    lieux: ['Superbagnères', 'Luchon', 'Le Mourtis', 'Peyragudes', 'Saint-Gaudens', 'Pic Perdiguère', 'Pic de Cagire', 'Port de Balès', 'Col de Menté', 'Pic de Maubermé', 'Saint-Béat-Lez', 'Montréjeau', 'Bourg-d’Oueil', 'Aspet', 'Col du Portillon', 'Pic de Sauvegarde'],
  },
  {
    id: 'hautes-pyrenees', nom: 'Tout le département', groupe: HP, ou: 'dans les Hautes-Pyrénées', massif: 'pyrenees',
    nord: 43.33, sud: 42.66, ouest: -0.36, est: 0.62, zoom: 10, zoomPhoto: 11, relief: 2.4, vue: { azimut: 20, hauteur: 30, distance: 1.05 },
    lieux: ['Saint-Lary', 'Cauterets', 'Grand Tourmalet', 'Piau-Engaly', 'Peyragudes', 'Luz-Ardiden', 'Tarbes', 'Lourdes', 'Vignemale', 'Pic du Midi de Bigorre', 'Bagnères-de-Bigorre', 'Gavarnie', 'Val Louron', 'Hautacam', 'Col du Tourmalet', 'Argelès-Gazost', 'Arreau', 'Lannemezan'],
  },
  {
    id: 'tourmalet', nom: 'Tourmalet et pic du Midi (La Mongie, Barèges)', groupe: HP, ou: 'au Tourmalet et au pic du Midi', massif: 'pyrenees',
    nord: 43.1, sud: 42.8, ouest: -0.02, est: 0.42, zoom: 11, zoomPhoto: 12, relief: 1.7, vue: { azimut: 20, hauteur: 28, distance: 1.05 },
    lieux: ['Grand Tourmalet', 'Pic du Midi de Bigorre', 'Col du Tourmalet', 'Bagnères-de-Bigorre', 'Barèges', 'Col d’Aspin', 'Arbizon', 'Campan', 'Pic de Montaigu', 'Luz-Saint-Sauveur', 'Arreau', 'Néouvielle'],
  },
  {
    id: 'cauterets-gavarnie', nom: 'Cauterets, Luz et Gavarnie', groupe: HP, ou: 'à Cauterets, à Luz et à Gavarnie', massif: 'pyrenees',
    nord: 43.02, sud: 42.66, ouest: -0.32, est: 0.18, zoom: 11, zoomPhoto: 12, relief: 1.6, vue: { azimut: 15, hauteur: 28, distance: 1.05 },
    lieux: ['Cauterets', 'Luz-Ardiden', 'Gavarnie', 'Vignemale', 'Hautacam', 'Luz-Saint-Sauveur', 'Le Taillon', 'Argelès-Gazost', 'Barèges', 'Balaïtous', 'Gèdre', 'Col du Tourmalet', 'Pic Long', 'Arrens-Marsous'],
  },
  {
    id: 'aure-louron', nom: 'Aure et Louron (Saint-Lary, Piau, Peyragudes)', groupe: HP, ou: 'en vallées d’Aure et du Louron', massif: 'pyrenees',
    nord: 42.98, sud: 42.7, ouest: 0.1, est: 0.58, zoom: 11, zoomPhoto: 12, relief: 1.7, vue: { azimut: 15, hauteur: 28, distance: 1.05 },
    lieux: ['Saint-Lary', 'Piau-Engaly', 'Peyragudes', 'Val Louron', 'Arreau', 'Col d’Aspin', 'Col de Peyresourde', 'Néouvielle', 'Arbizon', 'Loudenvielle', 'Vielle-Aure', 'Bourg-d’Oueil'],
  },
  {
    id: 'pyrenees-atlantiques', nom: 'Tout le département', groupe: PA, ou: 'dans les Pyrénées-Atlantiques', massif: 'pyrenees',
    nord: 43.56, sud: 42.76, ouest: -1.84, est: 0.02, zoom: 10, zoomPhoto: 11, relief: 2.6, vue: { azimut: 15, hauteur: 30, distance: 1.05 },
    lieux: ['Gourette', 'La Pierre Saint-Martin', 'Artouste', 'Pau', 'Bayonne', 'Pic du Midi d’Ossau', 'Pic d’Anie', 'Oloron-Sainte-Marie', 'Col d’Aubisque', 'Saint-Jean-Pied-de-Port', 'La Rhune', 'Chalets d’Iraty', 'Laruns', 'Pic d’Orhy', 'Mauléon-Licharre', 'Col du Somport', 'Biarritz', 'Balaïtous'],
  },
  {
    id: 'ossau', nom: 'Vallée d’Ossau (Gourette, Artouste)', groupe: PA, ou: 'en vallée d’Ossau', massif: 'pyrenees',
    nord: 43.14, sud: 42.78, ouest: -0.6, est: -0.18, zoom: 11, zoomPhoto: 12, relief: 1.6, vue: { azimut: 15, hauteur: 28, distance: 1.05 },
    lieux: ['Gourette', 'Artouste', 'Pic du Midi d’Ossau', 'Laruns', 'Col d’Aubisque', 'Col du Pourtalet', 'Balaïtous', 'Eaux-Bonnes', 'Pic du Ger', 'Col du Soulor', 'Arudy', 'Col de Marie-Blanque', 'Arrens-Marsous'],
  },
  {
    id: 'aspe-baretous', nom: 'Aspe et Barétous (La Pierre Saint-Martin)', groupe: PA, ou: 'en vallée d’Aspe et en Barétous', massif: 'pyrenees',
    nord: 43.22, sud: 42.77, ouest: -0.95, est: -0.42, zoom: 11, zoomPhoto: 12, relief: 1.6, vue: { azimut: 20, hauteur: 28, distance: 1.05 },
    lieux: ['La Pierre Saint-Martin', 'Pic d’Anie', 'Col du Somport', 'Oloron-Sainte-Marie', 'Lescun', 'Accous', 'Bedous', 'Arette', 'Col de Marie-Blanque', 'Col de la Pierre Saint-Martin', 'Tardets-Sorholus', 'Pic du Midi d’Ossau'],
  },
  {
    id: 'pays-basque', nom: 'Pays basque (Iraty, la Rhune)', groupe: PA, ou: 'au Pays basque', massif: 'pyrenees',
    nord: 43.53, sud: 42.93, ouest: -1.82, est: -0.82, zoom: 10, zoomPhoto: 12, relief: 2.6, vue: { azimut: 350, hauteur: 30, distance: 1.05 },
    lieux: ['Chalets d’Iraty', 'Pic d’Orhy', 'La Rhune', 'Bayonne', 'Col d’Organbidexka', 'Saint-Jean-Pied-de-Port', 'Mauléon-Licharre', 'Saint-Jean-de-Luz', 'Espelette', 'Larrau', 'Tardets-Sorholus', 'Saint-Étienne-de-Baïgorry', 'Biarritz', 'Hendaye', 'Cambo-les-Bains', 'Mendive', 'Sare'],
  },
];

/** Vue de départ d'un secteur pour un format d'affiche. */
export const vueDeDepart = (s: Secteur3D, format: string): Vue3D => (format === '16x9' && s.vueLarge) || s.vue;

export const secteur3D = (id: string | null | undefined): Secteur3D => SECTEURS_3D.find((s) => s.id === id) ?? SECTEURS_3D.find((s) => s.id === 'po')!;
