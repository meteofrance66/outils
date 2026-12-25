import { typographieFr } from './affiche-textes';
import { MOIS_FR } from './bilans-temperature';
import { DEPARTEMENTS_FR } from './departements-fr';
import { dateRecord, degres, milliers, type CasesClimat, type CaseClimat } from './fiche-climat';
import { ecartSols } from './sols';

/**
 * Bilan d'un département (Actu, Studio Presse), une année ou un mois depuis 1959 : pluie, température et sols moyens d'après l'analyse SIM de Météo-France
 * (carrés de 8 km, moyennes calculées chaque nuit par scripts/vagues-sim2/departements-mois.py), extrêmes et cumuls de chaque station d'après les
 * fichiers mensuels de Météo-France. Partagé par le serveur et l'affiche.
 */
export const PREMIERE_ANNEE = 1959;
const REFERENCE = [1991, 2020];
/** En deçà (mm), un pourcentage de la normale ne dit rien. */
const NORMALE_MIN = 10;

/** Moyennes d'un département, telles que publiées par le VPS (dixièmes de mm, sommes de dixièmes de °C, millièmes). */
export interface MoisDepartement {
  rr: (number | null)[][];
  t: (number | null)[][];
  swi: (number | null)[][];
  rrA: (number | null)[];
  tA: (number | null)[];
  swiA: (number | null)[];
}
export interface Rang {
  /** 1 : la plus arrosée, la plus chaude… du côté `sens`. */
  rang: number;
  sens: 'bas' | 'haut';
  sur: number;
}
/** Valeur datée (AAAA-MM-JJ, ou AAAA-MM). */
export type Extreme = [valeur: number, date: string];
export interface StationBilan {
  id: string;
  nom: string;
  alt: number;
  /** Pluie (mm) et sa normale 1991-2020, jours de pluie (1 mm ou plus) ; nuls si des jours manquent. */
  rr: number | null;
  rrN: number | null;
  jp: number | null;
  /** Température moyenne (moitié mini, moitié maxi) et sa normale. */
  tm: number | null;
  tmN: number | null;
  gel: number | null;
  chaud: number | null;
  trop: number | null;
  /** Heures de soleil. */
  soleil: number | null;
  /** Maxi, mini (°C), pluie en un jour (mm), rafale (km/h). */
  tx: Extreme | null;
  tn: Extreme | null;
  pj: Extreme | null;
  raf: Extreme | null;
}
export interface MoisBilan { rr: number; rrN: number; t: number; tN: number }
export interface BilanDepartement {
  dep: string;
  annee: number;
  /** 1 à 12 ; nul : l'année. */
  mois: number | null;
  du: string;
  au: string;
  /** L'année ou le mois n'est pas fini : il est comparé aux mêmes dates des autres années. */
  partiel: boolean;
  pluie: Rang & { v: number; n: number };
  temperature: Rang & { v: number; n: number };
  /** Écart de l'humidité des sols à la normale, au dernier jour (%). */
  sols: number | null;
  /** Les douze mois de l'année ; nul pour un mois à venir. */
  douze: (MoisBilan | null)[];
  /** Dernier jour connu de la grille. */
  fin: string;
  stations: StationBilan[];
}

const bissextile = (a: number) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
export const joursMois = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();
const iso = (a: number, m: number, j: number) => `${a}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
const moyenne = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

/** Rang de la valeur `k` parmi toutes (nulles : année incomplète), du côté où elle est la plus rare. */
function classer(v: (number | null)[], k: number): Rang {
  const x = v[k]!;
  const connues = v.filter((y): y is number => y != null);
  const plus = connues.filter((y) => y > x).length;
  const moins = connues.filter((y) => y < x).length;
  return plus <= moins ? { rang: plus + 1, sens: 'haut', sur: connues.length } : { rang: moins + 1, sens: 'bas', sur: connues.length };
}

/** Période demandée possible ? Le mois en cours et l'année en cours comptent dès le premier jour connu. */
export function periodeConnue(annee: number, mois: number | null, fin: string): boolean {
  const [af, mf] = fin.split('-').map(Number);
  return Number.isInteger(annee) && annee >= PREMIERE_ANNEE && annee <= af && (mois == null || (Number.isInteger(mois) && mois >= 1 && mois <= 12 && (annee < af || mois <= mf)));
}
/** Année montrée d'office : celle en cours, ou la précédente, entière, en janvier. */
export const anneeParDefaut = (fin: string) => Number(fin.slice(0, 4)) - (fin.slice(5, 7) === '01' ? 1 : 0);

/** Partie « moyenne du département » du bilan. */
export function bilanMoyen(d: MoisDepartement, dep: string, annee: number, mois: number | null, fin: string): Omit<BilanDepartement, 'stations'> {
  const [af, mf, jf] = fin.split('-').map(Number);
  const nb = af - PREMIERE_ANNEE + 1;
  const k = annee - PREMIERE_ANNEE;
  const annees = Array.from({ length: nb }, (_, i) => PREMIERE_ANNEE + i);
  /** Dernier mois commencé et pas fini, s'il y en a un (il n'existe que l'année en cours). */
  const enCours = jf < joursMois(af, mf) ? mf : 0;
  const jusqua = (a: number) => Math.min(jf, joursMois(a, mf));
  const somme = (l: (number | null)[]) => (l.some((x) => x == null) ? null : (l as number[]).reduce((a, b) => a + b, 0));
  /** Pluie (mm) et température (°C) d'un mois, chaque année ; le mois en cours s'arrête partout au même jour. */
  const duMois = (m: number, partiel: boolean): { rr: (number | null)[]; t: (number | null)[] } => {
    const lire = (champ: 'rr' | 't') => annees.map((_, i) => {
      if (!partiel) return d[champ][i][m - 1];
      const avant = somme(d[champ][i].slice(0, m - 1));
      const total = d[`${champ}A`][i];
      return avant == null || total == null ? null : total - avant;
    });
    return { rr: lire('rr').map((x) => (x == null ? null : x / 10)), t: lire('t').map((x, i) => (x == null ? null : x / 10 / (partiel ? jusqua(annees[i]) : joursMois(annees[i], m)))) };
  };
  const deLAnnee = (partiel: boolean): { rr: (number | null)[]; t: (number | null)[] } => ({
    rr: annees.map((_, i) => (partiel ? d.rrA[i] : somme(d.rr[i]))).map((x) => (x == null ? null : x / 10)),
    t: annees.map((a, i) => {
      const x = partiel ? d.tA[i] : somme(d.t[i]);
      return x == null ? null : x / 10 / (partiel ? (Date.UTC(a, mf - 1, jusqua(a)) - Date.UTC(a, 0, 0)) / 86_400_000 : bissextile(a) ? 366 : 365);
    }),
  });
  const normale = (v: (number | null)[]) => moyenne(v.filter((x, i): x is number => x != null && annees[i] >= REFERENCE[0] && annees[i] <= REFERENCE[1]));

  const partiel = annee === af && (mois == null ? enCours > 0 || mf < 12 : mois === enCours);
  const v = mois == null ? deLAnnee(partiel) : duMois(mois, partiel);
  const derniers = partiel ? d.swiA : d.swi.map((l) => l[(mois ?? 12) - 1]);
  const dernier = partiel ? jf : joursMois(annee, mois ?? 12);
  return {
    dep, annee, mois, partiel, fin,
    du: iso(annee, mois ?? 1, 1),
    au: iso(annee, partiel ? mf : (mois ?? 12), dernier),
    pluie: { v: v.rr[k]!, n: normale(v.rr), ...classer(v.rr, k) },
    temperature: { v: v.t[k]!, n: normale(v.t), ...classer(v.t, k) },
    sols: derniers[k] == null ? null : ecartSols(derniers[k]!, normale(derniers)),
    douze: Array.from({ length: 12 }, (_, i) => {
      if (annee === af && i + 1 > mf) return null;
      const m = duMois(i + 1, annee === af && i + 1 === enCours);
      return { rr: m.rr[k]!, rrN: normale(m.rr), t: m.t[k]!, tN: normale(m.t) };
    }),
  };
}

const signe = (v: number, texte: string) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${texte}`;
const arrondi1 = (v: number) => Math.round(v * 10) / 10;
export const ecrireEcart = (v: number) => {
  const a = arrondi1(v);
  return signe(a, `${Math.abs(a).toFixed(1).replace('.', ',')}°C`);
};
export const pourcent = (v: number, n: number): string | null => {
  if (n < NORMALE_MIN) return null;
  const p = Math.round((v / n - 1) * 100);
  return signe(p, `${Math.abs(p)}\u00a0%`);
};
/** « 8 % de moins que la normale ». */
const pourcentEnMots = (p: string) => (p.startsWith('0') ? 'autant que la normale' : `${p.slice(1)} de ${p.startsWith('−') ? 'moins' : 'plus'} que la normale`);
export const nomDep = (dep: string) => DEPARTEMENTS_FR[dep] ?? dep;
const dateCourte = (d: string) => (d.length === 7 ? MOIS_FR[Number(d.slice(5)) - 1] : dateRecord(d).replace(/ \d{4}$/, ''));
/** « 7 janv. », pour les cases. */
const dateBreve = (d: string) => (d.length === 7 ? dateCourte(d) : `${Number(d.slice(8)) === 1 ? '1er' : Number(d.slice(8))} ${new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' })}`);
const MOTS = { pluie: { haut: ['arrosée', 'arrosé'], bas: ['sèche', 'sec'] }, temperature: { haut: ['chaude', 'chaud'], bas: ['froide', 'froid'] } } as const;
export const ordinal = (n: number, feminin: boolean) => (n === 1 ? (feminin ? '1re' : '1er') : `${n}e`);
/** « 2e année la plus chaude », « Mois de juin le plus sec ». */
function placeEnMots(b: BilanDepartement, quoi: 'pluie' | 'temperature'): { place: string; mot: string } {
  const r = b[quoi];
  const an = b.mois == null;
  return { place: ordinal(r.rang, an), mot: `${an ? 'la plus' : 'le plus'} ${MOTS[quoi][r.sens][an ? 0 : 1]}` };
}

const cle = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const AILLEURS: [RegExp, string][] = [[/^Cap Bear/, 'Cap Béar'], [/^Lariboisiere/, 'Lariboisière']];
/** Nom de station lisible : sans mention technique, et écrit comme la commune dont il porte le nom (« Ceret » : Céret, « Saint Marsal » : Saint-Marsal). */
export function nomLieu(nom: string, communes: string[]): string {
  const court = nom.replace(/[ -](nivose|gend|clim|edf|sapc)$/i, '').replace(/ d (?=[aeiouyhéè])/gi, ' d’');
  const k = `${cle(court)} `;
  const commune = communes.filter((c) => k.startsWith(`${cle(c)} `)).sort((a, b) => b.length - a.length)[0];
  if (!commune) return AILLEURS.reduce((s, [a, b]) => s.replace(a, b), court);
  const morceaux = court.split(/([\s\-'’]+)/);
  return commune + morceaux.slice(2 * cle(commune).split(' ').length - 1).join('');
}

export const libellePeriode = (b: Pick<BilanDepartement, 'annee' | 'mois'>) => (b.mois == null ? String(b.annee) : `${MOIS_FR[b.mois - 1]} ${b.annee}`);
const deMois = (m: number) => (/^[ao]/.test(MOIS_FR[m - 1]) ? `d’${MOIS_FR[m - 1]}` : `de ${MOIS_FR[m - 1]}`);
export const titreBilan = (b: BilanDepartement) => `${nomDep(b.dep)}\nle bilan ${b.mois == null ? `de ${b.annee}` : `${deMois(b.mois)} ${b.annee}`}`;
const joursEnClair = (b: BilanDepartement) => (b.partiel ? (b.du === b.au ? `Le ${dateCourte(b.au)}` : `Du ${b.mois == null ? '1er janvier' : '1er'} au ${dateCourte(b.au)} ${b.annee}`) : '');
export const sousTitreBilan = (b: BilanDepartement) => typographieFr(b.partiel ? `${joursEnClair(b).replace(/ \d{4}$/, '')}, sur tout le département` : 'Moyenne du département et extrêmes des stations');
const dateCompacte = (d: string) => `${Number(d.slice(8)) === 1 ? '1ER' : Number(d.slice(8))} ${new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' }).toUpperCase()}`;
export const pastilleBilan = (b: BilanDepartement) => (b.partiel ? `AU ${dateCompacte(b.au)} ${b.annee}` : b.mois == null ? `ANNÉE ${b.annee}` : `${MOIS_FR[b.mois - 1].toLocaleUpperCase('fr-FR')} ${b.annee}`);

/** Station au plus haut (sens 1) ou au plus bas (−1) d'une valeur. */
function meilleure(l: StationBilan[], lire: (s: StationBilan) => number | null | undefined, sens: 1 | -1): StationBilan | null {
  let m: StationBilan | null = null;
  for (const s of l) {
    const v = lire(s);
    if (v != null && (!m || sens * (v - lire(m)!) > 0)) m = s;
  }
  return m;
}
/** Nom, avec l'altitude en montagne : le froid et le vent d'un sommet ne sont pas ceux de la vallée. */
export const nomAltitude = (s: StationBilan) => (s.alt >= 1000 ? `${s.nom} (${milliers(s.alt)}\u00a0m)` : s.nom);

export function extremesBilan(b: BilanDepartement) {
  const de = (cle: 'tx' | 'tn' | 'pj' | 'raf', sens: 1 | -1) => {
    const s = meilleure(b.stations, (x) => x[cle]?.[0], sens);
    return s && { station: s, v: s[cle]![0], date: s[cle]![1] };
  };
  return { chaud: de('tx', 1), froid: de('tn', -1), pluie: de('pj', 1), rafale: de('raf', 1) };
}

export function casesBilan(b: BilanDepartement): CasesClimat {
  const [pp, pt] = [placeEnMots(b, 'pluie'), placeEnMots(b, 'temperature')];
  const p = pourcent(b.pluie.v, b.pluie.n);
  const suffixe = (r: Rang) => ` sur ${r.sur}`;
  const autres: (CaseClimat | null)[] = [];
  const cumuls = b.stations.filter((s) => s.rr != null);
  const [haut, bas] = [meilleure(cumuls, (s) => s.rr, 1), meilleure(cumuls, (s) => s.rr, -1)];
  autres.push(haut && { nom: 'Le plus arrosé', valeur: `${milliers(haut.rr!)} mm`, detail: nomAltitude(haut), ton: 'pluie' });
  autres.push(bas && cumuls.length >= 3 ? { nom: 'Le moins arrosé', valeur: `${milliers(bas.rr!)} mm`, detail: nomAltitude(bas), ton: 'soleil' } : null);
  autres.push(b.sols == null ? null : { nom: `Sols au ${dateCourte(b.au)}`, valeur: signe(b.sols, `${Math.abs(b.sols)} %`), detail: 'd’humidité / normale', ton: b.sols < 0 ? 'chaleur' : 'pluie' });
  const froide = b.mois != null && (b.mois <= 4 || b.mois >= 10);
  const [chaud, gel] = [meilleure(b.stations, (s) => s.chaud, 1), meilleure(b.stations.filter((s) => s.alt < 1000), (s) => s.gel, 1)];
  const caseChaud: CaseClimat | null = chaud && chaud.chaud! > 0 ? { nom: 'Jours à 30°C ou plus', valeur: `jusqu’à ${chaud.chaud}`, detail: nomAltitude(chaud), ton: 'chaleur' } : null;
  const caseGel: CaseClimat | null = gel && gel.gel! > 0 ? { nom: 'Jours de gel, hors montagne', valeur: `jusqu’à ${gel.gel}`, detail: gel.nom, ton: 'gel' } : null;
  autres.push(...(froide ? [caseGel, caseChaud] : [caseChaud, caseGel]));
  const mouille = meilleure(b.stations, (s) => s.jp, 1);
  autres.push(mouille && { nom: 'Jours de pluie', valeur: `jusqu’à ${mouille.jp}`, detail: nomAltitude(mouille), ton: 'pluie' });
  const e = extremesBilan(b);
  const record = (nom: string, x: { station: StationBilan; date: string } | null, valeur: string, ton: CaseClimat['ton']): CaseClimat | null => x && { nom, valeur, detail: `${nomAltitude(x.station)}, ${dateBreve(x.date)}`, ton };
  return {
    annee: [
      { nom: 'Pluie', valeur: `${milliers(b.pluie.v)} mm`, detail: p ? `${p} / normale` : `normale : ${Math.round(b.pluie.n)} mm`, ton: 'pluie' },
      { nom: 'Rang pour la pluie', valeur: pp.place, detail: pp.mot + suffixe(b.pluie), ton: b.pluie.sens === 'haut' ? 'pluie' : 'soleil' },
      { nom: 'Température', valeur: degres(b.temperature.v), detail: `${ecrireEcart(b.temperature.v - b.temperature.n)} / normale`, ton: 'temperature' },
      { nom: 'Rang pour la chaleur', valeur: pt.place, detail: pt.mot + suffixe(b.temperature), ton: b.temperature.sens === 'haut' ? 'chaleur' : 'gel' },
    ],
    jours: autres.filter((c): c is CaseClimat => !!c).slice(0, 4),
    records: [
      record('Le plus chaud', e.chaud, e.chaud ? degres(e.chaud.v) : '', 'chaleur'),
      record('Le plus froid', e.froid, e.froid ? degres(e.froid.v) : '', 'gel'),
      record('Pluie en un jour', e.pluie && e.pluie.v > 0 ? e.pluie : null, `${Math.round(e.pluie?.v ?? 0)} mm`, 'pluie'),
      record('Plus forte rafale', e.rafale, `${Math.round(e.rafale?.v ?? 0)} km/h`, 'vent'),
    ].filter((c): c is CaseClimat => !!c),
  };
}

export const sourceBilan = (b: BilanDepartement) =>
  typographieFr(`Source : Météo-France. Moyennes du département : analyse SIM (carrés de 8 km), rangs depuis 1959${b.partiel ? ' aux mêmes dates' : ''}, normales 1991-2020. Extrêmes : ${b.stations.length} stations.`);

/** Texte prêt à publier. */
export function texteBilan(b: BilanDepartement): string {
  /** Rien dans le tiers du milieu : une année ordinaire. */
  const rang = (quoi: 'pluie' | 'temperature') => {
    if (b[quoi].rang > b[quoi].sur / 3) return '';
    const { place, mot } = placeEnMots(b, quoi);
    const unite = b.mois == null ? 'année' : `mois ${deMois(b.mois)}`;
    const dates = b.partiel ? ' à ces dates' : '';
    return ` C’est ${b[quoi].rang === 1 ? `${b.mois == null ? 'l’' : 'le '}${unite} ${mot}` : `${b.mois == null ? 'la' : 'le'} ${place} ${unite} ${mot}`}${dates} depuis 1959.`;
  };
  const p = pourcent(b.pluie.v, b.pluie.n);
  const e = extremesBilan(b);
  const c = casesBilan(b).jours;
  const arrose = c.find((x) => x.nom === 'Le plus arrosé');
  const sec = c.find((x) => x.nom === 'Le moins arrosé');
  const faits = [
    e.chaud && `${degres(e.chaud.v)} au plus chaud (${nomAltitude(e.chaud.station)}, ${dateCourte(e.chaud.date)})`,
    e.froid && `${degres(e.froid.v)} au plus froid (${nomAltitude(e.froid.station)}, ${dateCourte(e.froid.date)})`,
    e.pluie && e.pluie.v > 0 && `${Math.round(e.pluie.v)} mm de pluie en un jour (${nomAltitude(e.pluie.station)}, ${dateCourte(e.pluie.date)})`,
    e.rafale && `une rafale à ${Math.round(e.rafale.v)} km/h (${nomAltitude(e.rafale.station)}, ${dateCourte(e.rafale.date)})`,
  ].filter(Boolean);
  return typographieFr(
    [
      titreBilan(b).replace('\n', ' : ') + (b.partiel ? ` (${joursEnClair(b).toLowerCase()})` : ''),
      `Il est tombé ${milliers(b.pluie.v)} mm de pluie en moyenne sur le département${p ? `, ${pourcentEnMots(p)}` : ''}.${rang('pluie')}`,
      `La température moyenne est de ${degres(b.temperature.v)} (${ecrireEcart(b.temperature.v - b.temperature.n)} par rapport à la normale).${rang('temperature')}`,
      arrose ? `Le plus arrosé : ${arrose.detail}, ${arrose.valeur}.${sec ? ` Le moins arrosé : ${sec.detail}, ${sec.valeur}.` : ''}` : '',
      b.sols == null ? '' : `Au ${dateCourte(b.au)}, les sols sont ${b.sols === 0 ? 'aussi humides que la normale' : `${Math.abs(b.sols)} % ${b.sols < 0 ? 'plus secs' : 'plus humides'} que la normale`}.`,
      faits.length ? `Les extrêmes des stations : ${faits.join(' ; ')}.` : '',
      'Source : Météo-France. Normales 1991-2020.',
    ].filter(Boolean).join('\n'),
  );
}
