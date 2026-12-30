import 'server-only';
import { lecteurPrevisions, type BasePrevisions, type FichierCommunes } from './base-previsions';
import { jourParis } from './obs-pictos';
import { ALTITUDE_MONTAGNE, SEUIL_NEIGE, SEUIL_PLUIE, SEUIL_VENT, jourNouvelAn, type PlusFort, type PrevisionNouvelAn } from './nouvel-an';

/**
 * Le 1er janvier qui vient, d'après ARPEGE 0,1° (quatre jours) et le CEP (quinze jours) : une commune (la plus peuplée) par carré
 * d'environ 10 km, comme les stations : rafale la plus forte de 0 h à 24 h UTC, pluie et neige fraîche de 6 h UTC à 6 h UTC le lendemain.
 */
const H = 3_600_000;
type Modele = 'arpege' | 'cep';
const NOMS: Record<Modele, string> = { arpege: 'ARPEGE 0,1°', cep: 'CEP' };
/** [nom, département, altitude du point, rafale (km/h), pluie (mm), neige fraîche (cm)] du 1er janvier. */
type Point = [nom: string, dep: string, alt: number, rafale: number | null, pluie: number | null, neige: number | null];

export function pointsJourDeLAn(f: FichierCommunes, dep: string, jour: string): { points: Point[]; jours: string[] } {
  const col = (n: string) => f.columns.values.indexOf(n);
  const [iR, iP, iF, iS] = [col('wind_gust_kmh'), col('precipitation_mm'), col('snow_fresh_cm'), col('snowfall_mm')];
  if (iR < 0 || iP < 0) throw new Error(`Nouvel An : colonnes absentes (${dep})`);
  const t = f.forecast.map(([x]) => Date.parse(x));
  const debut = Date.parse(`${jour}T00:00:00Z`);
  if (!(t[0] <= debut && t[t.length - 1] >= debut + 30 * H)) return { points: [], jours: [] };
  const carres = new Map<string, FichierCommunes['communes'][number]>();
  for (const c of f.communes) {
    const cle = `${Math.floor(c[4] / 0.09)}|${Math.floor(c[5] / 0.125)}`;
    const deja = carres.get(cle);
    if (!deja || c[3] > deja[3]) carres.set(cle, c);
  }
  const lire = (v: (number | null)[] | undefined, i: number) => (i >= 0 && typeof v?.[i] === 'number' ? (v[i] as number) : null);
  const points = [...carres.values()].map((c): Point => {
    let [rafale, pluie, neige] = [null as number | null, null as number | null, null as number | null];
    f.forecast.forEach(([, valeurs], k) => {
      const v = valeurs[c[6]];
      // Une échéance donne ce qui est tombé avant elle.
      if (t[k] > debut && t[k] <= debut + 24 * H) {
        const r = lire(v, iR);
        if (r != null) rafale = Math.max(rafale ?? 0, r);
      }
      if (t[k] > debut + 6 * H && t[k] <= debut + 30 * H) {
        const p = lire(v, iP);
        if (p != null) pluie = (pluie ?? 0) + Math.max(0, p);
        // Neige fraîche en cm ; sans elle, l'eau de la neige (environ 1 cm par mm).
        const n = iF >= 0 ? lire(v, iF) : lire(v, iS);
        if (n != null) neige = (neige ?? 0) + Math.max(0, n);
      }
    });
    return [c[1], dep, Math.round(f.points?.[c[6]]?.[3] ?? 0), rafale, pluie == null ? null : Math.round(pluie * 10) / 10, neige == null ? null : Math.round(neige * 10) / 10];
  });
  return { points, jours: [jour] };
}

const jourCible = () => jourNouvelAn(jourParis(Date.now()));
const lecteur = lecteurPrevisions<Point, Modele>({
  nom: 'nouvel-an',
  version: 1,
  ageMax: 48 * H,
  resumer: (f, d) => {
    const jour = jourCible();
    return jour ? pointsJourDeLAn(f, d, jour) : { points: [], jours: [] };
  },
});

/** Parts du vent, de la pluie et de la neige en montagne sur les points d'un modèle, et plus fortes valeurs. */
export function partsJourDeLAn(points: Point[]) {
  const part = (l: number[], seuil: number) => (l.length ? (100 * l.filter((v) => v >= seuil).length) / l.length : null);
  const fort = (i: 3 | 4 | 5, filtre: (p: Point) => boolean = () => true): PlusFort | null => {
    const m = points.filter((p) => p[i] != null && filtre(p)).reduce<Point | null>((a, p) => (!a || p[i]! > a[i]! ? p : a), null);
    return m ? [m[0].toUpperCase(), m[1], Math.round(m[i]!)] : null;
  };
  const haut = (p: Point) => p[2] >= ALTITUDE_MONTAGNE;
  return {
    vent: part(points.flatMap((p) => (p[3] == null ? [] : [p[3]])), SEUIL_VENT),
    pluie: part(points.flatMap((p) => (p[4] == null ? [] : [p[4]])), SEUIL_PLUIE),
    neige: part(points.filter(haut).flatMap((p) => (p[5] == null ? [] : [p[5]])), SEUIL_NEIGE),
    fx: fort(3), rr: fort(4), hn: fort(5, haut),
  };
}

/** Moyenne des modèles qui couvrent tout le 1er janvier ; plus fortes valeurs du plus fin d'entre eux. */
export function reponseNouvelAn(prets: { modele: Modele; base: Pick<BasePrevisions<Point>, 'passage' | 'jours' | 'points'> }[], jour: string): PrevisionNouvelAn | null {
  const bons = prets.filter((p) => p.base.jours.includes(jour) && p.base.points.length >= 1000).map((p) => ({ ...p, parts: partsJourDeLAn(p.base.points) }));
  const vent = bons.flatMap((b) => (b.parts.vent == null ? [] : [b.parts.vent]));
  const pluie = bons.flatMap((b) => (b.parts.pluie == null ? [] : [b.parts.pluie]));
  if (!vent.length || !pluie.length) return null;
  const neige = bons.flatMap((b) => (b.parts.neige == null ? [] : [b.parts.neige]));
  const moyenne = (l: number[]) => Math.round((10 * l.reduce((s, x) => s + x, 0)) / l.length) / 10;
  const fin = bons[0];
  return {
    jour,
    modeles: bons.map((b) => NOMS[b.modele]),
    passage: fin.base.passage.split('|')[0],
    vent: moyenne(vent),
    pluie: moyenne(pluie),
    neige: neige.length ? moyenne(neige) : null,
    points: fin.base.points.length,
    fx: fin.parts.fx, rr: fin.parts.rr, hn: fin.parts.hn,
  };
}

export async function previsionNouvelAn(): Promise<PrevisionNouvelAn | null> {
  const jour = jourCible();
  if (!jour) return null;
  const bases = await Promise.all((['arpege', 'cep'] as const).map(async (modele) => {
    const base = await lecteur.lire(modele).catch((e: Error) => (console.error('Nouvel An', modele, e.message), null));
    return base ? [{ modele, base }] : [];
  }));
  return reponseNouvelAn(bases.flat(), jour);
}
export async function preparerNouvelAn(): Promise<void> {
  if (!jourCible()) return;
  await lecteur.preparer('arpege');
  await lecteur.preparer('cep');
}
