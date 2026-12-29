import 'server-only';
import { hiversElNino, lireErddap, lireProbas, lireRoni, lireSemaines, ZONES_HIVER, VILLES_HIVER, type DonneesElNino, type HiversElNino, type ZoneHiver } from './el-nino';
import { stationsClimat } from './fiche-climat-serveur';
import { relevesStation } from './releves-jour-serveur';

const CPC = 'https://www.cpc.ncep.noaa.gov';
const ERDDAP = 'https://coastwatch.noaa.gov/erddap/griddap/noaacrwsstanomalyDaily.json';
/** Pacifique de 130°E à 70°W, de 40°N à 40°S, tous les 0,6° (un point sur douze de la grille à 5 km) ; deux morceaux de part et d'autre de 180°, sur la même grille (130,025 + 0,6 × k). */
const MORCEAUX = ['(130.025):12:(179.975)', '(-179.575):12:(-70.025)'].map((lon) => `${ERDDAP}?${encodeURIComponent(`sea_surface_temperature_anomaly[(last)][(40):12:(-40)][${lon}]`)}`);
const SIX_HEURES = 21_600;

async function texte(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { next: { revalidate: SIX_HEURES }, signal: AbortSignal.timeout(40_000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; meteo-outils)' } });
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  }
}

/** Toutes les données El Niño ; chaque morceau peut manquer. Null si rien n'a répondu. */
export async function donneesElNino(): Promise<DonneesElNino | null> {
  const [roni, semaines, probas, ...cartes] = await Promise.all([texte(`${CPC}/data/indices/RONI.ascii.txt`), texte(`${CPC}/data/indices/wksst9120.for`), texte(`${CPC}/products/analysis_monitoring/enso/roni/probabilities/`), ...MORCEAUX.map(texte)]);
  const morceaux = cartes.map((c) => {
    try {
      return c ? JSON.parse(c) : null;
    } catch {
      return null;
    }
  });
  const d: DonneesElNino = {
    carte: morceaux.every(Boolean) ? lireErddap(morceaux, 0.6) : null,
    semaines: semaines ? lireSemaines(semaines).slice(-104) : [],
    roni: roni ? lireRoni(roni) : [],
    ...(probas ? lireProbas(probas) : { probas: [], emise: null }),
  };
  const manque = [!d.carte && 'carte', !d.semaines.length && 'Niño 3.4', !d.roni.length && 'RONI', !d.probas.length && 'prévision'].filter(Boolean);
  if (manque.length) console.error(`El Niño : manque ${manque.join(', ')}`);
  return d.carte || d.semaines.length || d.roni.length || d.probas.length ? d : null;
}

/** Hivers des grands El Niño d'une zone (relevés quotidiens des villes) ; gardés six heures. */
const hivers = new Map<ZoneHiver, { a: number; p: Promise<HiversElNino | null> }>();
export function hiversElNinoServeur(zone: ZoneHiver): Promise<HiversElNino | null> {
  const g = hivers.get(zone);
  if (g && Date.now() - g.a < SIX_HEURES * 1000) return g.p;
  const p = (async () => {
    const texteRoni = await texte(`${CPC}/data/indices/RONI.ascii.txt`);
    const roni = texteRoni ? lireRoni(texteRoni) : [];
    if (!roni.length) return null;
    const liste = await stationsClimat();
    const stations = (
      await Promise.all(
        ZONES_HIVER[zone].stations.map(async (id) => {
          try {
            return { id, nom: VILLES_HIVER[id] ?? liste.find((s) => s[0] === id)?.[1] ?? id, r: await relevesStation(id) };
          } catch {
            return null;
          }
        })
      )
    ).filter((s): s is NonNullable<typeof s> => !!s);
    if (!stations.length) return null;
    const h = hiversElNino(zone, stations, roni, new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }));
    return h.lignes.length ? h : null;
  })();
  p.catch(() => hivers.delete(zone)).then((x) => x || hivers.delete(zone));
  hivers.set(zone, { a: Date.now(), p });
  return p;
}
