/**
 * « Le 66 en chiffres », sujets qui portent sur plusieurs jours : tramontane en détail, championnat, records, bilans, duel. Calculs et phrases, sans
 * réseau ni canevas. Données : historique des stations préparé chaque matin sur le VPS (scripts/le66/le66.py). Une valeur absente ne compte jamais pour zéro.
 */
import { ajouterJours } from './pluie-totale';
import { degres, ecrire66, ensemble66, jour66, jourCa, lieu66, vent66, type Fiche66, type Journee66, type Mesure66, type Station66, type Vent66 } from './le66';

type Serie = (number | null)[];
export type CleRecord = 'tx' | 'tn' | 'doux' | 'raf' | 'rr';
interface ListeRecords { depuis: number; annees: number; tous: [number, string][]; mois: [number, string][][] }
interface StationBrute {
  nom: string; lat: number; lon: number; alt: number; tx: Serie; tn: Serie; rr: Serie; raf: Serie; dir: Serie;
  /** « 1 » : valeur contrôlée par Météo-France, un caractère par jour. */
  ok: Record<'tx' | 'tn' | 'rr' | 'raf', string>;
  /** Heures de la journée dont la rafale atteint chaque seuil. */
  heures?: (number[] | null)[];
  /** Rafale et direction, heure par heure, à partir de heure0. */
  h?: ([number, number | null] | null)[];
  records: Partial<Record<CleRecord, ListeRecords>>;
}
export interface Histo66Brut { maj: string; fin: string; controle: string; debut: string; seuils: number[]; heure0: string; stations: Record<string, StationBrute> }
export interface StationH extends Omit<StationBrute, 'nom'> { id: string; nom: string; ca: string; secteur: string }
export interface Histo66 { maj: string; fin: string; controle: string; dates: string[]; seuils: number[]; heure0: string; stations: StationH[] }

export function preparerHisto(b: Histo66Brut): Histo66 {
  const dates: string[] = [];
  for (let d = b.debut; d <= b.fin; d = ajouterJours(d, 1)) dates.push(d);
  return { maj: b.maj, fin: b.fin, controle: b.controle, dates, seuils: b.seuils, heure0: b.heure0, stations: Object.entries(b.stations).map(([id, s]) => ({ ...s, id, ...lieu66(s.nom) })) };
}

/* ---------- Secteurs et altitudes ---------- */
export const SEUILS_ALTITUDE = [200, 500, 1000, 1500];
/** Seuils écrits à la main (« 200, 800 ») : triés, sans doublon ; ceux par défaut si rien n'est lisible. */
export function lireSeuils(s: string): number[] {
  const l = [...new Set((s.match(/\d+/g) ?? []).map(Number).filter((x) => x > 0 && x < 2900))].sort((a, b) => a - b).slice(0, 7);
  return l.length ? l : SEUILS_ALTITUDE;
}
export const nomAltitude = (alt: number, seuils: number[]) => {
  const i = seuils.findIndex((s) => alt < s);
  const m = (v: number) => v.toLocaleString('fr-FR');
  return i < 0 ? `${m(seuils[seuils.length - 1])} m et plus` : `${m(i ? seuils[i - 1] : 0)} à ${m(seuils[i] - 1)} m`;
};
export const classesAltitude = (seuils: number[]) => [0, ...seuils].map((s) => nomAltitude(s, seuils));

/* ---------- Périodes ---------- */
export type IdPeriode = '1j' | '7j' | '30j' | 'semaine' | 'mois' | 'moispasse' | 'annee' | 'anneepassee';
export interface Periode { id: IdPeriode; nom: string; i0: number; i1: number; texte: string; texteCa: string; jours: number }
const NOMS: Record<IdPeriode, string> = { '1j': 'Dernier jour', '7j': '7 derniers jours', '30j': '30 derniers jours', semaine: 'Semaine dernière', mois: 'Mois en cours', moispasse: 'Mois dernier', annee: 'Année en cours', anneepassee: 'Année dernière' };
export const mot = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'UTC', ...o }).replace(/^1 /, '1er ');
export const moisCa = (d: string) => jourCa(d).replace(/^\S+ \d+ /, '');
const nombreCa = (d: string) => Number(d.slice(8));
export function entre(a: string, b: string): [string, string] {
  if (a === b) return [jour66(a), jourCa(a)];
  const an = a.slice(0, 4) !== b.slice(0, 4);
  const memeMois = a.slice(0, 7) === b.slice(0, 7);
  const debut = memeMois ? mot(a, { day: 'numeric' }).replace(/^1$/, '1er') : mot(a, { day: 'numeric', month: 'long', ...(an ? { year: 'numeric' } : {}) });
  return [`du ${debut} au ${mot(b, { day: 'numeric', month: 'long', ...(an ? { year: 'numeric' } : {}) })}`, `del ${nombreCa(a)}${memeMois ? '' : ` ${moisCa(a)}`} al ${nombreCa(b)} ${moisCa(b)}`];
}
/** Période, limitée aux jours complets ; nulle si l'historique ne la couvre pas en entier. */
export function periode(h: Histo66, id: IdPeriode): Periode | null {
  const fin = h.fin;
  const lundi = ajouterJours(fin, -((new Date(`${fin}T12:00:00Z`).getUTCDay() + 6) % 7));
  const premier = `${fin.slice(0, 7)}-01`;
  const veille = ajouterJours(premier, -1);
  const an = Number(fin.slice(0, 4));
  // Un dimanche soir, la semaine qui s'achève est la « dernière » semaine complète.
  const dimanche = ajouterJours(lundi, 6) === fin ? fin : ajouterJours(lundi, -1);
  const [a, b] = ({ '1j': [fin, fin], '7j': [ajouterJours(fin, -6), fin], '30j': [ajouterJours(fin, -29), fin], semaine: [ajouterJours(dimanche, -6), dimanche], mois: [premier, fin], moispasse: [`${veille.slice(0, 7)}-01`, veille], annee: [`${an}-01-01`, fin], anneepassee: [`${an - 1}-01-01`, `${an - 1}-12-31`] } as Record<IdPeriode, [string, string]>)[id];
  const i0 = h.dates.indexOf(a);
  const i1 = h.dates.indexOf(b);
  if (i0 < 0 || i1 < 0) return null;
  const [texte, texteCa] = entre(a, b);
  return { id, nom: NOMS[id], i0, i1, texte, texteCa, jours: i1 - i0 + 1 };
}

/* ---------- Outils ---------- */
const un = (v: number) => Math.round(v * 10) / 10;
const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** « à Eus », « au Canigou », « au cap Béar », « au Boulou ». */
export const aLieu = (nom: string) => (/^(Canigou|Puigmal)$/.test(nom) ? `au ${nom}` : /^Le /.test(nom) ? `au ${nom.slice(3)}` : /^Cap /.test(nom) ? `au cap ${nom.slice(4)}` : `à ${nom}`);
export const aLloc = (nom: string) => (/^(Canigó|Puigmal)$/.test(nom) ? `al ${nom}` : /^El /.test(nom) ? `al ${nom.slice(3)}` : /^Cap /.test(nom) ? `al ${nom}` : `a ${nom}`);
const composer = (l: (string | false | null | undefined)[]) => l.filter((x) => x !== false && x != null).join('\n').replace(/\n{3,}/g, '\n\n').trim();
const pluriel = (n: number, s: string) => `${n.toLocaleString('fr-FR')} ${s}${n > 1 ? 's' : ''}`;
/** Station de l'historique sous la forme attendue par l'affiche. */
const enStation = (s: StationH, x: Partial<Station66> = {}): Station66 => ({ id: s.id, nom: s.nom, ca: s.ca, secteur: s.secteur, alt: s.alt, tx: null, txH: null, tn: null, tnH: null, raf: null, rafH: null, rr: null, var24: null, t: null, ...x });
const court = (d: string) => mot(d, { day: 'numeric', month: 'short' });
interface Pic { s: StationH; v: number; i: number }
/** Valeur la plus forte (sens −1) ou la plus basse (1) de chaque station sur la période. */
export function pics(l: StationH[], c: 'tx' | 'tn' | 'raf' | 'rr', p: Periode, sens: 1 | -1): Pic[] {
  return l.flatMap((s) => {
    let m: Pic | null = null;
    for (let i = p.i0; i <= p.i1; i++) { const v = s[c][i]; if (v != null && (!m || sens * (v - m.v) < 0)) m = { s, v, i }; }
    return m ? [m] : [];
  }).sort((a, b) => sens * (a.v - b.v) || a.s.nom.localeCompare(b.s.nom, 'fr'));
}
const mesures = (s: StationH, c: 'tx' | 'tn' | 'raf' | 'rr', p: Periode) => { let n = 0; for (let i = p.i0; i <= p.i1; i++) if (s[c][i] != null) n++; return n; };
/** Une station compte pour un total si elle a mesuré au moins neuf jours sur dix. */
export const assez = (s: StationH, c: 'tx' | 'tn' | 'raf' | 'rr', p: Periode) => mesures(s, c, p) >= p.jours * 0.9;
const rangs = <T,>(l: T[], v: (x: T) => number): number[] => { const r: number[] = []; l.forEach((x, i) => r.push(i && v(l[i - 1]) === v(x) ? r[i - 1] : i + 1)); return r; };
const TAGS = '#MétéoPaysCatalan #PyrénéesOrientales';
export const BASE = { liste: [], provisoire: false, vent: 'vent' as Vent66, pastille: 'LE 66 EN CHIFFRES' };
const NOM_VENT: Record<Vent66, [string, string]> = { tramontane: ['La tramontane', 'La tramuntana'], marinade: ['La marinade', 'La marinada'], vent: ['Le vent', 'El vent'] };

/* ---------- Tramontane en détail ---------- */
export interface OptionsVent { n: number; vue: 'classement' | 'heures'; station: string }
export function ficheVent(h: Histo66, l: StationH[], p: Periode, o: OptionsVent): Fiche66 | null {
  const tous = pics(l, 'raf', p, -1);
  if (!tous.length) return null;
  const total = (s: StationH, k: number) => { let n = 0; for (let i = p.i0; i <= p.i1; i++) n += s.heures?.[i]?.[k] ?? 0; return n; };
  const choisi = (o.vue === 'heures' && tous.find((x) => x.s.id === o.station)) || tous[0];
  const { s, v, i } = choisi;
  const vent = vent66(s.dir[i]);
  const [q, qCa] = NOM_VENT[vent];
  const kmh = ecrire66('raf', v);
  const titre = `${q} jusqu’à ${kmh} ${aLieu(s.nom)}`;
  const titreCa = `${qCa}, fins a ${kmh} ${aLloc(s.ca)}`;
  const k90 = h.seuils.indexOf(90);
  const quand = p.jours > 1 ? `le ${mot(h.dates[i], { day: 'numeric', month: 'long' })}` : '';
  const compteurs = h.seuils.map((x, k) => ({ nom: `${x} km/h`, valeur: `${total(s, k).toLocaleString('fr-FR')} h` }));
  const r = rangs(tous, (x) => Math.round(x.v));
  const vus = tous.slice(0, o.n);
  const fort = h.seuils.map((x, k) => ({ x, n: total(s, k) })).filter((x) => x.n > 0).slice(-3);
  const base = {
    ...BASE, sujet: 'tramontane' as const, vent, mesure: 'raf' as const, vedette: enStation(s, { raf: v }), titre, mesurees: tous.length,
    heros: { nom: s.nom, valeur: kmh, droite: [quand, s.secteur].filter(Boolean) },
    texte: composer([`💨 ${titre}`, `📅 ${maj(p.texte)}`, '', ...(o.vue === 'heures' ? [] : vus.slice(1, 5).map((x, j) => `${r[j + 1]}. ${x.s.nom} : ${ecrire66('raf', x.v)}`)), fort.length > 0 && '', fort.length > 0 && `⏱️ ${maj(aLieu(s.nom))}, rafales au-dessus de :`, ...fort.map((x) => `${x.x} km/h pendant ${pluriel(x.n, 'heure')}`), '', 'Ça souffle comment chez vous ? 👇', '', `${TAGS} ${vent === 'tramontane' ? '#Tramontane' : '#Vent'}`]),
    texteCa: composer([`💨 ${titreCa}`, `📅 ${maj(p.texteCa)}`, '', ...(o.vue === 'heures' ? [] : vus.slice(1, 5).map((x, j) => `${r[j + 1]}. ${x.s.ca}: ${ecrire66('raf', x.v)}`)), '', 'Com bufa a casa vostra? 👇', '', `${TAGS} ${vent === 'tramontane' ? '#Tramuntana' : '#Vent'}`]),
  };
  if (o.vue === 'heures') {
    // Heures d'une journée : heure de Paris, de la première heure du premier jour à la dernière du dernier.
    const t0 = Date.parse(h.heure0);
    const jourDe = (t: number) => new Date(t - 1800_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    const points = (s.h ?? []).map((x, j) => ({ t: t0 + j * 3600_000, v: x?.[0] ?? null })).filter((x) => { const d = jourDe(x.t); return d >= h.dates[p.i0] && d <= h.dates[p.i1]; });
    if (points.filter((x) => x.v != null).length < 12) return null;
    return { ...base, sous: `${s.nom}, heure par heure · ${p.texte}`, courbe: { points, seuils: h.seuils }, compteurs };
  }
  return { ...base, sous: `Rafales maximales · ${p.texte}`,
    lignes: vus.slice(1).map((x, j) => ({ rang: r[j + 1], nom: x.s.nom, info: [p.jours > 1 && court(h.dates[x.i]), total(x.s, k90) > 0 && `${total(x.s, k90)} h à 90 km/h ou plus`].filter(Boolean).join(' · '), valeur: ecrire66('raf', x.v), part: x.v / tous[0].v, ton: 'raf' as const })) };
}

/* ---------- Championnat ---------- */
export type Categorie = 'general' | 'chaleur' | 'froid' | 'vent' | 'pluie';
export const CATEGORIES: { id: Categorie; nom: string; ca: string }[] = [{ id: 'chaleur', nom: 'Chaleur', ca: 'la calor' }, { id: 'froid', nom: 'Froid', ca: 'el fred' }, { id: 'vent', nom: 'Vent', ca: 'el vent' }, { id: 'pluie', nom: 'Pluie', ca: 'la pluja' }, { id: 'general', nom: 'Général', ca: '' }];
const EPREUVES: { cat: Categorie; c: 'tx' | 'tn' | 'raf' | 'rr'; sens: 1 | -1 }[] = [{ cat: 'chaleur', c: 'tx', sens: -1 }, { cat: 'froid', c: 'tn', sens: 1 }, { cat: 'vent', c: 'raf', sens: -1 }, { cat: 'pluie', c: 'rr', sens: -1 }];
export interface Classe { s: StationH; points: number; par: Partial<Record<Categorie, number>> }
/** Un point par première place du jour, ex æquo compris. Un jour ne compte que si presque toutes les stations de l'épreuve ont mesuré. */
export function championnat(l: StationH[], p: Periode, cat: Categorie): { classes: Classe[]; journees: number } {
  const pts = new Map<string, Classe>();
  let journees = 0;
  for (const e of EPREUVES) {
    if (cat !== 'general' && cat !== e.cat) continue;
    const engagees = l.filter((s) => mesures(s, e.c, p) >= p.jours / 2);
    for (let i = p.i0; i <= p.i1; i++) {
      const jour = engagees.flatMap((s) => { const v = s[e.c][i]; return v == null ? [] : [{ s, v: e.c === 'raf' ? Math.round(v) : v }]; });
      if (jour.length < 2 || jour.length < engagees.length * 0.8) continue;
      const m = jour.reduce((a, b) => (e.sens * (b.v - a.v) < 0 ? b : a)).v;
      journees++;
      if (e.c === 'rr' && m <= 0) continue;
      for (const { s } of jour.filter((x) => x.v === m)) { const c = pts.get(s.id) ?? { s, points: 0, par: {} }; c.points++; c.par[e.cat] = (c.par[e.cat] ?? 0) + 1; pts.set(s.id, c); }
    }
  }
  return { classes: [...pts.values()].sort((a, b) => b.points - a.points || a.s.nom.localeCompare(b.s.nom, 'fr')), journees };
}
export function ficheChampionnat(l: StationH[], p: Periode, cat: Categorie, n: number): Fiche66 | null {
  const { classes, journees } = championnat(l, p, cat);
  if (!classes.length) return null;
  const def = CATEGORIES.find((c) => c.id === cat)!;
  const r = rangs(classes, (x) => x.points);
  const tete = classes.filter((_, i) => r[i] === 1);
  const [un1] = tete;
  const epreuve = cat === 'general' ? 'Championnat du 66' : `Championnat ${{ chaleur: 'de la chaleur', froid: 'du froid', vent: 'du vent', pluie: 'de la pluie' }[cat]}`;
  const pt = pluriel(un1.points, 'point');
  const titre = `${epreuve} : ${ensemble66(tete.slice(0, 3).map((x) => x.s.nom), 'et')} en tête avec ${pt}`;
  const titreCa = `Campionat del 66${cat === 'general' ? '' : `, ${def.ca}`}: ${ensemble66(tete.slice(0, 3).map((x) => x.s.ca), 'i')} al capdavant amb ${un1.points} ${un1.points > 1 ? 'punts' : 'punt'}`;
  const vus = classes.slice(0, n);
  const icone = { chaleur: '☀️', froid: '❄️', vent: '💨', pluie: '🌧️', general: '🏆' };
  const detail = (x: Classe) => (cat === 'general' ? EPREUVES.filter((e) => x.par[e.cat]).map((e) => `${e.cat} ${x.par[e.cat]}`).join(', ') : x.s.secteur);
  return { ...BASE, sujet: 'championnat', titre, sous: `1 point par première place du jour · ${p.texte}`, vedette: enStation(un1.s), mesurees: l.length,
    heros: { nom: un1.s.nom, valeur: pt, droite: [cat === 'general' ? detail(un1) : `sur ${pluriel(journees, 'journée')}`, un1.s.secteur] },
    lignes: vus.slice(1).map((x, i) => ({ rang: r[i + 1], nom: x.s.nom, info: detail(x), valeur: pluriel(x.points, 'pt'), part: x.points / un1.points, ton: ({ chaleur: 'tx', froid: 'tn', vent: 'raf', pluie: 'rr', general: 'raf' } as const)[cat] })),
    texte: composer([`${icone[cat]} ${titre}`, `📅 ${maj(p.texte)}`, '', ...vus.map((x, i) => `${r[i]}. ${x.s.nom} : ${pluriel(x.points, 'point')}`), '', 'La règle : 1 point à chaque première place du jour.', '', 'Votre commune va-t-elle remonter ? 👇', '', `${TAGS} #Le66`]),
    texteCa: composer([`${icone[cat]} ${titreCa}`, `📅 ${maj(p.texteCa)}`, '', ...vus.map((x, i) => `${r[i]}. ${x.s.ca}: ${x.points} ${x.points > 1 ? 'punts' : 'punt'}`), '', 'La regla: 1 punt per cada primer lloc del dia.', '', 'Qui guanyarà? 👇', '', `${TAGS} #Le66`]) };
}

/* ---------- Records ---------- */
export type StatutRecord = 'confirme' | 'potentiel' | 'remarquable';
export const STATUTS: Record<StatutRecord, string> = { confirme: 'Confirmé', potentiel: 'À vérifier', remarquable: 'Remarquable' };
export interface Record66 { s: StationH; cle: CleRecord; v: number; date: string; statut: StatutRecord; absolu: boolean; avant: [number, string]; rang: number; depuis: number; annees: number }
const CLES: Record<CleRecord, { c: 'tx' | 'tn' | 'raf' | 'rr'; sens: 1 | -1; nom: string; ca: string; marge: number }> = {
  tx: { c: 'tx', sens: -1, nom: 'maximale', ca: 'màxima', marge: 5 }, tn: { c: 'tn', sens: 1, nom: 'minimale', ca: 'mínima', marge: 5 }, doux: { c: 'tn', sens: -1, nom: 'minimale la plus douce', ca: 'mínima més alta', marge: 5 },
  raf: { c: 'raf', sens: -1, nom: 'rafale', ca: 'ratxa', marge: 40 }, rr: { c: 'rr', sens: -1, nom: 'pluie en un jour', ca: 'pluja en un dia', marge: 150 },
};
/**
 * Valeurs qui dépassent, ou approchent, les plus fortes du même mois à la même station (au moins dix ans de mesures).
 * « Confirmé » seulement si Météo-France a contrôlé la valeur et qu'elle ne dépasse pas l'ancienne de façon suspecte ; sinon « à vérifier ».
 */
export function records66(h: Histo66, l: StationH[], p: Periode): Record66[] {
  const tous: Record66[] = [];
  for (const s of l) for (const cle of Object.keys(CLES) as CleRecord[]) {
    const { c, sens, marge } = CLES[cle];
    const r = s.records[cle];
    if (!r) continue;
    let garde: Record66 | null = null;
    for (let i = p.i0; i <= p.i1; i++) {
      const v = s[c][i];
      if (v == null || (c === 'rr' && v < 20)) continue;
      const date = h.dates[i];
      const mois = r.mois[Number(date.slice(5, 7)) - 1].filter((x) => x[1] < date);
      const abs = r.tous.filter((x) => x[1] < date);
      if (mois.length < 3) continue;
      const bat = sens * (v - mois[0][0]) < 0;
      const absolu = bat && !!abs.length && sens * (v - abs[0][0]) < 0;
      const rang = mois.filter((x) => sens * (x[0] - v) < 0).length + 1;
      if (!bat && rang > 3) continue;
      const avant = absolu ? abs[0] : mois[0];
      const statut: StatutRecord = !bat ? 'remarquable' : s.ok[c][i] === '1' && Math.abs(v - avant[0]) <= marge ? 'confirme' : 'potentiel';
      const x: Record66 = { s, cle, v, date, statut, absolu, avant, rang, depuis: r.depuis, annees: r.annees };
      // Une seule valeur par station et par grandeur : la plus forte.
      if (!garde || sens * (v - garde.v) < 0) garde = x;
    }
    if (garde) tous.push(garde);
  }
  const poids: Record<StatutRecord, number> = { confirme: 0, potentiel: 0, remarquable: 1 };
  return tous.sort((a, b) => poids[a.statut] - poids[b.statut] || Number(b.absolu) - Number(a.absolu) || a.rang - b.rang || b.annees - a.annees || a.s.nom.localeCompare(b.s.nom, 'fr'));
}
export const ecrireRecord = (r: Pick<Record66, 'cle'>, v: number) => ecrire66(({ tx: 'tx', tn: 'tn', doux: 'tn', raf: 'raf', rr: 'rr' } as Record<CleRecord, Mesure66>)[r.cle], v);
export const nomRecord = (r: Record66) => CLES[r.cle].nom;
const moisDe = (d: string) => mot(d, { month: 'long' });
const deMois = (d: string) => (/^[ao]/.test(moisDe(d)) ? `d’${moisDe(d)}` : `de ${moisDe(d)}`);
export function ficheRecords(h: Histo66, l: StationH[], p: Periode, n: number, remarquables: boolean): Fiche66 | null {
  const tous = records66(h, l, p).filter((r) => remarquables || r.statut !== 'remarquable');
  if (!tous.length) return null;
  const battus = tous.filter((r) => r.statut !== 'remarquable');
  const [r] = tous;
  const v = ecrireRecord(r, r.v);
  const quoi = r.absolu ? 'de la station, tous mois confondus' : deMois(r.date);
  const titre = r.statut === 'confirme' ? `Record ${r.absolu ? 'absolu' : deMois(r.date)} battu ${aLieu(r.s.nom)} : ${v}` : r.statut === 'potentiel' ? `Record possible ${aLieu(r.s.nom)} : ${v}, à vérifier` : `Valeur remarquable ${aLieu(r.s.nom)} : ${v}`;
  const titreCa = r.statut === 'confirme' ? `Rècord batut ${aLloc(r.s.ca)}: ${v}` : r.statut === 'potentiel' ? `Possible rècord ${aLloc(r.s.ca)}: ${v}, per verificar` : `Valor destacat ${aLloc(r.s.ca)}: ${v}`;
  const phrase = (x: Record66) => (x.statut === 'remarquable' ? `${x.rang}${x.rang > 1 ? 'e' : 're'} valeur ${deMois(x.date)}` : `avant : ${ecrireRecord(x, x.avant[0])} en ${x.avant[1].slice(0, 4)}`);
  const vus = tous.slice(0, n);
  return { ...BASE, sujet: 'records', titre, vedette: enStation(r.s), mesurees: l.length, provisoire: battus.some((x) => x.statut === 'potentiel'),
    sous: `${battus.length ? `${pluriel(battus.length, 'record')} de station, battu${battus.length > 1 ? 's' : ''} ou possible${battus.length > 1 ? 's' : ''}` : 'Aucun record battu'} · ${p.texte}`,
    heros: { nom: r.s.nom, valeur: v, droite: [phrase(r), `${maj(nomRecord(r))}, le ${mot(r.date, { day: 'numeric', month: 'long' })}`] },
    lignes: vus.slice(1).map((x) => ({ nom: x.s.nom, info: `${nomRecord(x)} · ${phrase(x)}`, valeur: ecrireRecord(x, x.v), marque: STATUTS[x.statut], ton: ({ tx: 'tx', tn: 'tn', doux: 'tx', raf: 'raf', rr: 'rr' } as const)[x.cle] })),
    seule: vus.length === 1 ? [`Mesures depuis ${r.depuis} (${r.annees} années)`, r.statut === 'confirme' ? 'Valeur contrôlée par Météo-France' : r.statut === 'potentiel' ? 'Valeur pas encore contrôlée par Météo-France' : `Record ${deMois(r.date)} : ${ecrireRecord(r, r.avant[0])} en ${r.avant[1].slice(0, 4)}`] : undefined,
    texte: composer([`📊 ${titre}`, `📅 ${maj(jour66(r.date))}`, '', r.statut !== 'remarquable' && `Le précédent record ${quoi} : ${ecrireRecord(r, r.avant[0])}, le ${mot(r.avant[1], { day: 'numeric', month: 'long', year: 'numeric' })}. Mesures depuis ${r.depuis}.`, r.statut === 'potentiel' && 'Météo-France n’a pas encore contrôlé cette valeur : à confirmer.', vus.length > 1 && '', vus.length > 1 && 'Aussi :', ...vus.slice(1).map((x) => `${x.s.nom} : ${ecrireRecord(x, x.v)}, ${nomRecord(x)} (${STATUTS[x.statut].toLowerCase()}, ${phrase(x)})`), '', 'Vous vous souvenez du précédent ? 👇', '', `${TAGS} #Record`]),
    texteCa: composer([`📊 ${titreCa}`, `📅 ${maj(jourCa(r.date))}`, '', r.statut !== 'remarquable' && `Rècord anterior: ${ecrireRecord(r, r.avant[0])} l’any ${r.avant[1].slice(0, 4)}.`, r.statut === 'potentiel' && 'Dada encara per confirmar.', '', 'Ho recordeu? 👇', '', `${TAGS} #Rècord`]) };
}

/* ---------- Bilans ---------- */
export function ficheBilan(h: Histo66, l: StationH[], p: Periode): Fiche66 | null {
  const [chaud] = pics(l, 'tx', p, -1);
  const [froid] = pics(l, 'tn', p, 1);
  if (!chaud || !froid) return null;
  const [raf] = pics(l, 'raf', p, -1);
  const le = (i: number) => mot(h.dates[i], { weekday: p.jours <= 7 ? 'long' : undefined, day: 'numeric', month: 'long' });
  const somme = (s: StationH) => { let t = 0; for (let i = p.i0; i <= p.i1; i++) t += s.rr[i] ?? 0; return un(t); };
  const pluies = l.filter((s) => assez(s, 'rr', p)).map((s) => ({ s, v: somme(s) })).sort((a, b) => b.v - a.v);
  const gels = l.filter((s) => assez(s, 'tn', p)).map((s) => { let n = 0; for (let i = p.i0; i <= p.i1; i++) if (s.tn[i] != null && s.tn[i]! <= 0) n++; return { s, v: n }; }).sort((a, b) => b.v - a.v);
  let ampli: Pic | null = null;
  for (const s of l) for (let i = p.i0; i <= p.i1; i++) { const [x, n] = [s.tx[i], s.tn[i]]; if (x != null && n != null && x - n > (ampli?.v ?? 0)) ampli = { s, v: un(x - n), i }; }
  type C = NonNullable<Fiche66['cases']>[number] & { ca: string; e: string };
  const cases: C[] = [
    { e: '🌡️', titre: 'Le plus chaud', ca: 'El més calorós', ton: 'chaud', lieu: chaud.s.nom, valeur: degres(chaud.v), detail: le(chaud.i) },
    { e: '❄️', titre: 'Le plus froid', ca: 'El més fred', ton: 'froid', lieu: froid.s.nom, valeur: degres(froid.v), detail: le(froid.i) },
  ];
  if (raf) cases.push({ e: '💨', titre: 'La plus forte rafale', ca: 'La ratxa més forta', ton: 'vent', lieu: raf.s.nom, valeur: ecrire66('raf', raf.v), detail: le(raf.i) });
  if (pluies.length) cases.push(pluies[0].v > 0 ? { e: '🌧️', titre: 'Le plus de pluie', ca: 'On més ha plogut', ton: 'pluie', lieu: pluies[0].s.nom, valeur: ecrire66('rr', pluies[0].v), detail: `total sur ${pluriel(p.jours, 'jour')}` } : { e: '🌧️', titre: 'La pluie', ca: 'La pluja', ton: 'pluie', lieu: 'Toutes les stations à sec', valeur: '0 mm', detail: `sur ${pluriel(p.jours, 'jour')}` });
  if (gels.length && gels[0].v) { const ex = gels.filter((x) => x.v === gels[0].v); cases.push({ e: '🧊', titre: 'Le plus de gelées', ca: 'Més dies de gelada', ton: 'froid', lieu: ex.length > 2 ? `${ex[0].s.nom} et ${ex.length - 1} autres` : ensemble66(ex.map((x) => x.s.nom), 'et'), valeur: pluriel(gels[0].v, 'jour'), detail: `sur ${p.jours}` }); }
  if (ampli) cases.push({ e: '🎢', titre: 'Plus grand écart en un jour', ca: 'La diferència més gran en un dia', ton: 'chaud', lieu: ampli.s.nom, valeur: degres(ampli.v), detail: le(ampli.i) });
  // Avec cinq cases, la dernière prendrait toute la largeur : on garde un nombre pair.
  if (cases.length === 5) cases.pop();
  const nom = p.id === 'annee' || p.id === 'anneepassee' ? `Bilan ${h.dates[p.i0].slice(0, 4)}` : p.id === 'mois' || p.id === 'moispasse' ? `Bilan ${deMois(h.dates[p.i0])}` : p.id === 'semaine' || p.id === '7j' ? 'Bilan de la semaine' : 'Bilan des 30 jours';
  const titre = `${nom} : de ${degres(froid.v)} à ${degres(chaud.v)} dans le 66`;
  return { ...BASE, sujet: 'bilan', titre, sous: `Les extrêmes du 66 · ${p.texte}`, vedette: enStation(chaud.s, { tx: chaud.v }), mesurees: l.length, heros: { nom: chaud.s.nom, valeur: degres(chaud.v), droite: [`le ${mot(h.dates[chaud.i], { day: 'numeric', month: 'long' })}`, chaud.s.secteur] }, cases,
    texte: composer([`🗓️ ${titre}`, `📅 ${maj(p.texte)}`, '', ...cases.map((c) => `${c.e} ${c.titre} : ${c.lieu}, ${c.valeur}${/^\D/.test(c.detail) || /^sur|^total/.test(c.detail) ? ` (${c.detail})` : ` le ${c.detail}`}`), '', 'Quel moment vous a marqué ? 👇', '', `${TAGS} #Bilan`]),
    texteCa: composer([`🗓️ Balanç del 66: de ${degres(froid.v)} a ${degres(chaud.v)}`, `📅 ${maj(p.texteCa)}`, '', ...cases.map((c) => `${c.e} ${c.ca}: ${l.find((s) => s.nom === c.lieu)?.ca ?? c.lieu.replace(/ et (\d+) autres/, ' i $1 més').replace('Toutes les stations à sec', 'cap estació')}, ${c.valeur.replace(/ jours?$/, (x) => (x.endsWith('s') ? ' dies' : ' dia'))}`), '', 'Quin moment us ha marcat? 👇', '', `${TAGS} #Balanç`]) };
}

/* ---------- Duel catalan ---------- */
export type MesureDuel = 'tx' | 'tn' | 'raf' | 'rr';
export const EPREUVES_DUEL: { id: MesureDuel; nom: string; question: string; questionCa: string }[] = [
  { id: 'tx', nom: 'Le plus chaud', question: 'qui aura le plus chaud', questionCa: 'on farà més calor' }, { id: 'tn', nom: 'Le plus froid', question: 'qui aura le plus froid', questionCa: 'on farà més fred' },
  { id: 'raf', nom: 'Le plus venté', question: 'où le vent soufflera-t-il le plus fort', questionCa: 'on bufarà més fort el vent' }, { id: 'rr', nom: 'Le plus arrosé', question: 'où pleuvra-t-il le plus', questionCa: 'on plourà més' },
];
export interface ScoreDuel { va: number; vb: number; jours: number; debut: string; fin: string; bande: ('a' | 'b' | '=' | '')[]; /** Meilleure valeur de chacune et sa date. */ ra: { v: number; jour: string } | null; rb: { v: number; jour: string } | null }
/** Qui a gagné chaque jour des trente derniers jours ; un jour sans les deux relevés ne compte pas. */
export function scoreDuel(h: Histo66, a: StationH, b: StationH, m: MesureDuel): ScoreDuel | null {
  const p = periode(h, '30j');
  if (!p) return null;
  const r: ScoreDuel = { va: 0, vb: 0, jours: 0, debut: h.dates[p.i0], fin: h.dates[p.i1], bande: [], ra: null, rb: null };
  const mieux = (x: number, y: number) => (m === 'tn' ? x < y : x > y);
  for (let i = p.i0; i <= p.i1; i++) {
    const [x, y] = [a[m][i], b[m][i]];
    if (x != null && (!r.ra || mieux(x, r.ra.v))) r.ra = { v: x, jour: h.dates[i] };
    if (y != null && (!r.rb || mieux(y, r.rb.v))) r.rb = { v: y, jour: h.dates[i] };
    if (x == null || y == null) { r.bande.push(''); continue; }
    r.jours++;
    r.bande.push(x === y ? '=' : mieux(x, y) ? 'a' : 'b');
    if (mieux(x, y)) r.va++;
    else if (x !== y) r.vb++;
  }
  return r;
}
const MIEUX: Record<MesureDuel, string> = { tx: 'Au plus chaud', tn: 'Au plus froid', raf: 'Au plus fort', rr: 'Au plus arrosé' };

export function ficheDuel(d: Journee66, ida: string, idb: string, m: MesureDuel, moment: 'matin' | 'soir', h: Histo66 | null = null): Fiche66 | null {
  const a = d.stations.find((s) => s.id === ida);
  const b = d.stations.find((s) => s.id === idb);
  if (!a || !b || a === b) return null;
  const e = EPREUVES_DUEL.find((x) => x.id === m)!;
  const lire = (s: Station66, x: MesureDuel) => s[x];
  const gagne = (x: MesureDuel): 'a' | 'b' | '=' | '' => { const [u, v] = [lire(a, x), lire(b, x)]; return u == null || v == null ? '' : u === v ? '=' : (x === 'tn' ? u < v : u > v) ? 'a' : 'b'; };
  const texteV = (s: Station66, x: MesureDuel) => { const v = lire(s, x); return v == null ? 'pas mesuré' : ecrire66(x, v); };
  const jourFr = maj(jour66(d.jour));
  const base = { ...BASE, sujet: 'duel' as const, vedette: null, mesurees: 2 };
  if (moment === 'matin') {
    const titre = `Duel catalan : ${a.nom} contre ${b.nom}, ${e.question} ?`;
    // La minimale du jour est déjà faite : le duel du froid porte sur la nuit qui vient.
    const nuit = m === 'tn';
    const jour = nuit ? ajouterJours(d.jour, 1) : d.jour;
    const quand = maj(jour66(jour));
    const [ha, hb] = [ida, idb].map((id) => h?.stations.find((s) => s.id === id));
    const s = h && ha && hb ? scoreDuel(h, ha, hb, m) : null;
    // Trop peu de jours comparables, ou que des égalités : pas de score.
    const score = s && s.jours >= 20 && s.va + s.vb >= 3 ? s : null;
    const cote = (x: Station66, v: number, r: ScoreDuel['ra']) => (score
      ? { nom: x.nom, valeur: `${v}`, info: v > 1 ? 'jours gagnés' : 'jour gagné', bas: r ? `${MIEUX[m]} : ${ecrire66(m, r.v)} le ${mot(r.jour, { day: 'numeric', month: 'long' })}` : '' }
      : { nom: x.nom, valeur: '?', info: x.alt != null ? `${x.alt} m` : '' });
    const du = (iso: string) => mot(iso, { day: 'numeric', month: 'long' });
    const nuls = score ? score.jours - score.va - score.vb : 0;
    return { ...base, titre, sous: `${quand} · à vos pronostics !`,
      duel: { a: cote(a, score?.va ?? 0, score?.ra ?? null), b: cote(b, score?.vb ?? 0, score?.rb ?? null), gagnant: '', mot: e.nom.toLocaleUpperCase('fr-FR'), lignes: [], reponse: nuit ? 'Réponse au matin' : 'Réponse ce soir',
        bande: score ? { jours: score.bande, legende: `Qui gagne, jour par jour, du ${du(score.debut)} au ${du(score.fin)}${nuls ? ' (blanc : égalité)' : ''}` } : undefined },
      texte: composer([`⚔️ ${titre}`, `📅 ${quand}`, '', score && `Sur ${pluriel(score.jours, 'jour')} comparés : ${a.nom} ${score.va}, ${b.nom} ${score.vb}${nuls ? `, ${pluriel(nuls, 'égalité')}` : ''}.`, score && '', `🔴 ${a.nom}`, `🟡 ${b.nom}`, '', `Votre pronostic, et à combien ? Réponse ${nuit ? 'au matin' : 'ce soir'} ! 👇`, '', `${TAGS} #DuelCatalan`]),
      texteCa: composer([`⚔️ Duel català: ${a.ca} contra ${b.ca}, ${e.questionCa}?`, `📅 ${maj(jourCa(jour))}`, '', score && `En ${score.jours} dies comparats: ${a.ca} ${score.va}, ${b.ca} ${score.vb}.`, score && '', `🔴 ${a.ca}`, `🟡 ${b.ca}`, '', `El vostre pronòstic, i amb quina xifra? Resposta ${nuit ? 'al matí' : 'aquest vespre'}! 👇`, '', `${TAGS} #DuelCatalà`]) };
  }
  const g = gagne(m);
  const [va, vb] = [texteV(a, m), texteV(b, m)];
  const [w, p] = g === 'b' ? [b, a] : [a, b];
  const titre = g === '' ? `Duel catalan : pas de vainqueur, il manque un relevé` : g === '=' ? `Duel catalan : ${a.nom} et ${b.nom} à égalité, ${va}` : `Duel catalan : ${w.nom} bat ${p.nom}, ${texteV(w, m)} contre ${texteV(p, m)}`;
  const titreCa = g === '' ? 'Duel català: sense guanyador, falta una dada' : g === '=' ? `Duel català: ${a.ca} i ${b.ca}, empat a ${va}` : `Duel català: ${w.ca} guanya ${p.ca}, ${texteV(w, m)} contra ${texteV(p, m)}`;
  const provisoire = !d.complete;
  const lignes = EPREUVES_DUEL.map((x) => ({ nom: x.nom, a: texteV(a, x.id), b: texteV(b, x.id), gagnant: gagne(x.id) }));
  return { ...base, titre, sous: `${e.nom} · ${jourFr}`, provisoire, pastille: provisoire ? 'PROVISOIRE' : BASE.pastille,
    duel: { a: { nom: a.nom, valeur: va, info: a.alt != null ? `${a.alt} m` : '' }, b: { nom: b.nom, valeur: vb, info: b.alt != null ? `${b.alt} m` : '' }, gagnant: g, mot: e.nom.toLocaleUpperCase('fr-FR'), lignes },
    texte: composer([`⚔️ ${titre}`, `📅 ${jourFr}`, '', ...lignes.map((x) => `${x.nom} : ${a.nom} ${x.a}, ${b.nom} ${x.b}`), provisoire && '', provisoire && 'Relevés provisoires : la journée n’est pas finie.', '', 'Vous aviez vu juste ? 👇', '', `${TAGS} #DuelCatalan`]),
    texteCa: composer([`⚔️ ${titreCa}`, `📅 ${maj(jourCa(d.jour))}`, provisoire && '', provisoire && 'Dades provisionals: el dia encara no s’ha acabat.', '', 'Ho havíeu encertat? 👇', '', `${TAGS} #DuelCatalà`]) };
}
