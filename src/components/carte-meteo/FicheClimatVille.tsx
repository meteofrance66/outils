'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche, type Dessin } from './AfficheFiche';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { sourceFiche, sousTitreFiche, stationDeZone, stationVille, texteFiche, titreFiche, trierStations, villeDe, VILLES_CLIMAT, type FicheClimat, type StationClimat } from '@/lib/carte-meteo/fiche-climat';
import { dessinerFiche } from '@/lib/carte-meteo/fiche-climat-dessin';

async function lire<T>(adresse: string): Promise<T> {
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

interface Props {
  logoId: string;
  /** Départements de la zone choisie au-dessus (Studio Presse) ; nul : la France, avec Perpignan d'abord. */
  departements?: ReadonlySet<string> | null;
  /** Miniature du Studio Presse : l'affiche seule. */
  miniature?: boolean;
}

/** Fiche climat d'une ville : normales 1991-2020, jours de gel, de chaleur et de pluie, records, en une affiche (JPG, MP4, GIF). */
export default function FicheClimatVille({ logoId, departements = null, miniature }: Props) {
  const [stations, setStations] = useState<StationClimat[]>([]);
  const [choisie, setChoisie] = useState<string | null>(null);
  const [fiche, setFiche] = useState<FicheClimat | null>(null);
  const [recherche, setRecherche] = useState('');
  const [erreur, setErreur] = useState('');
  const zone = departements ? [...departements].sort().join(' ') : '';

  useEffect(() => {
    let actif = true;
    lireCatalogue().then((l) => actif && setStations(l), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);
  // Autre zone choisie au-dessus : sa ville principale.
  useEffect(() => setChoisie(null), [zone]);

  const station = useMemo(
    () => stations.find((s) => s[0] === choisie) ?? (stations.length ? stationDeZone(stations, zone ? new Set(zone.split(' ')) : null) : undefined),
    [stations, choisie, zone],
  );
  const id = station?.[0];
  useEffect(() => {
    if (!id) return;
    let actif = true;
    setErreur('');
    lire<{ fiche: FicheClimat }>(`/api/fiche-climat/?station=${id}`).then((j) => actif && setFiche(j.fiche), (e: Error) => {
      if (!actif) return;
      setFiche(null);
      setErreur(e.message);
    });
    return () => {
      actif = false;
    };
  }, [id]);

  const departementsPrets = useMemo(() => [...new Set(stations.map((s) => s[2]))].sort(), [stations]);
  const duDepartement = useMemo(() => trierStations(stations.filter((s) => s[2] === station?.[2])), [stations, station]);
  const noms = useMemo(() => stations.map((s) => [s[0], `${s[1]} (${s[2]})`] as const), [stations]);
  const dessiner = useCallback<Dessin>((ctx, mise, hab, textes, ratio, t) => dessinerFiche(ctx, fiche!, mise, hab, textes, ratio, t), [fiche]);
  const chercher = (texte: string) => {
    setRecherche(texte);
    const trouvee = noms.find((n) => n[1] === texte);
    if (!trouvee) return;
    setChoisie(trouvee[0]);
    setRecherche('');
  };

  return (
    <AfficheFiche
      dessiner={fiche && dessiner}
      aJour={fiche?.id === id}
      titre={fiche ? titreFiche(fiche) : ''}
      sous={fiche ? sousTitreFiche(fiche) : ''}
      source={fiche ? sourceFiche(fiche) : ''}
      nom={fiche ? `fiche climat ${fiche.nom} ${fiche.dep}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={fiche ? texteFiche(fiche) : ''}
      reglages={<>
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
      </>}
    >
      {fiche && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm tabular-nums">
            <caption className="mb-2 text-left text-lg font-bold">{fiche.nom}, mois par mois (moyennes 1991-2020)</caption>
            <thead>
              <tr className="border-b border-border text-left">
                {['Mois', 'Mini', 'Maxi', 'Moyenne', 'Pluie', ...(fiche.an.soleil != null ? ['Soleil'] : [])].map((x) => <th key={x} className="py-1.5 pr-3">{x}</th>)}
              </tr>
            </thead>
            <tbody>
              {fiche.mois.map((m, i) => (
                <tr key={i} className="border-b border-border">
                  <th scope="row" className="py-1.5 pr-3 text-left font-semibold">{new Date(Date.UTC(2020, i, 1)).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' })}</th>
                  {[m.tn, m.tx, m.tm].map((v, k) => <td key={k} className="py-1.5 pr-3">{v.toFixed(1).replace('.', ',').replace('-', '−')}°C</td>)}
                  <td className="py-1.5 pr-3">{Math.round(m.rr)} mm</td>
                  {fiche.an.soleil != null && <td className="py-1.5 pr-3">{Math.round(m.soleil!)} h</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Chiffres de la fiche climatologique officielle de Météo-France. La station est parfois à l’aéroport ou hors du centre : en ville, les nuits sont souvent plus douces. Jour de gel : mini de 0°C ou moins. Jour de pluie : 1 mm ou plus. Vent fort : rafale de 58 km/h ou plus, compté seulement
        dans certaines stations. Les records commencent avec les mesures de la station : une station récente a des records moins marquants.
      </p>
    </AfficheFiche>
  );
}
