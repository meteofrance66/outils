import { typographieFr } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import type { CasesClimat } from './fiche-climat';
import { nomPropre } from './noms-stations';
import type { Sujet } from './studio-presse';

/**
 * Affiche « Le Nouvel An le plus perturbé » : le temps de chaque 1er janvier depuis 1950 d'après les stations de Météo-France
 * (scripts/nouvel-an/nouvel-an.py → public/nouvel-an.json), et celui du 1er janvier qui vient d'après les modèles (ARPEGE, CEP).
 *
 * Indice de perturbation : moyenne de trois parts, de 0 à 100 :
 *   vent   part des stations (ou des points du modèle) avec une rafale de 60 km/h ou plus dans la journée ;
 *   pluie  part avec 10 mm ou plus (de 7 h le 1er janvier à 7 h le 2, heure de Paris) ;
 *   neige  part des stations de 800 m et plus avec 10 cm ou plus de neige fraîche.
 */
export type PlusFort = [nom: string, dep: string, valeur: number];
export interface AnneeNouvelAn {
  a: number;
  vent: number | null;
  pluie: number | null;
  neige: number | null;
  /** Stations mesurées : vent, pluie, neige en montagne. */
  n: [number, number, number];
  fx: PlusFort | null;
  rr: PlusFort | null;
  hn: PlusFort | null;
}
export interface FichierNouvelAn { maj: string; annees: AnneeNouvelAn[] }

/** Le 1er janvier qui vient, d'après les modèles : mêmes trois parts, sur un point par carré d'environ 10 km. */
export interface PrevisionNouvelAn {
  jour: string;
  /** Modèles moyennés, « ARPEGE 0,1° et CEP ». */
  modeles: string[];
  passage: string;
  vent: number;
  pluie: number;
  neige: number | null;
  points: number;
  fx: PlusFort | null;
  rr: PlusFort | null;
  hn: PlusFort | null;
}

export const SEUIL_VENT = 60;
export const SEUIL_PLUIE = 10;
export const SEUIL_NEIGE = 10;
export const ALTITUDE_MONTAGNE = 800;

/** Indice de 0 à 100 : moyenne des trois parts (une part absente compte pour 0). */
export const indiceNouvelAn = (x: Pick<AnneeNouvelAn, 'vent' | 'pluie' | 'neige'>) => Math.round(((x.vent ?? 0) + (x.pluie ?? 0) + (x.neige ?? 0)) / 3);

export interface LigneNouvelAn { a: number; indice: number; vent: number; pluie: number; neige: number; prevu: boolean }
export interface BilanNouvelAn {
  lignes: LigneNouvelAn[];
  /** Les mieux classés, du plus perturbé au moins perturbé. */
  tete: LigneNouvelAn[];
  prevu: LigneNouvelAn | null;
  /** Rang du 1er janvier prévu parmi tous (1 = le plus perturbé). */
  rang: number | null;
  debut: number;
  fin: number;
  /** Le plus perturbé mesuré. */
  record: LigneNouvelAn;
  /** Le plus calme mesuré. */
  calme: LigneNouvelAn;
  /** Plus fortes valeurs de l'année du record (mesurées) ou de la prévision. */
  details: Pick<AnneeNouvelAn, 'fx' | 'rr' | 'hn'>;
  prevision: PrevisionNouvelAn | null;
}

const ligne = (x: Pick<AnneeNouvelAn, 'a' | 'vent' | 'pluie' | 'neige'>, prevu: boolean): LigneNouvelAn => ({
  a: x.a, indice: indiceNouvelAn(x), vent: Math.round(x.vent ?? 0), pluie: Math.round(x.pluie ?? 0), neige: Math.round(x.neige ?? 0), prevu,
});

export function bilanNouvelAn(f: FichierNouvelAn, p: PrevisionNouvelAn | null, combien = 10): BilanNouvelAn | null {
  if (!f.annees.length) return null;
  const an = p ? Number(p.jour.slice(0, 4)) : null;
  const mesures = f.annees.filter((x) => x.a !== an).map((x) => ligne(x, false));
  const prevu = p && an ? ligne({ a: an, vent: p.vent, pluie: p.pluie, neige: p.neige }, true) : null;
  // À égalité, le plus récent d'abord.
  const lignes = [...mesures, ...(prevu ? [prevu] : [])].sort((x, y) => y.indice - x.indice || y.a - x.a);
  const parIndice = [...mesures].sort((x, y) => y.indice - x.indice || y.a - x.a);
  const record = parIndice[0];
  const annee = f.annees.find((x) => x.a === record.a)!;
  return {
    lignes,
    tete: lignes.slice(0, combien),
    prevu,
    rang: prevu ? lignes.indexOf(prevu) + 1 : null,
    debut: f.annees[0].a,
    fin: f.annees.at(-1)!.a,
    record,
    calme: parIndice.at(-1)!,
    details: p ? { fx: p.fx, rr: p.rr, hn: p.hn } : { fx: annee.fx, rr: annee.rr, hn: annee.hn },
    prevision: p,
  };
}

const rangEnClair = (r: number) => (r === 1 ? 'en tête' : r === 2 ? 'deuxième' : r === 3 ? 'troisième' : `${r}e`);
/** « Morbihan », « Corse » (le « 20 » de Météo-France). */
const nomDep = (d: string) => (d === '20' ? 'Corse' : DEPARTEMENTS_FR[d] ?? d);
const lieuPlusFort = (x: PlusFort) => `${nomPropre(x[0])} (${nomDep(x[1])})`;

export function titreNouvelAn(b: BilanNouvelAn): string {
  if (b.prevu && b.rang === 1) return typographieFr(`${b.prevu.a} : vers le Nouvel An\nle plus perturbé depuis ${b.debut} ?`);
  if (b.prevu && b.rang != null && b.rang <= 10) return typographieFr(`Nouvel An ${b.prevu.a} :\n${rangEnClair(b.rang)} plus perturbé depuis ${b.debut} ?`);
  if (b.prevu) return typographieFr(`Nouvel An ${b.prevu.a} :\nun 1er janvier plutôt calme`);
  return typographieFr(`Le Nouvel An le plus perturbé\ndepuis ${b.debut} : ${b.record.a}`);
}
export const sousNouvelAn = typographieFr('Indice de perturbation du 1er janvier : vent, pluie et neige en montagne, de 0 à 100');
export const sourceNouvelAn = (b: BilanNouvelAn) =>
  typographieFr(
    `Source : Météo-France, stations de mesure, 1er janvier de ${b.debut} à ${b.fin}${b.prevision ? ` ; 1er janvier ${b.prevision.jour.slice(0, 4)} : prévision ${b.prevision.modeles.join(' et ')}, un point par carré de 10 km` : ''}. Indice : moyenne des parts avec des rafales de ${SEUIL_VENT} km/h ou plus, ${SEUIL_PLUIE} mm de pluie ou plus, et ${SEUIL_NEIGE} cm de neige fraîche ou plus à ${ALTITUDE_MONTAGNE} m et au-dessus.`
  );

export function casesNouvelAn(b: BilanNouvelAn): CasesClimat {
  const c = b.prevu ?? b.record;
  const quoi = b.prevu ? 'prévus' : 'mesurés';
  return {
    annee: [
      { nom: b.prevu ? `Indice ${b.prevu.a}` : `Indice ${b.record.a}`, valeur: `${c.indice}/100`, detail: b.prevu ? `${rangEnClair(b.rang!)} sur ${b.lignes.length}` : `record depuis ${b.debut}`, ton: 'chaleur' },
      { nom: 'Rafales de 60 km/h', valeur: `${c.vent} %`, detail: b.details.fx ? `${quoi}, jusqu’à ${b.details.fx[2]} km/h` : quoi, ton: 'vent' },
      { nom: 'Pluie de 10 mm', valeur: `${c.pluie} %`, detail: b.details.rr ? `${quoi}, jusqu’à ${b.details.rr[2]} mm` : quoi, ton: 'pluie' },
      { nom: 'Neige en montagne', valeur: `${c.neige} %`, detail: b.details.hn && b.details.hn[2] > 0 ? `10 cm et plus, jusqu’à ${b.details.hn[2]} cm` : '10 cm et plus', ton: 'gel' },
    ],
    jours: [],
    records: [],
  };
}
export const pastilleNouvelAn = (b: BilanNouvelAn) => (b.prevu ? `1er JANVIER ${b.prevu.a}` : `DEPUIS ${b.debut}`);

const parts = (l: LigneNouvelAn) => `${l.vent} % des ${l.prevu ? 'points' : 'stations'} avec des rafales de ${SEUIL_VENT} km/h ou plus, ${l.pluie} % avec ${SEUIL_PLUIE} mm de pluie ou plus et ${l.neige} % des ${l.prevu ? 'points' : 'stations'} de montagne avec ${SEUIL_NEIGE} cm de neige fraîche ou plus`;
export function texteNouvelAn(b: BilanNouvelAn): string {
  const autres = b.tete.filter((l) => !l.prevu).slice(0, 3).map((l) => String(l.a));
  return typographieFr([
    titreNouvelAn(b).replace('\n', ' '),
    '',
    b.prevu
      ? `Nous avons comparé le temps des ${b.lignes.length - 1} jours de l’An mesurés depuis ${b.debut} à la prévision pour le 1er janvier ${b.prevu.a}. Avec un indice de ${b.prevu.indice} sur 100, ${b.prevu.a} arriverait ${rangEnClair(b.rang!)} du classement${b.rang === 1 ? `, devant ${autres.join(', ').replace(/, (?=[^,]*$)/, ' et ')}` : ''}.`
      : `Nous avons comparé le temps des ${b.lignes.length} jours de l’An mesurés depuis ${b.debut}. Le plus perturbé est ${b.record.a}, avec un indice de ${b.record.indice} sur 100.`,
    '',
    b.prevu ? `Prévu le 1er janvier ${b.prevu.a} : ${parts(b.prevu)}.` : `Le 1er janvier ${b.record.a} : ${parts(b.record)}.`,
    b.prevu ? `Le record mesuré reste ${b.record.a} (${b.record.indice} sur 100) : ${parts(b.record)}.` : '',
    b.details.fx || b.details.rr ? `Plus fortes valeurs ${b.prevu ? 'prévues' : `du 1er janvier ${b.record.a}`} : ${[b.details.fx && `rafale de ${b.details.fx[2]} km/h à ${lieuPlusFort(b.details.fx)}`, b.details.rr && `${b.details.rr[2]} mm de pluie à ${lieuPlusFort(b.details.rr)}`, b.details.hn && b.details.hn[2] > 0 && `${b.details.hn[2]} cm de neige fraîche à ${lieuPlusFort(b.details.hn)}`].filter(Boolean).join(', ')}.` : '',
    `Le plus calme : ${b.calme.a} (${b.calme.indice} sur 100).`,
    '',
    `Classement : ${b.tete.map((l, i) => `${i + 1}. ${l.a}${l.prevu ? ' (prévision)' : ''} : ${l.indice}`).join(' ; ')}.`,
    '',
    sourceNouvelAn(b),
    b.prevu ? 'La prévision peut encore changer : stations et modèles ne mesurent pas exactement la même chose, l’indice prévu donne un ordre de grandeur.' : '',
  ].filter((x, i, l) => x !== '' || l[i - 1] !== '').join('\n'));
}

/** Du 18 décembre au 1er janvier : le 1er janvier qui vient. */
export const jourNouvelAn = (jour: string) => (jour.slice(5) === '01-01' ? jour : jour.slice(5) >= '12-18' ? `${Number(jour.slice(0, 4)) + 1}-01-01` : null);

/** Studio Presse : sujet de saison, du 18 décembre au 1er janvier (rubrique Nouvel An). */
export function sujetNouvelAn(jour: string, b: BilanNouvelAn | null): Sujet[] {
  if (!b?.prevu || !jourNouvelAn(jour)) return [];
  return [{
    id: 'nouvel-an', note: b.rang! <= 3 ? 92 : b.rang! <= 10 ? 70 : 40, rubrique: 'Nouvel An', couleur: '#7a1fa2', carte: 'nouvel-an',
    titre: titreNouvelAn(b).replace('\n', ' '),
    texte: typographieFr(`Indice de perturbation du 1er janvier ${b.prevu.a} : ${b.prevu.indice} sur 100, ${rangEnClair(b.rang!)} des ${b.lignes.length} jours de l’An depuis ${b.debut}. Record mesuré : ${b.record.a} (${b.record.indice}).`),
  }];
}
