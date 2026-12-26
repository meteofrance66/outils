import 'server-only';
import { lecteurPrevisions, type BasePrevisions, type FichierCommunes } from './base-previsions';
import { givreNuit, type GivrePrevu, type NiveauGivre, type PointGivre } from './gelee-blanche';
import { instantParis, jourParis } from './obs-pictos';
import { ajouterJours } from './pluie-totale';
import type { HeurePrevue } from './verglas';

/** Givre de chaque matin : AROME 0,01° (deux jours) puis ARPEGE 0,1° (quatre jours), une commune (la plus peuplée) par carré d'environ 10 km. */
const H = 3_600_000;
type Modele = 'arome' | 'arpege';
const LIBELLES: Record<Modele, string> = { arome: 'AROME 0,01°', arpege: 'ARPEGE 0,1°' };
type Point = Pick<PointGivre, 'nom' | 'dep' | 'lat' | 'lon' | 'alt' | 'hab'> & { matins: Record<string, [NiveauGivre, number] | null> };

export function pointsGivre(f: FichierCommunes, dep: string): { points: Point[]; jours: string[] } {
  const [iT, iTd, iB, iM, iHaut, iC, iV] = ['temperature_c', 'dewpoint_c', 'cloud_low_pct', 'cloud_mid_pct', 'cloud_high_pct', 'cloud_cover_pct', 'wind_speed_kmh'].map((n) => f.columns.values.indexOf(n));
  if (iT < 0 || iTd < 0) throw new Error(`givre : colonnes absentes (${dep})`);
  const t = f.forecast.map(([x]) => Date.parse(x));
  const nuits: { j: string; debut: number; matin: number; fin: number }[] = [];
  // Nuits couvertes au moins de 21 h à 9 h.
  for (let j = jourParis(t[0]); j <= jourParis(t[t.length - 1]); j = ajouterJours(j, 1)) {
    const veille = ajouterJours(j, -1);
    if (t[0] <= instantParis(veille, 21) && t[t.length - 1] >= instantParis(j, 9)) nuits.push({ j, debut: instantParis(veille, 18), matin: instantParis(j, 6), fin: instantParis(j, 9) });
  }
  const carres = new Map<string, FichierCommunes['communes'][number]>();
  for (const c of f.communes) {
    const cle = `${Math.floor(c[4] / 0.09)}|${Math.floor(c[5] / 0.125)}`;
    const deja = carres.get(cle);
    if (!deja || c[3] > deja[3]) carres.set(cle, c);
  }
  const lire = (v: (number | null)[] | undefined, i: number) => (i >= 0 && typeof v?.[i] === 'number' ? (v[i] as number) : null);
  const points = [...carres.values()].map((c): Point => {
    const heures = f.forecast.map(([, valeurs], k): HeurePrevue => {
      const v = valeurs[c[6]];
      const [bas, moyens] = [lire(v, iB), lire(v, iM)];
      return { t: t[k], temp: lire(v, iT), rosee: lire(v, iTd), humidite: null, pluie: null, neige: null, nuagesBas: bas == null && moyens == null ? lire(v, iC) : Math.max(bas ?? 0, moyens ?? 0), nuagesHauts: lire(v, iHaut), vent: lire(v, iV), visibilite: null };
    });
    const matins = nuits.map(({ j, debut, matin, fin }): [string, [NiveauGivre, number] | null] => {
      const g = givreNuit(heures.filter((h) => h.t >= debut && h.t <= fin), c[4], c[5], matin);
      return [j, g && [g.givre, Math.round(g.mini * 10) / 10]];
    });
    return { nom: c[1], dep, lat: Math.round(c[4] * 1000) / 1000, lon: Math.round(c[5] * 1000) / 1000, alt: Math.round(f.points?.[c[6]]?.[3] ?? 0), hab: c[3], matins: Object.fromEntries(matins) };
  });
  return { points, jours: nuits.map((n) => n.j) };
}

const lecteur = lecteurPrevisions<Point, Modele>({ nom: 'gelee-blanche', version: 2, ageMax: 36 * H, resumer: pointsGivre });

export function reponseGivre(prets: { modele: Modele; base: Pick<BasePrevisions<Point>, 'passage' | 'jours' | 'points'> }[], demande: string, maintenant: number): GivrePrevu | null {
  // Dès 10 h, on passe au matin suivant.
  const jours = [...new Set(prets.flatMap((p) => p.base.jours))].filter((j) => instantParis(j, 10) > maintenant).sort().slice(0, 4);
  const jour = jours.includes(demande) ? demande : jours[0];
  const [choix, secours] = prets.filter((p) => p.base.jours.includes(jour)).map((p) => {
    const deps = new Map<string, PointGivre[]>();
    for (const { matins, ...x } of p.base.points) {
      const m = matins[jour];
      if (m) deps.set(x.dep, [...(deps.get(x.dep) ?? []), { ...x, givre: m[0], mini: m[1] }]);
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
export async function givrePrevu(demande = ''): Promise<GivrePrevu | null> {
  const [arome, arpege] = await Promise.all((['arome', 'arpege'] as const).map((m) => lecteur.lire(m).catch((e: Error) => (console.error('Gelée blanche', m, e.message), null))));
  return reponseGivre([...(arome ? [{ modele: 'arome' as const, base: arome }] : []), ...(arpege ? [{ modele: 'arpege' as const, base: arpege }] : [])], demande, Date.now());
}
/** Saison du givre (octobre à mai) : les nouvelles prévisions sont lues d'avance. */
export async function preparerGivre(): Promise<void> {
  if ([6, 7, 8, 9].includes(new Date().getUTCMonth() + 1)) return;
  for (const m of ['arome', 'arpege'] as const) await lecteur.preparer(m);
}
