import 'server-only';
import { getSix, getSnapshot } from '@/lib/obs/store';
import { cleVille as cle, mesureDeVille, type DeuxJours, type Ville2J } from './deux-jours';
import { extremesQuotidiens, maximales6h } from './extremes-mois';
import { depStation } from './stations-bilan';
import { temperaturesObservees, type ReleveTemperature } from './obs-temperature';
import { ajouterJours, aujourdhuiParis } from './previsions-modeles';
import { modelesDuJour, moyenne, NOMS, villesDuPremier } from './semaine';
import { VILLES_REPERES } from './villes-coords';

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

type LireMesures = (mode: 'maxi' | 'mini', date: string, jour: 0 | -1 | -2) => Promise<ReleveTemperature[]>;
const mesuresDuDirect: LireMesures = async (mode, date, jour) => {
  const snap = await getSnapshot().catch(() => null);
  if (!snap) return [];
  if (jour === -2) {
    // Les relevés en mémoire ne remontent pas à l'avant-veille : ses valeurs viennent de l'archive, stations complètes seulement.
    const stations = snap.stations.filter((s) => s.lat != null && s.lon != null && s.kind !== 'amateur');
    const lieux = stations.map((s) => ({ id: s.id, lat: s.lat!, lon: s.lon!, alt: s.alt ?? null, dep: s.id.slice(0, 2) }));
    const valeurs = mode === 'maxi' ? await maximales6h(date, lieux) : (await extremesQuotidiens([date], Date.now(), lieux, 'tn', true))[0].valeurs;
    return stations.flatMap((s): ReleveTemperature[] => {
      const v = valeurs?.get(s.id);
      return v == null ? [] : [{ id: s.id, nom: s.name, dep: depStation(s.dept, s.lat!), lat: s.lat!, lon: s.lon!, alt: s.alt ?? null, v, h: null, exacte: false }];
    });
  }
  // Maximale : la journée de Météo-France (6 h à 6 h UTC), comme les cartes ; avant 7 h, celle d'hier n'est pas finie : la journée civile.
  let r = temperaturesObservees(snap, getSix(), mode, jour, mode === 'maxi' ? '6-6' : '0-24');
  if (r?.jour !== date && jour === -1) r = temperaturesObservees(snap, getSix(), mode, jour);
  return r?.jour === date ? r.stations : [];
};

/**
 * Températures de deux jours qui se suivent, à partir du jour J + `decalage` (de −2 à 1). Un jour passé : les mesures. Le jour même : la
 * mesure une fois l'heure de l'extrême passée (17 h pour la maximale, 9 h pour la minimale), avant, la plus forte de la mesure et de la prévision.
 */
export async function deuxJours(deps: string[], decalage: -2 | -1 | 0 | 1, mesures: LireMesures = mesuresDuDirect): Promise<DeuxJours> {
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
  // Deux jours passés : la prévision du jour ne sert qu'à donner la liste des villes.
  const prevus = jours.filter((j) => j >= aujourdhui);
  if (!prevus.length) prevus.push(aujourdhui);
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let dep = file.shift(); dep; dep = file.shift()) parDep.set(dep, await villesPrevues(dep, prevus, modeles).catch(() => []));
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
    const rang = j === aujourdhui ? 0 : j === ajouterJours(aujourdhui, -1) ? -1 : -2;
    const [x, n] = await Promise.all([mesures('maxi', j, rang), mesures('mini', j, rang)]);
    // Relevés du jour en panne : la journée est annoncée comme une prévision, jamais comme une mesure.
    if (j === aujourdhui && (!x.length || !n.length)) heure = 0;
    return { x, n };
  }));
  // Deux jours mesurés : la même station pour les deux, sinon l'écart mélangerait deux lieux.
  for (const m of ['x', 'n'] as const) if (obs[0][m].length && obs[1][m].length) {
    const [a, b] = obs.map((o) => new Set(o[m].map((s) => s.id)));
    for (const o of obs) o[m] = o[m].filter((s) => a.has(s.id) && b.has(s.id));
  }
  const valeur = (v: Ville, i: 0 | 1, m: 'x' | 'n'): number | null => {
    const prevu = v.prevu.get(jours[i])?.[m] ?? null;
    if (jours[i] > aujourdhui) return prevu;
    const vu = mesureDeVille(obs[i][m], v);
    if (jours[i] < aujourdhui || heure >= (m === 'x' ? 17 : 9)) return vu;
    return vu == null ? prevu : prevu == null ? vu : m === 'x' ? Math.max(vu, prevu) : Math.min(vu, prevu);
  };
  const noms = new Set<string>();
  const liste = villes.flatMap((v): Ville2J[] => {
    if (noms.has(v.nom)) return [];
    noms.add(v.nom);
    return [{ nom: v.nom, dep: v.dep, x: [valeur(v, 0, 'x'), valeur(v, 1, 'x')], n: [valeur(v, 0, 'n'), valeur(v, 1, 'n')] }];
  });
  return { jours, aujourdhui, heure, modeles: jours[1] < aujourdhui ? [] : [...modeles], villes: liste };
}
