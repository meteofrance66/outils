/**
 * Grandes villes et chefs-lieux : nom, latitude, longitude, département. Classées par importance (les premières sont étiquetées en
 * priorité sur une carte) : repères des vues radar et des vidéos d'observations, pour la France, une région ou un département.
 */
export type VilleRepere = [nom: string, lat: number, lon: number, dep: string];

export const VILLES_REPERES: VilleRepere[] = [
  ['Paris', 48.857, 2.352, '75'], ['Marseille', 43.296, 5.37, '13'], ['Lyon', 45.764, 4.836, '69'], ['Toulouse', 43.604, 1.444, '31'],
  ['Nice', 43.71, 7.262, '06'], ['Nantes', 47.218, -1.554, '44'], ['Montpellier', 43.611, 3.877, '34'], ['Strasbourg', 48.573, 7.752, '67'],
  ['Bordeaux', 44.838, -0.579, '33'], ['Lille', 50.629, 3.057, '59'], ['Rennes', 48.117, -1.678, '35'], ['Reims', 49.258, 4.032, '51'],
  ['Toulon', 43.124, 5.928, '83'], ['Grenoble', 45.188, 5.725, '38'], ['Dijon', 47.322, 5.041, '21'], ['Angers', 47.478, -0.563, '49'],
  ['Nîmes', 43.837, 4.36, '30'], ['Clermont-Ferrand', 45.777, 3.087, '63'], ['Le Mans', 48.006, 0.199, '72'], ['Brest', 48.39, -4.486, '29'],
  ['Tours', 47.394, 0.684, '37'], ['Amiens', 49.894, 2.296, '80'], ['Limoges', 45.833, 1.262, '87'], ['Metz', 49.119, 6.176, '57'],
  ['Perpignan', 42.699, 2.895, '66'], ['Orléans', 47.902, 1.909, '45'], ['Rouen', 49.443, 1.099, '76'], ['Caen', 49.183, -0.371, '14'],
  ['Nancy', 48.692, 6.184, '54'], ['Avignon', 43.949, 4.806, '84'], ['Poitiers', 46.58, 0.34, '86'], ['Saint-Étienne', 45.439, 4.387, '42'],
  ['Besançon', 47.238, 6.024, '25'], ['Annecy', 45.899, 6.129, '74'], ['Ajaccio', 41.919, 8.738, '2A'], ['Bastia', 42.697, 9.451, '2B'],
  ['Pau', 43.295, -0.37, '64'], ['Bayonne', 43.493, -1.475, '64'], ['La Rochelle', 46.16, -1.152, '17'], ['Troyes', 48.297, 4.074, '10'],
  ['Cherbourg', 49.639, -1.616, '50'], ['Vannes', 47.659, -2.76, '56'], ['Quimper', 47.996, -4.102, '29'], ['Saint-Brieuc', 48.514, -2.76, '22'],
  ['Mulhouse', 47.75, 7.336, '68'], ['Colmar', 48.079, 7.358, '68'], ['Belfort', 47.64, 6.863, '90'], ['Épinal', 48.173, 6.45, '88'],
  ['Charleville-Mézières', 49.762, 4.719, '08'], ['Laon', 49.564, 3.62, '02'], ['Arras', 50.293, 2.781, '62'], ['Beauvais', 49.43, 2.083, '60'],
  ['Évreux', 49.027, 1.151, '27'], ['Chartres', 48.447, 1.489, '28'], ['Alençon', 48.432, 0.091, '61'], ['Laval', 48.073, -0.77, '53'],
  ['La Roche-sur-Yon', 46.67, -1.426, '85'], ['Niort', 46.324, -0.459, '79'], ['Angoulême', 45.649, 0.156, '16'], ['Périgueux', 45.184, 0.721, '24'],
  ['Mont-de-Marsan', 43.89, -0.5, '40'], ['Agen', 44.203, 0.616, '47'], ['Cahors', 44.447, 1.441, '46'], ['Montauban', 44.018, 1.355, '82'],
  ['Auch', 43.646, 0.586, '32'], ['Tarbes', 43.233, 0.078, '65'], ['Foix', 42.965, 1.605, '09'], ['Carcassonne', 43.213, 2.349, '11'],
  ['Albi', 43.929, 2.148, '81'], ['Rodez', 44.35, 2.575, '12'], ['Mende', 44.518, 3.499, '48'], ['Aurillac', 44.926, 2.444, '15'],
  ['Tulle', 45.266, 1.768, '19'], ['Guéret', 46.171, 1.871, '23'], ['Châteauroux', 46.811, 1.691, '36'], ['Bourges', 47.081, 2.399, '18'],
  ['Blois', 47.586, 1.335, '41'], ['Auxerre', 47.798, 3.567, '89'], ['Nevers', 46.99, 3.159, '58'], ['Moulins', 46.566, 3.334, '03'],
  ['Le Puy-en-Velay', 45.043, 3.885, '43'], ['Privas', 44.735, 4.599, '07'], ['Valence', 44.933, 4.892, '26'], ['Gap', 44.559, 6.079, '05'],
  ['Digne-les-Bains', 44.092, 6.236, '04'], ['Chambéry', 45.564, 5.917, '73'], ['Bourg-en-Bresse', 46.205, 5.226, '01'], ['Mâcon', 46.307, 4.829, '71'],
  ['Lons-le-Saunier', 46.675, 5.555, '39'], ['Vesoul', 47.619, 6.155, '70'], ['Chaumont', 48.111, 5.139, '52'], ['Bar-le-Duc', 48.773, 5.161, '55'],
  ['Melun', 48.54, 2.66, '77'], ['Versailles', 48.801, 2.13, '78'], ['Évry', 48.629, 2.441, '91'],
];

/** Villes d'un département (liste vide si aucune). */
export const villesDuDepartement = (dep: string) => VILLES_REPERES.filter((v) => v[3] === dep);
