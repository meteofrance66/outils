import 'server-only';
import { lecteurPrevisions, type BasePrevisions, type FichierCommunes } from './base-previsions';
import { heuresDe, lireVisibilite, type PointVisibilite } from './brouillard-serveur';
import { niveauBrouillard, niveauGlace, niveauNeige, niveauPluie, niveauVent, PERIODES, pires, type DangerPrevu, type RoutesPrevues } from './meteo-routes';
import { instantParis, jourParis } from './obs-pictos';
import { ajouterJours } from './pluie-totale';
import { ventDeTravers } from './vent-routes';
import { communeProche, TRONCONS } from './vent-routes-serveur';
import { grandJour, grandsJours, HORIZON } from './vacances';
import { niveauxVerglas, type HeurePrevue } from './verglas';

/** Dangers de chaque tronçon par tranches de trois heures (5 h à 23 h) : AROME 0,01° (deux jours) puis ARPEGE 0,1° (quatre jours) ; brouillard : HARMONIE. */
const H = 3_600_000;
type Modele = 'arome' | 'arpege' | 'cep';
const LIBELLES: Record<Modele, string> = { arome: 'AROME 0,01°', arpege: 'ARPEGE 0,1°', cep: 'CEP' };
const [DEBUT, FIN, PAS] = [5, 23, 3];
const NB = (FIN - DEBUT) / PAS;
/** Par jour et par tranche ; `null` : prévision absente. */
export interface PointDangers { i: number; j: Record<string, (DangerPrevu[] | null)[]> }
const heure = (t: number) => Number(new Date(t).toLocaleString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }));

/** À cinq jours ou plus, un degré ne se prévoit pas : on n'annonce le verglas que s'il tient avec un degré de plus, et jamais comme « fort ». */
const MARGE = 1;
export function dangersDepartement(f: FichierCommunes, dep: string, tendance = false): { points: PointDangers[]; jours: string[] } {
  const col = (n: string) => f.columns.values.indexOf(n);
  const [iT, iTd, iH, iP, iS, iB, iM, iHaut, iC, iV, iR, iD] = ['temperature_c', 'dewpoint_c', 'humidity_pct', 'precipitation_mm', 'snowfall_mm', 'cloud_low_pct', 'cloud_mid_pct', 'cloud_high_pct', 'cloud_cover_pct', 'wind_speed_kmh', 'wind_gust_kmh', 'wind_direction_deg'].map(col);
  if (iT < 0 || iP < 0 || iR < 0 || iD < 0) throw new Error(`routes : colonnes absentes (${dep})`);
  const t = f.forecast.map(([x]) => Date.parse(x));
  const jours: string[] = [];
  for (let d = jourParis(t[0]); instantParis(d, FIN) <= t[t.length - 1]; d = ajouterJours(d, 1)) jours.push(d);
  // Rang des échéances de chaque tranche ; l'heure de 5 h à 6 h est décrite par l'échéance de 6 h.
  const tranches = jours.map((d) => {
    // Bornes calculées une seule fois : la conversion en heure de Paris est lente et bloquerait le serveur.
    const bornes = Array.from({ length: NB + 1 }, (_, n) => instantParis(d, DEBUT + n * PAS));
    return { d, k: Array.from({ length: NB }, (_, n) => t.flatMap((x, k) => (x > bornes[n] && x <= bornes[n + 1] ? [k] : []))) };
  });
  const heures = t.map(heure);
  const lire = (v: (number | null)[] | undefined, i: number) => (i >= 0 && typeof v?.[i] === 'number' ? (v[i] as number) : null);
  const parPoint = new Map<number, { h: HeurePrevue[]; verglas: number[] }>();
  const points = TRONCONS.flatMap(([, dp, direction, lat, lon], i): PointDangers[] => {
    const c = dp === dep ? communeProche(f, lat, lon) : null;
    if (!c) return [];
    let s = parPoint.get(c[6]);
    if (!s) {
      const h = f.forecast.map(([, valeurs], k): HeurePrevue => {
        const v = valeurs[c[6]];
        const [bas, moyens] = [lire(v, iB), lire(v, iM)];
        return { t: t[k], temp: lire(v, iT), rosee: lire(v, iTd), humidite: lire(v, iH), pluie: lire(v, iP), neige: lire(v, iS), nuagesBas: bas == null && moyens == null ? lire(v, iC) : Math.max(bas ?? 0, moyens ?? 0), nuagesHauts: lire(v, iHaut), vent: lire(v, iV), visibilite: null };
      });
      parPoint.set(c[6], (s = { h, verglas: tendance ? niveauxVerglas(h.map((x) => ({ ...x, temp: x.temp == null ? null : x.temp + MARGE, rosee: x.rosee == null ? null : x.rosee + MARGE })), c[4], c[5]).map((n) => Math.min(2, n)) : niveauxVerglas(h, c[4], c[5]) }));
    }
    const { h, verglas } = s;
    const j = Object.fromEntries(tranches.map(({ d, k }) => [d, k.map((l): DangerPrevu[] | null => {
      const lues = l.filter((x) => h[x].temp != null && h[x].pluie != null);
      if (!lues.length) return null;
      return pires(lues.flatMap((x): DangerPrevu[] => {
        const p = h[x];
        const duree = x ? Math.max(1, (t[x] - t[x - 1]) / H) : 1;
        const neige = Math.round(((p.neige ?? 0) / duree) * 10) / 10;
        const pluie = Math.round((Math.max(0, p.pluie! - (p.neige ?? 0)) / duree) * 10) / 10;
        const v = f.forecast[x][1][c[6]];
        const [raf, dir] = [lire(v, iR), lire(v, iD)];
        const travers = raf == null || dir == null ? 0 : Math.round(ventDeTravers(raf, dir, direction));
        return ([[0, niveauGlace(verglas[x]), verglas[x], heures[x]], [1, niveauNeige(neige, p.temp!), neige, heures[x]], [3, niveauVent(travers), travers, heures[x]], [4, niveauPluie(pluie), pluie, heures[x]]] as DangerPrevu[]).filter((d) => d[1] > 0);
      }));
    })]));
    return [{ i, j }];
  });
  return { points, jours };
}
/**
 * Le CEP donne une échéance toutes les trois heures, puis toutes les six : les calculs (verglas surtout) attendent un pas d'une heure.
 * Une chute entièrement neigeuse (phase 3) n'a que des miettes dans la colonne de neige : sans correction, le reste passerait pour de la pluie verglaçante.
 * Pluie et neige sont réparties sur les heures écoulées, la rafale vaut pour toutes, le reste est lissé. Points des routes et jours utiles seulement.
 */
export function parHeure(f: FichierCommunes, dep: string): FichierCommunes {
  const nom = (i: number) => f.columns.values[i];
  const [iPhase, iPluie] = ['snow_phase_code', 'precipitation_mm'].map((n) => f.columns.values.indexOf(n));
  const utiles = [...new Set(TRONCONS.flatMap(([, dp, , lat, lon]) => (dp === dep ? communeProche(f, lat, lon)?.[6] ?? [] : [])))];
  const fin = Date.parse(f.forecast[0][0]) + (HORIZON + 2) * 24 * H;
  const forecast: FichierCommunes['forecast'] = [f.forecast[0]];
  for (let k = 1; k < f.forecast.length; k++) {
    const [t0, t1] = [Date.parse(f.forecast[k - 1][0]), Date.parse(f.forecast[k][0])];
    if (t0 >= fin) break;
    const n = Math.max(1, Math.round((t1 - t0) / H));
    for (let h = 1; h <= n; h++) {
      const valeurs: (number | null)[][] = [];
      for (const i of utiles) {
        const a = f.forecast[k - 1][1][i];
        let b = f.forecast[k][1][i];
        if (b && iPhase >= 0 && b[iPhase] === 3) b = b.map((v, c) => (nom(c) === 'snowfall_mm' ? Math.max(v ?? 0, b![iPluie] ?? 0) : v));
        if (b) valeurs[i] = b.map((v, c) => (typeof v !== 'number' ? null : nom(c) === 'precipitation_mm' || nom(c) === 'snowfall_mm' ? v / n : nom(c) === 'wind_gust_kmh' || nom(c) === 'wind_direction_deg' || typeof a?.[c] !== 'number' ? v : (a[c] as number) + ((v - (a[c] as number)) * h) / n));
      }
      forecast.push([new Date(t0 + h * H).toISOString(), valeurs]);
    }
  }
  return { ...f, forecast };
}
const lecteurCep = lecteurPrevisions<PointDangers, 'cep'>({ nom: 'meteo-routes-tendance', version: 1, ageMax: 48 * H, resumer: (f, dep) => dangersDepartement(parHeure(f, dep), dep, true) });
const lecteur = lecteurPrevisions<PointDangers, 'arome' | 'arpege'>({ nom: 'meteo-routes', version: 2, ageMax: 36 * H, resumer: dangersDepartement });

type Base<P> = Pick<BasePrevisions<P>, 'passage' | 'jours' | 'points'>;
export function reponseRoutes(prets: { modele: Modele; base: Base<PointDangers> }[], brume: Base<PointVisibilite> | null, demande: string, periodeDemandee: string, maintenant: number, vacances = false): RoutesPrevues | null {
  // Dès 19 h, on passe au jour suivant.
  const jours = [...new Set(prets.flatMap((p) => p.base.jours))].filter((j) => instantParis(j, 19) > maintenant && (!vacances || (grandJour(j) && j <= ajouterJours(jourParis(maintenant), HORIZON)))).sort().slice(0, 4);
  const jour = jours.includes(demande) ? demande : jours[0];
  const dispo = prets.filter((p) => p.base.jours.includes(jour));
  if (!jour || !dispo.length) return null;
  // Une tranche de trois heures finie ne compte plus.
  const premiere = Math.max(0, Array.from({ length: NB }, (_, n) => instantParis(jour, DEBUT + (n + 1) * PAS)).findIndex((x) => x > maintenant));
  const periodes = PERIODES.filter(([, , , a]) => a > DEBUT + premiere * PAS);
  const [id, , de, a] = periodes.find((p) => p[0] === periodeDemandee) ?? periodes[0];
  const debut = Math.max(de, DEBUT + premiere * PAS);
  const [n0, n1] = [(debut - DEBUT) / PAS, (a - DEBUT) / PAS];
  const troncons: (DangerPrevu[] | null)[] = TRONCONS.map(() => null);
  // Le second modèle ne sert que là où le premier n'a pas de valeur.
  for (const { base } of dispo) for (const p of base.points) {
    const l = p.j[jour]?.slice(n0, n1);
    if (TRONCONS[p.i] && l && l.filter(Boolean).length >= (n1 - n0) * 0.75) troncons[p.i] ??= pires(l.flatMap((x) => x ?? []));
  }
  if (troncons.filter(Boolean).length < TRONCONS.length * 0.8) return null;
  const [t0, t1] = [instantParis(jour, debut), instantParis(jour, a)];
  let vus = 0;
  for (const p of brume?.points ?? []) {
    if (p.i == null || !troncons[p.i]) continue;
    const l = heuresDe(p).filter(([t]) => t * H > t0 && t * H <= t1);
    if (l.length < ((t1 - t0) / H) * 0.75) continue;
    vus++;
    const [t, m] = l.reduce((x, y) => (y[1] < x[1] ? y : x));
    if (niveauBrouillard(m)) troncons[p.i] = pires([...troncons[p.i]!, [2, niveauBrouillard(m), m, heure(t * H)]]);
  }
  return { jour, jours, periode: id, periodes: periodes.map((p) => p[0]), de: debut, a, modele: LIBELLES[dispo[0].modele], passage: dispo[0].base.passage.split('|')[0], brouillard: vus >= TRONCONS.length * 0.8, troncons, ...(vacances ? { vacances: grandJour(jour)! } : {}) };
}
export async function routesPrevues(jour = '', periode = '', vacances = false): Promise<RoutesPrevues | null> {
  const [cep, arome, arpege, brume] = await Promise.all([vacances ? lecteurCep.lire('cep').catch((e: Error) => (console.error('Routes des vacances', e.message), null)) : null, ...(['arome', 'arpege'] as const).map((m) => lecteur.lire(m).catch((e: Error) => (console.error('Météo des routes', m, e.message), null))), lireVisibilite()] as const);
  const prets = ([['arome', arome], ['arpege', arpege], ['cep', cep]] as [Modele, Base<PointDangers> | null][]).flatMap(([modele, base]) => (base ? [{ modele, base }] : []));
  return reponseRoutes(prets, brume as Base<PointVisibilite> | null, jour, periode, Date.now(), vacances);
}
export async function preparerRoutes(): Promise<void> {
  for (const m of ['arome', 'arpege'] as const) await lecteur.preparer(m);
  // Les longs trajets des vacances se préparent une semaine avant.
  if (grandsJours(jourParis(Date.now())).length) await lecteurCep.preparer('cep');
}
