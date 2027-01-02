import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import type { DonneesNao, JourNao } from '@/lib/carte-meteo/nao-zonal';

export const dynamic = 'force-dynamic';

/**
 * GET /api/nao-zonal/ : indice NAO quotidien (NOAA CPC : observé CDAS, prévision de l'ensemble GEFS sur 15 jours) et vent d'ouest
 * moyen à 500 hPa sur l'Atlantique et l'Europe (Open-Meteo, ECMWF IFS), des 30 derniers jours aux 15 prochains. Gardé trois heures.
 * Une source qui ne répond pas n'empêche pas les autres : la carte sort avec ce qu'il y a, la source le dit, et la réponse est
 * gardée 20 minutes seulement. Si tout manque, la dernière réponse du jour reste servie.
 */
const DUREE = 3 * 3_600_000;
const DUREE_PARTIELLE = 20 * 60_000;
const PASSE = 30;
let memoire: { a: number; duree: number; v: DonneesNao } | null = null;
const CPC = 'https://ftp.cpc.ncep.noaa.gov/cwlinks';
/** Points du vent d'ouest : 45°N, 50°N, 55°N × 20°W, 10°W, 0°, 10°E. */
const POINTS = [45, 50, 55].flatMap((lat) => [-20, -10, 0, 10].map((lon) => [lat, lon] as const));

const jourDe = (t: number) => new Date(t).toISOString().slice(0, 10);
const quantile = (l: number[], q: number) => {
  const s = [...l].sort((a, b) => a - b);
  const i = (s.length - 1) * q;
  const a = Math.floor(i);
  return s[a] + (s[Math.min(s.length - 1, a + 1)] - s[a]) * (i - a);
};

async function texte(url: string) {
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(40_000) });
  if (!r.ok) throw new Error(`${url} : ${r.status}`);
  return r.text();
}

export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`nao-zonal:${ip}`, 20, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  if (memoire && Date.now() - memoire.a < memoire.duree) return NextResponse.json({ nao: memoire.v }, { headers: { 'Cache-Control': 'public, max-age=1200' } });
  const raisons: string[] = [];
  try {
    const aujourdhui = jourDe(Date.now());
    const debut = jourDe(Date.now() - PASSE * 86_400_000);
    const lus = await Promise.allSettled([
      texte(`${CPC}/norm.daily.nao.cdas.z500.19500101_current.csv`),
      texte(`${CPC}/norm.daily.nao.gefs.z500.120days.csv`),
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${POINTS.map((p) => p[0]).join(',')}&longitude=${POINTS.map((p) => p[1]).join(',')}&hourly=wind_speed_500hPa,wind_direction_500hPa&models=ecmwf_ifs025&past_days=${PASSE + 1}&forecast_days=15&timezone=UTC`, { cache: 'no-store', signal: AbortSignal.timeout(40_000) }).then((r) => {
        if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
        return r.json() as Promise<{ hourly?: { time: string[]; wind_speed_500hPa: (number | null)[]; wind_direction_500hPa: (number | null)[] } }[]>;
      }),
    ] as const);
    for (const l of lus) if (l.status === 'rejected') raisons.push((l.reason as Error)?.message ?? String(l.reason));
    const cdas = lus[0].status === 'fulfilled' ? lus[0].value : '';
    const gefs = lus[1].status === 'fulfilled' ? lus[1].value : '';
    const vent = lus[2].status === 'fulfilled' ? lus[2].value : [];

    const obs = new Map<string, number>();
    for (const ligne of cdas.split('\n').slice(1)) {
      const [y, m, d, v] = ligne.split(',');
      const j = `${y}-${m?.padStart(2, '0')}-${d?.padStart(2, '0')}`;
      if (j >= debut && Number.isFinite(Number(v)) && v?.trim()) obs.set(j, Number(v));
    }

    // La dernière prévision GEFS : colonnes lead, member, time (départ), nao_index, valid_time.
    const lignes = gefs.split('\n').slice(1).map((l) => l.split(',')).filter((c) => c.length >= 5 && Number.isFinite(Number(c[3])));
    const depart = lignes.reduce((m, c) => (c[2] > m ? c[2] : m), '');
    const membres = new Map<string, number[]>();
    for (const c of lignes) if (c[2] === depart) (membres.get(c[4].trim()) ?? membres.set(c[4].trim(), []).get(c[4].trim())!).push(Number(c[3]));

    // Vent d'ouest : composante u = −v·sin(direction), moyenne des 12 points et des 24 heures du jour.
    const zonal = new Map<string, number[]>();
    const maintenant = new Date().toISOString().slice(0, 13);
    let premierPrevu = '';
    for (const p of vent) {
      const h = p.hourly;
      if (!h) continue;
      h.time.forEach((t, i) => {
        const v = h.wind_speed_500hPa[i];
        const dir = h.wind_direction_500hPa[i];
        if (v == null || dir == null) return;
        const j = t.slice(0, 10);
        (zonal.get(j) ?? zonal.set(j, []).get(j)!).push(-v * Math.sin((dir * Math.PI) / 180));
        if (t.slice(0, 13) > maintenant && !premierPrevu) premierPrevu = j;
      });
    }

    const jours: JourNao[] = [];
    for (let k = 0; k <= PASSE + 16; k++) {
      const j = jourDe(Date.parse(`${debut}T12:00:00Z`) + k * 86_400_000);
      const m = membres.get(j);
      const z = zonal.get(j);
      // Journée incomplète du vent : écartée.
      const zv = z && z.length >= POINTS.length * 20 ? z.reduce((a, b) => a + b, 0) / z.length : null;
      if (!obs.has(j) && !m && zv == null) continue;
      jours.push({
        jour: j,
        obs: obs.get(j) ?? null,
        moyenne: m?.length ? m.reduce((a, b) => a + b, 0) / m.length : null,
        bas: m?.length ? quantile(m, 0.1) : null,
        haut: m?.length ? quantile(m, 0.9) : null,
        zonal: zv == null ? null : Math.round(zv * 10) / 10,
        zonalPrevu: !!premierPrevu && j >= premierPrevu,
      });
    }
    // Chaque partie compte si elle est assez fournie : 5 jours de prévision, 5 jours observés, 5 jours de vent.
    const prevue = !!depart && jours.filter((j) => j.moyenne != null).length >= 5;
    const observee = jours.filter((j) => j.obs != null).length >= 5;
    const venteuse = jours.filter((j) => j.zonal != null).length >= 5;
    if (!prevue) for (const j of jours) Object.assign(j, { moyenne: null, bas: null, haut: null });
    if (!prevue && gefs) raisons.push('prévision GEFS incomplète');
    if (!prevue && !observee && !venteuse) throw new Error(raisons.join(' ; ') || 'aucune donnée');
    const source = [
      observee ? 'Indice NAO : NOAA CPC (observé)' : 'Indice NAO observé (NOAA CPC) indisponible pour l’instant',
      prevue ? `prévision de l’ensemble GEFS du ${depart.slice(8, 10)}/${depart.slice(5, 7)} (31 membres)` : 'prévision GEFS indisponible pour l’instant',
    ].join(', ') + (venteuse ? '. Vent : Open-Meteo, modèle ECMWF IFS' : '. Vent d’ouest (Open-Meteo) indisponible pour l’instant');
    const v: DonneesNao = { jours: jours.filter((j) => j.obs != null || j.moyenne != null || j.zonal != null), depart: prevue ? depart : '', aujourdhui, source };
    const complet = prevue && observee && venteuse;
    if (!complet) console.error('[nao-zonal] réponse partielle :', raisons.join(' ; '));
    memoire = { a: Date.now(), duree: complet ? DUREE : DUREE_PARTIELLE, v };
    return NextResponse.json({ nao: v }, { headers: { 'Cache-Control': `public, max-age=${complet ? 1800 : 600}` } });
  } catch (e) {
    const detail = (e as Error).message;
    console.error('[nao-zonal]', detail);
    // Dernière réponse du jour plutôt que rien.
    if (memoire && memoire.v.aujourdhui === jourDe(Date.now())) return NextResponse.json({ nao: memoire.v }, { headers: { 'Cache-Control': 'public, max-age=300' } });
    return NextResponse.json({ erreur: 'Indice NAO momentanément indisponible.', detail }, { status: 502 });
  }
}
