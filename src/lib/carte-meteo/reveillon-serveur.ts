import 'server-only';
import { lecteurPrevisions, type BasePrevisions, type FichierCommunes } from './base-previsions';
import { instantParis, jourParis } from './obs-pictos';
import { ajouterJours } from './pluie-totale';
import { cielSoir, type CielSoir, type PointSoir, type SoireePrevue } from './reveillon';
import { partSoleil } from './soleil-week-end';

/** Soirées du 24 et du 31 décembre (19 h à 1 h) : AROME 0,01° (deux jours), ARPEGE 0,1° (quatre jours) puis CEP (quinze jours), une commune (la plus peuplée) par carré d'environ 10 km. */
const H = 3_600_000;
type Modele = 'arome' | 'arpege' | 'cep';
const MODELES: Record<Modele, Pick<SoireePrevue, 'modele' | 'source'>> = {
  arome: { modele: 'AROME 0,01°', source: 'Météo-France' }, arpege: { modele: 'ARPEGE 0,1°', source: 'Météo-France' }, cep: { modele: 'CEP', source: 'du Centre européen' },
};
type Soir = [ciel: CielSoir, minuit: number, rafale: number, vent: number];
type Point = Pick<PointSoir, 'nom' | 'dep' | 'lat' | 'lon' | 'alt' | 'hab'> & { soirs: Record<string, Soir | null> };
/** Le CEP va à quinze jours : rien à lire avant le 10 décembre, ni après le réveillon. */
export const enSaison = (jour: string) => jour.slice(5) >= '12-10' && jour.slice(5) <= '12-31';

/** `neigeAPart` : ARPEGE et AROME donnent la neige à part de la pluie ; le CEP les compte ensemble. */
export function pointsSoir(f: FichierCommunes, dep: string, neigeAPart: boolean): { points: Point[]; jours: string[] } {
  const [iT, iC, iB, iM, iHaut, iP, iS, iV, iR] = ['temperature_c', 'cloud_cover_pct', 'cloud_low_pct', 'cloud_mid_pct', 'cloud_high_pct', 'precipitation_mm', 'snowfall_mm', 'wind_speed_kmh', 'wind_gust_kmh'].map((n) => f.columns.values.indexOf(n));
  if (iT < 0 || iC < 0 || iP < 0 || iR < 0) throw new Error(`réveillon : colonnes absentes (${dep})`);
  const t = f.forecast.map(([x]) => Date.parse(x));
  const soirs: { j: string; debut: number; minuit: number; fin: number }[] = [];
  for (let j = jourParis(t[0]); j <= jourParis(t[t.length - 1]); j = ajouterJours(j, 1)) {
    if (!/12-(24|31)$/.test(j)) continue;
    const debut = instantParis(j, 19);
    if (t[0] <= debut && t[t.length - 1] >= debut + 6 * H) soirs.push({ j, debut, minuit: debut + 5 * H, fin: debut + 6 * H });
  }
  if (!soirs.length) return { points: [], jours: [] };
  const carres = new Map<string, FichierCommunes['communes'][number]>();
  for (const c of f.communes) {
    const cle = `${Math.floor(c[4] / 0.09)}|${Math.floor(c[5] / 0.125)}`;
    const deja = carres.get(cle);
    if (!deja || c[3] > deja[3]) carres.set(cle, c);
  }
  const lire = (v: (number | null)[] | undefined, i: number) => (i >= 0 && typeof v?.[i] === 'number' ? (v[i] as number) : null);
  const points = [...carres.values()].map((c): Point => ({
    nom: c[1], dep, lat: Math.round(c[4] * 1000) / 1000, lon: Math.round(c[5] * 1000) / 1000, alt: Math.round(f.points?.[c[6]]?.[3] ?? 0), hab: c[3],
    soirs: Object.fromEntries(soirs.map(({ j, debut, minuit, fin }): [string, Soir | null] => {
      const h = f.forecast.flatMap(([, valeurs], k) => {
        if (t[k] < debut || t[k] > fin) return [];
        const v = valeurs[c[6]];
        const neige = Math.max(0, lire(v, iS) ?? 0);
        const pluie = Math.max(0, (lire(v, iP) ?? 0) - (neigeAPart ? 0 : neige));
        return [{ t: t[k], temp: lire(v, iT), degage: partSoleil({ total: lire(v, iC), bas: lire(v, iB), moyens: lire(v, iM), hauts: lire(v, iHaut) }), pluie, neige, vent: lire(v, iV), rafale: lire(v, iR) }];
      });
      const temps = h.filter((x) => x.temp != null);
      const [avant, apres] = [temps.filter((x) => x.t <= minuit).at(-1), temps.find((x) => x.t >= minuit)];
      const degages = h.flatMap((x) => (x.degage == null ? [] : [x.degage]));
      const rafales = h.flatMap((x) => (x.rafale == null ? [] : [x.rafale]));
      if (!avant || !apres || degages.length < 2 || rafales.length < 2) return [j, null];
      const t0 = apres.t === avant.t ? avant.temp! : avant.temp! + ((apres.temp! - avant.temp!) * (minuit - avant.t)) / (apres.t - avant.t);
      // La pluie d'une échéance est tombée avant elle : celle de 19 h est de l'après-midi.
      const tombe = h.filter((x) => x.t > debut);
      const somme = (cle: 'pluie' | 'neige') => tombe.reduce((s, x) => s + x[cle], 0);
      const vents = h.flatMap((x) => (x.vent == null ? [] : [x.vent]));
      const moyenne = (l: number[]) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : 0);
      return [j, [cielSoir(moyenne(degages), somme('pluie'), somme('neige'), t0), Math.round(t0 * 10) / 10, Math.round(Math.max(...rafales) / 5) * 5, Math.round(moyenne(vents))]];
    })),
  }));
  return { points, jours: soirs.map((s) => s.j) };
}

const lecteurs = {
  france: lecteurPrevisions<Point, 'arome' | 'arpege'>({ nom: 'reveillon', version: 1, ageMax: 36 * H, resumer: (f, d) => pointsSoir(f, d, true) }),
  cep: lecteurPrevisions<Point, 'cep'>({ nom: 'reveillon', version: 1, ageMax: 48 * H, resumer: (f, d) => pointsSoir(f, d, false) }),
};

/** Le modèle le plus fin qui couvre la soirée ; un département incomplet est pris en entier dans le suivant. */
export function reponseSoir(prets: { modele: Modele; base: Pick<BasePrevisions<Point>, 'passage' | 'jours' | 'points'> }[], demande: string, maintenant: number): SoireePrevue | null {
  const jours = [...new Set(prets.flatMap((p) => p.base.jours))].filter((j) => instantParis(j, 19) + 6 * H > maintenant).sort();
  const jour = jours.includes(demande) ? demande : jours[0];
  const choix = prets.filter((p) => p.base.jours.includes(jour)).map((p) => {
    const deps = new Map<string, PointSoir[]>();
    for (const { soirs, ...x } of p.base.points) {
      const s = soirs[jour];
      if (s) deps.set(x.dep, [...(deps.get(x.dep) ?? []), { ...x, ciel: s[0], minuit: s[1], rafale: s[2], vent: s[3] }]);
    }
    return { ...p, deps };
  });
  if (!jour || !choix.length) return null;
  const [a, b] = choix;
  const points = [...new Set(choix.flatMap((c) => [...c.deps.keys()]))].flatMap((d) => {
    const [x, y] = [a.deps.get(d) ?? [], b?.deps.get(d) ?? []];
    return x.length < y.length * 0.9 ? y : x;
  });
  return points.length < 1000 ? null : { jour, jours, ...MODELES[a.modele], passage: a.base.passage.split('|')[0], points };
}
const lire = (m: Modele) => (m === 'cep' ? lecteurs.cep.lire('cep') : lecteurs.france.lire(m));
export async function soireePrevue(demande = ''): Promise<SoireePrevue | null> {
  if (!enSaison(jourParis(Date.now() - 2 * H))) return null;
  const bases = await Promise.all((['arome', 'arpege', 'cep'] as const).map(async (modele) => {
    const base = await lire(modele).catch((e: Error) => (console.error('Réveillon', modele, e.message), null));
    return base ? [{ modele, base }] : [];
  }));
  return reponseSoir(bases.flat(), demande, Date.now());
}
export async function preparerReveillon(): Promise<void> {
  if (!enSaison(jourParis(Date.now()))) return;
  await lecteurs.france.preparer('arome');
  await lecteurs.france.preparer('arpege');
  await lecteurs.cep.preparer('cep');
}
