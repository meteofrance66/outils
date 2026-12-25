import { typographieFr } from './affiche-textes';
import { MOIS_FR } from './bilans-temperature';
import { DEPARTEMENTS_FR } from './departements-fr';
import { dateRecord, degres, deLieu, jours as nombreJours, milliers, villeDe, type CaseClimat, type CasesClimat } from './fiche-climat';
import { caseDuJour, jourDeCase } from './pluie-manque';

/**
 * Nuits tropicales d'une ville (Actu, Studio Presse) : nuits où il fait toujours 20°C ou plus, année par année, comparées à la normale 1991-2020.
 * Même règle que la page « Nuits tropicales » : une année compte si 85 % de ses jours sont mesurés. L'année en cours est comparée aux autres
 * arrêtées à la même date.
 */
const SEUIL = 200;
const COUVERTURE = 0.85;
const REFERENCE_MIN = 20;
/** Avant juin, l'année en cours n'a rien à montrer : la précédente s'affiche d'abord. */
const PREMIER_MOIS = 6;

export interface NuitsStation { id: string; nom: string; dep: string; alt: number }
export interface MoisNuits { mois: number; nuits: number; normale: number }
export interface NuitsVille extends NuitsStation {
  annee: number;
  /** Années proposées, de la plus récente à la plus ancienne. */
  annees: number[];
  /** Dernier jour compté, et si l'année n'est pas finie. */
  au: string;
  enCours: boolean;
  /** Nuits de chaque année depuis `debut`, arrêtées à la même date si l'année choisie est en cours ; nul : année trop incomplète. */
  debut: number;
  barres: (number | null)[];
  nuits: number;
  normale: number;
  /** Rang (1 : le plus de nuits) parmi `sur` années. */
  rang: number;
  sur: number;
  /** Années qui ont exactement autant de nuits, celle-ci comprise. */
  egales: number;
  /** Plus grand nombre de nuits des autres années. */
  autreRecord: { annee: number; nuits: number } | null;
  premiere: string | null;
  derniere: string | null;
  serie: { nuits: number; du: string; au: string } | null;
  chaude: { v: number; jour: string } | null;
  mois: MoisNuits[];
  classement: { annee: number; nuits: number }[];
}

const bissextile = (a: number) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;

/** Nulle si la normale 1991-2020 manque, ou si l'année demandée n'est pas assez mesurée. */
export function calculerNuits(station: NuitsStation, tn: Map<number, (number | null)[]>, anneeDemandee: number | null): NuitsVille | null {
  const connues = [...tn.keys()].sort((a, b) => a - b);
  if (!connues.length) return null;
  const [premiereAnnee, derniereAnnee] = [connues[0], connues[connues.length - 1]];
  const finCase = tn.get(derniereAnnee)!.findLastIndex((v) => v != null);
  const annee = Math.min(anneeDemandee ?? (Number(jourDeCase(derniereAnnee * 366 + finCase).slice(5, 7)) >= PREMIER_MOIS ? derniereAnnee : derniereAnnee - 1), derniereAnnee);
  const enCours = annee === derniereAnnee && finCase < 365;
  const limite = enCours ? finCase : 365;
  const compter = (a: number, de = 0, a2 = limite): number | null => {
    const l = tn.get(a);
    if (!l) return null;
    let [mesures, nuits] = [0, 0];
    for (let c = 0; c <= limite; c++) {
      const v = l[c];
      if (v == null) continue;
      mesures++;
      if (v >= SEUIL && c >= de && c <= a2) nuits++;
    }
    return mesures >= COUVERTURE * (limite + 1 - (limite >= 59 && !bissextile(a) ? 1 : 0)) ? nuits : null;
  };
  const barres = Array.from({ length: derniereAnnee - premiereAnnee + 1 }, (_, i) => compter(premiereAnnee + i));
  while (barres.length && barres[0] == null) barres.shift();
  const debut = derniereAnnee - barres.length + 1;
  const nuits = barres[annee - debut];
  const refs = Array.from({ length: 30 }, (_, i) => 1991 + i).filter((a) => a >= debut && barres[a - debut] != null);
  if (nuits == null || refs.length < REFERENCE_MIN) return null;
  const moyenne = (f: (a: number) => number) => refs.reduce((s, a) => s + f(a), 0) / refs.length;
  const autres = barres.flatMap((n, i) => (n == null || debut + i === annee ? [] : [{ annee: debut + i, nuits: n }])).sort((x, y) => y.nuits - x.nuits || y.annee - x.annee);
  const jours = tn.get(annee)!.flatMap((v, c) => (v != null && v >= SEUIL && c <= limite ? [{ c, v }] : []));
  let serie: NuitsVille['serie'] = null;
  /** Le 29 février d'une année ordinaire ne coupe rien : aucune nuit tropicale si tôt. */
  for (let i = 0, de = 0; i < jours.length; i++) {
    if (i && jours[i].c !== jours[i - 1].c + 1) de = i;
    if (!serie || i - de + 1 > serie.nuits) serie = { nuits: i - de + 1, du: jourDeCase(annee * 366 + jours[de].c), au: jourDeCase(annee * 366 + jours[i].c) };
  }
  const plus = jours.reduce<(typeof jours)[number] | null>((m, x) => (!m || x.v > m.v ? x : m), null);
  const mois: MoisNuits[] = [];
  for (let m = 0; m < 12; m++) {
    const de = caseDuJour(`2024-${String(m + 1).padStart(2, '0')}-01`) % 366;
    const a2 = m === 11 ? 365 : (caseDuJour(`2024-${String(m + 2).padStart(2, '0')}-01`) % 366) - 1;
    if (de > limite) break;
    mois.push({ mois: m, nuits: compter(annee, de, a2)!, normale: moyenne((a) => compter(a, de, a2)!) });
  }
  const jour = (x?: { c: number }) => (x ? jourDeCase(annee * 366 + x.c) : null);
  return {
    ...station, annee, debut, barres, enCours, nuits,
    // L'année en cours reste proposée, même trop courte pour se comparer à des années entières.
    annees: barres.flatMap((n, i) => (n == null && !(finCase < 365 && debut + i === derniereAnnee) ? [] : [debut + i])).reverse(),
    au: jourDeCase(annee * 366 + limite),
    normale: moyenne((a) => barres[a - debut]!),
    rang: 1 + autres.filter((x) => x.nuits > nuits).length,
    sur: autres.length + 1,
    egales: 1 + autres.filter((x) => x.nuits === nuits).length,
    autreRecord: autres[0] ?? null,
    premiere: jour(jours[0]), derniere: jour(jours[jours.length - 1]),
    serie, chaude: plus && { v: plus.v / 10, jour: jour(plus)! },
    mois,
    classement: [...autres, { annee, nuits }].sort((x, y) => y.nuits - x.nuits || y.annee - x.annee).slice(0, 10),
  };
}

const court = (d: string) => `${Number(d.slice(8)) === 1 ? '1er' : Number(d.slice(8))} ${MOIS_FR[Number(d.slice(5, 7)) - 1]}`;
const s = (n: number) => (n > 1 ? 's' : '');
export const nuitsTexte = (n: number) => `${n} nuit${s(n)} tropicale${s(n)}`;
/** « 38 », ou « 0,4 » pour une ville qui n'en a presque jamais. */
export const normaleTexte = (n: NuitsVille) => nombreJours(n.normale);

/** « Record », « 3e », avec le nombre d'années ; vide sans aucune nuit. */
export function rangNuits(n: NuitsVille): string {
  if (!n.nuits) return '';
  if (n.rang === 1) return n.egales > 1 ? 'Record égalé' : 'Record';
  return `${n.rang}e année`;
}
export const pastilleNuits = (n: NuitsVille) => (n.enCours ? `AU ${court(n.au).toLocaleUpperCase('fr-FR').replace('1ER', '1er')} ${n.annee}` : `ANNÉE ${n.annee}`);
export const titreNuits = (n: NuitsVille) => typographieFr(`${villeDe(n)} :\n${n.nuits ? nuitsTexte(n.nuits) : 'aucune nuit tropicale'} en ${n.annee}`);
export const sousTitreNuits = (n: NuitsVille) => typographieFr(`Nuits à 20°C ou plus : ${normaleTexte(n)} en moyenne${n.enCours ? ' à cette date' : ' par an'}`);
export const sourceNuits = (n: NuitsVille) =>
  typographieFr(`Source : Météo-France, station ${deLieu(n.nom)} (${milliers(n.alt)} m${DEPARTEMENTS_FR[n.dep] && n.dep !== '75' ? `, ${DEPARTEMENTS_FR[n.dep]}` : ''})${n.enCours ? `, relevés jusqu’au ${dateRecord(n.au)}, chaque année arrêtée à cette date` : ''}. Nuit tropicale : la température ne descend pas sous 20°C. Normale : moyenne 1991-2020.`);

export function casesNuits(n: NuitsVille): CasesClimat {
  const duMois = (m: number): CaseClimat | null => {
    const x = n.mois.find((y) => y.mois === m);
    return x ? { nom: MOIS_FR[m].charAt(0).toUpperCase() + MOIS_FR[m].slice(1), valeur: `${x.nuits} nuit${s(x.nuits)}`, detail: `normale : ${nombreJours(x.normale)}`, ton: 'chaleur' } : null;
  };
  const vide = (nom: string): CaseClimat => ({ nom, valeur: '–', detail: 'aucune nuit', ton: 'vent' });
  const autre = n.autreRecord;
  return {
    annee: [
      { nom: 'Nuits tropicales', valeur: String(n.nuits), detail: `au lieu de ${normaleTexte(n)}`, ton: 'chaleur' },
      n.nuits ? { nom: 'Classement', valeur: rangNuits(n), detail: `en ${n.sur} ans de mesures`, ton: 'chaleur' } : vide('Classement'),
      n.serie ? { nom: 'Plus longue série', valeur: `${n.serie.nuits} nuit${s(n.serie.nuits)}`, detail: n.serie.nuits > 1 ? `jusqu’au ${court(n.serie.au)}` : `le ${court(n.serie.du)}`, ton: 'soleil' } : vide('Plus longue série'),
      n.chaude ? { nom: 'La plus chaude', valeur: degres(n.chaude.v), detail: `le ${court(n.chaude.jour)}`, ton: 'chaleur' } : vide('La plus chaude'),
    ],
    jours: [5, 6, 7, 8].flatMap((m) => duMois(m) ?? []),
    records: [
      n.premiere ? { nom: 'Première nuit', valeur: court(n.premiere), detail: `de ${n.annee}`, ton: 'soleil' } : vide('Première nuit'),
      n.derniere ? { nom: 'Dernière nuit', valeur: court(n.derniere), detail: `de ${n.annee}`, ton: 'gel' } : vide('Dernière nuit'),
      ...(autre && autre.nuits > 0 ? [{ nom: n.rang === 1 && n.egales === 1 && n.nuits ? (autre.annee > n.annee ? 'Ensuite' : 'Ancien record') : 'Record', valeur: `${autre.nuits} nuits`.replace(/^1 nuits/, '1 nuit'), detail: `en ${autre.annee}`, ton: 'chaleur' as const }] : []),
    ],
  };
}

/** Texte prêt à publier. */
export function texteNuits(n: NuitsVille): string {
  const mois = n.mois.filter((m) => m.nuits > 0).map((m) => `${m.nuits} en ${MOIS_FR[m.mois]}`);
  return typographieFr(
    [
      titreNuits(n).replace('\n', ' '),
      `${n.enCours ? `Au ${dateRecord(n.au)}, la` : 'La'} station ${deLieu(n.nom)} compte ${n.nuits ? nuitsTexte(n.nuits) : 'zéro nuit tropicale'} (température jamais sous 20°C), au lieu de ${normaleTexte(n)} en moyenne.`,
      n.nuits > 0 && `${n.rang === 1 ? (n.egales > 1 ? 'Record égalé' : 'C’est le record') : `C’est la ${n.rang}e année avec le plus de nuits tropicales`} en ${n.sur} ans de mesures.${n.autreRecord && n.autreRecord.nuits > 0 ? ` ${n.rang === 1 ? 'Juste après' : 'Le record'} : ${n.autreRecord.nuits} en ${n.autreRecord.annee}.` : ''}`,
      mois.length > 1 && `Mois par mois : ${mois.join(', ')}.`,
      n.premiere && n.derniere && n.serie && n.chaude && n.nuits > 1 && `Première le ${court(n.premiere)}, dernière le ${court(n.derniere)}. Plus longue série : ${n.serie.nuits} nuit${s(n.serie.nuits)}${n.serie.nuits > 1 ? ' de suite' : ''}. Nuit la plus chaude : ${degres(n.chaude.v)} au plus frais, le ${court(n.chaude.jour)}.`,
      'Source : Météo-France, normale 1991-2020.',
    ].filter(Boolean).join('\n'),
  );
}
