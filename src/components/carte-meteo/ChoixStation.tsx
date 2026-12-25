'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { boutonFiche, champFiche } from './AfficheFiche';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { stationDeZone, stationVille, trierStations, villeDe, VILLES_CLIMAT, type StationClimat } from '@/lib/carte-meteo/fiche-climat';

export async function lire<T>(adresse: string): Promise<T> {
  const r = await fetch(adresse);
  const j = (await r.json().catch(() => null)) as (T & { erreur?: string }) | null;
  if (!r.ok || !j) throw new Error(j?.erreur ?? 'Fiches climat momentanément indisponibles.');
  return j;
}
/** Le catalogue des stations ne se charge qu'une fois par page (miniature, puis fiche ouverte). */
let catalogue: Promise<StationClimat[]> | null = null;
const lireCatalogue = () =>
  (catalogue ??= lire<{ stations: StationClimat[] }>('/api/fiche-climat/').then((j) => j.stations).catch((e) => {
    catalogue = null;
    throw e;
  }));

/**
 * Choix d'une ville et de sa station (fiche climat, manque de pluie) : grandes villes d'un clic, recherche, département, station.
 * `seulement` : les stations proposées, quand toutes n'ont pas la mesure.
 * `departements` : la zone choisie au-dessus (Studio Presse) ; nul : la France, avec Perpignan d'abord.
 */
export function useStationVille(departements: ReadonlySet<string> | null, seulement?: ReadonlySet<string>): { id: string | undefined; erreur: string; reglages: ReactNode } {
  const [stations, setStations] = useState<StationClimat[]>([]);
  const [choisie, setChoisie] = useState<string | null>(null);
  const [recherche, setRecherche] = useState('');
  const [erreur, setErreur] = useState('');
  const zone = departements ? [...departements].sort().join(' ') : '';

  useEffect(() => {
    let actif = true;
    lireCatalogue().then((l) => actif && setStations(seulement ? l.filter((s) => seulement.has(s[0])) : l), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [seulement]);
  // Autre zone choisie au-dessus : sa ville principale.
  useEffect(() => setChoisie(null), [zone]);

  const station = useMemo(
    () => stations.find((s) => s[0] === choisie) ?? (stations.length ? stationDeZone(stations, zone ? new Set(zone.split(' ')) : null) : undefined),
    [stations, choisie, zone],
  );
  const id = station?.[0];
  const departementsPrets = useMemo(() => [...new Set(stations.map((s) => s[2]))].sort(), [stations]);
  const duDepartement = useMemo(() => trierStations(stations.filter((s) => s[2] === station?.[2])), [stations, station]);
  const noms = useMemo(() => stations.map((s) => [s[0], `${s[1]} (${s[2]})`] as const), [stations]);
  const chercher = (texte: string) => {
    setRecherche(texte);
    const trouvee = noms.find((n) => n[1] === texte);
    if (!trouvee) return;
    setChoisie(trouvee[0]);
    setRecherche('');
  };

  return {
    id,
    erreur: erreur || (stations.length && !id ? 'Aucune station de cette zone ne fait cette mesure. Choisissez une zone plus grande.' : ''),
    reglages: (
      <>
        <div role="group" aria-label="Villes" className="flex w-full flex-wrap gap-1.5">
          {VILLES_CLIMAT.map((v) => {
            const s = stationVille(stations, v);
            return s && (
              <button key={v[0]} type="button" className={boutonFiche(s[0] === id)} aria-pressed={s[0] === id} onClick={() => setChoisie(s[0])}>{villeDe({ nom: s[1], dep: s[2] })}</button>
            );
          })}
        </div>
        <label className="min-w-0 text-sm font-medium">
          <span className="mb-1 block">Chercher une ville</span>
          <input type="search" list="villes-fiche-climat" className={`${champFiche} w-56 max-w-full`} value={recherche} placeholder="Narbonne, Aurillac…" onChange={(e) => chercher(e.target.value)} />
          <datalist id="villes-fiche-climat">{noms.map(([k, n]) => <option key={k} value={n} />)}</datalist>
        </label>
        <label className="min-w-0 text-sm font-medium">
          <span className="mb-1 block">Département</span>
          <select className={`${champFiche} max-w-full`} value={station?.[2] ?? ''} onChange={(e) => setChoisie(stationDeZone(stations, new Set([e.target.value]))?.[0] ?? null)}>
            {departementsPrets.map((d) => <option key={d} value={d}>{d} — {DEPARTEMENTS_FR[d] ?? d}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-sm font-medium">
          <span className="mb-1 block">Station</span>
          <select className={`${champFiche} max-w-full`} value={id ?? ''} onChange={(e) => setChoisie(e.target.value)}>
            {duDepartement.map((s) => <option key={s[0]} value={s[0]}>{s[1]} ({s[3]} m{s[5] ? '' : ', fermée'})</option>)}
          </select>
        </label>
      </>
    ),
  };
}
