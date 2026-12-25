'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import AfficheFiche, { boutonFiche, champFiche, type Dessin } from './AfficheFiche';
import { MOIS_FR } from '@/lib/carte-meteo/bilans-temperature';
import { libellePeriode, nomDep, pourcent, PREMIERE_ANNEE, sourceBilan, sousTitreBilan, texteBilan, titreBilan, type BilanDepartement, type Extreme, type StationBilan } from '@/lib/carte-meteo/bilan-departement';
import { dessinerBilan } from '@/lib/carte-meteo/bilan-departement-dessin';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { degres, milliers, VILLES_CLIMAT } from '@/lib/carte-meteo/fiche-climat';

const RAPIDES = ['66', '11', '09', '34', '31', '13', '75'];
const CODES = Object.keys(DEPARTEMENTS_FR).filter((d) => d !== '20' && d < '96').sort();
/** Département montré d'office : les Pyrénées-Orientales si la zone les contient, sinon celui d'une grande ville, sinon le premier. */
const deZone = (deps: string[]) => (!deps.length || deps.includes('66') ? '66' : (VILLES_CLIMAT.find((v) => deps.includes(v[1]))?.[1] ?? deps[0]));

const date = (d: string) => (d.length === 7 ? MOIS_FR[Number(d.slice(5)) - 1] : `${Number(d.slice(8))}/${d.slice(5, 7)}`);
const daté = (e: Extreme | null, ecrire: (v: number) => string): ReactNode => e && <>{ecrire(e[0])} <span className="text-xs text-muted">{date(e[1])}</span></>;
const kmh = (v: number) => `${Math.round(v)} km/h`;
interface ColonneTable { nom: string; valeur: (s: StationBilan) => number | null | undefined; texte: (s: StationBilan) => ReactNode }
const COLONNES: ColonneTable[] = [
  { nom: 'Pluie', valeur: (s) => s.rr, texte: (s) => s.rr != null && `${milliers(s.rr)} mm` },
  { nom: 'Pluie / normale', valeur: (s) => (s.rr != null && s.rrN ? s.rr / s.rrN : null), texte: (s) => s.rr != null && s.rrN != null && pourcent(s.rr, s.rrN) },
  { nom: 'Jours de pluie', valeur: (s) => s.jp, texte: (s) => s.jp },
  { nom: 'Moyenne', valeur: (s) => s.tm, texte: (s) => s.tm != null && degres(s.tm) },
  { nom: 'Le plus chaud', valeur: (s) => s.tx?.[0], texte: (s) => daté(s.tx, degres) },
  { nom: 'Le plus froid', valeur: (s) => s.tn?.[0], texte: (s) => daté(s.tn, degres) },
  { nom: 'Jours de gel', valeur: (s) => s.gel, texte: (s) => s.gel },
  { nom: 'Jours à 30°C', valeur: (s) => s.chaud, texte: (s) => s.chaud },
  { nom: 'Nuits à plus de 20°C', valeur: (s) => s.trop, texte: (s) => s.trop },
  { nom: 'Rafale', valeur: (s) => s.raf?.[0], texte: (s) => daté(s.raf, kmh) },
  { nom: 'Pluie en un jour', valeur: (s) => s.pj?.[0], texte: (s) => daté(s.pj, (v) => `${Math.round(v)} mm`) },
  { nom: 'Soleil', valeur: (s) => s.soleil, texte: (s) => s.soleil != null && `${milliers(s.soleil)} h` },
];

interface Props {
  logoId: string;
  /** Départements de la zone choisie au-dessus (Studio Presse) ; nul : la France, avec les Pyrénées-Orientales d'abord. */
  departements?: ReadonlySet<string> | null;
  miniature?: boolean;
}

/** Bilan d'un département, une année ou un mois depuis 1959 : moyennes, rang, extrêmes, et le tableau de toutes ses stations. */
export default function BilanDepartementFiche({ logoId, departements = null, miniature }: Props) {
  const zone = departements ? [...departements].sort().join(' ') : '';
  const [dep, setDep] = useState(() => deZone(zone ? zone.split(' ') : []));
  const [annee, setAnnee] = useState<number | null>(null);
  const [mois, setMois] = useState<number | null>(null);
  const [bilan, setBilan] = useState<BilanDepartement | null>(null);
  const [fin, setFin] = useState('');
  const [erreur, setErreur] = useState('');
  /** Colonne du tri, -1 : le nom. */
  const [tri, setTri] = useState<{ col: number; sens: 1 | -1 }>({ col: -1, sens: 1 });

  // Autre zone choisie au-dessus : son département principal.
  useEffect(() => setDep(deZone(zone ? zone.split(' ') : [])), [zone]);
  useEffect(() => {
    const arret = new AbortController();
    setErreur('');
    fetch(`/api/bilan-departement/?dep=${dep}${annee ? `&annee=${annee}` : ''}${mois ? `&mois=${mois}` : ''}`, { signal: arret.signal })
      .then(async (r) => {
        const j = (await r.json().catch(() => null)) as { bilan?: BilanDepartement; erreur?: string } | null;
        if (!r.ok || !j?.bilan) throw new Error(j?.erreur ?? 'Bilans momentanément indisponibles.');
        setBilan(j.bilan);
        setFin(j.bilan.fin);
      })
      .catch((e: Error) => {
        if (arret.signal.aborted) return;
        setBilan(null);
        setErreur(e.message);
      });
    return () => arret.abort();
  }, [dep, annee, mois]);

  const dessiner = useCallback<Dessin>((ctx, mise, hab, textes, ratio, t) => dessinerBilan(ctx, bilan!, mise, hab, textes, ratio, t), [bilan]);
  const stations = useMemo(() => {
    const l = [...(bilan?.stations ?? [])];
    if (tri.col < 0) return tri.sens === 1 ? l : l.reverse();
    const v = COLONNES[tri.col].valeur;
    // Sans valeur : en bas, quel que soit le sens.
    return l.sort((a, b) => (v(a) == null ? 1 : 0) - (v(b) == null ? 1 : 0) || tri.sens * ((v(a) ?? 0) - (v(b) ?? 0)));
  }, [bilan, tri]);
  const [af, mf] = fin.split('-').map(Number);
  const choisie = annee ?? bilan?.annee ?? null;
  const changerAnnee = (a: number) => {
    setAnnee(a);
    if (a === af && mois && mois > mf) setMois(null);
  };
  const trier = (col: number) => setTri((t) => ({ col, sens: t.col === col ? (t.sens === 1 ? -1 : 1) : col < 0 ? 1 : -1 }));
  const entete = (nom: string, col: number) => (
    <th key={nom} scope="col" aria-sort={tri.col === col ? (tri.sens === 1 ? 'ascending' : 'descending') : 'none'} className="py-1.5 pr-3 align-bottom">
      <button type="button" className="text-left font-bold hover:text-[#e00020]" title={`Classer : ${nom}`} onClick={() => trier(col)}>{nom}{tri.col === col ? (tri.sens === 1 ? ' ▲' : ' ▼') : ''}</button>
    </th>
  );

  return (
    <AfficheFiche
      dessiner={bilan && dessiner}
      aJour={!!bilan && bilan.dep === dep && bilan.annee === choisie && bilan.mois === mois}
      titre={bilan ? titreBilan(bilan) : ''}
      sous={bilan ? sousTitreBilan(bilan) : ''}
      source={bilan ? sourceBilan(bilan) : ''}
      nom={bilan ? `bilan ${nomDep(bilan.dep)} ${libellePeriode(bilan)}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={bilan ? texteBilan(bilan) : ''}
      reglages={<>
        <div role="group" aria-label="Départements" className="flex w-full flex-wrap gap-1.5">
          {RAPIDES.map((d) => <button key={d} type="button" className={boutonFiche(d === dep)} aria-pressed={d === dep} onClick={() => setDep(d)}>{nomDep(d)}</button>)}
        </div>
        <label className="min-w-0 text-sm font-medium">
          <span className="mb-1 block">Département</span>
          <select className={`${champFiche} max-w-full`} value={dep} onChange={(e) => setDep(e.target.value)}>
            {CODES.map((d) => <option key={d} value={d}>{d} — {nomDep(d)}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Année</span>
          <select className={champFiche} value={choisie ?? ''} onChange={(e) => changerAnnee(Number(e.target.value))}>
            {af ? Array.from({ length: af - PREMIERE_ANNEE + 1 }, (_, i) => af - i).map((a) => <option key={a} value={a}>{a}</option>) : <option value="">…</option>}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Période</span>
          <select className={champFiche} value={mois ?? ''} onChange={(e) => setMois(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Toute l’année</option>
            {MOIS_FR.map((m, i) => <option key={m} value={i + 1} disabled={choisie === af && i + 1 > mf}>{m.charAt(0).toUpperCase() + m.slice(1)}</option>)}
          </select>
        </label>
      </>}
    >
      {bilan && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-sm tabular-nums">
            <caption className="mb-2 text-left text-lg font-bold">{nomDep(bilan.dep)}, {libellePeriode(bilan)} : les {bilan.stations.length} stations</caption>
            <thead>
              <tr className="border-b border-border text-left">{[entete('Station', -1), ...COLONNES.map((c, i) => entete(c.nom, i))]}</tr>
            </thead>
            <tbody>
              {stations.map((s) => (
                <tr key={s.id} className="border-b border-border">
                  <th scope="row" className="py-1.5 pr-3 text-left font-semibold">{s.nom} <span className="whitespace-nowrap text-xs font-normal text-muted">{milliers(s.alt)} m</span></th>
                  {COLONNES.map((c) => {
                    const x = c.texte(s);
                    return <td key={c.nom} className="whitespace-nowrap py-1.5 pr-3">{x == null || x === false ? '–' : x}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Les moyennes et les rangs viennent de l’analyse SIM de Météo-France (carrés de 8 km, depuis 1959) : elles couvrent tout le département, plaine et montagne. Une année ou un mois en cours est comparé aux
        mêmes dates des autres années. Le tableau donne les relevés des stations ; un tiret signale une station sans cette mesure, ou à laquelle il manque plus de 3 jours dans un mois. Une température isolée, que rien ne confirme autour, est écartée (capteur en défaut). Le vent et le soleil
        ne sont mesurés que dans certaines stations. Cliquez sur un titre de colonne pour classer.
      </p>
    </AfficheFiche>
  );
}
