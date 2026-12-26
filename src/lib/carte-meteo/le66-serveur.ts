import 'server-only';
import type { HourlyObs, ObsSnapshot, SixObs } from '@/lib/obs/types';
import { dernierReleveSix, getSix, getSnapshot } from '@/lib/obs/store';
import { lieu66, type Contraste, type Jour66, type Journee66, type Station66 } from './le66';
import { instantParis, jourParis } from './obs-pictos';
import { temperaturesObservees } from './obs-temperature';
import { variation24h } from './obs-variation';
import { historique66 } from './le66-histo-serveur';
import type { Histo66Brut } from './le66-suite';

const H = 3600_000;
/** Part des heures de la période qu'une station doit avoir mesurées pour entrer dans les classements. */
const COUVERTURE = 0.85;
const plausible = (t: number | undefined): t is number => t != null && t > -45 && t < 56;
const un = (v: number) => Math.round(v * 10) / 10;

/** Journée des stations du 66, de minuit à minuit (heure de Paris), ou depuis minuit. Les capteurs défaillants sont écartés comme sur les cartes nationales. */
export function calculer66(snap: ObsSnapshot, six: Record<string, SixObs[]>, quand: Jour66): Journee66 | null {
  const decalage = quand === 'hier' ? -1 : 0;
  const maxi = temperaturesObservees(snap, six, 'maxi', decalage);
  const mini = temperaturesObservees(snap, six, 'mini', decalage);
  if (!maxi || !mini) return null;
  const debut = Date.parse(maxi.debut);
  const fin = Date.parse(maxi.jusqua);
  const finJour = instantParis(jourParis(instantParis(maxi.jour, 12) + 24 * H), 0);
  const attendues = Math.max(1, Math.floor((fin - debut) / H));
  const tx = new Map(maxi.stations.filter((s) => s.dep === '66').map((s) => [s.id, s]));
  const tn = new Map(mini.stations.filter((s) => s.dep === '66').map((s) => [s.id, s]));
  const ecartees = new Set([...maxi.ecartees, ...mini.ecartees].filter((e) => e.dep === '66').map((e) => e.nom));
  const direct = quand === 'aujourdhui' ? new Map(temperaturesObservees(snap, six, 'direct', 0)?.stations.map((s) => [s.id, s.v]) ?? []) : new Map<string, number>();
  // Même heure la veille : la dernière heure pleine bien couverte, donc seulement pour la journée en cours.
  const variation = quand === 'aujourdhui' ? variation24h(snap, six) : null;
  const var24 = new Map(variation?.stations.map((s) => [s.id, s.v]) ?? []);
  const locales = snap.stations.filter((s) => s.dept.padStart(2, '0') === '66' && s.lat != null && s.kind !== 'amateur');
  const heures = new Map<number, { nom: string; t: number }[]>();
  const vents: { ff: number; dd: number }[] = [];
  const stations: Station66[] = [];
  for (const s of locales) {
    const { nom, ca, secteur } = lieu66(s.name);
    const obs: HourlyObs[] = (snap.obs[s.id] ?? []).filter((o) => { const t = Date.parse(o.time); return t - H >= debut && t <= fin; });
    const suffisant = (n: number) => n >= Math.floor(attendues * COUVERTURE) && n > 0;
    const thermo = !ecartees.has(s.name) && suffisant(obs.filter((o) => o.t != null || o.tx != null).length);
    if (thermo) for (const o of obs) if (plausible(o.t)) heures.set(Date.parse(o.time), [...(heures.get(Date.parse(o.time)) ?? []), { nom, t: o.t }]);
    for (const o of obs) if (o.ff != null && o.dd != null && o.ff >= 20) vents.push({ ff: o.ff, dd: o.dd });
    const pluies = obs.filter((o) => o.rr1 != null && o.rr1 >= 0 && o.rr1 < 200);
    const rafales = Object.entries(snap.rafH?.[s.id] ?? {}).filter(([t, v]) => { const i = Date.parse(t); return i > debut && i - H < fin && i <= finJour && v >= 0 && v < 320; });
    const forte = suffisant(rafales.length) ? rafales.reduce((a, b) => (b[1] > a[1] ? b : a)) : null;
    const [x, n] = thermo ? [tx.get(s.id), tn.get(s.id)] : [];
    const st: Station66 = {
      id: s.id, nom, ca, secteur, alt: s.alt ?? null, tx: x?.v ?? null, txH: x?.h ?? null, tn: n?.v ?? null, tnH: n?.h ?? null,
      raf: forte ? Math.round(forte[1]) : null, rafH: forte ? new Date(Math.min(Date.parse(forte[0]), fin)).toISOString() : null,
      rr: suffisant(pluies.length) ? un(pluies.reduce((a, o) => a + o.rr1!, 0)) : null, var24: var24.get(s.id) ?? null, t: direct.get(s.id) ?? null,
    };
    if ([st.tx, st.tn, st.raf, st.rr, st.t].some((v) => v != null)) stations.push(st);
  }
  if (!stations.length) return null;
  // Contraste au même instant : seulement les heures mesurées par presque toutes les stations.
  const plein = Math.max(0, ...[...heures.values()].map((l) => l.length));
  let contraste: Contraste | null = null;
  for (const [t, l] of heures) {
    if (l.length < 2 || l.length < plein * COUVERTURE) continue;
    const c = l.reduce((a, b) => (b.t > a.t ? b : a));
    const f = l.reduce((a, b) => (b.t < a.t ? b : a));
    if (!contraste || un(c.t - f.t) > contraste.v) contraste = { v: un(c.t - f.t), h: new Date(t).toISOString(), chaud: c.nom, tChaud: un(c.t), froid: f.nom, tFroid: un(f.t), stations: l.length };
  }
  // Direction dominante : moyenne pondérée par la vitesse, retenue si les vents vont à peu près dans le même sens.
  const [e, no, somme] = vents.reduce(([a, b, c], v) => [a + v.ff * Math.sin((v.dd * Math.PI) / 180), b + v.ff * Math.cos((v.dd * Math.PI) / 180), c + v.ff], [0, 0, 0]);
  const direction = vents.length >= 6 && Math.hypot(e, no) > somme * 0.5 ? Math.round(((Math.atan2(e, no) * 180) / Math.PI + 360) % 360) : null;
  return { jour: maxi.jour, quand, jusqua: maxi.jusqua, complete: maxi.complete, stations, contraste, direction, heureVar: variation?.jusqua ?? null };
}

/**
 * Rafales officielles de la veille : le flux en direct donne des rafales moyennées sur trois secondes, environ un dixième plus faibles que la
 * rafale maximale publiée le lendemain par Météo-France. Les stations sans vent en direct (Canigou, Puigmal) y gagnent leur mesure.
 */
export function rafalesOfficielles(j: Journee66, h: Histo66Brut | null): Journee66 {
  if (!h || !j.complete || h.fin < j.jour) return j;
  const i = Math.round((Date.parse(j.jour) - Date.parse(h.debut)) / 86400_000);
  const debut = instantParis(j.jour, 0);
  const t0 = Date.parse(h.heure0);
  let n = 0;
  const stations = j.stations.map((s) => {
    const x = h.stations[s.id];
    const v = x?.raf[i];
    // Une station absente du fichier du jour ne peut pas être comparée aux autres : pas de rafale.
    if (v == null) return { ...s, raf: null, rafH: null };
    n++;
    let heure: string | null = null;
    x.h?.forEach((p, k) => { const t = t0 + k * H; if (!heure && p && p[0] === v && t > debut && t <= debut + 25 * H) heure = new Date(t).toISOString(); });
    return { ...s, raf: Math.round(v), rafH: heure };
  });
  return n >= 5 ? { ...j, stations, officielles: true } : j;
}

const garde = new Map<Jour66, { cle: string; j: Journee66 }>();
export async function journee66(quand: Jour66): Promise<Journee66 | null> {
  const snap = await getSnapshot();
  const h = quand === 'hier' ? await historique66() : null;
  const cle = `${snap.updatedAt}|${dernierReleveSix()}|${h?.maj}`;
  const deja = garde.get(quand);
  if (deja?.cle === cle) return deja.j;
  const brut = calculer66(snap, getSix(), quand);
  const j = brut && rafalesOfficielles(brut, h);
  if (j) garde.set(quand, { cle, j });
  return j;
}
