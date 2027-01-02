import 'server-only';
import { gunzipSync } from 'node:zlib';
import { departementsMaille } from './mailles-hors-france';
import { JAMAIS } from './jamais-vu';

/**
 * Fichiers calculés chaque nuit sur le VPS (scripts/vagues-sim2) d'après la grille SIM de Météo-France (carrés de 8 km) : index relu toutes les
 * 30 minutes, grille, fichiers compressés ; et comparaison d'une année à toutes les autres, maille par maille.
 */
export interface IndexSim {
  maj: string;
  premiere: number;
  debut: string;
  fin: string;
  mailles: number;
}
export interface GrilleLue {
  /** Centre de la maille : Lambert II étendu (hm). */
  x: number[];
  y: number[];
  /** Départements que touche la maille, séparés par une espace. */
  deps: string[];
}
const VALIDITE = 30 * 60_000;
const REFERENCE = [1991, 2020];

/** `auChangement` : appelée quand de nouvelles données sont publiées (cartes gardées en mémoire à refaire). */
export function depotSim(adresse: string, nom: string, auChangement: () => void) {
  const base = adresse.replace(/\/$/, '');
  let index: IndexSim | null = null;
  let verifieA = 0;
  let lecture: Promise<IndexSim> | null = null;
  let grille: GrilleLue | null = null;

  const lire = async (fichier: string): Promise<Response> => {
    const r = await fetch(`${base}/${fichier}`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`${nom}, ${fichier} : HTTP ${r.status}`);
    return r;
  };
  return {
    async index(): Promise<IndexSim> {
      if (index && Date.now() - verifieA < VALIDITE) return index;
      lecture ??= lire('index.json')
        .then((r) => r.json() as Promise<IndexSim>)
        .then((i) => {
          if (index?.maj !== i.maj) auChangement();
          verifieA = Date.now();
          return (index = i);
        })
        .finally(() => {
          lecture = null;
        });
      // Index connu : il sert si la mise à jour échoue.
      return lecture.catch((e) => {
        if (!index) throw e;
        console.error(nom, e);
        verifieA = Date.now() - VALIDITE + 5 * 60_000;
        return index;
      });
    },
    async grille(n: number): Promise<GrilleLue> {
      if (!grille) {
        const { points } = (await (await lire('grille.json')).json()) as { points: [number, number, number, number, string[] | null][] };
        if (points.length !== n) throw new Error(`${nom} : grille incohérente`);
        grille = { x: points.map((p) => p[0]), y: points.map((p) => p[1]), deps: points.map(departementsMaille) };
      }
      return grille;
    },
    /** Contenu décompressé, dans une copie alignée (les fichiers sont petit-boutistes, comme le serveur). */
    async binaire(fichier: string): Promise<ArrayBuffer> {
      const b = gunzipSync(Buffer.from(await (await lire(fichier)).arrayBuffer()));
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    },
  };
}

export interface Comparaison {
  annees: number;
  /** Rang de l'année demandée. */
  rang: number;
  mailles: {
    valeur: number[];
    /** Moyenne 1991-2020. */
    normale: number[];
    /** Nombre d'autres années au moins aussi basses, et au moins aussi hautes. */
    bas: number[];
    hauts: number[];
    /**
     * Nombre d'années depuis la dernière au moins aussi basse (négatif, valeur au-dessous de la normale) ou au moins aussi haute (positif) ;
     * ± JAMAIS s'il n'y en a pas.
     */
    age: number[];
  };
  /** Moyenne de chaque année, par groupe de mailles des mêmes départements. */
  groupes: { deps: string; n: number; moyennes: number[]; pluie?: number }[];
}

/**
 * Place de l'année `annee` parmi les années de la normale (1991-2020), maille par maille : nombre d'années de la normale au moins aussi basses,
 * et au moins aussi hautes. L'année elle-même n'est pas comptée si elle en fait partie (`annees` : années comparées).
 */
export function placeNormale(v: Int16Array | Float64Array, n: number, premiere: number, annee: number): { debut: number; fin: number; annees: number; bas: number[]; hauts: number[] } {
  const total = v.length / n;
  const rang = annee - premiere;
  if (rang < 0 || rang >= total) throw new Error(`année ${annee} absente`);
  const [r0, r1] = [Math.max(0, REFERENCE[0] - premiere), Math.min(total - 1, REFERENCE[1] - premiere)];
  const bas = new Array<number>(n).fill(0);
  const hauts = new Array<number>(n).fill(0);
  let annees = 0;
  for (let a = r0; a <= r1; a++) {
    if (a === rang) continue;
    annees++;
    for (let i = 0; i < n; i++) {
      const x = v[a * n + i];
      const jour = v[rang * n + i];
      if (x <= jour) bas[i]++;
      if (x >= jour) hauts[i]++;
    }
  }
  return { debut: REFERENCE[0], fin: REFERENCE[1], annees, bas, hauts };
}

/** Compare l'année `annee` à toutes les autres. `v` : une ligne de `n` valeurs par année depuis `premiere`. */
export function comparer(v: Int16Array | Float64Array, n: number, premiere: number, annee: number, deps: string[]): Comparaison {
  const annees = v.length / n;
  const rang = annee - premiere;
  if (rang < 0 || rang >= annees) throw new Error(`année ${annee} absente`);
  const valeur = Array.from(v.subarray(rang * n, (rang + 1) * n));
  const somme = new Array<number>(n).fill(0);
  const bas = new Array<number>(n).fill(0);
  const hauts = new Array<number>(n).fill(0);
  const parDeps = new Map<string, { deps: string; n: number; moyennes: number[] }>();
  const groupe = deps.map((d) => {
    let g = parDeps.get(d);
    if (!g) parDeps.set(d, (g = { deps: d, n: 0, moyennes: new Array<number>(annees).fill(0) }));
    g.n++;
    return g;
  });
  const [r0, r1] = REFERENCE.map((a) => a - premiere);
  const nRef = Math.min(annees - 1, r1) - r0 + 1;
  for (let a = 0; a < annees; a++) {
    const reference = a >= r0 && a <= r1;
    for (let i = 0; i < n; i++) {
      const x = v[a * n + i];
      groupe[i].moyennes[a] += x;
      if (reference) somme[i] += x;
      if (a === rang) continue;
      if (x <= valeur[i]) bas[i]++;
      if (x >= valeur[i]) hauts[i]++;
    }
  }
  const age = valeur.map((x, i) => {
    const sens = x * nRef < somme[i] ? -1 : 1;
    for (let a = rang - 1; a >= 0; a--) if ((v[a * n + i] - x) * sens >= 0) return (rang - a) * sens;
    return JAMAIS * sens;
  });
  return {
    annees,
    rang,
    mailles: { valeur: valeur.map(Math.round), normale: somme.map((s) => Math.round(s / nRef)), bas, hauts, age },
    groupes: [...parDeps.values()].map((g) => ({ ...g, moyennes: g.moyennes.map((s) => Math.round(s / g.n)) })),
  };
}
