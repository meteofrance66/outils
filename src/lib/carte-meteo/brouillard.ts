import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';

/** Carte « Brouillard : où verra-t-on mal ? » : visibilité la plus faible prévue le matin ou le soir par le modèle HARMONIE (KNMI). */
export const MOMENTS = [['matin', 'matin', 4, 11], ['soir', 'soirée', 17, 23]] as const;
export type Moment = (typeof MOMENTS)[number][0];
export interface PointBrouillard { nom: string; dep: string; lat: number; lon: number; alt: number; altVille?: number; cielSeul?: boolean; hab: number; /** Visibilité la plus faible (m). */ metres: number; /** Heures de brouillard autour de ce minimum (heures de Paris). */ de: number; a: number }
export interface BrouillardPrevu { cle: string; jour: string; moment: Moment; choix: { cle: string; jour: string; moment: Moment }[]; passage: string; points: PointBrouillard[] }

/** Brouillard : moins d'un kilomètre (définition météo). */
export const CLASSES_BROUILLARD = [
  { nom: 'bonne visibilité', couleur: '#6fa85c', min: 2000 },
  { nom: 'brume', couleur: '#b9b06a', min: 1000 },
  { nom: 'brouillard', couleur: '#8792a3', min: 200 },
  { nom: 'brouillard épais', couleur: '#3f4a5c', min: -1 },
];
export const rangBrouillard = (m: number) => CLASSES_BROUILLARD.findIndex((c) => m >= c.min);
export const nomBrouillard = (p: Pick<PointBrouillard, 'metres'>) => CLASSES_BROUILLARD[rangBrouillard(p.metres)].nom;
export const ecrireVisibilite = (m: number) => (m >= 5000 ? 'plus de 5 km' : m >= 1000 ? `${(Math.round(m / 500) / 2).toLocaleString('fr-FR')} km` : m < 100 ? 'moins de 100 m' : `${Math.round(m / 100) * 100} m`);
export const heuresBrouillard = (p: PointBrouillard) => (p.metres >= 1000 ? '' : p.de === p.a ? `vers ${p.de} h` : `de ${p.de} h à ${p.a} h`);

type Lieu = { nom: string; lat: number; lon: number };
/** Étiquettes : Perpignan d'abord, puis un lieu de chaque liste tour à tour, éloignés les uns des autres (`ecart`, en degrés) ; le reste des grandes villes ensuite. */
export function alterner<T extends Lieu>(listes: T[][], villes: T[], ecart: number, tours = 14): T[] {
  const choisis = villes.filter((v) => v.nom === 'Perpignan');
  const loin = (x: T) => !choisis.some((c) => c.nom === x.nom || (c.lat - x.lat) ** 2 + ((c.lon - x.lon) * 0.7) ** 2 < ecart ** 2);
  for (let k = 0; k < tours; k++)
    for (const l of [...listes, villes]) {
      const p = l.find(loin);
      if (p) choisis.push(p);
    }
  return [...choisis, ...villes.filter((v) => !choisis.some((c) => c.nom === v.nom))];
}
/** Une ville sous le brouillard, une grande ville, et ainsi de suite. */
export const lieuxBrouillard = (points: PointBrouillard[], villes: PointBrouillard[], ecart: number, habitants: number) =>
  alterner([points.filter((p) => p.metres < 1000 && p.hab >= habitants).sort((a, b) => rangBrouillard(b.metres) - rangBrouillard(a.metres) || b.hab - a.hab)], villes, ecart);

export interface BilanBrouillard { brouillard: number; epais: number; brume: number; pire: PointBrouillard; ville: PointBrouillard }
export function bilanBrouillard(points: PointBrouillard[], villes: PointBrouillard[]): BilanBrouillard | null {
  if (!points.length || !villes.length) return null;
  const part = (f: (r: number) => boolean) => Math.round((100 * points.filter((p) => f(rangBrouillard(p.metres))).length) / points.length);
  return { brouillard: part((r) => r >= 2), epais: part((r) => r === 3), brume: part((r) => r === 1), pire: villes.reduce((m, p) => (p.metres < m.metres ? p : m)), ville: villes.find((v) => v.nom === 'Perpignan') ?? villes[0] };
}
const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
const surQuoi = (lieu: string) => (lieu === 'en France' ? 'de la France' : 'du territoire');
const quand = (b: Pick<BrouillardPrevu, 'jour' | 'moment'>) => `${b.moment === 'matin' ? 'Matin' : 'Soirée'} du ${joursEnClair([b.jour]).toLowerCase()}`;
export const boutonMoment = (c: Pick<BrouillardPrevu, 'jour' | 'moment'>) => `${joursEnClair([c.jour])}, ${MOMENTS.find((m) => m[0] === c.moment)![1]}`;
export const titreBrouillard = (b: BilanBrouillard, lieu: string) =>
  typographieFr(`Brouillard : où verra-t-on mal ?\n${b.brouillard >= 1 ? `Sur ${b.brouillard} % ${surQuoi(lieu)}` : b.brume >= 5 ? 'Seulement un peu de brume' : 'Presque nulle part'}`);
export const sousBrouillard = (p: BrouillardPrevu, lieu: string) => typographieFr(`${quand(p)}, ${ou(lieu)}`);
export const sourceBrouillard = (p: BrouillardPrevu) => {
  const d = new Date(p.passage);
  const calcul = Number.isNaN(d.getTime()) ? '' : `, calcul du ${d.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ')}`;
  return typographieFr(`Prévision du modèle européen HARMONIE (KNMI${calcul}). Estimation : le brouillard peut être très local.`);
};
export function casesBrouillard(b: BilanBrouillard, lieu: string): CasesClimat {
  return {
    annee: [
      { nom: 'Brouillard prévu', valeur: `${b.brouillard} %`, detail: surQuoi(lieu), ton: 'vent' },
      { nom: 'Dont épais', valeur: `${b.epais} %`, detail: 'moins de 200 m', ton: 'gel' },
      { nom: b.ville.nom, valeur: b.ville.metres >= 2000 ? 'dégagé' : b.ville.metres >= 1000 ? 'brume' : 'brouillard', detail: b.ville.metres >= 2000 ? 'bonne visibilité' : `on verra à ${ecrireVisibilite(b.ville.metres)}`, ton: 'soleil' },
      b.pire.metres < 2000 ? { nom: 'Ville la plus gênée', valeur: b.pire.metres < 100 ? '< 100 m' : ecrireVisibilite(b.pire.metres), detail: b.pire.nom, ton: 'pluie' } : { nom: 'Grandes villes', valeur: 'dégagées', detail: 'bonne visibilité', ton: 'pluie' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanBrouillard, lieu: string) => [
  b.brouillard >= 1 ? `Du brouillard est prévu sur ${b.brouillard} % ${surQuoi(lieu)}${b.epais >= 1 ? `, épais sur ${b.epais} %` : ''}.` : 'Presque pas de brouillard prévu.',
  `${b.ville.nom} : ${nomBrouillard(b.ville)}${b.ville.metres < 1000 ? `, ${heuresBrouillard(b.ville)}` : ''}.`,
].join(' ');
export const texteBrouillard = (p: BrouillardPrevu, b: BilanBrouillard, lieu: string, villes: PointBrouillard[]) => {
  const gris = villes.filter((v) => v.metres < 1000);
  return typographieFr([
    `Brouillard ${ou(lieu)} : ${quand(p).toLowerCase()}`, '', phrases(b, lieu),
    ...(gris.length ? ['', `Villes concernées : ${gris.map((v) => `${v.nom}, visibilité ${ecrireVisibilite(v.metres)} ${heuresBrouillard(v)}`).join(' ; ')}.`] : []),
    ...(b.brouillard >= 1 ? ['', 'Sur la route : feux de croisement, antibrouillard avant, et 50 km/h au plus si l’on voit à moins de 50 m. Pas de pleins phares : ils éblouissent.'] : []),
    '', 'Estimation d’après le modèle européen HARMONIE. Le brouillard peut être très local.',
  ].join('\n'));
};
/** Studio Presse : dès 8 % de la zone sous le brouillard. */
export function sujetBrouillard(p: BrouillardPrevu, b: BilanBrouillard | null, lieu: string): Sujet[] {
  if (!b || b.brouillard < 8) return [];
  return [{
    id: 'brouillard', note: Math.round(Math.min(82, 50 + b.brouillard * 0.5 + b.epais * 0.4)), rubrique: 'Brouillard', couleur: '#3f4a5c', carte: 'brouillard',
    titre: typographieFr(`Brouillard prévu sur ${b.brouillard} % ${lieu === 'en France' ? 'de la France' : `du territoire ${ou(lieu)}`}`),
    texte: typographieFr(`${quand(p)}. ${phrases(b, lieu)} La carte montre où la visibilité tombe sous un kilomètre.`),
  }];
}
const etiquette = (p: PointBrouillard): PointAnnee => {
  const r = rangBrouillard(p.metres);
  return { nom: p.nom, lat: p.lat, lon: p.lon, alt: p.altVille ?? p.alt, couleur: CLASSES_BROUILLARD[r].couleur, grand: ['Dégagé', 'Brume', p.metres < 100 ? '< 100 m' : ecrireVisibilite(p.metres), p.metres < 100 ? '< 100 m' : ecrireVisibilite(p.metres)][r], petit: r < 2 ? '' : p.de === p.a ? `${p.de} h` : `${p.de}-${p.a} h` };
};
export const carteBrouillard = (points: PointBrouillard[], villes: PointBrouillard[], b: BilanBrouillard, lieu: string): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: points.map((p) => ({ nom: p.nom, lat: p.lat, lon: p.lon, alt: p.alt, couleur: CLASSES_BROUILLARD[rangBrouillard(p.metres)].couleur, grand: '', petit: '' })),
  villes: villes.map(etiquette), cases: casesBrouillard(b, lieu), legende: CLASSES_BROUILLARD, pastille: 'BROUILLARD',
});
