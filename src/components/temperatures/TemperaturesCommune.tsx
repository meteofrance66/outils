'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { normaliser } from '@/components/carte-meteo/CarteMeteo';
import BoutonGif from '@/components/carte-meteo/BoutonGif';
import ChoixMusique, { useMusique } from '@/components/carte-meteo/ChoixMusique';
import { chargerCommunes } from '@/components/carte-meteo/ChoixVilles';
import { ChoixVoix, useApercu, useLogo, type Voix } from '@/components/climat-video/commun';
import TexteClimat from '@/components/climat-video/TexteClimat';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { avancementVideo, encoderAnime, type SortieVideo } from '@/lib/carte-meteo/video-gif';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import { clicPause } from '@/lib/clic-pause';
import { creerChronologie } from '@/lib/climat-video/chronologie';
import { resumeTheme } from '@/lib/climat-video/textes';
import { chargerPolices } from '@/lib/climat-video/habillage';
import { dessinerTemperatures, FORMATS_TEMPERATURES, preparerScene, type InstantTemperatures } from '@/lib/temperatures/dessin';
import { chargerIndexPrecipitations, chargerPrecipitations, type IndexPrecipitations, type IndicateursPluie } from '@/lib/precipitations/donnees';
import { donneesPluie, THEMES_PLUIE, type ThemePluie } from '@/lib/precipitations/themes';
import { caniculeDe, chargerIndexTemperatures, chargerIndicateurs, type IndicateursLieu } from '@/lib/temperatures/donnees';
import { donneesTheme, THEMES, type DonneesTheme, type ThemeId } from '@/lib/temperatures/themes';
import { aVille, mailleProche, nombre, periode } from '@/lib/vagues/donnees';

interface Ville {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
}
const PERPIGNAN: Ville = { nom: 'Perpignan', dep: '66', lat: 42.6986, lon: 2.8956 };
const RACCOURCIS: [string, string][] = [['Perpignan', '66'], ['Paris', '75'], ['Marseille', '13'], ['Lyon', '69'], ['Toulouse', '31'], ['Bordeaux', '33'], ['Nantes', '44'], ['Lille', '59'], ['Strasbourg', '67']];

interface Reglages {
  /** null : texte proposé, qui suit le thème et la ville. */
  titre: string | null;
  sousTitre: string | null;
  question: string | null;
  adresse: string;
  logoId: string;
  duree: number;
  fps: 30 | 60;
}
const DEFAUT: Reglages = { titre: null, sousTitre: null, question: null, adresse: 'www.alertes-meteo.com', logoId: 'aucun', duree: 30, fps: 30 };
interface IndexOutil {
  debut: string;
  fin: string;
  points: number[][];
}
/** Les deux outils qui partagent ce composant et son dessin : températures, précipitations et sécheresses. */
const OUTILS = {
  temperatures: {
    cle: 'climat-video-temperatures',
    themes: THEMES as { id: string; nom: string; emoji: string }[],
    chargerIndex: chargerIndexTemperatures as () => Promise<IndexOutil>,
    chargerLieu: chargerIndicateurs as (maille: number) => Promise<unknown>,
    donnees: (id: string, lieu: unknown, ville: Ville, a0: number, index: IndexOutil): DonneesTheme => donneesTheme(id as ThemeId, lieu as IndicateursLieu, ville, a0, index.fin),
    chargement: 'Chargement des températures…',
  },
  precipitations: {
    cle: 'climat-video-precipitations',
    themes: THEMES_PLUIE as { id: string; nom: string; emoji: string }[],
    chargerIndex: chargerIndexPrecipitations as () => Promise<IndexOutil>,
    chargerLieu: chargerPrecipitations as (maille: number) => Promise<unknown>,
    donnees: (id: string, lieu: unknown, ville: Ville, a0: number, index: IndexOutil): DonneesTheme =>
      donneesPluie(id as ThemePluie, lieu as IndicateursPluie, ville, a0, index.fin, (index as IndexOutil & Partial<IndexPrecipitations>).reference ?? '1991-2020'),
    chargement: 'Chargement des précipitations…',
  },
};
export type OutilCommune = keyof typeof OUTILS;
const FIN = 4.5;
/** Pas de la chronologie : une année vaut 30 « jours », pour faire monter chaque barre en douceur. */
const SOUS = 30;

/**
 * Gelées, nuits tropicales, fortes chaleurs, canicules, records et réchauffement d'une commune depuis 1959 ; avec outil="precipitations",
 * pluie, fortes pluies, jours sans pluie et sécheresse des sols. Image et vidéo.
 */
export default function TemperaturesCommune({ outil = 'temperatures' }: { outil?: OutilCommune }) {
  const config = OUTILS[outil];
  const CLE = config.cle;
  const [index, setIndex] = useState<IndexOutil | null>(null);
  const [villes, setVilles] = useState<Ville[]>([]);
  const [ville, setVille] = useState(PERPIGNAN);
  const [recherche, setRecherche] = useState('');
  const [lieu, setLieu] = useState<{ cle: string; donnees: unknown; km: number } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [theme, setTheme] = useState<string>(config.themes[0].id);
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
      // Les textes écrits à la main ne valent que pour le thème où ils l'ont été : on repart des textes proposés.
      if (garde) setReglages({ ...DEFAUT, ...garde, titre: null, sousTitre: null, question: null });
    } catch {}
    void chargerPolices().then(() => setPolices(true));
    config.chargerIndex().then(setIndex, (e: Error) => setErreur(e.message));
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
    config.chargerLieu(maille).then(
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
  const format = FORMATS_TEMPERATURES.find((f) => f.id === formatId)!;
  const a0 = index ? Number(index.debut.slice(0, 4)) : 1959;
  const donnees = useMemo(() => (pret && index ? config.donnees(theme, pret.donnees, ville, a0, index) : null), [pret, index, theme, ville, a0, config]);
  const scene = useMemo(() => (donnees ? preparerScene(format, donnees) : null), [donnees, format]);
  const chrono = useMemo(() => {
    if (!donnees) return null;
    const n = donnees.annees.length;
    const marquantes = donnees.fiches.map((f) => donnees.annees.indexOf(f.annee)).filter((k) => k >= 0);
    const c = creerChronologie({ j0: 0, j1: n * SOUS, duree: Math.max(15, reglages.duree), fin: FIN, evenements: marquantes.map((k) => k * SOUS + SOUS / 2) });
    // Instant où chaque barre commence à monter, pour faire durer les fiches le même temps à l'écran.
    const apparition: number[] = [];
    for (let t = 0, k = 0; k < n && t <= c.total; t += 1 / 60) while (k < n && c.jour(t) / SOUS >= k) apparition[k++] = t;
    return { ...c, apparition };
  }, [donnees, reglages.duree]);

  const textes = {
    titre: reglages.titre ?? donnees?.titre ?? '',
    sousTitre: reglages.sousTitre ?? donnees?.sousTitre ?? '',
    question: reglages.question ?? donnees?.question ?? '',
    adresse: reglages.adresse,
  };
  const instant = (t: number): InstantTemperatures => ({ u: chrono!.jour(t) / SOUS, t, fin: chrono!.fin(t), age: (k) => t - (chrono!.apparition[k] ?? 0) });

  function peindre(i: InstantTemperatures, k: number) {
    const c = toile.current;
    if (!c || !scene) return;
    if (c.width !== scene.L * k || c.height !== scene.H * k) {
      c.width = scene.L * k;
      c.height = scene.H * k;
    }
    const ctx = c.getContext('2d')!;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    dessinerTemperatures(ctx, scene, textes, i, logo);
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

  const nomTheme = config.themes.find((x) => x.id === theme)!;
  const nomFichier = (ext: string) => `${normaliser(nomTheme.nom).replace(/[^a-z0-9]+/g, '-')}-${normaliser(ville.nom).replace(/[^a-z0-9]+/g, '-')}-${format.id}.${ext}`;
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
      const blob = await encoderAnime(sortie, chrono.total, scene.L, scene.H, (ctx, t) => dessinerTemperatures(ctx, scene, textes, instant(t), logo), {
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
  const choisirTheme = (t: string) => {
    setApercu(false);
    setTheme(t);
    regler({ titre: null, sousTitre: null, question: null });
  };
  const occupe = !!export_ && (export_.endsWith('…') || export_.includes('%'));
  const canicule = pret && outil === 'temperatures' ? caniculeDe(pret.donnees as IndicateursLieu, ville.dep) : null;

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-sm font-medium">Thème</span>
          {config.themes.map((t) => (
            <button key={t.id} type="button" aria-pressed={t.id === theme} onClick={() => choisirTheme(t.id)} className={pastille(t.id === theme)}>
              {t.emoji} {t.nom}
            </button>
          ))}
        </div>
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
          {FORMATS_TEMPERATURES.map((f) => (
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
        <TexteClimat resume={() => (donnees ? resumeTheme(donnees, ville) : null)} />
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
              Textes écrits à la main : ils ne suivent plus la ville.{' '}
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
      {!erreur && !scene && <p className="text-sm text-muted">{config.chargement}</p>}
      <canvas ref={toile} {...clicPause(apercu && !pause, () => {
          if (apercu) basculerPause();
          else {
            setFinale(false);
            setApercu(true);
          }
        }, !!chrono && polices && !occupe)} hidden={!scene} style={{ width: scene && scene.L > 1080 ? 900 : 540, maxWidth: '100%', height: 'auto', margin: '0 auto', borderRadius: 10 }} aria-label={`${nomTheme.nom} ${aVille(ville.nom)} depuis ${a0}`} />

      {pret && donnees && index && (
        <section className="prose-tool max-w-3xl text-sm">
          <h2>
            {nomTheme.nom} {aVille(ville.nom)}
          </h2>
          {donnees.vide && theme !== 'canicule' && <p>{donnees.vide} sur la maille de cette commune.</p>}
          <ul>
            {donnees.bilan.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          {theme === 'canicule' && canicule && (
            <>
              <p>
                Seuils d’alerte du département ({DEPARTEMENTS_FR[canicule.deps.includes(ville.dep) ? ville.dep : canicule.deps[0]]}) : {canicule.seuils[0]}°C pour la moyenne des minimales et {canicule.seuils[1]}°C pour celle des maximales, sur trois jours.
              </p>
              {canicule.episodes.length > 0 ? (
                <>
                  <p>
                    <strong>Les épisodes les plus longs</strong>
                  </p>
                  <ul>
                    {[...canicule.episodes]
                      .sort((p, q) => q.duree - p.duree || q.ibmx - p.ibmx)
                      .slice(0, 6)
                      .map((e) => (
                        <li key={e.jour}>
                          {periode({ froid: false, jour: e.jour, duree: e.duree, extreme: 0, severite: 0 })} : {e.duree} jours, jusqu’à {nombre(e.ibmx)}°C de maximale et {nombre(e.ibmn)}°C de minimale en moyenne sur trois jours
                        </li>
                      ))}
                  </ul>
                </>
              ) : (
                <p>Aucune canicule depuis {a0} selon ces seuils.</p>
              )}
            </>
          )}
          {donnees.fiches.length > 0 && theme !== 'canicule' && (
            <ul>
              {donnees.fiches.map((f) => (
                <li key={`${f.annee}-${f.lignes[0]}`}>
                  {f.lignes[0].charAt(0) + f.lignes[0].slice(1).toLowerCase()} : {f.lignes[1]}, {f.lignes[2]}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted">
            Données du 1er janvier {a0} au {new Date(`${index.fin}T12:00:00Z`).toLocaleDateString('fr-FR')}. Centre de la maille à {nombre(pret.km)} km de la commune.
          </p>
        </section>
      )}
    </div>
  );
}
