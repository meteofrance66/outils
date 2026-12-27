import 'server-only';
import { lecteurPrevisions, type BasePrevisions, type FichierCommunes } from './base-previsions';
import { communesCarte, lieuCommune } from './brouillard-serveur';
import { MATIN_DEHORS, SOIR_DEHORS, type DehorsPrevu, type PointDehors, type TempsDehors } from './dehors';
import { instantParis, jourParis } from './obs-pictos';
import { ajouterJours } from './pluie-totale';

/** Temps de la journée (9 h à 19 h) : AROME 0,01° (deux jours) puis ARPEGE 0,1° (quatre jours). */
const H = 3_600_000;
type Modele = 'arome' | 'arpege';
const LIBELLES: Record<Modele, string> = { arome: 'AROME 0,01°', arpege: 'ARPEGE 0,1°' };
type Point = Omit<PointDehors, 'temps'> & { j: Record<string, TempsDehors | null> };

export function dehorsDepartement(f: FichierCommunes, dep: string): { points: Point[]; jours: string[] } {
  const [iT, iP, iR, iC, iH, iO] = ['temperature_c', 'precipitation_mm', 'wind_gust_kmh', 'cloud_cover_pct', 'humidity_pct', 'thunder_risk_code'].map((n) => f.columns.values.indexOf(n));
  if ([iT, iP, iR, iC, iH].some((i) => i < 0)) throw new Error(`activités : colonnes absentes (${dep})`);
  const t = f.forecast.map(([x]) => Date.parse(x));
  const jours: { d: string; k: number[] }[] = [];
  for (let d = jourParis(t[0]); instantParis(d, SOIR_DEHORS) <= t[t.length - 1]; d = ajouterJours(d, 1)) {
    // Un jour déjà entamé dans le fichier ne donnerait qu'un bout de journée.
    if (t[0] <= instantParis(d, MATIN_DEHORS + 1)) jours.push({ d, k: t.flatMap((x, k) => (x > instantParis(d, MATIN_DEHORS) && x <= instantParis(d, SOIR_DEHORS) ? [k] : [])) });
  }
  const heure = (x: number) => Number(new Date(x).toLocaleString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }));
  const points = communesCarte(f, dep).map((c): Point => {
    const j = Object.fromEntries(jours.map(({ d, k }): [string, TempsDehors | null] => {
      const serie = (i: number) => k.flatMap((x): [number, number][] => {
        const v = i < 0 ? null : f.forecast[x][1][c[6]]?.[i];
        return typeof v === 'number' ? [[v, x]] : [];
      });
      const [T, P, R, C, U, O] = [iT, iP, iR, iC, iH, iO].map(serie);
      if ([T, P, R, C, U].some((l) => !l.length || l.length < k.length * 0.75)) return [d, null];
      const max = (l: [number, number][]) => l.reduce((m, x) => (x[0] > m[0] ? x : m));
      const somme = (l: [number, number][]) => l.reduce((s, x) => s + x[0], 0);
      const raf = max(R);
      return [d, [Math.round(max(T)[0] * 10) / 10, Math.round(somme(P) * 10) / 10, Math.round(raf[0]), heure(t[raf[1]]), Math.round(somme(C) / C.length), Math.round(somme(U) / U.length), O.length ? max(O)[0] : 0]];
    }));
    return { ...lieuCommune(f, c, dep), j };
  });
  return { points, jours: jours.map((x) => x.d) };
}
const lecteur = lecteurPrevisions<Point, Modele>({ nom: 'dehors', version: 1, ageMax: 36 * H, resumer: dehorsDepartement });

export function reponseDehors(prets: { modele: Modele; base: Pick<BasePrevisions<Point>, 'passage' | 'jours' | 'points'> }[], demande: string, maintenant: number): DehorsPrevu | null {
  // Dès 16 h, on passe au jour suivant.
  const jours = [...new Set(prets.flatMap((p) => p.base.jours))].filter((j) => instantParis(j, 16) > maintenant).sort().slice(0, 4);
  const jour = jours.includes(demande) ? demande : jours[0];
  const [choix, secours] = prets.filter((p) => p.base.jours.includes(jour)).map((p) => {
    const deps = new Map<string, PointDehors[]>();
    for (const { j, ...x } of p.base.points) {
      const temps = j[jour];
      if (temps) (deps.get(x.dep) ?? deps.set(x.dep, []).get(x.dep)!).push({ ...x, temps });
    }
    return { ...p, deps };
  });
  if (!jour || !choix) return null;
  // Un département incomplet est pris en entier dans l'autre modèle.
  const points = [...new Set([...choix.deps.keys(), ...(secours?.deps.keys() ?? [])])].flatMap((d) => {
    const [a, b] = [choix.deps.get(d) ?? [], secours?.deps.get(d) ?? []];
    return a.length < b.length * 0.9 ? b : a;
  });
  return points.length < 1000 ? null : { jour, jours, modele: LIBELLES[choix.modele], passage: choix.base.passage.split('|')[0], points };
}
export async function dehorsPrevu(demande = ''): Promise<DehorsPrevu | null> {
  const [arome, arpege] = await Promise.all((['arome', 'arpege'] as const).map((m) => lecteur.lire(m).catch((e: Error) => (console.error('Activités dehors', m, e.message), null))));
  return reponseDehors([...(arome ? [{ modele: 'arome' as const, base: arome }] : []), ...(arpege ? [{ modele: 'arpege' as const, base: arpege }] : [])], demande, Date.now());
}
export async function preparerDehors(): Promise<void> {
  for (const m of ['arome', 'arpege'] as const) await lecteur.preparer(m);
}
