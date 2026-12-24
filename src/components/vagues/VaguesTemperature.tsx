'use client';

import { clicPause } from '@/lib/clic-pause';
import { useEffect, useMemo, useRef, useState } from 'react';
import { normaliser } from '@/components/carte-meteo/CarteMeteo';
import BoutonGif from '@/components/carte-meteo/BoutonGif';
import ChoixMusique, { useMusique } from '@/components/carte-meteo/ChoixMusique';
import { chargerCommunes } from '@/components/carte-meteo/ChoixVilles';
import { ChoixVoix, useApercu, useLogo, type Voix } from '@/components/climat-video/commun';
import TexteClimat from '@/components/climat-video/TexteClimat';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { avancementVideo, encoderAnime, type SortieVideo } from '@/lib/carte-meteo/video-gif';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import { creerChronologie } from '@/lib/climat-video/chronologie';
import { resumeVagues } from '@/lib/climat-video/textes';
import { chargerPolices } from '@/lib/climat-video/habillage';
import { dessinerVagues, FORMATS_VAGUES, preparerScene, type InstantVagues } from '@/lib/vagues/dessin';
import { aVille, chargerIndex, chargerVagues, dateDe, jourDe, mailleProche, nombre, periode, plusSeveres, type IndexVagues, type VaguesDuLieu } from '@/lib/vagues/donnees';

interface Ville {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
}
const PERPIGNAN: Ville = { nom: 'Perpignan', dep: '66', lat: 42.6986, lon: 2.8956 };
const RACCOURCIS: [string, string][] = [['Perpignan', '66'], ['Paris', '75'], ['Marseille', '13'], ['Lyon', '69'], ['Toulouse', '31'], ['Bordeaux', '33'], ['Nantes', '44'], ['Lille', '59'], ['Strasbourg', '67']];

interface Reglages {
  /** null : texte proposé, qui suit la ville. */
  titre: string | null;
  sousTitre: string | null;
  question: string;
  adresse: string;
  logoId: string;
  duree: number;
  fps: 30 | 60;
}
const DEFAUT: Reglages = { titre: null, sousTitre: null, question: 'Quelle [vague de chaleur] ou {de froid} vous a le plus marqué ?', adresse: 'www.alertes-meteo.com', logoId: 'aucun', duree: 40, fps: 30 };
const CLE = 'climat-video-vagues';
const FIN = 4.5;

/** Bulles des vagues de chaleur et de froid d'une commune depuis 1958 : image et vidéo. */
export default function VaguesTemperature() {
  const [index, setIndex] = useState<IndexVagues | null>(null);
  const [villes, setVilles] = useState<Ville[]>([]);
  const [ville, setVille] = useState(PERPIGNAN);
  const [recherche, setRecherche] = useState('');
  const [lieu, setLieu] = useState<{ cle: string; donnees: VaguesDuLieu; km: number } | null>(null);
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
  useEffect(() => {
    try {
      const garde = JSON.parse(localStorage.getItem(CLE) ?? 'null') as Partial<Reglages> | null;
      if (garde) setReglages({ ...DEFAUT, ...garde });
    } catch {}
    void chargerPolices().then(() => setPolices(true));
    chargerIndex().then(setIndex, (e: Error) => setErreur(e.message));
    chargerCommunes().then(
      (c) => setVilles(Object.entries(c).flatMap(([dep, l]) => l.map(([nom, lat, lon]) => ({ nom, dep, lat, lon })))),
      () => {},
    );
  }, []);

  const cle = `${ville.dep}-${ville.nom}`;
  useEffect(() => {
    if (!index) return;
    let actif = true;
    const { maille, km } = mailleProche(index.points, ville.lat, ville.lon);
    chargerVagues(maille).then(
      (donnees) => {
        if (!actif) return;
        setErreur(null);
        setLieu({ cle, donnees, km });
      },
      (e: Error) => {
        if (actif) setErreur(e.message);
      },
    );
    return () => {
      actif = false;
    };
  }, [index, cle, ville.lat, ville.lon]);

  const pret = lieu?.cle === cle ? lieu : null;
  const format = FORMATS_VAGUES.find((f) => f.id === formatId)!;
  const severes = useMemo(() => (pret ? { chaud: plusSeveres(pret.donnees.vagues, false, 5), froid: plusSeveres(pret.donnees.vagues, true, 5) } : null), [pret]);
  const scene = useMemo(
    () => (pret && index && severes ? preparerScene(format, pret.donnees.vagues, [...severes.chaud.slice(0, 3), ...severes.froid.slice(0, 2)], jourDe(index.debut), jourDe(index.fin)) : null),
    [pret, index, severes, format],
  );
  const chrono = useMemo(() => {
    if (!scene) return null;
    const c = creerChronologie({ j0: scene.debut, j1: scene.fin, duree: Math.max(15, reglages.duree), fin: FIN, evenements: scene.episodes.map((e) => e.jour) });
    // Instant où chaque vague apparaît, pour l'animer à la bonne vitesse même pendant un ralenti.
    const apparition = new Map<number, number>();
    const debuts = [...new Set(scene.vagues.map((v) => v.jour))].sort((a, b) => a - b);
    let k = 0;
    for (let t = 0; k < debuts.length && t <= c.total; t += 1 / 60) while (k < debuts.length && c.jour(t) >= debuts[k]) apparition.set(debuts[k++], t);
    return { ...c, apparition };
  }, [scene, reglages.duree]);


  const textes = {
    titre: reglages.titre ?? `[VAGUES DE CHALEUR] ET {DE FROID} ${aVille(ville.nom).toUpperCase()}`,
    sousTitre: reglages.sousTitre ?? `Depuis ${index?.debut.slice(0, 4) ?? 1958}. Plus la bulle est grosse, plus la vague est longue et intense`,
    question: reglages.question,
    adresse: reglages.adresse,
  };
  const instant = (t: number): InstantVagues => ({ n: chrono!.jour(t), t, fin: chrono!.fin(t), age: (j) => t - (chrono!.apparition.get(j) ?? 0) });

  function peindre(i: InstantVagues, k: number) {
    const c = toile.current;
    if (!c || !scene) return;
    if (c.width !== scene.L * k || c.height !== scene.H * k) {
      c.width = scene.L * k;
      c.height = scene.H * k;
    }
    const ctx = c.getContext('2d')!;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    dessinerVagues(ctx, scene, textes, i, logo);
  }
  const affiche = () => peindre({ n: scene!.fin, t: Infinity, fin: finale ? 3 : -1, age: () => Infinity }, 2);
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

  const nomFichier = (ext: string) => `vagues-chaleur-froid-${normaliser(ville.nom).replace(/[^a-z0-9]+/g, '-')}-${format.id}.${ext}`;
  async function exporterImage() {
    if (!scene || !toile.current) return;
    setApercu(false);
    // Affiche complète, même si l'aperçu tournait.
    affiche();
    const blob = await new Promise<Blob | null>((r) => toile.current!.toBlob(r, 'image/png'));
    if (blob) telechargerBlob(blob, nomFichier('png'));
  }
  async function exporterVideo(sortie: SortieVideo) {
    if (!chrono || !scene) return;
    setApercu(false);
    try {
      setExport(sortie === 'gif' ? 'Création du GIF…' : 'Création de la vidéo…');
      const blob = await encoderAnime(sortie, chrono.total, scene.L, scene.H, (ctx, t) => dessinerVagues(ctx, scene, textes, instant(t), logo), {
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
  const cherche = normaliser(recherche.trim());
  const trouvees = cherche.length < 2 ? [] : villes.filter((v) => normaliser(v.nom).startsWith(cherche)).slice(0, 10);
  const choisir = (v: Ville) => {
    setVille(v);
    setRecherche('');
    setApercu(false);
  };
  const occupe = !!export_ && (export_.endsWith('…') || export_.includes('%'));

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-sm font-medium">Ville</span>
          {RACCOURCIS.map(([nom, dep]) => {
            const v = dep === '66' ? PERPIGNAN : villes.find((x) => x.nom === nom && x.dep === dep);
            if (!v) return null;
            const actif = ville.nom === nom && ville.dep === dep;
            return (
              <button key={nom} type="button" aria-pressed={actif} onClick={() => choisir(v)} className={pastille(actif)}>
                {nom}
              </button>
            );
          })}
          <div className="relative">
            <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Autre commune…" aria-label="Chercher une commune" className={champ} />
            {trouvees.length > 0 && (
              <ul className="absolute z-10 mt-1 w-72 rounded-lg border border-border bg-surface p-1 shadow-lg">
                {trouvees.map((v) => (
                  <li key={`${v.dep}-${v.nom}-${v.lat}`}>
                    <button type="button" onClick={() => choisir(v)} className="w-full rounded px-2 py-1 text-left text-sm hover:bg-bg">
                      {v.nom} ({v.dep})
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <strong className="ml-2 text-sm">
            {ville.nom} ({ville.dep})
          </strong>
        </div>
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
          {FORMATS_VAGUES.map((f) => (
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
        <TexteClimat resume={() => (pret && index ? resumeVagues(pret.donnees, ville, index) : null)} />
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
              <textarea rows={2} value={reglages.question} onChange={(e) => regler({ question: e.target.value })} className={champ} />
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
          {reglages.titre !== null && (
            <p className="text-xs text-muted">
              Titre écrit à la main : il ne suit plus la ville.{' '}
              <button type="button" onClick={() => regler({ titre: null })} className="underline">
                Reprendre le titre automatique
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
      {!erreur && !scene && <p className="text-sm text-muted">Chargement des vagues…</p>}
      <canvas ref={toile} {...clicPause(apercu && !pause, () => {
          if (apercu) basculerPause();
          else {
            setFinale(false);
            setApercu(true);
          }
        }, !!chrono && polices && !occupe)} hidden={!scene} style={{ width: scene && scene.L > 1080 ? 900 : 540, maxWidth: '100%', height: 'auto', margin: '0 auto', borderRadius: 10 }} aria-label={`Vagues de chaleur et de froid ${aVille(ville.nom)}`} />

      {pret && severes && index && (
        <section className="prose-tool max-w-3xl text-sm">
          <h2>Les vagues les plus sévères {aVille(ville.nom)}</h2>
          {([['Chaleur', severes.chaud, 'chaud'], ['Froid', severes.froid, 'froid']] as const).map(([nom, liste, type]) => (
            <div key={nom}>
              <p>
                <strong>{nom}</strong> : début à {nombre(pret.donnees[type].debut)}°C de moyenne sur la journée, pic à {nombre(pret.donnees[type].pic)}°C.
              </p>
              <ul>
                {liste.map((v) => (
                  <li key={v.jour}>
                    {periode(v)} : {v.duree} jours, {nombre(v.extreme)}°C le jour le plus {type}, sévérité {nombre(v.severite)} °C·jours
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="text-xs text-muted">
            Données du {dateDe(jourDe(index.debut)).toLocaleDateString('fr-FR')} au {dateDe(jourDe(index.fin)).toLocaleDateString('fr-FR')}. Centre de la maille à {nombre(pret.km)} km de la commune.
          </p>
        </section>
      )}
    </div>
  );
}
