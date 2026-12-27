import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { detacher } from '@/lib/detacher';
import { bilanMoyen, joursMois, nomLieu, periodeConnue, type BilanDepartement, type Extreme, type MoisDepartement, type StationBilan } from './bilan-departement';
import { nomStation } from './fiche-climat';
import { depStation } from './stations-bilan';

/** Fichiers mensuels « Données climatologiques de base » de Météo-France (data.gouv.fr), un par département et par époque ; le mois en cours y avance chaque jour. */
const BASE = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/MENS';
const MOYENNES = `${(process.env.CUMULS_URL || 'https://data.alertes-meteo.com/cumuls-sim2').replace(/\/$/, '')}/departements-mois.json`;
const DEMI_HEURE = 30 * 60_000;
const SIX_HEURES = 6 * 3600_000;
/** Un cumul est donné s'il manque au plus 3 jours dans chaque mois (même règle que la carte « Pluie de l'année »), une normale avec 25 années. */
const JOURS_MANQUANTS = 3;
const ANNEES_NORMALE = 25;

/** Garde le résultat d'une lecture ; en panne, le précédent sert encore. */
function memoire<T>(duree: number, max: number, charger: (cle: string) => Promise<T>) {
  const garde = new Map<string, { a: number; p: Promise<T> }>();
  return (cle: string): Promise<T> => {
    const g = garde.get(cle);
    if (g && Date.now() - g.a < duree) return g.p;
    const n = { a: Date.now(), p: charger(cle) };
    n.p.catch(() => {
      if (garde.get(cle) !== n) return;
      if (g) garde.set(cle, { a: Date.now() - duree + 5 * 60_000, p: g.p });
      else garde.delete(cle);
    });
    garde.delete(cle);
    garde.set(cle, n);
    while (garde.size > max) garde.delete(garde.keys().next().value!);
    return g ? n.p.catch(() => g.p) : n.p;
  };
}

interface Moyennes { maj: string; premiere: number; fin: string; deps: Record<string, MoisDepartement> }
const lireMoyennes = memoire<Moyennes>(DEMI_HEURE, 1, async () => {
  const r = await fetch(MOYENNES, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`moyennes des départements : HTTP ${r.status}`);
  return r.json();
});

const COLONNES = [
  'RR', 'NBRR', 'TX', 'TN', 'NBJRR1', 'RRAB', 'QRRAB', 'RRABDAT', 'TXAB', 'QTXAB', 'TXDAT', 'NBTX', 'NBJTX30', 'TNAB', 'QTNAB', 'TNDAT', 'NBTN', 'NBJGELEE', 'NBJTNS20', 'TMM', 'NBTMM', 'FXIAB', 'QFXIAB', 'FXIDAT', 'INST', 'NBINST',
] as const;
type Colonne = (typeof COLONNES)[number];
const C = Object.fromEntries(COLONNES.map((c, i) => [c, i])) as Record<Colonne, number>;
interface StationLue {
  id: string;
  nom: string;
  dep: string;
  alt: number;
  /** AAAAMM → valeurs de COLONNES (NaN si absente). */
  mois: Map<number, Float32Array>;
}

/** Ajoute les lignes d'un fichier mensuel depuis 1959. */
export function lireMensuels(texte: string, stations: Map<string, StationLue>): void {
  let i = texte.indexOf('\n');
  const tete = texte.slice(0, i).trim().split(';');
  const place = ['NUM_POSTE', 'NOM_USUEL', 'LAT', 'ALTI', 'AAAAMM', ...COLONNES].map((c) => tete.indexOf(c));
  if (place.some((p) => p < 0)) throw new Error('fichier mensuel : colonnes absentes');
  const [iId, iNom, iLat, iAlt, iMois, ...reste] = place;
  while (i >= 0 && i + 1 < texte.length) {
    const j = texte.indexOf('\n', i + 1);
    const c = texte.slice(i + 1, j < 0 ? undefined : j).split(';');
    i = j;
    const mois = Number(c[iMois]);
    if (!(mois >= 195901)) continue;
    const id = c[iId].trim();
    let s = stations.get(id);
    if (!s) stations.set(id, (s = { id, nom: detacher(c[iNom]), dep: depStation(id.slice(0, 2), Number(c[iLat])), alt: Number(c[iAlt]) || 0, mois: new Map() }));
    if (s.nom !== c[iNom]) s.nom = detacher(c[iNom]);
    s.mois.set(mois, Float32Array.from(reste, (p) => (c[p]?.trim() ? Number(c[p]) : NaN)));
  }
}

/** Toutes les stations d'un département depuis 1959 : environ 1 Mo compressé, relu toutes les 6 heures ; quelques départements restent en mémoire. */
const lireDepartement = memoire<StationLue[]>(SIX_HEURES, 5, async (fichier) => {
  const an = new Date().getUTCFullYear();
  /** Les fichiers changent de nom au Nouvel An, pas forcément le jour même. */
  const lire = async (noms: string[]) => {
    for (const nom of noms) {
      const r = await fetch(`${BASE}/MENSQ_${fichier}_${nom}.csv.gz`, { cache: 'no-store', signal: AbortSignal.timeout(40_000) });
      if (r.status === 404 || r.status === 403) continue;
      if (!r.ok) throw new Error(`fichier mensuel ${fichier} : HTTP ${r.status}`);
      return { nom, texte: gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8') };
    }
    throw new Error(`fichier mensuel ${fichier} absent`);
  };
  const recent = await lire([`latest-${an - 1}-${an}`, `latest-${an - 2}-${an - 1}`]);
  const ancien = await lire([`previous-1950-${Number(recent.nom.split('-')[1]) - 1}`]);
  const stations = new Map<string, StationLue>();
  lireMensuels(ancien.texte, stations);
  lireMensuels(recent.texte, stations);
  return [...stations.values()];
});

const arrondi = (v: number) => Math.round(v * 10) / 10;

/**
 * Températures extrêmes d'un mois à écarter : capteur en défaut. Une valeur s'éloigne de la moyenne du mois de sa station 5°C de plus que chez
 * toutes les autres du département, un jour où aucune des quatre suivantes n'a eu la sienne (à un jour près). Essayé sur 12 départements depuis
 * 1959 : 0 à 6 valeurs par département, des erreurs nettes ; les trous à froid comme Mouthe restent.
 */
function douteuses(lignes: { id: string; l: Float32Array }[], jours: number, sens: 1 | -1): string | null {
  const [ab, q, date, moy, nb]: Colonne[] = sens === 1 ? ['TXAB', 'QTXAB', 'TXDAT', 'TX', 'NBTX'] : ['TNAB', 'QTNAB', 'TNDAT', 'TN', 'NBTN'];
  const x = lignes
    .filter(({ l }) => l[C[nb]] >= jours * 0.65 && l[C[q]] !== 2 && !Number.isNaN(l[C[ab]]) && !Number.isNaN(l[C[moy]]))
    .map(({ id, l }) => ({ id, e: sens * (l[C[ab]] - l[C[moy]]), j: l[C[date]] }))
    .sort((a, b) => b.e - a.e);
  return x.length >= 5 && x[0].e - x[1].e > 5 && !x.slice(1, 5).some((y) => Math.abs(y.j - x[0].j) <= 1) ? x[0].id : null;
}

/** Bilan de chaque station du département, de `du` à `au` (mois entiers, ou mois en cours). */
export function stationsBilan(lues: StationLue[], dep: string, annee: number, mois: number | null, dernierMois: number, communes: string[] = []): StationBilan[] {
  const duDep = lues.filter((s) => s.dep === dep);
  const liste = mois == null ? Array.from({ length: dernierMois }, (_, i) => i + 1) : [mois];
  // Jours attendus : ceux du mois, ou ceux que la station la plus à jour a déjà (mois en cours).
  const attendus = liste.map((m) => Math.min(joursMois(annee, m), Math.max(0, ...duDep.map((s) => { const l = s.mois.get(annee * 100 + m); return l ? Math.max(l[C.NBRR] || 0, l[C.NBTX] || 0, l[C.NBTN] || 0) : 0; }))));
  const ecartees = liste.map((m, k) => {
    const lignes = duDep.flatMap((s) => { const l = s.mois.get(annee * 100 + m); return l ? [{ id: s.id, l }] : []; });
    return { TXAB: douteuses(lignes, attendus[k], 1), TNAB: douteuses(lignes, attendus[k], -1) } as Partial<Record<Colonne, string | null>>;
  });
  const r: StationBilan[] = [];
  for (const s of duDep) {
    const lignes = liste.map((m) => s.mois.get(annee * 100 + m) ?? null);
    if (lignes.every((l) => !l)) continue;
    /** Somme d'une colonne, si le nombre de jours mesurés suffit chaque mois ; `poids` : moyenne pondérée par les jours. */
    const somme = (c: Colonne, nb: Colonne, poids = false): number | null => {
      let [t, n] = [0, 0];
      for (let k = 0; k < liste.length; k++) {
        const l = lignes[k];
        if (!l || !(l[C[nb]] >= attendus[k] - JOURS_MANQUANTS) || !(l[C[nb]] > 0) || Number.isNaN(l[C[c]])) return null;
        t += l[C[c]] * (poids ? l[C[nb]] : 1);
        n += l[C[nb]];
      }
      return poids ? t / n : t;
    };
    const normale = (c: Colonne, nb: Colonne, moyenne: boolean): number | null => {
      let [t, n] = [0, 0];
      for (let k = 0; k < liste.length; k++) {
        let [v, annees] = [0, 0];
        for (let a = 1991; a <= 2020; a++) {
          const l = s.mois.get(a * 100 + liste[k]);
          if (!l || !(l[C[nb]] >= joursMois(a, liste[k]) - JOURS_MANQUANTS) || Number.isNaN(l[C[c]])) continue;
          v += l[C[c]];
          annees++;
        }
        if (annees < ANNEES_NORMALE) return null;
        const part = attendus[k] / joursMois(annee, liste[k]);
        t += (v / annees) * (moyenne ? attendus[k] : part);
        n += attendus[k];
      }
      return moyenne ? t / n : t;
    };
    const extreme = (c: Colonne, q: Colonne, date: Colonne, sens: 1 | -1, facteur = 1): Extreme | null => {
      let e: Extreme | null = null;
      lignes.forEach((l, k) => {
        // Code qualité 2 : valeur douteuse.
        if (!l || Number.isNaN(l[C[c]]) || l[C[q]] === 2 || ecartees[k][c] === s.id) return;
        // Pluie en un jour : les capteurs de neige qui ne mesurent que quelques jours donnent des totaux absurdes, sauf valeur validée (code 0).
        if (c === 'RRAB' && l[C[q]] !== 0 && !(l[C.NBRR] >= attendus[k] * 0.65)) return;
        const v = arrondi(l[C[c]] * facteur);
        if (e && sens * (v - e[0]) <= 0) return;
        const j = l[C[date]];
        e = [v, `${annee}-${String(liste[k]).padStart(2, '0')}${j >= 1 && j <= 31 ? `-${String(j).padStart(2, '0')}` : ''}`];
      });
      return e;
    };
    const un = (v: number | null) => (v == null ? null : arrondi(v));
    const soleil = somme('INST', 'NBINST');
    const b: StationBilan = {
      id: s.id, nom: nomLieu(nomStation(s.nom), communes), alt: Math.round(s.alt),
      rr: un(somme('RR', 'NBRR')), rrN: un(normale('RR', 'NBRR', false)), jp: somme('NBJRR1', 'NBRR'),
      tm: un(somme('TMM', 'NBTMM', true)), tmN: un(normale('TMM', 'NBTMM', true)),
      gel: somme('NBJGELEE', 'NBTN'), chaud: somme('NBJTX30', 'NBTX'), trop: somme('NBJTNS20', 'NBTN'), soleil: soleil == null ? null : Math.round(soleil / 60),
      tx: extreme('TXAB', 'QTXAB', 'TXDAT', 1), tn: extreme('TNAB', 'QTNAB', 'TNDAT', -1), pj: extreme('RRAB', 'QRRAB', 'RRABDAT', 1), raf: extreme('FXIAB', 'QFXIAB', 'FXIDAT', 1, 3.6),
    };
    if ([b.rr, b.tm, b.tx, b.tn, b.pj, b.raf].some((v) => v != null)) r.push(b);
  }
  return r.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

/** Communes de chaque département, pour les accents des noms de stations. */
type Communes = Record<string, [string, ...number[]][]>;
let communes: Promise<Communes> | null = null;
const lireCommunes = (): Promise<Communes> => (communes ??= readFile(path.join(process.cwd(), 'public/geo/communes.json'), 'utf8').then((t) => JSON.parse(t)).catch((e) => {
  communes = null;
  throw e;
}));

const calculer = memoire<BilanDepartement | null>(DEMI_HEURE, 150, async (cle) => {
  const [dep, a, m] = cle.split('|');
  const [annee, mois] = [Number(a), m ? Number(m) : null];
  const s = await lireMoyennes('');
  if (!s.deps[dep] || !periodeConnue(annee, mois, s.fin)) return null;
  const [lues, noms] = await Promise.all([lireDepartement(dep === '2A' || dep === '2B' ? '20' : dep), lireCommunes()]);
  const moyen = bilanMoyen(s.deps[dep], dep, annee, mois, s.fin);
  return { ...moyen, stations: stationsBilan(lues, dep, annee, mois, Number(moyen.au.slice(5, 7)), (noms[dep] ?? []).map((c) => c[0])) };
});

/** Dernier jour connu, pour les choix proposés. */
export const dernierJourBilan = async () => (await lireMoyennes('')).fin;
/** Nul si le département ou la période n'existe pas. */
export const bilanDepartement = (dep: string, annee: number, mois: number | null) => calculer(`${dep}|${annee}|${mois ?? ''}`);
