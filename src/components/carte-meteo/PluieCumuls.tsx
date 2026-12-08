'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { exporterEnJpg } from '@/lib/carte-meteo/ExportJpg';
import { placerSansChevauchement } from '@/lib/carte-meteo/placement';
import { ajusterVue, versEcran, versMonde } from '@/lib/carte-meteo/projection-france';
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

interface Cumul {
  s: StationPluie;
  mm: number;
  normale: number | null;
  pct: number | null;
}

/** Cumul des `mois` derniers mois jusqu'au dernier jour connu, et normale des mêmes jours. */
function cumuls(d: PluieDepartement, mois: number) {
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
function parMois(d: PluieDepartement, s: StationPluie) {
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
  const exporter = async () => {
    if (!ref.current) return;
    setEnExport(true);
    try {
      await exporterEnJpg(ref.current, nom, ref.current.scrollWidth, ref.current.scrollHeight);
    } finally {
      setEnExport(false);
    }
  };
  return (
    <div className="mt-4">
      <button type="button" onClick={exporter} disabled={enExport} className="mb-2 rounded-lg border border-red-600 bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
        {enExport ? 'Export…' : 'Exporter en JPG'}
      </button>
      <TexteSurCarte cible={ref} donnees={donnees} />
      <div className="overflow-x-auto">
        <div ref={ref} style={{ width: L + 20 }} className="bg-[#0b2a4a] p-[10px] text-zinc-900">
          <p className="mb-2 text-center text-xl font-extrabold text-white">
            {titre}
            <span className="block text-sm font-semibold opacity-85">{sousTitre}</span>
          </p>
          <div className="rounded-lg bg-white">{children}</div>
          <p className="mt-2 text-center text-xs text-white">Relevés Météo-France, normales 1991-2020 · www.alertes-meteo.com</p>
        </div>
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

/** Pluie tombée dans les Pyrénées-Orientales depuis 1 à 12 mois : carte, diagramme par station et détail mois par mois. */
export default function PluieCumuls() {
  const [donnees, setDonnees] = useState<PluieDepartement | null>(null);
  const [erreur, setErreur] = useState(false);
  const [essai, setEssai] = useState(0);
  const [mois, setMois] = useState(3);
  const [station, setStation] = useState('');

  useEffect(() => {
    const controleur = new AbortController();
    setErreur(false);
    fetch('/api/carte-meteo/pluie-cumuls/', { signal: controleur.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        setDonnees((await r.json()) as PluieDepartement);
      })
      .catch((e) => {
        if ((e as Error).name !== 'AbortError') setErreur(true);
      });
    return () => controleur.abort();
  }, [essai]);

  const contour = useContours(FICHIERS_CONTOURS.departements).find((c) => c.code === '66');
  const vue = contour ? ajusterVue(contour.boite, { gauche: 0, droite: L, haut: 0, bas: H }, 0.04) : null;
  const periode = donnees ? cumuls(donnees, mois) : null;
  const sousTitre = periode ? `Du ${texteDate(periode.depart)} au ${texteDate(periode.fin)}` : '';
  const titre = `PLUIE DEPUIS ${mois} MOIS DANS LES PYRÉNÉES-ORIENTALES`;
  const detail = donnees ? donnees.stations.find((s) => s.id === station) ?? donnees.stations.find((s) => /^perpignan/i.test(s.nom)) ?? donnees.stations[0] : null;
  const barres = donnees && detail ? parMois(donnees, detail) : [];
  const maxBarres = Math.max(1, ...barres.flatMap((b) => [b.mm ?? 0, b.normale ?? 0]));
  const maxListe = Math.max(1, ...(periode?.liste.flatMap((c) => [c.mm, c.normale ?? 0]) ?? []));

  const positions =
    periode && vue
      ? placerSansChevauchement(
          periode.liste.map((c) => ({ code: c.s.id, ...versEcran(versMonde(c.s.lat, c.s.lon), vue), gauche: Math.max(30, c.s.nom.length * 3), droite: Math.max(30, c.s.nom.length * 3), haut: 12, bas: 23, priorite: 1 })),
          [],
          { largeur: L, hauteur: H },
          60
        )
      : null;

  const texte = (titreCarte: string, periodeTexte: string, nom: string, valeurs: { lieu: string; valeur: number }[], preposition = 'à'): CarteTexte | null =>
    valeurs.length ? { type: 'Bilan des stations : pluie relevée', titre: titreCarte, periode: periodeTexte, zone: 'Pyrénées-Orientales', source: 'Relevés Météo-France, normales 1991-2020', rubriques: [{ nom, unite: 'mm', sens: 'plus hautes', preposition, classement: valeurs, stats: statsDe(valeurs.map((v) => v.valeur)) }] } : null;
  const texteCumul = () => texte(titre, sousTitre, `Cumul de pluie depuis ${mois} mois`, (periode?.liste ?? []).map((c) => ({ lieu: c.s.nom, valeur: c.mm })));
  const texteDetail = () => texte(`Pluie mois par mois à ${detail?.nom ?? ''}`, '12 derniers mois', 'Pluie du mois', barres.flatMap((b) => (b.mm == null ? [] : [{ lieu: b.nom, valeur: b.mm }])).sort((a, b) => b.valeur - a.valeur), 'pour');

  return (
    <section>
      <h2 className="text-2xl font-extrabold">Pluie tombée depuis 1 à 12 mois</h2>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Durée du cumul">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" aria-pressed={mois === n} onClick={() => setMois(n)} className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${mois === n ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`}>
            {n} mois
          </button>
        ))}
      </div>

      {erreur ? (
        <p role="alert" className="mt-3 flex items-center gap-3 rounded-lg border border-border bg-surface p-4 text-danger">
          Relevés de pluie momentanément indisponibles.
          <button type="button" onClick={() => setEssai((n) => n + 1)} className="rounded-lg border border-border px-3 py-1 text-sm text-text">
            Réessayer
          </button>
        </p>
      ) : !periode || !contour || !vue || !positions || !detail ? (
        <p className="mt-3 text-sm text-muted">Chargement des relevés de pluie (une minute au premier affichage)…</p>
      ) : (
        <>
          <Bloc titre={titre} sousTitre={sousTitre} nom={`pluie-66-carte-${mois}-mois`} donnees={texteCumul}>
            <svg width={L} height={H} viewBox={`0 0 ${L} ${H}`} className="block bg-[#cfdbe7]">
              <path d={contour.d} transform={`translate(${vue.tx} ${vue.ty}) scale(${vue.echelle})`} fill="#f4f1e8" stroke="#475569" strokeWidth={1.2 / vue.echelle} />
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
                    <text y={19} textAnchor="middle" dominantBaseline="middle" fontSize={10} fontWeight={700} fill="#111" stroke="#fff" strokeWidth={3} paintOrder="stroke">
                      {c.s.nom}
                    </text>
                  </g>
                );
              })}
            </svg>
            <Legende />
          </Bloc>

          <Bloc titre={titre} sousTitre={`${sousTitre} · trait noir : la normale`} nom={`pluie-66-diagramme-${mois}-mois`} donnees={texteCumul}>
            <div className="p-3">
              {periode.liste.map((c) => (
                <div key={c.s.id} className="flex items-center gap-2 py-[3px] text-xs">
                  <span className="w-48 shrink-0 truncate text-right font-semibold">{c.s.nom} ({Math.round(c.s.alt)} m)</span>
                  <span className="relative h-4 flex-1 bg-zinc-100">
                    <span className="absolute inset-y-0 left-0" style={{ width: `${(c.mm / maxListe) * 100}%`, background: classeDe(c.pct).fond }} />
                    {c.normale != null && <span className="absolute -inset-y-0.5 w-[3px] bg-black" style={{ left: `${(c.normale / maxListe) * 100}%` }} />}
                  </span>
                  <span className="w-28 shrink-0 font-bold tabular-nums">
                    {c.mm} mm{c.pct != null ? ` · ${c.pct} %` : ''}
                  </span>
                </div>
              ))}
            </div>
            <Legende />
          </Bloc>

          <label className="mt-6 flex items-center gap-2 text-sm font-medium">
            Détail mois par mois
            <select value={detail.id} onChange={(e) => setStation(e.target.value)} className="rounded-lg border border-border bg-surface px-2 py-1.5">
              {[...donnees!.stations].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nom}
                </option>
              ))}
            </select>
          </label>
          <Bloc titre={`PLUIE MOIS PAR MOIS À ${detail.nom.toUpperCase()}`} sousTitre={`12 derniers mois, jusqu'au ${texteDate(periode.fin)} (mois en cours incomplet)`} nom={`pluie-66-${detail.id}-12-mois`} donnees={texteDetail}>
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
