'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFormatExport } from './FormatExport';
import { placerSansChevauchement } from '@/lib/carte-meteo/placement';
import { ajusterVue, versEcran, versMonde, type Vue } from '@/lib/carte-meteo/projection-france';
import { CHEF_LIEU_PAR_DEPARTEMENT } from '@/lib/carte-meteo/chefs-lieux';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { CODES_DEPARTEMENTS } from '@/lib/carte-meteo/previsions-modeles';
import { REGIONS_FR, departementsDeLaRegion } from '@/lib/carte-meteo/regions-fr';
import { statsDe, type CarteTexte } from '@/lib/carte-meteo/texte-ia';
import TexteSurCarte from './TexteSurCarte';
import type { PluieDepartement, StationPluie } from '@/lib/carte-meteo/pluie-cumuls';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';

const L = 900;
const H = 600;
/** Part des jours de la période qui doivent être mesurés pour qu'une station soit retenue. */
const COUVERTURE = 0.95;

/** Couleur selon le rapport à la normale (%). */
const CLASSES = [
  { min: 150, nom: '150 % et plus', fond: '#16307a', texte: '#fff' },
  { min: 120, nom: '120 à 149 %', fond: '#2f7de1', texte: '#fff' },
  { min: 80, nom: 'Proche de la normale (80 à 119 %)', fond: '#7ed957', texte: '#111' },
  { min: 50, nom: '50 à 79 %', fond: '#ff9f1c', texte: '#111' },
  { min: 0, nom: 'Moins de 50 %', fond: '#c1121f', texte: '#fff' },
];
const SANS = { fond: '#cbd5e1', texte: '#111' };
const classeDe = (pct: number | null) => (pct == null ? SANS : CLASSES.find((c) => pct >= c.min)!);

const date = (iso: string) => new Date(`${iso}T12:00:00Z`);
const texteDate = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^1 /, '1er ');

type Station = StationPluie & { dep: string };
type Releves = Omit<PluieDepartement, 'stations'> & { stations: Station[] };

interface Cumul {
  s: Station;
  mm: number;
  normale: number | null;
  pct: number | null;
}

/** Ligne du tableau et du diagramme : une station (vue département) ou la moyenne d'un département (vue région). */
interface Ligne {
  cle: string;
  libelle: string;
  mm: number;
  normale: number | null;
  pct: number | null;
  alt?: number;
  extremes?: string[];
}

const ecartJours = (de: string, a: string) => Math.round((date(a).getTime() - date(de).getTime()) / 86_400_000);

/** Réunit les départements sur la même période : du début le plus tardif à la fin la plus ancienne. */
function fusionner(codes: string[], parDep: Record<string, PluieDepartement>): Releves {
  const debut = codes.map((c) => parDep[c].debut).sort()[codes.length - 1];
  const fin = codes.map((c) => parDep[c].fin).sort()[0];
  const stations = codes.flatMap((code) => {
    const premier = ecartJours(parDep[code].debut, debut);
    return parDep[code].stations.map((s) => ({ ...s, dep: code, rr: s.rr.slice(premier, premier + ecartJours(debut, fin) + 1) }));
  });
  return { debut, fin, stations };
}

/** Moyenne de chaque département : sur les stations qui ont une normale, pour que cumul et normale portent sur les mêmes lieux. */
function parDepartement(liste: Cumul[], codes: string[]): Ligne[] {
  const moyenne = (v: number[]) => Math.round(v.reduce((a, b) => a + b, 0) / v.length);
  const lieu = (c: Cumul) => `${c.s.nom} : ${c.mm} mm`;
  return codes
    .flatMap((code): Ligne[] => {
      const toutes = liste.filter((c) => c.s.dep === code);
      if (!toutes.length) return [];
      const avec = toutes.filter((c) => c.normale != null);
      const mm = moyenne((avec.length ? avec : toutes).map((c) => c.mm));
      const normale = avec.length ? moyenne(avec.map((c) => c.normale!)) : null;
      return [{ cle: code, libelle: `${DEPARTEMENTS_FR[code]} (${code})`, mm, normale, pct: normale ? Math.round((mm / normale) * 100) : null, extremes: [lieu(toutes[0]), lieu(toutes[toutes.length - 1])] }];
    })
    .sort((a, b) => b.mm - a.mm);
}

/** Étiquettes de la carte : toujours le maximum et le minimum ; dans une région, une seule station par secteur. */
function placer(liste: Cumul[], vue: Vue, region: boolean) {
  // Ordre sans lien avec la pluie (numéro de station) : sinon la carte ne montrerait que les endroits les plus arrosés.
  const neutre = [...liste].sort((a, b) => Number(a.pct == null) - Number(b.pct == null) || a.s.id.localeCompare(b.s.id));
  let points = [...new Set(liste.length ? [liste[0], liste[liste.length - 1], ...neutre] : [])].map((c) => ({ c, ...versEcran(versMonde(c.s.lat, c.s.lon), vue) }));
  if (region) {
    const gardes: typeof points = [];
    for (const p of points) if (!gardes.some((g) => Math.abs(g.x - p.x) < 62 && Math.abs(g.y - p.y) < 34)) gardes.push(p);
    points = gardes;
  }
  return placerSansChevauchement(
    points.map(({ c, x, y }) => {
      const demi = region ? 30 : Math.max(30, c.s.nom.length * 3);
      return { code: c.s.id, x, y, gauche: demi, droite: demi, haut: 12, bas: region ? 11 : 23, priorite: 1 };
    }),
    [],
    { largeur: L, hauteur: H },
    region ? 16 : 60
  );
}

/** Cumul des `mois` derniers mois jusqu'au dernier jour connu, et normale des mêmes jours. */
function cumuls(d: Releves, mois: number) {
  const fin = date(d.fin);
  const depart = new Date(fin);
  depart.setUTCMonth(depart.getUTCMonth() - mois);
  // 31 mars moins un mois : la fin du mois précédent, pas le début de mars.
  if (depart.getUTCDate() !== fin.getUTCDate()) depart.setUTCDate(0);
  depart.setUTCDate(depart.getUTCDate() + 1);
  const premier = Math.max(0, Math.round((depart.getTime() - date(d.debut).getTime()) / 86_400_000));
  const jours = Math.round((fin.getTime() - depart.getTime()) / 86_400_000) + 1;
  const parts = Array.from({ length: jours }, (_, i) => {
    const j = new Date(depart.getTime() + i * 86_400_000);
    return { mois: j.getUTCMonth(), part: 1 / new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth() + 1, 0)).getUTCDate() };
  });
  const liste: Cumul[] = d.stations.flatMap((s) => {
    const mesures = s.rr.slice(premier).filter((v): v is number => v != null);
    if (mesures.length < jours * COUVERTURE) return [];
    const mm = Math.round(mesures.reduce((a, b) => a + b, 0));
    const normale = s.normales ? Math.round(parts.reduce((a, p) => a + s.normales![p.mois] * p.part, 0)) : null;
    return [{ s, mm, normale, pct: normale ? Math.round((mm / normale) * 100) : null }];
  });
  return { depart, fin, liste: liste.sort((a, b) => b.mm - a.mm) };
}

/** Cumuls de chaque mois civil (les 12 derniers) d'une station. */
function parMois(d: Releves, s: Station) {
  const fin = date(d.fin);
  return Array.from({ length: 12 }, (_, k) => {
    const m = new Date(Date.UTC(fin.getUTCFullYear(), fin.getUTCMonth() - 11 + k, 1));
    const jours = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 0)).getUTCDate();
    const premier = Math.round((m.getTime() - date(d.debut).getTime()) / 86_400_000);
    const attendus = k === 11 ? fin.getUTCDate() : jours;
    const mesures = s.rr.slice(Math.max(0, premier), premier + jours).filter((v): v is number => v != null);
    return {
      nom: m.toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' }),
      mm: mesures.length >= attendus * 0.9 ? Math.round(mesures.reduce((a, b) => a + b, 0)) : null,
      normale: s.normales ? Math.round(s.normales[m.getUTCMonth()]) : null,
    };
  });
}

function Bloc({ titre, sousTitre, nom, donnees, children }: { titre: string; sousTitre: string; nom: string; donnees: () => CarteTexte | null; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [enExport, setEnExport] = useState(false);
  const formatExport = useFormatExport('origine');
  const exporter = async () => {
    if (!ref.current) return;
    setEnExport(true);
    try {
      await formatExport.exporter(ref.current, nom, ref.current.scrollWidth, ref.current.scrollHeight);
    } finally {
      setEnExport(false);
    }
  };
  return (
    <div className="mt-4">
      {formatExport.selecteur}
      <button type="button" onClick={exporter} disabled={enExport} className="mb-2 rounded-lg border border-red-600 bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
        {enExport ? 'Export…' : 'Exporter en JPG'}
      </button>
      <TexteSurCarte cible={ref} donnees={donnees} />
      <div className="overflow-x-auto">
        {formatExport.apercu(
<div ref={ref} style={{ width: L + 20 }} className="bg-[#0b2a4a] p-[10px] text-zinc-900">
          <p className="mb-2 text-center text-xl font-extrabold text-white">
            {titre}
            <span className="block text-sm font-semibold opacity-85">{sousTitre}</span>
          </p>
          <div className="rounded-lg bg-white">{children}</div>
          <p className="mt-2 text-center text-xs text-white">Relevés Météo-France, normales 1991-2020 · www.alertes-meteo.com</p>
        </div>
)}
      </div>
    </div>
  );
}

const Legende = () => (
  <div className="flex flex-wrap justify-center gap-1.5 p-2 text-xs font-semibold">
    <span className="py-1">Par rapport à la normale :</span>
    {[...CLASSES].reverse().map((c) => (
      <span key={c.min} className="rounded px-2 py-1" style={{ background: c.fond, color: c.texte }}>
        {c.nom}
      </span>
    ))}
    <span className="rounded px-2 py-1" style={{ background: SANS.fond }}>Sans normale</span>
  </div>
);

/**
 * Pluie tombée depuis 1 à 12 mois dans un département ou une région : carte, tableau, diagramme et détail mois par mois d'une
 * station. Zone au choix, ou fixée par `departement` (page d'un département).
 */
export default function PluieCumuls({ departement }: { departement?: string }) {
  const [zoneId, setZoneId] = useState(`dep:${departement ?? '66'}`);
  const [parDep, setParDep] = useState<Record<string, PluieDepartement>>({});
  const lus = useRef(new Set<string>());
  const [erreur, setErreur] = useState(false);
  const [essai, setEssai] = useState(0);
  const [mois, setMois] = useState(3);
  const [station, setStation] = useState('');
  const region = zoneId.startsWith('reg:');
  const codes = useMemo(() => {
    if (!zoneId.startsWith('reg:')) return [zoneId.slice(4)];
    const membres = departementsDeLaRegion(zoneId.slice(4));
    return CODES_DEPARTEMENTS.filter((c) => membres.includes(c));
  }, [zoneId]);

  // Un département par requête, trois à la fois : une région ne tient pas dans une seule.
  useEffect(() => {
    const controleur = new AbortController();
    const aLire = codes.filter((c) => !lus.current.has(c));
    setErreur(false);
    let i = 0;
    const lecteur = async () => {
      while (i < aLire.length && !controleur.signal.aborted) {
        const code = aLire[i++];
        try {
          const r = await fetch(`/api/carte-meteo/pluie-cumuls/?dep=${code}`, { signal: controleur.signal });
          if (!r.ok) throw new Error(String(r.status));
          const d = (await r.json()) as PluieDepartement;
          lus.current.add(code);
          setParDep((avant) => ({ ...avant, [code]: d }));
        } catch (e) {
          if ((e as Error).name !== 'AbortError') setErreur(true);
        }
      }
    };
    for (let k = 0; k < Math.min(3, aLire.length); k++) void lecteur();
    return () => controleur.abort();
  }, [codes, essai]);

  const nbLus = codes.filter((c) => parDep[c]).length;
  const releves = useMemo(() => (codes.every((c) => parDep[c]) ? fusionner(codes, parDep) : null), [codes, parDep]);
  const contours = useContours(FICHIERS_CONTOURS.departements).filter((c) => codes.includes(c.code));
  const boite = contours.reduce(
    (b, c) => ({ minX: Math.min(b.minX, c.boite.minX), minY: Math.min(b.minY, c.boite.minY), maxX: Math.max(b.maxX, c.boite.maxX), maxY: Math.max(b.maxY, c.boite.maxY) }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  );
  const vue = contours.length ? ajusterVue(boite, { gauche: 0, droite: L, haut: 0, bas: H }, 0.04) : null;
  const periode = releves ? cumuls(releves, mois) : null;
  const sousTitre = periode ? `Du ${texteDate(periode.depart)} au ${texteDate(periode.fin)}` : '';
  const nomZone = region ? zoneId.slice(4) : (DEPARTEMENTS_FR[codes[0]] ?? codes[0]);
  const titre = `PLUIE DEPUIS ${mois} MOIS ${zoneId === 'dep:66' ? 'DANS LES PYRÉNÉES-ORIENTALES' : `: ${nomZone.toUpperCase()}`}`;
  const cle = region ? nomZone.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-') : codes[0];

  const chefsLieux = codes.map((c) => CHEF_LIEU_PAR_DEPARTEMENT[c]?.toLowerCase()).filter(Boolean);
  const estChefLieu = (s: Station) => chefsLieux.some((v) => s.nom.toLowerCase().startsWith(v));
  const stations = releves?.stations ?? [];
  const detail = stations.find((s) => s.id === station) ?? stations.find((s) => s.normales && estChefLieu(s)) ?? stations.find((s) => s.normales) ?? stations[0] ?? null;
  const barres = releves && detail ? parMois(releves, detail) : [];
  const maxBarres = Math.max(1, ...barres.flatMap((b) => [b.mm ?? 0, b.normale ?? 0]));

  const lignes: Ligne[] = !periode ? [] : region ? parDepartement(periode.liste, codes) : periode.liste.map((c) => ({ cle: c.s.id, libelle: c.s.nom, mm: c.mm, normale: c.normale, pct: c.pct, alt: Math.round(c.s.alt) }));
  const maxListe = Math.max(1, ...lignes.flatMap((l) => [l.mm, l.normale ?? 0]));
  const positions = periode && vue ? placer(periode.liste, vue, region) : null;

  // Huit lieux au plus : le texte IA n'en lit pas davantage, et la liste d'une région dépasserait la taille acceptée.
  const texte = (titreCarte: string, periodeTexte: string, nom: string, valeurs: { lieu: string; departement?: string; valeur: number }[], preposition = 'à'): CarteTexte | null =>
    valeurs.length ? { type: 'Bilan des stations : pluie relevée', titre: titreCarte, periode: periodeTexte, zone: nomZone, source: 'Relevés Météo-France, normales 1991-2020', rubriques: [{ nom, unite: 'mm', sens: 'plus hautes', preposition, classement: valeurs.slice(0, 8), stats: statsDe(valeurs.map((v) => v.valeur)) }] } : null;
  const texteCumul = () => texte(titre, sousTitre, `Cumul de pluie depuis ${mois} mois`, (periode?.liste ?? []).map((c) => ({ lieu: c.s.nom, departement: region ? c.s.dep : undefined, valeur: c.mm })));
  const texteDetail = () => texte(`Pluie mois par mois à ${detail?.nom ?? ''}`, '12 derniers mois', 'Pluie du mois', barres.flatMap((b) => (b.mm == null ? [] : [{ lieu: b.nom, valeur: b.mm }])).sort((a, b) => b.valeur - a.valeur), 'pour');

  const options = (code: string) =>
    stations
      .filter((s) => s.dep === code)
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
      .map((s) => (
        <option key={s.id} value={s.id}>
          {s.nom}
        </option>
      ));

  return (
    <section>
      <h2 className="text-2xl font-extrabold">Pluie tombée depuis 1 à 12 mois</h2>
      {!departement && (
        <label className="mt-3 flex flex-wrap items-center gap-2 text-sm font-medium">
          Zone
          <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} className="rounded-lg border border-border bg-surface px-2 py-1.5">
            <optgroup label="Régions">
              {REGIONS_FR.map((r) => (
                <option key={r} value={`reg:${r}`}>
                  {r}
                </option>
              ))}
            </optgroup>
            <optgroup label="Départements">
              {CODES_DEPARTEMENTS.map((code) => (
                <option key={code} value={`dep:${code}`}>
                  {code} · {DEPARTEMENTS_FR[code]}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
      )}
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Durée du cumul">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" aria-pressed={mois === n} onClick={() => setMois(n)} className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${mois === n ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`}>
            {n} mois
          </button>
        ))}
      </div>

      {erreur && !releves ? (
        <p role="alert" className="mt-3 flex items-center gap-3 rounded-lg border border-border bg-surface p-4 text-danger">
          Relevés de pluie momentanément indisponibles.
          <button type="button" onClick={() => setEssai((n) => n + 1)} className="rounded-lg border border-border px-3 py-1 text-sm text-text">
            Réessayer
          </button>
        </p>
      ) : !periode || !vue || !positions || !detail ? (
        <p className="mt-3 text-sm text-muted">
          Chargement des relevés de pluie{region ? ` : ${nbLus} / ${codes.length} départements` : ''} (une minute au premier affichage)…
        </p>
      ) : (
        <>
          <Bloc key={`carte-${cle}-${mois}`} titre={titre} sousTitre={sousTitre} nom={`pluie-${cle}-carte-${mois}-mois`} donnees={texteCumul}>
            <svg width={L} height={H} viewBox={`0 0 ${L} ${H}`} className="block bg-[#cfdbe7]">
              {contours.map((c) => (
                <path key={c.code} d={c.d} transform={`translate(${vue.tx} ${vue.ty}) scale(${vue.echelle})`} fill="#f4f1e8" stroke="#475569" strokeWidth={1.2 / vue.echelle} />
              ))}
              {periode.liste.map((c) => {
                const p = positions.get(c.s.id);
                if (!p) return null;
                const k = classeDe(c.pct);
                return (
                  <g key={c.s.id} transform={`translate(${p.x} ${p.y})`}>
                    <rect x={-30} y={-12} width={60} height={23} rx={6} fill={k.fond} stroke="#fff" />
                    <text textAnchor="middle" dominantBaseline="middle" fontSize={14} fontWeight={800} fill={k.texte}>
                      {c.mm} mm
                    </text>
                    {!region && (
                      <text y={19} textAnchor="middle" dominantBaseline="middle" fontSize={10} fontWeight={700} fill="#111" stroke="#fff" strokeWidth={3} paintOrder="stroke">
                        {c.s.nom}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            <Legende />
          </Bloc>

          <Bloc key={`tableau-${cle}-${mois}`} titre={titre} sousTitre={`${sousTitre}${region ? ' · moyenne par département des stations ayant une normale' : ''}`} nom={`pluie-${cle}-tableau-${mois}-mois`} donnees={texteCumul}>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b-2 border-zinc-300">
                  <th className="px-2 py-1.5 text-left">{region ? 'Département' : 'Station'}</th>
                  {!region && <th className="px-2 py-1.5 text-right">Altitude</th>}
                  <th className="px-2 py-1.5 text-right">Pluie</th>
                  <th className="px-2 py-1.5 text-right">Normale</th>
                  <th className="px-2 py-1.5 text-center">% de la normale</th>
                  {region && <th className="px-2 py-1.5 text-left">Le plus de pluie</th>}
                  {region && <th className="px-2 py-1.5 text-left">Le moins de pluie</th>}
                </tr>
              </thead>
              <tbody>
                {lignes.map((l, i) => (
                  <tr key={l.cle} className={i % 2 ? 'bg-zinc-100' : ''}>
                    <td className="px-2 py-1 font-semibold">{l.libelle}</td>
                    {!region && <td className="px-2 py-1 text-right tabular-nums">{l.alt} m</td>}
                    <td className="px-2 py-1 text-right font-bold tabular-nums">{l.mm} mm</td>
                    <td className="px-2 py-1 text-right tabular-nums">{l.normale != null ? `${l.normale} mm` : '–'}</td>
                    <td className="px-2 py-1 text-center font-bold tabular-nums" style={{ background: classeDe(l.pct).fond, color: classeDe(l.pct).texte }}>
                      {l.pct != null ? `${l.pct} %` : '–'}
                    </td>
                    {l.extremes?.map((e, k) => (
                      <td key={k} className="px-2 py-1">
                        {e}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <Legende />
          </Bloc>

          <Bloc key={`diagramme-${cle}-${mois}`} titre={titre} sousTitre={`${sousTitre} · trait noir : la normale`} nom={`pluie-${cle}-diagramme-${mois}-mois`} donnees={texteCumul}>
            <div className="p-3">
              {lignes.map((l) => (
                <div key={l.cle} className="flex items-center gap-2 py-[3px] text-xs">
                  <span className="w-48 shrink-0 truncate text-right font-semibold">
                    {l.libelle}
                    {l.alt != null ? ` (${l.alt} m)` : ''}
                  </span>
                  <span className="relative h-4 flex-1 bg-zinc-100">
                    <span className="absolute inset-y-0 left-0" style={{ width: `${(l.mm / maxListe) * 100}%`, background: classeDe(l.pct).fond }} />
                    {l.normale != null && <span className="absolute -inset-y-0.5 w-[3px] bg-black" style={{ left: `${(l.normale / maxListe) * 100}%` }} />}
                  </span>
                  <span className="w-28 shrink-0 font-bold tabular-nums">
                    {l.mm} mm{l.pct != null ? ` · ${l.pct} %` : ''}
                  </span>
                </div>
              ))}
            </div>
            <Legende />
          </Bloc>

          <label className="mt-6 flex items-center gap-2 text-sm font-medium">
            Détail mois par mois
            <select value={detail.id} onChange={(e) => setStation(e.target.value)} className="rounded-lg border border-border bg-surface px-2 py-1.5">
              {region
                ? codes.map((code) => (
                    <optgroup key={code} label={DEPARTEMENTS_FR[code]}>
                      {options(code)}
                    </optgroup>
                  ))
                : options(codes[0])}
            </select>
          </label>
          <Bloc key={`mois-${detail.id}`} titre={`PLUIE MOIS PAR MOIS À ${detail.nom.toUpperCase()}`} sousTitre={`12 derniers mois, jusqu'au ${texteDate(periode.fin)} (mois en cours incomplet)`} nom={`pluie-${detail.dep}-${detail.id}-12-mois`} donnees={texteDetail}>
            <div className="flex items-end gap-2 p-3" style={{ height: 320 }}>
              {barres.map((b, i) => (
                <div key={i} className="flex h-full flex-1 flex-col justify-end text-center text-xs">
                  <span className="font-bold">{b.mm ?? '–'}</span>
                  <div className="flex items-end justify-center gap-1" style={{ height: 240 }}>
                    <span className="w-6 bg-[#1d4ed8]" style={{ height: `${((b.mm ?? 0) / maxBarres) * 100}%` }} />
                    <span className="w-3 bg-zinc-400" style={{ height: `${((b.normale ?? 0) / maxBarres) * 100}%` }} />
                  </div>
                  <span className="mt-1 font-semibold">{b.nom}</span>
                </div>
              ))}
            </div>
            <p className="pb-2 text-center text-xs font-semibold">Bleu : pluie relevée (mm){detail.normales ? ' · gris : normale du mois' : ' · pas de normale pour cette station'}</p>
          </Bloc>
        </>
      )}
    </section>
  );
}
