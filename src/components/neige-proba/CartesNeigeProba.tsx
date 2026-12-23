'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { chargerFond } from '@/components/carte-meteo/CartesEurope';
import { useFormatExport } from '@/components/carte-meteo/FormatExport';
import TexteSurCarte from '@/components/carte-meteo/TexteSurCarte';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { statsDe, type CarteTexte } from '@/lib/carte-meteo/texte-ia';
import {
  CADRE_NEIGE_EUROPE,
  CARTES_NEIGE,
  COULEURS_PROBA,
  SEUILS_PROBA,
  couleurProba,
  libelleSeuilNeige,
  plagesNeige,
  type NeigeProba,
  type ZoneNeige,
} from '@/lib/neige-proba';

type Fond = { terres: string[]; limites: string };

const date = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { ...options, timeZone: 'UTC' }).replace(/(^| )1 (?=\p{L})/u, '$11er ');
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const jourLong = (iso: string) => majuscule(date(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
const jourCourt = (iso: string) => majuscule(date(iso, { weekday: 'short', day: 'numeric', month: 'short' }));

function Carte({ d, zone, jour, seuil, fond, villes, grande }: { d: NeigeProba; zone: ZoneNeige; jour: number; seuil: number; fond: Fond | null; villes: boolean; grande: boolean }) {
  const clip = `neige-${useId().replace(/:/g, '')}`;
  const valeurs = d.jours[jour].probabilites[seuil];
  const { largeur, hauteur, versEcran } = CARTES_NEIGE[zone];
  const plages = useMemo(() => plagesNeige(d, valeurs, zone), [d, valeurs, zone]);
  const auxVilles = d.jours[jour].villes[seuil];
  // Tailles en pixels de la carte : même rendu à l'écran pour la France (480 px) et l'Europe (1 000 px), plus grand sur les petites cartes.
  const u = (largeur / 480) * (grande ? 0.72 : 1.15) * (zone === 'europe' ? 0.85 : 1);
  const fort = auxVilles.reduce((m, v, i) => (v > auxVilles[m] ? i : m), 0);
  const trait = largeur / 480;
  return (
    <figure className="overflow-hidden rounded-lg border border-border bg-white text-zinc-900">
      <figcaption className={`bg-[#0b2a4a] px-3 py-1.5 font-bold text-white ${grande ? 'text-xl' : ''}`}>{grande ? jourLong(d.jours[jour].date) : jourCourt(d.jours[jour].date)}</figcaption>
      <svg viewBox={`0 0 ${largeur} ${hauteur}`} className="block w-full" role="img" aria-label={`Probabilité de neige, ${zone === 'france' ? 'France' : 'Europe'}, ${jourLong(d.jours[jour].date)}`}>
        <rect width={largeur} height={hauteur} fill="#a9c1d9" />
        {fond && (
          <>
            <defs>
              <clipPath id={clip}>
                {fond.terres.map((t, i) => (
                  <path key={i} d={t} />
                ))}
              </clipPath>
            </defs>
            <g clipPath={`url(#${clip})`}>
              <rect width={largeur} height={hauteur} fill={plages.fond} />
              {plages.plages.map((p) => (
                <path key={p.seuil} d={p.d} fill={p.couleur} fillRule="evenodd" />
              ))}
            </g>
            {fond.terres.map((t, i) => (
              <path key={i} d={t} fill="none" stroke="#334155" strokeOpacity={0.55} strokeWidth={0.5 * trait} />
            ))}
            {fond.limites ? <path d={fond.limites} fill="none" stroke="#334155" strokeOpacity={0.7} strokeWidth={0.5 * trait} /> : null}
          </>
        )}
        {villes &&
          d.villes.map(([nom, lat, lon], i) => {
            const p = versEcran(lat, lon);
            return (
              <g key={nom} textAnchor="middle" fill="#0f172a" stroke="#ffffff" paintOrder="stroke" strokeLinejoin="round" fontWeight={800}>
                <text x={p.x} y={p.y + 5 * u} fontSize={16 * u} strokeWidth={4 * u}>
                  {auxVilles[i]}%
                </text>
                {grande ? (
                  <text x={p.x} y={p.y + 15.5 * u} fontSize={9 * u} strokeWidth={2.6 * u} fontWeight={700}>
                    {nom}
                  </text>
                ) : null}
              </g>
            );
          })}
      </svg>
      <p className="px-3 py-1.5 text-sm">
        {auxVilles[fort] > 0 ? (
          <>
            Risque le plus fort parmi les villes : <b>{d.villes[fort][0]}, {auxVilles[fort]} %</b>
          </>
        ) : (
          'Aucun risque de neige dans les villes suivies'
        )}
      </p>
    </figure>
  );
}

function Legende() {
  return (
    <div className="mx-auto mt-3 w-full max-w-3xl px-2 text-white">
      <p className="mb-1 text-center text-xs font-semibold">Probabilité de neige (%)</p>
      <div className="relative pb-5">
        <div className="flex h-4 overflow-hidden rounded border border-white/50">
          {COULEURS_PROBA.map((c) => (
            <span key={c} className="flex-1" style={{ background: c }} />
          ))}
        </div>
        {SEUILS_PROBA.map((s, i) => (
          <span key={s} className="absolute top-5 whitespace-nowrap text-[11px] font-semibold tabular-nums" style={{ left: `${((i + 1) / COULEURS_PROBA.length) * 100}%`, transform: 'translateX(-50%)' }}>
            {s} %
          </span>
        ))}
      </div>
    </div>
  );
}

const bouton = (actif: boolean) => `rounded-full border px-4 py-1.5 text-sm font-semibold ${actif ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`;
const boutonExport = 'rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-semibold hover:border-primary disabled:opacity-50';

export default function CartesNeigeProba({ france, traces }: { france: NeigeProba | null; traces: { code: string; d: string }[] }) {
  const [zone, setZone] = useState<ZoneNeige>('france');
  const [europe, setEurope] = useState<NeigeProba | null>(null);
  const [fondEurope, setFondEurope] = useState<Fond | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [vue, setVue] = useState<'jour' | 'tous'>('jour');
  const [dateChoisie, setDateChoisie] = useState<string | null>(null);
  const [seuil, setSeuil] = useState(1);
  const [villes, setVilles] = useState(true);
  const [logoId, setLogoId] = useState('alertesmeteo');
  const [exportEnCours, setExportEnCours] = useState(false);
  const planche = useRef<HTMLDivElement>(null);
  const tableau = useRef<HTMLDivElement>(null);
  const formatExport = useFormatExport('origine');
  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);

  useEffect(() => {
    if (zone !== 'europe' || (europe && fondEurope)) return;
    let actif = true;
    setErreur(null);
    Promise.all([
      fetch('/api/neige-proba/').then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.erreur);
        return j as NeigeProba;
      }),
      chargerFond(CADRE_NEIGE_EUROPE),
    ])
      .then(([d, f]) => {
        if (!actif) return;
        setEurope(d);
        setFondEurope({ terres: [f.terres], limites: f.frontieres });
      })
      .catch((e) => actif && setErreur(e instanceof Error && e.message ? e.message : 'La carte d’Europe n’est pas disponible pour le moment.'));
    return () => {
      actif = false;
    };
  }, [zone, europe, fondEurope]);

  const fondFrance = useMemo<Fond>(() => ({ terres: traces.map((t) => t.d), limites: '' }), [traces]);
  const d = zone === 'france' ? france : europe;
  const fond = zone === 'france' ? fondFrance : fondEurope;
  const nomZone = zone === 'france' ? 'France' : 'Europe';
  const jour = d ? Math.max(0, d.jours.findIndex((j) => j.date === dateChoisie)) : 0;
  const parVille = d ? d.jours.map((j) => j.villes[seuil]) : [];
  const run = d ? `run du ${date(d.run.slice(0, 10), { day: 'numeric', month: 'long', year: 'numeric' })} à ${Number(d.run.slice(11, 13))} h UTC` : '';
  const quoi = d ? libelleSeuilNeige(d.seuils[seuil]) : '';

  const donneesTexte = (): CarteTexte | null => {
    if (!d) return null;
    const classement = d.villes.map(([lieu], i) => ({ lieu, valeur: vue === 'jour' ? parVille[jour][i] : Math.max(...parVille.map((p) => p[i])) })).sort((a, b) => b.valeur - a.valeur);
    if (!classement[0].valeur) return null;
    return {
      type: 'Prévision, probabilité de neige',
      titre: `Probabilité de neige (${quoi.toLowerCase()})`,
      periode: vue === 'jour' ? jourLong(d.jours[jour].date).toLowerCase() : `du ${date(d.jours[0].date, { day: 'numeric', month: 'long' })} au ${date(d.jours[d.jours.length - 1].date, { day: 'numeric', month: 'long' })}, plus forte valeur`,
      zone: nomZone,
      source: `CEP (ECMWF), ${d.membres} simulations, ${run}`,
      rubriques: [{ nom: 'Probabilité de neige', unite: '%', sens: 'plus hautes', decimales: 0, classement, stats: statsDe(classement.map((c) => c.valeur)) }],
    };
  };

  const exporter = async (noeud: HTMLDivElement | null, nom: string) => {
    if (!noeud || !d) return;
    setExportEnCours(true);
    try {
      await formatExport.exporter(noeud, `${nom}-${zone}-${vue === 'jour' && nom.startsWith('carte') ? d.jours[jour].date : '10-jours'}`, noeud.scrollWidth, noeud.scrollHeight);
    } finally {
      setExportEnCours(false);
    }
  };

  const entete = (titre: string) => (
    <div className="mb-3 flex items-center justify-center gap-4">
      {logo?.fichier ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo.fichier} alt="" style={{ height: 64, background: logo.fondBlanc === false ? 'transparent' : '#fff', borderRadius: 8 }} />
      ) : null}
      <p className="text-center font-bold text-white">
        {titre}
        <span className="block text-sm">{quoi}</span>
        <span className="block text-xs font-normal opacity-80">
          CEP (ECMWF), {d?.membres} simulations, {run} · www.alertes-meteo.com
        </span>
      </p>
    </div>
  );

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {(['france', 'europe'] as const).map((z) => (
          <button key={z} type="button" className={bouton(zone === z)} aria-pressed={zone === z} onClick={() => setZone(z)}>
            {z === 'france' ? '🇫🇷 France' : '🇪🇺 Europe'}
          </button>
        ))}
        <span className="mx-1 h-6 w-px bg-border" />
        <button type="button" className={bouton(vue === 'jour')} aria-pressed={vue === 'jour'} onClick={() => setVue('jour')}>
          Un jour
        </button>
        <button type="button" className={bouton(vue === 'tous')} aria-pressed={vue === 'tous'} onClick={() => setVue('tous')}>
          Tous les jours
        </button>
      </div>
      {!d || !fond ? (
        <p className="mt-2" role="status">
          {zone === 'france' ? 'La probabilité de neige n’est pas disponible pour le moment. Réessayez plus tard.' : (erreur ?? 'Chargement de la carte d’Europe…')}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">Quantité</span>
            {d.seuils.map((s, i) => (
              <button key={s} type="button" className={bouton(seuil === i)} aria-pressed={seuil === i} onClick={() => setSeuil(i)}>
                {libelleSeuilNeige(s)}
              </button>
            ))}
          </div>
          {vue === 'jour' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-medium">Jour</span>
              {d.jours.map((j, i) => (
                <button key={j.date} type="button" className={`${bouton(jour === i)} !px-3`} aria-pressed={jour === i} onClick={() => setDateChoisie(j.date)}>
                  {jourCourt(j.date)}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-sm font-medium">
              <input type="checkbox" checked={villes} onChange={(e) => setVilles(e.target.checked)} />
              Villes en %
            </label>
            <label className="flex items-center gap-2 text-sm font-medium">
              Logo
              <select value={logoId} onChange={(e) => setLogoId(e.target.value)} className="rounded-lg border border-border bg-surface px-2 py-1.5">
                {LOGOS_PRESETS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nom}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" disabled={exportEnCours} onClick={() => exporter(planche.current, 'carte-probabilite-neige')} className={`${boutonExport} ml-auto`}>
              {exportEnCours ? 'Export…' : 'Exporter la carte en JPG'}
            </button>
          </div>
          {formatExport.selecteur}
          <TexteSurCarte cible={planche} donnees={donneesTexte} />
          {formatExport.apercu(
            // Centrage sur le parent : une marge sur le nœud exporté décalerait l'image.
            <div className={`mx-auto w-full ${vue === 'jour' ? 'max-w-4xl' : ''}`}>
            <div ref={planche} className="w-full rounded-xl bg-[#0b2a4a] p-3">
              {entete(`PROBABILITÉ DE NEIGE — ${nomZone.toUpperCase()}`)}
              {vue === 'jour' ? (
                <Carte d={d} zone={zone} jour={jour} seuil={seuil} fond={fond} villes={villes} grande />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {d.jours.map((j, i) => (
                    <Carte key={j.date} d={d} zone={zone} jour={i} seuil={seuil} fond={fond} villes={false} grande={false} />
                  ))}
                </div>
              )}
              <Legende />
            </div>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Ville par ville</h2>
            <button type="button" disabled={exportEnCours} onClick={() => exporter(tableau.current, 'tableau-probabilite-neige')} className={boutonExport}>
              {exportEnCours ? 'Export…' : 'Exporter le tableau en JPG'}
            </button>
          </div>
          {formatExport.apercu(
            <div ref={tableau} className="overflow-x-auto rounded-xl bg-[#0b2a4a] p-3">
              {entete(`PROBABILITÉ DE NEIGE — VILLES, ${nomZone.toUpperCase()}`)}
              <table className="w-full bg-white text-sm text-zinc-900">
                <thead>
                  <tr className="bg-[#123a63] text-white">
                    <th className="px-2 py-1.5 text-left">Ville</th>
                    {d.jours.map((j) => (
                      <th key={j.date} className="px-1 py-1.5 text-xs">
                        {jourCourt(j.date)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.villes.map(([nom], i) => (
                    <tr key={nom} className="border-b border-zinc-200">
                      <td className="px-2 py-1 font-semibold">{nom}</td>
                      {parVille.map((p, k) => (
                        <td key={d.jours[k].date} className="px-1 py-1 text-center font-semibold tabular-nums" style={{ background: couleurProba(p[i]), color: p[i] >= 50 ? '#ffffff' : '#0f172a' }}>
                          {p[i]} %
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
