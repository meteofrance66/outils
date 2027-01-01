/**
 * Classements de stations : fenêtres temporelles, agrégations et indices.
 * Fonctions pures (aucun réseau) : testées par scripts/selftest.ts.
 */
import type { SixObs, HourlyObs, RecordSet, Station, StationRecords } from './types';
import { humidexOf } from '../tools/defs/humidex';
import { windChill } from '../tools/defs/temperature-ressentie';
import { regionOf } from './regions';

const H = 3600_000;
const TZ = 'Europe/Paris';

/** Décalage (minutes) de l'heure de Paris par rapport à UTC à l'instant donné. */
export function parisOffset(ms: number): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(ms)).map((x) => [x.type, x.value]),
  );
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return Math.round((asUtc - Math.floor(ms / 60000) * 60000) / 60000);
}

/** Date locale de Paris (y, m 1-12, d) à l'instant donné. */
export function parisDate(ms: number) {
  const d = new Date(ms + parisOffset(ms) * 60000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours() };
}

/** Instant UTC correspondant à y-m-d h:00 heure de Paris. */
export function parisToUtc(y: number, m: number, d: number, h: number): number {
  const guess = Date.UTC(y, m - 1, d, h);
  const once = guess - parisOffset(guess) * 60000;
  return guess - parisOffset(once) * 60000;
}

/** Dernière occurrence (≤ ms) de l'heure locale `hour` à Paris. */
export function lastLocalHour(ms: number, hour: number): number {
  const { y, m, d } = parisDate(ms);
  let t = parisToUtc(y, m, d, hour);
  if (t > ms) {
    const prev = parisDate(ms - 24 * H);
    t = parisToUtc(prev.y, prev.m, prev.d, hour);
  }
  return t;
}

/** Dernière occurrence (≤ ms) de l'heure UTC `hour`. */
export function lastUtcHour(ms: number, hour: number): number {
  const d = new Date(ms);
  const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour);
  return t > ms ? t - 24 * H : t;
}

/** Fenêtre ]start, end] : les heures dont l'échéance est dans l'intervalle. */
export type Window = { start: number; end: number; final: boolean; label: string };

const hm = (ms: number) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(ms)).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ');
const win = (start: number, end: number, now: number): Window => ({
  start, end, final: end <= now, label: `du ${hm(start)} au ${hm(end)} (heure de Paris)`,
});

/** Fenêtres de référence, calculées à partir de l'heure de la dernière observation disponible. */
export function windows(now: number) {
  const s8 = lastLocalHour(now, 8);
  const s20 = lastLocalHour(now, 20);
  const u6 = lastUtcHour(now, 6);
  const u18 = lastUtcHour(now, 18);
  // Prochain 8 h local après `start` (13 h plus tard pour une nuit, 26 h pour une journée : robuste aux changements d'heure).
  const next8 = (start: number, ahead: number) => { const d = parisDate(start + ahead * H); return parisToUtc(d.y, d.m, d.d, 8); };
  const morning = (start: number) => next8(start, 13);
  const txProv = win(s8, next8(s8, 20), now);
  const tnProv = win(s20, morning(s20), now);
  const tnFinStart = tnProv.final ? s20 : lastLocalHour(s20 - H, 20);
  // Matin : 5 h → 10 h locales (le minimum tombe souvent après le lever du soleil, hors de la nuit 20 h → 8 h), le dernier commencé.
  const s5 = lastLocalHour(now, 5);
  return {
    matin: win(s5, s5 + 5 * H, now),
    txProv,
    txFin: win(lastLocalHour(s8 - H, 8), s8, now),
    tnProv,
    tnFin: win(tnFinStart, morning(tnFinStart), now),
    day: win(u6, u6 + 12 * H, now), // 06-18 UTC (en cours ou dernière)
    night: win(u18, u18 + 12 * H, now), // 18-06 UTC
    since6: win(u6, now, now),
    clim: win(u6 - 24 * H, u6, now), // journée climatologique 06 → 06 UTC, dernière close
    sinceMidnight: win(lastLocalHour(now, 0), now, now),
  };
}

export const inWindow = (obs: HourlyObs[], w: { start: number; end: number }) =>
  obs.filter((o) => { const t = Date.parse(o.time); return t > w.start && t <= w.end; });

type Agg = { value: number; n: number; expected: number; at?: string };

export function aggMax(obs: HourlyObs[], w: Window, now: number): Agg | null {
  const hours = inWindow(obs, w);
  let best: Agg | null = null;
  for (const o of hours) {
    const v = o.tx ?? o.t;
    if (v != null && (!best || v > best.value)) best = { value: v, n: 0, expected: 0, at: o.time };
  }
  if (!best) return null;
  return { ...best, n: hours.length, expected: expectedHours(w, now) };
}

export function aggMin(obs: HourlyObs[], w: Window, now: number): Agg | null {
  const hours = inWindow(obs, w);
  let best: Agg | null = null;
  for (const o of hours) {
    const v = o.tn ?? o.t;
    if (v != null && (!best || v < best.value)) best = { value: v, n: 0, expected: 0, at: o.time };
  }
  if (!best) return null;
  return { ...best, n: hours.length, expected: expectedHours(w, now) };
}

export function aggSum(obs: HourlyObs[], w: { start: number; end: number }, key: 'rr1' | 'insol', now: number): Agg | null {
  const hours = inWindow(obs, w).filter((o) => o[key] != null);
  if (!hours.length) return null;
  // Une valeur horaire négative (−0,1 mm : trace ou défaut du capteur) compte pour zéro : un cumul n'est jamais négatif.
  const value = hours.reduce((s, o) => s + Math.max(0, o[key] as number), 0);
  return { value, n: hours.length, expected: expectedHours(w, now) };
}

export const expectedHours = (w: { start: number; end: number }, now: number) =>
  Math.max(0, Math.round((Math.min(w.end, now) - w.start) / H));

export const latest = (obs: HourlyObs[], now: number, maxAgeH = 2) => {
  const o = obs[obs.length - 1];
  return o && now - Date.parse(o.time) <= maxAgeH * H ? o : undefined;
};

/* ---------- Indices ---------- */

/** Refroidissement éolien, applicable si T ≤ 10°C et vent > 4,8 km/h. */
/**
 * Température ressentie (refroidissement éolien, Environnement Canada) : calculée dès que le vent
 * dépasse 4,8 km/h, plafonnée à la température de l'air ; par vent faible, elle vaut la température.
 */
export const windchillOf = (t?: number, ff?: number) =>
  t == null ? undefined : ff != null && ff > 4.8 ? Math.min(t, windChill(t, ff)) : t;
/** Humidex (Environnement Canada), calculé pour toute observation avec température et point de rosée. */
export const humidexFrom = (t?: number, td?: number) => (t != null && td != null ? humidexOf(t, td) : undefined);

/** Niveau d'un indice : libellé et couleurs d'affichage (fond, texte). */
export type Band = { label: string; bg: string; fg: string };

/** Échelle humidex (Environnement Canada). */
export function humidexBand(h: number): Band {
  if (h < 30) return { label: 'Sensation de bien-être', bg: '#00ff00', fg: '#000000' };
  if (h < 40) return { label: 'Un certain inconfort', bg: '#ffff00', fg: '#000000' };
  if (h < 46) return { label: 'Beaucoup d’inconfort ; évitez les efforts', bg: '#ff8c00', fg: '#000000' };
  if (h < 54) return { label: 'Danger', bg: '#ff0000', fg: '#4b0082' };
  return { label: 'Coup de chaleur imminent', bg: '#800000', fg: '#ffffff' };
}
export const HUMIDEX_SCALE = ['< 30', '30 à 39', '40 à 45', '46 à 53', '≥ 54'].map((r, i) => ({ range: r, ...humidexBand([25, 35, 42, 50, 55][i]) }));

/** Échelle du refroidissement éolien (Environnement Canada). */
export function windchillBand(wc: number): Band {
  if (wc > 0) return { label: 'Température ressentie inférieure sous l’effet du vent', bg: '#87dcff', fg: '#000080' };
  if (wc > -10) return { label: 'Faible risque de gelures', bg: '#1e90ff', fg: '#000080' };
  if (wc > -28) return { label: 'Faible risque de gelures / hypothermie', bg: '#1e90ff', fg: '#000080' };
  if (wc > -40) return { label: 'Risque modéré de gelures (10-30 min)', bg: '#1a73e8', fg: '#ffffff' };
  if (wc > -48) return { label: 'Risque élevé de gelures (5-10 min)', bg: '#0000ff', fg: '#ffffff' };
  if (wc > -55) return { label: 'Risque très élevé de gelures (2-5 min)', bg: '#9400d3', fg: '#ffffff' };
  return { label: 'Risque extrême de gelures (2 min)', bg: '#4b0082', fg: '#ffffff' };
}
export const WINDCHILL_SCALE = [
  { range: '> 0', ...windchillBand(5) }, { range: '0 à −9', ...windchillBand(-5) }, { range: '−10 à −27', ...windchillBand(-20) },
  { range: '−28 à −39', ...windchillBand(-30) }, { range: '−40 à −47', ...windchillBand(-45) }, { range: '−48 à −54', ...windchillBand(-50) },
  { range: '≤ −55', ...windchillBand(-60) },
];

/* ---------- Définitions des classements ---------- */

export type RankingId =
  | 't' | 'dt24' | 'tx-prov' | 'tx-0618' | 'tx-1806' | 'tx-fin' | 'tx-records' | 'tn-records' | 'tx3' | 'tx6' | 'tx12' | 'tx24'
  | 'tn-prov' | 'tn-matin' | 'tn-0618' | 'tn-1806' | 'tn-fin' | 'tn3' | 'tn6' | 'tn12' | 'tn24'
  | 'rr1' | 'rr3' | 'rr6h' | 'rr12' | 'rr24' | 'rr6' | 'rr0' | 'rr24c' | 'rr36' | 'rr48' | 'rr72'
  | 'ff' | 'fxi24' | 'fxi48' | 'fxi72' | 'raf1' | 'raf3' | 'raf6' | 'raf12' | 'raf24' | 'raf36' | 'raf48' | 'raf72'
  | 'raf-veille' | 'pmer' | 'dp3' | 'dp6' | 'dp9' | 'dp12' | 'dp24' | 'u' | 'vv' | 'snow' | 'insol24' | 'insol-veille'
  | 'td' | 'windchill' | 'humidex' | 'sol10' | 'sol20' | 'sol50' | 'sol100'
  | 'n-tx' | 'n-tn' | 'n-tx24' | 'n-tn24' | 'e-recm-tx' | 'e-recm-tn' | 'e-reca-tx' | 'e-reca-tn';

export type Group = 'Températures du moment' | 'Températures maximales' | 'Températures minimales' | 'Précipitations' | 'Vent' | 'Conditions atmosphériques' | 'Humidité et ressenti' | 'Sol' | 'Normales et records';

/** Contexte propre à une station : records / normales et mois de référence. */
export type Ctx = { rec?: StationRecords; month: string; synopEnd?: number; six?: SixObs[]; rafH?: Record<string, number> };

export type Ranking = {
  id: RankingId;
  label: string;
  short: string;
  group: Group;
  unit: string;
  digits: number;
  /** 'abs' : tri par valeur absolue décroissante (variations). */
  order: 'asc' | 'desc' | 'abs';
  /** Valeur signée (+/−) : variations et écarts. */
  signed?: boolean;
  /** Record comparé (colonnes record mensuel / absolu). */
  record?: keyof RecordSet;
  /** Ajoute les colonnes windchill et humidex (observation la plus récente). */
  feels?: boolean;
  /** Classement de températures : l'option « évolution 1 h / 24 h » s'applique. */
  temp?: boolean;
  /** Rafales SYNOP : période comptée depuis le dernier message SYNOP. */
  synop?: boolean;
  /** Ajoute la colonne « pression actuelle » (variations de pression). */
  showPmer?: boolean;
  /** Valeur instantanée : pas de colonne « heures ». */
  instant?: boolean;
  window?: (w: ReturnType<typeof windows>) => Window;
  value: (obs: HourlyObs[], w: ReturnType<typeof windows>, now: number, ctx: Ctx) => Agg | null;
};

type Key = 't10' | 't20' | 't50' | 't100' | 'pmer' | 'td' | 'ff' | 'fxi' | 'fxy' | 'u' | 'vv' | 'snow' | 't';
const at = (obs: HourlyObs[], ms: number) => obs.find((o) => Date.parse(o.time) === ms);
const cur = (key: Key) => (obs: HourlyObs[], _w: unknown, now: number): Agg | null => {
  const o = latest(obs, now);
  return o?.[key] != null ? { value: o[key] as number, n: 1, expected: 1, at: o.time } : null;
};
/** Variation d'une grandeur entre la dernière observation et h heures plus tôt. */
export function delta(obs: HourlyObs[], key: Key, h: number, now: number): number | undefined {
  const o = latest(obs, now);
  if (!o || o[key] == null) return undefined;
  const past = at(obs, Date.parse(o.time) - h * H)?.[key];
  return past == null ? undefined : Math.round(((o[key] as number) - past) * 10) / 10;
}
const variation = (key: Key, h: number) => (obs: HourlyObs[], _w: unknown, now: number): Agg | null => {
  const v = delta(obs, key, h, now);
  return v == null ? null : { value: v, n: 1, expected: 1, at: latest(obs, now)!.time };
};
const slide = (h: number) => (obs: HourlyObs[], _w: unknown, now: number) => aggSum(obs, { start: now - h * H, end: now }, 'rr1', now);
/** Vent maximal de l'heure : rafale (fxi) si l'API la fournit, sinon vent moyen 10 min maximal (fxy). */
const windMax = (o: HourlyObs) => o.fxi ?? o.fxy;
const gustMax = (h: number) => (obs: HourlyObs[], _w: unknown, now: number): Agg | null => {
  const hours = inWindow(obs, { start: now - h * H, end: now });
  let best: HourlyObs | undefined;
  for (const o of hours) { const v = windMax(o); if (v != null && (!best || v > windMax(best)!)) best = o; }
  return best ? { value: windMax(best)!, n: hours.length, expected: h, at: best.time } : null;
};
/** Rafale SYNOP max. sur h heures, comptées depuis le dernier message SYNOP (décalé d'environ un jour). */
export const synopEnd = (obs: Record<string, HourlyObs[]>) => {
  let t = 0;
  for (const l of Object.values(obs)) for (let k = l.length - 1; k >= 0; k--) if (l[k].gust != null) { t = Math.max(t, Date.parse(l[k].time)); break; }
  return t;
};
/**
 * Rafales max. sur h heures : rafales 6 min (raf10, temps réel) si la station en a,
 * sinon messages SYNOP comptés depuis le dernier message publié (~1 jour de décalage).
 */
const synopGust = (h: number, sansSynop = false) => (obs: HourlyObs[], _w: unknown, now: number, c: Ctx): Agg | null => {
  if (c.rafH) {
    const from = new Date(now - h * H).toISOString();
    let best: [string, number] | undefined;
    for (const [t, v] of Object.entries(c.rafH)) if (t > from && (!best || v > best[1])) best = [t, v];
    if (best) return { value: best[1], n: 1, expected: 1, at: best[0] };
  }
  // Fenêtres courtes (3, 6, 12 h) : les messages SYNOP datent de la veille, ils n'ont pas leur place ici.
  if (sansSynop || !c.synopEnd) return null;
  let best: HourlyObs | undefined;
  for (const o of inWindow(obs, { start: c.synopEnd - h * H, end: c.synopEnd })) if (o.gust != null && (!best || o.gust > best.gust!)) best = o;
  return best ? { value: best.gust!, n: 1, expected: 1, at: best.time } : null;
};
/**
 * Rafale maximale d'une fenêtre passée (journée climatologique de la veille) : rafales 6 min de chaque heure si la station en a,
 * sinon rafales des messages SYNOP de la fenêtre.
 */
const rafFenetre = (obs: HourlyObs[], w: { start: number; end: number }, c: Ctx): Agg | null => {
  let best: [string, number] | undefined;
  if (c.rafH)
    for (const [t, v] of Object.entries(c.rafH)) {
      const ms = Date.parse(t);
      if (ms > w.start && ms <= w.end && (!best || v > best[1])) best = [t, v];
    }
  if (best) return { value: best[1], n: 1, expected: 1, at: best[0] };
  let synop: HourlyObs | undefined;
  for (const o of inWindow(obs, w)) if (o.gust != null && (!synop || o.gust > synop.gust!)) synop = o;
  return synop ? { value: synop.gust!, n: 1, expected: 1, at: synop.time } : null;
};
/** Dernier relevé 6 min (≤ 30 min). */
const last6 = (c: Ctx) => { const x = c.six?.[c.six.length - 1]; return x && Date.now() - Date.parse(x.time) <= 30 * 60_000 ? x : undefined; };
/** Valeur du dernier relevé 6 min (≤ 30 min), plus récent que le relevé horaire ; sinon null. */
const six6 = (key: 'pmer' | 'u', c: Ctx): Agg | null => { const l = last6(c); return l?.[key] != null ? { value: l[key] as number, n: 1, expected: 1, at: l.time } : null; };
/** Dernier relevé 6 min s'il donne la température et `besoin` (vent, point de rosée), sinon le dernier relevé horaire. */
const actuel = (obs: HourlyObs[], now: number, c: Ctx, besoin: 'ff' | 'td'): { t?: number; ff?: number; td?: number; time: string } | undefined => {
  const l = last6(c);
  return l?.t != null && l[besoin] != null ? l : latest(obs, now);
};
/** Rafale max. sur les `min` dernières minutes (relevés 6 min). */
const rafRecent = (min: number) => (_o: HourlyObs[], _w: unknown, _n: number, c: Ctx): Agg | null => {
  const l = last6(c);
  if (!l) return null;
  const from = Date.parse(l.time) - min * 60_000;
  let best: SixObs | undefined;
  for (const x of c.six!) if (Date.parse(x.time) > from && x.raf != null && (!best || x.raf > best.raf!)) best = x;
  return best ? { value: best.raf!, n: 1, expected: 1, at: best.time } : null;
};
const windNow = (obs: HourlyObs[], _w: unknown, now: number): Agg | null => {
  const o = latest(obs, now);
  const v = o && windMax(o);
  return v == null ? null : { value: v, n: 1, expected: 1, at: o!.time };
};
const gap = (a: Agg | null, ref?: number): Agg | null => (a && ref != null ? { ...a, value: Math.round((a.value - ref) * 10) / 10 } : null);
const txFin = (o: HourlyObs[], w: ReturnType<typeof windows>, n: number) => aggMax(o, w.txFin, n);
const tnFin = (o: HourlyObs[], w: ReturnType<typeof windows>, n: number) => aggMin(o, w.tnFin, n);
/** Maximale / minimale sur les h dernières heures glissantes. */
const txGlissante = (h: number) => (o: HourlyObs[], _w: unknown, n: number) => aggMax(o, { start: n - h * H, end: n, final: true, label: '' }, n);
const tnGlissante = (h: number) => (o: HourlyObs[], _w: unknown, n: number) => aggMin(o, { start: n - h * H, end: n, final: true, label: '' }, n);
const tx24 = txGlissante(24);
const tn24 = tnGlissante(24);
const insolH = (a: Agg | null) => a && { ...a, value: a.value / 60 };

const T = { unit: '°C', digits: 1 } as const;
const TM = 'Températures du moment', TX = 'Températures maximales', TN = 'Températures minimales', P = 'Précipitations', V = 'Vent', C = 'Conditions atmosphériques', R = 'Humidité et ressenti', N = 'Normales et records';

export const RANKINGS: Ranking[] = [
  { id: 't', short: 'Températures du moment', label: 'Classement des températures du moment, avec humidex et windchill', group: TM, ...T, order: 'desc', feels: true, temp: true, instant: true, value: (o, w, n, c) => { const l = last6(c); return l?.t != null ? { value: l.t, n: 1, expected: 1, at: l.time } : cur('t')(o, w, n); } },
  { id: 'dt24', short: 'Variation 24 h', label: 'Classement de la variation de température sur 24 heures', group: TM, ...T, order: 'abs', signed: true, instant: true, value: variation('t', 24) },
  { id: 'tx-prov', short: 'Class. TX prov.', label: 'Classement des températures maximales provisoires (8 h → 8 h locales)', group: TX, ...T, order: 'desc', record: 'tx', temp: true, window: (w) => w.txProv, value: (o, w, n) => aggMax(o, w.txProv, n) },
  { id: 'tx-0618', short: 'Class. TX 06-18 UTC', label: 'Classement des températures maximales de 06 à 18 UTC', group: TX, ...T, order: 'desc', record: 'tx', temp: true, window: (w) => w.day, value: (o, w, n) => aggMax(o, w.day, n) },
  { id: 'tx-1806', short: 'Class. TX 18-06 UTC', label: 'Classement des températures maximales de 18 à 06 UTC', group: TX, ...T, order: 'desc', record: 'tx', temp: true, window: (w) => w.night, value: (o, w, n) => aggMax(o, w.night, n) },
  { id: 'tx-fin', short: 'Class. TX finales', label: 'Classement des températures maximales finales (8 h → 8 h locales, veille)', group: TX, ...T, order: 'desc', record: 'tx', temp: true, window: (w) => w.txFin, value: (o, w, n) => txFin(o, w, n) },
  { id: 'tx-records', short: 'Records prov. TX', label: 'Classement records provisoires des températures maximales', group: TX, ...T, order: 'desc', record: 'tx', temp: true, window: (w) => w.txProv, value: (o, w, n) => aggMax(o, w.txProv, n) },
  { id: 'tx3', short: 'TX 3 h', label: 'Classement des températures maximales sur 3 heures glissantes', group: TX, ...T, order: 'desc', temp: true, value: txGlissante(3) },
  { id: 'tx6', short: 'TX 6 h', label: 'Classement des températures maximales sur 6 heures glissantes', group: TX, ...T, order: 'desc', temp: true, value: txGlissante(6) },
  { id: 'tx12', short: 'TX 12 h', label: 'Classement des températures maximales sur 12 heures glissantes', group: TX, ...T, order: 'desc', temp: true, value: txGlissante(12) },
  { id: 'tx24', short: 'TX 24 h', label: 'Classement des températures maximales sur 24 heures glissantes', group: TX, ...T, order: 'desc', temp: true, value: tx24 },
  { id: 'tn-prov', short: 'Class. TN prov.', label: 'Classement des températures minimales provisoires (20 h → 8 h locales)', group: TN, ...T, order: 'asc', record: 'tn', temp: true, window: (w) => w.tnProv, value: (o, w, n) => aggMin(o, w.tnProv, n) },
  { id: 'tn-matin', short: 'Class. TN matin', label: 'Classement des températures minimales de ce matin (5 h → 10 h locales)', group: TN, ...T, order: 'asc', record: 'tn', temp: true, window: (w) => w.matin, value: (o, w, n) => aggMin(o, w.matin, n) },
  { id: 'tn-0618', short: 'Class. TN 06-18 UTC', label: 'Classement des températures minimales de 06 à 18 UTC', group: TN, ...T, order: 'asc', record: 'tn', temp: true, window: (w) => w.day, value: (o, w, n) => aggMin(o, w.day, n) },
  { id: 'tn-1806', short: 'Class. TN 18-06 UTC', label: 'Classement des températures minimales de 18 à 06 UTC', group: TN, ...T, order: 'asc', record: 'tn', temp: true, window: (w) => w.night, value: (o, w, n) => aggMin(o, w.night, n) },
  { id: 'tn-fin', short: 'Class. TN finales', label: 'Classement des températures minimales finales (20 h → 8 h locales)', group: TN, ...T, order: 'asc', record: 'tn', temp: true, window: (w) => w.tnFin, value: (o, w, n) => tnFin(o, w, n) },
  { id: 'tn-records', short: 'Records prov. TN', label: 'Classement records provisoires des températures minimales', group: TN, ...T, order: 'asc', record: 'tn', temp: true, window: (w) => w.tnProv, value: (o, w, n) => aggMin(o, w.tnProv, n) },
  { id: 'tn3', short: 'TN 3 h', label: 'Classement des températures minimales sur 3 heures glissantes', group: TN, ...T, order: 'asc', temp: true, value: tnGlissante(3) },
  { id: 'tn6', short: 'TN 6 h', label: 'Classement des températures minimales sur 6 heures glissantes', group: TN, ...T, order: 'asc', temp: true, value: tnGlissante(6) },
  { id: 'tn12', short: 'TN 12 h', label: 'Classement des températures minimales sur 12 heures glissantes', group: TN, ...T, order: 'asc', temp: true, value: tnGlissante(12) },
  { id: 'tn24', short: 'TN 24 h', label: 'Classement des températures minimales sur 24 heures glissantes', group: TN, ...T, order: 'asc', temp: true, value: tn24 },

  { id: 'rr1', short: 'Pluie 1 h', label: 'Classement de la pluie en 1 heure (dernière heure)', group: P, unit: 'mm', digits: 1, order: 'desc', value: slide(1) },
  { id: 'rr3', short: 'Pluie 3 h', label: 'Classement de la pluie sur 3 heures glissantes', group: P, unit: 'mm', digits: 1, order: 'desc', value: slide(3) },
  { id: 'rr6', short: 'Pluie depuis 6 h UTC', label: 'Classement de la pluie depuis 6 h UTC, avec records', group: P, unit: 'mm', digits: 1, order: 'desc', record: 'rr24', window: (w) => w.since6, value: (o, w, n) => aggSum(o, w.since6, 'rr1', n) },
  { id: 'rr0', short: 'Pluie depuis 00 h', label: 'Classement de la pluie de la journée, depuis minuit (heure de Paris)', group: P, unit: 'mm', digits: 1, order: 'desc', record: 'rr24', window: (w) => w.sinceMidnight, value: (o, w, n) => aggSum(o, w.sinceMidnight, 'rr1', n) },
  { id: 'rr6h', short: 'Pluie 6 h', label: 'Classement de la pluie sur 6 heures glissantes', group: P, unit: 'mm', digits: 1, order: 'desc', value: slide(6) },
  { id: 'rr12', short: 'Pluie 12 h', label: 'Classement de la pluie sur 12 heures glissantes', group: P, unit: 'mm', digits: 1, order: 'desc', value: slide(12) },
  { id: 'rr24', short: 'Pluie 24 h', label: 'Classement de la pluie sur 24 heures glissantes', group: P, unit: 'mm', digits: 1, order: 'desc', record: 'rr24', value: slide(24) },
  { id: 'rr24c', short: 'Pluie 24 h climato', label: 'Classement de la pluie de la journée climatologique (6 h UTC → 6 h UTC le lendemain), avec records', group: P, unit: 'mm', digits: 1, order: 'desc', record: 'rr24', window: (w) => w.clim, value: (o, w, n) => aggSum(o, w.clim, 'rr1', n) },
  { id: 'rr36', short: 'Pluie 36 h', label: 'Classement de la pluie sur 36 heures glissantes', group: P, unit: 'mm', digits: 1, order: 'desc', value: slide(36) },
  { id: 'rr48', short: 'Pluie 48 h', label: 'Classement de la pluie sur 48 heures glissantes', group: P, unit: 'mm', digits: 1, order: 'desc', value: slide(48) },
  { id: 'rr72', short: 'Pluie 72 h', label: 'Classement de la pluie sur 72 heures glissantes', group: P, unit: 'mm', digits: 1, order: 'desc', value: slide(72) },



  { id: 'raf1', short: 'Rafales', label: 'Classement des rafales maximales sur la dernière heure (relevés 6 min)', group: V, unit: 'km/h', digits: 0, order: 'desc', instant: true, value: rafRecent(60) },
  { id: 'raf3', short: 'Rafales 3 h', label: 'Classement des rafales maximales sur 3 heures', group: V, unit: 'km/h', digits: 0, order: 'desc', instant: true, value: synopGust(3, true) },
  { id: 'raf6', short: 'Rafales 6 h', label: 'Classement des rafales maximales sur 6 heures', group: V, unit: 'km/h', digits: 0, order: 'desc', instant: true, value: synopGust(6, true) },
  { id: 'raf12', short: 'Rafales 12 h', label: 'Classement des rafales maximales sur 12 heures', group: V, unit: 'km/h', digits: 0, order: 'desc', instant: true, value: synopGust(12, true) },
  { id: 'raf24', short: 'Rafales 24 h', label: 'Classement des rafales maximales sur 24 heures', group: V, unit: 'km/h', digits: 0, order: 'desc', instant: true, synop: true, value: synopGust(24) },
  { id: 'raf36', short: 'Rafales 36 h', label: 'Classement des rafales maximales sur 36 heures', group: V, unit: 'km/h', digits: 0, order: 'desc', instant: true, synop: true, value: synopGust(36) },
  { id: 'raf48', short: 'Rafales 48 h', label: 'Classement des rafales maximales sur 48 heures', group: V, unit: 'km/h', digits: 0, order: 'desc', instant: true, synop: true, value: synopGust(48) },
  { id: 'raf72', short: 'Rafales 72 h', label: 'Classement des rafales maximales sur 72 heures', group: V, unit: 'km/h', digits: 0, order: 'desc', instant: true, synop: true, value: synopGust(72) },
  { id: 'raf-veille', short: 'Rafales veille', label: 'Classement des rafales maximales de la journée climatologique de la veille (6 h UTC → 6 h UTC)', group: V, unit: 'km/h', digits: 0, order: 'desc', window: (w) => w.clim, value: (o, w, _n, c) => rafFenetre(o, w.clim, c) },
  { id: 'ff', short: 'Vent moy', label: 'Classement du vent moyen (dernière observation)', group: V, unit: 'km/h', digits: 0, order: 'desc', instant: true, value: cur('ff') },
  { id: 'fxi24', short: 'Vent moy 24 h', label: 'Classement du vent maximal sur 24 heures glissantes (vent moyen sur 10 min le plus fort)', group: V, unit: 'km/h', digits: 0, order: 'desc', value: gustMax(24) },
  { id: 'fxi48', short: 'Vent moy 48 h', label: 'Classement du vent maximal sur 48 heures glissantes (vent moyen sur 10 min le plus fort)', group: V, unit: 'km/h', digits: 0, order: 'desc', value: gustMax(48) },
  { id: 'fxi72', short: 'Vent moy 72 h', label: 'Classement du vent maximal sur 72 heures glissantes (vent moyen sur 10 min le plus fort)', group: V, unit: 'km/h', digits: 0, order: 'desc', value: gustMax(72) },

  { id: 'pmer', short: 'Pression mer', label: 'Classement de la pression au niveau de la mer', group: C, unit: 'hPa', digits: 1, order: 'desc', instant: true, value: (o, w, n, c) => six6('pmer', c) ?? cur('pmer')(o, w, n) },
  { id: 'dp3', short: 'Variation 3 h', label: 'Classement de la variation de pression sur 3 heures', group: C, unit: 'hPa', digits: 1, order: 'abs', signed: true, instant: true, showPmer: true, value: variation('pmer', 3) },
  { id: 'dp6', short: 'Variation 6 h', label: 'Classement de la variation de pression sur 6 heures', group: C, unit: 'hPa', digits: 1, order: 'abs', signed: true, instant: true, showPmer: true, value: variation('pmer', 6) },
  { id: 'dp9', short: 'Variation 9 h', label: 'Classement de la variation de pression sur 9 heures', group: C, unit: 'hPa', digits: 1, order: 'abs', signed: true, instant: true, showPmer: true, value: variation('pmer', 9) },
  { id: 'dp12', short: 'Variation 12 h', label: 'Classement de la variation de pression sur 12 heures', group: C, unit: 'hPa', digits: 1, order: 'abs', signed: true, instant: true, showPmer: true, value: variation('pmer', 12) },
  { id: 'dp24', short: 'Variation 24 h', label: 'Classement de la variation de pression sur 24 heures', group: C, unit: 'hPa', digits: 1, order: 'abs', signed: true, instant: true, showPmer: true, value: variation('pmer', 24) },
  { id: 'u', short: 'Humidité', label: 'Classement de l’humidité relative', group: C, unit: '%', digits: 0, order: 'desc', instant: true, value: (o, w, n, c) => six6('u', c) ?? cur('u')(o, w, n) },
  { id: 'vv', short: 'Visibilité', label: 'Classement de la visibilité (les plus faibles en tête)', group: C, unit: 'km', digits: 1, order: 'asc', instant: true, value: (o, w, n) => { const a = cur('vv')(o, w, n); return a && { ...a, value: a.value / 1000 }; } },
  { id: 'snow', short: 'Hauteur de neige', label: 'Classement de la hauteur de neige au sol', group: C, unit: 'cm', digits: 0, order: 'desc', instant: true, value: (o, w, n) => { const a = cur('snow')(o, w, n); return a && a.value > 0 ? a : null; } },
  { id: 'insol24', short: 'Soleil 24 h', label: 'Classement de l’ensoleillement sur les dernières 24 heures', group: C, unit: 'h', digits: 1, order: 'desc', value: (o, _w, n) => insolH(aggSum(o, { start: n - 24 * H, end: n }, 'insol', n)) },

  { id: 'insol-veille', short: 'Soleil veille', label: 'Classement de l’ensoleillement de la journée climatologique de la veille (6 h UTC → 6 h UTC)', group: C, unit: 'h', digits: 1, order: 'desc', window: (w) => w.clim, value: (o, w, n) => insolH(aggSum(o, w.clim, 'insol', n)) },

  { id: 'td', short: 'Point de rosée', label: 'Classement des points de rosée', group: R, ...T, order: 'desc', instant: true, value: cur('td') },
  { id: 'windchill', short: 'Windchill', label: 'Classement windchill : température ressentie par le froid et le vent', group: R, ...T, order: 'asc', instant: true, value: (obs, _w, now, c) => { const o = actuel(obs, now, c, 'ff'); const v = windchillOf(o?.t, o?.ff); return v == null ? null : { value: v, n: 1, expected: 1, at: o!.time }; } },
  { id: 'humidex', short: 'Humidex', label: 'Classement humidex : chaleur ressentie', group: R, unit: '', digits: 0, order: 'desc', instant: true, value: (obs, _w, now, c) => { const o = actuel(obs, now, c, 'td'); const v = humidexFrom(o?.t, o?.td); return v == null ? null : { value: v, n: 1, expected: 1, at: o!.time }; } },

  { id: 'sol10', short: 'Température à 10 cm', label: 'Classement de la température du sol à 10 cm', group: 'Sol', ...T, order: 'desc', instant: true, value: cur('t10') },
  { id: 'sol20', short: 'Température à 20 cm', label: 'Classement de la température du sol à 20 cm', group: 'Sol', ...T, order: 'desc', instant: true, value: cur('t20') },
  { id: 'sol50', short: 'Température à 50 cm', label: 'Classement de la température du sol à 50 cm', group: 'Sol', ...T, order: 'desc', instant: true, value: cur('t50') },
  { id: 'sol100', short: 'Température à 100 cm', label: 'Classement de la température du sol à 100 cm', group: 'Sol', ...T, order: 'desc', instant: true, value: cur('t100') },

  { id: 'n-tx', short: 'Écart TX moy.', label: 'Écart de la TX finale à la température maximale moyenne du mois (normale)', group: N, ...T, order: 'desc', signed: true, window: (w) => w.txFin, value: (o, w, n, c) => gap(txFin(o, w, n), c.rec?.normals?.[c.month]?.tx) },
  { id: 'n-tn', short: 'Écart TN moy.', label: 'Écart de la TN finale à la température minimale moyenne du mois (normale)', group: N, ...T, order: 'desc', signed: true, window: (w) => w.tnFin, value: (o, w, n, c) => gap(tnFin(o, w, n), c.rec?.normals?.[c.month]?.tn) },
  { id: 'n-tx24', short: 'Écart TX 24 h', label: 'Écart de la température maximale des 24 dernières heures à la TX moyenne du mois', group: N, ...T, order: 'desc', signed: true, value: (o, w, n, c) => gap(tx24(o, w, n), c.rec?.normals?.[c.month]?.tx) },
  { id: 'n-tn24', short: 'Écart TN 24 h', label: 'Écart de la température minimale des 24 dernières heures à la TN moyenne du mois', group: N, ...T, order: 'desc', signed: true, value: (o, w, n, c) => gap(tn24(o, w, n), c.rec?.normals?.[c.month]?.tn) },
  { id: 'e-recm-tx', short: 'Rec. mens. TX', label: 'Écart de la TX finale au record mensuel de température maximale (les plus proches en tête)', group: N, ...T, order: 'desc', signed: true, window: (w) => w.txFin, value: (o, w, n, c) => gap(txFin(o, w, n), c.rec?.monthly?.[c.month]?.tx?.v) },
  { id: 'e-recm-tn', short: 'Rec. mens. TN', label: 'Écart de la TN finale au record mensuel de température minimale (les plus proches en tête)', group: N, ...T, order: 'asc', signed: true, window: (w) => w.tnFin, value: (o, w, n, c) => gap(tnFin(o, w, n), c.rec?.monthly?.[c.month]?.tn?.v) },
  { id: 'e-reca-tx', short: 'Rec. abs. TX', label: 'Écart de la TX finale au record absolu de température maximale (les plus proches en tête)', group: N, ...T, order: 'desc', signed: true, window: (w) => w.txFin, value: (o, w, n, c) => gap(txFin(o, w, n), c.rec?.absolute?.tx?.v) },
  { id: 'e-reca-tn', short: 'Rec. abs. TN', label: 'Écart de la TN finale au record absolu de température minimale (les plus proches en tête)', group: N, ...T, order: 'asc', signed: true, window: (w) => w.tnFin, value: (o, w, n, c) => gap(tnFin(o, w, n), c.rec?.absolute?.tn?.v) },
];
export const isRecordRanking = (r: Ranking) => r.id === 'tx-records' || r.id === 'tn-records';
/** Classements dont les colonnes de records sont toujours affichées. */
export const alwaysRecords = (r: Ranking) => isRecordRanking(r) || r.id === 'rr6' || r.id === 'rr0' || r.id === 'rr24c';
export const getRanking = (id: string | undefined) => RANKINGS.find((r) => r.id === id) ?? RANKINGS[0];

/* ---------- Construction du tableau ---------- */

export type Filters = {
  maxAlt?: number;
  secondaires: boolean;
  amateurs: boolean;
  byDept: boolean;
  /** Département (01…95) : ne garde que ses stations. */
  dept?: string;
  /** Code de région (voir regions.ts) : ne garde que ses stations. */
  region?: string;
  /** Tri et rang par région. */
  byRegion?: boolean;
  /** Colonnes « évolution 1 h / 24 h » de la température. */
  evo?: boolean;
};

export type RankRow = {
  rank: number;
  station: Station;
  region?: string;
  value: number;
  n: number;
  expected: number;
  at?: string;
  windchill?: number;
  humidex?: number;
  evo1?: number;
  evo24?: number;
  pmer?: number;
  recMonth?: { v: number; d: string };
  recAbs?: { v: number; d: string };
  /** 'abs' = record absolu égalé ou battu, 'month' = record mensuel. */
  beaten?: 'abs' | 'month';
};

export function buildRanking(
  r: Ranking,
  stations: Station[],
  obs: Record<string, HourlyObs[]>,
  now: number,
  f: Filters,
  records: Record<string, StationRecords> = {},
  extra: { six?: Record<string, SixObs[]>; rafH?: Record<string, Record<string, number>> } = {},
): RankRow[] {
  const w = windows(now);
  const month = String(parisDate(r.window ? r.window(w).start + H : now).m);
  const sEnd = r.synop ? synopEnd(obs) : undefined;
  const rows: RankRow[] = [];
  for (const s of stations) {
    if (s.kind === 'secondaire' && !f.secondaires) continue;
    if (s.kind === 'amateur' && !f.amateurs) continue;
    if (f.maxAlt != null && (s.alt == null || s.alt > f.maxAlt)) continue;
    const reg = regionOf(s.dept);
    if (f.region && reg?.code !== f.region) continue;
    if (f.dept && s.dept !== f.dept) continue;
    const o = obs[s.id];
    const six = extra.six?.[s.id];
    if (!o?.length && !six?.length && !extra.rafH?.[s.id]) continue;
    const ctx: Ctx = { rec: records[s.id], month, synopEnd: sEnd, six, rafH: extra.rafH?.[s.id] };
    const a = r.value(o ?? [], w, now, ctx);
    if (!a) continue;
    const row: RankRow = { rank: 0, station: s, region: reg?.name, value: a.value, n: a.n, expected: a.expected, at: a.at };
    if (r.feels) {
      const l = last6(ctx) ?? latest(o ?? [], now);
      row.windchill = windchillOf(l?.t, l?.ff);
      row.humidex = humidexFrom(l?.t, l?.td);
    }
    if (r.showPmer) row.pmer = latest(o ?? [], now)?.pmer;
    if (f.evo && r.temp) {
      row.evo1 = delta(o ?? [], 't', 1, now);
      row.evo24 = delta(o ?? [], 't', 24, now);
    }
    if (r.record) {
      const rec = records[s.id];
      row.recMonth = rec?.monthly?.[month]?.[r.record];
      row.recAbs = rec?.absolute?.[r.record];
      const beats = (x?: { v: number }) => x != null && (r.order === 'asc' ? a.value <= x.v : a.value >= x.v);
      row.beaten = beats(row.recAbs) ? 'abs' : beats(row.recMonth) ? 'month' : undefined;
    }
    rows.push(row);
  }
  const cmp = r.order === 'abs' ? (a: RankRow, b: RankRow) => Math.abs(b.value) - Math.abs(a.value)
    : r.order === 'asc' ? (a: RankRow, b: RankRow) => a.value - b.value : (a: RankRow, b: RankRow) => b.value - a.value;
  if (isRecordRanking(r)) {
    // Stations dotées d'un record mensuel, triées par écart au record (les plus proches en tête).
    const withRec = rows.filter((x) => x.recMonth);
    const d = r.order === 'asc' ? -1 : 1;
    withRec.sort((a, b) => d * ((b.value - b.recMonth!.v) - (a.value - a.recMonth!.v)));
    rows.length = 0;
    rows.push(...withRec);
  } else {
    rows.sort((a, b) => cmp(a, b) || a.station.name.localeCompare(b.station.name, 'fr'));
  }
  const groupOf = (x: RankRow) => (f.byRegion ? x.region ?? '~' : f.byDept ? deptKey(x.station.dept) : '');
  if (f.byRegion || f.byDept) rows.sort((a, b) => groupOf(a).localeCompare(groupOf(b), 'fr'));
  // Rang : ex æquo possibles ; par région ou département, le rang repart de 1.
  let prev: RankRow | undefined;
  let i = 0;
  for (const row of rows) {
    if (prev && groupOf(prev) !== groupOf(row)) { i = 0; prev = undefined; }
    i++;
    row.rank = prev && prev.value === row.value && !isRecordRanking(r) ? prev.rank : i;
    prev = row;
  }
  return rows;
}

const deptKey = (d: string) => d.padStart(3, '0');
