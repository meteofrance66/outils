/**
 * « L'eau qui manque » : nombre de jours sous restriction d'eau, commune par commune, d'après l'historique VigiEau.
 *
 * Indicateur : durée des restrictions administratives d'usage de l'eau (arrêtés préfectoraux), pas une mesure du déficit de pluie
 * ni du volume d'eau manquant.
 *
 * Méthode :
 *  - VigiEau donne, pour chaque commune et chaque jour, le niveau le plus élevé applicable pour chaque ressource (eaux superficielles,
 *    eaux souterraines, eau potable), toutes zones d'alerte qui recoupent la commune confondues. Les arrêtés modificatifs et les
 *    chevauchements sont déjà résolus par VigiEau (un arrêté abrogé prend fin la veille de l'entrée en vigueur du suivant).
 *  - Pour les ressources choisies, le niveau d'un jour est le maximum entre elles ; le jour compte s'il atteint le seuil. Chaque jour
 *    compte donc une seule fois, quel que soit le nombre d'arrêtés, de zones ou de ressources concernés.
 *  - Jours documentés : à partir du 1er janvier de l'année du premier arrêté archivé du département ; l'eau potable seulement depuis
 *    son entrée dans VigiEau. Un jour non documenté n'est jamais compté comme « sans restriction ».
 */

export const ORIGINE = Date.UTC(2012, 0, 1);
const JOUR = 86_400_000;
export const jourDe = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - ORIGINE) / JOUR);
export const isoDe = (j: number) => new Date(ORIGINE + j * JOUR).toISOString().slice(0, 10);
export const anDe = (j: number) => new Date(ORIGINE + j * JOUR).getUTCFullYear();

/** Début du calcul fiable : à partir de 2017, tous les départements de métropole ont des arrêtés archivés. */
export const DEBUT_FIABLE = '2017-01-01';

export type IdRessource = 'SUP' | 'SOU' | 'AEP';
export const RESSOURCES: { id: IdRessource; libelle: string; court: string }[] = [
  { id: 'SUP', libelle: 'Eaux superficielles', court: 'eaux superficielles' },
  { id: 'SOU', libelle: 'Eaux souterraines', court: 'eaux souterraines' },
  { id: 'AEP', libelle: 'Eau potable', court: 'eau potable' },
];

export const NIVEAUX = [
  { n: 1, id: 'vigilance', libelle: 'Vigilance', couleur: '#f6e7a1' },
  { n: 2, id: 'alerte', libelle: 'Alerte', couleur: '#f2b450' },
  { n: 3, id: 'alerte_renforcee', libelle: 'Alerte renforcée', couleur: '#e0632b' },
  { n: 4, id: 'crise', libelle: 'Crise', couleur: '#9c1d1d' },
] as const;

/** Seuils proposés : le niveau minimal compté, ou « crise uniquement ». */
export const SEUILS = [
  { id: 'vigilance', min: 1, max: 4, libelle: 'Vigilance ou plus', court: '« vigilance » ou plus' },
  { id: 'alerte', min: 2, max: 4, libelle: 'Alerte ou plus', court: '« alerte » ou plus' },
  { id: 'alerte_renforcee', min: 3, max: 4, libelle: 'Alerte renforcée ou plus', court: '« alerte renforcée » ou plus' },
  { id: 'crise', min: 4, max: 4, libelle: 'Crise uniquement', court: '« crise »' },
] as const;
export type IdSeuil = (typeof SEUILS)[number]['id'];

/** Drapeaux d'une commune (donnees.json). */
export const PARTAGEE_SUP = 1;
export const PARTAGEE_SOU = 2;
export const FUSION = 4;
export const ABSENTE = 8;
export const PARTIELLE_SUP = 16;
export const PARTIELLE_SOU = 32;
/** Commune dont une restriction peut ne concerner qu'une partie du territoire (partagée entre zones ou couverte en partie). */
export const RATTACHEMENT_PARTIEL = PARTAGEE_SUP | PARTAGEE_SOU | PARTIELLE_SUP | PARTIELLE_SOU;

/** [nom, département, séquence SUP, SOU, AEP (-1 : aucune), drapeaux, population, aire km², anciens codes fusionnés ou 0] */
export type LigneCommune = [string, string, number, number, number, number, number | null, number | null, string[] | 0];

export interface DonneesEau {
  source: string;
  url: string;
  licence: string;
  referentiel: string;
  miseAJour: string;
  genere: string;
  origine: string;
  dernierJour: string;
  debutEauPotable: string;
  /** Premier jour documenté de chaque département (jours depuis l'origine). */
  debutDepartements: Record<string, number>;
  niveaux: string[];
  /** Plages à plat : [écart depuis la fin de la plage précédente, durée, niveau 1-4], par ressource. */
  sequences: Record<IdRessource, number[][]>;
  communes: Record<string, LigneCommune>;
  /** Parts de surface de la commune dans chaque zone d'alerte (communes partagées). */
  partages: Record<string, Partial<Record<'SUP' | 'SOU', number[]>>>;
  /** Part de la surface couverte par des zones d'alerte (communes couvertes en partie). */
  couvertures: Record<string, { SUP: number; SOU: number }>;
}

/** Plages absolues [début, fin exclue, niveau] d'une séquence. */
export function plages(runs: number[]): [number, number, number][] {
  const out: [number, number, number][] = [];
  let fin = 0;
  for (let i = 0; i < runs.length; i += 3) {
    const debut = fin + runs[i];
    fin = debut + runs[i + 1];
    out.push([debut, fin, runs[i + 2]]);
  }
  return out;
}

/**
 * Jours de [a, b[ dont le niveau maximal entre les plages fournies est compris entre `min` et `max`. Les plages de ressources
 * différentes peuvent se chevaucher : un jour n'est compté qu'une fois (balayage des bornes).
 */
export function joursAuSeuil(listes: [number, number, number][][], a: number, b: number, min: number, max: number): number {
  if (b <= a) return 0;
  const evts: [number, number, number][] = []; // jour, +1/-1, niveau
  for (const l of listes)
    for (const [d, f, n] of l) {
      const x = Math.max(d, a);
      const y = Math.min(f, b);
      if (y > x) evts.push([x, 1, n], [y, -1, n]);
    }
  if (!evts.length) return 0;
  evts.sort((p, q) => p[0] - q[0]);
  const actifs = [0, 0, 0, 0, 0];
  let total = 0;
  let prec = evts[0][0];
  for (const [j, s, n] of evts) {
    if (j > prec) {
      let niv = 0;
      for (let k = 4; k >= 1; k--)
        if (actifs[k] > 0) {
          niv = k;
          break;
        }
      if (niv >= min && niv <= max) total += j - prec;
      prec = j;
    }
    actifs[n] += s;
  }
  return total;
}

/** Niveau maximal de chaque jour de [a, b[ (0 : aucun), pour le calendrier d'une commune. */
export function niveauxJournaliers(listes: [number, number, number][][], a: number, b: number): Uint8Array {
  const t = new Uint8Array(Math.max(0, b - a));
  for (const l of listes)
    for (const [d, f, n] of l) for (let j = Math.max(d, a); j < Math.min(f, b); j++) if (n > t[j - a]) t[j - a] = n;
  return t;
}

export interface Reglage {
  /** Premier jour et lendemain du dernier jour de la période (jours depuis l'origine). */
  a: number;
  b: number;
  seuil: IdSeuil;
  ressources: IdRessource[];
}

export interface ResultatCommune {
  code: string;
  /** Jours au seuil sur la partie documentée de la période ; null si aucun jour documenté. */
  jours: number | null;
  /** Jours documentés de la période (toutes les ressources choisies ne le sont pas forcément : voir `ressourcesManquantes`). */
  documentes: number;
  periode: number;
  /** Ressources choisies non documentées sur une partie de la période (eau potable avant son entrée dans VigiEau). */
  ressourcesManquantes: IdRessource[];
  drapeaux: number;
}

/** Ressources documentées un jour donné : l'eau potable seulement à partir de `debutAEP`. */
export function calculerCommune(d: DonneesEau, code: string, r: Reglage, cache?: Map<string, [number, number, number][]>): ResultatCommune {
  const ligne = d.communes[code];
  const periode = r.b - r.a;
  const drapeaux = ligne?.[5] ?? ABSENTE;
  const debutDep = d.debutDepartements[ligne?.[1] ?? ''] ;
  if (!ligne || drapeaux & ABSENTE || debutDep === undefined) return { code, jours: null, documentes: 0, periode, ressourcesManquantes: [], drapeaux };
  const debutAEP = jourDe(d.debutEauPotable);
  const fin = Math.min(r.b, jourDe(d.dernierJour) + 1);
  // Début documenté : département couvert, et pour la seule eau potable, son entrée dans VigiEau.
  const seulementAEP = r.ressources.length === 1 && r.ressources[0] === 'AEP';
  const debut = Math.max(r.a, debutDep, seulementAEP ? debutAEP : 0);
  const documentes = Math.max(0, fin - debut);
  const ressourcesManquantes: IdRessource[] = r.ressources.includes('AEP') && !seulementAEP && debut < debutAEP ? ['AEP'] : [];
  if (documentes === 0) return { code, jours: null, documentes: 0, periode, ressourcesManquantes, drapeaux };
  const seuil = SEUILS.find((s) => s.id === r.seuil)!;
  const listes = r.ressources.map((res) => {
    const i = ligne[2 + RESSOURCES.findIndex((x) => x.id === res)] as number;
    if (i < 0) return [];
    const cle = `${res}:${i}`;
    let p = cache?.get(cle);
    if (!p) {
      p = plages(d.sequences[res][i]);
      cache?.set(cle, p);
    }
    return p;
  });
  return { code, jours: joursAuSeuil(listes, debut, fin, seuil.min, seuil.max), documentes, periode, ressourcesManquantes, drapeaux };
}

export function calculerTout(d: DonneesEau, codes: string[], r: Reglage): ResultatCommune[] {
  const cache = new Map<string, [number, number, number][]>();
  // Les communes qui partagent les mêmes séquences et le même département ont le même résultat : calcul mis en commun.
  const memo = new Map<string, Omit<ResultatCommune, 'code' | 'drapeaux'>>();
  return codes.map((code) => {
    const l = d.communes[code];
    const cle = l ? `${l[1]}|${l[2]}|${l[3]}|${l[4]}|${l[5] & ABSENTE}` : '';
    let m = memo.get(cle);
    if (!m || !l) {
      const x = calculerCommune(d, code, r, cache);
      if (l) memo.set(cle, x);
      return x;
    }
    return { ...m, code, drapeaux: l[5] };
  });
}

/** Classes fixes (identiques d'une publication à l'autre) et couleurs. */
export const CLASSES_FIXES = [0, 1, 250, 500, 750, 1000, 1500];
export const COULEURS = ['#F5F0E4', '#EBD9AF', '#DDBB7D', '#C69554', '#A76E35', '#80471E', '#4B260B'];
/** Texte lisible sur chaque couleur. */
export const ENCRES = ['#3a2a14', '#3a2a14', '#3a2a14', '#ffffff', '#ffffff', '#ffffff', '#ffffff'];
export const COULEUR_ABSENT = '#c9c6c0';

/** Arrondi « joli » (1, 2, 2,5, 5 × 10^n). */
function joli(x: number): number {
  const p = 10 ** Math.floor(Math.log10(Math.max(1, x)));
  for (const m of [1, 2, 2.5, 5, 10]) if (x <= m * p) return m * p;
  return 10 * p;
}

/**
 * Classes adaptées à une période courte : mêmes proportions que les classes fixes, rapportées à la durée de la période (les classes
 * fixes correspondent à une dizaine d'années, 3 650 jours). Bornes arrondies, toujours croissantes.
 */
export function classesAdaptees(jours: number): number[] {
  const pas = Math.max(1, joli((jours * 250) / 3650));
  return [0, 1, pas, 2 * pas, 3 * pas, 4 * pas, 6 * pas];
}

export const classeDe = (jours: number, bornes: number[]) => {
  let k = 0;
  for (let i = 0; i < bornes.length; i++) if (jours >= bornes[i]) k = i;
  return k;
};

export function libellesClasses(bornes: number[]): string[] {
  const f = (n: number) => n.toLocaleString('fr-FR');
  return bornes.map((b, i) => (i === 0 ? 'aucun' : i === bornes.length - 1 ? `${f(b)} et plus` : `${f(b)} à ${f(bornes[i + 1] - 1)}`));
}

/** Médiane (valeurs triées ou non). */
export function mediane(v: number[]): number | null {
  if (!v.length) return null;
  const t = [...v].sort((a, b) => a - b);
  const m = t.length >> 1;
  return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2;
}

/** Médiane pondérée : valeur pour laquelle la moitié du poids total est atteinte. */
export function medianePonderee(v: { x: number; w: number }[]): number | null {
  const t = v.filter((p) => p.w > 0).sort((a, b) => a.x - b.x);
  const total = t.reduce((s, p) => s + p.w, 0);
  if (!total) return null;
  let cumul = 0;
  for (const p of t) {
    cumul += p.w;
    if (cumul >= total / 2) return p.x;
  }
  return t[t.length - 1].x;
}

export interface Synthese {
  communes: number;
  documentees: number;
  absentes: number;
  /** Communes dont la période n'est documentée qu'en partie. */
  partielles: number;
  concernees: number;
  medianeCommunes: number | null;
  medianePopulation: number | null;
  medianeSurface: number | null;
  /** Part des communes, de la population et de la surface concernées (au moins un jour), parmi les communes documentées. */
  partCommunes: number;
  partPopulation: number | null;
  partSurface: number | null;
  /** Jours documentés / jours de la période, toutes communes de la zone confondues. */
  couverture: number;
  max: { code: string; jours: number } | null;
  /** Communes partagées entre plusieurs zones d'alerte (niveau le plus élevé retenu). */
  partagees: number;
  depassements: number;
}

export function synthese(d: DonneesEau, res: ResultatCommune[]): Synthese {
  const doc = res.filter((r) => r.jours !== null);
  const pop = (c: string) => d.communes[c]?.[6] ?? 0;
  const aire = (c: string) => d.communes[c]?.[7] ?? 0;
  const concernees = doc.filter((r) => (r.jours ?? 0) > 0);
  const somme = (l: ResultatCommune[], f: (c: string) => number) => l.reduce((s, r) => s + f(r.code), 0);
  const popDoc = somme(doc, pop);
  const aireDoc = somme(doc, aire);
  const max = doc.reduce<{ code: string; jours: number } | null>((m, r) => (!m || (r.jours ?? 0) > m.jours ? { code: r.code, jours: r.jours ?? 0 } : m), null);
  return {
    communes: res.length,
    documentees: doc.length,
    absentes: res.length - doc.length,
    partielles: doc.filter((r) => r.documentes < r.periode).length,
    concernees: concernees.length,
    medianeCommunes: mediane(doc.map((r) => r.jours!)),
    medianePopulation: medianePonderee(doc.map((r) => ({ x: r.jours!, w: pop(r.code) }))),
    medianeSurface: medianePonderee(doc.map((r) => ({ x: r.jours!, w: aire(r.code) }))),
    partCommunes: doc.length ? concernees.length / doc.length : 0,
    partPopulation: popDoc ? somme(concernees, pop) / popDoc : null,
    partSurface: aireDoc ? somme(concernees, aire) / aireDoc : null,
    couverture: res.length ? res.reduce((s, r) => s + r.documentes, 0) / res.reduce((s, r) => s + r.periode, 0) : 0,
    max,
    partagees: res.filter((r) => r.drapeaux & RATTACHEMENT_PARTIEL).length,
    // Contrôle : aucun cumul ne doit dépasser le nombre de jours documentés de la période.
    depassements: doc.filter((r) => (r.jours ?? 0) > r.documentes).length,
  };
}

export const MENTION_EAU = 'Durée des restrictions administratives d’usage de l’eau, selon les archives disponibles.';
export const INDICATEUR =
  'Cet indicateur mesure la durée des restrictions administratives décidées par les préfets, pas le déficit de pluie ni le volume d’eau manquant.';
export const RATTACHEMENT =
  'Rattachement : une commune reçoit le niveau le plus élevé des zones d’alerte qui la recoupent (règle VigiEau), même si la zone n’en couvre qu’une partie ; les communes partagées entre plusieurs zones sont signalées.';

export const pourcent = (x: number, d = 0) => `${(x * 100).toFixed(d).replace('.', ',')} %`;
export const nombre = (x: number) => Math.round(x).toLocaleString('fr-FR');
/** « 12 décembre 2026 » */
export const dateLongue = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^1 /, '1er ');
