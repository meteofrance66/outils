import 'server-only';
import { comparer, depotSim } from './depot-sim';
import { assembler, valeursPeriode } from './jamais-vu-sim';
import { bilanZone, bornesMois, type FichierMois, type GroupeMois } from './mois-annee';

/** Chaque mois de l'année racontée, carré SIM par carré (8 km), face à la normale 1991-2020 et à tous les mêmes mois depuis 1959. */
interface Prepare {
  annee: number;
  premiere: number;
  x: number[];
  y: number[];
  deps: string[];
  mois: { du: string; au: string; entier: boolean; t: number[]; p: number[]; groupesT: GroupeMois[]; groupesP: GroupeMois[] }[];
}
let pret: { maj: string; valeur: Promise<Prepare> } | null = null;
const depot = depotSim(process.env.CUMULS_URL || 'https://data.alertes-meteo.com/cumuls-sim2', 'Mois par mois', () => {});

async function preparer(n: number, origine: number, fin: string): Promise<Prepare> {
  const g = await depot.grille(n);
  const { annee, mois } = bornesMois(fin);
  // Un mois après l'autre : quelques fichiers (3 Mo chacun) en mémoire à la fois.
  const lus = new Map<string, Promise<Int32Array>>();
  const lire = (dossier: string) => (cle: string) => {
    const nom = `${dossier}/${cle}.bin.gz`;
    let f = lus.get(nom);
    if (!f) {
      f = depot.binaire(nom).then((b) => assembler(new Uint8Array(b)));
      lus.set(nom, f);
      while (lus.size > 6) lus.delete(lus.keys().next().value!);
    }
    return f;
  };
  const r: Prepare['mois'] = [];
  let premiere = 0;
  for (const m of mois) {
    const [t, p] = await Promise.all([valeursPeriode('moy', m.du, m.au, origine, n, lire('t')), valeursPeriode('pluie', m.du, m.au, origine, n, lire('rr'))]);
    if (t.premiere !== p.premiere) throw new Error('Mois par mois : années différentes');
    premiere = t.premiere;
    const [ct, cp] = [comparer(t.v, n, premiere, annee, g.deps), comparer(p.v, n, premiere, annee, g.deps)];
    r.push({
      ...m,
      t: ct.mailles.valeur.map((v, i) => Math.round((v - ct.mailles.normale[i]) / 100)),
      p: cp.mailles.valeur.map((v, i) => Math.min(999, Math.round((v / Math.max(1, cp.mailles.normale[i]) - 1) * 100))),
      groupesT: ct.groupes, groupesP: cp.groupes,
    });
  }
  return { annee, premiere, x: g.x, y: g.y, deps: g.deps, mois: r };
}

export async function preparerMois(): Promise<Prepare> {
  const ix = await depot.index();
  if (pret?.maj !== ix.maj) {
    const avant = pret;
    const valeur = preparer(ix.mailles, ix.premiere, ix.fin);
    pret = { maj: ix.maj, valeur };
    // Calcul raté : le précédent reste, nouvel essai à la prochaine demande.
    valeur.catch(() => (pret = avant));
  }
  return pret!.valeur;
}

/** `deps` nul : toute la France. `leger` : les chiffres de la zone, sans les carrés. */
export async function moisDeZone(deps: Set<string> | null, leger: boolean): Promise<FichierMois | null> {
  const d = await preparerMois();
  const dedans = (s: string) => !!s && (!deps || s.split(' ').some((c) => deps.has(c)));
  const garde = d.deps.flatMap((s, i) => (dedans(s) ? [i] : []));
  if (!garde.length) return null;
  const choisir = (v: number[]) => (leger ? [] : garde.map((i) => v[i]));
  return {
    annee: d.annee, premiere: d.premiere, x: choisir(d.x), y: choisir(d.y),
    mois: d.mois.map((m) => ({ du: m.du, au: m.au, entier: m.entier, t: choisir(m.t), p: choisir(m.p), ...bilanZone(m.groupesT.filter((g) => dedans(g.deps)), m.groupesP.filter((g) => dedans(g.deps)), d.annee, d.premiere) })),
  };
}
