import 'server-only';
import { depuisLambert2e } from '@/lib/neige-france/donnees';
import { lecteurPrevisions, type FichierCommunes } from './base-previsions';
import { joursDemandes, type PluiePrevue, type TypeCroise } from './croise';
import { jamaisVu } from './jamais-vu-sim';
import { instantParis, jourParis } from './obs-pictos';
import type { ReponseTemperature } from './obs-temperature';
import { ajouterJours } from './pluie-totale';
import type { MaillesSols } from './sols';
import { humiditeDesSols } from './sols-sim';

/** Deux mesures croisées : température et pluie depuis 1959 (grille SIM), ou humidité des sols et pluie prévue (ARPEGE 0,1° puis CEP) ramenée sur cette grille. */
const H = 3_600_000;
type Modele = 'arpege' | 'cep';
const MODELES: Record<Modele, Pick<PluiePrevue, 'modele' | 'source'>> = { arpege: { modele: 'ARPEGE 0,1°', source: 'Météo-France' }, cep: { modele: 'CEP', source: 'Centre européen' } };

export interface PointPluie {
  lat: number;
  lon: number;
  /** Pluie et neige fondue de chaque jour (mm) ; nulles sans prévision. */
  jours: Record<string, number | null>;
}

/** Une commune par carré d'environ 10 km. ARPEGE donne la neige à part de la pluie ; le CEP les compte ensemble. */
export function pointsPluie(f: FichierCommunes, dep: string, neigeAPart: boolean): { points: PointPluie[]; jours: string[] } {
  const [iP, iS] = ['precipitation_mm', 'snowfall_mm'].map((n) => f.columns.values.indexOf(n));
  if (iP < 0) throw new Error(`pluie prévue : colonne absente (${dep})`);
  const instants = f.forecast.map(([t]) => Date.parse(t));
  const derniere = instants[instants.length - 1];
  const jours: string[] = [];
  for (let d = jourParis(instants[0]); instantParis(ajouterJours(d, 1), 0) - H <= derniere; d = ajouterJours(d, 1)) jours.push(d);
  const rang = new Map(jours.map((j, k) => [j, k]));
  // La pluie d'une échéance est tombée avant elle.
  const jourDe = instants.map((t) => rang.get(jourParis(t - 1)) ?? -1);
  const vus = new Set<string>();
  const points: PointPluie[] = [];
  for (const c of f.communes) {
    const cle = `${Math.floor(c[4] / 0.09)}|${Math.floor(c[5] / 0.125)}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    const sommes = jours.map(() => 0);
    const lues = jours.map(() => 0);
    f.forecast.forEach(([, valeurs], k) => {
      const j = jourDe[k];
      const p = valeurs[c[6]]?.[iP];
      if (j < 0 || typeof p !== 'number') return;
      const n = neigeAPart && iS >= 0 ? valeurs[c[6]]?.[iS] : null;
      sommes[j] += Math.max(0, p) + (typeof n === 'number' && n > 0 ? n : 0);
      lues[j]++;
    });
    points.push({ lat: Math.round(c[4] * 1000) / 1000, lon: Math.round(c[5] * 1000) / 1000, jours: Object.fromEntries(jours.map((j, k) => [j, lues[k] ? Math.round(sommes[k] * 100) / 100 : null])) });
  }
  return { points, jours };
}

const lecteurs = {
  arpege: lecteurPrevisions<PointPluie, 'arpege'>({ nom: 'pluie-prevue', version: 1, ageMax: 36 * H, resumer: (f, d) => pointsPluie(f, d, true) }),
  cep: lecteurPrevisions<PointPluie, 'cep'>({ nom: 'pluie-prevue', version: 1, ageMax: 48 * H, resumer: (f, d) => pointsPluie(f, d, false) }),
};
const lire = (m: Modele, attendre: boolean) => (m === 'arpege' ? lecteurs.arpege.lire('arpege', attendre) : lecteurs.cep.lire('cep', attendre));

/** Valeur de chaque lieu : moyenne des quatre points les plus proches, à 60 km au plus, pondérée par la distance ; −1 sans point. */
export function interpoler(points: { lat: number; lon: number; v: number }[], lieux: [number, number][]): number[] {
  const PAS = 0.25;
  const cases = new Map<string, typeof points>();
  for (const p of points) {
    const cle = `${Math.floor(p.lat / PAS)}|${Math.floor(p.lon / PAS)}`;
    const l = cases.get(cle);
    if (l) l.push(p);
    else cases.set(cle, [p]);
  }
  return lieux.map(([lon, lat]) => {
    const [i, j] = [Math.floor(lat / PAS), Math.floor(lon / PAS)];
    const kx = 111.2 * Math.cos((lat * Math.PI) / 180);
    const proches: { d: number; v: number }[] = [];
    // Deux cases autour (28 km au moins), trois de plus s'il n'y a rien.
    for (const r of [2, 4]) {
      if (proches.length) break;
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (const p of cases.get(`${i + a}|${j + b}`) ?? []) proches.push({ d: Math.hypot((p.lat - lat) * 111.2, (p.lon - lon) * kx), v: p.v });
    }
    const utiles = proches.filter((p) => p.d <= 60).sort((a, b) => a.d - b.d).slice(0, 4);
    if (!utiles.length) return -1;
    let somme = 0;
    let poids = 0;
    for (const { d, v } of utiles) {
      const w = 1 / (d + 2) ** 2;
      somme += v * w;
      poids += w;
    }
    return somme / poids;
  });
}

let lieuxGrille: { x: number[]; lieux: [number, number][] } | null = null;
const pluies = new Map<string, PluiePrevue>();

async function pluiePrevue({ x, y, deps }: Pick<MaillesSols, 'x' | 'y' | 'deps'>, n: number, attendre: boolean): Promise<PluiePrevue | null> {
  const maintenant = Date.now();
  const jour = jourParis(maintenant);
  const jours = joursDemandes(jour, (maintenant - instantParis(jour, 0)) / H, n);
  // Le CEP n'est lu que si ARPEGE ne va pas jusqu'au bout.
  for (const m of n > 3 ? (['cep'] as const) : (['arpege', 'cep'] as const)) {
    const base = await lire(m, attendre).catch((e: Error) => (console.error('Pluie prévue', m, e.message), null));
    if (!base || !jours.every((j) => base.jours.includes(j))) continue;
    const cle = `${m}|${base.passage}|${jours.join()}`;
    let r = pluies.get(cle);
    if (!r) {
      const points = base.points.flatMap((p) => {
        const v = jours.map((j) => p.jours[j]);
        return v.some((q) => q == null) ? [] : [{ lat: p.lat, lon: p.lon, v: v.reduce<number>((a, b) => a + b!, 0) }];
      });
      if (points.length < 1000) continue;
      if (lieuxGrille?.x !== x) lieuxGrille = { x, lieux: x.map((xi, i) => depuisLambert2e(xi, y[i])) };
      const v = interpoler(points, lieuxGrille.lieux);
      const vides = v.filter((q, i) => q < 0 && deps[i]).length;
      if (vides) console.error('Pluie prévue', m, `${vides} carrés français sans point proche`);
      r = { jours, ...MODELES[m], passage: base.passage.split('|')[0], mailles: v.map((q) => (q < 0 ? -1 : Math.round(q * 10))) };
      if (pluies.size >= 6) pluies.delete(pluies.keys().next().value!);
      pluies.set(cle, r);
    }
    return r;
  }
  return null;
}

/** `periode` : celle de « Du jamais vu » (température et pluie), ou le nombre de jours à venir (sols). Nul sans prévision. */
export async function deuxMesures(type: TypeCroise, periode: string, attendre = true): Promise<ReponseTemperature | null> {
  if (type === 'temps') {
    // Les mêmes fichiers servent souvent aux deux : l'une après l'autre.
    const t = await jamaisVu('moy', periode);
    const p = await jamaisVu('pluie', `${t.jamais!.du}_${t.jamais!.au}`);
    const { jamais, ...reste } = t;
    return { ...reste, croise: { type, t: jamais!, p: p.jamais! } };
  }
  const { sols, ...reste } = await humiditeDesSols('dernier');
  const pluie = await pluiePrevue(sols!.mailles, periode === '7' ? 7 : 3, attendre);
  // La place parmi les années de la normale ne sert qu'à la carte des sols : autant de moins à envoyer.
  const mailles = { ...sols!.mailles };
  delete mailles.secsNormale;
  delete mailles.humidesNormale;
  return pluie && { ...reste, majA: pluie.passage, croise: { type, sols: { ...sols!, mailles }, pluie } };
}

export async function preparerPluie(): Promise<void> {
  await lecteurs.arpege.preparer('arpege');
  await lecteurs.cep.preparer('cep');
}
