/**
 * Température moyenne du globe depuis 1850 : HadCRUT5 (Met Office Hadley Centre et Climatic Research Unit de l'université d'East Anglia),
 * ramenée à la moyenne 1850-1900 comme dans les bilans du Met Office, et prévision du Met Office pour l'année qui vient.
 * Lecture des fichiers du Met Office (route /api/temperature-mondiale/), textes de la vidéo et chiffres du bilan.
 */
import { nombre } from '@/lib/vagues/donnees';

export const PREMIERE = 1850;
export const REFERENCE: [number, number] = [1850, 1900];

export interface SerieMondiale {
  version: string;
  /** Date du fichier annuel chez le Met Office (ISO), si connue. */
  maj: string | null;
  /** Dernier mois publié, AAAA-MM. */
  dernierMois: string;
  annees: number[];
  /** Écart à la moyenne 1850-1900 (°C), et son intervalle de confiance à 95 %. */
  valeurs: number[];
  bas: number[];
  haut: number[];
  /** Mois connus de la dernière année : 12 quand elle est complète. */
  mois: number;
  /** Moyenne 1850-1900 des écarts publiés (base 1961-1990), retirée de chaque année. */
  decalage: number;
  /** Copie gardée dans le site, servie quand le Met Office ne répond pas. */
  secours?: boolean;
}

export interface Prevision {
  annee: number;
  centrale: number;
  bas: number;
  haut: number;
  /** AAAA-MM-JJ */
  publiee: string;
}

/** « 2027: Heading for a global temperature record », Met Office, 10 décembre 2026. */
export const PREVISION_MET_OFFICE: Prevision = { annee: 2027, centrale: 1.7, bas: 1.58, haut: 1.82, publiee: '2026-12-10' };

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Lignes de données d'un fichier « summary_series » : « 2024,1.187449,1.1451764,1.2297217 » ou « 2026-10,… ». */
function lignes(texte: string) {
  return texte
    .split(/\r?\n/)
    .map((l) => l.split(',').map((c) => c.trim()))
    .filter((c) => c.length >= 4 && /^\d{4}(-\d{2})?$/.test(c[0]) && c.slice(1, 4).every((x) => x !== '' && Number.isFinite(Number(x))));
}
export const lireAnnuel = (texte: string) => lignes(texte).map(([t, v, b, h]) => ({ annee: Number(t), v: Number(v), bas: Number(b), haut: Number(h) }));
export const lireMensuel = (texte: string) => lignes(texte).map(([t, v]) => ({ mois: t, v: Number(v) }));

/** Série prête pour le dessin ; refuse un fichier tronqué ou mal lu plutôt que de montrer une fausse courbe. */
export function construireSerie(annuel: ReturnType<typeof lireAnnuel>, mensuel: ReturnType<typeof lireMensuel>, version: string, maj: string | null): SerieMondiale {
  const a = [...annuel].sort((p, q) => p.annee - q.annee);
  if (a.length < 170 || a[0].annee !== PREMIERE) throw new Error('Série annuelle incomplète');
  a.forEach((x, k) => {
    if (x.annee !== PREMIERE + k) throw new Error(`Année absente : ${PREMIERE + k}`);
  });
  const ref = a.filter((x) => x.annee >= REFERENCE[0] && x.annee <= REFERENCE[1]);
  const decalage = ref.reduce((t, x) => t + x.v, 0) / ref.length;
  const derniere = a[a.length - 1].annee;
  const moisConnus = mensuel.filter((m) => m.mois.startsWith(`${derniere}-`)).sort((p, q) => p.mois.localeCompare(q.mois));
  if (!moisConnus.length || moisConnus.length > 12) throw new Error(`Mois de ${derniere} introuvables`);
  // « || 0 » : pas de −0 après l'arrondi.
  const r3 = (x: number) => Math.round(x * 1000) / 1000 || 0;
  return {
    version,
    maj,
    dernierMois: moisConnus[moisConnus.length - 1].mois,
    annees: a.map((x) => x.annee),
    valeurs: a.map((x) => r3(x.v - decalage)),
    bas: a.map((x) => r3(x.bas - decalage)),
    haut: a.map((x) => r3(x.haut - decalage)),
    mois: moisConnus.length,
    decalage: r3(decalage),
  };
}

export async function chargerSerieMondiale(): Promise<SerieMondiale> {
  const r = await fetch('/api/temperature-mondiale/');
  if (!r.ok) throw new Error('Température mondiale indisponible pour le moment.');
  return (await r.json()) as SerieMondiale;
}

/** « +1,55°C », « −0,07°C », « 0,00°C ». */
export function ecart(v: number, decimales = 2) {
  const f = 10 ** decimales;
  const r = Math.round(v * f) / f;
  return r === 0 ? `${nombre(0, decimales)}°C` : `${r > 0 ? '+' : ''}${nombre(r, decimales)}°C`;
}
/** « octobre » */
export const nomMois = (aaaamm: string) => MOIS[Number(aaaamm.slice(5, 7)) - 1];
/** « octobre 2026 » */
export const moisEnClair = (aaaamm: string) => `${nomMois(aaaamm)} ${aaaamm.slice(0, 4)}`;
/** « 10 décembre 2026 » */
export const dateEnClair = (iso: string) => `${Number(iso.slice(8, 10))}${iso.slice(8, 10) === '01' ? 'er' : ''} ${MOIS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

export const partielle = (s: SerieMondiale) => s.mois < 12;
/** La prévision ne sert que pour une année que la série n'a pas encore commencée. */
export const previsionUtile = (s: SerieMondiale, p: Prevision | null) => (p && p.annee > s.annees[s.annees.length - 1] && p.bas <= p.centrale && p.centrale <= p.haut ? p : null);

/** Années complètes et leur écart, pour les records et le classement. */
function completes(s: SerieMondiale) {
  const n = partielle(s) ? s.annees.length - 1 : s.annees.length;
  return s.annees.slice(0, n).map((annee, k) => ({ annee, v: s.valeurs[k] }));
}
export function record(s: SerieMondiale) {
  return completes(s).reduce((r, x) => (x.v > r.v ? x : r));
}
/** Record parmi les années complètes jusqu'à l'indice k compris. */
export function recordJusque(s: SerieMondiale, k: number) {
  const c = completes(s).slice(0, k + 1);
  return c.length ? c.reduce((r, x) => (x.v > r.v ? x : r)) : null;
}
/**
 * Plus longue suite d'années récentes qui sont aussi les plus chaudes : « les 11 années les plus chaudes sont 2015 à 2025 ». Limitée à
 * 30 ans : sur toute la série, ce serait vrai sans rien dire.
 */
export function suiteRecente(s: SerieMondiale) {
  const c = completes(s);
  const tri = [...c].sort((p, q) => q.v - p.v).map((x) => x.annee);
  const fin = c[c.length - 1].annee;
  let n = 0;
  for (let k = 1; k <= Math.min(30, tri.length - 1); k++) {
    const haut = tri.slice(0, k);
    if (Math.min(...haut) === fin - k + 1) n = k;
  }
  return { n, debut: fin - n + 1, fin };
}

export interface FicheMondiale {
  annee: number;
  lignes: [string, string, string];
  prevision?: boolean;
}

/** Années racontées par la vidéo : records portés par El Niño, le bond de 2023, la première année au-dessus de 1,5°C, puis la prévision. */
export function fichesMondiales(s: SerieMondiale, p: Prevision | null): FicheMondiale[] {
  const c = completes(s);
  const fiches: FicheMondiale[] = [];
  const premiere15 = c.find((x) => x.v >= 1.5)?.annee;
  const contexte: Record<number, (k: number) => string> = {
    1998: () => 'porté par le grand El Niño de 1997-1998',
    2016: () => 'porté par le fort El Niño de 2015-2016',
    2023: (k) => `${ecart(c[k].v - c[k - 1].v)} en un an`,
    2024: () => (premiere15 === 2024 ? 'première année au-dessus de 1,5°C' : ''),
  };
  c.forEach((x, k) => {
    const texte = contexte[x.annee]?.(k);
    if (!texte) return;
    const recordBattu = c.slice(0, k).every((y) => y.v < x.v);
    fiches.push({ annee: x.annee, lignes: [recordBattu ? 'NOUVEAU RECORD' : 'ANNÉE MARQUANTE', `${x.annee} : ${ecart(x.v)}`, texte] });
  });
  if (p) fiches.push({ annee: p.annee, prevision: true, lignes: ['PRÉVISION DU MET OFFICE', `${p.annee} : ${ecart(p.centrale)}`, `entre ${ecart(p.bas)} et ${ecart(p.haut)}`] });
  return fiches;
}

/** Lignes de la carte finale (et du résumé sous l'image). */
export function bilanMondial(s: SerieMondiale, p: Prevision | null) {
  const r = record(s);
  const suite = suiteRecente(s);
  return [
    `${r.annee} : ${ecart(r.v)}, l’année la plus chaude`,
    ...(suite.n >= 5 ? [`Les ${suite.n} années les plus chaudes : ${suite.debut} à ${suite.fin}`] : []),
    ...(p ? [`${p.annee} : ${ecart(p.centrale)} prévu par le Met Office`] : []),
  ];
}

export function textesMondiaux(s: SerieMondiale, p: Prevision | null) {
  const r = record(s);
  return {
    titre: p ? `${p.annee} : en route vers [un record mondial] de chaleur` : `La température de la Terre [depuis ${PREMIERE}]`,
    sousTitre: 'Température moyenne du globe, écart à la moyenne 1850-1900',
    question: p && p.centrale > r.v ? `${p.annee}, l’année la plus chaude [jamais mesurée] ?` : 'Et l’année prochaine, [un nouveau record] ?',
  };
}

export function sourcesMondiales(s: SerieMondiale, p: Prevision | null) {
  return [
    `Met Office Hadley Centre et CRU : HadCRUT5 ${s.version}, jusqu’à ${moisEnClair(s.dernierMois)}.`,
    p ? `Prévision ${p.annee} : Met Office, ${dateEnClair(p.publiee)}. Écart à la moyenne 1850-1900.` : 'Écart à la moyenne 1850-1900.',
  ];
}
