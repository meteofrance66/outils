'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import BoutonGif from '@/components/carte-meteo/BoutonGif';
import ChoixMusique, { useMusique } from '@/components/carte-meteo/ChoixMusique';
import { ChoixVoix, useApercu, useLogo, type Voix } from '@/components/climat-video/commun';
import TexteClimat from '@/components/climat-video/TexteClimat';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { avancementVideo, encoderAnime, type SortieVideo } from '@/lib/carte-meteo/video-gif';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import { clicPause } from '@/lib/clic-pause';
import { creerChronologie } from '@/lib/climat-video/chronologie';
import { resumeMonde } from '@/lib/climat-video/textes';
import { chargerPolices } from '@/lib/climat-video/habillage';
import { dessinerMonde, FORMATS_MONDE, preparerScene, type DonneesMonde, type InstantMonde } from '@/lib/temperature-mondiale/dessin';
import {
  bilanMondial,
  chargerSerieMondiale,
  dateEnClair,
  ecart,
  fichesMondiales,
  moisEnClair,
  nomMois,
  partielle,
  PREVISION_MET_OFFICE,
  previsionUtile,
  sourcesMondiales,
  textesMondiaux,
  type Prevision,
  type SerieMondiale,
} from '@/lib/temperature-mondiale/donnees';

interface Reglages {
  /** null : texte proposé, qui suit les données et la prévision. */
  titre: string | null;
  sousTitre: string | null;
  question: string | null;
  adresse: string;
  logoId: string;
  duree: number;
  fps: 30 | 60;
  avecPrevision: boolean;
  prevision: Prevision;
}
const DEFAUT: Reglages = { titre: null, sousTitre: null, question: null, adresse: 'www.alertes-meteo.com', logoId: 'aucun', duree: 30, fps: 30, avecPrevision: true, prevision: PREVISION_MET_OFFICE };
const CLE = 'climat-video-temperature-mondiale';
const FIN = 4.5;
/** Pas de la chronologie : une année vaut 30 « jours », pour faire monter chaque barre en douceur. */
const SOUS = 30;

/** Température moyenne du globe depuis 1850 (HadCRUT5) et prévision du Met Office : image et vidéo. */
export default function TemperatureMondiale() {
  const [serie, setSerie] = useState<SerieMondiale | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [reglages, setReglages] = useState(DEFAUT);
  const [formatId, setFormatId] = useState<string>('tiktok');
  const [polices, setPolices] = useState(false);
  const logo = useLogo(reglages.logoId);
  const [apercu, setApercu] = useState(false);
  /** Image de fin (question) à l'arrêt : après l'aperçu, ou avec « Voir la fin ». */
  const [finale, setFinale] = useState(false);
  const [export_, setExport] = useState<string | null>(null);
  const [voix, setVoix] = useState<Voix | null>(null);
  const musique = useMusique();
  const toile = useRef<HTMLCanvasElement>(null);

  const regler = (c: Partial<Reglages>) =>
    setReglages((avant) => {
      const apres = { ...avant, ...c };
      try {
        localStorage.setItem(CLE, JSON.stringify(apres));
      } catch {}
      return apres;
    });
  const reglerPrevision = (c: Partial<Prevision>) => regler({ prevision: { ...reglages.prevision, ...c } });
  useEffect(() => {
    try {
      const garde = JSON.parse(localStorage.getItem(CLE) ?? 'null') as Partial<Reglages> | null;
      // Textes et prévision repartent des valeurs proposées : une prévision plus récente, publiée depuis, ne reste pas cachée.
      if (garde) setReglages({ ...DEFAUT, ...garde, titre: null, sousTitre: null, question: null, prevision: PREVISION_MET_OFFICE });
    } catch {}
    void chargerPolices().then(() => setPolices(true));
    chargerSerieMondiale().then(setSerie, (e: Error) => setErreur(e.message));
  }, []);

  const format = FORMATS_MONDE.find((f) => f.id === formatId)!;
  const prevision = serie && reglages.avecPrevision ? previsionUtile(serie, reglages.prevision) : null;
  const donnees = useMemo<DonneesMonde | null>(
    () => (serie ? { serie, prevision, fiches: fichesMondiales(serie, prevision), bilan: bilanMondial(serie, prevision), sources: sourcesMondiales(serie, prevision) } : null),
    [serie, prevision],
  );
  const scene = useMemo(() => (donnees ? preparerScene(format, donnees) : null), [donnees, format]);
  const chrono = useMemo(() => {
    if (!scene) return null;
    const { n, nObs, d } = scene;
    const marquantes = d.fiches.map((f) => (f.prevision ? nObs : d.serie.annees.indexOf(f.annee))).filter((k) => k >= 0);
    const c = creerChronologie({ j0: 0, j1: n * SOUS, duree: Math.max(15, reglages.duree), fin: FIN, evenements: marquantes.map((k) => k * SOUS + SOUS / 2) });
    // Instant où chaque barre commence à monter, pour faire durer les fiches le même temps à l'écran.
    const apparition: number[] = [];
    for (let t = 0, k = 0; k < n && t <= c.total; t += 1 / 60) while (k < n && c.jour(t) / SOUS >= k) apparition[k++] = t;
    return { ...c, apparition };
  }, [scene, reglages.duree]);

  const proposes = serie ? textesMondiaux(serie, prevision) : null;
  const textes = {
    titre: reglages.titre ?? proposes?.titre ?? '',
    sousTitre: reglages.sousTitre ?? proposes?.sousTitre ?? '',
    question: reglages.question ?? proposes?.question ?? '',
    adresse: reglages.adresse,
  };
  const instant = (t: number): InstantMonde => ({ u: chrono!.jour(t) / SOUS, t, fin: chrono!.fin(t), age: (k) => t - (chrono!.apparition[k] ?? 0) });

  function peindre(i: InstantMonde, k: number) {
    const c = toile.current;
    if (!c || !scene) return;
    if (c.width !== scene.L * k || c.height !== scene.H * k) {
      c.width = scene.L * k;
      c.height = scene.H * k;
    }
    const ctx = c.getContext('2d')!;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    dessinerMonde(ctx, scene, textes, i, logo);
  }
  const affiche = () => peindre({ u: Infinity, t: Infinity, fin: finale ? 3 : -1, age: () => Infinity }, 2);
  useEffect(() => {
    if (!apercu && scene && polices) affiche();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apercu, finale, scene, polices, logo, textes.titre, textes.sousTitre, textes.adresse, textes.question]);
  // Autre lieu, thème ou format : on revient au titre.
  useEffect(() => setFinale(false), [scene]);
  const image = (t: number) => peindre(instant(t), 1);
  const { pause, position, basculerPause } = useApercu({ actif: apercu, total: chrono?.total ?? 0, image, finir: () => {
      setApercu(false);
      setFinale(true);
    }, musique: musique.musique, voix });
  // Réglage changé pendant la pause : l'image figée le montre.
  useEffect(() => {
    if (pause && chrono) image(position.current);
  });

  const nomFichier = (ext: string) => `temperature-mondiale-${format.id}.${ext}`;
  async function exporterImage() {
    if (!scene || !toile.current) return;
    setApercu(false);
    affiche();
    const blob = await new Promise<Blob | null>((r) => toile.current!.toBlob(r, 'image/png'));
    if (blob) telechargerBlob(blob, nomFichier('png'));
  }
  async function exporterVideo(sortie: SortieVideo) {
    if (!chrono || !scene) return;
    setApercu(false);
    try {
      setExport(sortie === 'gif' ? 'Création du GIF…' : 'Création de la vidéo…');
      const blob = await encoderAnime(sortie, chrono.total, scene.L, scene.H, (ctx, t) => dessinerMonde(ctx, scene, textes, instant(t), logo), {
        musique: sortie === 'mp4' ? await musique.prete() : null,
        voix: voix?.buffer,
        fps: reglages.fps,
        debit: reglages.fps === 60 ? 14_000_000 : 10_000_000,
        progres: (p) => setExport(avancementVideo(sortie, p)),
      });
      telechargerBlob(blob, nomFichier(sortie));
      setExport(null);
    } catch (e) {
      setExport(e instanceof Error ? e.message : "L'animation n'a pas pu être créée.");
    }
  }

  const champ = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
  const pastille = (actif: boolean) => `rounded-full border px-3 py-1 text-[13px] font-semibold ${actif ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-bg hover:border-[#e00020]'}`;
  const occupe = !!export_ && (export_.endsWith('…') || export_.includes('%'));
  const p = reglages.prevision;
  const derniere = serie ? serie.annees[serie.annees.length - 1] : null;
  const classement = serie
    ? serie.annees
        .map((a, k) => ({ a, v: serie.valeurs[k] }))
        .slice(0, partielle(serie) ? -1 : undefined)
        .sort((x, y) => y.v - x.v)
        .slice(0, 10)
    : [];

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" disabled={!chrono || !polices} onClick={() => {
              setFinale(false);
              setApercu((a) => !a);
            }} className="mr-2 rounded-lg bg-[#e00020] px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
            {apercu ? '⏹ Arrêter' : '▶ Aperçu de la vidéo'}
          </button>
          {apercu && (
            <button type="button" onClick={basculerPause} className="rounded-lg border border-border px-4 py-1.5 text-sm font-semibold">
              {pause ? '▶ Reprendre' : '⏸ Pause'}
            </button>
          )}
          <button
            type="button"
            disabled={!scene || !polices}
            aria-pressed={finale && !apercu}
            onClick={() => {
              setApercu(false);
              setFinale((f) => !f);
            }}
            className={`mr-2 ${pastille(finale && !apercu)}`}
          >
            Voir la fin
          </button>
          {FORMATS_MONDE.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={f.id === formatId}
              onClick={() => {
                setApercu(false);
                setFormatId(f.id);
              }}
              className={pastille(f.id === formatId)}
            >
              {f.nom} <span className="opacity-70">{f.L}×{f.H}</span>
            </button>
          ))}
          <button type="button" disabled={!scene} onClick={exporterImage} className="ml-2 rounded-lg bg-[#e00020] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
            Image PNG haute définition
          </button>
        </div>
        <TexteClimat resume={() => (donnees ? resumeMonde(donnees) : null)} />
        <fieldset className="grid gap-2 rounded-lg border border-border p-3 text-sm">
          <legend className="px-1 font-semibold">🔮 Prévision</legend>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={reglages.avecPrevision}
              onChange={(e) => {
                setApercu(false);
                regler({ avecPrevision: e.target.checked });
              }}
            />
            Montrer la prévision de l’année qui vient
          </label>
          {reglages.avecPrevision && (
            <>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <label className="flex items-center gap-2">
                  Année
                  <input type="number" min={2000} max={2100} value={p.annee} onChange={(e) => reglerPrevision({ annee: Number(e.target.value) })} className={`${champ} w-24`} />
                </label>
                <label className="flex items-center gap-2">
                  Estimation centrale
                  <input type="number" step={0.01} value={p.centrale} onChange={(e) => reglerPrevision({ centrale: Number(e.target.value) })} className={`${champ} w-20`} />
                  °C
                </label>
                <label className="flex items-center gap-2">
                  entre
                  <input type="number" step={0.01} value={p.bas} onChange={(e) => reglerPrevision({ bas: Number(e.target.value) })} className={`${champ} w-20`} />
                  et
                  <input type="number" step={0.01} value={p.haut} onChange={(e) => reglerPrevision({ haut: Number(e.target.value) })} className={`${champ} w-20`} />
                  °C
                </label>
                <label className="flex items-center gap-2">
                  Publiée le
                  <input type="date" value={p.publiee} onChange={(e) => e.target.value && reglerPrevision({ publiee: e.target.value })} className={champ} />
                </label>
              </div>
              <p className="text-xs text-muted">
                Proposée : celle du Met Office du {dateEnClair(PREVISION_MET_OFFICE.publiee)} ({ecart(PREVISION_MET_OFFICE.centrale)} en {PREVISION_MET_OFFICE.annee}, entre {ecart(PREVISION_MET_OFFICE.bas)} et {ecart(PREVISION_MET_OFFICE.haut)}).
                Écart à la moyenne 1850-1900, comme la série.
              </p>
              {serie && !prevision && (
                <p className="text-xs text-danger">
                  Prévision non montrée : {p.annee <= (derniere ?? 0) ? `les données de ${p.annee} sont déjà publiées.` : 'l’estimation centrale doit se trouver entre les deux bornes.'}
                </p>
              )}
            </>
          )}
        </fieldset>
        <fieldset className="grid gap-3 rounded-lg border border-border p-3 text-sm">
          <legend className="px-1 font-semibold">🎬 Vidéo</legend>
          <div className="grid gap-2 md:grid-cols-2">
            <label className="grid gap-1">
              <span className="font-medium">
                Titre <span className="font-normal text-muted">([mot] en jaune, {'{mot}'} en bleu)</span>
              </span>
              <textarea rows={2} value={textes.titre} onChange={(e) => regler({ titre: e.target.value })} className={champ} />
            </label>
            <label className="grid gap-1">
              <span className="font-medium">Question de fin</span>
              <textarea rows={2} value={textes.question} onChange={(e) => regler({ question: e.target.value })} className={champ} />
            </label>
            <label className="grid gap-1">
              <span className="font-medium">Sous-titre</span>
              <input value={textes.sousTitre} onChange={(e) => regler({ sousTitre: e.target.value })} className={champ} />
            </label>
            <label className="grid gap-1">
              <span className="font-medium">Adresse du site</span>
              <input value={reglages.adresse} onChange={(e) => regler({ adresse: e.target.value })} className={champ} />
            </label>
          </div>
          {(reglages.titre !== null || reglages.sousTitre !== null || reglages.question !== null) && (
            <p className="text-xs text-muted">
              Textes écrits à la main : ils ne suivent plus les données.{' '}
              <button type="button" onClick={() => regler({ titre: null, sousTitre: null, question: null })} className="underline">
                Reprendre les textes proposés
              </button>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex items-center gap-2">
              Durée
              <input type="number" min={15} max={180} value={reglages.duree} onChange={(e) => regler({ duree: Number(e.target.value) })} onBlur={() => regler({ duree: Math.max(15, Math.min(180, reglages.duree)) })} className={`${champ} w-20`} /> s
            </label>
            <label className="flex items-center gap-2">
              Images par seconde
              <select value={reglages.fps} onChange={(e) => regler({ fps: Number(e.target.value) as 30 | 60 })} className={champ}>
                <option value={30}>30</option>
                <option value={60}>60 (deux fois plus long à créer)</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              Logo
              <select value={reglages.logoId} onChange={(e) => regler({ logoId: e.target.value })} className={champ}>
                {LOGOS_PRESETS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nom}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => regler(DEFAUT)} className="text-xs text-muted underline">
              Remettre les réglages d’origine
            </button>
          </div>
          <ChoixMusique etat={musique} />
          <ChoixVoix voix={voix} onChange={setVoix} duree={reglages.duree} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!chrono || !polices || occupe} onClick={() => exporterVideo('mp4')} className="rounded-lg bg-[#e00020] px-4 py-2 font-semibold text-white disabled:opacity-60">
              🎞️ Créer la vidéo MP4 ({format.nom} {format.L}×{format.H})
            </button>
            <BoutonGif disabled={!chrono || !polices || occupe} onClick={() => exporterVideo('gif')} />
          </div>
          {export_ && (
            <p className="text-muted" aria-live="polite">
              {export_}
            </p>
          )}
        </fieldset>
      </div>

      {erreur && (
        <p role="alert" className="text-sm text-danger">
          {erreur}
        </p>
      )}
      {!erreur && !scene && <p className="text-sm text-muted">Chargement de la température mondiale…</p>}
      <canvas ref={toile} {...clicPause(apercu && !pause, () => {
          if (apercu) basculerPause();
          else {
            setFinale(false);
            setApercu(true);
          }
        }, !!chrono && polices && !occupe)} hidden={!scene} style={{ width: scene && scene.L > 1080 ? 900 : 540, maxWidth: '100%', height: 'auto', margin: '0 auto', borderRadius: 10 }} aria-label="Température moyenne du globe depuis 1850" />

      {serie && donnees && (
        <section className="prose-tool max-w-3xl text-sm">
          <h2>Température mondiale depuis 1850</h2>
          <ul>
            {donnees.bilan.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <p>
            <strong>Les dix années les plus chaudes</strong> : {classement.map((x) => `${x.a} (${ecart(x.v)})`).join(', ')}.
          </p>
          {partielle(serie) && derniere !== null && (
            <p>
              {derniere} : {ecart(serie.valeurs[serie.valeurs.length - 1])} de janvier à {nomMois(serie.dernierMois)}, année incomplète.
            </p>
          )}
          {prevision && (
            <p>
              Prévision du Met Office pour {prevision.annee} ({dateEnClair(prevision.publiee)}) : {ecart(prevision.centrale)}, entre {ecart(prevision.bas)} et {ecart(prevision.haut)}.
            </p>
          )}
          <p className="text-xs text-muted">
            HadCRUT5 {serie.version}, données jusqu’à {moisEnClair(serie.dernierMois)}
            {serie.maj ? `, fichier du Met Office du ${new Date(serie.maj).toLocaleDateString('fr-FR')}` : ''}.{' '}
            {serie.secours ? 'Le Met Office ne répond pas : copie gardée par le site. ' : ''}
            Écart à la moyenne 1850-1900 : la moyenne de ces années ({ecart(serie.decalage)} par rapport à 1961-1990) est retirée de chaque année.
          </p>
        </section>
      )}
    </div>
  );
}
