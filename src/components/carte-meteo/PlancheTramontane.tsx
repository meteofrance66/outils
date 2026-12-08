'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { exporterEnJpg } from '@/lib/carte-meteo/ExportJpg';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { placerSansChevauchement } from '@/lib/carte-meteo/placement';
import { ajusterVue, versEcran, versMonde } from '@/lib/carte-meteo/projection-france';
import type { PointCarte } from '@/lib/carte-meteo/previsions-modeles';
import { FICHIERS_CONTOURS, libelleJour, useContours } from './CarteMeteo';

/** Dimensions d'une carte de la planche (px). La planche fait 4 cartes de large : 7 jours et la légende. */
const L = 285;
const H = 230;
const MODELES = [
  { id: 'cep', libelle: 'CEP (ECMWF)' },
  { id: 'gfs', libelle: 'GFS (NOAA)' },
] as const;

/** Intensité de la tramontane selon la rafale (km/h), de la plus forte à la plus faible. */
const NIVEAUX = [
  { min: 100, nom: 'Très forte', plage: '100 km/h et plus', fond: '#7b2cbf', texte: '#fff' },
  { min: 80, nom: 'Forte', plage: '80 à 99 km/h', fond: '#e5191e', texte: '#fff' },
  { min: 60, nom: 'Assez forte', plage: '60 à 79 km/h', fond: '#ff8c1a', texte: '#111' },
  { min: 40, nom: 'Modérée', plage: '40 à 59 km/h', fond: '#f5c400', texte: '#111' },
];
const SANS = { fond: '#e5e7eb', texte: '#475569' };

/** Tramontane : vent venant de l'ouest au nord (direction d'origine, en degrés). */
const deTramontane = (d: number | null | undefined) => d != null && (d >= 270 || d <= 10);
const niveauDe = (rafale: number, direction: number | null | undefined) => (deTramontane(direction) ? NIVEAUX.find((n) => rafale >= n.min) : undefined);

const jourSuivant = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** `n` valeurs bien réparties : la plus forte, puis à chaque fois la commune la plus éloignée de celles déjà prises. */
function repartir<T extends { x: number; y: number }>(tries: T[], n: number): T[] {
  if (!n || tries.length <= n) return tries;
  const pris = [tries[0]];
  const ecart = (p: T) => Math.min(...pris.map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
  while (pris.length < n) pris.push(tries.filter((p) => !pris.includes(p)).reduce((a, b) => (ecart(b) > ecart(a) ? b : a)));
  return pris;
}

/** Planche « Tramontane » : rafale maximale et sens du vent dans les communes du département, jour par jour sur 7 jours. */
export default function PlancheTramontane({ aujourdhui, departement }: { aujourdhui: string; departement: string }) {
  const [modele, setModele] = useState<(typeof MODELES)[number]['id']>('cep');
  const [donnees, setDonnees] = useState<{ cle: string; jours: PointCarte[][] } | null>(null);
  const [erreur, setErreur] = useState(false);
  const [essai, setEssai] = useState(0);
  const [enExport, setEnExport] = useState(false);
  const planche = useRef<HTMLDivElement>(null);
  const graphique = useRef<HTMLDivElement>(null);
  /** Commune du graphique ; vide : la plus forte du département chaque jour. */
  const [commune, setCommune] = useState('');
  /** Valeurs écrites sur chaque carte : leur nombre (0 : toutes) et la rafale minimale. */
  const [nombre, setNombre] = useState(0);
  const [seuil, setSeuil] = useState(0);
  const dates = useMemo(() => Array.from({ length: 7 }, (_, i) => jourSuivant(aujourdhui, i)), [aujourdhui]);
  const cle = `${modele}|${aujourdhui}|${departement}`;

  useEffect(() => {
    const controleur = new AbortController();
    setErreur(false);
    Promise.all(
      dates.map(async (date) => {
        const r = await fetch(`/api/carte-meteo/previsions/?modele=${modele}&date=${date}&dep=${departement}`, { signal: controleur.signal });
        // Un jour au-delà de l'échéance du modèle reste vide, sans bloquer les autres.
        const points = r.ok ? ((await r.json()) as { points: PointCarte[] }).points : [];
        // Rafales annoncées de 5 en 5 km/h : la couleur et le niveau suivent la valeur affichée.
        return points.map((p) => (p.rafaleJournee == null ? p : { ...p, rafaleJournee: Math.round(p.rafaleJournee / 5) * 5 }));
      })
    )
      .then((jours) => (jours.some((j) => j.length) ? setDonnees({ cle, jours }) : setErreur(true)))
      .catch((e) => {
        if ((e as Error).name !== 'AbortError') setErreur(true);
      });
    return () => controleur.abort();
  }, [cle, dates, modele, departement, essai]);

  const contour = useContours(FICHIERS_CONTOURS.departements).find((c) => c.code === departement);
  const vue = contour ? ajusterVue(contour.boite, { gauche: 0, droite: L, haut: 0, bas: H }, 0.03) : null;
  const jours = donnees?.cle === cle ? donnees.jours : null;
  const logo = LOGOS_PRESETS.find((l) => l.id === 'pays-catalan-hd');

  // Graphique en barres : rafale de la commune choisie, ou la plus forte rafale de tramontane du département.
  const communes = [...new Map((jours ?? []).flat().map((p) => [p.code, p.nom]))].sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  const barres = (jours ?? []).map((points) => {
    const retenus = points.filter((p) => p.rafaleJournee != null && (commune ? p.code === commune : deTramontane(p.directionRafaleJournee)));
    const pire = retenus.sort((a, b) => b.rafaleJournee! - a.rafaleJournee!)[0];
    return pire ? { rafale: Math.round(pire.rafaleJournee!), nom: pire.nom, niveau: niveauDe(pire.rafaleJournee!, pire.directionRafaleJournee) } : null;
  });
  const maxBarres = Math.max(100, ...barres.map((b) => b?.rafale ?? 0));

  const exporter = async (noeud: HTMLDivElement | null, nom: string) => {
    if (!noeud) return;
    setEnExport(true);
    try {
      await exporterEnJpg(noeud, `${nom}-${departement}-${aujourdhui}`, noeud.scrollWidth, noeud.scrollHeight);
    } finally {
      setEnExport(false);
    }
  };

  return (
    <section>
      <h2 className="text-2xl font-extrabold">Tramontane : les 7 prochains jours</h2>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm font-medium">
          Modèle
          <select value={modele} onChange={(e) => setModele(e.target.value as typeof modele)} className="rounded-lg border border-border bg-surface px-2 py-1.5">
            {MODELES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.libelle}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          Valeurs par carte
          <select value={nombre} onChange={(e) => setNombre(Number(e.target.value))} className="rounded-lg border border-border bg-surface px-2 py-1.5">
            <option value={0}>Toutes</option>
            {[3, 5, 8, 10, 12, 15].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          À partir de
          <select value={seuil} onChange={(e) => setSeuil(Number(e.target.value))} className="rounded-lg border border-border bg-surface px-2 py-1.5">
            <option value={0}>Toutes les rafales</option>
            {[30, 40, 50, 60, 70, 80, 90, 100].map((v) => (
              <option key={v} value={v}>
                {v} km/h
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => exporter(planche.current, 'tramontane')} disabled={enExport || !jours || !vue} className="ml-auto rounded-lg border border-red-600 bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
          {enExport ? 'Export…' : 'Exporter la planche en JPG'}
        </button>
      </div>

      {erreur ? (
        <p role="alert" className="mt-3 flex items-center gap-3 rounded-lg border border-border bg-surface p-4 text-danger">
          Prévisions de vent momentanément indisponibles.
          <button type="button" onClick={() => setEssai((n) => n + 1)} className="rounded-lg border border-border px-3 py-1 text-sm text-text">
            Réessayer
          </button>
        </p>
      ) : !jours || !contour || !vue ? (
        <p className="mt-3 text-sm text-muted">Chargement des prévisions de vent…</p>
      ) : (
        <>
        <div className="mt-3 overflow-x-auto">
          <div ref={planche} style={{ width: 4 * L + 5 * 10 }} className="bg-[#0b2a4a] p-[10px] text-zinc-900">
            <div className="mb-[10px] flex items-center justify-center gap-4 text-white">
              {logo?.fichier ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logo.fichier} alt="" style={{ height: 76 }} />
              ) : null}
              <p className="text-center text-2xl font-extrabold">
                TRAMONTANE SUR LES PYRÉNÉES-ORIENTALES
                <span className="block text-sm font-semibold opacity-85">
                  Rafales maximales du {libelleJour(dates[0]).toLowerCase()} au {libelleJour(dates[6]).toLowerCase()}
                </span>
              </p>
            </div>
            <div className="grid gap-[10px]" style={{ gridTemplateColumns: `repeat(4, ${L}px)` }}>
              {dates.map((date, i) => {
                const points = jours[i].flatMap((p) => (p.lat != null && p.lon != null && p.rafaleJournee != null ? [{ ...p, ...versEcran(versMonde(p.lat, p.lon), vue), rafale: p.rafaleJournee }] : []));
                const tries = [...points].sort((a, b) => b.rafale - a.rafale);
                const affiches = repartir(tries.filter((p) => p.rafale >= seuil), nombre);
                const positions = placerSansChevauchement(
                  affiches.map((p) => ({ code: p.code, x: p.x, y: p.y, gauche: 24, droite: 24, haut: 10, bas: 10, priorite: 1 })),
                  [],
                  { largeur: L, hauteur: H },
                  24
                );
                const pire = tries.find((p) => niveauDe(p.rafale, p.directionRafaleJournee));
                const niveau = pire ? niveauDe(pire.rafale, pire.directionRafaleJournee)! : null;
                return (
                  <figure key={date} className="overflow-hidden rounded-lg bg-white">
                    <figcaption className="bg-[#16406e] py-1 text-center text-sm font-bold text-white">{libelleJour(date)}</figcaption>
                    <svg width={L} height={H} viewBox={`0 0 ${L} ${H}`} className="block bg-[#cfdbe7]">
                      <path d={contour.d} transform={`translate(${vue.tx} ${vue.ty}) scale(${vue.echelle})`} fill="#f4f1e8" stroke="#475569" strokeWidth={1 / vue.echelle} />
                      {affiches.map((p) => {
                        const place = positions.get(p.code);
                        if (!place) return null;
                        const c = niveauDe(p.rafale, p.directionRafaleJournee) ?? SANS;
                        return (
                          <g key={p.code} transform={`translate(${place.x} ${place.y})`}>
                            <rect x={-23} y={-9.5} width={46} height={19} rx={5} fill={c.fond} stroke="#fff" />
                            {p.directionRafaleJournee != null && (
                              // La flèche montre où va le vent (à l'opposé de sa provenance).
                              <path d="M0 -7 L5 1 L1.6 1 L1.6 7 L-1.6 7 L-1.6 1 L-5 1 Z" transform={`translate(-14 0) rotate(${p.directionRafaleJournee + 180})`} fill={c.texte} />
                            )}
                            <text x={7} y={0.5} textAnchor="middle" dominantBaseline="middle" fontSize={13} fontWeight={800} fill={c.texte}>
                              {Math.round(p.rafale)}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                    <p className="px-1 py-1.5 text-center text-xs font-bold" style={niveau ? { background: niveau.fond, color: niveau.texte } : { background: SANS.fond, color: SANS.texte }}>
                      {!points.length ? 'Pas de donnée' : pire && niveau ? `${niveau.nom} : ${Math.round(pire.rafale)} km/h à ${pire.nom}` : 'Pas de tramontane notable'}
                    </p>
                  </figure>
                );
              })}
              <div className="flex flex-col justify-center gap-2 rounded-lg bg-white p-4 text-sm">
                <p className="font-extrabold">Tramontane (rafales en km/h)</p>
                {[...NIVEAUX].reverse().map((n) => (
                  <p key={n.min} className="rounded px-2 py-1 font-semibold" style={{ background: n.fond, color: n.texte }}>
                    {n.nom} : {n.plage}
                  </p>
                ))}
                <p className="rounded px-2 py-1 font-semibold" style={{ background: SANS.fond, color: SANS.texte }}>
                  Gris : moins de 40 km/h ou autre vent
                </p>
                <p className="text-xs">La flèche indique où va le vent.</p>
              </div>
            </div>
            <p className="mt-[10px] text-center text-xs text-white">
              Modèle {MODELES.find((m) => m.id === modele)!.libelle} · www.alertes-meteo.com
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm font-medium">
            Graphique pour
            <select value={commune} onChange={(e) => setCommune(e.target.value)} className="rounded-lg border border-border bg-surface px-2 py-1.5">
              <option value="">Le plus fort du département</option>
              {communes.map(([code, nom]) => (
                <option key={code} value={code}>
                  {nom}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => exporter(graphique.current, 'tramontane-graphique')} disabled={enExport} className="ml-auto rounded-lg border border-red-600 bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
            {enExport ? 'Export…' : 'Exporter le graphique en JPG'}
          </button>
        </div>
        <div className="mt-3 overflow-x-auto">
          <div ref={graphique} style={{ width: 4 * L + 5 * 10 }} className="bg-[#0b2a4a] p-[10px] text-zinc-900">
            <p className="mb-2 text-center text-2xl font-extrabold text-white">
              {commune ? `VENT À ${communes.find(([c]) => c === commune)?.[1].toUpperCase() ?? ''}` : 'TRAMONTANE SUR LES PYRÉNÉES-ORIENTALES'}
              <span className="block text-sm font-semibold opacity-85">Rafale maximale par jour (km/h), 7 prochains jours</span>
            </p>
            <div className="flex gap-3 rounded-lg bg-white p-4">
              {barres.map((b, i) => (
                <div key={dates[i]} className="flex flex-1 flex-col items-center text-center">
                  <div className="flex w-full flex-col items-center justify-end" style={{ height: 300 }}>
                    <span className="text-xl font-extrabold">{b ? b.rafale : '–'}</span>
                    <span className="w-3/5 rounded-t" style={{ height: ((b?.rafale ?? 0) / maxBarres) * 260, background: b?.niveau?.fond ?? '#cbd5e1' }} />
                  </div>
                  <span className="mt-1 text-xs font-bold">{libelleJour(dates[i]).replace(/ \d{4}$/, '')}</span>
                  <span className="text-[11px] text-zinc-600">{!b ? (jours[i].length ? 'Pas de tramontane' : 'Pas de donnée') : commune ? b.niveau?.nom ?? 'Pas de tramontane' : b.nom}</span>
                </div>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5 text-xs font-semibold">
              {[...NIVEAUX].reverse().map((n) => (
                <span key={n.min} className="rounded px-2 py-1" style={{ background: n.fond, color: n.texte }}>
                  {n.nom} : {n.plage}
                </span>
              ))}
            </div>
            <p className="mt-2 text-center text-xs text-white">Modèle {MODELES.find((m) => m.id === modele)!.libelle} · www.alertes-meteo.com</p>
          </div>
        </div>
        </>
      )}
    </section>
  );
}
