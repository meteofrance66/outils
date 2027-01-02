import 'server-only';
import { comparer, depotSim, placeNormale } from './depot-sim';
import type { ReponseTemperature } from './obs-temperature';
import { ajouterJours } from './pluie-totale';

/**
 * Humidité des sols de chaque maille SIM de Météo-France, un jour donné, et la même date de toutes les années depuis 1959 : un fichier par jour du
 * calendrier, préparé chaque nuit sur le VPS (scripts/vagues-sim2/sols.py). Les derniers demandés restent en mémoire. La place du jour parmi
 * les années de la normale (1991-2020) donne les classes du bulletin de situation hydrologique de Météo-France.
 */
const VIDE = -32768;
/** Cartes gardées en mémoire (environ 1 Mo chacune). */
const MAX_CARTES = 12;
const cartes = new Map<string, ReponseTemperature>();
const depot = depotSim(process.env.SOLS_URL || 'https://data.alertes-meteo.com/sols-sim2', 'Humidité des sols', () => cartes.clear());

/** Une ligne de `n` valeurs par année depuis `premiere`. */
async function lireJour(cle: string, n: number): Promise<Int16Array> {
  const v = new Int16Array(await depot.binaire(`j/${cle}.bin.gz`));
  if (!v.length || v.length % n) throw new Error(`fichier du ${cle} incohérent`);
  return v;
}

/** Le 29 février des années ordinaires manque : leur 28 février le remplace, pour comparer toutes les années. */
export function completerBissextile(jour29: Int16Array, jour28: Int16Array, n: number): Int16Array {
  const v = jour29.slice();
  for (let k = 0; k < v.length; k += n) if (v[k] === VIDE) v.set(jour28.subarray(k, k + n), k);
  return v;
}

/** Jour demandé (AAAA-MM-JJ), ramené aux jours disponibles ; sinon le dernier connu. */
export async function humiditeDesSols(demande: string): Promise<ReponseTemperature> {
  const ix = await depot.index();
  const valide = /^\d{4}-\d{2}-\d{2}$/.test(demande) && !Number.isNaN(Date.parse(`${demande}T00:00:00Z`)) && ajouterJours(demande, 0) === demande;
  const jour = !valide || demande > ix.fin ? ix.fin : demande < ix.debut ? ix.debut : demande;
  let r = cartes.get(jour);
  if (!r) {
    const n = ix.mailles;
    const cle = jour.slice(5);
    const [g, v] = await Promise.all([depot.grille(n), cle === '02-29' ? Promise.all([lireJour(cle, n), lireJour('02-28', n)]).then(([a, b]) => completerBissextile(a, b, n)) : lireJour(cle, n)]);
    const { annees, rang, groupes, mailles: { valeur, normale, bas, hauts } } = comparer(v, n, ix.premiere, Number(jour.slice(0, 4)), g.deps);
    const ref = placeNormale(v, n, ix.premiere, Number(jour.slice(0, 4)));
    r = {
      majA: ix.maj, mode: 'maxi', jour, debut: `${jour}T06:00:00Z`, jusqua: `${ajouterJours(jour, 1)}T06:00:00Z`, complete: true, stations: [], ecartees: [],
      sols: {
        jour, min: ix.debut, max: ix.fin, premiere: ix.premiere, annees, rang, groupes, periodeNormale: { debut: ref.debut, fin: ref.fin, annees: ref.annees },
        mailles: { ...g, valeur, normale, secs: bas, humides: hauts, secsNormale: ref.bas, humidesNormale: ref.hauts },
      },
    };
    if (cartes.size >= MAX_CARTES) cartes.delete(cartes.keys().next().value!);
    cartes.set(jour, r);
  }
  return r;
}
