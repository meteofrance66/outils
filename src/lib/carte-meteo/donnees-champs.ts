/**
 * Prévisions des « cartes en couleurs » lues côté navigateur : France entière (96 départements) ou un département (ses villes et ses
 * communes de montagne), jour par jour, au format de la planche (`PointChampJour`).
 */
import { COORDS_DEPARTEMENTS } from './departements-coords';
import type { PointChampJour } from './planche-champs';
import { pictoDuJour, versPointJour } from './planches-jours';
import type { PointCarte } from './previsions-modeles';

export const versChamp = (p: PointCarte): PointChampJour | null => {
  const lat = p.lat ?? COORDS_DEPARTEMENTS[p.code]?.lat;
  const lon = p.lon ?? COORDS_DEPARTEMENTS[p.code]?.lon;
  if (lat == null || lon == null) return null;
  const jour = versPointJour({ ...p, lat, lon })!;
  return {
    code: p.code, nom: p.ville ?? p.nom, lat, lon, tx: p.maxi, tn: p.mini, tap: p.tempApresMidi, pluie: p.pluieJournee, pluie5: p.pluieDes5h, rafale: p.rafaleJournee,
    ...(p.rafaleIlesJournee != null ? { rafaleIles: p.rafaleIlesJournee } : {}),
    heures: p.heuresJournee,
    dep: (p as PointCarte & { dep?: string }).dep,
    picto: pictoDuJour(jour),
    ...(p.neigeJournee ? { flocon: { lat, lon, neige: p.neigeJournee } } : {}),
  };
};

/**
 * France : les valeurs sont celles des chefs-lieux, en plaine. La neige des hauteurs est lue à part (communes à 1 000 m et plus,
 * une par département) et rattachée au département ; sans réponse, la carte reste simplement sans ces flocons.
 */
export async function avecFlocons(points: PointChampJour[], modele: string, date: string, signal?: AbortSignal): Promise<PointChampJour[]> {
  const r = await fetch(`/api/carte-meteo/previsions/?modele=${modele}&date=${date}&montagne=1&alt=1000`, { signal }).catch((e: Error) => (e.name === 'AbortError' ? Promise.reject(e) : null));
  if (!r?.ok) return points;
  const hautes = new Map(((await r.json()) as { points?: (PointCarte & { dep: string })[] }).points?.map((m) => [m.dep, m]) ?? []);
  return points.map((p) => {
    const m = hautes.get(p.code);
    return m?.neigeJournee && m.lat != null && m.lon != null && m.neigeJournee > (p.flocon?.neige ?? 0) ? { ...p, flocon: { lat: m.lat, lon: m.lon, neige: m.neigeJournee } } : p;
  });
}

async function lire(url: string, signal?: AbortSignal): Promise<PointChampJour[]> {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { erreur?: string } | null)?.erreur ?? 'Prévisions momentanément indisponibles');
  return (((await r.json()) as { points?: PointCarte[] }).points ?? []).map(versChamp).filter((x): x is PointChampJour => x != null);
}

/** Un jour pour la France (`dep` null), un département (`dep` : son code) ou une région (`dep` : les codes de ses départements) : null si rien n'est disponible. */
export async function chargerJourChamps(modele: string, date: string, dep: string | string[] | null, signal?: AbortSignal): Promise<PointChampJour[] | null> {
  const base = `/api/carte-meteo/previsions/?modele=${modele}&date=${date}`;
  if (!dep) {
    const points = await lire(base, signal);
    return points.length > 0 ? avecFlocons(points, modele, date, signal) : null;
  }
  const zone = Array.isArray(dep) && dep.length > 1 ? `deps=${dep.join(',')}` : `dep=${Array.isArray(dep) ? dep[0] : dep}`;
  const [villes, montagne] = await Promise.all([lire(`${base}&${zone}`, signal), lire(`${base}&${zone}&montagne=1&alt=1000`, signal).catch(() => [] as PointChampJour[])]);
  if (villes.length === 0) return null;
  // Une commune de montagne à moins de 3 km d'une ville est écartée (deux valeurs différentes au même endroit feraient une tache).
  const loin = montagne.filter((m) => villes.every((v) => Math.hypot((v.lat - m.lat) * 111, (v.lon - m.lon) * 82) > 3));
  return [...villes, ...loin];
}

/** Plusieurs jours : un jour sans prévision vaut null (la carte l'écrit). */
export async function chargerJoursChamps(modele: string, dates: string[], dep: string | string[] | null, signal?: AbortSignal): Promise<Record<string, PointChampJour[] | null>> {
  const r = await Promise.all(dates.map(async (d) => [d, await chargerJourChamps(modele, d, dep, signal).catch((e: Error) => (e.name === 'AbortError' ? Promise.reject(e) : null))] as const));
  return Object.fromEntries(r);
}
