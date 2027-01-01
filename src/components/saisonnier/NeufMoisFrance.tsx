'use client';

import { useId, useMemo, useRef, useState } from 'react';
import { useFormatExport } from '@/components/carte-meteo/FormatExport';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { couleur, fmtP, fmtT, type Variable } from '@/lib/saisonnier/couleurs';
import { CADRE_FR, HAUTEUR_FR, LARGEUR_FR, projeterFrance, type EcheanceFrance, type SaisonnierFrance } from '@/lib/saisonnier/france';
import { couleurClasse, libelleSeuil, lireMasque, placerEtiquettes, tracerPlages, type Masque } from '@/lib/saisonnier/isolignes';
import { statsDe, type CarteTexte } from '@/lib/carte-meteo/texte-ia';
import TexteSurCarte from '../carte-meteo/TexteSurCarte';
import LegendeClasses from './LegendeClasses';

/** Pas de la grille (degrés), déduit des mailles. */
function pasGrille(e: EcheanceFrance) {
  const lats = [...new Set(e.cellules.map((c) => c[0]))].sort((a, b) => a - b);
  const lons = [...new Set(e.cellules.map((c) => c[1]))].sort((a, b) => a - b);
  return { dLat: lats.length > 1 ? lats[1] - lats[0] : 1, dLon: lons.length > 1 ? lons[1] - lons[0] : 1 };
}

/** Carte en plages de couleurs délimitées par des courbes (isolignes) étiquetées ; chiffres des mailles en option. */
function Carte({ e, variable, traces, clip, surTerre, chiffres, taille }: { e: EcheanceFrance; variable: Variable; traces: { code: string; d: string }[]; clip: string; surTerre: ((x: number, y: number) => boolean) | null; chiffres: boolean; /** Grossissement des chiffres (1 = normal). */ taille: number }) {
  const plages = useMemo(() => tracerPlages(e.cellules, variable, CADRE_FR, LARGEUR_FR, HAUTEUR_FR), [e.cellules, variable]);
  const etiquettes = useMemo(() => (plages && surTerre && !chiffres ? placerEtiquettes(plages.plages, surTerre, 85 * taille) : []), [plages, surTerre, chiffres, taille]);
  const valeur = (c: EcheanceFrance['cellules'][number]) => (variable === 't' ? c[2] : c[3]);
  const z = variable === 't' ? fmtT(e.t2m) : fmtP(e.pluiePct);
  const { dLat, dLon } = pasGrille(e);
  // Chiffres des mailles : en grossissant, ceux qui chevaucheraient un chiffre déjà posé sont retirés.
  const poses: { x: number; y: number; l: number }[] = [];
  const mailles = (chiffres ? e.cellules : []).flatMap((c) => {
    const v = valeur(c);
    if (v === null || (e.etiquettes && !e.etiquettes.includes(`${c[0]}-${c[1]}`))) return [];
    const p = projeterFrance(c[0], c[1]);
    const texte = variable === 't' ? fmtT(v).replace('°C', '°') : fmtP(v).replace(' %', '%');
    const l = texte.length * 0.55 * 14 * taille;
    if (taille > 1 && poses.some((q) => Math.abs(q.x - p.x) < (q.l + l) / 2 && Math.abs(q.y - p.y) < 14 * taille)) return [];
    poses.push({ x: p.x, y: p.y, l });
    return [{ cle: `v${c[0]}-${c[1]}`, x: p.x, y: p.y, texte }];
  });
  return (
    <figure className="overflow-hidden rounded-lg border border-border bg-white text-zinc-900">
      <figcaption className="flex items-baseline justify-between gap-2 bg-[#0b2a4a] px-3 py-1.5 text-white">
        <strong>{e.titre}</strong>
        {e.sousTitre ? <span className="text-xs opacity-80">{e.sousTitre}</span> : null}
      </figcaption>
      <svg viewBox={`0 0 ${LARGEUR_FR} ${HAUTEUR_FR}`} className="block w-full" role="img" aria-label={`${e.titre} : écart ${variable === 't' ? 'de température' : 'de pluie'} en France`}>
        <defs>
          <clipPath id={clip}>
            {traces.map((t) => (
              <path key={t.code} d={t.d} />
            ))}
          </clipPath>
        </defs>
        {/* Mer et pays voisins. */}
        <rect width={LARGEUR_FR} height={HAUTEUR_FR} fill="#cfdbe7" />
        <g clipPath={`url(#${clip})`}>
          {plages ? (
            <>
              <rect width={LARGEUR_FR} height={HAUTEUR_FR} fill={plages.fond} />
              {plages.plages.map((p) => (
                <path key={p.seuil} d={p.d} fill={p.couleur} fillRule="evenodd" />
              ))}
            </>
          ) : (
            e.cellules.map((c) => {
              const a = projeterFrance(c[0] + dLat / 2, c[1] - dLon / 2);
              const b = projeterFrance(c[0] - dLat / 2, c[1] + dLon / 2);
              return <rect key={`${c[0]}-${c[1]}`} x={a.x} y={a.y} width={b.x - a.x + 0.5} height={b.y - a.y + 0.5} fill={couleurClasse(valeur(c), variable)} />;
            })
          )}
        </g>
        {traces.map((t) => (
          <path key={t.code} d={t.d} fill="none" stroke="#475569" strokeOpacity={0.35} strokeWidth={0.45} />
        ))}
        {plages ? (
          <g clipPath={`url(#${clip})`}>
            {plages.plages.map((p) => (
              <path key={p.seuil} d={p.d} fill="none" stroke="#0f172a" strokeOpacity={0.8} strokeWidth={1.3} strokeLinejoin="round" />
            ))}
          </g>
        ) : null}
        {etiquettes.map((l) => {
          const texte = libelleSeuil(l.seuil, variable);
          const largeur = (texte.length * 9 + 10) * taille;
          return (
            <g key={`${l.seuil}-${l.x}-${l.y}`}>
              <rect x={l.x - largeur / 2} y={l.y - 11 * taille} width={largeur} height={22 * taille} rx={5} fill="#fff" fillOpacity={0.94} stroke="#0f172a" strokeWidth={0.8} />
              <text x={l.x} y={l.y + 0.5} textAnchor="middle" dominantBaseline="middle" fontSize={15.5 * taille} fontWeight={800} fill="#0f172a">
                {texte}
              </text>
            </g>
          );
        })}
        {mailles.map((m) => (
          <text key={m.cle} x={m.x} y={m.y} textAnchor="middle" dominantBaseline="middle" fontSize={14 * taille} fontWeight={800} fill="#111" stroke="#fff" strokeWidth={3.5 * taille} paintOrder="stroke">
            {m.texte}
          </text>
        ))}
      </svg>
      <p className="px-3 py-1.5 text-sm">
        Moyenne France : <b>{z}</b>
      </p>
    </figure>
  );
}

const bouton = (actif: boolean) => `rounded-full border px-4 py-1.5 text-sm font-semibold ${actif ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`;

/** Modèle affiché : `run` = « run du 23 décembre 2026 » ou « publication de décembre 2026 ». */
export type ModeleFrance = { id: string; nom: string; run: string; detail: string };

export default function NeufMoisFrance({ donnees, traces, masque, avecSemaines = false, colonnes = 3, modele }: { /** Absent : CFSv2. */ modele?: ModeleFrance; donnees: SaisonnierFrance; traces: { code: string; d: string }[]; /** Masque terre (serveur) : étiquettes des courbes posées sur la France. */ masque?: Masque | null; avecSemaines?: boolean; /** Cartes par ligne (2 = cartes plus grandes, chiffres plus lisibles). */ colonnes?: 2 | 3 }) {
  const id = useId().replace(/:/g, '');
  const [variable, setVariable] = useState<Variable>('t');
  const [pas, setPas] = useState<'hebdo' | 'mensuel'>(avecSemaines && donnees.hebdo.length ? 'hebdo' : 'mensuel');
  const echeances = pas === 'hebdo' ? donnees.hebdo : donnees.mensuel;
  const [chiffres, setChiffres] = useState(false);
  const surTerre = useMemo(() => lireMasque(masque), [masque]);
  const [taille, setTaille] = useState(1.3);
  /** Cartes par ligne : plus il y en a, plus elles sont petites. */
  const [parLigne, setParLigne] = useState<number>(colonnes);
  const [logoId, setLogoId] = useState('alertesmeteo');
  const [exportEnCours, setExportEnCours] = useState(false);
  const planche = useRef<HTMLDivElement>(null);
  const tableau = useRef<HTMLDivElement>(null);
  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);
  /** Données du texte automatique : écart à la normale en France pour chaque échéance. */
  const donneesTexte = (): CarteTexte | null => {
    const valeurs = echeances.flatMap((e) => {
      const v = variable === 't' ? e.t2m : e.pluiePct;
      return v == null ? [] : [{ lieu: e.sousTitre ? `${e.titre} (${e.sousTitre})` : e.titre, valeur: v }];
    });
    if (valeurs.length === 0) return null;
    valeurs.sort((a, b) => b.valeur - a.valeur);
    return { type: 'Prévisions saisonnières, écart à la normale', titre: variable === 't' ? 'Écart de température à la normale' : 'Écart de pluie à la normale', periode: pas === 'hebdo' ? '8 prochaines semaines' : `${nMois} prochains mois`, zone: 'France', source: `modèle ${m.nom}, ${m.run}`, rubriques: [{ nom: variable === 't' ? 'Écart de température' : 'Écart de pluie', unite: variable === 't' ? '°C' : '%', ecart: true, sens: 'plus hautes', preposition: 'pour', classement: valeurs, stats: statsDe(valeurs.map((v) => v.valeur)) }] };
  };
  const jourRun = new Date(`${donnees.init}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ');
  const m: ModeleFrance = modele ?? { id: 'cfsv2', nom: 'CFSv2 (NOAA)', run: `run du ${jourRun}`, detail: 'mailles d’environ 1°' };
  const nMois = donnees.mensuel.length;
  const avecSimulations = echeances.some((e) => e.simulations);

  const formatExport = useFormatExport('origine');
  const exporter = async (noeud: HTMLDivElement | null, nom: string) => {
    if (!noeud) return;
    setExportEnCours(true);
    try {
      await formatExport.exporter(noeud, `${nom}-${pas === 'hebdo' ? '8-semaines' : '9-mois'}-france-${modele ? `${modele.id}-` : ''}${donnees.init}`, noeud.scrollWidth, noeud.scrollHeight);
    } finally {
      setExportEnCours(false);
    }
  };

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {avecSemaines && donnees.hebdo.length ? (
          <>
            <button type="button" className={bouton(pas === 'hebdo')} aria-pressed={pas === 'hebdo'} onClick={() => setPas('hebdo')}>
              8 semaines
            </button>
            <button type="button" className={bouton(pas === 'mensuel')} aria-pressed={pas === 'mensuel'} onClick={() => setPas('mensuel')}>
              9 mois
            </button>
            <span className="mx-2 h-6 w-px bg-border" />
          </>
        ) : null}
        <button type="button" className={bouton(variable === 't')} aria-pressed={variable === 't'} onClick={() => setVariable('t')}>
          🌡️ Température
        </button>
        <button type="button" className={bouton(variable === 'pluie')} aria-pressed={variable === 'pluie'} onClick={() => setVariable('pluie')}>
          💧 Pluie
        </button>
        <label className="ml-2 flex items-center gap-1.5 text-sm font-medium">
          <input type="checkbox" checked={chiffres} onChange={(ev) => setChiffres(ev.target.checked)} />
          Chiffres des mailles
        </label>
        <label className="ml-2 flex items-center gap-2 text-sm font-medium">
          Taille des cartes
          <select value={parLigne} onChange={(ev) => setParLigne(Number(ev.target.value))} className="rounded-lg border border-border bg-surface px-2 py-1.5">
            <option value={2}>Grandes (2 par ligne)</option>
            <option value={3}>Moyennes (3 par ligne)</option>
            <option value={4}>Petites (4 par ligne)</option>
            <option value={5}>Très petites (5 par ligne)</option>
          </select>
        </label>
        <label className="ml-2 flex items-center gap-2 text-sm font-medium">
          Taille des chiffres
          <select value={taille} onChange={(ev) => setTaille(Number(ev.target.value))} className="rounded-lg border border-border bg-surface px-2 py-1.5">
            <option value={1}>Normale</option>
            <option value={1.3}>Grande</option>
            <option value={1.6}>Très grande</option>
            <option value={2}>Énorme</option>
          </select>
        </label>
        <label className="ml-2 flex items-center gap-2 text-sm font-medium">
          Logo
          <select value={logoId} onChange={(e) => setLogoId(e.target.value)} className="rounded-lg border border-border bg-surface px-2 py-1.5">
            {LOGOS_PRESETS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nom}
              </option>
            ))}
          </select>
        </label>
        <button type="button" disabled={exportEnCours} onClick={() => exporter(planche.current, `carte-${variable}`)} className="ml-auto rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-semibold hover:border-primary disabled:opacity-50">
          {exportEnCours ? 'Export…' : 'Exporter la planche en JPG'}
        </button>
      </div>
        {formatExport.selecteur}
      <TexteSurCarte cible={planche} donnees={donneesTexte} />
      {formatExport.apercu(
<div ref={planche} className="rounded-xl bg-[#0b2a4a] p-3">
        <div className="mb-3 flex items-center justify-center gap-4">
          {logo?.fichier ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo.fichier} alt="" style={{ height: 72, background: logo.fondBlanc === false ? 'transparent' : '#fff', borderRadius: 8 }} />
          ) : null}
          <p className="text-center font-bold text-white">
            {variable === 't' ? 'ÉCART DE TEMPÉRATURE À LA NORMALE' : 'ÉCART DE PLUIE À LA NORMALE'} — FRANCE, {pas === 'hebdo' ? '8 PROCHAINES SEMAINES' : `${nMois} PROCHAINS MOIS`}
            <span className="block text-xs font-normal opacity-80">Modèle {m.nom}, {m.run} · www.alertes-meteo.com</span>
          </p>
        </div>
        <div className={`grid gap-3 sm:grid-cols-2 ${parLigne === 3 ? 'lg:grid-cols-3' : parLigne === 4 ? 'lg:grid-cols-4' : parLigne === 5 ? 'lg:grid-cols-5' : ''}`}>
          {echeances.map((e) => (
            <Carte key={e.cle} e={e} variable={variable} traces={traces} clip={`clip-fr-${id}-${e.cle}`} surTerre={surTerre} chiffres={chiffres} taille={taille} />
          ))}
        </div>
        <LegendeClasses variable={variable} />
      </div>
)}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold">Tableau France : {pas === 'hebdo' ? '8 semaines' : `${nMois} mois`}</h3>
        <button type="button" disabled={exportEnCours} onClick={() => exporter(tableau.current, 'tableau')} className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-semibold hover:border-primary disabled:opacity-50">
          {exportEnCours ? 'Export…' : 'Exporter le tableau en JPG'}
        </button>
      </div>
      <TexteSurCarte cible={tableau} donnees={donneesTexte} />
      {formatExport.apercu(
<div ref={tableau} className="overflow-x-auto rounded-xl bg-white p-3 text-zinc-900">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-[#0b2a4a] text-white">
              <th className="px-2 py-1.5 text-left">{pas === 'hebdo' ? 'Semaine' : 'Mois'}</th>
              <th className="px-2 py-1.5">Température</th>
              <th className="px-2 py-1.5">Pluie</th>
              {avecSimulations ? <th className="px-2 py-1.5">Simulations plus chaudes que la normale</th> : null}
            </tr>
          </thead>
          <tbody>
            {echeances.map((e) => (
              <tr key={e.cle} className="border-b border-zinc-200">
                <td className="px-2 py-1.5">
                  <b>{e.titre}</b> <span className="text-xs text-zinc-500">{e.sousTitre ?? ''}</span>
                </td>
                <td className="px-2 py-1.5 text-center font-semibold tabular-nums" style={{ background: couleur(e.t2m, 't') }}>
                  {fmtT(e.t2m)}
                </td>
                <td className="px-2 py-1.5 text-center font-semibold tabular-nums" style={{ background: couleur(e.pluiePct, 'pluie') }}>
                  {fmtP(e.pluiePct)}
                </td>
                {avecSimulations ? <td className="px-2 py-1.5 text-center tabular-nums">{e.simulations ? `${e.simulations.chaudes} sur ${e.simulations.total}` : '–'}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-zinc-500">Écarts moyens sur la France métropolitaine, modèle {m.nom}, {m.run} · www.alertes-meteo.com</p>
      </div>
)}
      <p className="text-xs text-muted">
        Écart à la normale du modèle {m.nom} ({m.detail}), à lire comme une tendance et non comme une prévision jour par jour. Pour l&apos;Occitanie, le détail par semaine et le tableau :{' '}
        <a href="/outils/previsions-saisonnieres/" className="underline">
          prévisions saisonnières
        </a>
        .
      </p>
    </div>
  );
}
