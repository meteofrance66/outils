import 'server-only';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CODES_DEPARTEMENTS } from './previsions-modeles';
import { nouveauRegistre, partagerListes } from './partager-listes';
import { lireDepartement, passageCourant } from './sources';

/** Prévisions de tous les départements résumées pour une affiche (verglas, soleil), gardées en mémoire et sur le disque jusqu'au passage suivant. */
export interface BasePrevisions<P> { version: number; passage: string; jours: string[]; points: P[] }
/** Fichier d'un département : une ligne de valeurs par point de grille et par échéance. */
export interface FichierCommunes {
  columns: { values: string[] };
  communes: [string, string, string[], number, number, number, number][];
  points?: [number, number, number, number][];
  forecast: [string, (number | null)[][]][];
}
const CONCURRENCE = 4;

/**
 * Mémoire partagée via globalThis : Next compile le préchauffage (instrumentation.ts) et chaque route de l'API dans des paquets
 * séparés. Sans partage, chacun gardait son exemplaire (126 Mo de plus) et chaque route relisait les 96 départements à chaque passage.
 */
const partage = ((globalThis as { __basesPrevisions?: unknown }).__basesPrevisions ??= new Map()) as Map<string, { bases: Map<string, unknown>; calculs: Map<string, unknown> }>;

export function lecteurPrevisions<P, M extends 'arome' | 'arpege' | 'cep' | 'harmonie'>(o: {
  nom: string;
  version: number;
  /** Âge au-delà duquel un passage ne sert plus (ms). */
  ageMax: number;
  resumer: (f: FichierCommunes, dep: string) => { points: P[]; jours: string[] };
}) {
  type Base = BasePrevisions<P>;
  const cle = `${o.nom}|${o.version}`;
  if (!partage.has(cle)) partage.set(cle, { bases: new Map(), calculs: new Map() });
  const { bases, calculs } = partage.get(cle) as unknown as { bases: Map<M, Base>; calculs: Map<M, Promise<Base>> };
  const fichier = (m: M) => path.join(process.env.OBS_CACHE_DIR || path.join(process.cwd(), '.cache', 'obs'), `${o.nom}-${m}.json`);
  const age = (b: Base) => Date.now() - Date.parse(b.passage.split('|')[0]);

  const calculer = async (modele: M, passage: string): Promise<Base> => {
    const points: P[] = [];
    let jours: string[] | null = null;
    let suivant = 0;
    const registre = nouveauRegistre();
    await Promise.all(
      Array.from({ length: CONCURRENCE }, async () => {
        while (suivant < CODES_DEPARTEMENTS.length) {
          const dep = CODES_DEPARTEMENTS[suivant++];
          const lu = o.resumer((await lireDepartement(modele, dep)) as unknown as FichierCommunes, dep);
          points.push(...partagerListes(lu.points, registre));
          // Une copie d'un autre passage peut s'arrêter plus tôt : seuls les jours complets partout comptent.
          jours = jours ? jours.filter((s) => lu.jours.includes(s)) : lu.jours;
          // Lecture d'un fichier de plusieurs Mo : on rend la main au serveur.
          await new Promise((r) => setImmediate(r));
        }
      }),
    );
    return { version: o.version, passage, jours: jours ?? [], points };
  };

  /** Prévisions d'un modèle, refaites à chaque passage ; `attendre` : faux pour se contenter de ce qui est prêt. */
  const lire = async (modele: M, attendre = true): Promise<Base | null> => {
    if (!bases.has(modele)) {
      const lue = await readFile(fichier(modele), 'utf8').then((t) => JSON.parse(t) as Base).catch(() => null);
      if (lue?.version === o.version && !bases.has(modele)) bases.set(modele, partagerListes(lue));
    }
    const passage = await passageCourant(modele);
    const connue = bases.get(modele);
    const utile = connue && age(connue) < o.ageMax ? connue : null;
    if (!passage || connue?.passage === passage) return utile;
    let calcul = calculs.get(modele);
    if (!calcul) {
      calcul = calculer(modele, passage)
        .then(async (b) => {
          bases.set(modele, b);
          await mkdir(path.dirname(fichier(modele)), { recursive: true })
            .then(() => writeFile(`${fichier(modele)}.tmp`, JSON.stringify(b)))
            .then(() => rename(`${fichier(modele)}.tmp`, fichier(modele)))
            .catch((e) => console.error(o.nom, 'copie sur disque', e));
          return b;
        })
        .finally(() => calculs.delete(modele));
      calculs.set(modele, calcul);
      calcul.catch((e) => console.error(o.nom, modele, e));
    }
    // Le passage d'avant sert pendant qu'on lit le nouveau.
    if (utile || !attendre) return utile;
    const b = await calcul;
    return age(b) < o.ageMax ? b : null;
  };

  return {
    lire,
    /** Lit d'avance le passage courant, et attend la fin. */
    preparer: async (modele: M) => {
      await lire(modele);
      await calculs.get(modele)?.catch(() => {});
    },
  };
}
