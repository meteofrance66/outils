'use client';

import { clicPause } from '@/lib/clic-pause';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeAudio, canEncodeVideo } from 'mediabunny';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { encoderGifAnime, type SortieVideo } from '@/lib/carte-meteo/video-gif';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import { texteVoix } from '@/lib/carte-meteo/texte-voix';
import { PREFIXE_VOIX_PC, VOIX_CHOIX, VOIX_PC_URL } from '@/lib/carte-meteo/voix-choix';
import {
  CADRAGES,
  DEBUT_VOIX,
  FORMATS_STUDIO,
  MODELES_STUDIO,
  STYLES_BANDEAU,
  TRANSITIONS,
  creerTampons,
  dessinerImage,
  geometrie,
  lireProjet,
  mixerAudio,
  nouvelId,
  nouvelleSequence,
  planifier,
  projetVide,
  scenesVisibles,
  type Cadrage,
  type Contexte,
  type Dessinable,
  type FormatStudio,
  type PisteAudio,
  type ProjetStudio,
  type ScenePlan,
  type SequenceStudio,
  type StyleBandeau,
  type TransitionStudio,
  type Vigilance,
} from '@/lib/carte-meteo/studio-video';
import { FONDS_BIBLIOTHEQUE, PREFIXE_FOND, PREFIXE_PHOTO, ajouterPhoto, dessinerFond, libelleMedia, lirePhoto, listerPhotos, supprimerPhoto, urlIllustration, type PhotoPerso } from '@/lib/carte-meteo/studio-bibliotheque';
import { fichiersGardes, garderFichier, oublierFichier } from '@/lib/carte-meteo/studio-medias-stockage';
import { LecteurVideo, chargerMedia, mediaImage, decoderAudio, imageApercu, imagePourIA, liberer, tempsMedia, type MediaStudio } from '@/lib/carte-meteo/studio-medias';

const CLE_PROJET = 'studio-video:projet';
const CLE_MODELES = 'studio-video:modeles';
const CLE_VOIX_PC_DEFAUT = 'studio-video:voix-pc-defaut';
const ACCEPT_MEDIAS = 'image/png,image/jpeg,image/webp,image/svg+xml,image/gif,video/mp4,video/webm,.svg';
/** Page du site où exporter la carte d'une séquence, d'après son titre. */
function pageCarte(titre: string): string | null {
  return /situation g[ée]n[ée]rale|jet.?stream/i.test(titre) ? '/outils/carte-meteo-info/?cartes=europe' : null;
}
const MENTIONS = ['MÉTÉO INFO', 'ACTUALITÉ MÉTÉO', 'MÉTÉO', 'MÉTÉO 66', 'POINT MÉTÉOROLOGIQUE'];

type RoleSon = 'voix' | 'musique' | 'debut' | 'fin';
interface Son {
  nom: string;
  buffer: AudioBuffer;
}
interface VoixScene {
  signature: string;
  buffer: AudioBuffer;
}

const champ = 'min-w-0 rounded border border-border bg-surface px-2 py-1 text-sm';
const bouton = 'rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-medium hover:bg-surface-2 disabled:opacity-50';
const boutonFort = 'rounded-lg bg-[#c8102e] px-4 py-2 text-sm font-semibold text-white hover:bg-[#a50d1c] disabled:opacity-50';

function hms(s: number) {
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, '0')}`;
}

function slug(s: string) {
  return (
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'video'
  );
}

/** Noms des médias utilisés par une scène (emplacements 0 et 1). */
function mediasScene(p: ProjetStudio, s: ScenePlan): [string, string] {
  if (s.type === 'couverture') return [p.couverture.media, ''];
  if (s.type === 'conclusion') return [p.conclusion.media, ''];
  const q = p.sequences[s.rang];
  return [q.media, q.cadrage === 'cote' ? q.media2 : ''];
}

function vitesseBoucle(p: ProjetStudio, s: ScenePlan): [number, boolean] {
  if (s.type !== 'sequence') return [1, true];
  const q = p.sequences[s.rang];
  return [q.vitesse, q.boucle];
}

function texteNarration(p: ProjetStudio, cle: string): string {
  if (cle === 'couverture') return p.couverture.actif ? p.couverture.narration : '';
  if (cle === 'conclusion') return p.conclusion.actif ? p.conclusion.narration : '';
  return p.sequences.find((s) => s.id === cle)?.narration ?? '';
}

export default function StudioVideo() {
  const [projet, setProjet] = useState<ProjetStudio>(projetVide);
  const [charge, setCharge] = useState(false);
  const medias = useRef(new Map<string, MediaStudio>());
  const [versionMedias, setVersionMedias] = useState(0);
  const [selection, setSelection] = useState<string>('couverture');
  const [temps, setTemps] = useState(0);
  const [lecture, setLecture] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [logo, setLogo] = useState<(Dessinable & { fondBlanc?: boolean }) | null>(null);
  const [policesPretes, setPolicesPretes] = useState(0);
  // Son
  const [voix, setVoix] = useState<Record<string, VoixScene>>({});
  const [fichierVoix, setFichierVoix] = useState<Son | null>(null);
  const [musique, setMusique] = useState<Son | null>(null);
  const [jingleDebut, setJingleDebut] = useState<Son | null>(null);
  const [jingleFin, setJingleFin] = useState<Son | null>(null);
  const [voixPc, setVoixPc] = useState<string[] | null>(null);
  const [voixEnCours, setVoixEnCours] = useState<string | null>(null);
  // Export
  const [exportEnCours, setExportEnCours] = useState(false);
  const [progres, setProgres] = useState(0);
  const annulerExport = useRef(false);
  const [mesModeles, setMesModeles] = useState<{ nom: string; projet: ProjetStudio }[]>([]);
  const [glisse, setGlisse] = useState<string | null>(null);

  const canevas = useRef<HTMLCanvasElement>(null);
  const tampons = useRef<ReturnType<typeof creerTampons> | null>(null);

  // Projet enregistré dans ce navigateur.
  useEffect(() => {
    try {
      const p = lireProjet(JSON.parse(localStorage.getItem(CLE_PROJET) ?? 'null'));
      if (p) setProjet(p);
      setMesModeles(JSON.parse(localStorage.getItem(CLE_MODELES) ?? '[]'));
    } catch {
      /* projet illisible : on garde le projet vide */
    }
    setCharge(true);
    // Fichiers importés lors des visites précédentes : rechargés pour que les séquences retrouvent leurs cartes.
    void (async () => {
      let recharge = false;
      for (const { nom, fichier } of await fichiersGardes()) {
        if (nom.startsWith('son:')) {
          const role = nom.slice(4) as RoleSon;
          try {
            const buffer = await decoderAudio(fichier);
            ({ voix: setFichierVoix, musique: setMusique, debut: setJingleDebut, fin: setJingleFin })[role]?.({ nom: fichier.name, buffer });
          } catch {
            /* son devenu illisible */
          }
          continue;
        }
        if (medias.current.has(nom)) continue;
        try {
          medias.current.set(nom, await chargerMedia(fichier, nom));
          recharge = true;
        } catch {
          /* fichier devenu illisible : il sera signalé manquant */
        }
      }
      if (recharge) setVersionMedias((v) => v + 1);
    })();
  }, []);
  useEffect(() => {
    if (!charge) return;
    const id = setTimeout(() => localStorage.setItem(CLE_PROJET, JSON.stringify(projet)), 400);
    return () => clearTimeout(id);
  }, [projet, charge]);

  // Polices du bandeau chargées avant de dessiner.
  useEffect(() => {
    const familles = ['800 40px "Montserrat Meteo"', '700 40px "Montserrat Meteo"', '900 40px "Montserrat Meteo"', '600 40px "Inter Meteo"', '700 40px "Inter Meteo"'];
    void Promise.all(familles.map((f) => document.fonts.load(f).catch(() => null))).then(() => setPolicesPretes((n) => n + 1));
  }, []);

  // Logo.
  useEffect(() => {
    const preset = LOGOS_PRESETS.find((l) => l.id === projet.logoId);
    if (!preset?.fichier) {
      setLogo(null);
      return;
    }
    let actif = true;
    void fetch(preset.fichier)
      .then((r) => r.blob())
      .then((b) => createImageBitmap(b))
      .then((bm) => actif && setLogo({ source: bm, w: bm.width, h: bm.height, fondBlanc: preset.fondBlanc !== false }))
      .catch(() => actif && setLogo(null));
    return () => {
      actif = false;
    };
  }, [projet.logoId]);

  // Voix du service Chatterbox de ce PC.
  const chercherVoixPc = useCallback(async () => {
    try {
      const rep = await fetch(VOIX_PC_URL, { signal: AbortSignal.timeout(3000) });
      const voix = ((await rep.json()) as { voix?: string[] }).voix ?? [];
      setVoixPc(voix);
      // Le service de voix de ce PC est détecté : sa première voix devient la voix par défaut (une seule fois, pour laisser un autre choix ensuite).
      try {
        if (voix.length && !localStorage.getItem(CLE_VOIX_PC_DEFAUT)) {
          localStorage.setItem(CLE_VOIX_PC_DEFAUT, '1');
          setProjet((p) => (p.audio.voixId.startsWith(PREFIXE_VOIX_PC) ? p : { ...p, audio: { ...p.audio, voixId: PREFIXE_VOIX_PC + voix[0] } }));
        }
      } catch {
        /* stockage bloqué : voix inchangée */
      }
    } catch {
      setVoixPc(null);
    }
  }, []);
  useEffect(() => {
    void chercherVoixPc();
  }, [chercherVoixPc]);

  const maj = useCallback((f: (p: ProjetStudio) => ProjetStudio) => setProjet((p) => f(p)), []);
  const majSeq = useCallback((id: string, partiel: Partial<SequenceStudio>) => setProjet((p) => ({ ...p, sequences: p.sequences.map((s) => (s.id === id ? { ...s, ...partiel } : s)) })), []);

  const signatureVoix = useCallback((texte: string) => `${projet.audio.voixId}|${projet.audio.vitesse}|${texte}`, [projet.audio.voixId, projet.audio.vitesse]);
  const dureesVoix = useMemo(() => {
    const r: Record<string, number> = {};
    if (projet.audio.mode !== 'synthese') return r;
    for (const [cle, v] of Object.entries(voix)) {
      const texte = texteNarration(projet, cle);
      if (texte && v.signature === signatureVoix(texte)) r[cle] = v.buffer.duration;
    }
    return r;
  }, [voix, projet, signatureVoix]);
  const { scenes: plan, total } = useMemo(() => planifier(projet, dureesVoix), [projet, dureesVoix]);
  const { L, H } = FORMATS_STUDIO[projet.format];
  const echelleApercu = 960 / Math.max(L, H);

  // Pistes de voix placées sur la frise.
  const pistesVoix = useCallback((): PisteAudio[] => {
    const a = projet.audio;
    if (a.mode === 'fichier' && fichierVoix) {
      const premiere = plan.find((s) => s.type === 'sequence') ?? plan[0];
      return [{ buffer: fichierVoix.buffer, debut: (premiere?.debut ?? 0) + a.decalageFichier, volume: a.volumeVoix }];
    }
    if (a.mode !== 'synthese') return [];
    return plan.flatMap((s) => {
      const v = voix[s.cle];
      const texte = texteNarration(projet, s.cle);
      return v && texte && v.signature === signatureVoix(texte) ? [{ buffer: v.buffer, debut: s.debut + DEBUT_VOIX, volume: a.volumeVoix }] : [];
    });
  }, [projet, fichierVoix, plan, voix, signatureVoix]);

  const mixer = useCallback(
    () =>
      mixerAudio(total, {
        voix: pistesVoix(),
        musique: musique ? { buffer: musique.buffer, volume: projet.audio.volumeMusique } : undefined,
        jingleDebut: jingleDebut ? { buffer: jingleDebut.buffer, debut: 0, volume: projet.audio.volumeJingle } : undefined,
        jingleFin: jingleFin ? { buffer: jingleFin.buffer, volume: projet.audio.volumeJingle } : undefined,
      }),
    [total, pistesVoix, musique, jingleDebut, jingleFin, projet.audio.volumeMusique, projet.audio.volumeJingle],
  );

  // ---------------------------------------------------------------------------------------------------------------------------
  // Aperçu

  /** Fond d'écran de la vidéo (première image s'il s'agit d'un GIF ou d'une vidéo). */
  const fondImage = (): Dessinable | null => {
    const m = projet.fond ? medias.current.get(projet.fond) : undefined;
    return m ? imageApercu(m, 0) : null;
  };
  const contexteApercu = useCallback(
    (g = geometrie(L, H), enLecture = false): Contexte => {
      const utilisees = new Set<HTMLVideoElement>();
      const c: Contexte = {
        projet,
        plan,
        g,
        logo,
        fond: fondImage(),
        media: (k, emplacement, tau) => {
          const s = plan[k];
          const nom = mediasScene(projet, s)[emplacement];
          const m = nom ? medias.current.get(nom) : undefined;
          if (!m) return null;
          const [vitesse, boucle] = vitesseBoucle(projet, s);
          const ts = tempsMedia(tau, m.duree, vitesse, boucle);
          if (m.video) {
            utilisees.add(m.video);
            const v = m.video;
            v.playbackRate = vitesse;
            if (enLecture) {
              if (v.paused) void v.play().catch(() => undefined);
              if (Math.abs(v.currentTime - ts) > 0.35) v.currentTime = ts;
            } else {
              if (!v.paused) v.pause();
              if (Math.abs(v.currentTime - ts) > 0.04) v.currentTime = ts;
            }
          }
          return imageApercu(m, ts);
        },
      };
      // Les vidéos hors de l'image s'arrêtent.
      queueMicrotask(() => {
        for (const m of medias.current.values()) if (m.video && !utilisees.has(m.video) && !m.video.paused) m.video.pause();
      });
      return c;
    },
    [projet, plan, logo, L, H],
  );

  const dessinerApercu = useCallback(
    (t: number, enLecture: boolean) => {
      const cv = canevas.current;
      if (!cv) return;
      const w = Math.round(L * echelleApercu);
      const h = Math.round(H * echelleApercu);
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
      }
      if (!tampons.current || tampons.current.a.width !== w || tampons.current.a.height !== h) tampons.current = creerTampons(w, h);
      dessinerImage(cv.getContext('2d')!, contexteApercu(geometrie(L, H), enLecture), t, tampons.current, echelleApercu);
    },
    [L, H, echelleApercu, contexteApercu],
  );

  const tempsRef = useRef(0);
  tempsRef.current = temps;
  useEffect(() => {
    if (!lecture) dessinerApercu(Math.min(temps, Math.max(0, total - 0.001)), false);
  }, [lecture, temps, total, dessinerApercu, versionMedias, policesPretes]);

  // Les vidéos importées redessinent l'aperçu une fois positionnées.
  useEffect(() => {
    const rafraichir = () => {
      if (!lecture) dessinerApercu(Math.min(tempsRef.current, Math.max(0, total - 0.001)), false);
    };
    const videos = [...medias.current.values()].flatMap((m) => (m.video ? [m.video] : []));
    for (const v of videos) v.addEventListener('seeked', rafraichir);
    return () => {
      for (const v of videos) v.removeEventListener('seeked', rafraichir);
    };
  }, [versionMedias, lecture, total, dessinerApercu]);

  // Lecture : image par image avec le son mixé.
  const sonApercu = useRef<{ ctx: AudioContext; src: AudioBufferSourceNode } | null>(null);
  const arreterSon = () => {
    if (sonApercu.current) {
      try {
        sonApercu.current.src.stop();
      } catch {
        /* déjà arrêté */
      }
      void sonApercu.current.ctx.close();
      sonApercu.current = null;
    }
  };
  useEffect(() => {
    if (!lecture) return;
    let actif = true;
    let id = 0;
    const depart = tempsRef.current >= total - 0.05 ? 0 : tempsRef.current;
    void (async () => {
      let t0 = performance.now();
      try {
        const son = await mixer();
        if (!actif) return;
        if (son) {
          const ctx = new AudioContext();
          const src = ctx.createBufferSource();
          src.buffer = son;
          src.connect(ctx.destination);
          src.start(0, depart);
          sonApercu.current = { ctx, src };
        }
      } catch {
        /* aperçu sans le son */
      }
      t0 = performance.now();
      let dernier = 0;
      const boucle = () => {
        if (!actif) return;
        const t = depart + (performance.now() - t0) / 1000;
        if (t >= total) {
          setTemps(total);
          setLecture(false);
          return;
        }
        dessinerApercu(t, true);
        if (t - dernier > 0.1) {
          dernier = t;
          setTemps(t);
        }
        id = requestAnimationFrame(boucle);
      };
      id = requestAnimationFrame(boucle);
    })();
    return () => {
      actif = false;
      cancelAnimationFrame(id);
      arreterSon();
      for (const m of medias.current.values()) m.video?.pause();
    };
  }, [lecture, total, mixer, dessinerApercu]);

  // ---------------------------------------------------------------------------------------------------------------------------
  // Fichiers importés

  /**
   * Importe des fichiers. `cible` : la scène (et l'emplacement) qui reçoit le premier. Les autres vont dans les séquences sans image, à partir
   * de celle qui est choisie, puis dans de nouvelles séquences. Un fichier qui manquait à un projet rouvert reprend sa place.
   */
  async function ajouterFichiers(liste: FileList | File[] | null, cible?: { cle: string; champ?: 'media' | 'media2' }) {
    const fichiers = Array.from(liste ?? []);
    if (!fichiers.length) return;
    setErreur(null);
    const erreurs: string[] = [];
    const prets: MediaStudio[] = [];
    for (const f of fichiers) {
      try {
        // Même nom et même taille : fichier déjà importé. Même nom, autre contenu : numéroté.
        let nom = f.name;
        for (let n = 2; medias.current.has(nom) && medias.current.get(nom)!.fichier.size !== f.size; n++) nom = `${f.name} (${n})`;
        let m = medias.current.get(nom);
        if (!m) {
          m = await chargerMedia(f, nom);
          medias.current.set(nom, m);
          void garderFichier(nom, f);
        }
        prets.push(m);
      } catch (e) {
        erreurs.push((e as Error).message);
      }
    }
    const dureeDe = (m: MediaStudio) => Math.round(Math.min(15, Math.max(4, m.duree)) * 10) / 10;
    const placer = (p: ProjetStudio): { projet: ProjetStudio; choix: string | null } => {
      let q = p;
      let choix: string | null = null;
      let reste = prets;
      if (cible && reste.length) {
        const [m, ...suite] = reste;
        reste = suite;
        choix = cible.cle;
        const champMedia = cible.champ ?? 'media';
        if (cible.cle === 'couverture') q = { ...q, couverture: { ...q.couverture, media: m.nom } };
        else if (cible.cle === 'conclusion') q = { ...q, conclusion: { ...q.conclusion, media: m.nom } };
        else q = { ...q, sequences: q.sequences.map((s) => (s.id === cible.cle ? { ...s, [champMedia]: m.nom, ...(champMedia === 'media' && m.type !== 'image' ? { duree: dureeDe(m) } : {}) } : s)) };
      }
      const sequences = [...q.sequences];
      const depart = Math.max(0, sequences.findIndex((s) => s.id === selection));
      const ordre = sequences.map((_, k) => (k + depart) % sequences.length);
      for (const m of reste) {
        const utilises = new Set([q.couverture.media, q.conclusion.media, ...sequences.flatMap((s) => [s.media, s.media2])]);
        if (utilises.has(m.nom)) continue;
        const k = ordre.find((r) => !sequences[r].media || (sequences[r].cadrage === 'cote' && !sequences[r].media2));
        if (k === undefined) sequences.push(nouvelleSequence({ media: m.nom, ...(m.type !== 'image' ? { duree: dureeDe(m) } : {}) }));
        else if (!sequences[k].media) sequences[k] = { ...sequences[k], media: m.nom, ...(m.type !== 'image' ? { duree: dureeDe(m) } : {}) };
        else sequences[k] = { ...sequences[k], media2: m.nom };
        choix ??= sequences[k ?? sequences.length - 1].id;
      }
      return { projet: { ...q, sequences }, choix };
    };
    if (prets.length) {
      const { choix } = placer(projet);
      setProjet((p) => placer(p).projet);
      // Les séquences créées ont un identifiant propre à chaque calcul : on ne choisit que celles qui existaient déjà.
      if (choix && (cible || projet.sequences.some((s) => s.id === choix))) allerA(choix);
    }
    setVersionMedias((v) => v + 1);
    if (erreurs.length) setErreur(erreurs.join(' '));
  }

  function retirerMedia(nom: string) {
    const m = medias.current.get(nom);
    if (m) liberer(m);
    medias.current.delete(nom);
    void oublierFichier(nom);
    setVersionMedias((v) => v + 1);
  }

  // Bibliothèque : fonds dessinés à la taille de la vidéo et photos gardées dans ce navigateur, chargés dès qu'un projet les utilise.
  const [photos, setPhotos] = useState<PhotoPerso[]>([]);
  const majPhotos = useCallback(() => {
    void listerPhotos()
      .then(setPhotos)
      .catch(() => setPhotos([]));
  }, []);
  useEffect(() => majPhotos(), [majPhotos]);
  const formatFonds = useRef(new Map<string, string>());
  const nomsBiblio = useMemo(
    () => [...new Set([projet.fond, projet.couverture.media, projet.conclusion.media, ...projet.sequences.flatMap((s) => [s.media, s.media2])])].filter((n) => n.startsWith(PREFIXE_FOND) || n.startsWith(PREFIXE_PHOTO)),
    [projet.fond, projet.couverture.media, projet.conclusion.media, projet.sequences],
  );
  useEffect(() => {
    let actif = true;
    const cleFormat = `${L}x${H}`;
    void (async () => {
      let change = false;
      for (const nom of nomsBiblio) {
        try {
          if (nom.startsWith(PREFIXE_FOND)) {
            if (medias.current.has(nom) && formatFonds.current.get(nom) === cleFormat) continue;
            const c = await dessinerFond(nom.slice(PREFIXE_FOND.length), L, H);
            if (!actif) return;
            medias.current.set(nom, mediaImage(nom, c, L, H));
            formatFonds.current.set(nom, cleFormat);
            change = true;
          } else if (!medias.current.has(nom)) {
            const photo = await lirePhoto(nom.slice(PREFIXE_PHOTO.length));
            if (!photo || !actif) continue;
            const bm = await createImageBitmap(photo.blob);
            medias.current.set(nom, mediaImage(nom, bm, bm.width, bm.height, new File([photo.blob], photo.nom, { type: photo.blob.type })));
            change = true;
          }
        } catch (e) {
          if (actif) setErreur((e as Error).message);
        }
      }
      if (change && actif) setVersionMedias((v) => v + 1);
    })();
    return () => {
      actif = false;
    };
  }, [nomsBiblio, L, H]);

  const listeMedias = useMemo(() => [...medias.current.values()], [versionMedias]); // eslint-disable-line react-hooks/exhaustive-deps
  const manquants = useMemo(() => {
    const noms = new Set<string>();
    for (const s of plan) for (const n of mediasScene(projet, s)) if (n && !medias.current.has(n)) noms.add(n);
    if (projet.fond && !medias.current.has(projet.fond)) noms.add(projet.fond);
    return [...noms];
  }, [plan, projet, versionMedias]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------------------------------------------------------------------
  // Séquences

  function deplacer(id: string, vers: number) {
    setProjet((p) => {
      const i = p.sequences.findIndex((s) => s.id === id);
      if (i < 0) return p;
      const seqs = [...p.sequences];
      const [s] = seqs.splice(i, 1);
      seqs.splice(Math.max(0, Math.min(seqs.length, vers)), 0, s);
      return { ...p, sequences: seqs };
    });
  }
  function dupliquer(id: string) {
    const nouvelle = { id: nouvelId() };
    setProjet((p) => {
      const i = p.sequences.findIndex((s) => s.id === id);
      if (i < 0) return p;
      const seqs = [...p.sequences];
      seqs.splice(i + 1, 0, { ...p.sequences[i], ...nouvelle });
      return { ...p, sequences: seqs };
    });
    setSelection(nouvelle.id);
  }
  function supprimer(id: string) {
    setProjet((p) => ({ ...p, sequences: p.sequences.filter((s) => s.id !== id) }));
    setSelection('couverture');
  }
  function ajouterSequence() {
    const s = nouvelleSequence({ titre: 'Nouvelle séquence' });
    setProjet((p) => ({ ...p, sequences: [...p.sequences, s] }));
    setSelection(s.id);
  }
  function allerA(cle: string) {
    setSelection(cle);
    const s = plan.find((x) => x.cle === cle);
    if (s) {
      setLecture(false);
      setTemps(Math.min(s.debut + Math.min(1.2, s.duree * 0.6), total));
    }
  }

  // ---------------------------------------------------------------------------------------------------------------------------
  // Voix

  async function genererVoix() {
    setErreur(null);
    const a = projet.audio;
    const surPc = a.voixId.startsWith(PREFIXE_VOIX_PC);
    const aFaire = plan.map((s) => ({ cle: s.cle, texte: texteNarration(projet, s.cle).trim() })).filter((x) => x.texte && voix[x.cle]?.signature !== signatureVoix(x.texte));
    if (aFaire.length === 0) {
      setInfo(plan.some((s) => texteNarration(projet, s.cle).trim()) ? 'Les voix sont déjà à jour.' : 'Écrivez d’abord le texte à lire dans chaque séquence (champ « Texte lu par la voix »).');
      return;
    }
    try {
      for (const [i, x] of aFaire.entries()) {
        setVoixEnCours(`${i + 1} / ${aFaire.length}`);
        let rep: Response;
        if (surPc) {
          try {
            rep = await fetch(VOIX_PC_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texte: texteVoix(x.texte), voix: a.voixId.slice(PREFIXE_VOIX_PC.length), vitesse: a.vitesse }) });
          } catch {
            throw new Error('Le service de voix de ce PC ne répond pas : lancez « Voix Chatterbox » sur le bureau, puis réessayez.');
          }
          if (!rep.ok) throw new Error(((await rep.json().catch(() => null)) as { detail?: string } | null)?.detail ?? 'La voix n’a pas pu être générée sur ce PC.');
        } else {
          rep = await fetch('/api/carte-meteo/voix/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texte: x.texte, voix: a.voixId, vitesse: a.vitesse }) });
          if (!rep.ok) throw new Error(((await rep.json().catch(() => null)) as { erreur?: string } | null)?.erreur ?? 'La voix n’a pas pu être générée.');
        }
        const ac = new AudioContext();
        const buffer = await ac.decodeAudioData(await rep.arrayBuffer());
        void ac.close();
        setVoix((v) => ({ ...v, [x.cle]: { signature: signatureVoix(x.texte), buffer } }));
      }
      setInfo('Voix générées.');
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setVoixEnCours(null);
    }
  }

  /** Voix enregistrée, musique et jingles : gardés dans le navigateur (« son:… ») pour être retrouvés à la réouverture. */
  const poserSon = (role: RoleSon) => (s: Son | null) => {
    ({ voix: setFichierVoix, musique: setMusique, debut: setJingleDebut, fin: setJingleFin })[role](s);
    if (!s) void oublierFichier(`son:${role}`);
  };
  async function chargerSon(f: File | undefined, role: RoleSon) {
    if (!f) return;
    setErreur(null);
    try {
      poserSon(role)({ nom: f.name, buffer: await decoderAudio(f) });
      void garderFichier(`son:${role}`, f);
    } catch (e) {
      setErreur((e as Error).message);
    }
  }

  // ---------------------------------------------------------------------------------------------------------------------------
  // Exports

  /** Image fixe (couverture, miniature) dessinée à l'instant `t` dans un format donné. */
  function imageFixe(t: number, l: number, h: number, sortieL = l, sortieH = h): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = l;
    c.height = h;
    dessinerImage(c.getContext('2d')!, contexteApercu(geometrie(l, h)), t, creerTampons(l, h), 1);
    if (sortieL === l && sortieH === h) return c;
    const r = document.createElement('canvas');
    r.width = sortieL;
    r.height = sortieH;
    const x = r.getContext('2d')!;
    x.imageSmoothingQuality = 'high';
    x.drawImage(c, 0, 0, sortieL, sortieH);
    return r;
  }
  const tempsCouverture = () => {
    const s = plan.find((x) => x.type === 'couverture');
    return s ? s.debut + s.duree * 0.8 : temps;
  };
  function exporterImage(miniature: boolean) {
    const c = miniature ? imageFixe(tempsCouverture(), 1920, 1080, 1280, 720) : imageFixe(temps, L, H);
    c.toBlob((b) => b && telechargerBlob(b, `${miniature ? 'miniature-youtube' : 'image'}-${slug(projet.nom)}.png`), 'image/png');
  }

  async function exporterVideo(type: SortieVideo) {
    setErreur(null);
    setInfo(null);
    if (manquants.length) {
      setErreur(`Fichiers manquants : ${manquants.join(', ')}. Ajoutez-les (même nom) ou retirez-les des séquences avant d’exporter.`);
      return;
    }
    if (plan.length === 0) {
      setErreur('La vidéo est vide : ajoutez au moins une séquence.');
      return;
    }
    setLecture(false);
    setExportEnCours(true);
    annulerExport.current = false;
    setProgres(0);
    const k4 = projet.qualite === '4k' && type === 'mp4';
    const echelle = k4 ? 2 : 1;
    const W = L * echelle;
    const Hh = H * echelle;
    const fps = projet.fps;
    const debit = k4 ? 40_000_000 : 10_000_000;
    const lecteurs = new Map<string, LecteurVideo>();
    const tampons = creerTampons(W, Hh);
    const images = new Map<string, Dessinable | null>();
    const c: Contexte = { projet, plan, g: geometrie(L, H), logo, fond: fondImage(), media: (k, e) => images.get(`${k}:${e}`) ?? null };
    const dessinerInstant = async (ctx: CanvasRenderingContext2D, t: number) => {
      if (annulerExport.current) throw new Error('Export annulé.');
      const v = scenesVisibles(plan, t);
      images.clear();
      for (const { k, tau } of [{ k: v.k, tau: v.tau }, ...(v.avant ? [v.avant] : [])]) {
        const s = plan[k];
        const [vitesse, boucle] = vitesseBoucle(projet, s);
        for (const [e, nom] of mediasScene(projet, s).entries()) {
          const m = nom ? medias.current.get(nom) : undefined;
          if (!m) continue;
          const ts = tempsMedia(tau, m.duree, vitesse, boucle);
          if (m.type === 'video') {
            const cle = `${k}:${e}`;
            let lecteur = lecteurs.get(cle);
            if (!lecteur) lecteurs.set(cle, (lecteur = new LecteurVideo(m.fichier)));
            images.set(cle, await lecteur.image(ts));
          } else images.set(`${k}:${e}`, imageApercu(m, ts));
        }
      }
      dessinerImage(ctx, c, t, tampons, echelle);
    };
    try {
      if (type === 'gif') {
        const blob = await encoderGifAnime(total, W, Hh, dessinerInstant, { progres: setProgres });
        telechargerBlob(blob, `studio-meteo-${slug(projet.nom)}-${projet.format}.gif`);
        setInfo(`GIF exporté : ${hms(total)}, sans son, ${(blob.size / 1e6).toFixed(1).replace('.', ',')} Mo.`);
        return;
      }
      if (!(await canEncodeVideo('avc', { width: W, height: Hh, bitrate: debit }).catch(() => false))) {
        throw new Error(k4 ? 'Ce navigateur ne sait pas encoder en 4K : choisissez Full HD.' : 'Ce navigateur ne sait pas créer de MP4 (H.264). Essayez Chrome ou Edge à jour.');
      }
      const son = await mixer();
      const sortieMp4 = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
      const cv = document.createElement('canvas');
      cv.width = W;
      cv.height = Hh;
      const ctx = cv.getContext('2d')!;
      const source = new CanvasSource(cv, { codec: 'avc', bitrate: debit, keyFrameInterval: 2 });
      sortieMp4.addVideoTrack(source, { frameRate: fps });
      let sourceAudio: AudioBufferSource | null = null;
      if (son) {
        const codec = (await canEncodeAudio('aac').catch(() => false)) ? 'aac' : 'opus';
        sourceAudio = new AudioBufferSource({ codec, bitrate: 192_000 });
        sortieMp4.addAudioTrack(sourceAudio);
      }
      await sortieMp4.start();
      if (sourceAudio && son) {
        await sourceAudio.add(son);
        sourceAudio.close();
      }
      const nb = Math.max(1, Math.round(total * fps));
      for (let n = 0; n < nb; n++) {
        const t = n / fps;
        await dessinerInstant(ctx, t);
        await source.add(t, 1 / fps);
        if (n % 5 === 0) {
          setProgres(n / nb);
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      source.close();
      await sortieMp4.finalize();
      const blob = new Blob([sortieMp4.target.buffer!], { type: 'video/mp4' });
      telechargerBlob(blob, `studio-meteo-${slug(projet.nom)}-${projet.format}-${k4 ? '4k' : 'hd'}.mp4`);
      setInfo(`Vidéo exportée : ${hms(total)}, ${W}×${Hh}, ${(blob.size / 1e6).toFixed(1)} Mo.`);
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      for (const l of lecteurs.values()) await l.fermer().catch(() => undefined);
      setExportEnCours(false);
      setProgres(0);
    }
  }

  // Texte de la voix off rédigé par l'IA d'après les images de chaque partie et sa durée (≈ 2,6 mots par seconde à la vitesse ×1).
  const [redactionEnCours, setRedactionEnCours] = useState(false);
  /** Débit réel de la voix choisie (mots par seconde) mesuré sur les voix déjà générées ; à défaut, 2,6 mots par seconde à la vitesse ×1. */
  const motsParSeconde = useMemo(() => {
    let mots = 0;
    let duree = 0;
    for (const [cle, v] of Object.entries(voix)) {
      const texte = texteNarration(projet, cle).trim();
      if (texte && v.signature === signatureVoix(texte)) {
        mots += texte.split(/\s+/).length;
        duree += v.buffer.duration;
      }
    }
    return mots >= 15 && duree > 0 ? mots / duree : 2.6 * projet.audio.vitesse;
  }, [voix, projet, signatureVoix]);
  async function redigerNarrations() {
    if (redactionEnCours) return;
    const { scenes } = planifier(projet);
    if (!scenes.length) return;
    if (scenes.some((s) => texteNarration(projet, s.cle).trim()) && !window.confirm('Remplacer les textes de voix off déjà écrits ?')) return;
    setErreur(null);
    setInfo(null);
    setRedactionEnCours(true);
    try {
      // Le serveur refuse les demandes de plus d'environ 1 Mo : les images sont réduites jusqu'à tenir dans 900 Ko au total.
      let cote = 1100;
      let qualite = 0.72;
      const construire = () => scenes.map((sc) => {
        const q = sc.type === 'sequence' ? projet.sequences[sc.rang] : null;
        const noms = sc.type === 'couverture' ? [projet.couverture.media] : sc.type === 'conclusion' ? [projet.conclusion.media] : [q?.media ?? '', q?.media2 ?? ''];
        const images = noms.flatMap((n) => {
          const m = n && !n.startsWith(PREFIXE_FOND) ? medias.current.get(n) : undefined;
          const i = m ? imagePourIA(m, cote, qualite) : null;
          return i ? [i] : [];
        });
        const utile = Math.max(0, sc.duree - DEBUT_VOIX - 0.25);
        return {
          cle: sc.cle,
          type: sc.type,
          titre: sc.type === 'couverture' ? projet.couverture.titre : sc.type === 'conclusion' ? projet.conclusion.titre : (q?.titre ?? ''),
          texte: sc.type === 'couverture' ? projet.couverture.sousTitre : sc.type === 'conclusion' ? projet.conclusion.texte : (q?.texte ?? ''),
          duree: sc.duree,
          mots: Math.max(5, Math.round(utile * motsParSeconde)),
          images,
        };
      });
      let corps = construire();
      while (JSON.stringify(corps).length > 900_000 && cote > 420) {
        cote = Math.round(cote * 0.82);
        qualite = Math.max(0.5, qualite - 0.04);
        corps = construire();
      }
      const contexte = [projet.nom, projet.mention, projet.region, projet.couverture.periode, projet.couverture.zone].filter(Boolean).join(', ');
      const rep = await fetch('/api/carte-meteo/studio-narration/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contexte, scenes: corps }) });
      const json = (await rep.json().catch(() => null)) as { narrations?: Record<string, string>; erreur?: string } | null;
      if (rep.status === 413) throw new Error('Trop d’images pour une seule demande. Réduisez le nombre de séquences ou rédigez en deux fois.');
      if (!rep.ok || !json?.narrations) throw new Error(json?.erreur ?? 'Rédaction impossible pour le moment.');
      const n = json.narrations;
      maj((p) => ({
        ...p,
        couverture: n.couverture ? { ...p.couverture, narration: n.couverture } : p.couverture,
        conclusion: n.conclusion ? { ...p.conclusion, narration: n.conclusion } : p.conclusion,
        sequences: p.sequences.map((s) => (n[s.id] ? { ...s, narration: n[s.id] } : s)),
      }));
      setInfo('Texte de la voix off rédigé : relisez-le, corrigez-le si besoin, puis générez les voix.');
    } catch (e) {
      setErreur((e as Error).message || 'Rédaction impossible pour le moment.');
    } finally {
      setRedactionEnCours(false);
    }
  }

  function enregistrerProjet() {
    telechargerBlob(new Blob([JSON.stringify(projet, null, 2)], { type: 'application/json' }), `projet-${slug(projet.nom)}.json`);
  }
  async function ouvrirProjet(f: File | undefined) {
    if (!f) return;
    try {
      const p = lireProjet(JSON.parse(await f.text()));
      if (!p) throw new Error();
      setProjet(p);
      setSelection(p.couverture.actif ? 'couverture' : (p.sequences[0]?.id ?? 'couverture'));
      setTemps(0);
      setInfo('Projet ouvert. Ajoutez les fichiers indiqués comme manquants (même nom) : ils reprennent leur place.');
    } catch {
      setErreur(`${f.name} : ce n’est pas un projet du studio vidéo.`);
    }
  }
  function enregistrerModele() {
    const nom = window.prompt('Nom du modèle :', projet.nom);
    if (!nom) return;
    const liste = [...mesModeles.filter((m) => m.nom !== nom), { nom, projet: { ...projet, nom } }];
    setMesModeles(liste);
    localStorage.setItem(CLE_MODELES, JSON.stringify(liste));
    setInfo(`Modèle « ${nom} » enregistré dans ce navigateur.`);
  }
  const [gererModeles, setGererModeles] = useState(false);
  function sauverModeles(liste: { nom: string; projet: ProjetStudio }[]) {
    setMesModeles(liste);
    localStorage.setItem(CLE_MODELES, JSON.stringify(liste));
  }
  function renommerModele(nom: string) {
    const nouveau = window.prompt('Nouveau nom du modèle :', nom)?.trim();
    if (!nouveau || nouveau === nom) return;
    if (mesModeles.some((m) => m.nom === nouveau) && !window.confirm(`Un modèle « ${nouveau} » existe déjà : le remplacer ?`)) return;
    sauverModeles([...mesModeles.filter((m) => m.nom !== nouveau).map((m) => (m.nom === nom ? { nom: nouveau, projet: { ...m.projet, nom: nouveau } } : m))]);
  }
  function supprimerModele(nom: string) {
    if (window.confirm(`Supprimer le modèle « ${nom} » ?`)) sauverModeles(mesModeles.filter((m) => m.nom !== nom));
  }
  function appliquerModele(id: string) {
    if (!id) return;
    if (projet.sequences.some((s) => s.media) && !window.confirm('Remplacer les séquences actuelles par celles du modèle ?')) return;
    if (id.startsWith('mien:')) {
      const m = mesModeles.find((x) => x.nom === id.slice(5));
      const p = m && lireProjet(m.projet);
      if (p) setProjet({ ...p, sequences: p.sequences.map((s) => ({ ...s, id: nouvelId() })) });
    } else {
      const m = MODELES_STUDIO.find((x) => x.id === id);
      if (m) setProjet((p) => m.appliquer(p));
    }
    setSelection('couverture');
    setTemps(0);
  }

  // ---------------------------------------------------------------------------------------------------------------------------
  // Rendu

  const seqChoisie = projet.sequences.find((s) => s.id === selection);
  const nomsMedias = listeMedias.map((m) => m.nom);
  const choixMedia = (valeur: string, poser: (v: string) => void) => (
    <select className={`${champ} max-w-[16rem]`} value={valeur} onChange={(e) => poser(e.target.value)}>
      <option value="">(aucun)</option>
      {valeur && !nomsMedias.includes(valeur) && <option value={valeur}>⚠ {libelleMedia(valeur)} (à ajouter)</option>}
      {nomsMedias.map((n) => (
        <option key={n} value={n}>
          {libelleMedia(n)}
        </option>
      ))}
    </select>
  );
  const vignetteDe = (nom: string) => (nom ? medias.current.get(nom)?.vignette : undefined);
  const narration = projet.audio.mode === 'synthese';

  return (
    <div
      className="grid gap-4"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          void ajouterFichiers(e.dataTransfer.files);
        }
      }}
    >
      {/* Barre du projet */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-3">
        <label className="text-sm">
          <span className="mb-1 block font-medium">Projet</span>
          <input className={`${champ} w-56`} value={projet.nom} onChange={(e) => maj((p) => ({ ...p, nom: e.target.value }))} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Modèle</span>
          <select className={champ} value="" onChange={(e) => appliquerModele(e.target.value)}>
            <option value="">Choisir un modèle…</option>
            {MODELES_STUDIO.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nom}
              </option>
            ))}
            {mesModeles.length > 0 && (
              <optgroup label="Mes modèles">
                {mesModeles.map((m) => (
                  <option key={m.nom} value={`mien:${m.nom}`}>
                    {m.nom}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <button className={bouton} onClick={enregistrerModele}>
          💾 Enregistrer comme modèle
        </button>
        {mesModeles.length > 0 && (
          <button className={bouton} aria-pressed={gererModeles} onClick={() => setGererModeles((v) => !v)}>
            🗂️ Gérer mes modèles ({mesModeles.length})
          </button>
        )}
        <button className={bouton} onClick={enregistrerProjet}>
          ⬇️ Projet (JSON)
        </button>
        <label className={`${bouton} cursor-pointer`}>
          📂 Ouvrir un projet
          <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => void ouvrirProjet(e.target.files?.[0])} />
        </label>
        <button
          className={bouton}
          onClick={() => {
            if (window.confirm('Repartir d’un projet vide ?')) {
              setProjet(projetVide());
              setTemps(0);
              setSelection('couverture');
            }
          }}
        >
          Nouveau
        </button>
      </div>

      {gererModeles && mesModeles.length > 0 && (
        <div className="rounded-xl border border-border bg-surface p-3 text-sm">
          <h2 className="mb-2 font-bold">Mes modèles</h2>
          <ul className="grid gap-1.5">
            {mesModeles.map((m) => (
              <li key={m.nom} className="flex flex-wrap items-center gap-2">
                <span className="min-w-48 flex-1 truncate font-medium">{m.nom}</span>
                <button className={bouton} onClick={() => appliquerModele(`mien:${m.nom}`)}>
                  Utiliser
                </button>
                <button className={bouton} onClick={() => renommerModele(m.nom)}>
                  ✏️ Renommer
                </button>
                <button className={`${bouton} text-danger`} onClick={() => supprimerModele(m.nom)}>
                  🗑️ Effacer
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {erreur && <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{erreur}</p>}
      {info && !erreur && <p className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-muted">{info}</p>}

      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_420px]">
        {/* Aperçu */}
        <div className="min-w-0">
          <div className="flex justify-center rounded-xl bg-black p-2">
            <canvas ref={canevas} {...clicPause(lecture, () => setLecture((v) => !v), !exportEnCours && plan.length > 0)} className="h-auto max-h-[70vh] w-auto max-w-full" style={{ aspectRatio: `${L} / ${H}` }} />
          </div>
          <div className="mt-2 flex items-center gap-3">
            <button className={boutonFort} onClick={() => setLecture((l) => !l)} disabled={exportEnCours || plan.length === 0}>
              {lecture ? '⏸ Pause' : '▶ Lecture'}
            </button>
            <input
              type="range"
              min={0}
              max={Math.max(0.1, total)}
              step={0.05}
              value={Math.min(temps, total)}
              onChange={(e) => {
                setLecture(false);
                setTemps(Number(e.target.value));
              }}
              className="min-w-0 flex-1"
            />
            <span className="w-28 text-right text-sm tabular-nums text-muted">
              {hms(Math.min(temps, total))} / {hms(total)}
            </span>
          </div>

          {/* Frise */}
          <div className="mt-3 overflow-x-auto pb-2">
            <div className="flex gap-1.5">
              {plan.map((s) => {
                const seq = s.type === 'sequence' ? projet.sequences[s.rang] : null;
                const nom = mediasScene(projet, s)[0];
                const vign = vignetteDe(nom);
                const actif = selection === s.cle;
                const enCours = temps >= s.debut && temps < s.debut + s.duree;
                const page = seq ? pageCarte(seq.titre) : null;
                return (
                  <div
                    key={s.cle}
                    className="relative shrink-0"
                    onDrop={(e) => {
                      if (!e.dataTransfer.files.length) return;
                      e.preventDefault();
                      e.stopPropagation();
                      void ajouterFichiers(e.dataTransfer.files, { cle: s.cle });
                    }}
                  >
                  <button
                    draggable={!!seq}
                    onDragStart={(e) => {
                      if (!seq) return;
                      setGlisse(seq.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (glisse && seq) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      if (glisse && seq) {
                        e.preventDefault();
                        e.stopPropagation();
                        deplacer(glisse, s.rang);
                        setGlisse(null);
                      }
                    }}
                    onDragEnd={() => setGlisse(null)}
                    onClick={() => allerA(s.cle)}
                    className={`relative block overflow-hidden rounded-lg border-2 text-left text-xs ${actif ? 'border-[#c8102e]' : 'border-border'} ${enCours ? 'ring-2 ring-[#d4af37]' : ''}`}
                    style={{ width: Math.max(96, Math.min(320, s.duree * 22)) }}
                    title={seq ? 'Glisser pour déplacer' : undefined}
                  >
                    <div className="h-14 w-full bg-[#0b1a3a] bg-cover bg-center" style={vign ? { backgroundImage: `url(${vign})` } : undefined}>
                      {nom && !medias.current.has(nom) && <span className="absolute left-1 top-1 rounded bg-danger px-1 text-[10px] text-white">manquant</span>}
                    </div>
                    <div className="truncate px-1.5 py-1 font-medium">
                      {s.type === 'couverture' ? '🎬 Couverture' : s.type === 'conclusion' ? '🏁 Conclusion' : `${s.rang + 1}. ${seq?.titre || seq?.texte || 'Séquence'}`}
                    </div>
                    <div className="px-1.5 pb-1 text-muted">
                      {s.duree.toFixed(1)} s{seq ? ` · ${TRANSITIONS[seq.transition].split(' ')[0].toLowerCase()}` : ''}
                    </div>
                  </button>
                  {!nom && (
                    <AjoutFichier className="absolute left-1.5 top-1.5 cursor-pointer rounded bg-white/90 px-1.5 py-0.5 text-[11px] font-semibold text-[#0b1a3a] hover:bg-white" titre="Choisir l’image, le GIF ou la vidéo de cette partie" ajouter={(f) => void ajouterFichiers(f, { cle: s.cle })}>
                      ➕ Image
                    </AjoutFichier>
                  )}
                  {page && (
                    <a href={page} target="_blank" rel="noopener" className="absolute left-1.5 top-[34px] rounded bg-[#c8102e] px-1.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#a50d1c]" title="Ouvrir la page des cartes Europe dans un nouvel onglet">
                      🗺️ Carte ↗
                    </a>
                  )}
                  </div>
                );
              })}
              <button onClick={ajouterSequence} className="w-24 shrink-0 rounded-lg border-2 border-dashed border-border text-sm text-muted hover:bg-surface-2">
                + Séquence
              </button>
            </div>
          </div>

          {/* Son et export, sous la vidéo */}
          <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
            {/* Son */}
            <section className="grid gap-2 rounded-xl border border-border bg-surface p-3 text-sm">
              <h2 className="text-base font-bold">Son</h2>
              <Champ nom="Voix off">
                <select className={champ} value={projet.audio.mode} onChange={(e) => maj((p) => ({ ...p, audio: { ...p.audio, mode: e.target.value as ProjetStudio['audio']['mode'] } }))}>
                  <option value="aucune">Aucune</option>
                  <option value="fichier">Fichier enregistré (un seul, sur toute la vidéo)</option>
                  <option value="synthese">Voix de synthèse (un texte par séquence)</option>
                </select>
              </Champ>
              {projet.audio.mode === 'fichier' && (
                <div className="flex flex-wrap items-end gap-3">
                  <label className={`${bouton} cursor-pointer`}>
                    🎙️ {fichierVoix ? fichierVoix.nom : 'Choisir le fichier de voix'}
                    <input type="file" accept="audio/*" className="hidden" onChange={(e) => void chargerSon(e.target.files?.[0], 'voix')} />
                  </label>
                  <Champ nom="Départ après la couverture (s)">
                    <input type="number" step={0.1} min={0} className={`${champ} w-20`} value={projet.audio.decalageFichier} onChange={(e) => maj((p) => ({ ...p, audio: { ...p.audio, decalageFichier: Math.max(0, Number(e.target.value) || 0) } }))} />
                  </Champ>
                  {fichierVoix && (
                    <button
                      className={bouton}
                      onClick={() => {
                        // Durées des séquences réparties pour finir avec la voix.
                        const n = projet.sequences.length;
                        if (!n) return;
                        const cible = fichierVoix.buffer.duration + projet.audio.decalageFichier + 1;
                        const actuel = projet.sequences.reduce((s, q) => s + q.duree, 0);
                        maj((p) => ({ ...p, sequences: p.sequences.map((q) => ({ ...q, duree: Math.max(1, Math.round(((q.duree * cible) / actuel) * 10) / 10) })) }));
                      }}
                    >
                      Caler les séquences sur la voix ({fichierVoix.buffer.duration.toFixed(1).replace('.', ',')} s)
                    </button>
                  )}
                </div>
              )}
              {projet.audio.mode === 'synthese' && (
                <div className="grid gap-2">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <Champ nom="Voix">
                      <select className={champ} value={projet.audio.voixId} onChange={(e) => maj((p) => ({ ...p, audio: { ...p.audio, voixId: e.target.value } }))}>
                        {VOIX_CHOIX.map(([id, nom]) => (
                          <option key={id} value={id}>
                            {nom}
                          </option>
                        ))}
                        {voixPc && voixPc.length > 0 && (
                          <optgroup label="Voix de ce PC (Chatterbox)">
                            {voixPc.map((nom) => (
                              <option key={nom} value={PREFIXE_VOIX_PC + nom}>
                                {nom}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </Champ>
                    <Champ nom="Vitesse">
                      <select className={champ} value={projet.audio.vitesse} onChange={(e) => maj((p) => ({ ...p, audio: { ...p.audio, vitesse: Number(e.target.value) } }))}>
                        {[0.9, 1, 1.05, 1.1, 1.15, 1.2].map((v) => (
                          <option key={v} value={v}>
                            ×{String(v).replace('.', ',')}
                          </option>
                        ))}
                      </select>
                    </Champ>
                  </div>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={projet.audio.calerSurVoix} onChange={(e) => maj((p) => ({ ...p, audio: { ...p.audio, calerSurVoix: e.target.checked } }))} /> Allonger les séquences pour laisser finir la voix
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <button className={bouton} disabled={redactionEnCours || !!voixEnCours} onClick={() => void redigerNarrations()} title="Lit les images de chaque partie et écrit un texte adapté à sa durée">
                      {redactionEnCours ? 'Rédaction en cours…' : '✍️ Rédiger le texte (IA)'}
                    </button>
                    <button className={boutonFort} disabled={!!voixEnCours} onClick={() => void genererVoix()}>
                      {voixEnCours ? `Génération ${voixEnCours}…` : '🎙️ Générer les voix'}
                    </button>
                    <a href="https://elevenlabs.io/app/voice-library" target="_blank" rel="noopener noreferrer" className="rounded-lg border border-border bg-surface px-3 py-2 font-medium hover:border-primary">
                      🎧 Voix ElevenLabs ↗
                    </a>
                    {voixPc === null && (
                      <button className="text-xs text-muted underline" onClick={() => void chercherVoixPc()}>
                        Chercher les voix de ce PC
                      </button>
                    )}
                  </div>
                  <AideVoixPc />
                  <details className="rounded-lg border border-border p-2" open={projet.couverture.narration.trim() !== '' || projet.sequences.some((q) => q.narration.trim() !== '')}>
                    <summary className="cursor-pointer font-medium">
                      Textes lus par la voix (toutes les parties)
                      {(() => {
                        const mots = [projet.couverture.actif ? projet.couverture.narration : '', ...projet.sequences.map((q) => q.narration), projet.conclusion.actif ? projet.conclusion.narration : ''].reduce((n, t) => n + (t.trim() ? t.trim().split(/\s+/).length : 0), 0);
                        return mots ? <span className="font-normal text-muted"> : environ {Math.round(mots / motsParSeconde)} s de voix pour {Math.round(total)} s de vidéo</span> : null;
                      })()}
                    </summary>
                    <div className="mt-2 grid gap-2">
                      {[
                        ...(projet.couverture.actif ? [{ cle: 'couverture', titre: 'Couverture', valeur: projet.couverture.narration, poser: (v: string) => maj((p) => ({ ...p, couverture: { ...p.couverture, narration: v } })) }] : []),
                        ...projet.sequences.map((q, i) => ({ cle: q.id, titre: `Séquence ${i + 1}${q.titre ? ` : ${q.titre}` : ''}`, valeur: q.narration, poser: (v: string) => majSeq(q.id, { narration: v }) })),
                        ...(projet.conclusion.actif ? [{ cle: 'conclusion', titre: 'Conclusion', valeur: projet.conclusion.narration, poser: (v: string) => maj((p) => ({ ...p, conclusion: { ...p.conclusion, narration: v } })) }] : []),
                      ].map((x) => {
                        const mots = x.valeur.trim() ? x.valeur.trim().split(/\s+/).length : 0;
                        return (
                          <label key={x.cle} className="grid gap-1">
                            <span className="text-xs font-medium">
                              {x.titre} <span className="font-normal text-muted">({mots} mots, environ {Math.round(mots / motsParSeconde)} s)</span>
                            </span>
                            <textarea className={champ} rows={3} value={x.valeur} onChange={(e) => x.poser(e.target.value)} placeholder="Ce que la voix off dit pendant cette partie" />
                          </label>
                        );
                      })}
                    </div>
                  </details>
                  <p className="text-xs text-muted">Le texte lu se saisit dans chaque séquence, ou se rédige d’après les images et les durées. Seules les voix modifiées sont régénérées.</p>
                </div>
              )}
              <div className="grid gap-1.5">
                <SonFichier nom="Musique de fond" son={musique} poser={poserSon('musique')} charger={(f) => void chargerSon(f, 'musique')} />
                <SonFichier nom="Jingle d’ouverture" son={jingleDebut} poser={poserSon('debut')} charger={(f) => void chargerSon(f, 'debut')} />
                <SonFichier nom="Jingle de fermeture" son={jingleFin} poser={poserSon('fin')} charger={(f) => void chargerSon(f, 'fin')} />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['volumeVoix', 'Voix'],
                    ['volumeMusique', 'Musique'],
                    ['volumeJingle', 'Jingles'],
                  ] as const
                ).map(([cle, nom]) => (
                  <label key={cle} className="text-xs">
                    <span className="mb-0.5 block text-muted">
                      {nom} {Math.round(projet.audio[cle] * 100)} %
                    </span>
                    <input type="range" min={0} max={1.5} step={0.05} value={projet.audio[cle]} onChange={(e) => maj((p) => ({ ...p, audio: { ...p.audio, [cle]: Number(e.target.value) } }))} className="w-full" />
                  </label>
                ))}
              </div>
            </section>

            {/* Export */}
            <section className="grid gap-2 rounded-xl border border-border bg-surface p-3 text-sm">
              <h2 className="text-base font-bold">Export</h2>
              <div className="flex flex-wrap items-end gap-3">
                <Champ nom="Qualité">
                  <select className={champ} value={projet.qualite} onChange={(e) => maj((p) => ({ ...p, qualite: e.target.value as 'hd' | '4k' }))}>
                    <option value="hd">Full HD</option>
                    <option value="4k">4K (plus long)</option>
                  </select>
                </Champ>
                <Champ nom="Images / seconde">
                  <select className={champ} value={projet.fps} onChange={(e) => maj((p) => ({ ...p, fps: Number(e.target.value) as 25 | 30 }))}>
                    <option value={25}>25</option>
                    <option value={30}>30</option>
                  </select>
                </Champ>
              </div>
              {exportEnCours ? (
                <div className="flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded bg-surface-2">
                    <div className="h-full bg-[#c8102e]" style={{ width: `${Math.round(progres * 100)}%` }} />
                  </div>
                  <span className="tabular-nums">{Math.round(progres * 100)} %</span>
                  <button className={bouton} onClick={() => (annulerExport.current = true)}>
                    Annuler
                  </button>
                </div>
              ) : (
                <>
                  <button className={boutonFort} onClick={() => void exporterVideo('mp4')} disabled={plan.length === 0}>
                    🎞️ Exporter la vidéo MP4 ({hms(total)})
                  </button>
                  <button className={bouton} onClick={() => void exporterVideo('gif')} disabled={plan.length === 0} title="La même animation en GIF : en boucle, sans son, grand côté de 960 px au plus, 90 secondes au plus">
                    🖼 Exporter en GIF animé (sans son)
                  </button>
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <button className={bouton} onClick={() => exporterImage(true)} disabled={exportEnCours}>
                  🖼️ Miniature YouTube (1280×720)
                </button>
                <button className={bouton} onClick={() => exporterImage(false)} disabled={exportEnCours}>
                  📷 Image affichée (PNG)
                </button>
              </div>
            </section>
          </div>

          {/* Fichiers */}
          <div className="mt-2 rounded-xl border border-dashed border-border bg-surface p-3 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <label className={`${boutonFort} cursor-pointer`}>
                ➕ Ajouter des cartes, GIF, vidéos
                <input type="file" multiple accept={ACCEPT_MEDIAS} className="hidden" onChange={(e) => {
                  const f = Array.from(e.target.files ?? []);
                  e.target.value = '';
                  void ajouterFichiers(f);
                }} />
              </label>
              <span className="text-muted">ou glissez-les ici. Les fichiers remplissent d’abord les séquences sans image, dans l’ordre, puis en créent de nouvelles.</span>
            </div>
            {manquants.length > 0 && <p className="mt-2 text-danger">À ajouter pour ce projet : {manquants.join(', ')}</p>}
            {listeMedias.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {listeMedias.map((m) => (
                  <div key={m.nom} className="flex items-center gap-1.5 rounded border border-border px-1.5 py-1 text-xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.vignette} alt="" className="h-6 w-10 rounded object-cover" />
                    <span className="max-w-[12rem] truncate">{libelleMedia(m.nom)}</span>
                    <span className="text-muted">{m.type === 'image' ? `${m.w}×${m.h}` : `${m.type === 'gif' ? 'GIF' : 'vidéo'} ${m.duree.toFixed(1)} s`}</span>
                    <button className="text-muted hover:text-danger" onClick={() => retirerMedia(m.nom)} title="Retirer">
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Réglages */}
        <div className="grid content-start gap-3">
          {/* Élément choisi */}
          <section className="rounded-xl border border-border bg-surface p-3 text-sm">
            {selection === 'couverture' ? (
              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">🎬 Page de couverture</h2>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={projet.couverture.actif} onChange={(e) => maj((p) => ({ ...p, couverture: { ...p.couverture, actif: e.target.checked } }))} /> Affichée
                  </label>
                </div>
                <Champ nom="Photo ou image de fond">{choixMedia(projet.couverture.media, (v) => maj((p) => ({ ...p, couverture: { ...p.couverture, media: v } })))}</Champ>
                <Bibliotheque choisi={projet.couverture.media} choisir={(v) => maj((p) => ({ ...p, couverture: { ...p.couverture, media: v } }))} photos={photos} majPhotos={majPhotos} erreur={setErreur} />
                <Champ nom="Grand titre">
                  <input className={champ} value={projet.couverture.titre} onChange={(e) => maj((p) => ({ ...p, couverture: { ...p.couverture, titre: e.target.value } }))} />
                </Champ>
                <Champ nom="Sous-titre">
                  <input className={champ} value={projet.couverture.sousTitre} onChange={(e) => maj((p) => ({ ...p, couverture: { ...p.couverture, sousTitre: e.target.value } }))} />
                </Champ>
                <div className="grid grid-cols-2 gap-2">
                  <Champ nom="Période">
                    <input className={champ} placeholder="ex. du 18 au 20 décembre" value={projet.couverture.periode} onChange={(e) => maj((p) => ({ ...p, couverture: { ...p.couverture, periode: e.target.value } }))} />
                  </Champ>
                  <Champ nom="Zone">
                    <input className={champ} placeholder="ex. Pyrénées-Orientales" value={projet.couverture.zone} onChange={(e) => maj((p) => ({ ...p, couverture: { ...p.couverture, zone: e.target.value } }))} />
                  </Champ>
                </div>
                <Duree valeur={projet.couverture.duree} poser={(d) => maj((p) => ({ ...p, couverture: { ...p.couverture, duree: d } }))} />
                {narration && <Narration valeur={projet.couverture.narration} poser={(v) => maj((p) => ({ ...p, couverture: { ...p.couverture, narration: v } }))} />}
              </div>
            ) : selection === 'conclusion' ? (
              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">🏁 Page de conclusion</h2>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={projet.conclusion.actif} onChange={(e) => maj((p) => ({ ...p, conclusion: { ...p.conclusion, actif: e.target.checked } }))} /> Affichée
                  </label>
                </div>
                <Champ nom="Image de fond (assombrie)">{choixMedia(projet.conclusion.media, (v) => maj((p) => ({ ...p, conclusion: { ...p.conclusion, media: v } })))}</Champ>
                <Bibliotheque choisi={projet.conclusion.media} choisir={(v) => maj((p) => ({ ...p, conclusion: { ...p.conclusion, media: v } }))} photos={photos} majPhotos={majPhotos} erreur={setErreur} />
                <Champ nom="Titre">
                  <input className={champ} value={projet.conclusion.titre} onChange={(e) => maj((p) => ({ ...p, conclusion: { ...p.conclusion, titre: e.target.value } }))} />
                </Champ>
                <Champ nom="Texte">
                  <textarea className={champ} rows={2} value={projet.conclusion.texte} onChange={(e) => maj((p) => ({ ...p, conclusion: { ...p.conclusion, texte: e.target.value } }))} />
                </Champ>
                <Duree valeur={projet.conclusion.duree} poser={(d) => maj((p) => ({ ...p, conclusion: { ...p.conclusion, duree: d } }))} />
                {narration && <Narration valeur={projet.conclusion.narration} poser={(v) => maj((p) => ({ ...p, conclusion: { ...p.conclusion, narration: v } }))} />}
              </div>
            ) : seqChoisie ? (
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold">Séquence {projet.sequences.indexOf(seqChoisie) + 1}</h2>
                  <div className="flex gap-1">
                    <button className={bouton} title="Avancer" onClick={() => deplacer(seqChoisie.id, projet.sequences.indexOf(seqChoisie) - 1)}>
                      ←
                    </button>
                    <button className={bouton} title="Reculer" onClick={() => deplacer(seqChoisie.id, projet.sequences.indexOf(seqChoisie) + 1)}>
                      →
                    </button>
                    <button className={bouton} title="Dupliquer" onClick={() => dupliquer(seqChoisie.id)}>
                      ⧉
                    </button>
                    <button className={`${bouton} text-danger`} title="Supprimer" onClick={() => supprimer(seqChoisie.id)}>
                      🗑
                    </button>
                  </div>
                </div>
                <Champ nom="Image, GIF ou vidéo">{choixMedia(seqChoisie.media, (v) => majSeq(seqChoisie.id, { media: v }))}</Champ>
                <div className="flex flex-wrap items-center gap-2">
                  <AjoutFichier className={`${boutonFort} cursor-pointer`} ajouter={(f) => void ajouterFichiers(f, { cle: seqChoisie.id })}>
                    ➕ Ajouter une image
                  </AjoutFichier>
                  {pageCarte(seqChoisie.titre) && (
                    <a href={pageCarte(seqChoisie.titre)!} target="_blank" rel="noopener" className={bouton}>
                      🗺️ Ouvrir les cartes Europe ↗
                    </a>
                  )}
                </div>
                <Bibliotheque key={seqChoisie.id} choisi={seqChoisie.media} choisir={(v) => majSeq(seqChoisie.id, { media: v })} photos={photos} majPhotos={majPhotos} erreur={setErreur} />
                <div className="grid grid-cols-2 gap-2">
                  <Champ nom="Affichage">
                    <select className={champ} value={seqChoisie.cadrage} onChange={(e) => majSeq(seqChoisie.id, { cadrage: e.target.value as Cadrage })}>
                      {Object.entries(CADRAGES).map(([v, n]) => (
                        <option key={v} value={v}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </Champ>
                  <Champ nom="Transition d’entrée">
                    <select className={champ} value={seqChoisie.transition} onChange={(e) => majSeq(seqChoisie.id, { transition: e.target.value as TransitionStudio })}>
                      {Object.entries(TRANSITIONS).map(([v, n]) => (
                        <option key={v} value={v}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </Champ>
                </div>
                {seqChoisie.cadrage === 'cote' && (
                  <>
                    <Champ nom="Second média (à droite, ou en bas en vertical)">{choixMedia(seqChoisie.media2, (v) => majSeq(seqChoisie.id, { media2: v }))}</Champ>
                    <AjoutFichier className={`${bouton} w-fit cursor-pointer`} ajouter={(f) => void ajouterFichiers(f, { cle: seqChoisie.id, champ: 'media2' })}>
                      ➕ Ajouter la seconde image
                    </AjoutFichier>
                  </>
                )}
                <Champ nom={projet.titreFixe ? 'Titre du bandeau (remplacé par le titre permanent)' : 'Titre du bandeau (vide : celui de la séquence précédente)'}>
                  <input className={champ} value={seqChoisie.titre} disabled={!!projet.titreFixe} onChange={(e) => majSeq(seqChoisie.id, { titre: e.target.value })} />
                </Champ>
                <Champ nom="Texte secondaire">
                  <input className={champ} value={seqChoisie.texte} onChange={(e) => majSeq(seqChoisie.id, { texte: e.target.value })} />
                </Champ>
                <div className="flex flex-wrap items-end gap-3">
                  <Duree valeur={seqChoisie.duree} poser={(d) => majSeq(seqChoisie.id, { duree: d })} />
                  <Champ nom="Vigilance">
                    <select className={champ} value={seqChoisie.vigilance} onChange={(e) => majSeq(seqChoisie.id, { vigilance: e.target.value as Vigilance })}>
                      <option value="">aucune</option>
                      <option value="jaune">jaune</option>
                      <option value="orange">orange</option>
                      <option value="rouge">rouge</option>
                    </select>
                  </Champ>
                </div>
                {(() => {
                  const m = medias.current.get(seqChoisie.media);
                  if (!m || m.type === 'image') return null;
                  return (
                    <div className="flex flex-wrap items-end gap-3">
                      <Champ nom="Vitesse de lecture">
                        <select className={champ} value={seqChoisie.vitesse} onChange={(e) => majSeq(seqChoisie.id, { vitesse: Number(e.target.value) })}>
                          {[0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4].map((v) => (
                            <option key={v} value={v}>
                              ×{String(v).replace('.', ',')}
                            </option>
                          ))}
                        </select>
                      </Champ>
                      <label className="flex items-center gap-1.5 pb-1">
                        <input type="checkbox" checked={seqChoisie.boucle} onChange={(e) => majSeq(seqChoisie.id, { boucle: e.target.checked })} /> En boucle
                      </label>
                      <button className={bouton} onClick={() => majSeq(seqChoisie.id, { duree: Math.round((m.duree / seqChoisie.vitesse) * 10) / 10 })}>
                        Durée = {(m.duree / seqChoisie.vitesse).toFixed(1).replace('.', ',')} s
                      </button>
                    </div>
                  );
                })()}
                {narration && <Narration valeur={seqChoisie.narration} poser={(v) => majSeq(seqChoisie.id, { narration: v })} />}
              </div>
            ) : (
              <p className="text-muted">Choisissez un élément dans la frise.</p>
            )}
          </section>

          {/* Bandeau et format */}
          <section className="grid gap-2 rounded-xl border border-border bg-surface p-3 text-sm">
            <h2 className="text-base font-bold">Bandeau et format</h2>
            <div className="grid grid-cols-2 gap-2">
              <Champ nom="Format">
                <select className={champ} value={projet.format} onChange={(e) => maj((p) => ({ ...p, format: e.target.value as FormatStudio }))}>
                  {Object.entries(FORMATS_STUDIO).map(([v, f]) => (
                    <option key={v} value={v}>
                      {f.nom}
                    </option>
                  ))}
                </select>
              </Champ>
              <Champ nom="Style du bandeau">
                <select
                  className={champ}
                  value={projet.style}
                  onChange={(e) => {
                    const style = e.target.value as StyleBandeau;
                    maj((p) => {
                      const avant = STYLES_BANDEAU[p.style];
                      // Mention et région suivent le style tant qu'elles n'ont pas été modifiées à la main.
                      return {
                        ...p,
                        style,
                        mention: p.mention === avant.mention ? STYLES_BANDEAU[style].mention : p.mention,
                        region: p.region === avant.region ? STYLES_BANDEAU[style].region : p.region,
                      };
                    });
                  }}
                >
                  {Object.entries(STYLES_BANDEAU).map(([v, s]) => (
                    <option key={v} value={v}>
                      {s.nom}
                    </option>
                  ))}
                </select>
              </Champ>
              <Champ nom="Mention (bloc de gauche)">
                <input className={champ} list="studio-mentions" value={projet.mention} onChange={(e) => maj((p) => ({ ...p, mention: e.target.value }))} />
                <datalist id="studio-mentions">
                  {MENTIONS.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </Champ>
              <Champ nom="Région">
                <input className={champ} value={projet.region} onChange={(e) => maj((p) => ({ ...p, region: e.target.value }))} />
              </Champ>
            </div>
            {/en direct/i.test(projet.mention) && <p className="text-xs text-danger">« EN DIRECT » seulement pour une vraie diffusion en direct.</p>}
            <Champ nom="Titre permanent (vide : le titre change à chaque séquence)">
              <input className={champ} value={projet.titreFixe} onChange={(e) => maj((p) => ({ ...p, titreFixe: e.target.value }))} />
            </Champ>
            <Champ nom="Texte défilant (vide : aucun)">
              <input className={champ} value={projet.defilant} onChange={(e) => maj((p) => ({ ...p, defilant: e.target.value }))} />
            </Champ>
            <Champ nom="Fond d’écran de toute la vidéo">
              <div className="grid gap-2">
                {choixMedia(projet.fond, (v) => maj((p) => ({ ...p, fond: v })))}
                <Bibliotheque key="fond" choisi={projet.fond} choisir={(v) => maj((p) => ({ ...p, fond: v }))} photos={photos} majPhotos={majPhotos} erreur={setErreur} />
                {projet.fond && (
                  <label className="flex items-center gap-2 text-xs">
                    Assombrir le fond
                    <input type="range" min={0} max={0.7} step={0.05} value={projet.fondVoile} onChange={(e) => maj((p) => ({ ...p, fondVoile: Number(e.target.value) }))} />
                    {Math.round(projet.fondVoile * 100)} %
                  </label>
                )}
              </div>
            </Champ>
            <Champ nom="Logo">
              <select className={champ} value={projet.logoId} onChange={(e) => maj((p) => ({ ...p, logoId: e.target.value }))}>
                {LOGOS_PRESETS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nom}
                  </option>
                ))}
              </select>
            </Champ>
          </section>

        </div>
      </div>
    </div>
  );
}

/** Bouton qui ouvre le choix d'un fichier ; le même fichier peut être choisi deux fois de suite. */
function AjoutFichier({ className, titre, ajouter, children }: { className: string; titre?: string; ajouter: (f: File[]) => void; children: React.ReactNode }) {
  return (
    <label className={className} title={titre}>
      {children}
      <input
        type="file"
        accept={ACCEPT_MEDIAS}
        className="sr-only"
        onChange={(e) => {
          const f = Array.from(e.target.files ?? []);
          e.target.value = '';
          ajouter(f);
        }}
      />
    </label>
  );
}

function Champ({ nom, children }: { nom: string; children: React.ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1 text-sm">
      <span className="font-medium">{nom}</span>
      {children}
    </label>
  );
}

function Duree({ valeur, poser }: { valeur: number; poser: (d: number) => void }) {
  return (
    <Champ nom="Durée (s)">
      <input type="number" min={1} max={120} step={0.5} className={`${champ} w-24`} value={valeur} onChange={(e) => poser(Math.min(120, Math.max(1, Number(e.target.value) || 1)))} />
    </Champ>
  );
}

function Narration({ valeur, poser }: { valeur: string; poser: (v: string) => void }) {
  return (
    <Champ nom="Texte lu par la voix">
      <textarea className={champ} rows={3} value={valeur} onChange={(e) => poser(e.target.value)} placeholder="Ce que la voix off dit pendant cette partie" />
    </Champ>
  );
}

function SonFichier({ nom, son, poser, charger }: { nom: string; son: Son | null; poser: (s: Son | null) => void; charger: (f: File | undefined) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-36 shrink-0 font-medium">{nom}</span>
      <label className={`${bouton} cursor-pointer truncate`}>
        {son ? `🎵 ${son.nom}` : 'Choisir…'}
        <input type="file" accept="audio/*" className="hidden" onChange={(e) => charger(e.target.files?.[0])} />
      </label>
      {son && (
        <button className="text-muted hover:text-danger" onClick={() => poser(null)} title="Retirer">
          ✕
        </button>
      )}
    </div>
  );
}

function Bibliotheque({ choisi, choisir, photos, majPhotos, erreur }: { choisi: string; choisir: (nom: string) => void; photos: PhotoPerso[]; majPhotos: () => void; erreur: (e: string | null) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [onglet, setOnglet] = useState<'fonds' | 'photos'>('fonds');
  const vignette = (cle: string, actif: boolean, contenu: React.ReactNode, titre: string, retirer?: () => void) => (
    <div key={cle} className="relative">
      <button
        type="button"
        onClick={() => choisir(cle)}
        title={titre}
        className={`block w-full overflow-hidden rounded-lg border-2 text-left text-[11px] ${actif ? 'border-[#c8102e]' : 'border-border hover:border-muted'}`}
      >
        {contenu}
        <span className="block truncate px-1 py-0.5">{titre}</span>
      </button>
      {retirer && (
        <button type="button" className="absolute right-1 top-1 rounded bg-black/60 px-1 text-xs text-white hover:bg-danger" title="Retirer de la bibliothèque" onClick={retirer}>
          ✕
        </button>
      )}
    </div>
  );
  return (
    <div className="rounded-lg border border-border">
      <button type="button" className="flex w-full items-center justify-between px-2 py-1.5 text-sm font-medium" onClick={() => setOuvert((o) => !o)}>
        <span>📚 Piocher dans la bibliothèque</span>
        <span className="text-muted">{ouvert ? '▲' : '▼'}</span>
      </button>
      {ouvert && (
        <div className="border-t border-border p-2">
          <div className="mb-2 flex gap-1.5">
            {(
              [
                ['fonds', 'Fonds météo'],
                ['photos', `Mes photos (${photos.length})`],
              ] as const
            ).map(([id, nom]) => (
              <button key={id} type="button" onClick={() => setOnglet(id)} className={`rounded-full px-3 py-1 text-xs font-medium ${onglet === id ? 'bg-[#c8102e] text-white' : 'border border-border'}`}>
                {nom}
              </button>
            ))}
          </div>
          {onglet === 'fonds' ? (
            <div className="grid max-h-72 grid-cols-3 gap-1.5 overflow-y-auto">
              {FONDS_BIBLIOTHEQUE.map((f) =>
                vignette(
                  PREFIXE_FOND + f.id,
                  choisi === PREFIXE_FOND + f.id,
                  <div className="flex aspect-video items-center justify-end pr-2" style={{ background: `linear-gradient(160deg, ${f.ciel[0]}, ${f.ciel[1]})` }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={urlIllustration(f)} alt="" className="h-[85%] w-auto drop-shadow" loading="lazy" />
                  </div>,
                  f.nom,
                ),
              )}
            </div>
          ) : (
            <div className="grid gap-2">
              <label className="w-fit cursor-pointer rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-surface-2">
                ➕ Ajouter des photos à ma bibliothèque
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const liste = Array.from(e.target.files ?? []);
                    e.target.value = '';
                    erreur(null);
                    let derniere = '';
                    for (const f of liste) {
                      try {
                        derniere = (await ajouterPhoto(f)).nom;
                      } catch (err) {
                        erreur((err as Error).message);
                      }
                    }
                    majPhotos();
                    if (derniere) choisir(PREFIXE_PHOTO + derniere);
                  }}
                />
              </label>
              {photos.length === 0 ? (
                <p className="text-xs text-muted">Vos photos restent dans ce navigateur et servent d’un projet à l’autre.</p>
              ) : (
                <div className="grid max-h-72 grid-cols-3 gap-1.5 overflow-y-auto">
                  {photos.map((p) =>
                    vignette(
                      PREFIXE_PHOTO + p.nom,
                      choisi === PREFIXE_PHOTO + p.nom,
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.vignette} alt="" className="aspect-video w-full object-cover" />,
                      p.nom,
                      () => {
                        if (!window.confirm(`Retirer « ${p.nom} » de la bibliothèque ?`)) return;
                        void supprimerPhoto(p.nom).then(majPhotos);
                      },
                    ),
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Dossier des voix Chatterbox sur le PC (carte graphique AMD) et marche à suivre pour en ajouter une. */
const DOSSIER_VOIX_PC = 'C:\\Users\\franc\\chatterbox-gpu\\voix';
function AideVoixPc() {
  const [copie, setCopie] = useState(false);
  const [ouverture, setOuverture] = useState('');
  const ouvrir = () => {
    setOuverture('Ouverture…');
    // Le navigateur refuse d'ouvrir un dossier du PC : c'est le service « Voix Chatterbox » (127.0.0.1) qui l'ouvre.
    fetch(VOIX_PC_URL.replace(/\/voix$/, '/ouvrir-dossier'), { method: 'POST', signal: AbortSignal.timeout(5000) })
      .then((r) => setOuverture(r.ok ? 'Dossier ouvert ✓ (regardez la barre des tâches)' : 'Relancez « Voix Chatterbox » (version à jour), puis réessayez.'))
      .catch(() => setOuverture('« Voix Chatterbox » n’est pas lancé : lancez-le depuis le bureau, puis réessayez.'))
      .finally(() => setTimeout(() => setOuverture(''), 6000));
  };
  return (
    <details className="rounded-lg border border-border bg-surface px-3 py-2 text-sm">
      <summary className="cursor-pointer font-semibold">🎙️ Voix de ce PC (Chatterbox, gratuites) : le dossier et comment faire</summary>
      <div className="mt-2 grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded bg-black/5 px-2 py-1">{DOSSIER_VOIX_PC}</code>
          <button
            type="button"
            className="rounded-lg border border-border px-2 py-1 text-xs font-medium hover:border-primary"
            onClick={() => void navigator.clipboard.writeText(DOSSIER_VOIX_PC).then(() => { setCopie(true); setTimeout(() => setCopie(false), 2000); }, () => {})}
          >
            {copie ? 'Copié ✓' : 'Copier le chemin'}
          </button>
          <button type="button" className="rounded-lg border border-border px-2 py-1 text-xs font-medium hover:border-primary" onClick={ouvrir}>
            Ouvrir le dossier
          </button>
          <span aria-live="polite" className="text-xs text-muted">{ouverture}</span>
        </div>
        <ol className="list-decimal space-y-1 pl-5 text-muted">
          <li>Lancez « Voix Chatterbox » sur le bureau et laissez la fenêtre ouverte : les voix sont calculées par la carte graphique de ce PC.</li>
          <li>Pour une nouvelle voix, posez dans ce dossier un enregistrement de 10 à 20 secondes de parole claire, sans musique (WAV, FLAC ou MP3), avec l’accord de la personne. Le nom du fichier devient le nom de la voix.</li>
          <li>Rouvrez la liste des voix ou cliquez sur « Chercher les voix de ce PC » : elle apparaît sous « Voix de ce PC ».</li>
        </ol>
        <p className="text-xs text-muted">
          « Ouvrir le dossier » demande au service « Voix Chatterbox » d’ouvrir l’Explorateur : il doit être lancé. Sinon, copiez le chemin et collez-le dans la barre de l’Explorateur Windows. Les styles d’une voix (naturelle, dynamique…) se règlent dans le fichier voix.json du dossier.
        </p>
      </div>
    </details>
  );
}
