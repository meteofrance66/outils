'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { HAUTEUR_ANIM, LARGEUR_ANIM, dessiner, vueAnimation, type Contour2D } from '@/lib/carte-meteo/animation-meteo';
import type { SeriesAnimation } from '@/lib/carte-meteo/sources';
import { unirBoites } from '@/lib/carte-meteo/projection-france';
import { BOITE_FRANCE, FICHIERS_CONTOURS, useContours } from './CarteMeteo';

/** Ariège, Haute-Garonne, Hautes-Pyrénées, Pyrénées-Atlantiques, Pyrénées-Orientales. */
const DEPS_PYRENEES = new Set(['09', '31', '64', '65', '66']);
const MODELES = [
  { id: 'arome', libelle: 'AROME', jours: 2 },
  { id: 'arpege', libelle: 'ARPEGE', jours: 4 },
  { id: 'cep', libelle: 'CEP', jours: 5 },
  { id: 'gfs', libelle: 'GFS', jours: 5 },
] as const;
const VITESSES = [
  { id: 3, libelle: 'Lente (3 images/s)' },
  { id: 5, libelle: 'Normale (5 images/s)' },
  { id: 8, libelle: 'Rapide (8 images/s)' },
] as const;
const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));
const telecharger = (url: string, nom: string) => {
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  lien.click();
};

/**
 * Vidéo des chutes de neige sur les Pyrénées : la neige fraîche prévue s'accumule heure après heure (cm depuis le début),
 * commune par commune (vallées et montagne), sur 1 à 5 jours. Lecture à l'écran, export en vidéo (MP4, sinon WebM) et en GIF.
 */
export default function AnimationNeigePyrenees({ aujourdhui }: { aujourdhui: string }) {
  const [modele, setModele] = useState<(typeof MODELES)[number]['id']>('cep');
  const [jours, setJours] = useState(3);
  const [vitesse, setVitesse] = useState<number>(5);
  const [source, setSource] = useState<{ cle: string; donnees: SeriesAnimation | null } | null>(null);
  const [i, setI] = useState(0);
  const [lecture, setLecture] = useState(true);
  const [etat, setEtat] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const contoursBruts = useContours(FICHIERS_CONTOURS.departements);
  const contours = useMemo<Contour2D[]>(() => contoursBruts.map((c) => ({ code: c.code, chemin: new Path2D(c.d) })), [contoursBruts]);
  const vue = useMemo(() => {
    const boite = unirBoites(contoursBruts.filter((c) => DEPS_PYRENEES.has(c.code)).map((c) => c.boite)) ?? BOITE_FRANCE;
    return vueAnimation(boite, 0.06);
  }, [contoursBruts]);

  useEffect(() => {
    if (source?.cle === modele) return;
    const controleur = new AbortController();
    setErreur(null);
    fetch(`/api/carte-meteo/animation/?modele=${modele}&zone=pyrenees`, { signal: controleur.signal })
      .then((r) => (r.ok ? (r.json() as Promise<SeriesAnimation>) : Promise.reject(new Error('Prévisions de neige indisponibles pour le moment.'))))
      .then((d) => setSource({ cle: modele, donnees: d }))
      .catch((e: Error) => {
        if (e.name === 'AbortError') return;
        setErreur(e.message);
        setSource({ cle: modele, donnees: null });
      });
    return () => controleur.abort();
  }, [modele, source?.cle]);
  const brut = source?.cle === modele ? source.donnees : null;

  const debut = Date.parse(`${aujourdhui}T00:00:00Z`) - 2 * 3600_000;
  const donnees = useMemo<SeriesAnimation | null>(() => {
    if (!brut) return null;
    const indices = brut.t.map((t, k) => ({ t: Date.parse(t), k })).filter(({ t }) => t <= debut + jours * 86_400_000).map(({ k }) => k);
    return {
      ...brut,
      t: indices.map((k) => brut.t[k]),
      departements: brut.departements.map((d) => ({
        ...d,
        pluie: indices.map((k) => d.pluie[k]),
        rafale: indices.map((k) => d.rafale[k]),
        direction: indices.map((k) => d.direction[k]),
        temp: d.temp ? indices.map((k) => d.temp![k]) : undefined,
        neige: d.neige ? indices.map((k) => d.neige![k]) : undefined,
      })),
    };
  }, [brut, debut, jours]);
  const n = donnees?.t.length ?? 0;
  const libelle = MODELES.find((m) => m.id === modele)!.libelle;
  const joursMax = brut ? Math.min(5, Math.floor((Date.parse(brut.t[brut.t.length - 1]) - debut) / 86_400_000 + 0.5)) : 5;

  useEffect(() => setI(0), [jours, modele]);
  useEffect(() => {
    if (!lecture || n === 0) return;
    const m = setInterval(() => setI((x) => (x + 1) % n), 1000 / vitesse);
    return () => clearInterval(m);
  }, [lecture, n, vitesse]);

  const image = (ctx: CanvasRenderingContext2D, echelle: number, k: number) =>
    dessiner({ ctx, echelle, contours, vue, donnees: donnees!, i: k, n, mode: 'neige', modele: libelle, codes: DEPS_PYRENEES, nomZone: 'PYRÉNÉES', villes: true });

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || contours.length === 0 || !donnees || n === 0) return;
    const ctx = c.getContext('2d');
    if (ctx) image(ctx, 1, Math.min(i, n - 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, contours, vue, donnees, n, libelle]);

  const canvasHorsEcran = (echelle: number) => {
    const c = document.createElement('canvas');
    c.width = Math.round(LARGEUR_ANIM * echelle);
    c.height = Math.round(HAUTEUR_ANIM * echelle);
    return c;
  };
  const nomFichier = (ext: string) => `neige-pyrenees-${jours}-jours-${aujourdhui}-${modele}.${ext}`;

  async function exporterGif() {
    if (!donnees) return;
    setErreur(null);
    setLecture(false);
    try {
      const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
      const echelle = 0.75;
      const c = canvasHorsEcran(echelle);
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      const gif = GIFEncoder();
      for (let k = 0; k < n; k++) {
        setEtat(`GIF : image ${k + 1} sur ${n}…`);
        image(ctx, echelle, k);
        const { data } = ctx.getImageData(0, 0, c.width, c.height);
        const palette = quantize(data, 256);
        gif.writeFrame(applyPalette(data, palette), c.width, c.height, { palette, delay: Math.round(1000 / vitesse) + (k === n - 1 ? 1200 : 0) });
        await attendre(0);
      }
      gif.finish();
      const url = URL.createObjectURL(new Blob([gif.bytes() as BlobPart], { type: 'image/gif' }));
      telecharger(url, nomFichier('gif'));
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      console.error('Export GIF', e);
      setErreur("L'export du GIF a échoué.");
    } finally {
      setEtat(null);
    }
  }

  async function exporterVideo() {
    if (!donnees) return;
    setErreur(null);
    setLecture(false);
    try {
      const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
      const type = types.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t));
      if (!type) throw new Error("Ce navigateur n'enregistre pas de vidéo.");
      const c = canvasHorsEcran(1);
      const ctx = c.getContext('2d')!;
      image(ctx, 1, 0);
      const enregistreur = new MediaRecorder(c.captureStream(vitesse), { mimeType: type, videoBitsPerSecond: 6_000_000 });
      const morceaux: Blob[] = [];
      enregistreur.ondataavailable = (e) => e.data.size && morceaux.push(e.data);
      const fini = new Promise<void>((r) => (enregistreur.onstop = () => r()));
      enregistreur.start();
      for (let k = 0; k < n; k++) {
        setEtat(`Vidéo : image ${k + 1} sur ${n}…`);
        image(ctx, 1, k);
        await attendre(1000 / vitesse + (k === n - 1 ? 1200 : 0));
      }
      enregistreur.stop();
      await fini;
      const url = URL.createObjectURL(new Blob(morceaux, { type: type.split(';')[0] }));
      telecharger(url, nomFichier(type.startsWith('video/mp4') ? 'mp4' : 'webm'));
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      console.error('Export vidéo', e);
      setErreur((e as Error).message || "L'export de la vidéo a échoué.");
    } finally {
      setEtat(null);
    }
  }

  const pret = !!donnees && contours.length > 0;
  return (
    <div>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 rounded-xl border border-border bg-surface p-4">
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Modèle</legend>
          <div className="flex flex-wrap gap-2">
            {MODELES.map((m) => (
              <button key={m.id} type="button" aria-pressed={m.id === modele} onClick={() => setModele(m.id)} className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${m.id === modele ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`}>
                {m.libelle}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Durée</legend>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5].map((j) => (
              <button key={j} type="button" aria-pressed={j === jours} disabled={j > joursMax} onClick={() => setJours(j)} className={`rounded-full border px-4 py-1.5 text-sm font-semibold disabled:opacity-40 ${j === jours ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`}>
                {j} jour{j > 1 ? 's' : ''}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Vitesse</span>
          <select value={vitesse} onChange={(e) => setVitesse(Number(e.target.value))} className={selectBarre}>
            {VITESSES.map((v) => <option key={v.id} value={v.id}>{v.libelle}</option>)}
          </select>
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setLecture((l) => !l)} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold">
          {lecture ? '⏸ Pause' : '▶ Lecture'}
        </button>
        <input type="range" min={0} max={Math.max(0, n - 1)} value={Math.min(i, Math.max(0, n - 1))} onChange={(e) => { setLecture(false); setI(Number(e.target.value)); }} className="min-w-48 flex-1" aria-label="Image de la vidéo" />
        <button type="button" onClick={exporterVideo} disabled={!!etat || !pret} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          Exporter en vidéo (MP4)
        </button>
        <button type="button" onClick={exporterGif} disabled={!!etat || !pret} className="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary disabled:opacity-50">
          Exporter en GIF
        </button>
        {etat && <span className="text-sm text-muted">{etat}</span>}
      </div>
      {erreur && <p role="alert" className="mt-3 text-sm text-danger">{erreur}</p>}
      {!donnees && !erreur && <p className="mt-3 text-sm text-muted">Chargement des prévisions de neige…</p>}

      <canvas ref={canvasRef} width={LARGEUR_ANIM} height={HAUTEUR_ANIM} className="mt-4 h-auto w-full max-w-5xl rounded-xl border border-border" aria-label="Vidéo des chutes de neige sur les Pyrénées" />
      <p className="mt-2 text-xs text-muted">
        {n} images ({donnees?.pasHeures === 1 ? 'toutes les heures' : `toutes les ${donnees?.pasHeures ?? 3} heures`}) : la neige fraîche prévue (≈ 1 cm par mm d&apos;eau) s&apos;accumule depuis minuit, commune par commune.
        La vidéo est en MP4, ou en WebM sur les navigateurs qui n&apos;enregistrent pas le MP4.
      </p>
    </div>
  );
}
