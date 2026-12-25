import { typographieFr } from './affiche-textes';
import { MOIS_COURTS } from './affiche-fiche';
import { MOIS_FR } from './bilans-temperature';
import { DEPARTEMENTS_FR } from './departements-fr';
import { dateRecord, deLieu, milliers, villeDe, type CasesClimat } from './fiche-climat';

/**
 * Courbe du manque de pluie d'une ville (Actu, Studio Presse) : pluie tombée jour après jour depuis le début de la période, comparée à la normale
 * 1991-2020 et aux mêmes dates de toutes les années de la station. Partagé par le serveur (pluie-manque-serveur.ts) et l'affiche.
 *
 * Chaque année a 366 cases, le 29 février toujours compris (vide les années ordinaires) : les mêmes dates ont la même case d'une année à l'autre.
 */
export type PeriodePluie = 'sept' | 'janv' | '12m' | '3m';
export const PERIODES_PLUIE: { id: PeriodePluie; nom: string }[] = [
  { id: 'sept', nom: 'Depuis le 1er septembre' },
  { id: 'janv', nom: 'Depuis le 1er janvier' },
  { id: '12m', nom: '12 derniers mois' },
  { id: '3m', nom: '3 derniers mois' },
];
/** Pluie d'une année : une valeur par case, en dixièmes de mm ; null : pas de mesure. */
export type AnneePluie = (number | null)[];
export type PluieStation = Map<number, AnneePluie>;

const CUMULS = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335, 366];
const bissextile = (a: number) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
export const caseDuJour = (iso: string) => Number(iso.slice(0, 4)) * 366 + CUMULS[Number(iso.slice(5, 7)) - 1] + Number(iso.slice(8, 10)) - 1;
export function jourDeCase(n: number): string {
  const [a, c] = [Math.floor(n / 366), n % 366];
  const m = CUMULS.findIndex((x) => x > c);
  return `${a}-${String(m).padStart(2, '0')}-${String(c - CUMULS[m - 1] + 1).padStart(2, '0')}`;
}
/** Le 29 février d'une année ordinaire. */
const vide = (n: number) => n % 366 === 59 && !bissextile(Math.floor(n / 366));

export interface CumulAnnee { nom: string; mm: number }
export interface MoisPluie { mois: string; mm: number; normale: number }
export interface ManquePluie {
  id: string;
  nom: string;
  dep: string;
  alt: number;
  periode: PeriodePluie;
  /** Année du début de la période (septembre, janvier) ; nulle pour les derniers mois. */
  annee: number | null;
  /** Années proposées, de la plus récente à la plus ancienne. */
  annees: number[];
  du: string;
  au: string;
  /** La période continue. */
  enCours: boolean;
  /** Pluie cumulée jour après jour (mm) : cette période, la normale, et les limites entre lesquelles tombent 8 années sur 10. */
  cumul: number[];
  normale: number[];
  bas: number[];
  haut: number[];
  /** Jours sans mesure ; au-delà de 3 %, pas de rang. */
  trous: number;
  /** Rang depuis le plus sec (1) et nombre d'années comparées, celle-ci comprise. */
  rang: { secs: number; mouilles: number; total: number; depuis: string } | null;
  sec: CumulAnnee & { courbe: number[] };
  mouille: CumulAnnee & { courbe: number[] };
  /** Même période, un an plus tôt. */
  avant: CumulAnnee | null;
  jours: { pluie: number; normale: number };
  dernierePluie: { jour: string; mm: number } | null;
  forte: { jour: string; mm: number } | null;
  mois: MoisPluie[];
  /** Les dix années les plus sèches aux mêmes dates. */
  classement: CumulAnnee[];
  /** Les dix plus arrosées. */
  hauts: CumulAnnee[];
}

const rond = (v: number) => Math.round(v * 10) / 10;
const TROUS = 0.03;
const REFERENCE = [1991, 2020] as const;
const REFERENCE_MIN = 20;

/** Bornes (cases) de la période demandée ; `fin` : dernier jour mesuré. */
export function bornesPeriode(periode: PeriodePluie, annee: number | null, fin: string): { du: number; au: number; annee: number | null; derniere: number } {
  const f = caseDuJour(fin);
  const an = Math.floor(f / 366);
  if (periode === '12m') return { du: f - 365, au: f, annee: null, derniere: an };
  if (periode === '3m') {
    const m = Number(fin.slice(5, 7)) - 3;
    const [a, mm] = m > 0 ? [an, m] : [an - 1, m + 12];
    // Le lendemain du même jour, trois mois plus tôt.
    return { du: a * 366 + Math.min(CUMULS[mm - 1] + Number(fin.slice(8)), CUMULS[mm]), au: f, annee: null, derniere: an };
  }
  const debut = periode === 'sept' ? CUMULS[8] : 0;
  const derniere = f % 366 >= debut ? an : an - 1;
  const a = Math.min(annee ?? derniere, derniere);
  const du = a * 366 + debut;
  return { du, au: Math.min(f, du + 365), annee: a, derniere };
}

const quantile = (tries: number[], q: number) => {
  const p = (tries.length - 1) * q;
  const i = Math.floor(p);
  return tries[i] + ((tries[i + 1] ?? tries[i]) - tries[i]) * (p - i);
};

/** Compare la période aux mêmes dates de toutes les années ; nul si la normale 1991-2020 manque ou si la période n'est pas mesurée. */
export function calculerManque(
  station: { id: string; nom: string; dep: string; alt: number },
  pluie: PluieStation,
  periode: PeriodePluie,
  anneeDemandee: number | null,
  referenceMin = REFERENCE_MIN,
): ManquePluie | null {
  const annees = [...pluie.keys()].sort((a, b) => a - b);
  let fin = '';
  for (let i = annees.length - 1; i >= 0 && !fin; i--) {
    const l = pluie.get(annees[i])!;
    for (let c = 365; c >= 0 && !fin; c--) if (l[c] != null && !vide(annees[i] * 366 + c)) fin = jourDeCase(annees[i] * 366 + c);
  }
  if (!fin) return null;
  const b = bornesPeriode(periode, anneeDemandee, fin);
  const n = b.au - b.du + 1;
  const valeur = (c: number) => (vide(c) ? 0 : pluie.get(Math.floor(c / 366))?.[c % 366]);
  /** Une période décalée de `k` ans : cumul en dixièmes, trous et jours d'au moins 1 mm. */
  const lire = (k: number) => {
    const courbe: number[] = [];
    let [somme, trous, jours] = [0, 0, 0];
    for (let c = b.du - 366 * k; c <= b.au - 366 * k; c++) {
      const v = valeur(c);
      if (v == null) trous++;
      else {
        somme += v;
        if (v >= 10) jours++;
      }
      courbe.push(somme);
    }
    return { k, courbe, trous, jours, total: somme };
  };
  const ici = lire(0);
  if (ici.trous > n / 2) return null;
  const complet = (trous: number) => trous <= Math.max(1, Math.floor(n * TROUS));
  const an = Math.floor(b.du / 366);
  const anFin = Math.floor(b.au / 366);
  const nommer = (k: number) => (an === anFin && periode !== 'sept' ? String(an - k) : periode === '3m' || periode === '12m' || (periode === 'sept' && an !== anFin) ? `${an - k}-${an - k + 1}` : String(an - k));
  const autres: ReturnType<typeof lire>[] = [];
  for (let a = annees[0]; a + (anFin - an) <= annees[annees.length - 1]; a++) {
    if (a === an) continue;
    // Une période plus récente que celle-ci compte aussi, si elle est déjà mesurée.
    const p = lire(an - a);
    if (complet(p.trous)) autres.push(p);
  }
  const refs = [...autres, ...(complet(ici.trous) ? [ici] : [])].filter((p) => an - p.k >= REFERENCE[0] && an - p.k + (anFin - an) <= REFERENCE[1]);
  if (refs.length < referenceMin) return null;
  const [normale, bas, haut]: number[][] = [[], [], []];
  for (let i = 0; i < n; i++) {
    const v = refs.map((p) => p.courbe[i]).sort((x, y) => x - y);
    normale.push(rond(v.reduce((s, x) => s + x, 0) / v.length / 10));
    bas.push(rond(quantile(v, 0.1) / 10));
    haut.push(rond(quantile(v, 0.9) / 10));
  }
  const tous = [...autres, ...(complet(ici.trous) ? [ici] : [])].sort((x, y) => x.total - y.total || x.k - y.k);
  const mm = (p: { courbe: number[] }) => p.courbe.map((x) => rond(x / 10));
  const extreme = (p: (typeof tous)[number]) => ({ nom: nommer(p.k), mm: rond(p.total / 10), courbe: mm(p) });
  const mois: MoisPluie[] = [];
  for (let i = 0; i < n; i++) {
    const jour = jourDeCase(b.du + i);
    const nom = `${MOIS_FR[Number(jour.slice(5, 7)) - 1]} ${jour.slice(0, 4)}`;
    const dernier = mois[mois.length - 1];
    const avant = (l: number[]) => (i ? l[i - 1] : 0);
    const [v, r] = [(ici.courbe[i] - avant(ici.courbe)) / 10, normale[i] - avant(normale)];
    if (dernier?.mois === nom) [dernier.mm, dernier.normale] = [dernier.mm + v, dernier.normale + r];
    else mois.push({ mois: nom, mm: v, normale: r });
  }
  let dernierePluie: ManquePluie['dernierePluie'] = null;
  let forte: ManquePluie['forte'] = null;
  for (let c = b.du; c <= b.au; c++) {
    const v = valeur(c);
    if (v == null || v < 10) continue;
    dernierePluie = { jour: jourDeCase(c), mm: v / 10 };
    if (!forte || v / 10 > forte.mm) forte = dernierePluie;
  }
  const avant = autres.find((p) => p.k === 1);
  const premiere = periode === 'sept' ? annees[0] - 1 : annees[0];
  return {
    ...station, periode, annee: b.annee,
    annees: b.annee == null ? [] : Array.from({ length: b.derniere - premiere + 1 }, (_, i) => b.derniere - i).filter((a) => a === an || autres.some((p) => an - p.k === a) || a === b.derniere),
    du: jourDeCase(b.du), au: jourDeCase(b.au),
    enCours: b.annee == null || b.au < b.du + 365,
    cumul: mm(ici), normale, bas, haut, trous: ici.trous,
    rang: complet(ici.trous)
      ? { secs: 1 + tous.filter((p) => p.total < ici.total).length, mouilles: 1 + tous.filter((p) => p.total > ici.total).length, total: tous.length, depuis: nommer(Math.max(...tous.map((p) => p.k))).slice(0, 4) }
      : null,
    sec: extreme(tous[0]), mouille: extreme(tous[tous.length - 1]),
    avant: avant ? { nom: nommer(1), mm: rond(avant.total / 10) } : null,
    jours: { pluie: ici.jours, normale: refs.reduce((s, p) => s + p.jours, 0) / refs.length },
    dernierePluie, forte,
    mois: mois.map((m) => ({ mois: m.mois, mm: rond(m.mm), normale: rond(m.normale) })),
    classement: tous.slice(0, 10).map((p) => ({ nom: nommer(p.k), mm: rond(p.total / 10) })),
    hauts: tous.slice(-10).reverse().map((p) => ({ nom: nommer(p.k), mm: rond(p.total / 10) })),
  };
}

const dernier = (l: number[]) => l[l.length - 1];
export const total = (m: ManquePluie) => dernier(m.cumul);
export const totalNormal = (m: ManquePluie) => dernier(m.normale);
/** Écart à la normale (mm), et sens : à moins de 10 % de la normale, la pluie en est « proche ». */
export function ecartPluie(m: ManquePluie): { mm: number; sens: 'manque' | 'plus' | 'proche' } {
  const [t, r] = [total(m), totalNormal(m)];
  const mm = Math.round(t) - Math.round(r);
  return { mm, sens: Math.abs(t - r) < 0.1 * r || mm === 0 ? 'proche' : mm < 0 ? 'manque' : 'plus' };
}
const signe = (m: ManquePluie) => {
  const p = Math.round((total(m) / Math.max(0.1, totalNormal(m)) - 1) * 100);
  return `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p)} %`;
};
const mmTexte = (v: number) => `${milliers(v)}\u00a0mm`;
const eme = (n: number) => (n === 1 ? '' : `${n}e `);
/** « 3e total le plus faible depuis 1924 » ; du côté sec ou du côté arrosé, le plus marquant des deux. */
export function rangTexte(m: ManquePluie, court = false): string {
  if (!m.rang) return '';
  const { secs, mouilles, total: n, depuis } = m.rang;
  const sec = secs <= mouilles;
  const r = sec ? secs : mouilles;
  // Au milieu du classement, un rang ne dit rien.
  if (r > n / 4) return court ? `${secs}e sur ${n}` : `Au milieu du classement (${secs}e plus sec sur ${n} ans)`;
  if (court) return r === 1 ? (sec ? 'Le plus sec' : 'Le plus arrosé') : `${r}e plus ${sec ? 'sec' : 'arrosé'}`;
  return `${eme(r)}total le plus ${sec ? 'faible' : 'élevé'} depuis ${depuis}`.replace(/^t/, 'T');
}

const jourCourt = (d: string) => `${Number(d.slice(8)) === 1 ? '1er' : Number(d.slice(8))} ${MOIS_FR[Number(d.slice(5, 7)) - 1]}`;
/** « 1er SEPT. 2022 ». */
const court = (d: string, avecAnnee: boolean) => `${Number(d.slice(8)) === 1 ? '1er' : Number(d.slice(8))} ${MOIS_COURTS[Number(d.slice(5, 7)) - 1].toLocaleUpperCase('fr-FR')}${avecAnnee ? ` ${d.slice(0, 4)}` : ''}`;
const intervalle = (m: ManquePluie) => (m.enCours && m.annee != null ? `Depuis le ${dateRecord(m.du)}` : `Du ${dateRecord(m.du)} au ${dateRecord(m.au)}`);
export const pastilleManque = (m: ManquePluie) => `${court(m.du, m.du.slice(0, 4) !== m.au.slice(0, 4))} → ${court(m.au, true)}`;
export function titreManque(m: ManquePluie): string {
  const { mm, sens } = ecartPluie(m);
  const [manque, plus] = m.enCours ? ['il manque', 'de pluie en plus'] : ['il a manqué', 'de pluie en plus'];
  return typographieFr(`${villeDe(m)} :\n${sens === 'proche' ? 'pluie proche de la normale' : sens === 'manque' ? `${manque} ${mmTexte(-mm)} de pluie` : `${mmTexte(mm)} ${plus}`}`);
}
/** Une seule ligne : le rang est dans les cases, les dates exactes dans la pastille. */
export function sousTitreManque(m: ManquePluie): string {
  const { sens } = ecartPluie(m);
  return typographieFr(`${m.periode === '3m' ? 'En trois mois' : m.enCours && m.annee != null ? `Depuis le ${jourCourt(m.du)}` : 'En un an'} : ${mmTexte(total(m))} au lieu de ${mmTexte(totalNormal(m))}${sens === 'proche' ? '' : ` (${signe(m)})`}`);
}
export const sourceManque = (m: ManquePluie) =>
  typographieFr(`Source : Météo-France, station ${deLieu(m.nom)} (${milliers(m.alt)} m${DEPARTEMENTS_FR[m.dep] && m.dep !== '75' ? `, ${DEPARTEMENTS_FR[m.dep]}` : ''}), relevés jusqu’au ${dateRecord(m.au)}. Normale : moyenne 1991-2020 aux mêmes dates.${m.trous ? ` ${m.trous} jour${m.trous > 1 ? 's' : ''} sans mesure.` : ''}`);

export function casesManque(m: ManquePluie): CasesClimat {
  const { mm, sens } = ecartPluie(m);
  const tonEcart = mm < 0 ? 'chaleur' : 'pluie';
  const j = Math.round(m.jours.normale);
  return {
    annee: [
      { nom: 'Pluie tombée', valeur: mmTexte(total(m)), detail: `au lieu de ${mmTexte(totalNormal(m))}`, ton: 'pluie' },
      { nom: sens === 'proche' ? 'Écart' : mm < 0 ? (m.enCours ? 'Il manque' : 'Il a manqué') : 'En plus', valeur: sens === 'proche' ? `${mm > 0 ? '+' : mm < 0 ? '−' : ''}${mmTexte(Math.abs(mm))}` : mmTexte(Math.abs(mm)), detail: `${signe(m)} / normale`, ton: tonEcart },
      m.rang ? { nom: 'Classement', valeur: rangTexte(m, true), detail: `en ${m.rang.total} ans de mesures`, ton: tonEcart } : { nom: 'Mesures', valeur: `${m.trous} jours`, detail: 'manquent : pas de rang', ton: 'vent' },
      { nom: 'Jours de pluie', valeur: String(m.jours.pluie), detail: `au lieu de ${j}`, ton: 'pluie' },
    ],
    jours: [],
    records: [
      { nom: 'Le plus sec', valeur: mmTexte(m.sec.mm), detail: m.sec.nom, ton: 'chaleur' },
      ...(m.avant ? [{ nom: 'Un an plus tôt', valeur: mmTexte(m.avant.mm), detail: m.avant.nom, ton: 'vent' as const }] : []),
      { nom: 'Le plus arrosé', valeur: mmTexte(m.mouille.mm), detail: m.mouille.nom, ton: 'pluie' },
    ],
  };
}

/** Texte prêt à publier. */
export function texteManque(m: ManquePluie): string {
  const { sens } = ecartPluie(m);
  return typographieFr(
    [
      titreManque(m).replace('\n', ' '),
      `${intervalle(m)}, il est tombé ${mmTexte(total(m))} de pluie à la station ${deLieu(m.nom)}. La normale est de ${mmTexte(totalNormal(m))}${sens === 'proche' ? '' : ` : l’écart est de ${signe(m)}`}.`,
      m.rang && `${rangTexte(m)}. Aux mêmes dates, le total le plus faible est de ${mmTexte(m.sec.mm)} (${m.sec.nom}), le plus élevé de ${mmTexte(m.mouille.mm)} (${m.mouille.nom}).`,
      `Il a plu ${m.jours.pluie} jour${m.jours.pluie > 1 ? 's' : ''}, au lieu de ${Math.round(m.jours.normale)} en moyenne.${m.forte ? ` Jour le plus arrosé : le ${dateRecord(m.forte.jour)} (${mmTexte(m.forte.mm)}).` : ''}${m.enCours && m.dernierePluie ? ` Dernière pluie : le ${dateRecord(m.dernierePluie.jour)} (${mmTexte(m.dernierePluie.mm)}).` : ''}`,
      `Source : Météo-France, relevés jusqu’au ${dateRecord(m.au)}, normale 1991-2020.`,
    ].filter(Boolean).join('\n'),
  );
}
