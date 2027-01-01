import { typographieFr } from './affiche-textes';
import { alterner } from './brouillard';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';

/** Cartes « Activités dehors » et « Où s'abriter du vent ? » : le temps prévu par Météo-France entre 9 h et 19 h, commune par commune. */
export const [MATIN_DEHORS, SOIR_DEHORS] = [9, 19];
/** Température la plus haute (°C), pluie totale (mm), plus forte rafale (km/h) et son heure, nuages (%), humidité (%), orage (code 0 à 4). */
export type TempsDehors = [tx: number, pluie: number, rafale: number, heure: number, nuages: number, humidite: number, orage: number];
export interface PointDehors { nom: string; dep: string; lat: number; lon: number; alt: number; altVille?: number; cielSeul?: boolean; hab: number; temps: TempsDehors }
export interface DehorsPrevu { jour: string; jours: string[]; modele: string; passage: string; points: PointDehors[] }

/** Trois limites : « idéal », « correct », « moyen » ; au-delà, « à éviter ». */
type Limites = [number, number, number];
interface Regles { froid: Limites; chaud: Limites; pluie: Limites; rafale: Limites; nuages?: Limites; humidite?: Limites }
export const ACTIVITES = {
  randonnee: { nom: 'Randonnée', icone: '🥾', titre: 'Où partir en randonnée ?', regles: { froid: [10, 4, -2], chaud: [27, 32, 36], pluie: [0.2, 2, 6], rafale: [40, 55, 70] } },
  velo: { nom: 'Vélo', icone: '🚲', titre: 'Où faire du vélo ?', regles: { froid: [12, 7, 2], chaud: [30, 34, 37], pluie: [0.2, 1, 4], rafale: [35, 50, 65] } },
  terrasse: { nom: 'Terrasse', icone: '☕', titre: 'Un temps à être en terrasse ?', regles: { froid: [20, 16, 12], chaud: [33, 36, 39], pluie: [0.2, 1, 3], rafale: [30, 45, 60], nuages: [60, 90, 100] } },
  barbecue: { nom: 'Barbecue', icone: '🍖', titre: 'Un temps à barbecue ?', regles: { froid: [18, 13, 8], chaud: [35, 38, 41], pluie: [0.2, 1, 3], rafale: [25, 40, 55] } },
  jardin: { nom: 'Jardinage', icone: '🌱', titre: 'Un temps à jardiner ?', regles: { froid: [10, 6, 2], chaud: [30, 34, 38], pluie: [0.5, 2, 6], rafale: [45, 60, 75] } },
  linge: { nom: 'Linge dehors', icone: '🧺', titre: 'Le linge va-t-il sécher dehors ?', regles: { froid: [15, 9, 4], chaud: [60, 60, 60], pluie: [0, 0.2, 1], rafale: [50, 65, 80], humidite: [60, 72, 85] } },
  plage: { nom: 'Plage', icone: '🏖️', titre: 'Un temps à aller à la plage ?', regles: { froid: [25, 21, 18], chaud: [34, 37, 40], pluie: [0.2, 1, 3], rafale: [30, 45, 60], nuages: [40, 70, 95] } },
} as const satisfies Record<string, { nom: string; icone: string; titre: string; regles: Regles }>;
export type Activite = keyof typeof ACTIVITES;
const LITTORAL = new Set(['06', '11', '13', '14', '17', '22', '29', '2A', '2B', '30', '33', '34', '35', '40', '44', '50', '56', '59', '62', '64', '66', '76', '80', '83', '85']);
/** La plage ne se juge qu'au bord de mer : départements côtiers, à basse altitude. */
export const lieuPossible = (p: PointDehors, a: Activite) => a !== 'plage' || (LITTORAL.has(p.dep) && p.alt < 60);

/** 3 idéal, 2 correct, 1 moyen, 0 à éviter, et ce qui gêne le plus. */
export function avis(t: TempsDehors, a: Activite): { note: number; gene: string } {
  const r: Regles = ACTIVITES[a].regles;
  const [tx, pluie, rafale, , nuages, humidite, orage] = t;
  const note = (v: number, l: Limites | undefined) => (!l || v <= l[0] ? 3 : v <= l[1] ? 2 : v <= l[2] ? 1 : 0);
  const criteres: [number, string][] = [
    [orage >= 3 ? 0 : orage === 2 ? 1 : 3, 'orage'],
    [note(pluie, r.pluie), 'pluie'],
    [note(rafale, r.rafale), 'vent'],
    [note(-tx, r.froid.map((x) => -x) as Limites), 'froid'],
    [note(tx, r.chaud), 'chaleur'],
    [note(humidite, r.humidite), 'air humide'],
    [note(nuages, r.nuages), 'nuages'],
  ];
  const pire = criteres.reduce((m, c) => (c[0] < m[0] ? c : m));
  return { note: pire[0], gene: pire[0] === 3 ? '' : pire[1] };
}
export const CLASSES_AVIS = [
  { nom: 'à éviter', couleur: '#c0392b' }, { nom: 'moyen', couleur: '#d98a1f' }, { nom: 'correct', couleur: '#8aa82f' }, { nom: 'idéal', couleur: '#2f8f4e' },
];
const degres = (t: number) => `${Math.round(t) || 0}°C`.replace('-', '−');
export const avisEnClair = (p: PointDehors, a: Activite) => {
  const { note, gene } = avis(p.temps, a);
  return `${CLASSES_AVIS[note].nom}${gene ? ` (${gene})` : ''}`;
};

const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
const surQuoi = (lieu: string, a?: Activite) => (a === 'plage' ? 'du littoral' : lieu === 'en France' ? 'de la France' : 'du territoire');
export const sousDehors = (d: DehorsPrevu, lieu: string) => typographieFr(`${joursEnClair([d.jour])}, entre ${MATIN_DEHORS} h et ${SOIR_DEHORS} h, ${ou(lieu)}`);
const source = (d: DehorsPrevu, fin: string) => {
  const p = new Date(d.passage);
  const quand = Number.isNaN(p.getTime()) ? '' : `, calcul du ${p.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ')}`;
  return typographieFr(`Prévision Météo-France (${d.modele}${quand}). ${fin}`);
};
export const sourceActivite = (d: DehorsPrevu) => source(d, 'Indice calculé avec la température, la pluie, le vent et le ciel.');
export const sourceAbri = (d: DehorsPrevu) => source(d, 'Une rue ou un vallon peut être plus abrité, une crête moins.');

export interface BilanActivite { parts: number[]; ville: PointDehors; meilleure: PointDehors; /** Ce qui gêne le plus souvent. */ gene: string }
export function bilanActivite(points: PointDehors[], villes: PointDehors[], a: Activite): BilanActivite | null {
  if (!points.length || !villes.length) return null;
  const l = points.map((p) => avis(p.temps, a));
  const genes = new Map<string, number>();
  for (const x of l) if (x.note < 2) genes.set(x.gene, (genes.get(x.gene) ?? 0) + 1);
  const mieux = (p: PointDehors, m: PointDehors) => avis(p.temps, a).note - avis(m.temps, a).note || (a === 'linge' ? m.temps[5] - p.temps[5] : p.temps[0] - m.temps[0]);
  return {
    parts: [0, 1, 2, 3].map((n) => Math.round((100 * l.filter((x) => x.note === n).length) / l.length)),
    ville: villes.find((v) => v.nom === 'Perpignan') ?? villes[0], meilleure: villes.reduce((m, p) => (mieux(p, m) > 0 ? p : m)),
    gene: [...genes].sort((x, y) => y[1] - x[1])[0]?.[0] ?? '',
  };
}
const bons = (b: BilanActivite) => b.parts[2] + b.parts[3];
export const titreActivite = (b: BilanActivite, a: Activite, lieu: string) =>
  typographieFr(`${ACTIVITES[a].titre}\n${bons(b) >= 90 ? 'Presque partout' : bons(b) >= 3 ? `Bonnes conditions sur ${bons(b)} % ${surQuoi(lieu, a)}` : b.parts[1] >= 20 ? 'Conditions moyennes, au mieux' : 'Pas le bon jour'}`);
export function casesActivite(b: BilanActivite, a: Activite, lieu: string): CasesClimat {
  const [v, m] = [avis(b.ville.temps, a), avis(b.meilleure.temps, a)];
  return {
    annee: [
      { nom: 'Bonnes conditions', valeur: `${bons(b)} %`, detail: surQuoi(lieu, a), ton: 'soleil' },
      { nom: b.ville.nom, valeur: CLASSES_AVIS[v.note].nom, detail: `${degres(b.ville.temps[0])}, rafales ${b.ville.temps[2]} km/h`, ton: 'chaleur' },
      { nom: 'Meilleur choix', valeur: b.meilleure.nom, detail: m.note ? `${CLASSES_AVIS[m.note].nom}, ${degres(b.meilleure.temps[0])}` : 'mais peu favorable', ton: 'pluie' },
      { nom: 'Ce qui gêne', valeur: b.gene || 'rien', detail: b.gene ? 'le plus souvent' : 'bon partout', ton: 'vent' },
    ],
    jours: [], records: [],
  };
}
const phrasesActivite = (b: BilanActivite, a: Activite, lieu: string) => [
  bons(b) >= 1 ? `Bonnes conditions sur ${bons(b)} % ${surQuoi(lieu, a)}.` : 'Presque aucun endroit avec de bonnes conditions.',
  b.gene && bons(b) < 90 ? `Ce qui gêne le plus souvent : ${b.gene}.` : '',
  `${b.ville.nom} : ${avisEnClair(b.ville, a)}, ${degres(b.ville.temps[0])} et rafales de ${b.ville.temps[2]} km/h.`,
].filter(Boolean).join(' ');
export const texteActivite = (d: DehorsPrevu, b: BilanActivite, a: Activite, lieu: string, villes: PointDehors[]) =>
  typographieFr([
    `${ACTIVITES[a].icone} ${ACTIVITES[a].titre}`, `${joursEnClair([d.jour])}, entre ${MATIN_DEHORS} h et ${SOIR_DEHORS} h, ${ou(lieu)}`, '', phrasesActivite(b, a, lieu), '',
    `Ville par ville : ${villes.map((v) => `${v.nom}, ${avisEnClair(v, a)}`).join(' ; ')}.`,
    ...(a === 'randonnee' ? ['', 'En montagne, consultez aussi le bulletin montagne et, l’hiver, le risque d’avalanche.'] : a === 'barbecue' ? ['', 'L’été, vérifiez les interdictions de feu et de barbecue de votre préfecture.'] : a === 'plage' ? ['', 'La carte ne tient pas compte des vagues, des courants ni de la température de l’eau.'] : []),
    '', 'Indice calculé d’après les prévisions de Météo-France.',
  ].join('\n'));
/** Studio Presse : un jour nettement favorable, ou nettement partagé, pour l'activité de la saison. */
export function activiteDeSaison(jour: string): Activite {
  const m = Number(jour.slice(5, 7));
  return m === 7 || m === 8 ? 'plage' : m === 5 || m === 6 || m === 9 ? 'terrasse' : 'randonnee';
}
export function sujetActivite(jour: string, b: BilanActivite | null, a: Activite, lieu: string): Sujet[] {
  if (!b || bons(b) < 40) return [];
  return [{
    id: 'activites', note: Math.round(40 + bons(b) * 0.2), rubrique: 'Loisirs', couleur: '#2f8f4e', carte: 'activites',
    titre: typographieFr(`${ACTIVITES[a].nom} : bonnes conditions sur ${bons(b)} % ${surQuoi(lieu, a)}`),
    texte: typographieFr(`${joursEnClair([jour])}. ${phrasesActivite(b, a, lieu)} Sept activités au choix sur la carte.`),
  }];
}
const etiquette = (p: PointDehors, a: Activite): PointAnnee => {
  const { note, gene } = avis(p.temps, a);
  return { nom: p.nom, lat: p.lat, lon: p.lon, alt: p.altVille ?? p.alt, couleur: CLASSES_AVIS[note].couleur, grand: ['Non', 'Moyen', 'Correct', 'Idéal'][note], petit: gene || degres(p.temps[0]) };
};
export const carteActivite = (points: PointDehors[], villes: PointDehors[], b: BilanActivite, a: Activite, lieu: string): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: points.map((p) => ({ nom: p.nom, lat: p.lat, lon: p.lon, alt: p.alt, couleur: CLASSES_AVIS[avis(p.temps, a).note].couleur, grand: '', petit: '' })),
  villes: villes.map((v) => etiquette(v, a)), cases: casesActivite(b, a, lieu), legende: [...CLASSES_AVIS].reverse(), pastille: ACTIVITES[a].nom.toUpperCase(),
});

export const CLASSES_ABRI = [
  { nom: 'bien abrité : < 25 km/h', couleur: '#2f8f4e', max: 25 },
  { nom: 'un peu de vent : dès 25', couleur: '#8aa82f', max: 40 },
  { nom: 'venteux : dès 40', couleur: '#c9a500', max: 55 },
  { nom: 'fort : dès 55', couleur: '#e5751c', max: 75 },
  { nom: 'très fort : dès 75', couleur: '#cf2a1c', max: 100 },
  { nom: 'violent : dès 100', couleur: '#7a1f6b', max: Infinity },
];
const ABRI = 40;
const rangAbri = (p: PointDehors) => CLASSES_ABRI.findIndex((c) => p.temps[2] < c.max);
/** Étiquettes : Perpignan, puis tour à tour un lieu abrité, un lieu venté et une grande ville ; assez peuplés et pas en haute montagne. */
export function lieuxAbri(points: PointDehors[], villes: PointDehors[], ecart: number, habitants: number): PointDehors[] {
  const base = points.filter((p) => p.hab >= habitants && (p.altVille ?? p.alt) < 1200);
  return alterner([[...base].sort((a, b) => a.temps[2] - b.temps[2] || b.hab - a.hab), [...base].sort((a, b) => b.temps[2] - a.temps[2] || b.hab - a.hab)], villes.filter((v) => v.hab >= habitants && (v.altVille ?? v.alt) < 1200), ecart);
}
export interface BilanAbri { abrite: number; calme: PointDehors; vente: PointDehors; ville: PointDehors }
export function bilanAbri(points: PointDehors[], lieux: PointDehors[]): BilanAbri | null {
  if (!points.length || !lieux.length) return null;
  return {
    abrite: Math.round((100 * points.filter((p) => p.temps[2] < ABRI).length) / points.length), ville: lieux.find((v) => v.nom === 'Perpignan') ?? lieux[0],
    calme: lieux.reduce((m, p) => (p.temps[2] < m.temps[2] ? p : m)), vente: lieux.reduce((m, p) => (p.temps[2] > m.temps[2] ? p : m)),
  };
}
export const titreAbri = (b: BilanAbri) => typographieFr(`Où s’abriter du vent ?\n${b.vente.temps[2] < ABRI ? 'Partout, le vent reste faible' : `${b.calme.nom} : ${b.calme.temps[2]} km/h au plus`}`);
export function casesAbri(b: BilanAbri, lieu: string): CasesClimat {
  return {
    annee: [
      { nom: 'Le plus abrité', valeur: `${b.calme.temps[2]} km/h`, detail: b.calme.nom, ton: 'soleil' },
      b.ville.nom === b.calme.nom || b.ville.nom === b.vente.nom ? { nom: 'Écart', valeur: `${b.vente.temps[2] - b.calme.temps[2]} km/h`, detail: 'entre les deux extrêmes', ton: 'chaleur' } : { nom: b.ville.nom, valeur: `${b.ville.temps[2]} km/h`, detail: `rafale vers ${b.ville.temps[3]} h`, ton: 'chaleur' },
      { nom: 'À l’abri', valeur: `${b.abrite} %`, detail: `${surQuoi(lieu)}, sous ${ABRI} km/h`, ton: 'pluie' },
      { nom: 'Le plus venté', valeur: `${b.vente.temps[2]} km/h`, detail: b.vente.nom, ton: 'vent' },
    ],
    jours: [], records: [],
  };
}
const phrasesAbri = (b: BilanAbri, lieu: string) => `Le plus abrité : ${b.calme.nom}, rafales de ${b.calme.temps[2]} km/h au plus. Le plus venté : ${b.vente.nom}, ${b.vente.temps[2]} km/h. ${b.abrite} % ${surQuoi(lieu)} reste sous ${ABRI} km/h.`;
export const texteAbri = (d: DehorsPrevu, b: BilanAbri, lieu: string, lieux: PointDehors[]) => {
  const tri = [...lieux].sort((x, y) => x.temps[2] - y.temps[2]);
  return typographieFr([
    `Où s’abriter du vent ${ou(lieu)} ?`, `${joursEnClair([d.jour])}, entre ${MATIN_DEHORS} h et ${SOIR_DEHORS} h`, '', phrasesAbri(b, lieu), '',
    `Du plus calme au plus venté : ${tri.map((p) => `${p.nom} ${p.temps[2]} km/h`).join(', ')}.`, '', 'Rafales prévues par Météo-France. La vigilance officielle reste la référence.',
  ].join('\n'));
};
/** Studio Presse : du vent fort quelque part, et de vrais abris ailleurs. */
export function sujetAbri(jour: string, b: BilanAbri | null, lieu: string): Sujet[] {
  if (!b || b.vente.temps[2] < 75 || b.calme.temps[2] >= ABRI) return [];
  return [{
    id: 'abri-vent', note: Math.round(Math.min(78, 50 + (b.vente.temps[2] - b.calme.temps[2]) * 0.25)), rubrique: 'Vent', couleur: '#e5751c', carte: 'abri-vent',
    titre: typographieFr(`Où s’abriter du vent ${ou(lieu)} : ${b.calme.nom} à ${b.calme.temps[2]} km/h, ${b.vente.nom} à ${b.vente.temps[2]}`),
    texte: typographieFr(`${joursEnClair([jour])}. ${phrasesAbri(b, lieu)}`),
  }];
}
export const carteAbri = (points: PointDehors[], lieux: PointDehors[], b: BilanAbri, lieu: string): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: points.map((p) => ({ nom: p.nom, lat: p.lat, lon: p.lon, alt: p.alt, couleur: CLASSES_ABRI[rangAbri(p)].couleur, grand: '', petit: '' })),
  villes: lieux.map((p) => ({ nom: p.nom, lat: p.lat, lon: p.lon, alt: p.altVille ?? p.alt, couleur: CLASSES_ABRI[rangAbri(p)].couleur, grand: `${p.temps[2]}`, petit: 'km/h' })),
  cases: casesAbri(b, lieu), legende: CLASSES_ABRI, pastille: 'VENT',
});
