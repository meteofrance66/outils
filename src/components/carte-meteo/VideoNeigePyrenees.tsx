'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo } from 'mediabunny';
import { HABILLAGES, MISES, type IdFormat, type IdHabillage } from '@/lib/carte-meteo/affiche-style';
import { tailleExport } from '@/lib/carte-meteo/formats-export';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { typographieFr } from '@/lib/carte-meteo/affiche-textes';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import type { PointsNeige } from '@/lib/carte-meteo/sources';
import {
  POLICE_NEIGE,
  calculerChamp,
  chargerRelief,
  creerFlocons,
  dessinerDessus,
  dessinerFond,
  dessinerImage,
  dureesVideo,
  geometrie,
  ombrageFond,
  placer,
  textesAuto,
  type Relief,
  type Scene,
} from '@/lib/carte-meteo/video-neige';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { useTerres } from './FondStyle';

const DEPS = ['64', '65', '31', '09', '11', '66'];
const MODELES = [
  { id: 'arome', libelle: 'AROME', complet: 'AROME (Météo-France)', jours: 2 },
  { id: 'arpege', libelle: 'ARPEGE', complet: 'ARPEGE (Météo-France)', jours: 5 },
  { id: 'cep', libelle: 'CEP', complet: 'CEP (ECMWF)', jours: 7 },
  { id: 'gfs', libelle: 'GFS', complet: 'GFS (NOAA)', jours: 7 },
] as const;
const FORMATS: { id: IdFormat; libelle: string }[] = [
  { id: '4x5', libelle: '4:5 · Facebook / Instagram' },
  { id: '9x16', libelle: '9:16 · Stories / TikTok' },
  { id: '16x9', libelle: '16:9 · Presse en ligne, YouTube' },
];
const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
const champTexte = 'w-full rounded-lg border border-border bg-surface p-1.5 text-sm';
const bouton = (actif: boolean) => `rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${actif ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-bg hover:border-[#e00020]'}`;

/**
 * Vidéo des chutes de neige sur les Pyrénées, dans le style des affiches : la neige fraîche s'accumule heure après heure, suivant
 * le relief (vallées et sommets), avec le haut et le bas des stations de ski et des flocons là où il neige. Export en MP4 et en JPG.
 */
export default function VideoNeigePyrenees({ logoId = 'aucun' }: { logoId?: string }) {
  const [modele, setModele] = useState<(typeof MODELES)[number]['id']>('cep');
  const [jours, setJours] = useState(3);
  const [formatId, setFormatId] = useState<IdFormat>('4x5');
  const [habillageId, setHabillageId] = useState<IdHabillage>('journal');
  const [titreSaisi, setTitreSaisi] = useState<string | null>(null);
  const [sousSaisi, setSousSaisi] = useState<string | null>(null);
  const [donnees, setDonnees] = useState<{ modele: string; d: PointsNeige | null } | null>(null);
  const [reliefs, setReliefs] = useState<Relief[] | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [policePrete, setPolicePrete] = useState(false);
  const [lecture, setLecture] = useState(true);
  const [temps, setTemps] = useState(0);
  const [etat, setEtat] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const calqueRef = useRef<HTMLCanvasElement | null>(null);
  const tempsRef = useRef(0);

  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const hab = HABILLAGES[habillageId];
  const mise = MISES.find((m) => m.id === formatId)!;
  const infoModele = MODELES.find((m) => m.id === modele)!;

  useEffect(() => {
    Promise.all([chargerRelief('relief-pyrenees'), chargerRelief('relief-france')])
      .then(setReliefs)
      .catch(() => setErreur('Relief indisponible.'));
    document.fonts
      .load(`800 40px ${POLICE_NEIGE}`)
      .then(() => document.fonts.load(`500 20px ${POLICE_NEIGE}`))
      .catch(() => {})
      .finally(() => setPolicePrete(true));
  }, []);
  useEffect(() => {
    const preset = LOGOS_PRESETS.find((l) => l.id === logoId);
    if (!preset?.fichier) {
      setLogo(null);
      return;
    }
    const im = new Image();
    im.src = preset.fichier;
    im.decode().then(() => setLogo(im)).catch(() => setLogo(null));
  }, [logoId]);

  useEffect(() => {
    if (donnees?.modele === modele) return;
    const controleur = new AbortController();
    setErreur(null);
    fetch(`/api/carte-meteo/neige-massif/?massif=pyrenees&modele=${modele}&v=3`, { signal: controleur.signal })
      .then((r) => (r.ok ? (r.json() as Promise<PointsNeige>) : Promise.reject(new Error('Prévisions de neige indisponibles pour le moment.'))))
      .then((d) => setDonnees({ modele, d }))
      .catch((e: Error) => {
        if (e.name === 'AbortError') return;
        setErreur(e.message);
        setDonnees({ modele, d: null });
      });
    return () => controleur.abort();
  }, [modele, donnees?.modele]);
  const points = donnees?.modele === modele ? donnees.d : null;
  const joursMax = points ? Math.max(1, Math.min(infoModele.jours, Math.floor((Date.parse(points.t[points.t.length - 1]) - Date.parse(points.debut ?? points.t[0])) / 86_400_000 + 0.25))) : infoModele.jours;
  const joursRetenus = Math.min(jours, joursMax);

  // Calculs lourds, par étapes : géométrie et relief ombré (format), champ de neige (données), fond, textes.
  const largeurSortie = tailleExport(formatId).largeur;
  const g = useMemo(() => geometrie(mise, largeurSortie), [mise, largeurSortie]);
  const ombre = useMemo(() => (reliefs ? ombrageFond(g, reliefs) : null), [g, reliefs]);
  const contoursMassif = useMemo(() => contours.map((c) => ({ code: c.code, d: c.d, boite: c.boite })), [contours]);
  const champ = useMemo(
    () => (points && reliefs && ombre && contoursMassif.length ? calculerChamp(g, points, reliefs, contoursMassif, DEPS, joursRetenus, ombre) : null),
    [g, points, reliefs, ombre, contoursMassif, joursRetenus]
  );
  const fond = useMemo(() => (ombre && contoursMassif.length && terres.anneaux.length ? dessinerFond(g, hab, terres, contoursMassif, ombre) : null), [g, hab, terres, contoursMassif, ombre]);
  const auto = useMemo(() => (champ ? textesAuto(champ, infoModele.complet) : null), [champ, infoModele.complet]);
  const placement = useMemo(() => (champ ? placer(g, champ, formatId === '16x9' ? 9 : 8) : null), [g, champ, formatId]);
  const titre = typographieFr(titreSaisi ?? auto?.titre ?? '');
  const sousTitre = typographieFr(sousSaisi ?? auto?.sousTitre ?? '');
  const dessus = useMemo(
    () => (auto && placement && policePrete ? dessinerDessus(g, hab, terres, contoursMassif, placement, { titre, sousTitre, zone: 'Pyrénées', legende: auto.legende, source: auto.source }, logo) : null),
    [g, hab, terres, contoursMassif, placement, titre, sousTitre, auto, logo, policePrete]
  );
  const flocons = useMemo(() => (champ ? creerFlocons(champ, g.ratio) : []), [champ, g.ratio]);
  const scene: Scene | null = useMemo(
    () => (champ && fond && dessus && placement ? { g, hab, champ, fond, dessus, placement, flocons, jours: joursRetenus } : null),
    [g, hab, champ, fond, dessus, placement, flocons, joursRetenus]
  );
  const duree = dureesVideo(joursRetenus).total;

  // Lecture : une image par rafraîchissement de l'écran (à l'arrêt, l'image du moment choisi).
  useEffect(() => {
    if (!scene || !canvasRef.current) return;
    const c = canvasRef.current;
    if (c.width !== g.L) c.width = g.L;
    if (c.height !== g.H) c.height = g.H;
    const ctx = c.getContext('2d')!;
    calqueRef.current ??= document.createElement('canvas');
    let id = 0;
    let avant = performance.now();
    let dernierAffichage = 0;
    const boucle = (maintenant: number) => {
      if (lecture) {
        tempsRef.current = (tempsRef.current + (maintenant - avant) / 1000) % duree;
        if (maintenant - dernierAffichage > 200) {
          setTemps(tempsRef.current);
          dernierAffichage = maintenant;
        }
      }
      avant = maintenant;
      dessinerImage(ctx, scene, tempsRef.current, calqueRef.current!);
      if (lecture) id = requestAnimationFrame(boucle);
    };
    id = requestAnimationFrame(boucle);
    return () => cancelAnimationFrame(id);
  }, [scene, lecture, duree, g.L, g.H]);

  const nomFichier = (ext: string) => `neige-pyrenees-${points?.t[0]?.slice(0, 10) ?? ''}-${joursRetenus}-jours-${modele}-${formatId}.${ext}`;

  async function exporterMp4() {
    if (!scene) return;
    setLecture(false);
    setErreur(null);
    const fps = 30;
    const debit = 10_000_000;
    try {
      if (!(await canEncodeVideo('avc', { width: g.L, height: g.H, bitrate: debit }).catch(() => false))) {
        throw new Error('Ce navigateur ne sait pas créer de vidéo MP4 (encodage H.264). Essayez avec Chrome ou Edge à jour.');
      }
      const c = document.createElement('canvas');
      c.width = g.L;
      c.height = g.H;
      const ctx = c.getContext('2d')!;
      const calque = document.createElement('canvas');
      const out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
      const source = new CanvasSource(c, { codec: 'avc', bitrate: debit, keyFrameInterval: 2 });
      out.addVideoTrack(source, { frameRate: fps });
      await out.start();
      const nb = Math.round(duree * fps);
      for (let i = 0; i < nb; i++) {
        dessinerImage(ctx, scene, i / fps, calque);
        await source.add(i / fps, 1 / fps);
        if (i % 10 === 0) {
          setEtat(`Vidéo : ${Math.round((i / nb) * 100)} %`);
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      source.close();
      await out.finalize();
      telechargerBlob(new Blob([out.target.buffer!], { type: 'video/mp4' }), nomFichier('mp4'));
    } catch (e) {
      console.error('Vidéo de la neige', e);
      setErreur((e as Error).message || "La vidéo n'a pas pu être créée.");
    } finally {
      setEtat(null);
    }
  }

  function exporterJpg() {
    if (!scene) return;
    const c = document.createElement('canvas');
    c.width = g.L;
    c.height = g.H;
    // En lecture : l'image finale (tout le cumul de la période) ; à l'arrêt : l'image affichée.
    dessinerImage(c.getContext('2d')!, scene, lecture ? duree - 0.01 : tempsRef.current, document.createElement('canvas'));
    c.toBlob((b) => b && telechargerBlob(b, nomFichier('jpg')), 'image/jpeg', 0.92);
  }

  const pret = !!scene;
  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border border-border bg-surface p-3">
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Format</legend>
          <div className="flex flex-wrap gap-1.5">
            {FORMATS.map((f) => (
              <button key={f.id} type="button" aria-pressed={f.id === formatId} onClick={() => setFormatId(f.id)} className={bouton(f.id === formatId)}>
                {f.libelle}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Modèle</legend>
          <div className="flex flex-wrap gap-1.5">
            {MODELES.map((m) => (
              <button key={m.id} type="button" aria-pressed={m.id === modele} onClick={() => setModele(m.id)} className={bouton(m.id === modele)}>
                {m.libelle}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Durée</legend>
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 4, 5, 6, 7].map((j) => (
              <button key={j} type="button" aria-pressed={j === joursRetenus} disabled={j > joursMax} onClick={() => setJours(j)} className={`${bouton(j === joursRetenus)} disabled:opacity-40`}>
                {j} jour{j > 1 ? 's' : ''}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Couleurs</span>
          <select value={habillageId} onChange={(e) => setHabillageId(e.target.value as IdHabillage)} className={selectBarre}>
            <option value="journal">Journal : ivoire et gris (par défaut)</option>
            <option value="chaud">Chaleureux : sable et brun</option>
            <option value="marine">Bleu nuit</option>
          </select>
        </label>
        <div className="grid w-full gap-2 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Titre <span className="font-normal text-muted">(crochets : passage surligné)</span>
            <input value={titreSaisi ?? auto?.titre ?? ''} onChange={(e) => setTitreSaisi(e.target.value)} className={champTexte} />
          </label>
          <label className="text-sm font-medium">
            Sous-titre
            <input value={sousSaisi ?? auto?.sousTitre ?? ''} onChange={(e) => setSousSaisi(e.target.value)} className={champTexte} />
          </label>
        </div>
        {(titreSaisi != null || sousSaisi != null) && (
          <button
            type="button"
            onClick={() => {
              setTitreSaisi(null);
              setSousSaisi(null);
            }}
            className="text-sm text-muted underline"
          >
            Revenir aux textes proposés
          </button>
        )}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setLecture((l) => !l)} disabled={!pret} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold">
          {lecture ? '⏸ Pause' : '▶ Lecture'}
        </button>
        <input
          type="range"
          min={0}
          max={duree}
          step={0.05}
          value={Math.min(temps, duree)}
          onChange={(e) => {
            setLecture(false);
            tempsRef.current = Number(e.target.value);
            setTemps(tempsRef.current);
            if (scene && canvasRef.current) dessinerImage(canvasRef.current.getContext('2d')!, scene, tempsRef.current, (calqueRef.current ??= document.createElement('canvas')));
          }}
          className="min-w-48 flex-1"
          aria-label="Moment de la vidéo"
        />
        <button type="button" onClick={exporterMp4} disabled={!!etat || !pret} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {etat ?? `🎬 Vidéo MP4 (${g.L} × ${g.H})`}
        </button>
        <button type="button" onClick={exporterJpg} disabled={!!etat || !pret} className="rounded-lg border border-red-600 px-4 py-2 text-sm font-semibold text-red-600 disabled:opacity-60">
          Image JPG
        </button>
      </div>
      {erreur && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {erreur}
        </p>
      )}
      {!pret && !erreur && <p className="mb-3 text-sm text-muted">Préparation de la carte de la neige (relief, prévisions)…</p>}

      <canvas
        ref={canvasRef}
        width={g.L}
        height={g.H}
        className="mx-auto block h-auto rounded-xl border border-border"
        style={{ width: '100%', maxWidth: formatId === '16x9' ? 1000 : formatId === '9x16' ? 420 : 640 }}
        aria-label="Vidéo des chutes de neige sur les Pyrénées"
      />
      <p className="mt-2 text-xs text-muted">
        Neige fraîche prévue par le modèle {infoModele.complet}, recalculée pour chaque pixel selon l&apos;altitude du relief : la pluie et la température des points du
        modèle sont interpolées, la température ramenée à l&apos;altitude (0,6 °C par 100 m) ; il neige sous 0,5 °C, il pleut au-dessus de 2 °C, avec un mélange entre les
        deux. 1 mm d&apos;eau = 1 cm de neige (neige fraîche, sans tassement ni fonte). Bulles : cumul en haut (▲) et en bas (▼) du domaine skiable. Calcul Alertes-Météo,
        pas une prévision officielle de Météo-France.
      </p>
    </div>
  );
}
