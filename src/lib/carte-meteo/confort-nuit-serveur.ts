import 'server-only';
import { lecteurPrevisions, type BasePrevisions, type FichierCommunes } from './base-previsions';
import type { NuitPrevue, PointNuit } from './confort-nuit';
import { instantParis, jourParis } from './obs-pictos';
import { ajouterJours } from './pluie-totale';

/** Température de chaque nuit (22 h à 8 h) : AROME 0,01° (deux jours) puis ARPEGE 0,1° (quatre jours), une commune (la plus peuplée) par carré d'environ 10 km. */
const H = 3_600_000;
type Modele = 'arome' | 'arpege';
const LIBELLES: Record<Modele, string> = { arome: 'AROME 0,01°', arpege: 'ARPEGE 0,1°' };
type Point = Pick<PointNuit, 'nom' | 'dep' | 'lat' | 'lon' | 'alt' | 'hab'> & { nuits: Record<string, [coucher: number, mini: number, lourde: 0 | 1] | null> };
/** Point de rosée moyen (°C) à partir duquel l'air paraît lourd. */
const LOURD = 18;

export function pointsNuit(f: FichierCommunes, dep: string): { points: Point[]; jours: string[] } {
  const [iT, iTd] = ['temperature_c', 'dewpoint_c'].map((n) => f.columns.values.indexOf(n));
  if (iT < 0 || iTd < 0) throw new Error(`nuit : colonnes absentes (${dep})`);
  const t = f.forecast.map(([x]) => Date.parse(x));
  const nuits: { j: string; coucher: number; k: number[] }[] = [];
  for (let j = ajouterJours(jourParis(t[0]), -1); j < jourParis(t[t.length - 1]); j = ajouterJours(j, 1)) {
    const [debut, coucher, fin] = [instantParis(j, 22), instantParis(j, 23), instantParis(ajouterJours(j, 1), 8)];
    if (t[0] <= coucher && t[t.length - 1] >= fin - H) nuits.push({ j, coucher, k: t.flatMap((x, k) => (x >= debut && x <= fin ? [k] : [])) });
  }
  const carres = new Map<string, FichierCommunes['communes'][number]>();
  for (const c of f.communes) {
    const cle = `${Math.floor(c[4] / 0.09)}|${Math.floor(c[5] / 0.125)}`;
    const deja = carres.get(cle);
    if (!deja || c[3] > deja[3]) carres.set(cle, c);
  }
  const points = [...carres.values()].map((c): Point => ({
    nom: c[1], dep, lat: Math.round(c[4] * 1000) / 1000, lon: Math.round(c[5] * 1000) / 1000, alt: Math.round(f.points?.[c[6]]?.[3] ?? 0), hab: c[3],
    nuits: Object.fromEntries(nuits.map(({ j, coucher, k }): [string, [number, number, 0 | 1] | null] => {
      const h = k.flatMap((x) => {
        const [temp, rosee] = [f.forecast[x][1][c[6]]?.[iT], f.forecast[x][1][c[6]]?.[iTd]];
        return typeof temp === 'number' ? [{ t: t[x], temp, rosee: typeof rosee === 'number' ? rosee : null }] : [];
      });
      // Sans le petit matin, le mini serait faux.
      if (!h.length || h[h.length - 1].t < coucher + 8 * H || h.length < k.length * 0.75) return [j, null];
      const soir = h.reduce((a, b) => (Math.abs(b.t - coucher) < Math.abs(a.t - coucher) ? b : a));
      const rosees = h.flatMap((x) => (x.rosee == null ? [] : [x.rosee]));
      const mini = Math.min(...h.map((x) => x.temp));
      return [j, [Math.round(soir.temp * 10) / 10, Math.round(mini * 10) / 10, rosees.length && rosees.reduce((s, x) => s + x, 0) / rosees.length >= LOURD ? 1 : 0]];
    })),
  }));
  return { points, jours: nuits.map((n) => n.j) };
}
const lecteur = lecteurPrevisions<Point, Modele>({ nom: 'confort-nuit', version: 1, ageMax: 36 * H, resumer: pointsNuit });

export function reponseNuit(prets: { modele: Modele; base: Pick<BasePrevisions<Point>, 'passage' | 'jours' | 'points'> }[], demande: string, maintenant: number): NuitPrevue | null {
  // Dès 5 h, la nuit est presque finie : on passe à la suivante.
  const jours = [...new Set(prets.flatMap((p) => p.base.jours))].filter((j) => instantParis(ajouterJours(j, 1), 5) > maintenant).sort().slice(0, 4);
  const jour = jours.includes(demande) ? demande : jours[0];
  const [choix, secours] = prets.filter((p) => p.base.jours.includes(jour)).map((p) => {
    const deps = new Map<string, PointNuit[]>();
    for (const { nuits, ...x } of p.base.points) {
      const n = nuits[jour];
      if (!n) continue;
      if (!deps.has(x.dep)) deps.set(x.dep, []);
      deps.get(x.dep)!.push({ ...x, coucher: n[0], mini: n[1], lourde: n[2] === 1 });
    }
    return { ...p, deps };
  });
  if (!jour || !choix) return null;
  // Un département incomplet (communes absentes du fichier AROME) est pris en entier dans l'autre modèle.
  const points = [...new Set([...choix.deps.keys(), ...(secours?.deps.keys() ?? [])])].flatMap((d) => {
    const [a, b] = [choix.deps.get(d) ?? [], secours?.deps.get(d) ?? []];
    return a.length < b.length * 0.9 ? b : a;
  });
  return points.length < 1000 ? null : { jour, jours, modele: LIBELLES[choix.modele], passage: choix.base.passage.split('|')[0], points };
}
export async function nuitPrevue(demande = ''): Promise<NuitPrevue | null> {
  const [arome, arpege] = await Promise.all((['arome', 'arpege'] as const).map((m) => lecteur.lire(m).catch((e: Error) => (console.error('Confort de la nuit', m, e.message), null))));
  return reponseNuit([...(arome ? [{ modele: 'arome' as const, base: arome }] : []), ...(arpege ? [{ modele: 'arpege' as const, base: arpege }] : [])], demande, Date.now());
}
export async function preparerNuit(): Promise<void> {
  for (const m of ['arome', 'arpege'] as const) await lecteur.preparer(m);
}
