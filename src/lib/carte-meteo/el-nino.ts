import { typographieFr } from './affiche-textes';
import type { CaseClimat, CasesClimat } from './fiche-climat';

/**
 * El Niño : écart de température de la mer dans le Pacifique (NOAA Coral Reef Watch, satellites), indice Niño 3.4 de la semaine (NOAA CPC),
 * indice RONI depuis 1950 et prévision officielle de la NOAA (El Niño, neutre ou La Niña, saison par saison). Tout vient de ces fichiers ;
 * rien n'est inventé.
 */

export interface CarteSst {
  /** Jour de la carte (AAAA-MM-JJ). */
  date: string;
  nord: number;
  ouest: number;
  pas: number;
  nLat: number;
  nLon: number;
  /** Écart à la normale en dixièmes de °C, ligne 0 au nord, longitudes de 0 à 360 ; null sur les terres. */
  v: (number | null)[];
}
export interface SemaineNino { date: string; nino12: number; nino3: number; nino34: number; nino4: number }
export interface SaisonRoni { saison: string; annee: number; v: number }
export interface ProbaSaison { saison: string; /** Mois du milieu de la saison (AAAA-MM). */ milieu: string; nina: number; neutre: number; nino: number }
export interface DonneesElNino {
  carte: CarteSst | null;
  semaines: SemaineNino[];
  roni: SaisonRoni[];
  probas: ProbaSaison[];
  /** Mois de la prévision (AAAA-MM). */
  emise: string | null;
}
export type VueElNino = 'carte' | 'prevision' | 'histoire' | 'hivers' | 'episodes' | 'cartes';

const SAISONS = ['DJF', 'JFM', 'FMA', 'MAM', 'AMJ', 'MJJ', 'JJA', 'JAS', 'ASO', 'SON', 'OND', 'NDJ'];
const MOIS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_EN: Record<string, number> = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };

// ——— Lecture des fichiers de la NOAA ———

/** RONI.ascii.txt (ou oni.ascii.txt : dernière colonne) : « DJF 1950 -1.19 ». */
export function lireRoni(texte: string): SaisonRoni[] {
  const sortie: SaisonRoni[] = [];
  for (const l of texte.split('\n')) {
    const m = l.trim().match(/^([A-Z]{3})\s+(\d{4})\s+(?:[-\d.]+\s+)?(-?\d+\.\d+)$/);
    if (m && SAISONS.includes(m[1])) sortie.push({ saison: m[1], annee: Number(m[2]), v: Number(m[3]) });
  }
  return sortie;
}

/** wksst9120.for : « 23DEC2026     28.4 5.2     30.1 4.9     30.2 3.6     29.7 1.4 » (les écarts négatifs collés : « 20.6-0.1 »). */
export function lireSemaines(texte: string): SemaineNino[] {
  const sortie: SemaineNino[] = [];
  const re = /^\s*(\d{2})([A-Z]{3})(\d{4})\s+\d+\.\d\s*(-?\d+\.\d)\s+\d+\.\d\s*(-?\d+\.\d)\s+\d+\.\d\s*(-?\d+\.\d)\s+\d+\.\d\s*(-?\d+\.\d)\s*$/;
  for (const l of texte.split('\n')) {
    const m = l.match(re);
    if (!m || MOIS_EN[m[2]] == null) continue;
    sortie.push({ date: `${m[3]}-${String(MOIS_EN[m[2]] + 1).padStart(2, '0')}-${m[1]}`, nino12: Number(m[4]), nino3: Number(m[5]), nino34: Number(m[6]), nino4: Number(m[7]) });
  }
  return sortie;
}

/** Page « ENSO Probabilities » du CPC : « NDJ Nov Dec Jan 0 0 100 … » et « Issued December 2026 ». */
export function lireProbas(html: string): { probas: ProbaSaison[]; emise: string | null } {
  const texte = html.replace(/<[^>]*>/g, ' ').replace(/&[a-z]+;/gi, ' ').replace(/\s+/g, ' ');
  const em = texte.match(/Issued\s+([A-Z][a-z]+)\s+(\d{4})/);
  const moisEmis = em ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].indexOf(em[1]) : -1;
  const emise = em && moisEmis >= 0 ? `${em[2]}-${String(moisEmis + 1).padStart(2, '0')}` : null;
  const lignes = [...texte.matchAll(/\b([A-Z]{3}) [A-Z][a-z]{2} [A-Z][a-z]{2} [A-Z][a-z]{2} (\d{1,3}) (\d{1,3}) (\d{1,3})\b/g)].filter((m) => SAISONS.includes(m[1]));
  if (!lignes.length || !emise) return { probas: [], emise };
  // Mois du milieu de la première saison : au plus près du mois de la prévision.
  const [ae, me] = emise.split('-').map(Number);
  const emisIdx = ae * 12 + me - 1;
  const p0 = SAISONS.indexOf(lignes[0][1]);
  let milieu = Math.floor(emisIdx / 12) * 12 + p0;
  while (milieu < emisIdx - 2) milieu += 12;
  while (milieu > emisIdx + 9) milieu -= 12;
  // Chaque saison prend le mois qui lui correspond après la précédente (même si une ligne manque).
  let k = milieu - 1;
  const probas = lignes.map((m) => {
    k++;
    while (k % 12 !== SAISONS.indexOf(m[1])) k++;
    return { saison: m[1], milieu: `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`, nina: Number(m[2]), neutre: Number(m[3]), nino: Number(m[4]) };
  });
  return { probas, emise };
}

/** Réponse ERDDAP (tableau JSON) d'un ou plusieurs morceaux ; longitudes ramenées de 0 à 360. */
export function lireErddap(morceaux: unknown[], pas = 0.5): CarteSst | null {
  const lignes: [string, number, number, number | null][] = [];
  for (const m of morceaux) {
    const rows = (m as { table?: { rows?: unknown[] } })?.table?.rows;
    if (Array.isArray(rows)) for (const r of rows) if (Array.isArray(r) && r.length >= 4) lignes.push([String(r[0]), Number(r[1]), Number(r[2]), r[3] == null ? null : Number(r[3])]);
  }
  if (lignes.length < 100) return null;
  const lon360 = (x: number) => (x < 0 ? x + 360 : x);
  const lats = lignes.map((l) => l[1]);
  const lons = lignes.map((l) => lon360(l[2]));
  const nord = Math.max(...lats);
  const sud = Math.min(...lats);
  const ouest = Math.min(...lons);
  const est = Math.max(...lons);
  const nLat = Math.round((nord - sud) / pas) + 1;
  const nLon = Math.round((est - ouest) / pas) + 1;
  const v: (number | null)[] = new Array(nLat * nLon).fill(null);
  for (const [, lat, lon, a] of lignes) {
    const i = Math.round((nord - lat) / pas);
    const j = Math.round((lon360(lon) - ouest) / pas);
    if (i >= 0 && i < nLat && j >= 0 && j < nLon && a != null && Number.isFinite(a) && Math.abs(a) < 15) v[i * nLon + j] = Math.round(a * 10);
  }
  return { date: lignes[0][0].slice(0, 10), nord, ouest, pas, nLat, nLon, v };
}

// ——— Ce qu'on en dit ———

/** Signe et virgule : « +3,6°C », « −0,4°C ». */
export const ecart = (v: number, dec = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(dec).replace('.', ',')}°C`;
export const moisSaison = (milieu: number) => `${MOIS[(milieu + 11) % 12]}–${MOIS[(milieu + 1) % 12]}`;
/** « sept.–nov. 2026 » pour la saison SON 2026 du RONI. */
export function nomSaisonRoni(s: Pick<SaisonRoni, 'saison' | 'annee'>): string {
  const p = SAISONS.indexOf(s.saison);
  // Année de la fin de saison (DJF 1998 : déc. 1997 à févr. 1998 ; NDJ 1997 : nov. 1997 à janv. 1998).
  return `${moisSaison(p)} ${p === 11 ? `${s.annee}-${String((s.annee + 1) % 100).padStart(2, '0')}` : s.annee}`;
}
/** « nov.–janv. » et « 2026-27 » (saison à cheval sur deux années) ou « 2027 ». */
export const nomSaisonProba = (p: ProbaSaison) => {
  const [a, m] = p.milieu.split('-').map(Number);
  const annee = m === 12 ? `${a}-${String((a + 1) % 100).padStart(2, '0')}` : m === 1 ? `${a - 1}-${String(a % 100).padStart(2, '0')}` : String(a);
  return { mois: moisSaison(m - 1), annee };
};
const dateLongue = (iso: string) => {
  const [a, m, j] = iso.split('-').map(Number);
  return `${j === 1 ? '1er' : j} ${MOIS_LONGS[m - 1]} ${a}`;
};

export type Phase = 'El Niño' | 'La Niña' | 'neutre';
export function phase(v: number): { phase: Phase; force: string } {
  const a = Math.abs(v);
  const force = a >= 2 ? 'très fort' : a >= 1.5 ? 'fort' : a >= 1 ? 'modéré' : 'faible';
  if (v >= 0.5) return { phase: 'El Niño', force };
  if (v <= -0.5) return { phase: 'La Niña', force: force === 'très fort' ? 'très forte' : force === 'fort' ? 'forte' : force === 'modéré' ? 'modérée' : 'faible' };
  return { phase: 'neutre', force: '' };
}
const nomPhase = (v: number) => {
  const p = phase(v);
  return p.phase === 'neutre' ? 'Pacifique neutre' : `${p.phase} ${p.force}`;
};

/** Épisodes depuis 1950 : au moins cinq saisons de suite à +0,5 (El Niño) ou −0,5 (La Niña), avec leur pic. */
export interface Episode { type: 'El Niño' | 'La Niña'; debut: number; fin: number; pic: number; iPic: number; enCours: boolean }
export function episodes(roni: SaisonRoni[]): Episode[] {
  const sortie: Episode[] = [];
  for (const type of ['El Niño', 'La Niña'] as const) {
    const dedans = (v: number) => (type === 'El Niño' ? v >= 0.5 : v <= -0.5);
    let i = 0;
    while (i < roni.length) {
      if (!dedans(roni[i].v)) {
        i++;
        continue;
      }
      let j = i;
      while (j + 1 < roni.length && dedans(roni[j + 1].v)) j++;
      const enCours = j === roni.length - 1;
      if (j - i + 1 >= 5 || enCours) {
        let iPic = i;
        for (let k = i; k <= j; k++) if (type === 'El Niño' ? roni[k].v > roni[iPic].v : roni[k].v < roni[iPic].v) iPic = k;
        sortie.push({ type, debut: i, fin: j, pic: roni[iPic].v, iPic, enCours });
      }
      i = j + 1;
    }
  }
  return sortie.sort((a, b) => a.debut - b.debut);
}
/** « 1997-1998 » : années couvertes par l'épisode (de la première à la dernière saison). */
export function anneesEpisode(e: Episode, roni: SaisonRoni[]): string {
  const an = (k: number) => {
    const s = roni[k];
    const p = SAISONS.indexOf(s.saison);
    return p === 0 ? s.annee - 1 : s.annee;
  };
  const finAn = (k: number) => roni[k].annee + (SAISONS.indexOf(roni[k].saison) === 11 ? 1 : 0);
  const [a, b] = [an(e.debut), e.enCours ? null : finAn(e.fin)];
  return b == null ? `depuis ${a}` : a === b ? String(a) : `${a}-${b}`;
}
/** Rang du pic de l'épisode parmi les El Niño (1 = le plus fort). */
export const rangElNino = (e: Episode, tous: Episode[]) => tous.filter((x) => x.type === 'El Niño' && x.pic > e.pic).length + 1;

export interface BilanElNino {
  semaine: SemaineNino | null;
  roni: SaisonRoni | null;
  actuel: Episode | null;
  rang: number | null;
  prochaine: ProbaSaison | null;
  /** Dernière saison où El Niño (ou La Niña) garde au moins 50 % ; null si aucune. */
  jusqua: ProbaSaison | null;
  maxCarte: { v: number; lat: number; lon: number } | null;
}
export function bilanElNino(d: DonneesElNino): BilanElNino {
  const semaine = d.semaines.at(-1) ?? null;
  const roni = d.roni.at(-1) ?? null;
  const eps = episodes(d.roni);
  const actuel = eps.find((e) => e.enCours) ?? null;
  const rang = actuel?.type === 'El Niño' ? rangElNino(actuel, eps) : null;
  const prochaine = d.probas[0] ?? null;
  const cle: 'nino' | 'nina' | null = actuel?.type === 'El Niño' ? 'nino' : actuel?.type === 'La Niña' ? 'nina' : prochaine && prochaine.nino >= 50 ? 'nino' : prochaine && prochaine.nina >= 50 ? 'nina' : null;
  let jusqua: ProbaSaison | null = null;
  if (cle) for (const p of d.probas) {
    if (p[cle] >= 50) jusqua = p;
    else break;
  }
  let maxCarte: BilanElNino['maxCarte'] = null;
  const c = d.carte;
  if (c) {
    // Le plus chaud près de l'équateur (10°S à 10°N), là où joue El Niño.
    for (let i = 0; i < c.nLat; i++) {
      const lat = c.nord - i * c.pas;
      if (Math.abs(lat) > 10) continue;
      for (let j = 0; j < c.nLon; j++) {
        const v = c.v[i * c.nLon + j];
        if (v != null && (!maxCarte || v / 10 > maxCarte.v)) maxCarte = { v: v / 10, lat, lon: c.ouest + j * c.pas };
      }
    }
  }
  return { semaine, roni, actuel, rang, prochaine, jusqua, maxCarte };
}

const ROMAINS = ['', 'plus fort', '2e plus fort', '3e plus fort', '4e plus fort', '5e plus fort'];
const rangTexte = (r: number) => (r <= 5 ? ROMAINS[r] : `${r}e plus fort`);

export function titreElNino(d: DonneesElNino, vue: VueElNino): string {
  const b = bilanElNino(d);
  const etat = b.roni ? nomPhase(b.roni.v) : 'El Niño';
  if (vue === 'carte') return typographieFr(b.roni && phase(b.roni.v).phase !== 'neutre' ? `${etat}\ndans le Pacifique` : 'Le Pacifique\nentre El Niño et La Niña');
  if (vue === 'prevision') return typographieFr(b.actuel ? `${b.actuel.type} :\njusqu’à quand ?` : 'El Niño ou La Niña\ndans les mois à venir ?');
  return typographieFr('El Niño et La Niña\ndepuis 1950');
}

export function sousElNino(d: DonneesElNino, vue: VueElNino): string {
  const b = bilanElNino(d);
  if (vue === 'carte') {
    const morceaux = [
      ...(b.semaine ? [`zone Niño 3.4 : ${ecart(b.semaine.nino34)} (semaine du ${dateLongue(b.semaine.date).replace(/ \d{4}$/, '')})`] : []),
      ...(b.semaine && b.semaine.nino12 >= 1 ? [`près du Pérou : ${ecart(b.semaine.nino12)}`] : []),
    ];
    const s = morceaux.join(' · ');
    return typographieFr(s ? `Écart à la normale de la température de la mer : ${s}` : 'Écart à la normale de la température de la mer');
  }
  if (vue === 'prevision') {
    if (b.jusqua && b.actuel) {
      const n = nomSaisonProba(b.jusqua);
      return typographieFr(`Prévision de la NOAA : ${b.actuel.type} probable (plus d’une chance sur deux) jusqu’en ${n.mois} ${n.annee}`);
    }
    return typographieFr('Prévision de la NOAA, saison par saison : chances d’El Niño, de La Niña ou d’un Pacifique neutre');
  }
  if (b.actuel && b.roni) {
    const r = b.rang != null && b.actuel.type === 'El Niño' ? ` : déjà le ${rangTexte(b.rang)} depuis 1950` : '';
    return typographieFr(`L’épisode en cours atteint ${ecart(b.actuel.pic, 2)} sur l’indice RONI${r}`);
  }
  return typographieFr('Indice RONI de la NOAA, saison par saison : au-dessus de +0,5°C, El Niño ; en dessous de −0,5°C, La Niña');
}

export function sourceElNino(d: DonneesElNino, vue: VueElNino): string {
  const morceaux =
    vue === 'carte'
      ? [`NOAA Coral Reef Watch (satellites${d.carte ? `, ${dateLongue(d.carte.date)}` : ''}) pour la carte`, 'NOAA CPC pour l’indice Niño 3.4 de la semaine']
      : vue === 'prevision'
        ? [`NOAA CPC, prévision officielle${d.emise ? ` de ${MOIS_LONGS[Number(d.emise.slice(5)) - 1]} ${d.emise.slice(0, 4)}` : ''}`]
        : ['NOAA CPC, indice RONI (écart de la zone Niño 3.4 au reste des tropiques, moyenne sur trois mois)'];
  return typographieFr(`Source : ${morceaux.join(' ; ')}. El Niño à partir de +0,5°C, La Niña à partir de −0,5°C.`);
}

export function casesElNino(d: DonneesElNino): CasesClimat {
  const b = bilanElNino(d);
  const ph = b.roni ? phase(b.roni.v) : null;
  const cases: CaseClimat[] = [
    ...(b.semaine ? [{ nom: 'Zone Niño 3.4', valeur: ecart(b.semaine.nino34), detail: `semaine du ${dateLongue(b.semaine.date).replace(/ \d{4}$/, '')}`, ton: b.semaine.nino34 >= 0 ? ('chaleur' as const) : ('gel' as const) }] : []),
    ...(b.roni ? [{ nom: 'Indice RONI', valeur: ecart(b.roni.v, 2), detail: nomSaisonRoni(b.roni), ton: b.roni.v >= 0 ? ('chaleur' as const) : ('gel' as const) }] : []),
    ...(ph ? [{ nom: 'Épisode', valeur: ph.phase === 'neutre' ? 'Neutre' : ph.phase, detail: ph.phase === 'neutre' ? 'ni El Niño ni La Niña' : ph.force, ton: ph.phase === 'La Niña' ? ('gel' as const) : ph.phase === 'El Niño' ? ('chaleur' as const) : ('vent' as const) }] : []),
    ...(b.prochaine
      ? (() => {
          const p = b.prochaine;
          const [nom, v] = p.nino >= p.nina && p.nino >= p.neutre ? ['El Niño', p.nino] : p.nina >= p.neutre ? ['La Niña', p.nina] : ['Neutre', p.neutre];
          return [{ nom: 'Prévision', valeur: `${v}\u00a0%`, detail: `${nom} en ${nomSaisonProba(p).mois}`, ton: nom === 'El Niño' ? ('chaleur' as const) : nom === 'La Niña' ? ('gel' as const) : ('vent' as const) }];
        })()
      : []),
  ];
  return { annee: cases.slice(0, 4), jours: [], records: [] };
}

export function texteElNino(d: DonneesElNino): string {
  const b = bilanElNino(d);
  const eps = episodes(d.roni).filter((e) => e.type === 'El Niño' && !e.enCours).sort((a, b2) => b2.pic - a.pic).slice(0, 4);
  return typographieFr([
    b.roni ? `${nomPhase(b.roni.v)} dans le Pacifique : indice RONI à ${ecart(b.roni.v, 2)} (${nomSaisonRoni(b.roni)}).` : '',
    b.semaine ? `Zone Niño 3.4, semaine du ${dateLongue(b.semaine.date)} : ${ecart(b.semaine.nino34)} au-dessus de la normale.` : '',
    b.semaine ? `Près des côtes du Pérou (zone Niño 1+2) : ${ecart(b.semaine.nino12)}.` : '',
    b.jusqua && b.actuel ? `Prévision de la NOAA : ${b.actuel.type} probable jusqu’en ${nomSaisonProba(b.jusqua).mois} ${nomSaisonProba(b.jusqua).annee}.` : '',
    ...d.probas.slice(0, 6).map((p) => `${nomSaisonProba(p).mois} ${nomSaisonProba(p).annee} : El Niño ${p.nino} %, neutre ${p.neutre} %, La Niña ${p.nina} %.`),
    eps.length ? `Les plus forts El Niño depuis 1950 : ${eps.map((e) => `${anneesEpisode(e, d.roni)} (${ecart(e.pic, 2)})`).join(', ')}.` : '',
    b.actuel?.type === 'El Niño' && b.rang ? `L’épisode en cours (${ecart(b.actuel.pic, 2)}) est déjà le ${rangTexte(b.rang)}.` : '',
  ].filter(Boolean).join('\n'));
}

// ——— Et chez nous ? Les hivers des grands El Niño en France, en Occitanie et dans les Pyrénées-Orientales ———

export type ZoneHiver = 'po' | 'occitanie' | 'france';
export const ZONES_HIVER: Record<ZoneHiver, { nom: string; chez: string; stations: string[] }> = {
  po: { nom: 'Perpignan', chez: 'à Perpignan', stations: ['66136001'] },
  occitanie: { nom: 'Occitanie', chez: 'en Occitanie', stations: ['66136001', '34154001', '31069001', '30189001', '11069001'] },
  france: { nom: 'France', chez: 'en France', stations: ['75114001', '69029001', '13054001', '33281001', '67124001', '59343001', '29075001', '44020001', '06088001', '63113001', '31069001', '21473001'] },
};
/** Nom de ville de chaque station (« Marseille » plutôt que « Marseille-Marignane »). */
export const VILLES_HIVER: Record<string, string> = {
  '66136001': 'Perpignan', '34154001': 'Montpellier', '31069001': 'Toulouse', '30189001': 'Nîmes', '11069001': 'Carcassonne', '75114001': 'Paris', '69029001': 'Lyon', '13054001': 'Marseille',
  '33281001': 'Bordeaux', '67124001': 'Strasbourg', '59343001': 'Lille', '29075001': 'Brest', '44020001': 'Nantes', '06088001': 'Nice', '63113001': 'Clermont-Ferrand', '21473001': 'Dijon',
};
/** Une valeur par case de l'année (366 cases, le 29 février toujours compris), en dixièmes ; null : pas de mesure. */
type Annees = Map<number, (number | null)[]>;
export interface RelevesHiver { rr: Annees; tn: Annees; tx: Annees }
/** Hiver « Y » : décembre de Y−1, janvier et février de Y ; jour k = 0 le 1er décembre, 90 le 29 février. */
const caseHiver = (y: number, k: number): [number, number] => (k < 31 ? [y - 1, 335 + k] : [y, k - 31]);
export const DERNIER_JOUR_HIVER = 90;

export interface MesureHiver { gel: number; pluie: number; tm: number; /** Jour le plus froid (°C) et le plus arrosé (mm), avec leur jour d'hiver. */ froid: [number, number]; arrose: [number, number] }
/** Un hiver d'une station, du 1er décembre au jour `fin` ; null s'il manque plus d'un jour sur cinq. */
export function mesureHiver(r: RelevesHiver, y: number, fin = DERNIER_JOUR_HIVER): MesureHiver | null {
  let [gel, pluie, somme, n, nPluie, jours] = [0, 0, 0, 0, 0, 0];
  let froid: [number, number] = [Infinity, -1];
  let arrose: [number, number] = [-1, -1];
  for (let k = 0; k <= fin; k++) {
    const [a, c] = caseHiver(y, k);
    // Le 29 février des années ordinaires n'existe pas.
    if (c === 59 && !((a % 4 === 0 && a % 100 !== 0) || a % 400 === 0)) continue;
    jours++;
    const tn = r.tn.get(a)?.[c];
    const tx = r.tx.get(a)?.[c];
    const rr = r.rr.get(a)?.[c];
    if (tn != null && tx != null) {
      somme += (tn + tx) / 20;
      n++;
      if (tn < 0) gel++;
      if (tn / 10 < froid[0]) froid = [tn / 10, k];
    }
    if (rr != null) {
      pluie += rr / 10;
      nPluie++;
      if (rr / 10 > arrose[0]) arrose = [rr / 10, k];
    }
  }
  if (!jours || n < jours * 0.8 || nPluie < jours * 0.8) return null;
  // Gel et pluie ramenés aux jours de la période quand quelques mesures manquent.
  return { gel: Math.round((gel * jours) / n), pluie: (pluie * jours) / nPluie, tm: somme / n, froid, arrose };
}

export interface LigneHiver {
  /** Année de janvier-février (1998 : hiver 1997-1998). */
  annee: number;
  enCours: boolean;
  /** Pic de l'indice RONI de l'épisode. */
  pic: number;
  /** Écart de température moyenne à la normale 1991-2020 des mêmes jours (°C). */
  ecartTm: number;
  /** Pluie en % de la normale des mêmes jours. */
  pluiePct: number;
  gel: number;
  gelNormal: number;
  /** Nombre de villes comptées. */
  villes: number;
  froid: { v: number; nom: string; jour: number } | null;
  arrose: { v: number; nom: string; jour: number } | null;
  /** Épisodes marquants de l'hiver (trois au plus), dans l'ordre des dates. */
  evenements: EvenementHiver[];
}
export interface HiversElNino { zone: ZoneHiver; lignes: LigneHiver[]; /** Dernier jour d'hiver compté pour l'hiver en cours. */ finEnCours: number | null }

/** Hivers des grands El Niño (pic RONI d'au moins +2°C) et l'hiver en cours, comparés à la normale 1991-2020 des mêmes jours, ville par ville puis en moyenne. */
export function hiversElNino(zone: ZoneHiver, stations: { id: string; nom: string; r: RelevesHiver }[], roni: SaisonRoni[], aujourdhui: string): HiversElNino {
  const eps = episodes(roni).filter((e) => e.type === 'El Niño' && (e.pic >= 2 || e.enCours));
  const [ay, am, ad] = aujourdhui.split('-').map(Number);
  // Hiver en cours : celui de janvier qui vient (en décembre) ou de cette année (janvier, février).
  const hiverCourant = am === 12 ? ay + 1 : am <= 2 ? ay : null;
  const finCourant = hiverCourant == null ? null : am === 12 ? ad - 2 : am === 1 ? 31 + ad - 2 : 62 + ad - 2;
  const lignes: LigneHiver[] = [];
  const normalesTm = stations.map((s) => normaleTm(s.r));
  for (const e of eps) {
    // Hiver du pic : la saison DJF de l'épisode la plus forte, sinon l'hiver en cours.
    const djf = roni.slice(e.debut, e.fin + 1).filter((s) => s.saison === 'DJF').sort((a, b) => b.v - a.v)[0];
    const annee = djf ? djf.annee : e.enCours && hiverCourant ? hiverCourant : null;
    if (annee == null) continue;
    const enCours = annee === hiverCourant;
    const fin = enCours ? Math.max(0, finCourant ?? 0) : DERNIER_JOUR_HIVER;
    if (enCours && fin < 6) continue;
    let [dt, ratio, gel, gelN, n] = [0, 0, 0, 0, 0];
    let froid: LigneHiver['froid'] = null;
    let arrose: LigneHiver['arrose'] = null;
    for (const s of stations) {
      const h = mesureHiver(s.r, annee, fin);
      const normales = Array.from({ length: 30 }, (_, i) => mesureHiver(s.r, 1991 + i, fin)).filter((x): x is MesureHiver => !!x);
      if (!h || normales.length < 20) continue;
      const moy = (f: (m: MesureHiver) => number) => normales.reduce((t, m) => t + f(m), 0) / normales.length;
      const pluieN = moy((m) => m.pluie);
      dt += h.tm - moy((m) => m.tm);
      ratio += pluieN > 0 ? h.pluie / pluieN : 1;
      gel += h.gel;
      gelN += moy((m) => m.gel);
      n++;
      if (!froid || h.froid[0] < froid.v) froid = { v: h.froid[0], nom: s.nom, jour: h.froid[1] };
      if (!arrose || h.arrose[0] > arrose.v) arrose = { v: h.arrose[0], nom: s.nom, jour: h.arrose[1] };
    }
    if (!n) continue;
    const evenements = evenementsHiver(stations, normalesTm, annee, fin);
    lignes.push({ annee, enCours, pic: e.pic, ecartTm: dt / n, pluiePct: Math.round((ratio / n) * 100), gel: Math.round(gel / n), gelNormal: Math.round(gelN / n), villes: n, froid, arrose, evenements });
  }
  return { zone, lignes: lignes.sort((a, b) => a.annee - b.annee), finEnCours: finCourant };
}

/** Épisode marquant d'un hiver : jours k (0 : 1er décembre) de début et de fin. */
export type EvenementHiver =
  | { type: 'froid' | 'douceur'; debut: number; fin: number; /** Écart moyen de la zone à la normale (°C). */ ecart: number; /** Mini la plus basse (froid) ou maxi la plus haute (douceur). */ record: { v: number; nom: string; jour: number } }
  | { type: 'pluie'; debut: number; fin: number; mm: number; nom: string }
  | { type: 'sec'; debut: number; fin: number; nom: string };

const bissextile = (a: number) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
/** Valeur du jour k de l'hiver y (°C ou mm) ; undefined : le 29 février d'une année ordinaire. */
function valeurHiver(s: Annees, y: number, k: number): number | null | undefined {
  const [a, c] = caseHiver(y, k);
  if (c === 59 && !bissextile(a)) return undefined;
  const v = s.get(a)?.[c];
  return v == null ? null : v / 10;
}
const tmHiver = (r: RelevesHiver, y: number, k: number) => {
  const tn = valeurHiver(r.tn, y, k);
  const tx = valeurHiver(r.tx, y, k);
  return tn == null || tx == null ? null : (tn + tx) / 2;
};
/** Température moyenne normale (1991-2020) de chaque jour d'hiver, lissée sur quinze jours ; null sans assez d'années. */
export function normaleTm(r: RelevesHiver): (number | null)[] {
  const brut = Array.from({ length: DERNIER_JOUR_HIVER + 1 }, (_, k) => {
    const l = Array.from({ length: 30 }, (_, i) => tmHiver(r, 1991 + i, k)).filter((v): v is number => v != null);
    return l.length >= 15 || (k === DERNIER_JOUR_HIVER && l.length >= 5) ? l.reduce((a, b) => a + b, 0) / l.length : null;
  });
  return brut.map((_, k) => {
    const l = brut.slice(Math.max(0, k - 7), k + 8).filter((v): v is number => v != null);
    return l.length >= 5 ? l.reduce((a, b) => a + b, 0) / l.length : null;
  });
}
/** Suites d'au moins `min` jours qui passent le test (un jour sans mesure coupe la suite ; le 29 février absent ne la coupe pas). */
function suites(v: (number | null | undefined)[], test: (x: number) => boolean, min: number): [number, number][] {
  const r: [number, number][] = [];
  let d = -1;
  let n = 0;
  v.forEach((x, k) => {
    if (x === undefined) return;
    if (x != null && test(x)) {
      if (d < 0) [d, n] = [k, 0];
      n++;
      if (n >= min) r.length && r[r.length - 1][0] === d ? (r[r.length - 1][1] = k) : r.push([d, k]);
    } else d = -1;
  });
  return r;
}
const SEUIL_VAGUE = 2.5;

/** Les trois épisodes les plus marquants d'un hiver : vague de froid ou de douceur (écart de la zone à la normale), plus grosse pluie en trois jours, plus longue suite sans pluie. */
export function evenementsHiver(stations: { nom: string; r: RelevesHiver }[], normales: (number | null)[][], y: number, fin: number): EvenementHiver[] {
  const jours = Array.from({ length: fin + 1 }, (_, k) => k);
  // Écart de la zone à la normale, jour par jour : moyenne des villes mesurées ce jour-là.
  const ecarts = jours.map((k) => {
    if (valeurHiver(stations[0].r.tn, y, k) === undefined) return undefined;
    const l = stations.map((s, i) => {
      const tm = tmHiver(s.r, y, k);
      const n = normales[i][k];
      return tm == null || n == null ? null : tm - n;
    }).filter((v): v is number => v != null);
    return l.length >= Math.ceil(stations.length / 2) ? l.reduce((a, b) => a + b, 0) / l.length : null;
  });
  const candidats: { e: EvenementHiver; score: number }[] = [];
  for (const [type, signe] of [['froid', -1], ['douceur', 1]] as const) {
    let mieux: { d: number; f: number; somme: number } | null = null;
    for (const [d, f] of suites(ecarts, (x) => x * signe >= SEUIL_VAGUE, 3)) {
      const somme = ecarts.slice(d, f + 1).reduce<number>((t, x) => t + (x ?? 0), 0) * signe;
      if (!mieux || somme > mieux.somme) mieux = { d, f, somme };
    }
    if (!mieux) continue;
    let record: { v: number; nom: string; jour: number } | null = null;
    for (const s of stations)
      for (let k = mieux.d; k <= mieux.f; k++) {
        const v = valeurHiver(type === 'froid' ? s.r.tn : s.r.tx, y, k);
        if (v != null && (!record || v * signe > record.v * signe)) record = { v, nom: s.nom, jour: k };
      }
    if (!record) continue;
    const l = ecarts.slice(mieux.d, mieux.f + 1).filter((x): x is number => x != null);
    candidats.push({ e: { type, debut: mieux.d, fin: mieux.f, ecart: l.reduce((a, b) => a + b, 0) / l.length, record }, score: mieux.somme / 12 });
  }
  let pluie: (EvenementHiver & { type: 'pluie' }) | null = null;
  let sec: (EvenementHiver & { type: 'sec' }) | null = null;
  for (const s of stations) {
    const rr = jours.map((k) => valeurHiver(s.r.rr, y, k));
    for (let d = 0; d + 2 <= fin; d++) {
      const l = rr.slice(d, d + 3);
      if (l.filter((v) => v != null).length < 2) continue;
      const mm = l.reduce<number>((t, v) => t + (v ?? 0), 0);
      if (!pluie || mm > pluie.mm) {
        let [a, b] = [d, d + 2];
        while (a < b && !((rr[a] ?? 0) >= 1)) a++;
        while (b > a && !((rr[b] ?? 0) >= 1)) b--;
        pluie = { type: 'pluie', debut: a, fin: b, mm, nom: s.nom };
      }
    }
    for (const [d, f] of suites(rr, (x) => x < 1, 1)) {
      if (!sec || dureeEvenement({ debut: d, fin: f }, y) > dureeEvenement(sec, y)) sec = { type: 'sec', debut: d, fin: f, nom: s.nom };
    }
  }
  if (pluie && pluie.mm >= 10) candidats.push({ e: pluie, score: pluie.mm / 60 });
  if (sec) candidats.push({ e: sec, score: dureeEvenement(sec, y) / 25 });
  candidats.sort((a, b) => b.score - a.score);
  const gardes = candidats.filter((c, i) => i === 0 || c.score >= 1).slice(0, 3);
  return gardes.map((c) => c.e).sort((a, b) => a.debut - b.debut);
}
/** Le 29 février d'une année ordinaire tombe dans la période. */
const joursAbsents = (e: { debut: number; fin: number }, y: number) => (e.debut <= 90 && e.fin >= 90 && !bissextile(y) ? 1 : 0);
/** Nombre de jours d'un épisode. */
export const dureeEvenement = (e: { debut: number; fin: number }, y: number) => e.fin - e.debut + 1 - joursAbsents(e, y);

/** « du 2 au 12 janvier », « du 28 décembre au 4 janvier », « le 7 janvier ». */
export function periodeHiver(d: number, f: number): string {
  if (d === f) return `le ${jourHiver(d)}`;
  const [jd, md] = jourHiver(d).split(' ');
  const [jf, mf] = jourHiver(f).split(' ');
  return md === mf ? `du ${jd} au ${jf} ${mf}` : `du ${jourHiver(d)} au ${jourHiver(f)}`;
}
const degres = (v: number) => `${v.toFixed(1).replace('.', ',').replace('-', '−')}°C`;
export const NOMS_EVENEMENTS: Record<EvenementHiver['type'], string> = { froid: 'FROID', douceur: 'DOUCEUR', pluie: 'PLUIE', sec: 'SEC' };
/** Deux lignes pour un épisode : la période, puis le détail chiffré. */
export function phraseEvenement(e: EvenementHiver, y: number, multi: boolean): [string, string] {
  const n = dureeEvenement(e, y);
  const a = (nom: string) => (multi ? ` à ${nom}` : '');
  const mois = (k: number) => jourHiver(k).split(' ')[1];
  // « le 7 » suffit quand la période tient dans un mois.
  const jour = (k: number) => (mois(e.debut) === mois(e.fin) ? jourHiver(k).split(' ')[0] : jourHiver(k));
  switch (e.type) {
    case 'froid':
    case 'douceur':
      return [
        typographieFr(`${e.type === 'froid' ? (n >= 7 ? 'Vague de froid' : 'Coup de froid') : n >= 7 ? 'Longue douceur' : 'Coup de douceur'} ${periodeHiver(e.debut, e.fin)} (${n} jours)`),
        typographieFr(`${ecart(e.ecart)} par rapport à la normale ; ${degres(e.record.v)}${a(e.record.nom)} le ${jour(e.record.jour)}`),
      ];
    case 'pluie':
      return [typographieFr(`Grosse pluie ${periodeHiver(e.debut, e.fin)}`), typographieFr(`${Math.round(e.mm)} mm${n > 1 ? ` en ${n} jours` : ' en un jour'}${a(e.nom)}`)];
    case 'sec':
      return [typographieFr(`${n} jours sans pluie${a(e.nom)}`), typographieFr(periodeHiver(e.debut, e.fin).replace(/^./, (c) => c.toUpperCase()))];
  }
}

export function titreEpisodes(h: HiversElNino): string {
  return typographieFr(`El Niño : les épisodes\nmarquants ${ZONES_HIVER[h.zone].chez}`);
}
export function sousEpisodes(h: HiversElNino): string {
  return typographieFr(`Froid, douceur, grosses pluies et sécheresses des hivers des grands El Niño ${ZONES_HIVER[h.zone].chez}, d’après les relevés de Météo-France`);
}
export function sourceEpisodes(h: HiversElNino): string {
  const z = ZONES_HIVER[h.zone];
  return typographieFr(`Source : relevés quotidiens de Météo-France (${z.stations.length > 1 ? `${z.stations.length} villes` : 'station de Perpignan'}), du 1er décembre à fin février. Froid et douceur : au moins trois jours à ${SEUIL_VAGUE.toString().replace('.', ',')}°C ou plus de la normale 1991-2020 ; NOAA CPC pour l’indice RONI.`);
}
export function texteEpisodes(h: HiversElNino): string {
  const multi = ZONES_HIVER[h.zone].stations.length > 1;
  return typographieFr([
    titreEpisodes(h).replace('\n', ' '),
    '',
    ...h.lignes.map((l) =>
      [
        `Hiver ${nomHiver(l)}${l.enCours && h.finEnCours != null ? ` (jusqu’au ${jourHiver(h.finEnCours)})` : ''}, El Niño à ${ecart(l.pic, 2)} :`,
        ...l.evenements.map((e) => {
          const [a, b] = phraseEvenement(e, l.annee, multi);
          return `- ${a} : ${b.charAt(0).toLowerCase()}${b.slice(1)}.`;
        }),
      ].join('\n')
    ),
    '',
    'El Niño pèse peu sur l’hiver en France : ces épisodes sont ceux qui ont été mesurés, pas une règle.',
  ].join('\n'));
}

/** « 14 janvier » pour le jour k d'un hiver. */
export function jourHiver(k: number): string {
  const [mois, j] = k < 31 ? ['décembre', k + 1] : k < 62 ? ['janvier', k - 30] : ['février', k - 61];
  return `${j === 1 ? '1er' : j} ${mois}`;
}
export const nomHiver = (l: Pick<LigneHiver, 'annee'>) => `${l.annee - 1}-${l.annee}`;

export function titreHivers(h: HiversElNino): string {
  return typographieFr(`El Niño :\net ${ZONES_HIVER[h.zone].chez} ?`);
}
export function sousHivers(h: HiversElNino): string {
  const passes = h.lignes.filter((l) => !l.enCours);
  if (!passes.length) return typographieFr('Pas assez de relevés pour comparer les hivers des grands El Niño');
  const doux = passes.filter((l) => l.ecartTm >= 0.3).length;
  const secs = passes.filter((l) => l.pluiePct <= 80).length;
  const mouilles = passes.filter((l) => l.pluiePct >= 120).length;
  const morceaux = [
    `${doux} hiver${doux > 1 ? 's' : ''} plus doux que la normale sur ${passes.length}`,
    secs >= mouilles ? `${secs} plus sec${secs > 1 ? 's' : ''}` : `${mouilles} plus arrosé${mouilles > 1 ? 's' : ''}`,
  ];
  return typographieFr(`Hivers des grands El Niño ${ZONES_HIVER[h.zone].chez} : ${morceaux.join(', ')}. Pas de règle : d’autres phénomènes comptent davantage`);
}
export function sourceHivers(h: HiversElNino): string {
  const z = ZONES_HIVER[h.zone];
  return typographieFr(`Source : relevés quotidiens de Météo-France (${z.stations.length > 1 ? `moyenne de ${z.stations.length} villes` : 'station de Perpignan'}), du 1er décembre à fin février, comparés à la moyenne 1991-2020 des mêmes jours ; NOAA CPC pour l’indice RONI (grands El Niño : pic d’au moins +2°C).`);
}
export function texteHivers(h: HiversElNino): string {
  const z = ZONES_HIVER[h.zone];
  return typographieFr([
    titreHivers(h),
    '',
    ...h.lignes.map((l) =>
      [
        `Hiver ${nomHiver(l)}${l.enCours && h.finEnCours != null ? ` (jusqu’au ${jourHiver(h.finEnCours)})` : ''}, El Niño à ${ecart(l.pic, 2)} :`,
        `température ${ecart(l.ecartTm)} par rapport à la normale, pluie ${l.pluiePct} % de la normale, ${l.gel} jour${l.gel > 1 ? 's' : ''} de gel (normale : ${l.gelNormal}).`,
        l.froid ? `Le plus froid : ${String(l.froid.v.toFixed(1)).replace('.', ',')}°C${z.stations.length > 1 ? ` à ${l.froid.nom}` : ''} le ${jourHiver(l.froid.jour)}.` : '',
        l.arrose && l.arrose.v >= 10 ? `Le plus arrosé : ${Math.round(l.arrose.v)} mm${z.stations.length > 1 ? ` à ${l.arrose.nom}` : ''} le ${jourHiver(l.arrose.jour)}.` : '',
      ].filter(Boolean).join(' ')
    ),
    '',
    'El Niño pèse peu sur l’hiver en France : ces hivers montrent ce qui a été mesuré, pas une règle.',
  ].join('\n'));
}
