import 'server-only';
import { getSix, getSnapshot } from '@/lib/obs/store';
import type { DeuxJours, Ville2J } from './deux-jours';
import { temperaturesObservees, type ReleveTemperature } from './obs-temperature';
import { ajouterJours, aujourdhuiParis } from './previsions-modeles';
import { distanceKm } from './radar';
import { modelesDuJour, moyenne, NOMS, villesDuPremier } from './semaine';
import { VILLES_REPERES } from './villes-coords';

const cle = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\bst(e?)\b/g, 'saint$1');
/** Villes des grandes zones, par importance. */
const NB_REPERES = 36;
interface Ville { nom: string; dep: string; lat: number; lon: number; alt: number | null; prevu: Map<string, { x: number | null; n: number | null }> }

/** Prévisions d'un département pour les jours voulus : moyenne des modèles fins, comme l'affiche « Météo à plusieurs jours ». */
async function villesPrevues(dep: string, dates: string[], modeles: Set<string>): Promise<Ville[]> {
  const aujourdhui = aujourdhuiParis();
  const villes = new Map<string, Ville>();
  for (const date of dates) {
    const n = Math.round((Date.parse(date) - Date.parse(aujourdhui)) / 86_400_000);
    let points = (await Promise.all(modelesDuJour(n, dep, 'melange').map((g) => villesDuPremier(g, date, dep)))).flat();
    if (!points.length) points = await villesDuPremier(['cep'], date, dep);
    const parCode = new Map<string, typeof points>();
    for (const x of points) parCode.set(x.p.code, [...(parCode.get(x.p.code) ?? []), x]);
    for (const [code, l] of parCode) {
      const p = l[0].p;
      if (p.lat == null || p.lon == null) continue;
      const v = villes.get(code) ?? { nom: p.nom, dep, lat: p.lat, lon: p.lon, alt: p.altitude ?? null, prevu: new Map() };
      v.prevu.set(date, { x: moyenne(l.map((x) => x.p.maxi)), n: moyenne(l.map((x) => x.p.mini)) });
      villes.set(code, v);
      l.forEach((x) => modeles.add(NOMS[x.modele] ?? x.modele));
    }
  }
  return [...villes.values()];
}

/** Relevé de la station qui porte le nom de la ville, sinon de la plus proche (12 km au plus, 18 si elle a le nom de la ville, et 300 m de dénivelé). */
function releve(stations: ReleveTemperature[], v: Ville): number | null {
  let mieux: { v: number; note: number } | null = null;
  for (const s of stations) {
    if (Math.abs(s.lat - v.lat) > 0.17 || Math.abs(s.lon - v.lon) > 0.26) continue;
    const km = distanceKm(v.lat, v.lon, s.lat, s.lon);
    const memeNom = ` ${cle(s.nom)} `.includes(` ${cle(v.nom)} `);
    if (km > (memeNom ? 18 : 12) || (v.alt != null && s.alt != null && Math.abs(s.alt - v.alt) > 300)) continue;
    const note = km - (memeNom ? 100 : 0);
    if (!mieux || note < mieux.note) mieux = { v: s.v, note };
  }
  return mieux?.v ?? null;
}

type LireMesures = (mode: 'maxi' | 'mini', date: string, jour: 0 | -1) => Promise<ReleveTemperature[]>;
const mesuresDuDirect: LireMesures = async (mode, date, jour) => {
  const snap = await getSnapshot().catch(() => null);
  const r = snap && temperaturesObservees(snap, getSix(), mode, jour);
  return r?.jour === date ? r.stations : [];
};

/**
 * Températures de deux jours qui se suivent, à partir du jour J + `decalage` (−1, 0 ou 1). Un jour passé : les mesures. Le jour même : la
 * mesure une fois l'heure de l'extrême passée (17 h pour la maximale, 9 h pour la minimale), avant, la plus forte de la mesure et de la prévision.
 */
export async function deuxJours(deps: string[], decalage: -1 | 0 | 1, mesures: LireMesures = mesuresDuDirect): Promise<DeuxJours> {
  const aujourdhui = aujourdhuiParis();
  let heure = Number(new Date().toLocaleString('fr-FR', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }).replace(/\D/g, ''));
  const jours: [string, string] = [ajouterJours(aujourdhui, decalage), ajouterJours(aujourdhui, decalage + 1)];
  const reperes = VILLES_REPERES.filter((v) => deps.includes(v[3])).slice(0, NB_REPERES);
  const seul = deps.length === 1;
  const petite = deps.length <= 13;
  const voulus = seul ? deps : [...new Set([...reperes.map((v) => v[3]), ...(petite ? deps : [])])];
  const modeles = new Set<string>();
  const parDep = new Map<string, Ville[]>();
  const file = [...voulus];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let dep = file.shift(); dep; dep = file.shift()) parDep.set(dep, await villesPrevues(dep, jours.filter((j) => j >= aujourdhui), modeles).catch(() => []));
  }));
  // Un seul département : ses villes. Sinon : les grandes villes de la zone, puis quelques autres de chaque département d'une région.
  const villes: Ville[] = [];
  if (seul) villes.push(...(parDep.get(deps[0]) ?? []));
  else {
    for (const [nom, , , dep] of reperes) {
      const v = parDep.get(dep)?.find((x) => cle(x.nom) === cle(nom));
      if (v) villes.push(v);
    }
    if (petite) for (let rang = 0; rang < 6; rang++) for (const dep of deps) {
      const v = parDep.get(dep)?.[rang];
      if (v && !villes.includes(v)) villes.push(v);
    }
  }
  if (!villes.length) throw new Error('Aucune prévision pour cette zone.');

  const obs = await Promise.all(jours.map(async (j) => {
    if (j > aujourdhui) return { x: [], n: [] };
    const [x, n] = await Promise.all([mesures('maxi', j, j === aujourdhui ? 0 : -1), mesures('mini', j, j === aujourdhui ? 0 : -1)]);
    // Relevés du jour en panne : la journée est annoncée comme une prévision, jamais comme une mesure.
    if (j === aujourdhui && (!x.length || !n.length)) heure = 0;
    return { x, n };
  }));
  const valeur = (v: Ville, i: 0 | 1, m: 'x' | 'n'): number | null => {
    const prevu = v.prevu.get(jours[i])?.[m] ?? null;
    if (jours[i] > aujourdhui) return prevu;
    const vu = releve(obs[i][m], v);
    if (jours[i] < aujourdhui || heure >= (m === 'x' ? 17 : 9)) return vu;
    return vu == null ? prevu : prevu == null ? vu : m === 'x' ? Math.max(vu, prevu) : Math.min(vu, prevu);
  };
  const noms = new Set<string>();
  const liste = villes.flatMap((v): Ville2J[] => {
    if (noms.has(v.nom)) return [];
    noms.add(v.nom);
    return [{ nom: v.nom, dep: v.dep, x: [valeur(v, 0, 'x'), valeur(v, 1, 'x')], n: [valeur(v, 0, 'n'), valeur(v, 1, 'n')] }];
  });
  return { jours, aujourdhui, heure, modeles: [...modeles], villes: liste };
}
