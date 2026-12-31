import 'server-only';
import { chargerGraph } from '@/lib/graph/source';
import { COORDS_DEPARTEMENTS } from './departements-coords';
import { normaleDuJour, type Indicateur, type JourIndicateur } from './indicateur-thermique';

/**
 * Indicateur thermique national prévu sur 10 jours.
 * Prévision : Open-Meteo (meilleur modèle disponible) au centre de chaque département. Les normales et les relevés viennent de Graph
 * (stations de basse altitude de Météo-France). Le centre d'un département de montagne est plus froid que ses stations : chaque
 * département est calé, maxi et mini, sur l'écart moyen entre ses relevés et la réanalyse d'Open-Meteo au même point sur 30 jours.
 * La France est la moyenne des départements, comme dans Graph.
 */
const PREVISION = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';
const JOURS = 10;
const CALAGE_JOURS = 30;
const DUREE_PREVISION = 3 * 3_600_000;
const DUREE_CALAGE = 24 * 3_600_000;
const NEIGE_ALTITUDE = 400;

type Quotidien = { time: string[]; temperature_2m_max: (number | null)[]; temperature_2m_min: (number | null)[]; snowfall_sum?: (number | null)[]; elevation?: number };

async function lireOpenMeteo(url: string): Promise<Quotidien[]> {
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
  const rep = (await r.json()) as unknown;
  const liste = (Array.isArray(rep) ? rep : [rep]) as { daily?: Quotidien; elevation?: number }[];
  return liste.map((x) => ({ ...(x.daily ?? { time: [], temperature_2m_max: [], temperature_2m_min: [] }), elevation: x.elevation }));
}

const pointDe = (dep: string) => COORDS_DEPARTEMENTS[dep === '20' ? '2A' : dep];
const coordonnees = (deps: string[]) => `latitude=${deps.map((d) => pointDe(d).lat).join(',')}&longitude=${deps.map((d) => pointDe(d).lon).join(',')}`;
const moyenne = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN);
const ajouter = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

let calage: { a: number; v: Map<string, { tx: number; tn: number }> } | null = null;
let memoire: { a: number; v: Indicateur } | null = null;
let enCours: Promise<Indicateur> | null = null;

/** Écarts (relevés − réanalyse) par département, sur les 30 derniers jours de relevés de Graph. */
async function calages(zones: Record<string, { jours: { d: string; tx: number | null; tn: number | null }[] }>, deps: string[], fin: string) {
  if (calage && Date.now() - calage.a < DUREE_CALAGE) return calage.v;
  const debut = ajouter(fin, -(CALAGE_JOURS - 1));
  const series = await lireOpenMeteo(`${ARCHIVE}?${coordonnees(deps)}&start_date=${debut}&end_date=${fin}&daily=temperature_2m_max,temperature_2m_min&timezone=Europe%2FParis`);
  const v = new Map<string, { tx: number; tn: number }>();
  deps.forEach((dep, k) => {
    const q = series[k];
    const obs = new Map(zones[`dep:${dep}`].jours.filter((j) => j.d >= debut && j.d <= fin).map((j) => [j.d, j]));
    const [ex, en]: [number[], number[]] = [[], []];
    q?.time.forEach((d, i) => {
      const o = obs.get(d);
      const [mx, mn] = [q.temperature_2m_max[i], q.temperature_2m_min[i]];
      if (o?.tx != null && mx != null) ex.push(o.tx - mx);
      if (o?.tn != null && mn != null) en.push(o.tn - mn);
    });
    if (ex.length >= 10 && en.length >= 10) v.set(dep, { tx: moyenne(ex), tn: moyenne(en) });
  });
  calage = { a: Date.now(), v };
  return v;
}

async function calculer(): Promise<Indicateur> {
  const g = await chargerGraph();
  if (!('donnees' in g)) throw new Error('Normales pas encore prêtes (Graph en cours de calcul).');
  const { zones, derniereDate } = g.donnees;
  const fr = zones.FR;
  if (!fr) throw new Error('Normales de la France introuvables.');
  const deps = Object.keys(zones).filter((k) => k.startsWith('dep:')).map((k) => k.slice(4)).filter((d) => pointDe(d));
  const cales = await calages(zones, deps, derniereDate).catch((e) => {
    console.error('[indicateur] calage', (e as Error).message);
    return new Map<string, { tx: number; tn: number }>();
  });
  const series = await lireOpenMeteo(`${PREVISION}?${coordonnees(deps)}&daily=temperature_2m_max,temperature_2m_min,snowfall_sum&forecast_days=${JOURS}&timezone=Europe%2FParis`);
  const parJour = new Map<string, { tx: number[]; tn: number[] }>();
  // Extrêmes des départements sur la période : mini la plus basse, maxi la plus haute, plus forte neige cumulée en plaine
  // (centre du département sous 400 m : en montagne, la neige prévue ne se compare pas à celle tombée sur les villes).
  const r1 = (x: number) => Math.round(x * 10) / 10;
  let bas: { v: number; dep: string; d: string } | null = null;
  let haut: { v: number; dep: string; d: string } | null = null;
  let neige: { cm: number; dep: string } | null = null;
  deps.forEach((dep, k) => {
    const q = series[k];
    const c = cales.get(dep) ?? { tx: 0, tn: 0 };
    const cm = (q?.snowfall_sum ?? []).reduce<number>((s, x) => s + (x ?? 0), 0);
    if (cm >= 1 && (q?.elevation ?? Infinity) <= NEIGE_ALTITUDE && (!neige || cm > neige.cm)) neige = { cm: Math.round(cm), dep };
    q?.time.forEach((d, i) => {
      const [mx, mn] = [q.temperature_2m_max[i], q.temperature_2m_min[i]];
      if (mx == null || mn == null) return;
      if (!bas || mn + c.tn < bas.v) bas = { v: r1(mn + c.tn), dep, d };
      if (!haut || mx + c.tx > haut.v) haut = { v: r1(mx + c.tx), dep, d };
      const j = parJour.get(d) ?? { tx: [], tn: [] };
      j.tx.push(mx + c.tx);
      j.tn.push(mn + c.tn);
      parJour.set(d, j);
    });
  });
  const ntx = fr.normales.tx.map((x) => x ?? NaN);
  const ntn = fr.normales.tn.map((x) => x ?? NaN);
  const jours: JourIndicateur[] = [...parJour.entries()]
    .filter(([, v]) => v.tx.length >= 60)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([d, v]) => {
      const [tx, tn] = [moyenne(v.tx), moyenne(v.tn)];
      const r = (x: number) => Math.round(x * 100) / 100;
      return { d, tx: r(tx), tn: r(tn), tm: r((tx + tn) / 2), normale: r((normaleDuJour(ntx, d) + normaleDuJour(ntn, d)) / 2) };
    });
  if (jours.length < 5) throw new Error('Prévision incomplète.');
  const cx = [...cales.values()];
  return {
    genere: new Date().toISOString(),
    calage: cx.length ? { tx: Math.round(moyenne(cx.map((c) => c.tx)) * 100) / 100, tn: Math.round(moyenne(cx.map((c) => c.tn)) * 100) / 100, departements: cx.length } : null,
    source: 'Prévision Open-Meteo (meilleur modèle disponible) calée sur les relevés de Météo-France',
    jours,
    extremes: bas && haut ? { tn: bas, tx: haut, neige } : null,
  };
}

/** L'indicateur, refait toutes les 3 heures ; l'ancien sert pendant le calcul, ou si le calcul échoue. */
export async function indicateurThermique(): Promise<Indicateur | null> {
  if (memoire && Date.now() - memoire.a < DUREE_PREVISION) return memoire.v;
  enCours ??= calculer().finally(() => (enCours = null));
  try {
    const v = await enCours;
    memoire = { a: Date.now(), v };
    return v;
  } catch (e) {
    console.error('[indicateur]', (e as Error).message);
    return memoire?.v ?? null;
  }
}
