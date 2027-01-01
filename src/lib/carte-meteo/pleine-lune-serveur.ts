import 'server-only';
import * as A from 'astronomy-engine';
import { VILLES_REPERES, villesDuDepartement, type VilleRepere } from './villes-coords';
import { codesDeLaZone } from './zone-de-travail';
import type { PleineLune, VilleLune } from './pleine-lune';

/**
 * Pleines Lunes à venir et lever de la Lune dans les villes d'une zone (Astronomy Engine, comme lune.py), et nébulosité prévue
 * par Open-Meteo au lever quand le soir est à moins de 15 jours. Gardé 3 heures par zone.
 */
const JOURS = 'dimanche lundi mardi mercredi jeudi vendredi samedi'.split(' ');
const MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ');
/** Les villes de lune.py pour la France. */
const VILLES_FRANCE = ['Paris', 'Lille', 'Strasbourg', 'Brest', 'Nantes', 'Bordeaux', 'Toulouse', 'Lyon', 'Marseille', 'Nice', 'Perpignan', 'Ajaccio'];
const NOMS: Record<number, string> = {
  1: 'Lune du Loup', 2: 'Lune des Neiges', 3: 'Lune du Ver', 4: 'Lune Rose', 5: 'Lune des Fleurs', 6: 'Lune des Fraises',
  7: 'Lune du Cerf', 8: 'Lune de l’Esturgeon', 9: 'Lune des Moissons', 10: 'Lune du Chasseur', 11: 'Lune du Castor', 12: 'Lune Froide',
};
const DUREE = 3 * 3_600_000;
const memoire = new Map<string, { a: number; v: PleineLune[] }>();

/** Date et heure de Paris d'un instant. */
function paris(d: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(d.getTime() + 30_000))
      .map((x) => [x.type, x.value]),
  );
  return { jour: `${p.year}-${p.month}-${p.day}`, h: Number(p.hour), m: p.minute };
}
const heure = (d: Date) => {
  const p = paris(d);
  return `${p.h}h${p.m}`;
};
const ajoute = (jour: string, n: number) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
function ecrireJour(jour: string, avecMois = true): string {
  const d = new Date(`${jour}T12:00:00Z`);
  const n = d.getUTCDate();
  return `${JOURS[d.getUTCDay()]} ${n === 1 ? '1er' : n}${avecMois ? ` ${MOIS[d.getUTCMonth()]}` : ''}`;
}

/** Lever (ou coucher) d'un astre le jour donné (heure de Paris) ; null s'il n'y en a pas ce jour-là. */
function lever(astre: A.Body, v: VilleRepere, jour: string, sens = +1): Date | null {
  const depart = new Date(Date.parse(`${jour}T00:00:00Z`) - 2 * 3_600_000);
  const t = A.SearchRiseSet(astre, new A.Observer(v[1], v[2], 0), sens, depart, 1.1);
  return t && paris(t.date).jour === jour ? t.date : null;
}

function direction(v: VilleRepere, d: Date): string {
  const obs = new A.Observer(v[1], v[2], 0);
  const e = A.Equator(A.Body.Moon, d, obs, true, true);
  const az = A.Horizon(d, obs, e.ra, e.dec, 'normal').azimuth;
  return az < 67.5 ? 'le nord-est' : az <= 112.5 ? 'l’est' : 'le sud-est';
}

/** Villes de la zone : celles de lune.py pour la France, sinon les plus grandes villes de ses départements (9 au plus). */
function villesDeLaZone(zone: string): VilleRepere[] {
  if (zone === 'france' || zone.startsWith('gz:')) return VILLES_FRANCE.map((n) => VILLES_REPERES.find((v) => v[0] === n)!).filter(Boolean);
  if (zone.startsWith('dep:')) {
    const l = villesDuDepartement(zone.slice(4));
    if (l.length) return l.slice(0, 6);
  }
  const codes = new Set(codesDeLaZone(zone));
  const l = VILLES_REPERES.filter((v) => codes.has(v[3]));
  // Une ville par département d'abord (la plus grande), puis les autres.
  const une = l.filter((v, i) => l.findIndex((w) => w[3] === v[3]) === i);
  const liste = [...une, ...l.filter((v) => !une.includes(v))].slice(0, 9);
  return liste.length ? liste : VILLES_REPERES.filter((v) => v[0] === 'Paris');
}

type Brute = { t: Date; km: number; rang: PleineLune['rang']; nom: string };

/** Les pleines Lunes d'une année (heure de Paris), avec la plus proche, la plus lointaine et les noms. */
function pleinesLunesDe(annee: number): Brute[] {
  const L: Brute[] = [];
  let t = A.SearchMoonPhase(180, new Date(Date.UTC(annee, 0, 1) - 2 * 86_400_000), 40);
  while (t && Number(paris(t.date).jour.slice(0, 4)) <= annee) {
    if (Number(paris(t.date).jour.slice(0, 4)) === annee) L.push({ t: t.date, km: A.GeoMoon(t).Length() * A.KM_PER_AU, rang: '', nom: '' });
    t = A.SearchMoonPhase(180, t.AddDays(25), 10);
  }
  L.reduce((a, b) => (b.km < a.km ? b : a)).rang = 'grande';
  L.reduce((a, b) => (b.km > a.km ? b : a)).rang = 'petite';
  // Lune des Moissons : la plus proche de l'équinoxe d'automne ; la suivante est celle du Chasseur.
  const equinoxe = A.Seasons(annee).sep_equinox.date.getTime();
  const moissons = L.reduce((a, b) => (Math.abs(b.t.getTime() - equinoxe) < Math.abs(a.t.getTime() - equinoxe) ? b : a));
  L.forEach((x, i) => {
    const mois = Number(paris(x.t).jour.slice(5, 7));
    const avant = L[i - 1];
    if (avant && paris(avant.t).jour.slice(0, 7) === paris(x.t).jour.slice(0, 7)) x.nom = 'Lune bleue';
    else if (x === moissons) x.nom = NOMS[9];
    else if (avant === moissons) x.nom = NOMS[10];
    else x.nom = NOMS[mois === 9 && x.t.getTime() < moissons.t.getTime() ? 8 : mois === 10 && x.t.getTime() > moissons.t.getTime() ? 11 : mois];
  });
  return L;
}

/** Le soir à conseiller : la Lune se lève au plus près du coucher du Soleil, et au plus près de l'instant de la pleine Lune. */
function soirConseille(t: Date, v: VilleRepere): string {
  const jour = paris(t).jour;
  const choix: [number, string][] = [];
  for (const k of [-1, 0, 1]) {
    const j = ajoute(jour, k);
    const r = lever(A.Body.Moon, v, j);
    const s = lever(A.Body.Sun, v, j, -1);
    if (r && s) choix.push([Math.abs(r.getTime() - s.getTime()) / 60_000 + Math.abs(r.getTime() - t.getTime()) / 3_600_000, j]);
  }
  return choix.sort((a, b) => a[0] - b[0])[0]?.[1] ?? jour;
}

function eclipse(t: Date): string {
  const e = A.SearchLunarEclipse(new Date(t.getTime() - 3 * 86_400_000));
  if (Math.abs(e.peak.date.getTime() - t.getTime()) > 86_400_000) return '';
  const obs = new A.Observer(48.857, 2.352, 0);
  const q = A.Equator(A.Body.Moon, e.peak, obs, true, true);
  if (A.Horizon(e.peak, obs, q.ra, q.dec, 'normal').altitude < 0) return '';
  const genre = e.kind === A.EclipseKind.Total ? 'totale' : e.kind === A.EclipseKind.Partial ? 'partielle' : 'par la pénombre, à peine visible';
  return `Éclipse de Lune ${genre} cette nuit-là, maximum ${ecrireJour(paris(e.peak.date).jour)} à ${heure(e.peak.date)} : l’affiche n’en parle pas.`;
}

type Nuages = { hourly?: { time: string[]; cloud_cover: (number | null)[] } };

/** Nébulosité moyenne pendant les 3 heures qui suivent chaque lever ; null si Open-Meteo ne répond pas ou hors de portée. */
async function nuagesAuLever(villes: VilleRepere[], leves: Date[]): Promise<(number | null)[]> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${villes.map((v) => v[1]).join(',')}&longitude=${villes.map((v) => v[2]).join(',')}&hourly=cloud_cover&forecast_days=16&timezone=GMT`;
  try {
    const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
    const rep = (await r.json()) as Nuages | Nuages[];
    const liste = Array.isArray(rep) ? rep : [rep];
    return leves.map((d, k) => {
      const h = liste[k]?.hourly;
      if (!h) return null;
      const debut = d.getTime() - 30 * 60_000;
      const vals = h.time
        .map((t, i) => [Date.parse(`${t}:00Z`), h.cloud_cover[i]] as const)
        .filter(([t, c]) => t >= debut && t <= debut + 3.5 * 3_600_000 && c != null)
        .map(([, c]) => c as number);
      return vals.length >= 2 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
    });
  } catch (e) {
    console.error('[pleine-lune]', (e as Error).message);
    return leves.map(() => null);
  }
}

async function calculer(zone: string, chez: string): Promise<PleineLune[]> {
  const maintenant = Date.now();
  const an = Number(paris(new Date()).jour.slice(0, 4));
  // La pleine Lune d'hier compte encore (on la voit le soir même) ; puis les deux suivantes.
  const toutes = [...pleinesLunesDe(an), ...pleinesLunesDe(an + 1)].filter((x) => x.t.getTime() > maintenant - 36 * 3_600_000).slice(0, 3);
  const villes = villesDeLaZone(zone);
  const sortie: PleineLune[] = [];
  for (const x of toutes) {
    const soir = soirConseille(x.t, villes[0]);
    const leves = villes.map((v) => lever(A.Body.Moon, v, soir));
    const aPortee = Date.parse(`${soir}T23:00:00Z`) - maintenant < 15 * 86_400_000;
    const gardees = villes.map((v, i) => [v, leves[i]] as const).filter((p): p is readonly [VilleRepere, Date] => !!p[1]);
    const nuages = aPortee ? await nuagesAuLever(gardees.map((p) => p[0]), gardees.map((p) => p[1])) : gardees.map(() => null);
    const p = paris(x.t);
    const nuit = p.h >= 20 || p.h < 6;
    const veille = p.h < 6 ? ajoute(p.jour, -1) : p.jour;
    const lendemain = ajoute(veille, 1);
    const memeMois = veille.slice(5, 7) === lendemain.slice(5, 7);
    const quand = nuit ? `dans la nuit de ${ecrireJour(veille, !memeMois)} à ${ecrireJour(lendemain)}` : `ce ${ecrireJour(p.jour)}`;
    const liste: VilleLune[] = gardees
      .map(([v, d], i) => ({ nom: v[0], heure: heure(d), lever: d.toISOString(), direction: direction(v, d), nuages: nuages[i] }))
      // La première ville (la plus grande) reste en tête : c'est elle qui donne la direction et l'heure principale.
      .sort((a, b) => (a.nom === villes[0][0] ? -1 : b.nom === villes[0][0] ? 1 : a.lever.localeCompare(b.lever)));
    sortie.push({
      instant: x.t.toISOString(),
      heure: heure(x.t),
      quand,
      soir,
      soirTexte: ecrireJour(soir),
      annee: Number(soir.slice(0, 4)),
      km: Math.round(x.km / 100) * 100,
      rang: x.rang,
      nom: x.nom,
      eclipse: eclipse(x.t),
      chez,
      villes: liste,
      meteo: liste.some((v) => v.nuages != null),
    });
  }
  return sortie;
}

export async function pleinesLunes(zone: string, chez: string): Promise<PleineLune[]> {
  const m = memoire.get(zone);
  if (m && Date.now() - m.a < DUREE) return m.v;
  const v = await calculer(zone, chez);
  memoire.set(zone, { a: Date.now(), v });
  if (memoire.size > 200) memoire.delete(memoire.keys().next().value!);
  return v;
}
