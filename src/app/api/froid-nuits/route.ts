import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { chargerGraph } from '@/lib/graph/source';
import { normaleDuJour } from '@/lib/carte-meteo/indicateur-thermique';
import { codesDeLaZone } from '@/lib/carte-meteo/zone-de-travail';
import type { DonneesFroid, NuitFroid } from '@/lib/carte-meteo/froid-nuits';

export const dynamic = 'force-dynamic';

/**
 * GET /api/froid-nuits/?p=lat,lon,alt|…&z=<zone> : la mini de chacune des 7 prochaines nuits (18h00 à 9h00), de 2 à 160 communes,
 * et la normale des minimales de la zone (Graph). Open-Meteo, dans l'ordre des modèles voulu : AROME et Harmonie, puis Harmonie seul,
 * puis ARPEGE et ECMWF, puis ECMWF seul (WRF n'est pas sur Open-Meteo). Gardé une heure par liste de communes.
 */
const DUREE = 3_600_000;
const NUITS = 7;
const PAQUET = 50;
const memoire = new Map<string, { a: number; v: DonneesFroid }>();
const MODELES = { arome: 'meteofrance_arome_france', harmonie: 'knmi_harmonie_arome_europe', arpege: 'meteofrance_arpege_europe', ecmwf: 'ecmwf_ifs025' } as const;
type Modele = keyof typeof MODELES;
const GROUPES: { m: Modele[]; lib: string }[] = [
  { m: ['arome', 'harmonie'], lib: 'AROME et Harmonie' },
  { m: ['harmonie'], lib: 'Harmonie' },
  { m: ['ecmwf', 'arpege'], lib: 'ARPEGE et ECMWF' },
  { m: ['ecmwf'], lib: 'ECMWF' },
];
type Reponse = { hourly?: Record<string, (number | null)[] | string[]> };

function point(s: string): [number, number, number] | null {
  const m = s.match(/^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?),(-?\d{1,4})$/);
  if (!m) return null;
  const lat = Math.round(Number(m[1]) * 1000) / 1000;
  const lon = Math.round(Number(m[2]) * 1000) / 1000;
  const alt = Number(m[3]);
  return lat >= 41 && lat <= 51.5 && lon >= -5.5 && lon <= 10 && alt >= -10 && alt <= 4900 ? [lat, lon, alt] : null;
}

const jourParis = (t: number) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
const ajouter = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

async function lire(pts: [number, number, number][]): Promise<Reponse[]> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${pts.map((p) => p[0]).join(',')}&longitude=${pts.map((p) => p[1]).join(',')}&elevation=${pts.map((p) => p[2]).join(',')}&hourly=temperature_2m&models=${Object.values(MODELES).join(',')}&forecast_days=${NUITS + 2}&timezone=Europe%2FParis`;
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(45_000) });
  if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
  const brut = (await r.json()) as Reponse | Reponse[];
  const l = Array.isArray(brut) ? brut : [brut];
  if (l.length !== pts.length) throw new Error('Open-Meteo : réponse incomplète.');
  return l;
}

/** Normale des minimales : moyenne des normales mensuelles des départements de la zone (Graph), ou null. */
async function normales(zone: string): Promise<number[] | null> {
  const g = await chargerGraph().catch(() => null);
  if (!g || !('donnees' in g)) return null;
  const deps = [...new Set(codesDeLaZone(zone).map((d) => (d === '2A' || d === '2B' ? '20' : d)))];
  const l = deps.map((d) => g.donnees.zones[`dep:${d}`]?.normales.tn).filter((x): x is (number | null)[] => !!x && x.every((v) => v != null));
  if (!l.length) return null;
  return Array.from({ length: 12 }, (_, m) => l.reduce((a, x) => a + (x[m] as number), 0) / l.length);
}

export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`froid-nuits:${ip}`, 20, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const q = new URL(req.url).searchParams;
  const points = (q.get('p') ?? '').split('|').map(point);
  const zone = q.get('z') ?? 'france';
  if (!/^(france|reg:[^|]{2,60}|gz:[a-z0-9-]{2,40}|dep:(\d{2}|2A|2B))$/.test(zone)) return NextResponse.json({ erreur: 'Zone inconnue.' }, { status: 400 });
  if (points.length < 2 || points.length > 160 || points.some((p) => !p)) return NextResponse.json({ erreur: 'Communes inconnues (France métropolitaine, 2 à 160).' }, { status: 400 });
  const pts = points as [number, number, number][];
  const cle = `${zone}|${pts.join('|')}`;
  const connu = memoire.get(cle);
  if (connu && Date.now() - connu.a < DUREE) return NextResponse.json({ froid: connu.v }, { headers: { 'Cache-Control': 'public, max-age=900' } });
  try {
    const paquets: [number, number, number][][] = [];
    for (let i = 0; i < pts.length; i += PAQUET) paquets.push(pts.slice(i, i + PAQUET));
    const [reponses, normale] = await Promise.all([Promise.all(paquets.map(lire)).then((l) => l.flat()), normales(zone)]);
    const demain = ajouter(jourParis(Date.now()), 1);
    const nuits: NuitFroid[] = [];
    for (let k = 0; k < NUITS; k++) {
      const jour = ajouter(demain, k);
      const debut = `${ajouter(jour, -1)}T18:00`;
      const fin = `${jour}T09:00`;
      const libelles = new Map<string, number>();
      const tn = reponses.map((r) => {
        const temps = (r.hourly?.time ?? []) as string[];
        const i0 = temps.indexOf(debut);
        const i1 = temps.indexOf(fin);
        if (i0 < 0 || i1 < i0) return null;
        const mini = (m: Modele) => {
          const v = (r.hourly?.[`temperature_2m_${MODELES[m]}`] as (number | null)[] | undefined)?.slice(i0, i1 + 1);
          return v && v.length === i1 - i0 + 1 && v.every((x): x is number => x != null) ? Math.min(...v) : null;
        };
        for (const g of GROUPES) {
          const l = g.m.map(mini);
          if (l.every((x): x is number => x != null)) {
            libelles.set(g.lib, (libelles.get(g.lib) ?? 0) + 1);
            return Math.round((l.reduce((a, b) => a + b, 0) / l.length) * 10) / 10;
          }
        }
        return null;
      });
      if (tn.filter((v) => v != null).length < pts.length * 0.8) break;
      const modeles = [...libelles.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
      nuits.push({ jour, modeles, tn, normale: normale ? Math.round(normaleDuJour(normale, jour) * 10) / 10 : null });
    }
    if (nuits.length < 3) throw new Error('Prévision incomplète.');
    const v: DonneesFroid = { nuits, source: 'Open-Meteo : AROME et Harmonie, puis Harmonie, puis ARPEGE et ECMWF, puis ECMWF' };
    memoire.set(cle, { a: Date.now(), v });
    if (memoire.size > 200) memoire.delete(memoire.keys().next().value!);
    return NextResponse.json({ froid: v }, { headers: { 'Cache-Control': 'public, max-age=900' } });
  } catch (e) {
    console.error('[froid-nuits]', (e as Error).message);
    return NextResponse.json({ erreur: 'Prévisions momentanément indisponibles.' }, { status: 502 });
  }
}
