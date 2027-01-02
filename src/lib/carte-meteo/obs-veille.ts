import 'server-only';
import type { ObsSnapshot, SixObs } from '@/lib/obs/types';
import { buildRanking, getRanking, windows, type Ctx } from '@/lib/obs/rankings';
import { depStation } from './stations-bilan';
import { jourParis } from './obs-pictos';
import { GRANDEURS_VEILLE, type GrandeurVeille, type ReleveTemperature, type ReponseTemperature } from './obs-temperature';

/** Classement des stations de chaque grandeur (src/lib/obs/rankings.ts) : journée climatologique de la veille, 6 h UTC → 6 h UTC. */
const CLASSEMENTS: Record<GrandeurVeille, string> = { pluie: 'rr24c', rafales: 'raf-veille', soleil: 'insol-veille' };
/** Valeurs hors de ce que la France a connu : capteur défaillant, écartée. */
const PLAUSIBLE: Record<GrandeurVeille, [number, number]> = { pluie: [0, 600], rafales: [0, 320], soleil: [0, 16] };

/** Grandeurs qui ont aussi une affiche de la journée en cours (onglet « Aujourd'hui » d'Actu). */
export const GRANDEURS_DU_JOUR: GrandeurVeille[] = ['pluie', 'rafales'];

/**
 * Rafales de la journée en cours : la plus forte rafale horaire (relevés de 6 minutes) depuis minuit, heure de Paris, l'heure entamée
 * comprise (elle porte l'heure qui la termine).
 */
const rafalesDuJour = () => ({
  ...getRanking('raf-veille'),
  window: (w: ReturnType<typeof windows>) => w.sinceMidnight,
  value: (_o: unknown, w: ReturnType<typeof windows>, _n: number, c: Ctx) => {
    let best: [string, number] | undefined;
    for (const [t, v] of Object.entries(c.rafH ?? {})) if (Date.parse(t) > w.sinceMidnight.start && (!best || v > best[1])) best = [t, v];
    return best ? { value: best[1], n: 1, expected: 1, at: best[0] } : null;
  },
});

const HEURE = 3600_000;
/**
 * Vidéo heure par heure : « cumul », la rafale la plus forte (ou la pluie tombée) depuis le début, à la fin de chaque heure ;
 * « chaque », la rafale la plus forte (ou la pluie) de l'heure seule : les couleurs montent et redescendent avec le vent.
 */
export type SorteHeures = 'cumul' | 'chaque';
/** L'heure seule : une station n'est gardée que si elle donne sa valeur au moins trois heures sur quatre (sinon elle clignoterait). */
const COUVERTURE_CHAQUE = 0.75;

/**
 * Journée heure par heure, depuis minuit (journée en cours) ou de 6 h UTC à 6 h UTC (veille) : pour chaque station, la rafale la plus forte
 * ou le cumul de pluie depuis le début à la fin de chaque heure (`pas` : seulement quand la valeur change), ou la valeur de chaque heure
 * seule (« chaque » : un pas par heure relevée). Renvoie la fin de chaque heure ; pour la journée en cours, la dernière, entamée, s'arrête
 * au dernier relevé. Rien n'est compté après `fin`.
 */
function pasParHeure(snap: ObsSnapshot, grandeur: GrandeurVeille, releves: ReleveTemperature[], debut: number, jusqua: number, fin = jusqua + HEURE, sorte: SorteHeures = 'cumul'): string[] {
  const fins: number[] = [];
  for (let t = debut + HEURE; t < jusqua + HEURE; t += HEURE) fins.push(t);
  const [min, max] = PLAUSIBLE[grandeur];
  const indice = (t: number) => fins.findIndex((f) => t <= f);
  for (const r of releves) {
    const pas: [number, number, string | null][] = [];
    if (sorte === 'chaque') {
      // Valeur de l'heure seule : la rafale la plus forte relevée dans l'heure, ou la pluie tombée dans l'heure.
      const parHeure = new Map<number, [number, number]>();
      if (grandeur === 'rafales') {
        const horaires = Object.entries(snap.rafH?.[r.id] ?? {})
          .map(([t, v]) => [Date.parse(t), v] as const)
          .filter(([t, v]) => t > debut && t <= fin && v >= min && v <= max);
        const l = horaires.length ? horaires : (snap.obs[r.id] ?? []).filter((o) => o.gust != null).map((o) => [Date.parse(o.time), o.gust as number] as const).filter(([t, v]) => t > debut && t <= fin && v >= min && v <= max);
        for (const [t, v] of l) {
          const k = indice(t);
          const deja = parHeure.get(k);
          if (k >= 0 && (!deja || Math.round(v) > deja[0])) parHeure.set(k, [Math.round(v), t]);
        }
      } else {
        for (const o of snap.obs[r.id] ?? []) {
          const t = Date.parse(o.time);
          const k = o.rr1 == null || t <= debut || t > fin ? -1 : indice(t);
          if (k >= 0) parHeure.set(k, [(parHeure.get(k)?.[0] ?? 0) + Math.max(0, o.rr1 as number), t]);
        }
      }
      if (parHeure.size < Math.max(1, Math.floor(COUVERTURE_CHAQUE * fins.length))) continue;
      for (const [k, [v, t]] of [...parHeure].sort((a, b) => a[0] - b[0])) pas.push(grandeur === 'rafales' ? [k, v, new Date(t).toISOString()] : [k, Math.round(v * 10) / 10, null]);
      r.pas = pas;
      continue;
    }
    if (grandeur === 'rafales') {
      const horaires = Object.entries(snap.rafH?.[r.id] ?? {})
        .map(([t, v]) => [Date.parse(t), v] as const)
        .filter(([t, v]) => t > debut && t <= fin && v >= min && v <= max);
      // Sans rafales horaires, les messages SYNOP, comme pour la carte de la veille.
      const l = (horaires.length ? horaires : (snap.obs[r.id] ?? []).filter((o) => o.gust != null).map((o) => [Date.parse(o.time), o.gust as number] as const).filter(([t, v]) => t > debut && t <= fin && v >= min && v <= max)).sort((a, b) => a[0] - b[0]);
      let best = -1;
      for (const [t, v] of l) {
        if (Math.round(v) <= best) continue;
        best = Math.round(v);
        const k = Math.max(0, fins.findIndex((f) => t <= f));
        if (pas.length && pas[pas.length - 1][0] === k) pas.pop();
        pas.push([k, best, new Date(t).toISOString()]);
      }
    } else {
      const l = (snap.obs[r.id] ?? []).filter((o) => o.rr1 != null && Date.parse(o.time) > debut && Date.parse(o.time) <= fin);
      let somme = 0;
      for (const o of l) {
        const v = Math.max(0, o.rr1 as number);
        const k = Math.max(0, fins.findIndex((f) => Date.parse(o.time) <= f));
        somme += v;
        const s = Math.round(somme * 10) / 10;
        if (pas.length && pas[pas.length - 1][0] === k) pas.pop();
        if (!pas.length || pas[pas.length - 1][1] !== s) pas.push([k, s, null]);
        else if (!pas.length) pas.push([k, s, null]);
      }
      if (!pas.length && l.length) pas.push([0, 0, null]);
    }
    if (pas.length) r.pas = pas;
  }
  return fins.map((f) => new Date(Math.min(f, jusqua)).toISOString());
}

/**
 * Affiche de la veille : pluie, rafale maximale ou ensoleillement de chaque station Météo-France sur la dernière journée climatologique
 * close (6 h UTC → 6 h UTC), aux mêmes valeurs que les cartes « Hier » des observations en direct. Même forme de réponse que les
 * températures, pour la même affiche. `jourDemande` 0 : pluie ou rafales de la journée en cours, depuis minuit (heure de Paris).
 */
export function veilleObservee(snap: ObsSnapshot, six: Record<string, SixObs[]>, grandeur: GrandeurVeille, jourDemande: 0 | -1 = -1, parHeure: boolean | SorteHeures = false): ReponseTemperature | null {
  if (!GRANDEURS_VEILLE.includes(grandeur)) return null;
  let now = 0;
  for (const liste of Object.values(snap.obs)) now = Math.max(now, Date.parse(liste[liste.length - 1]?.time ?? '') || 0);
  if (!now) return null;
  const aujourdhui = jourDemande === 0 && GRANDEURS_DU_JOUR.includes(grandeur);
  const fenetre = aujourdhui ? windows(now).sinceMidnight : windows(now).clim;
  // Rafales du jour : les relevés de 6 minutes sont plus récents que les relevés horaires.
  let jusqua = fenetre.end;
  if (aujourdhui && grandeur === 'rafales') for (const liste of Object.values(six)) jusqua = Math.max(jusqua, Date.parse(liste[liste.length - 1]?.time ?? '') || 0);
  const stations = snap.stations.filter((s) => s.lat != null && s.lon != null && s.kind !== 'amateur');
  const classement = !aujourdhui ? getRanking(CLASSEMENTS[grandeur]) : grandeur === 'pluie' ? getRanking('rr0') : rafalesDuJour();
  const lignes = buildRanking(classement, stations, snap.obs, now, { secondaires: true, amateurs: false, byDept: false }, {}, { six, rafH: snap.rafH });
  const [min, max] = PLAUSIBLE[grandeur];
  const releves: ReleveTemperature[] = [];
  for (const l of lignes) {
    const s = l.station;
    if (!(l.value >= min && l.value <= max)) continue;
    const v = grandeur === 'rafales' ? Math.round(l.value) : Math.round(l.value * 10) / 10;
    releves.push({ id: s.id, nom: s.name, dep: depStation(s.dept, s.lat!), lat: s.lat!, lon: s.lon!, alt: s.alt ?? null, v, h: grandeur === 'rafales' && l.at ? new Date(l.at).toISOString() : null, exacte: false, secondaire: s.kind === 'secondaire' });
  }
  // Pluie et rafales heure par heure : depuis minuit, ou toute la journée de la veille (les relevés sont gardés 96 heures).
  const sorte: SorteHeures | null = parHeure === true ? 'cumul' : parHeure || null;
  const heures = sorte && GRANDEURS_DU_JOUR.includes(grandeur) ? (aujourdhui ? pasParHeure(snap, grandeur, releves, fenetre.start, jusqua, undefined, sorte) : pasParHeure(snap, grandeur, releves, fenetre.start, fenetre.end, fenetre.end, sorte)) : undefined;
  return {
    majA: snap.updatedAt,
    mode: 'maxi',
    heures,
    grandeur,
    jour: jourParis(fenetre.start + 3600_000),
    debut: new Date(fenetre.start).toISOString(),
    jusqua: new Date(jusqua).toISOString(),
    complete: !aujourdhui,
    stations: releves,
    ecartees: [],
  };
}
