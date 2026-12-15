'use client';

import { useEffect, useRef, useState } from 'react';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import type { PointRetenu } from '@/lib/carte-meteo/dossier-cartes';
import type { CarteTexte } from '@/lib/carte-meteo/texte-ia';
import { useFormatExport } from './FormatExport';

interface Props {
  /** Données de la planche : les corrections s'effacent quand la date, la période, la zone ou les modèles changent. */
  cle: string;
  points: PointRetenu[];
  sousTitre: string;
  source: string;
  logoId: string;
  nomFichier: string;
  donneesIA: () => CarteTexte | null;
}

/** Planche « Ce qu'il faut retenir » : un paragraphe par carte du dossier, ou un texte suivi rédigé par l'IA. Tout se corrige avant l'export. */
export default function PlancheRetenir({ cle, points, sousTitre, source, logoId, nomFichier, donneesIA }: Props) {
  const colonneRef = useRef<HTMLDivElement>(null);
  const plancheRef = useRef<HTMLDivElement>(null);
  const corpsRef = useRef<HTMLDivElement>(null);
  const [largeurColonne, setLargeurColonne] = useState(1280);
  const [corrections, setCorrections] = useState<{ cle: string; textes: Record<string, string> }>({ cle: '', textes: {} });
  const [titre, setTitre] = useState('Ce qu’il faut retenir');
  const [suivi, setSuivi] = useState<{ cle: string; texte: string } | null>(null);
  const [vue, setVue] = useState<'points' | 'suivi'>('points');
  const [enCours, setEnCours] = useState(false);
  const [enExport, setEnExport] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [copie, setCopie] = useState(false);
  const formatExport = useFormatExport('origine');
  const L = formatExport.cadre?.largeur ?? 1280;
  const H = formatExport.cadre?.hauteur ?? 720;
  const large = L > 1000;
  const facteur = Math.min(1, largeurColonne / L);

  useEffect(() => {
    const c = colonneRef.current;
    if (!c) return;
    const o = new ResizeObserver(() => setLargeurColonne(c.clientWidth));
    o.observe(c);
    return () => o.disconnect();
  }, []);

  const textes = corrections.cle === cle ? corrections.textes : {};
  const affiches = points.map((p) => ({ ...p, texte: textes[p.id] ?? p.texte })).filter((p) => p.texte.trim());
  const suiviActuel = suivi?.cle === cle ? suivi : null;
  const texteSuivi = suiviActuel?.texte ?? '';
  const enSuivi = vue === 'suivi' && !!suiviActuel;
  const texteComplet = enSuivi ? texteSuivi : affiches.map((p) => `${p.titre} : ${p.texte}`).join('\n\n');

  // Taille du texte : la plus grande qui tient dans la planche (écrite directement sur l'élément, React n'y touche pas).
  useEffect(() => {
    const el = corpsRef.current;
    if (!el) return;
    let t = 30;
    el.style.fontSize = `${t}px`;
    while (t > 12 && el.scrollHeight > el.clientHeight) {
      t -= 0.5;
      el.style.fontSize = `${t}px`;
    }
  }, [texteComplet, titre, sousTitre, L, H]);

  async function rediger() {
    const carte = donneesIA();
    if (!carte) {
      setErreur('Pas encore de données à résumer.');
      return;
    }
    setEnCours(true);
    setErreur(null);
    try {
      const r = await fetch('/api/carte-meteo/texte/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format: 'court', carte }),
      });
      const json = (await r.json().catch(() => null)) as { texte?: string; erreur?: string } | null;
      if (!r.ok || !json?.texte) throw new Error(json?.erreur ?? 'Service IA momentanément indisponible.');
      setSuivi({ cle, texte: json.texte });
      setVue('suivi');
    } catch (e) {
      setErreur(`${e instanceof Error ? e.message : 'Service IA momentanément indisponible.'} La version « un point par carte » reste utilisable.`);
    } finally {
      setEnCours(false);
    }
  }

  async function exporter() {
    if (!plancheRef.current) return;
    setEnExport(true);
    setErreur(null);
    try {
      await formatExport.exporter(plancheRef.current, nomFichier, L, H);
    } catch (e) {
      console.error('Export de la planche', e);
      setErreur("L'export a échoué. Réessayez dans un instant.");
    } finally {
      setEnExport(false);
    }
  }

  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);
  const bouton = 'rounded-lg border px-3 py-1.5 text-sm font-medium disabled:opacity-60';
  const neutre = `${bouton} border-border`;
  const actif = `${bouton} border-primary bg-primary text-white`;
  const champ = 'mt-1 w-full rounded-lg border border-border bg-bg p-2 text-sm';

  return (
    <div ref={colonneRef} className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-end gap-2">
        <button type="button" onClick={() => setVue('points')} aria-pressed={!enSuivi} className={enSuivi ? neutre : actif}>
          Un point par carte
        </button>
        <button type="button" onClick={() => (suiviActuel ? setVue('suivi') : void rediger())} aria-pressed={enSuivi} disabled={enCours || points.length === 0} className={enSuivi ? actif : neutre}>
          {enCours ? 'Rédaction…' : '✨ Texte suivi (IA)'}
        </button>
        {enSuivi && (
          <button type="button" onClick={() => void rediger()} disabled={enCours} className={neutre}>
            Réécrire
          </button>
        )}
        <button
          type="button"
          className={neutre}
          onClick={() =>
            void navigator.clipboard?.writeText(texteComplet).then(() => {
              setCopie(true);
              setTimeout(() => setCopie(false), 2000);
            })
          }
        >
          {copie ? 'Copié' : 'Copier le texte'}
        </button>
        <button type="button" onClick={exporter} disabled={enExport || points.length === 0} className={neutre}>
          {enExport ? 'Export…' : 'Exporter en JPG'}
        </button>
      </div>
      {formatExport.selecteur}
      {erreur && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {erreur}
        </p>
      )}
      <div style={{ height: H * facteur, width: L * facteur, margin: '0 auto' }}>
        <div ref={plancheRef} className="cmap-rendu" data-dossier="retenir" style={{ width: L, height: H, transform: `scale(${facteur})`, color: '#ffffff', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, background: '#e00020', padding: large ? '12px 30px' : '16px 24px' }}>
            <div>
              <div style={{ fontFamily: "Impact, 'Arial Narrow', sans-serif", fontSize: large ? 46 : 38, lineHeight: 1.08, textTransform: 'uppercase' }}>{titre}</div>
              <div style={{ fontSize: large ? 21 : 18, fontWeight: 700, lineHeight: 1.2 }}>{sousTitre}</div>
            </div>
            {logo?.fichier && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo.fichier} alt="Logo" style={{ height: 80, maxWidth: large ? 240 : 170, objectFit: 'contain', borderRadius: 6, flex: 'none', ...(logo.fondBlanc === false ? {} : { background: '#ffffff', padding: 5 }) }} />
            )}
          </div>
          <div ref={corpsRef} style={{ flex: 1, minHeight: 0, overflow: 'hidden', padding: large ? '18px 30px' : '18px 24px', lineHeight: 1.32, display: 'flex', flexDirection: 'column', justifyContent: 'safe center', gap: '0.6em' }}>
            {enSuivi ? (
              <div style={{ whiteSpace: 'pre-line', flex: 'none' }}>{texteSuivi}</div>
            ) : (
              affiches.map((p) => (
                <div key={p.id} style={{ display: 'flex', gap: '0.6em', flex: 'none' }}>
                  <span style={{ fontSize: '1.35em', lineHeight: 1.1, flex: 'none' }}>{p.icone}</span>
                  <div>
                    <strong style={{ color: '#ffd21a' }}>{p.titre}</strong>
                    <div>{p.texte}</div>
                  </div>
                </div>
              ))
            )}
            {points.length === 0 && <p>Chargement des cartes…</p>}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '8px 24px', background: '#071d35', fontSize: 14 }}>
            <span>{source}</span>
            <strong>www.alertes-meteo.com</strong>
          </div>
        </div>
      </div>
      <details className="mt-3 rounded-xl border border-border bg-surface p-3" open>
        <summary className="cursor-pointer text-sm font-semibold">✏️ Corriger le texte avant l’export</summary>
        <label className="mt-2 block text-sm font-medium">
          Titre
          <input value={titre} maxLength={60} onChange={(e) => setTitre(e.target.value)} className={champ} />
        </label>
        {enSuivi ? (
          <label className="mt-2 block text-sm font-medium">
            Texte
            <textarea rows={7} value={texteSuivi} onChange={(e) => setSuivi({ cle, texte: e.target.value })} className={champ} />
          </label>
        ) : (
          <div className="mt-2 grid gap-3 lg:grid-cols-2">
            {points.map((p) => (
              <label key={p.id} className="block text-sm font-medium">
                {p.icone} {p.titre} <span className="font-normal text-muted">(vide : retiré de la planche)</span>
                <textarea rows={4} value={textes[p.id] ?? p.texte} onChange={(e) => setCorrections({ cle, textes: { ...textes, [p.id]: e.target.value } })} className={champ} />
              </label>
            ))}
          </div>
        )}
        {Object.keys(textes).length > 0 && !enSuivi && (
          <button type="button" onClick={() => setCorrections({ cle, textes: {} })} className={`${neutre} mt-2`}>
            Revenir au texte d’origine
          </button>
        )}
      </details>
    </div>
  );
}
