import { typographieFr } from './affiche-textes';
import { MOIS_FR } from './bilans-temperature';
import { DEPARTEMENTS_FR } from './departements-fr';
import { GRANDES_VILLES } from './grandes-villes';
import { nomPropre } from './noms-stations';

/**
 * Fiche climat d'une ville (Actu, Studio Presse) : normales 1991-2020 de chaque mois, jours par an de gel, de chaleur, de pluie et de vent, et records
 * datés, d'après la fiche climatologique officielle de la station de Météo-France. Partagé par le serveur et l'affiche.
 */
/** Une station : numéro, nom affiché, département, altitude (m), première année de mesures, encore ouverte. */
export type StationClimat = [id: string, nom: string, dep: string, alt: number, depuis: number, active: 0 | 1];
export interface MoisClimat {
  /** Maxi, mini et moyenne (°C), pluie (mm), soleil (h). */
  tx: number;
  tn: number;
  tm: number;
  rr: number;
  soleil: number | null;
}
export interface RecordClimat {
  v: number;
  /** AAAA-MM-JJ, ou l'année seule. */
  date: string;
}
export interface FicheClimat {
  id: string;
  nom: string;
  dep: string;
  alt: number;
  /** Période des records (AAAA-MM-JJ). */
  du: string;
  au: string;
  mois: MoisClimat[];
  an: { tm: number; tx: number; tn: number; rr: number; soleil: number | null };
  /** Jours par an ; le vent (rafale de 58 km/h ou plus) n'est pas compté partout. */
  jours: { gel: number; chaud: number; ete: number; pluie: number; vent: number | null };
  /** Températures (°C), pluie en un jour (mm), rafale (km/h). */
  records: { chaud: RecordClimat; froid: RecordClimat; pluie: RecordClimat; rafale: RecordClimat | null };
}

type Brut = Record<string, number | string | null | undefined>;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const iso = (d: string | undefined) => d?.split('/').reverse().join('-') ?? '';

/** Lit la fiche publiée ; nul si elle est incomplète. */
export function lireFiche(n: { records_periode?: string; months?: Brut[]; annee?: Brut }, s: StationClimat): FicheClimat | null {
  const a = n.annee;
  if (!a || n.months?.length !== 12) return null;
  const brut = [...n.months].sort((x, y) => Number(x.mois) - Number(y.mois));
  /** Le jour exact du record de l'année est dans le mois qui porte la même valeur, la même année. */
  const record = (cle: string, facteur = 1): RecordClimat | null => {
    const v = num(a[`${cle}_record`]);
    const an = String(a[`${cle}_record_date`] ?? '');
    if (v == null || !/^\d{4}$/.test(an)) return null;
    const m = brut.find((x) => x[`${cle}_record`] === v && String(x[`${cle}_record_date`]).endsWith(`-${an}`));
    return { v: v * facteur, date: m ? `${an}-${String(m.mois).padStart(2, '0')}-${String(m[`${cle}_record_date`]).slice(0, 2)}` : an };
  };
  const mois = brut.map((m) => ({ tx: num(m.tx_moy), tn: num(m.tn_moy), tm: num(m.tm_moy), rr: num(m.rr_moy), soleil: num(m.insol_moy) }));
  const [tm, tx, tn, rr] = ['tm_moy', 'tx_moy', 'tn_moy', 'rr_moy'].map((c) => num(a[c]));
  const [gel, chaud, ete, pluie] = ['tn_0', 'tx_30', 'tx_25', 'rr_1'].map((c) => num(a[c]));
  const [rc, rf, rp] = [record('tx'), record('tn'), record('rr')];
  if (mois.some((m) => m.tx == null || m.tn == null || m.tm == null || m.rr == null) || [tm, tx, tn, rr, gel, chaud, ete, pluie].includes(null) || !rc || !rf || !rp) return null;
  const [, du, au] = n.records_periode?.match(/(\d\d\/\d\d\/\d{4}).*?(\d\d\/\d\d\/\d{4})/) ?? [];
  const soleil = mois.every((m) => m.soleil != null) ? num(a.insol_moy) : null;
  return {
    id: s[0], nom: s[1], dep: s[2], alt: s[3], du: iso(du), au: iso(au),
    mois: mois as MoisClimat[], an: { tm: tm!, tx: tx!, tn: tn!, rr: rr!, soleil },
    jours: { gel: gel!, chaud: chaud!, ete: ete!, pluie: pluie!, vent: num(a.raf_16) },
    records: { chaud: rc, froid: rf, pluie: rp, rafale: record('raf', 3.6) },
  };
}

/** Villes proposées d'un clic, Perpignan d'abord : début du nom de la station et département. */
export const VILLES_CLIMAT: [string, string][] = [
  ['Perpignan', '66'], ['Paris', '75'], ['Marseille', '13'], ['Lyon', '69'], ['Toulouse-Blagnac', '31'], ['Nice', '06'], ['Nantes', '44'], ['Montpellier', '34'], ['Strasbourg', '67'],
  ['Bordeaux', '33'], ['Lille', '59'], ['Rennes', '35'], ['Clermont', '63'], ['Brest', '29'], ['Ajaccio', '2A'], ['Carcassonne', '11'], ['Saint-Girons', '09'],
];
const minus = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const commence = (nom: string, debut: string) => minus(nom) === minus(debut) || new RegExp(`^${minus(debut)}[ -]`).test(minus(nom));
const cle = (s: string) => minus(s).replace(/[^a-z0-9]+/g, ' ').trim();
/** Rang de la grande ville que nomme une station (« Lyon-Bron » : Lyon), 1000 pour les autres. */
const rangVille = (nom: string, dep: string) => {
  const k = (GRANDES_VILLES[dep] ?? []).findIndex((v) => `${cle(nom)} `.startsWith(`${cle(v)} `));
  return k < 0 ? 1000 : k;
};
/** Nom de la ville d'une station, bien écrit : « Besançon » pour « Besancon », « Lyon » pour « Lyon-Bron ». */
export const villeDe = (s: { nom: string; dep: string }) => GRANDES_VILLES[s.dep]?.[rangVille(s.nom, s.dep)] ?? s.nom;
/** Ordre des stations d'un département : les grandes villes, puis les stations ouvertes aux plus longues mesures. */
const rang = (s: StationClimat) => rangVille(s[1], s[2]);
export const trierStations = (l: StationClimat[]) => [...l].sort((a, b) => rang(a) - rang(b) || b[5] - a[5] || a[4] - b[4]);
export function stationVille(l: StationClimat[], [nom, dep]: [string, string]): StationClimat | undefined {
  return l.filter((s) => s[2] === dep && commence(s[1], nom)).sort((a, b) => b[5] - a[5] || a[4] - b[4])[0];
}
/** Station montrée d'office : Perpignan si elle est dans la zone, puis la plus grande ville proposée, puis la première du tri. `deps` nul : la France. */
export function stationDeZone(l: StationClimat[], deps: ReadonlySet<string> | null): StationClimat | undefined {
  for (const v of VILLES_CLIMAT) if (!deps || deps.has(v[1])) {
    const s = stationVille(l, v);
    if (s) return s;
  }
  // Hauts-de-Seine : aucune fiche chez Météo-France, Paris est la plus proche.
  return trierStations(l.filter((s) => deps!.has(s[2])))[0] ?? (deps!.has('92') ? stationDeZone(l, new Set(['75'])) : undefined);
}
/** Nom affiché d'une station du catalogue. */
export const nomStation = (n: string) => NOMS[n.toLowerCase()] ?? ACCENTS.reduce((s, [a, b]) => s.replace(a, b), nomPropre(n.replace(/\s+/g, ' ')));
/** Noms abrégés, ou de l'aéroport seul. */
const NOMS: Record<string, string> = { marignane: 'Marseille-Marignane', 'clermont-fd': 'Clermont-Ferrand', besancon: 'Besançon', megeve: 'Megève', 'l ile d yeu': 'Île d’Yeu', 'ile rousse': 'L’Île-Rousse' };
/** Accents que Météo-France n'écrit pas dans ses noms de stations. */
const ACCENTS: [RegExp, string][] = [
  [/^L (?=[A-ZÉÎ])/, 'L’'], [/^Formigueres/, 'Formiguères'], [/^Amelie/, 'Amélie'], [/Merignac/, 'Mérignac'], [/^Epinal/, 'Épinal'], [/^Alencon/, 'Alençon'], [/^Montlucon/, 'Montluçon'], [/^Chateauroux/, 'Châteauroux'],
  [/^Chambery/, 'Chambéry'], [/Pyrenees/, 'Pyrénées'], [/Ile de Re$/i, 'Île de Ré'], [/^Beziers/, 'Béziers'], [/^Chateau/, 'Château'],
  [/ d (?=[A-ZÉ])/, ' d’'], [/^Selestat/, 'Sélestat'], [/^Amberieu/, 'Ambérieu'], [/^Gueret/, 'Guéret'], [/^Serre Che\b/, 'Serre-Chevalier'], [/Exupery/, 'Exupéry'], [/^Saint-Veran/, 'Saint-Véran'], [/^Orcieres/, 'Orcières'],
  [/^Montmelian/, 'Montmélian'], [/^Evian/, 'Évian'], [/^Les Ecrins/, 'Les Écrins'], [/^Beaucouze/, 'Beaucouzé'], [/^Maiche/, 'Maîche'], [/^Meribel/, 'Méribel'], [/^Areches/, 'Arêches'], [/^La Rosiere/, 'La Rosière'], [/^Segur/, 'Ségur'],
];

/** « de Perpignan », « d’Ajaccio », « du Perthus », « des Martys ». */
export const deLieu = (nom: string) => (/^les /i.test(nom) ? `des ${nom.slice(4)}` : /^le /i.test(nom) ? `du ${nom.slice(3)}` : /^(cap|mont|pic|col) /i.test(nom) ? `du ${nom}` : /^[aeiouyâàéèêëîïôöûü]/i.test(nom) ? `d’${nom}` : `de ${nom}`);
const v1 = (v: number) => (Math.abs(v) < 0.05 ? '0,0' : v.toFixed(1).replace('.', ',').replace('-', '−'));
export const degres = (v: number) => `${v1(v)}°C`;
/** Nombre de jours par an : une décimale au-dessous de 3, arrondi au-delà ; « 0 » s'il n'y en a jamais. */
export const jours = (v: number) => (v === 0 ? '0' : v < 3 ? v1(v) : String(Math.round(v)));
export const milliers = (v: number) => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, '\u202f');
export function dateRecord(d: string): string {
  if (d.length === 4) return d;
  return `${Number(d.slice(8)) === 1 ? '1er' : Number(d.slice(8))} ${MOIS_FR[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
}
const extreme = (f: FicheClimat, cle: 'tm' | 'rr', sens: 1 | -1) => f.mois.reduce((k, m, i) => (sens * (m[cle] - f.mois[k][cle]) > 0 ? i : k), 0);
const mois = (k: number) => MOIS_FR[k];
const majuscule = (k: number) => MOIS_FR[k].charAt(0).toUpperCase() + MOIS_FR[k].slice(1);

/** Ton d'une case, choisi par le dessin. */
export type TonClimat = 'temperature' | 'pluie' | 'soleil' | 'gel' | 'chaleur' | 'vent';
export interface CaseClimat { nom: string; valeur: string; detail: string; ton: TonClimat }
export interface CasesClimat { annee: CaseClimat[]; jours: CaseClimat[]; records: CaseClimat[] }
export function casesClimat(f: FicheClimat): CasesClimat {
  const chaud = extreme(f, 'tm', 1);
  const mouille = extreme(f, 'rr', 1);
  return {
    annee: [
      { nom: 'Température', valeur: degres(f.an.tm), detail: 'moyenne de l’année', ton: 'temperature' },
      { nom: 'Pluie', valeur: `${milliers(f.an.rr)} mm`, detail: 'par an', ton: 'pluie' },
      f.an.soleil != null ? { nom: 'Soleil', valeur: `${milliers(f.an.soleil)} h`, detail: 'par an', ton: 'soleil' } : { nom: 'Mois le plus arrosé', valeur: majuscule(mouille), detail: `${Math.round(f.mois[mouille].rr)} mm`, ton: 'pluie' },
      { nom: 'Mois le plus chaud', valeur: majuscule(chaud), detail: `${degres(f.mois[chaud].tm)} en moyenne`, ton: 'chaleur' },
    ],
    jours: [
      { nom: 'Jours de gel', valeur: jours(f.jours.gel), detail: 'par an', ton: 'gel' },
      { nom: 'Jours à 30°C', valeur: jours(f.jours.chaud), detail: 'ou plus, par an', ton: 'chaleur' },
      { nom: 'Jours de pluie', valeur: jours(f.jours.pluie), detail: 'par an', ton: 'pluie' },
      f.jours.vent != null ? { nom: 'Jours de vent fort', valeur: jours(f.jours.vent), detail: 'par an', ton: 'vent' } : { nom: 'Jours à 25°C', valeur: jours(f.jours.ete), detail: 'ou plus, par an', ton: 'chaleur' },
    ],
    records: [
      { nom: 'Record de chaleur', valeur: degres(f.records.chaud.v), detail: dateRecord(f.records.chaud.date), ton: 'chaleur' },
      { nom: 'Record de froid', valeur: degres(f.records.froid.v), detail: dateRecord(f.records.froid.date), ton: 'gel' },
      { nom: 'Pluie en un jour', valeur: `${Math.round(f.records.pluie.v)} mm`, detail: dateRecord(f.records.pluie.date), ton: 'pluie' },
      ...(f.records.rafale ? [{ nom: 'Rafale record', valeur: `${Math.round(f.records.rafale.v)} km/h`, detail: dateRecord(f.records.rafale.date), ton: 'vent' as const }] : []),
    ],
  };
}

export const titreFiche = (f: FicheClimat) => `Le climat ${deLieu(villeDe(f))}`;
export const sousTitreFiche = (f: FicheClimat) => typographieFr(`Station Météo-France ${deLieu(f.nom)}, à ${milliers(f.alt)}\u00a0m d’altitude${f.dep === '75' ? '' : ` (${DEPARTEMENTS_FR[f.dep] ?? f.dep})`}`);
const jourMois = (d: string) => d.split('-').reverse().join('/');
export const sourceFiche = (f: FicheClimat) =>
  typographieFr(`Source : Météo-France, fiche climatologique. Records du ${jourMois(f.du)} au ${jourMois(f.au)}.${f.jours.vent != null ? ' Vent fort : rafale de 58 km/h ou plus.' : ''} Jour de pluie : 1 mm ou plus.`);

/** Texte prêt à publier. */
export function texteFiche(f: FicheClimat): string {
  const [chaud, froid, mouille, sec] = [extreme(f, 'tm', 1), extreme(f, 'tm', -1), extreme(f, 'rr', 1), extreme(f, 'rr', -1)];
  const j = (v: number, quoi: string) => `${jours(v)} jour${v >= 2 ? 's' : ''} ${quoi}`;
  const r = f.records;
  return typographieFr(
    [
      `${titreFiche(f)} (moyennes 1991-2020)`,
      `La température moyenne de l’année est de ${degres(f.an.tm)}. Le mois le plus chaud est ${mois(chaud)} (${degres(f.mois[chaud].tm)}), le plus froid ${mois(froid)} (${degres(f.mois[froid].tm)}).`,
      `Il tombe ${milliers(f.an.rr)} mm de pluie par an, en ${j(f.jours.pluie, '')}`.trimEnd() + `. Le mois le plus arrosé est ${mois(mouille)} (${Math.round(f.mois[mouille].rr)} mm), le plus sec ${mois(sec)} (${Math.round(f.mois[sec].rr)} mm).${f.an.soleil != null ? ` Le soleil brille ${milliers(f.an.soleil)} heures par an.` : ''}`,
      `On compte par an ${j(f.jours.gel, 'de gel')} et ${j(f.jours.chaud, 'à 30°C ou plus')}.`,
      `Records depuis ${f.du.slice(0, 4)} : ${degres(r.chaud.v)} (${dateRecord(r.chaud.date)}), ${degres(r.froid.v)} (${dateRecord(r.froid.date)}), ${Math.round(r.pluie.v)} mm de pluie en un jour (${dateRecord(r.pluie.date)})${r.rafale ? `, rafale à ${Math.round(r.rafale.v)} km/h (${dateRecord(r.rafale.date)})` : ''}.`,
      'Source : Météo-France.',
    ].join('\n'),
  );
}
