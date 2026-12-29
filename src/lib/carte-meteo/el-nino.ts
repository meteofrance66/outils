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
export type VueElNino = 'carte' | 'prevision' | 'histoire';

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
