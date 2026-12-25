import { nombre, typographieFr } from './affiche-textes';
import { MOIS_FR } from './bilans-temperature';
import { DEPARTEMENTS_FR } from './departements-fr';
import { dateRecord, degres, deLieu, milliers, villeDe, type CaseClimat, type CasesClimat } from './fiche-climat';
import { jourDeCase } from './pluie-manque';

/**
 * « Une bulle par année » (Actu, Studio Presse) : la température moyenne et la pluie de chaque année d'une station sur un même graphique.
 * Température moyenne : (minimale + maximale) / 2 de chaque jour. Une année compte s'il lui manque au plus 3 % des jours. L'année en cours
 * est comparée aux autres arrêtées à la même date.
 */
const COUVERTURE = 0.97;
const REFERENCE_MIN = 20;
/** Avant juin, l'année en cours est trop courte : la précédente s'affiche d'abord. */
const PREMIER_MOIS = 6;
/** Écarts à la normale au-dessous desquels l'année est « proche de la normale ». */
const PROCHE_T = 0.3;
const PROCHE_MM = 10;

export interface BulleStation { id: string; nom: string; dep: string; alt: number }
export interface PointAnnee { annee: number; t: number; mm: number }
export interface PeriodeBulles { nom: string; t: number; mm: number }
export interface BullesAnnees extends BulleStation {
  annee: number;
  annees: number[];
  au: string;
  enCours: boolean;
  /** Une bulle par année assez mesurée, de la plus ancienne à la plus récente. */
  points: PointAnnee[];
  ici: PointAnnee;
  normale: { t: number; mm: number };
  /** Rangs parmi toutes les années : 1 = la plus chaude, la plus arrosée. */
  rangChaud: number;
  rangPluie: number;
  /** Moyennes : 30 premières années (si elles précèdent la normale), 1991-2020, 10 dernières. */
  periodes: PeriodeBulles[];
}

type Serie = Map<number, (number | null)[]>;
const bissextile = (a: number) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
const moyenne = (l: number[]) => l.reduce((s, x) => s + x, 0) / l.length;

/** Nulle si la normale 1991-2020 manque, ou si l'année demandée n'est pas assez mesurée. Séries en dixièmes, 366 cases par an. */
export function calculerBulles(station: BulleStation, { rr, tn, tx }: { rr: Serie; tn: Serie; tx: Serie }, anneeDemandee: number | null): BullesAnnees | null {
  const connues = [...tx.keys()].filter((a) => rr.has(a) && tn.has(a)).sort((a, b) => a - b);
  if (!connues.length) return null;
  const derniere = connues[connues.length - 1];
  // Dernier jour où tout est mesuré.
  const fin = tx.get(derniere)!.findLastIndex((v, c) => v != null && tn.get(derniere)![c] != null && rr.get(derniere)![c] != null);
  if (fin < 0) return null;
  const voulue = anneeDemandee ?? (Number(jourDeCase(derniere * 366 + fin).slice(5, 7)) >= PREMIER_MOIS ? derniere : derniere - 1);
  const enCours = voulue === derniere && fin < 365;
  const limite = enCours ? fin : 365;
  const mesurees = (annee: number, limite: number): PointAnnee[] => {
    const [r, n, x] = [rr.get(annee)!, tn.get(annee)!, tx.get(annee)!];
    let [jr, jt, pluie, temp] = [0, 0, 0, 0];
    for (let c = 0; c <= limite; c++) {
      if (r[c] != null) { jr++; pluie += r[c]!; }
      if (n[c] != null && x[c] != null) { jt++; temp += (n[c]! + x[c]!) / 2; }
    }
    const min = COUVERTURE * (limite + 1 - (limite >= 59 && !bissextile(annee) ? 1 : 0));
    return jr >= min && jt >= min ? [{ annee, t: temp / jt / 10, mm: pluie / 10 }] : [];
  };
  // L'année en cours ne se compare pas à des années entières ; elle reste proposée.
  const inachevee = fin < 365 && !enCours;
  const points = connues.flatMap((a) => (inachevee && a === derniere ? [] : mesurees(a, limite)));
  const ici = points.find((p) => p.annee === voulue);
  const refs = points.filter((p) => p.annee >= 1991 && p.annee <= 2020);
  if (!ici || refs.length < REFERENCE_MIN) return null;
  const periode = (nom: string, l: PointAnnee[]): PeriodeBulles => ({ nom, t: moyenne(l.map((p) => p.t)), mm: moyenne(l.map((p) => p.mm)) });
  const premieres = points.slice(0, 30);
  const dernieres = points.slice(-10);
  const normale = periode('1991-2020', refs);
  return {
    ...station, annee: voulue, enCours, points, ici,
    annees: [...points.map((p) => p.annee), ...(inachevee && mesurees(derniere, fin).length ? [derniere] : [])].reverse(),
    au: jourDeCase(voulue * 366 + limite),
    normale: { t: normale.t, mm: normale.mm },
    rangChaud: 1 + points.filter((p) => p.t > ici.t).length,
    rangPluie: 1 + points.filter((p) => p.mm > ici.mm).length,
    periodes: [...(premieres[premieres.length - 1].annee <= 1990 ? [periode(`${premieres[0].annee}-${premieres[premieres.length - 1].annee}`, premieres)] : []), normale, periode(`${dernieres[0].annee}-${dernieres[dernieres.length - 1].annee}`, dernieres)],
  };
}

const court = (d: string) => `${Number(d.slice(8)) === 1 ? '1er' : Number(d.slice(8))} ${MOIS_FR[Number(d.slice(5, 7)) - 1]}`;
const signe = (v: number, texte: string) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${texte}`;
const ecartT = (b: BullesAnnees) => Math.round((b.ici.t - b.normale.t) * 10) / 10;
const ecartMm = (b: BullesAnnees) => Math.round((b.ici.mm / b.normale.mm - 1) * 100);
const nieme = (n: number) => `${n}e`;
/** « Record », « 3e plus chaude », ou du côté froid quand il est plus proche. */
function rang(r: number, sur: number, haut: string, bas: string): string {
  const [n, mot] = r <= sur / 2 ? [r, haut] : [sur + 1 - r, bas];
  return n === 1 ? `La plus ${mot}` : `${nieme(n)} plus ${mot}`;
}
export const extremes = (b: BullesAnnees) => {
  const de = (f: (p: PointAnnee) => number) => b.points.reduce((m, p) => (f(p) > f(m) ? p : m));
  return { chaude: de((p) => p.t), froide: de((p) => -p.t), arrosee: de((p) => p.mm), seche: de((p) => -p.mm) };
};

/** « la plus chaude », « chaude et sèche », « proche de la normale ». */
export function caractere(b: BullesAnnees): string {
  const sur = b.points.length;
  const records = [b.rangChaud === 1 ? 'la plus chaude' : b.rangChaud === sur ? 'la plus froide' : '', b.rangPluie === 1 ? 'la plus arrosée' : b.rangPluie === sur ? 'la plus sèche' : ''].filter(Boolean);
  if (records.length) return records.join(' et ');
  const mots = [ecartT(b) >= PROCHE_T ? 'chaude' : ecartT(b) <= -PROCHE_T ? 'fraîche' : '', ecartMm(b) >= PROCHE_MM ? 'pluvieuse' : ecartMm(b) <= -PROCHE_MM ? 'sèche' : ''].filter(Boolean);
  return mots.join(' et ') || 'proche de la normale';
}
const estRecord = (b: BullesAnnees) => /^la plus/.test(caractere(b));

export const pastilleBulles = (b: BullesAnnees) => (b.enCours ? `AU ${court(b.au).toLocaleUpperCase('fr-FR').replace('1ER', '1er')} ${b.annee}` : `${b.points[0].annee}-${b.points[b.points.length - 1].annee}`);
export const titreBulles = (b: BullesAnnees) => typographieFr(`${villeDe(b)} : ${b.annee},\n${estRecord(b) ? 'l’année ' : 'année '}${caractere(b)}`);
export const sousTitreBulles = (b: BullesAnnees) => typographieFr(`Température et pluie de ${b.points.length} années${b.enCours ? `, du 1er janvier au ${court(b.au)}` : ''}`);
export const sourceBulles = (b: BullesAnnees) =>
  typographieFr(`Source : Météo-France, station ${deLieu(b.nom)} (${milliers(b.alt)} m${DEPARTEMENTS_FR[b.dep] && b.dep !== '75' ? `, ${DEPARTEMENTS_FR[b.dep]}` : ''})${b.enCours ? `, chaque année arrêtée au ${court(b.au)}` : ''}. Température : moyenne des minimales et des maximales. Normale : moyenne 1991-2020.`);

export function casesBulles(b: BullesAnnees): CasesClimat {
  const sur = b.points.length;
  const e = extremes(b);
  const [dt, dp] = [ecartT(b), ecartMm(b)];
  return {
    annee: [
      { nom: 'Température', valeur: degres(b.ici.t), detail: dt ? `${signe(dt, degres(Math.abs(dt)))} / normale` : 'comme la normale', ton: 'chaleur' },
      { nom: 'Classement', valeur: rang(b.rangChaud, sur, 'chaude', 'froide'), detail: `sur ${sur} années`, ton: 'chaleur' },
      { nom: 'Pluie', valeur: `${milliers(b.ici.mm)} mm`, detail: dp ? `${signe(dp, String(Math.abs(dp)))} % / normale` : 'comme la normale', ton: 'pluie' },
      { nom: 'Classement', valeur: rang(b.rangPluie, sur, 'arrosée', 'sèche'), detail: `sur ${sur} années`, ton: 'pluie' },
    ],
    jours: [
      { nom: 'La plus chaude', valeur: String(e.chaude.annee), detail: degres(e.chaude.t), ton: 'chaleur' },
      { nom: 'La plus froide', valeur: String(e.froide.annee), detail: degres(e.froide.t), ton: 'gel' },
      { nom: 'La plus arrosée', valeur: String(e.arrosee.annee), detail: `${milliers(e.arrosee.mm)} mm`, ton: 'pluie' },
      { nom: 'La plus sèche', valeur: String(e.seche.annee), detail: `${milliers(e.seche.mm)} mm`, ton: 'soleil' },
    ],
    records: b.periodes.map((p, i): CaseClimat => ({ nom: p.nom, valeur: degres(p.t), detail: `et ${milliers(p.mm)} mm en moyenne`, ton: i === b.periodes.length - 1 ? 'chaleur' : i || b.periodes.length < 3 ? 'vent' : 'gel' })),
  };
}

/** Texte prêt à publier. */
export function texteBulles(b: BullesAnnees): string {
  const e = extremes(b);
  const [dt, dp] = [ecartT(b), ecartMm(b)];
  const plusChaudes = b.points.slice(-10).filter((p) => p.t > b.normale.t).length;
  const [avant, apres] = [b.periodes[0], b.periodes[b.periodes.length - 1]];
  return typographieFr(
    [
      `${titreBulles(b).replace('\n', ' ')}${b.enCours && estRecord(b) ? ' à cette date' : ''}`,
      `${b.enCours ? `Du 1er janvier au ${dateRecord(b.au)}` : `En ${b.annee}`} : ${degres(b.ici.t)} en moyenne (${dt ? `${signe(dt, degres(Math.abs(dt)))} par rapport à` : 'comme'} la normale) et ${milliers(b.ici.mm)} mm de pluie (${dp ? `${signe(dp, String(Math.abs(dp)))} %` : 'comme la normale'}).`,
      `En ${b.points.length} années de mesures, la plus chaude est ${e.chaude.annee} (${degres(e.chaude.t)}), la plus froide ${e.froide.annee} (${degres(e.froide.t)}), la plus arrosée ${e.arrosee.annee} (${milliers(e.arrosee.mm)} mm) et la plus sèche ${e.seche.annee} (${milliers(e.seche.mm)} mm).`,
      `Sur les 10 dernières années, ${plusChaudes === 10 ? 'toutes sont plus chaudes' : plusChaudes === 0 ? 'aucune n’est plus chaude' : `${plusChaudes} ${plusChaudes > 1 ? 'sont plus chaudes' : 'est plus chaude'}`} que la normale.${b.periodes.length === 3 ? ` Température moyenne : ${nombre(Math.round(avant.t * 10) / 10)}°C en ${avant.nom}, ${degres(apres.t)} en ${apres.nom}.` : ''}`,
      'Source : Météo-France, normale 1991-2020.',
    ].join('\n'),
  );
}
