'use client';

import { useMemo, useRef, useState } from 'react';
import { useFormatExport } from '@/components/carte-meteo/FormatExport';
import BoutonGif from '@/components/carte-meteo/BoutonGif';
import { useGifJours } from '@/components/carte-meteo/useGifJours';
import { avancementVideo } from '@/lib/carte-meteo/video-gif';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { NIVEAUX_COEF, grandesMarees, hauteurMaree, heureMaree, joursMaree, niveauCoef, portsDuJour } from '@/lib/marees/jours';
import { HAUTEUR_FR, projeterFrance } from '@/lib/saisonnier/france';

const date = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { ...options, timeZone: 'UTC' }).replace(/(^| )1 (?=\p{L})/u, '$11er ');
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const jourLong = (iso: string) => date(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const jourCourt = (iso: string) => majuscule(date(iso, { weekday: 'short', day: 'numeric', month: 'short' }));

/** Étiquette de chaque port : position sur la carte et alignement, en mer autant que possible, reliée au port par un trait. */
const PLACES: Record<string, [x: number, y: number, 'start' | 'middle' | 'end']> = {
  dunkerque: [263, 11, 'start'], boulogne: [212, 9, 'end'], dieppe: [194, 51, 'end'], 'le-havre': [194, 104, 'start'], cherbourg: [84, 44, 'middle'],
  'saint-malo': [85, 87, 'middle'], roscoff: [6, 91, 'middle'], brest: [27, 135, 'end'], concarneau: [16, 179, 'end'], 'saint-nazaire': [96, 205, 'end'],
  'les-sables': [104, 247, 'end'], 'la-rochelle': [125, 286, 'end'], arcachon: [127, 325, 'end'], 'saint-jean-de-luz': [112, 365, 'end'],
};
const CADRE = { x: -108, y: -14, l: 588 };

const bouton = (actif: boolean) => `rounded-full border px-3 py-1.5 text-sm font-semibold ${actif ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`;
const boutonExport = 'rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-semibold hover:border-primary disabled:opacity-50';

function Pastille({ coef }: { coef: number }) {
  const n = niveauCoef(coef);
  return (
    <span className="inline-block min-w-9 rounded px-1.5 py-0.5 text-center font-bold tabular-nums" style={{ background: n.couleur, color: n.texte }}>
      {coef}
    </span>
  );
}

export default function CarteCoefficients({ aujourdhui, traces, grandes }: { aujourdhui: string; traces: { code: string; d: string }[]; grandes: ReturnType<typeof grandesMarees> }) {
  const [debut, setDebut] = useState(aujourdhui);
  const [jourChoisi, setJourChoisi] = useState(aujourdhui);
  const [horaires, setHoraires] = useState(true);
  const [hauteurs, setHauteurs] = useState(false);
  const [logoId, setLogoId] = useState('alertesmeteo');
  const [exportEnCours, setExportEnCours] = useState(false);
  const gif = useGifJours();
  const [copie, setCopie] = useState(false);
  const planche = useRef<HTMLDivElement>(null);
  const tableau = useRef<HTMLDivElement>(null);
  const formatExport = useFormatExport('origine');
  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);

  const jours = useMemo(() => joursMaree(debut, 10), [debut]);
  const jour = jours.find((j) => j.date === jourChoisi) ?? jours[0];
  const ports = useMemo(() => portsDuJour(jour.date), [jour.date]);
  const parJour = useMemo(() => jours.map((j) => portsDuJour(j.date)), [jours]);
  const plusFort = Math.max(...jour.coefs.map((c) => c.coef));
  const hauteur = HAUTEUR_FR + 14;

  const aller = (iso: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    if (!jours.some((j) => j.date === iso)) setDebut(iso);
    setJourChoisi(iso);
  };

  const suite = grandes.find((g) => g.au > jour.date && g.du > jour.date);
  const texte = [
    `🌊 Coefficients de marée du ${jourLong(jour.date)} : ${jour.coefs.map((c) => c.coef).join(' puis ')} (${niveauCoef(plusFort).nom.toLowerCase()}).`,
    `Pleines mers : ${ports.filter((p) => ['saint-malo', 'brest', 'la-rochelle', 'arcachon'].includes(p.id)).map((p) => `${p.nom} ${p.marees.filter((m) => m.type === 'PM').map((m) => `${heureMaree(m.t)}${hauteurs ? ` (${hauteurMaree(m.h)})` : ''}`).join(' et ')}`).join(' ; ')}.`,
    suite ? `Prochaine grande marée : ${jourLong(suite.pic)}, coefficient ${suite.coef}.` : '',
    'Calcul Alertes Météo, à titre indicatif : ne pas utiliser pour naviguer.',
  ].filter(Boolean).join('\n');

  const exporter = async (noeud: HTMLDivElement | null, nom: string) => {
    if (!noeud) return;
    setExportEnCours(true);
    try {
      await formatExport.exporter(noeud, nom, noeud.scrollWidth, noeud.scrollHeight);
    } finally {
      setExportEnCours(false);
    }
  };

  /** Les dix jours, l'un après l'autre. */
  const exporterGif = () => {
    const avant = jourChoisi;
    gif.creer(jours.map((j) => j.date), setJourChoisi, () => formatExport.capturerGif(planche.current!, planche.current!.scrollWidth, planche.current!.scrollHeight), `carte-coefficients-maree-du-${jours[0].date}.gif`, () => setJourChoisi(avant));
  };

  const entete = (titre: string, sous: string) => (
    <div className="mb-3 flex items-center justify-center gap-4">
      {logo?.fichier ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo.fichier} alt="" style={{ height: 64, background: logo.fondBlanc === false ? 'transparent' : '#fff', borderRadius: 8 }} />
      ) : null}
      <p className="text-center font-bold text-white">
        <span className="block text-xl">{titre}</span>
        <span className="block text-lg">{sous}</span>
        <span className="block text-xs font-normal opacity-80">Calcul indicatif d’après TICON-4 (CC BY 4.0) · Ne pas utiliser pour naviguer · www.alertes-meteo.com</span>
      </p>
    </div>
  );

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm font-medium">Jour</span>
        {jours.map((j) => (
          <button key={j.date} type="button" className={bouton(j.date === jour.date)} aria-pressed={j.date === jour.date} onClick={() => setJourChoisi(j.date)}>
            {jourCourt(j.date)}
          </button>
        ))}
        <label className="ml-2 flex items-center gap-2 text-sm font-medium">
          Autre date
          <input type="date" value={jour.date} min="2015-01-01" max="2040-12-31" onChange={(e) => aller(e.target.value)} className="rounded-lg border border-border bg-surface px-2 py-1.5" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-sm font-medium">
          <input type="checkbox" checked={horaires} onChange={(e) => setHoraires(e.target.checked)} />
          Horaires des pleines mers
        </label>
        <label className="flex items-center gap-1.5 text-sm font-medium">
          <input type="checkbox" checked={hauteurs} onChange={(e) => setHauteurs(e.target.checked)} />
          Hauteur d’eau de chaque port (au lieu du coefficient)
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
        <button type="button" disabled={exportEnCours} onClick={() => exporter(planche.current, `carte-coefficients-maree-${jour.date}`)} className={`${boutonExport} ml-auto`}>
          {exportEnCours ? 'Export…' : 'Exporter la carte en JPG'}
        </button>
        <BoutonGif onClick={exporterGif} disabled={exportEnCours || gif.part != null} className="!px-3 !py-1.5" />
        {gif.part != null && <span className="text-sm font-medium" role="status">{avancementVideo('gif', gif.part)}</span>}
        {gif.erreur && <span className="text-sm text-danger" role="alert">{gif.erreur}</span>}
      </div>
      {formatExport.selecteur}
      {formatExport.apercu(
        <div className="mx-auto w-full max-w-4xl">
          <div ref={planche} className="w-full rounded-xl bg-[#0b2a4a] p-3">
            {entete(hauteurs ? 'COEFFICIENTS ET HAUTEURS DE MARÉE' : 'COEFFICIENTS DE MARÉE', majuscule(jourLong(jour.date)))}
            <svg viewBox={`${CADRE.x} ${CADRE.y} ${CADRE.l} ${hauteur}`} className="block w-full overflow-hidden rounded-lg" role="img" aria-label={`Coefficients de marée du ${jourLong(jour.date)} : ${jour.coefs.map((c) => c.coef).join(' puis ')}`}>
              <rect x={CADRE.x} y={CADRE.y} width={CADRE.l} height={hauteur} fill="#8fb8dc" />
              {traces.map((t) => (
                <path key={t.code} d={t.d} fill="#f4f1e6" stroke="#94a3b8" strokeWidth={0.5} />
              ))}
              <text x={245} y={168} textAnchor="middle" fontSize={15} fontWeight={800} fill="#0f172a">
                {jour.coefs.length > 1 ? 'Coefficients du jour' : 'Coefficient du jour'}
              </text>
              {jour.coefs.map((c, i) => {
                const n = niveauCoef(c.coef);
                const x = 245 + (i - (jour.coefs.length - 1) / 2) * 96;
                return (
                  <g key={c.t} textAnchor="middle">
                    <rect x={x - 42} y={178} width={84} height={62} rx={12} fill={n.couleur} stroke="#ffffff" strokeWidth={2.5} />
                    <text x={x} y={225} fontSize={44} fontWeight={900} fill={n.texte}>
                      {c.coef}
                    </text>
                    <text x={x} y={255} fontSize={11.5} fontWeight={700} fill="#0f172a">
                      {jour.coefs.length > 1 ? (i === 0 ? '1re marée' : '2e marée') : ''}
                    </text>
                  </g>
                );
              })}
              <text x={245} y={274} textAnchor="middle" fontSize={14} fontWeight={800} fill="#0f172a">
                {niveauCoef(plusFort).nom}
              </text>
              <g textAnchor="middle" fill="#0f172a" fontSize={9.5} fontWeight={600}>
                <text x={335} y={432}>Méditerranée : marée très faible,</text>
                <text x={335} y={444}>pas de coefficient</text>
              </g>
              {ports.map((p) => {
                const o = projeterFrance(p.lat, p.lon);
                const [ex, y, ancre] = PLACES[p.id];
                const pm = p.marees.filter((m) => m.type === 'PM');
                const cases = hauteurs
                  ? pm.map((m) => ({ t: m.t, texte: hauteurMaree(m.h), fond: '#0b2a4a', encre: '#ffffff' }))
                  : jour.coefs.map((c) => ({ t: c.t, texte: String(c.coef), fond: niveauCoef(c.coef).couleur, encre: niveauCoef(c.coef).texte }));
                const l = hauteurs ? 36 : 25;
                const total = cases.length * l - 2;
                const x0 = ancre === 'start' ? ex : ancre === 'end' ? ex - total : ex - total / 2;
                return (
                  <g key={p.id}>
                    <line x1={o.x} y1={o.y} x2={Math.min(x0 + total, Math.max(x0, o.x))} y2={y + 8} stroke="#0f172a" strokeWidth={0.8} />
                    <circle cx={o.x} cy={o.y} r={3.6} fill={niveauCoef(plusFort).couleur} stroke="#0f172a" strokeWidth={1} />
                    <g textAnchor={ancre} fill="#0f172a" stroke="#ffffff" strokeWidth={2.4} paintOrder="stroke" strokeLinejoin="round">
                      <text x={ex} y={y - 2.5} fontSize={10} fontWeight={800}>{p.nom}</text>
                      {horaires ? (
                        <text x={ex} y={y + 24} fontSize={8.6} fontWeight={700}>
                          {pm.map((m) => heureMaree(m.t)).join(' · ')}
                        </text>
                      ) : null}
                    </g>
                    {cases.map((c, i) => (
                      <g key={c.t} textAnchor="middle">
                        <rect x={x0 + i * l} y={y + 1} width={l - 2} height={14} rx={3.5} fill={c.fond} stroke="#ffffff" strokeWidth={0.8} />
                        <text x={x0 + i * l + (l - 2) / 2} y={y + 12} fontSize={hauteurs ? 10 : 11} fontWeight={800} fill={c.encre}>{c.texte}</text>
                      </g>
                    ))}
                  </g>
                );
              })}
            </svg>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs font-semibold text-white">
              {[...NIVEAUX_COEF].reverse().map((n, i, t) => (
                <span key={n.nom} className="flex items-center gap-1.5">
                  <span className="inline-block h-3.5 w-3.5 rounded" style={{ background: n.couleur }} />
                  {i === t.length - 1 ? `${n.min} et plus` : `${Math.max(20, n.min)} à ${t[i + 1].min - 1}`} : {n.nom}
                </span>
              ))}
            </div>
            {horaires || hauteurs ? (
              <p className="mt-1.5 text-center text-xs text-white opacity-80">
                {hauteurs ? `Sous chaque port : hauteur${horaires ? ' et heure (Paris)' : ''} des pleines mers, au-dessus du zéro des cartes marines. Niveaux moyens : Shom` : 'Sous chaque port : heures des pleines mers (heure de Paris)'}
              </p>
            ) : null}
          </div>
        </div>
      )}
      <div className="mt-2">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Texte à publier</h2>
          <button type="button" className={boutonExport} onClick={() => navigator.clipboard.writeText(texte).then(() => { setCopie(true); setTimeout(() => setCopie(false), 2000); }).catch(() => {})}>
            {copie ? 'Copié' : 'Copier le texte'}
          </button>
        </div>
        <textarea readOnly value={texte} rows={5} aria-label="Texte à publier" className="w-full rounded-lg border border-border bg-surface p-2 text-sm" />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Pleines mers sur 10 jours</h2>
        <button type="button" disabled={exportEnCours} onClick={() => exporter(tableau.current, `tableau-coefficients-maree-${jours[0].date}`)} className={boutonExport}>
          {exportEnCours ? 'Export…' : 'Exporter le tableau en JPG'}
        </button>
      </div>
      <div className="overflow-x-auto">
        <div ref={tableau} className="min-w-[900px] rounded-xl bg-[#0b2a4a] p-3">
          {entete('COEFFICIENTS DE MARÉE ET PLEINES MERS', `Du ${date(jours[0].date, { day: 'numeric', month: 'long' })} au ${date(jours[9].date, { day: 'numeric', month: 'long', year: 'numeric' })}`)}
          <table className="w-full bg-white text-sm text-zinc-900">
            <thead>
              <tr className="bg-[#123a63] text-white">
                <th className="px-2 py-1.5 text-left">Port</th>
                {jours.map((j) => (
                  <th key={j.date} className="px-1 py-1.5 text-xs">{jourCourt(j.date)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b-2 border-zinc-400">
                <td className="px-2 py-1.5 font-bold">Coefficients</td>
                {jours.map((j) => (
                  <td key={j.date} className="px-1 py-1.5 text-center">
                    <span className="inline-flex gap-1">{j.coefs.map((c) => <Pastille key={c.t} coef={c.coef} />)}</span>
                  </td>
                ))}
              </tr>
              {ports.map((p, i) => (
                <tr key={p.id} className="border-b border-zinc-200">
                  <td className="whitespace-nowrap px-2 py-1 font-semibold">{p.nom}</td>
                  {parJour.map((pp, k) => (
                    <td key={jours[k].date} className="px-1 py-1 text-center text-xs tabular-nums">
                      {pp[i].marees.filter((m) => m.type === 'PM').map((m) => <span key={m.t} className="block whitespace-nowrap">{heureMaree(m.t)}</span>)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <h2 className="mt-2 text-lg font-bold">Prochaines grandes marées (coefficient de 100 ou plus)</h2>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {grandes.map((g) => (
          <li key={g.du}>
            <button type="button" onClick={() => aller(g.pic)} className="flex w-full items-center gap-3 rounded-lg border border-border bg-surface p-2 text-left text-sm hover:border-primary">
              <Pastille coef={g.coef} />
              <span>
                <b>{majuscule(jourLong(g.pic))}</b>
                <span className="block text-muted">{g.du === g.au ? 'ce jour seulement' : `du ${date(g.du, { day: 'numeric', month: 'long' })} au ${date(g.au, { day: 'numeric', month: 'long' })}`}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
