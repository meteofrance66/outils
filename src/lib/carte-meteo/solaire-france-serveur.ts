import 'server-only';
import { calculerSolaire, PERIODES_SOLAIRE, type PeriodeSolaire, type Rayonnement, type Solaire } from './energie-solaire';
import { rayonnementStation } from './energie-solaire-serveur';
import { stationsClimat } from './fiche-climat-serveur';
import type { ReponseTemperature } from './obs-temperature';
import { ajouterJours, joursEntre } from './pluie-totale';
import { jourDeCase } from './pluie-manque';
import equipees from './rayonnement-stations.json';
import { retirerIsolees, stationSolaire } from './solaire-france';

/** Énergie solaire de toutes les stations équipées : 66 fichiers départementaux à lire, gardés trois heures ; en attendant les nouveaux, les anciens servent. */
const VALIDITE = 3 * 3_600_000;
const STATIONS_MIN = 40;
interface Serie { id: string; nom: string; dep: string; lat: number; lon: number; alt: number; brut: Rayonnement }
let lues: { a: number; series: Serie[]; max: string } | null = null;
let lecture: Promise<void> | null = null;
const cartes = new Map<string, ReponseTemperature>();

async function lireTout(): Promise<void> {
  const catalogue = new Map((await stationsClimat()).map((s) => [s[0], s]));
  const ids = Object.keys(equipees).filter((id) => catalogue.has(id)).sort();
  const lieux = equipees as unknown as Record<string, [number, number, number] | undefined>;
  const series: (Serie & { fin: string })[] = [];
  let k = 0;
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (k < ids.length) {
      const id = ids[k++];
      const [, nom, dep, alt] = catalogue.get(id)!;
      const brut = await rayonnementStation(id).catch(() => null);
      const lieu = lieux[id];
      if (!brut || !lieu) continue;
      let fin = '';
      for (const a of [...brut.keys()].sort((x, y) => y - x)) {
        const c = brut.get(a)!.findLastIndex((v) => v != null);
        if (c >= 0) {
          fin = jourDeCase(a * 366 + c);
          break;
        }
      }
      if (fin) series.push({ id, nom, dep, alt, lat: lieu[0], lon: lieu[2], brut, fin });
    }
  }));
  if (series.length < STATIONS_MIN) throw new Error(`Énergie solaire : ${series.length} stations seulement`);
  // Même dernier jour partout : celui que quatre stations sur cinq ont atteint.
  const max = series.map((s) => s.fin).sort().reverse()[Math.ceil(series.length * 0.8) - 1];
  const [an, jour] = [Number(max.slice(0, 4)), max.slice(5)];
  for (const s of series) for (const [a, l] of [...s.brut]) {
    if (a > an) s.brut.delete(a);
    else if (a === an) s.brut.set(a, l.map((v, c) => (jourDeCase(a * 366 + c).slice(5) > jour ? null : v)));
  }
  lues = { a: Date.now(), series: series.filter((s) => joursEntre(s.fin, max) <= 3), max };
  cartes.clear();
}

async function series() {
  if (!lues || Date.now() - lues.a > VALIDITE) {
    lecture ??= lireTout().finally(() => {
      lecture = null;
    });
    if (!lues) await lecture;
    else lecture.catch(() => {
      // En panne : les relevés d'avant servent encore dix minutes.
      if (lues) lues.a = Date.now() - VALIDITE + 600_000;
    });
  }
  return lues!;
}

/** `demande` : « janv », « 12m », « 3m » ou une année ; nul quand trop peu de stations ont mesuré la période. */
export async function solaireFrance(demande: string): Promise<ReponseTemperature | null> {
  const { series: toutes, max } = await series();
  const annee = /^(19|20)\d\d$/.test(demande) ? Number(demande) : null;
  const periode: PeriodeSolaire = annee ? 'janv' : PERIODES_SOLAIRE.find((p) => p.id === demande)?.id ?? 'janv';
  const cle = `${periode}-${annee ?? ''}`;
  const connue = cartes.get(cle);
  if (connue) return connue;
  const calcules: { s: Solaire; lat: number; lon: number }[] = [];
  for (const { brut, lat, lon, ...station } of toutes) {
    const s = calculerSolaire(station, lat, brut, periode, annee);
    if (s && s !== 'douteux') calcules.push({ s, lat, lon });
    // Laisse passer les autres visiteurs entre deux stations.
    await new Promise((r) => setImmediate(r));
  }
  // Une station en panne cette année montre la précédente : pas sur la même carte.
  const parDebut = new Map<string, number>();
  for (const { s } of calcules) parDebut.set(s.du, (parDebut.get(s.du) ?? 0) + 1);
  const du = [...parDebut].sort((a, b) => b[1] - a[1])[0]?.[0];
  const retenus = calcules.filter(({ s }) => joursEntre(s.du, du!) ** 2 <= 9);
  if (retenus.length < STATIONS_MIN || (annee && retenus[0].s.annee !== annee)) return null;
  const { gardees, ecartees } = retirerIsolees(retenus.map(({ s, lat, lon }) => stationSolaire(s, lat, lon)), periode === '3m');
  const modele = retenus.find(({ s }) => s.du === du)!.s;
  const au = retenus.map(({ s }) => s.au).sort().at(-1)!;
  const parAnnee = new Map<number, number>();
  for (const { s } of retenus) for (const a of s.annees) parAnnee.set(a, (parAnnee.get(a) ?? 0) + 1);
  const r: ReponseTemperature = {
    majA: null, mode: 'direct', jour: au, debut: `${du}T00:00:00Z`, jusqua: `${ajouterJours(au, 1)}T00:00:00Z`, complete: true, ecartees, stations: gardees,
    solaire: { du: du!, au, min: '1991-01-01', max, periode, annee: modele.annee, enCours: modele.enCours, annees: [...parAnnee].filter(([, n]) => n >= STATIONS_MIN).map(([a]) => a).sort((a, b) => b - a) },
  };
  if (cartes.size >= 40) cartes.delete(cartes.keys().next().value!);
  cartes.set(cle, r);
  return r;
}
