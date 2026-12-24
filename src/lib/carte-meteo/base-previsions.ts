import 'server-only';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CODES_DEPARTEMENTS } from './previsions-modeles';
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

export function lecteurPrevisions<P, M extends 'arome' | 'arpege' | 'cep'>(o: {
  nom: string;
  version: number;
  /** Âge au-delà duquel un passage ne sert plus (ms). */
  ageMax: number;
  resumer: (f: FichierCommunes, dep: string) => { points: P[]; jours: string[] };
}) {
  type Base = BasePrevisions<P>;
  const bases = new Map<M, Base>();
  const calculs = new Map<M, Promise<Base>>();
  const fichier = (m: M) => path.join(process.env.OBS_CACHE_DIR || path.join(process.cwd(), '.cache', 'obs'), `${o.nom}-${m}.json`);
  const age = (b: Base) => Date.now() - Date.parse(b.passage.split('|')[0]);

  const calculer = async (modele: M, passage: string): Promise<Base> => {
    const points: P[] = [];
    let jours: string[] | null = null;
    let suivant = 0;
    await Promise.all(
      Array.from({ length: CONCURRENCE }, async () => {
        while (suivant < CODES_DEPARTEMENTS.length) {
          const dep = CODES_DEPARTEMENTS[suivant++];
          const lu = o.resumer((await lireDepartement(modele, dep)) as unknown as FichierCommunes, dep);
          points.push(...lu.points);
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
      if (lue?.version === o.version && !bases.has(modele)) bases.set(modele, lue);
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
