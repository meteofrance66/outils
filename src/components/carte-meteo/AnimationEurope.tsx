'use client';

import { clicPause } from '@/lib/clic-pause';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toCanvas } from 'html-to-image';
import { CADRE_FRANCE, type Cadre, type GrilleEurope, type ModeleEurope } from '@/lib/carte-meteo/isobares';
import { CarteEurope, NOM_MODELE, heureParis, parametresGrille, type StyleEurope } from './CartesEurope';
import { libelleJour } from './CarteMeteo';

interface Echeance {
  h: number;
  valide: string;
  jet?: boolean;
}

/** Pas entre deux images, et durée couverte (jours). */
const PAS = [3, 6, 12] as const;
const DUREES = [2, 3, 5, 7, 10, 15] as const;
const VITESSES = [1, 2, 3, 4] as const;
/** Demandes de grilles en parallèle (le serveur les extrait des fichiers du modèle). */
const PARALLELE = 4;

const dateParis = (iso: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date(iso));
const attendre = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const deuxImages = () => new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())));

function telecharger(blob: Blob, nom: string) {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  lien.style.display = 'none';
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/**
 * Animation des cartes Europe : les échéances du modèle défilent (isobares, pluie ou pression, fronts), de maintenant à
 * quelques jours. Lecture, pause, curseur, et export en vidéo (MP4 si le navigateur sait l'enregistrer, sinon WebM) ou en GIF :
 * chaque image est la carte elle-même, capturée telle qu'affichée.
 */
export default function AnimationEurope({
  modele,
  cadre,
  run,
  liste,
  fond,
  logoId,
  style,
  fleches,
  avecFronts,
  sansPluie = false,
}: {
  modele: ModeleEurope;
  cadre: Cadre;
  run: string;
  liste: Echeance[];
  fond: { terres: string; frontieres: string } | null;
  logoId: string;
  style: StyleEurope;
  fleches: boolean;
  avecFronts: boolean;
  sansPluie?: boolean;
}) {
  const [pas, setPas] = useState<(typeof PAS)[number]>(6);
  const [duree, setDuree] = useState<(typeof DUREES)[number]>(5);
  const [vitesse, setVitesse] = useState<(typeof VITESSES)[number]>(2);
  const [k, setK] = useState(0);
  const [lecture, setLecture] = useState(false);
  const [etat, setEtat] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [grilles, setGrilles] = useState<Map<string, GrilleEurope>>(() => new Map());
  const rendu = useRef<HTMLDivElement | null>(null);

  // Images : de l'échéance en cours (ou la dernière passée) à la durée choisie, au pas choisi (heures rondes en UTC).
  const images = useMemo(() => {
    const maintenant = Date.now();
    const debut = liste.reduce((m, e) => (Date.parse(e.valide) <= maintenant ? e : m), liste[0]);
    if (!debut) return [];
    const t0 = Date.parse(debut.valide);
    return liste.filter((e) => {
      const t = Date.parse(e.valide);
      return t >= t0 && t <= t0 + duree * 86_400_000 && new Date(t).getUTCHours() % pas === 0 && (style !== 'jet' || e.jet);
    });
  }, [liste, pas, duree, style]);
  const n = images.length;
  const cle = (h: number) => `${modele}|${run}|${h}|${style}|${avecFronts ? 'f' : ''}`;
  const chargees = images.filter((e) => grilles.has(cle(e.h))).length;

  useEffect(() => setK((x) => Math.min(x, Math.max(0, n - 1))), [n]);

  // Chargement des grilles de toutes les images (quelques-unes à la fois), gardées pour revenir en arrière sans attendre.
  useEffect(() => {
    const manquantes = images.filter((e) => !grilles.has(cle(e.h)));
    if (!manquantes.length) return;
    const controleur = new AbortController();
    let i = 0;
    const suivante = async (): Promise<void> => {
      const e = manquantes[i++];
      if (!e || controleur.signal.aborted) return;
      try {
        const r = await fetch(`/api/carte-meteo/europe/?modele=${modele}&h=${e.h}${parametresGrille(style, avecFronts, cadre === CADRE_FRANCE)}`, { signal: controleur.signal });
        const json = (await r.json().catch(() => null)) as (GrilleEurope & { erreur?: string }) | null;
        if (!r.ok || !json?.p) throw new Error(json?.erreur ?? 'Grille indisponible.');
        setGrilles((m) => new Map(m).set(cle(e.h), json));
      } catch (err) {
        if ((err as Error).name !== 'AbortError') setErreur((err as Error).message);
      }
      return suivante();
    };
    void Promise.all(Array.from({ length: PARALLELE }, suivante));
    return () => controleur.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images, modele, run, style, avecFronts]);

  // Lecture : une image toutes les 1 / vitesse secondes, une pause plus longue sur la dernière, puis on recommence.
  useEffect(() => {
    if (!lecture || n < 2) return;
    const minuteur = setTimeout(() => setK((x) => (x + 1) % n), 1000 / vitesse + (k === n - 1 ? 1200 : 0));
    return () => clearTimeout(minuteur);
  }, [lecture, k, n, vitesse]);

  const image = images[k];
  const grille = image ? grilles.get(cle(image.h)) ?? null : null;
  const pret = n > 0 && chargees === n && !!fond;

  /** Capture de chaque image (carte entière, 1,5 × : 1920 × 1080), dans l'ordre. */
  async function capturer(): Promise<HTMLCanvasElement[]> {
    const toiles: HTMLCanvasElement[] = [];
    document.documentElement.classList.add('cmap-export-en-cours');
    try {
      for (let q = 0; q < n; q++) {
        setEtat(`Préparation : image ${q + 1} sur ${n}…`);
        setK(q);
        await deuxImages();
        // Le fond clair colore les terres par une image calculée après le rendu : on lui laisse le temps d'arriver.
        await attendre(style === 'clair' ? 250 : 60);
        const noeud = rendu.current;
        if (!noeud) throw new Error('Carte introuvable');
        toiles.push(
          await toCanvas(noeud, {
            pixelRatio: 1.5,
            width: cadre.largeur,
            height: cadre.hauteur,
            backgroundColor: '#0b2a4a',
            filter: (x) => !(x instanceof Element && x.classList.contains('cmap-sans-export')),
            style: { transform: 'none', transformOrigin: 'top left' },
          })
        );
      }
    } finally {
      document.documentElement.classList.remove('cmap-export-en-cours');
    }
    return toiles;
  }

  const nomFichier = (ext: string) => `animation-${style === 'jet' ? 'jet-stream' : 'fronts'}-europe-${modele}-${image ? image.valide.slice(0, 13).replace('T', '-') : ''}h-${duree}j.${ext}`;

  async function exporterVideo() {
    setErreur(null);
    setLecture(false);
    try {
      const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
      const type = types.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t));
      if (!type) throw new Error("Ce navigateur n'enregistre pas de vidéo : essayez le GIF.");
      const toiles = await capturer();
      const c = document.createElement('canvas');
      c.width = toiles[0].width;
      c.height = toiles[0].height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(toiles[0], 0, 0);
      const flux = c.captureStream(30);
      const enregistreur = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: 8_000_000 });
      const morceaux: Blob[] = [];
      enregistreur.ondataavailable = (e) => e.data.size && morceaux.push(e.data);
      const fini = new Promise<void>((ok) => (enregistreur.onstop = () => ok()));
      enregistreur.start();
      for (let q = 0; q < toiles.length; q++) {
        setEtat(`Vidéo : image ${q + 1} sur ${toiles.length}…`);
        ctx.drawImage(toiles[q], 0, 0);
        await attendre(1000 / vitesse + (q === toiles.length - 1 ? 1500 : 0));
      }
      enregistreur.stop();
      await fini;
      telecharger(new Blob(morceaux, { type: type.split(';')[0] }), nomFichier(type.startsWith('video/mp4') ? 'mp4' : 'webm'));
    } catch (e) {
      console.error('Export vidéo', e);
      setErreur((e as Error).message || "L'export de la vidéo a échoué.");
    } finally {
      setEtat(null);
    }
  }

  async function exporterGif() {
    setErreur(null);
    setLecture(false);
    try {
      const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
      const toiles = await capturer();
      // GIF : 960 × 540, plus léger.
      const c = document.createElement('canvas');
      c.width = cadre.largeur * 0.75;
      c.height = cadre.hauteur * 0.75;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      const gif = GIFEncoder();
      for (let q = 0; q < toiles.length; q++) {
        setEtat(`GIF : image ${q + 1} sur ${toiles.length}…`);
        ctx.drawImage(toiles[q], 0, 0, c.width, c.height);
        const { data } = ctx.getImageData(0, 0, c.width, c.height);
        const palette = quantize(data, 256);
        gif.writeFrame(applyPalette(data, palette), c.width, c.height, { palette, delay: Math.round(1000 / vitesse) + (q === toiles.length - 1 ? 1500 : 0) });
        await attendre(0);
      }
      gif.finish();
      telecharger(new Blob([gif.bytes() as BlobPart], { type: 'image/gif' }), nomFichier('gif'));
    } catch (e) {
      console.error('Export GIF', e);
      setErreur("L'export du GIF a échoué.");
    } finally {
      setEtat(null);
    }
  }

  const bouton = (actif: boolean) => `rounded-full border px-3 py-1 text-sm font-semibold ${actif ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`;
  const occupe = etat != null;

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 rounded-xl border border-border bg-surface p-4">
        <fieldset disabled={occupe}>
          <legend className="mb-1 text-sm font-medium">Durée</legend>
          <div className="flex flex-wrap gap-2">
            {DUREES.map((d) => (
              <button key={d} type="button" aria-pressed={d === duree} onClick={() => setDuree(d)} className={bouton(d === duree)}>
                {d} jours
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset disabled={occupe}>
          <legend className="mb-1 text-sm font-medium">Une image toutes les</legend>
          <div className="flex flex-wrap gap-2">
            {PAS.map((p) => (
              <button key={p} type="button" aria-pressed={p === pas} onClick={() => setPas(p)} className={bouton(p === pas)}>
                {p} h
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset disabled={occupe}>
          <legend className="mb-1 text-sm font-medium">Vitesse</legend>
          <div className="flex flex-wrap gap-2">
            {VITESSES.map((v) => (
              <button key={v} type="button" aria-pressed={v === vitesse} onClick={() => setVitesse(v)} className={bouton(v === vitesse)}>
                {v} img/s
              </button>
            ))}
          </div>
        </fieldset>
        <p className="text-sm text-muted">
          {n} images{pas === 3 ? ' (au-delà de +120 h, le modèle ne donne plus qu’une échéance toutes les 6 h)' : ''}
          {chargees < n ? ` · chargement des cartes : ${chargees} / ${n}` : ''}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setLecture((x) => !x)} disabled={!pret || occupe} className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold disabled:opacity-60">
          {lecture ? '⏸ Pause' : '▶ Lecture'}
        </button>
        <input
          type="range"
          min={0}
          max={Math.max(0, n - 1)}
          value={k}
          onChange={(e) => {
            setLecture(false);
            setK(Number(e.target.value));
          }}
          disabled={occupe || n < 2}
          aria-label="Échéance"
          className="w-64 max-w-full"
        />
        <span className="text-sm text-muted">{image ? `${libelleJour(dateParis(image.valide))} · ${heureParis(image.valide)} (+${image.h} h)` : ''}</span>
        <button type="button" onClick={exporterVideo} disabled={!pret || occupe} className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60">
          🎬 Vidéo (MP4)
        </button>
        <button type="button" onClick={exporterGif} disabled={!pret || occupe} className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold disabled:opacity-60">
          GIF
        </button>
        {etat && <span className="text-sm" role="status">{etat}</span>}
      </div>
      {erreur && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {erreur}
        </p>
      )}

      <div className="mt-4" {...clicPause(lecture, () => setLecture((v) => !v), pret && !occupe)}>
        {image ? (
          <CarteEurope
            immediat
            sansEntete
            grilleFournie={grille}
            refRendu={(noeud) => (rendu.current = noeud)}
            modele={modele}
            cadre={cadre}
            echeance={image}
            titre={libelleJour(dateParis(image.valide))}
            libelleJour={`+${image.h} h`}
            fond={fond}
            logoId={logoId}
            style={style}
            fleches={fleches}
            avecFronts={avecFronts}
            sansPluie={sansPluie}
          />
        ) : (
          <p className="text-sm text-muted">Pas d’échéance {NOM_MODELE[modele]} à animer dans le dernier passage.</p>
        )}
      </div>
    </div>
  );
}
