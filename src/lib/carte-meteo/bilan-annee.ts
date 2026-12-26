import { depuisLambert2e } from '../neige-france/donnees';
import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import { nomSansSuffixe } from './derniere-neige';
import { ecartSigne } from './ecart-normale';
import { dateRecord, degres, milliers, type CaseClimat, type CasesClimat } from './fiche-climat';
import { bilanJamais, periodeEntiere, type BilanJamais, type RapportJamais } from './jamais-vu';
import { pourcentSigne } from './pluie-normale';
import { depStation } from './stations-bilan';
import type { Sujet } from './studio-presse';
import { nomTempete } from './tempetes';

/**
 * Affiche « Le bilan de l'année » : température et pluie de l'année face à la normale et à toutes les années depuis 1959 (analyse SIM de Météo-France,
 * carrés de 8 km), et extrêmes de chaque station, calculés chaque matin sur le VPS (scripts/bilan-annee/bilan_annee.py) qui écarte ceux qu'aucune
 * station voisine ne confirme.
 */
export type ExtremeAnnee = [valeur: number, jour: string] | null;
export type StationAnneeBrute = [id: string, nom: string, dep: string, lat: number, lon: number, alt: number, tx: ExtremeAnnee, tn: ExtremeAnnee, pj: ExtremeAnnee, raf: ExtremeAnnee, pluie: number | null, gel: number | null, chaud: number | null];
export interface FichierAnnee { annee: number; fin: string; stations: StationAnneeBrute[] }
export type Record4 = 'tx' | 'tn' | 'pj' | 'raf';
export interface StationAnnee {
  id: string;
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number;
  /** Maxi, mini (°C), pluie en un jour (mm), rafale (km/h). */
  tx: ExtremeAnnee;
  tn: ExtremeAnnee;
  pj: ExtremeAnnee;
  raf: ExtremeAnnee;
  /** Pluie de l'année (mm), jours de gel, jours à 30°C ou plus ; nuls si trop de jours manquent. */
  pluie: number | null;
  gel: number | null;
  chaud: number | null;
  /** Pour le choix des villes : les stations complètes d'abord. */
  etes: number;
}
/** Noms coupés ou sans traits d'union dans les fichiers de Météo-France. */
const NOMS: Record<string, string> = { 'GATTEVILLE LE P': 'Gatteville-le-Phare', 'BARNEVILLE CART': 'Barneville-Carteret', 'CASTANET LE HAUT_SAPC': 'Castanet-le-Haut' };
export const stationAnnee = ([id, nom, dep, lat, lon, alt, tx, tn, pj, raf, pluie, gel, chaud]: StationAnneeBrute): StationAnnee => ({
  id, nom: NOMS[nom] ?? nomSansSuffixe(nom), dep: depStation(dep, lat), lat, lon, alt, tx, tn, pj, raf, pluie, gel, chaud, etes: [tx, tn, pj, raf, pluie, gel].filter((x) => x != null).length,
});

export type VueAnnee = 'temperature' | 'pluie' | Record4;
export const VUES_ANNEE: { id: VueAnnee; nom: string }[] = [
  { id: 'temperature', nom: 'Température de l’année et records' },
  { id: 'pluie', nom: 'Pluie de l’année et records' },
  { id: 'tx', nom: 'Température la plus haute' },
  { id: 'tn', nom: 'Température la plus basse' },
  { id: 'pj', nom: 'Plus grosse pluie en un jour' },
  { id: 'raf', nom: 'Plus forte rafale' },
];
const CLASSES: Record<VueAnnee, { nom: string; couleur: string; max: number }[]> = {
  temperature: [
    { nom: 'sous la normale', couleur: '#3b7dc4', max: 0 }, { nom: '0 à +0,9°C', couleur: '#e3b505', max: 0.95 }, { nom: '+1 à +1,4°C', couleur: '#f08a24', max: 1.45 },
    { nom: '+1,5 à +1,9°C', couleur: '#dd4b1a', max: 1.95 }, { nom: '+2 à +2,4°C', couleur: '#b3122b', max: 2.45 }, { nom: '+2,5°C ou plus', couleur: '#5e0d38', max: Infinity },
  ],
  pluie: [
    { nom: '−30 % ou moins', couleur: '#8a4b14', max: -29.5 }, { nom: '−29 à −15 %', couleur: '#cf8a35', max: -14.5 }, { nom: '−14 à 0 %', couleur: '#d9b45f', max: 0.5 },
    { nom: '+1 à +14 %', couleur: '#5fa8b8', max: 14.5 }, { nom: '+15 à +29 %', couleur: '#1f78b4', max: 29.5 }, { nom: '+30 % ou plus', couleur: '#123f8c', max: Infinity },
  ],
  tx: [
    { nom: 'moins de 34°C', couleur: '#e3b505', max: 34 }, { nom: '34 à 36,9°C', couleur: '#f08a24', max: 37 }, { nom: '37 à 38,9°C', couleur: '#e05a1a', max: 39 },
    { nom: '39 à 40,9°C', couleur: '#c81e1e', max: 41 }, { nom: '41 à 42,9°C', couleur: '#8f0f3d', max: 43 }, { nom: '43°C ou plus', couleur: '#4d0a45', max: Infinity },
  ],
  tn: [
    { nom: '−15°C ou moins', couleur: '#4b2a94', max: -14.95 }, { nom: '−14,9 à −10°C', couleur: '#1f3f9f', max: -9.95 }, { nom: '−9,9 à −7°C', couleur: '#1f6fd0', max: -6.95 },
    { nom: '−6,9 à −4°C', couleur: '#3a97c9', max: -3.95 }, { nom: '−3,9 à 0°C', couleur: '#4aa79a', max: 0.05 }, { nom: 'pas de gel', couleur: '#6fa85c', max: Infinity },
  ],
  pj: [
    { nom: 'moins de 30 mm', couleur: '#7fb069', max: 30 }, { nom: '30 à 49 mm', couleur: '#3a9fb0', max: 50 }, { nom: '50 à 79 mm', couleur: '#1f6fd0', max: 80 },
    { nom: '80 à 119 mm', couleur: '#3b2fa0', max: 120 }, { nom: '120 à 199 mm', couleur: '#8a1f8f', max: 200 }, { nom: '200 mm ou plus', couleur: '#c2185b', max: Infinity },
  ],
  raf: [
    { nom: 'moins de 90 km/h', couleur: '#7a9e3f', max: 90 }, { nom: '90 à 109 km/h', couleur: '#d0a100', max: 110 }, { nom: '110 à 129 km/h', couleur: '#e58a1c', max: 130 },
    { nom: '130 à 149 km/h', couleur: '#cf2a1c', max: 150 }, { nom: '150 à 179 km/h', couleur: '#a01260', max: 180 }, { nom: '180 km/h ou plus', couleur: '#5a1f73', max: Infinity },
  ],
};
const couleur = (vue: VueAnnee, v: number) => CLASSES[vue].find((c) => v < c.max)!.couleur;

/** Plaine : le froid et le vent des sommets n'ont rien de comparable. */
const PLAINE = 500;
export interface RecordAnnee { type: Record4; v: number; jour: string; s: StationAnnee; plaine: boolean }
const RECORDS: Record<Record4, { nom: string; mot: string; ton: CaseClimat['ton']; couleur: string; ecrire: (v: number) => string }> = {
  tx: { nom: 'Le plus chaud', mot: 'maxi', ton: 'chaleur', couleur: '#b3122b', ecrire: degres },
  tn: { nom: 'Le plus froid', mot: 'mini', ton: 'gel', couleur: '#1f3f9f', ecrire: degres },
  pj: { nom: 'Pluie en un jour', mot: 'en un jour', ton: 'pluie', couleur: '#0f6e84', ecrire: (v) => `${Math.round(v)} mm` },
  raf: { nom: 'Rafale', mot: 'rafale', ton: 'vent', couleur: '#5a1f73', ecrire: (v) => `${v} km/h` },
};
function extreme(stations: StationAnnee[], type: Record4, bas: boolean): RecordAnnee | null {
  const l = stations.filter((s) => s[type] && (!bas || s.alt < PLAINE));
  if (!l.length) return null;
  const s = l.reduce((m, x) => ((type === 'tn' ? x[type]![0] < m[type]![0] : x[type]![0] > m[type]![0]) ? x : m));
  return { type, v: s[type]![0], jour: s[type]![1], s, plaine: bas };
}
export interface BilanAnnee {
  annee: number;
  /** Du 1er janvier au dernier jour de l'analyse de température ; dernier jour des stations. */
  au: string;
  fin: string;
  entiere: boolean;
  temperature: BilanJamais;
  pluie: BilanJamais;
  annees: number;
  premiere: number;
  records: RecordAnnee[];
  /** Froid et vent records en montagne, quand ils dépassent ceux de plaine. */
  montagne: RecordAnnee[];
  ville: StationAnnee | null;
}
export function bilanAnnee(f: FichierAnnee, stations: StationAnnee[], villes: StationAnnee[], t: RapportJamais, p: RapportJamais, departements: Set<string> | null): BilanAnnee | null {
  const [temperature, pluie] = [bilanJamais(t, departements), bilanJamais(p, departements)];
  if (!temperature || !pluie || !stations.length) return null;
  const records: RecordAnnee[] = [];
  const montagne: RecordAnnee[] = [];
  for (const type of ['tx', 'tn', 'pj', 'raf'] as const) {
    const tout = extreme(stations, type, false);
    const bas = type === 'tn' || type === 'raf' ? extreme(stations, type, true) : null;
    const r = bas ?? tout;
    if (r) records.push(r);
    if (bas && tout && tout.s !== bas.s) montagne.push(tout);
  }
  return { annee: f.annee, au: t.au, fin: f.fin, entiere: periodeEntiere(t) != null && t.au.endsWith('-12-31'), temperature, pluie, annees: t.annees, premiere: t.premiere, records, montagne, ville: villes.find((v) => v.nom === 'Perpignan') ?? null };
}

const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
const jourCourt = (iso: string) => dateRecord(iso).replace(/ \d{4}$/, '');
const rang = (b: BilanJamais, mots: { bas: string; haut: string }, n: number) => (b.rang <= n ? `${b.rang === 1 ? '' : `${b.rang}e `}année la plus ${mots[b.sens]}` : '');
const TEMPERATURE = { bas: 'froide', haut: 'chaude' };
const PLUIE = { bas: 'sèche', haut: 'arrosée' };
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const signe = (v: number) => ecartSigne(v).replace('-', '−');
const ecartT = (b: BilanJamais) => `${signe(b.ecart!)}°C`;
const ecartP = (b: BilanJamais) => (b.ecart == null ? `${Math.round(b.valeur)} mm` : `${pourcentSigne(b.ecart)} %`);
export const titreAnnee = (b: BilanAnnee, vue: VueAnnee, lieu: string) => {
  const r = b.records.find((x) => x.type === vue);
  if (r) return typographieFr(`${{ tx: 'La plus forte chaleur', tn: 'Le plus grand froid', pj: 'La plus grosse pluie en un jour', raf: 'La plus forte rafale' }[r.type]} de ${b.annee}\n${r.s.nom} : ${RECORDS[r.type].ecrire(r.v)}`);
  const depuis = (r: string) => r && `${r} depuis ${b.premiere}`;
  const phrase = vue === 'pluie' ? depuis(rang(b.pluie, PLUIE, 15)) || `Pluie : ${ecartP(b.pluie)} par rapport à la normale` : depuis(rang(b.temperature, TEMPERATURE, 15)) || `Température : ${ecartT(b.temperature)} par rapport à la normale`;
  return typographieFr(`Le bilan de ${b.annee} ${ou(lieu)}\n${majuscule(phrase)}`);
};
export const sousAnnee = (b: BilanAnnee, vue: VueAnnee) =>
  typographieFr(vue === 'temperature' || vue === 'pluie' ? `Température ${ecartT(b.temperature)}, pluie ${ecartP(b.pluie)}${b.entiere ? '' : `, au ${jourCourt(b.au)}`}` : `Du 1er janvier au ${jourCourt(b.fin)}, valeur et date de chaque ville`);
export const sourceAnnee = (b: BilanAnnee) =>
  typographieFr(`Source : Météo-France, ${b.entiere ? 'année entière' : `données provisoires au ${dateRecord(b.au)}`}. Écart à la normale 1991-2020 et rang depuis ${b.premiere}${b.entiere ? '' : ' aux mêmes dates'}. Records non confirmés par une station voisine écartés.`);
export const casesAnnee = (b: BilanAnnee): CasesClimat => ({
  annee: b.records.map((r) => ({ nom: r.plaine ? { tn: 'Plus froid sous 500 m', raf: 'Rafale sous 500 m', tx: '', pj: '' }[r.type] : RECORDS[r.type].nom, valeur: RECORDS[r.type].ecrire(r.v), detail: `${r.s.nom}, ${jourCourt(r.jour)}`, ton: RECORDS[r.type].ton })),
  jours: [], records: [],
});

const lieuRecord = (r: RecordAnnee, france: boolean) => `${r.s.nom}${france ? ` (${r.s.dep})` : ''}${r.s.alt >= PLAINE ? `, ${r.s.alt} m` : ''}, le ${jourCourt(r.jour)}${r.type === 'raf' && nomTempete(r.jour) ? `, tempête ${nomTempete(r.jour)}` : ''}`;
const phrasesBilan = (b: BilanAnnee) => {
  const depuis = `depuis ${b.premiere}${b.entiere ? '' : ' à ces dates'}`;
  const suite = (r: string) => (r ? `, ${r} ${depuis}` : '');
  return `Température : ${ecartT(b.temperature)} par rapport à la normale${suite(rang(b.temperature, TEMPERATURE, 15))}. Pluie : ${Math.round(b.pluie.valeur) < 1 ? 'aucune' : `${milliers(b.pluie.valeur)} mm`}${b.pluie.ecart == null ? '' : `, ${ecartP(b.pluie)}`}${suite(rang(b.pluie, PLUIE, 15))}.`;
};
const NOMS_LONGS: Record<Record4, string> = { tx: 'Température la plus haute', tn: 'Température la plus basse', pj: 'Plus grosse pluie en un jour', raf: 'Plus forte rafale' };
export const texteAnnee = (b: BilanAnnee, lieu: string) => {
  const france = lieu === 'en France';
  const v = b.ville;
  return typographieFr([
    `Le bilan de ${b.annee} ${ou(lieu)}${b.entiere ? '' : ` (provisoire, au ${jourCourt(b.au)})`}`, '', phrasesBilan(b), '',
    ...b.records.map((r) => {
      const haut = b.montagne.find((m) => m.type === r.type);
      return `${NOMS_LONGS[r.type]}${r.plaine ? ' sous 500 m' : ''} : ${RECORDS[r.type].ecrire(r.v)}, ${lieuRecord(r, france)}${haut ? ` (en altitude : ${RECORDS[r.type].ecrire(haut.v)}, ${lieuRecord(haut, france)})` : ''}.`;
    }),
    ...(v ? ['', `À Perpignan : ${[v.tx && `maxi ${degres(v.tx[0])} le ${jourCourt(v.tx[1])}`, v.tn && `mini ${degres(v.tn[0])} le ${jourCourt(v.tn[1])}`, v.pj && `${Math.round(v.pj[0])} mm de pluie en un jour le ${jourCourt(v.pj[1])}`, v.raf && `rafale à ${v.raf[0]} km/h le ${jourCourt(v.raf[1])}`, v.pluie != null && `${milliers(v.pluie)} mm de pluie dans l’année`].filter(Boolean).join(', ')}.`] : []),
    '', `Mesures de Météo-France, extrêmes jusqu’au ${dateRecord(b.fin)}. Un record que les stations voisines ne confirment pas est écarté.`,
  ].join('\n'));
};

/** Studio Presse : du 15 décembre à fin janvier, le bilan de l'année. */
export const saisonBilan = (jour: string) => jour.slice(5) >= '12-15' || jour.slice(5, 7) === '01';
export function sujetAnnee(jour: string, b: BilanAnnee | null, lieu: string): Sujet[] {
  if (!b || !saisonBilan(jour)) return [];
  const r = rang(b.temperature, TEMPERATURE, 10);
  return [{
    id: 'bilan-annee', note: jour.slice(5) >= '12-26' || jour.slice(5) <= '01-10' ? 92 : 78, rubrique: 'Bilan', couleur: '#b3122b', carte: 'bilan-annee',
    titre: typographieFr(`${b.annee} ${ou(lieu)} : ${r || `${ecartT(b.temperature)} par rapport à la normale`}${b.entiere ? '' : ' (provisoire)'}`),
    texte: typographieFr(`${phrasesBilan(b)} ${b.records.slice(0, 1).map((x) => `Maximum de l’année : ${degres(x.v)}, ${lieuRecord(x, lieu === 'en France')}.`).join('')}`),
  }];
}

/** Carrés de 8 km de la zone : écart à la normale de la température (°C) ou de la pluie (%). */
export interface CarreAnnee { lat: number; lon: number; v: number }
export function carresAnnee(r: RapportJamais, dans: (dep: string) => boolean): CarreAnnee[] {
  const m = r.mailles;
  return m.x.flatMap((x, i) => {
    if (!m.deps[i] || !m.deps[i].split(' ').some(dans)) return [];
    const [lon, lat] = depuisLambert2e(x, m.y[i]);
    return [{ lat, lon, v: r.mesure === 'pluie' ? (m.valeur[i] / m.normale[i] - 1) * 100 : (m.valeur[i] - m.normale[i]) / 1000 }];
  });
}
const proche = (carres: CarreAnnee[], s: { lat: number; lon: number }) => {
  let [d, c] = [0.015, null as CarreAnnee | null];
  for (const x of carres) {
    const e = (x.lat - s.lat) ** 2 + ((x.lon - s.lon) * 0.7) ** 2;
    if (e < d) [d, c] = [e, x];
  }
  return c;
};

export function carteAnnee(b: BilanAnnee, vue: VueAnnee, stations: StationAnnee[], villes: StationAnnee[], carres: CarreAnnee[]): Omit<CarteAnnees, 'nbVilles' | 'fond'> {
  const commun = { cases: casesAnnee(b), legende: CLASSES[vue], pastille: b.entiere ? `ANNÉE ${b.annee}` : `${b.annee}, PROVISOIRE` };
  if (vue === 'temperature' || vue === 'pluie') {
    const records = b.records.map((r): PointAnnee => ({ nom: r.s.nom, lat: r.s.lat, lon: r.s.lon, alt: r.s.alt, couleur: RECORDS[r.type].couleur, grand: RECORDS[r.type].ecrire(r.v), petit: RECORDS[r.type].mot }));
    const suite = villes.filter((v) => !b.records.some((r) => r.s.id === v.id)).slice(0, 80).flatMap((v): PointAnnee[] => {
      const c = proche(carres, v);
      return c ? [{ nom: v.nom, lat: v.lat, lon: v.lon, alt: v.alt, couleur: couleur(vue, c.v), grand: vue === 'pluie' ? `${pourcentSigne(Math.round(c.v))} %` : `${signe(c.v)}°C`, petit: '' }] : [];
    });
    return { ...commun, points: carres.map((c) => ({ nom: '', lat: c.lat, lon: c.lon, alt: 0, couleur: couleur(vue, c.v), grand: '', petit: '' })), villes: [...records, ...suite] };
  }
  const point = (s: StationAnnee): PointAnnee[] => (s[vue] ? [{ nom: s.nom, lat: s.lat, lon: s.lon, alt: s.alt, couleur: couleur(vue, s[vue]![0]), grand: RECORDS[vue].ecrire(s[vue]![0]), petit: jourCourt(s[vue]![1]).replace(/(janv|févr|sept|oct|nov|déc)\S+/, '$1.').replace('juillet', 'juil.') }] : []);
  const premier = b.records.find((r) => r.type === vue)?.s;
  return { ...commun, points: stations.flatMap(point), villes: [...(premier ? point(premier) : []), ...villes.filter((v) => v.id !== premier?.id).flatMap(point)] };
}
export const ecrireExtreme = (type: Record4, e: ExtremeAnnee) => (e ? `${RECORDS[type].ecrire(e[0])}, ${jourCourt(e[1])}` : '–');
