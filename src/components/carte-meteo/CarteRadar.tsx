'use client';

import { clicPause } from '@/lib/clic-pause';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ajusterVue, versEcran, versMonde } from '@/lib/carte-meteo/projection-france';
import { capturerCanevas, exporterEnJpg } from '@/lib/carte-meteo/ExportJpg';
import { DPI_IMPRESSION, tailleExport } from '@/lib/carte-meteo/formats-export';
import { HABILLAGES, MISES, tailleSortie, type IdFormat, type IdHabillage } from '@/lib/carte-meteo/affiche-style';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { aLieu, typographieFr, heureParis } from '@/lib/carte-meteo/affiche-textes';
import type { CarteTexte } from '@/lib/carte-meteo/texte-ia';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';
import { encoderMp4, telechargerBlob, type ImageVideo } from '@/lib/carte-meteo/video-mp4';
import { encoderGif, tailleGif } from '@/lib/carte-meteo/video-gif';
import ChoixFin, { policesFin, useEcranFin } from './ChoixFin';
import { suiteFin } from '@/lib/carte-meteo/ecran-fin';
import ChoixVitesse, { useVitesse } from './ChoixVitesse';
import ChoixMusique, { useMusique } from './ChoixMusique';
import {
  APERCU_IMAGE_PREVUE,
  DUREES_RADAR,
  DUREE_IMAGE_PREVUE,
  SUITES_RADAR,
  analyserRadar,
  chargerFichierRadar,
  chargerHistoriqueRadar,
  chargerIndexRadar,
  casesDeLaZone,
  chargerPrevisionRadar,
  classeAuLieu,
  distanceKm,
  latLonDePoint,
  masqueZoneRadar,
  pixelsDuFichier,
  plageRadar,
  projeterRadar,
  serieRadar,
  textesRadar,
  textesSerieRadar,
  urlImageRadar,
  type AnalyseRadar,
  type ClasseRadar,
  type IdDureeRadar,
  type ImageRadar,
  type IndexPrevisionRadar,
  type IndexRadar,
  type SuiteRadar,
} from '@/lib/carte-meteo/radar';
import { FICHIERS_CONTOURS, codesDeLaZone, normaliser, useContours } from './CarteMeteo';
import { useZoneAffiche } from './useZoneAffiche';
import ChoixVilles, { useVillesChoisies } from './ChoixVilles';
import { TerresCote, useTerres } from './FondStyle';
import ChoixZone, { useZone } from './ChoixZone';
import { ChoixFormatExport } from './FormatExport';
import TexteSurCarte from './TexteSurCarte';

const POLICE = "Inter, 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";
const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
const champTexte = 'w-full rounded-lg border border-border bg-surface p-1.5 text-sm';

const dateCourte = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso)).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').toUpperCase();

/** Texte lisible sur une couleur : sombre sur les teintes claires, blanc sur les teintes foncées. */
function encreSur(couleur: string, sombre: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(couleur.slice(i, i + 2), 16));
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5 ? sombre : '#ffffff';
}

interface Etiquette {
  nom: string;
  x: number;
  y: number;
  gauche: boolean;
  classe: number;
  /** Largeur du nom et de la pastille d'intensité (0 : pas de pluie), en pixels. */
  wNom: number;
  wPastille: number;
}

/** `f` sur chaque élément, `n` à la fois au plus ; résultats dans l'ordre. */
async function enParallele<T, R>(liste: T[], f: (x: T) => Promise<R>, n = 8): Promise<R[]> {
  const res = new Array<R>(liste.length);
  let suivant = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, liste.length) }, async () => {
      while (suivant < liste.length) {
        const k = suivant++;
        res[k] = await f(liste[k]);
      }
    })
  );
  return res;
}

/** Rang de la dernière image observée (« maintenant ») d'une animation. */
const rangMaintenant = (frames: ImageRadar[]) => Math.max(0, frames.findLastIndex((f) => f.kind === 'observation'));

/** Toile en JPEG (vidéo) ou PNG (GIF : pas d'artefacts avant la réduction à 256 couleurs). */
const enFichier = (c: HTMLCanvasElement, type: 'image/jpeg' | 'image/png') =>
  new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error('Image de la vidéo impossible à créer.'))), type, 0.92));

const jourCourt = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short' }).format(new Date(iso));

/** Libellé d'une image sous le curseur : « 14h15 », « 19h25 · maintenant », « +30 min · 19h55 », « prévu · mer. 3h00 ». */
const libelleImage = (f: ImageRadar) =>
  f.kind === 'nowcast'
    ? `+${f.lead_minutes} min · ${heureParis(f.time)}`
    : f.kind === 'prevision'
      ? `prévu · ${jourCourt(f.time)} ${heureParis(f.time)}`
      : f.offset_minutes === 0
        ? `${heureParis(f.time)} · maintenant`
        : `${jourCourt(f.time)} ${heureParis(f.time)}`;

/**
 * Frise d'une longue animation, sous le sous-titre : la période observée (pleine jusqu'à l'image affichée), puis l'heure d'extrapolation
 * ou la prévision des modèles (en pointillés), et l'image affichée (point rouge). L'extrapolation prend un cinquième de la frise pour
 * rester visible ; la prévision, selon les durées, entre 35 et 65 %, avec « RADAR » et « PRÉVISION » au-dessus (en rouge, la partie en cours).
 */
function FriseRadar({ frames, image, largeur, rail, plein, bord, texte }: { frames: ImageRadar[]; image: ImageRadar; largeur: number; rail: string; plein: string; bord: string; texte: string }) {
  const obs = frames.filter((f) => f.kind === 'observation');
  if (obs.length === 0) return null;
  const prevues = frames.filter((f) => f.kind === 'prevision');
  const extra = frames.some((f) => f.kind === 'nowcast');
  const t0 = Date.parse(obs[0].time);
  const t1 = Date.parse(obs[obs.length - 1].time);
  const t2 = prevues.length ? Date.parse(prevues[prevues.length - 1].time) : t1;
  const part = prevues.length ? Math.min(0.65, Math.max(0.35, (t1 - t0) / Math.max(1, t2 - t0))) : extra ? 0.8 : 1;
  const position = (f: ImageRadar) =>
    f.kind === 'nowcast'
      ? part + (Math.min(60, f.lead_minutes) / 60) * (1 - part)
      : f.kind === 'prevision'
        ? part + ((Date.parse(f.time) - t1) / Math.max(1, t2 - t1)) * (1 - part)
        : t1 > t0
          ? ((Date.parse(f.time) - t0) / (t1 - t0)) * part
          : part;
  const x = position(image) * largeur;
  const plusieursJours = jourCourt(obs[0].time) !== jourCourt(prevues.length ? prevues[prevues.length - 1].time : obs[obs.length - 1].time);
  const repere = (iso: string) => (plusieursJours ? `${jourCourt(iso)} ${heureParis(iso)}` : heureParis(iso));
  const haut = prevues.length ? 19 : 0;
  const styleRepere = { position: 'absolute' as const, top: haut + 20, fontSize: 13, fontWeight: 700, lineHeight: '16px', color: texte, whiteSpace: 'nowrap' as const };
  const styleParte = (actif: boolean) => ({ position: 'absolute' as const, top: 0, fontSize: 12, fontWeight: 900, letterSpacing: '0.07em', lineHeight: '14px', color: actif ? '#e00020' : texte, opacity: actif ? 1 : 0.75, whiteSpace: 'nowrap' as const });
  return (
    <div style={{ marginTop: 16, width: largeur, height: haut + 36, position: 'relative' }}>
      {prevues.length > 0 && (
        <>
          <div style={{ ...styleParte(image.kind !== 'prevision'), left: 0 }}>RADAR</div>
          <div style={{ ...styleParte(image.kind === 'prevision'), left: largeur * part + 6 }}>PRÉVISION</div>
        </>
      )}
      <div style={{ position: 'absolute', left: 0, top: haut + 5, width: largeur * part, height: 6, borderRadius: 3, background: rail }} />
      {(extra || prevues.length > 0) && <div style={{ position: 'absolute', left: largeur * part + 4, top: haut + 5, width: largeur * (1 - part) - 4, height: 6, borderRadius: 3, background: `repeating-linear-gradient(90deg, ${rail} 0 6px, transparent 6px 10px)` }} />}
      <div style={{ position: 'absolute', left: 0, top: haut + 5, width: Math.min(x, largeur * part), height: 6, borderRadius: 3, background: plein }} />
      <div style={{ position: 'absolute', left: x - 8, top: haut, width: 16, height: 16, borderRadius: 8, background: '#e00020', border: `2.5px solid ${bord}`, boxSizing: 'border-box' }} />
      <div style={{ ...styleRepere, left: 0 }}>{repere(obs[0].time)}</div>
      {extra || prevues.length > 0 ? (
        <>
          <div style={{ ...styleRepere, left: largeur * part - 45, width: 90, textAlign: 'center' }}>{repere(obs[obs.length - 1].time)}</div>
          <div style={{ ...styleRepere, right: 0 }}>{prevues.length ? repere(prevues[prevues.length - 1].time) : '+1h'}</div>
        </>
      ) : (
        <div style={{ ...styleRepere, right: 0 }}>{repere(obs[obs.length - 1].time)}</div>
      )}
    </div>
  );
}

interface Props {
  logoId: string;
  /** Début du nom du fichier exporté. */
  nomFichier: string;
}

/**
 * Vue radar de la pluie pour les réseaux sociaux, la presse en ligne, les stories et la presse imprimée : la mosaïque radar de Météo-France
 * (observée, puis extrapolée à une heure) sur la France, une région ou un département, avec les villes, la légende et un titre écrit d'après
 * l'image. Export en JPG (image affichée) ou en vidéo MP4 (animation de toutes les images).
 */
export default function CarteRadar({ logoId, nomFichier }: Props) {
  const zoneEtat = useZone('obs-radar-zone');
  const { niveau } = zoneEtat;
  // Villes importantes choisies pour la zone (vide : choix automatique).
  const choixVilles = useVillesChoisies(useMemo(() => codesDeLaZone(zoneEtat.zone), [zoneEtat.zone]));
  const choisiesZone = choixVilles.villes;
  const [formatId, setFormatId] = useState<IdFormat>('4x5');
  const [largeurCm, setLargeurCm] = useState(15);
  const [habillageId, setHabillageId] = useState<IdHabillage>('journal');
  const hab = HABILLAGES[habillageId];
  const [dureeId, setDureeId] = useState<IdDureeRadar>('direct');
  const duree = DUREES_RADAR.find((d) => d.id === dureeId)!;
  const allure = useVitesse();
  const { vitesse } = allure;
  /** Après le radar des dernières heures : extrapolation, ou prévision des modèles (heures). */
  const [suite, setSuite] = useState<SuiteRadar>('extrapolation');
  /** Prévision montrée : légende de la neige, modèles, neige sur toute l'image et cases de 0,5° où elle tombe (pour une région ou un département). */
  const [prevision, setPrevision] = useState<{
    legendeNeige: ClasseRadar[];
    modeles: string[];
    neige: boolean;
    cases: IndexPrevisionRadar['cases'] | null;
    neigeCases: Set<number>;
  } | null>(null);
  const [index, setIndex] = useState<IndexRadar | null>(null);
  /** Images de l'animation (observées, puis extrapolées) et leurs adresses. */
  const [serie, setSerie] = useState<{ frames: ImageRadar[]; urls: string[] } | null>(null);
  /** Image affichée : la dernière décodée, ses pixels avec son heure. */
  const [affiche, setAffiche] = useState<{ i: number; image: ImageRadar; pixels: ImageData } | null>(null);
  const [chargement, setChargement] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [essai, setEssai] = useState(0);
  const [numero, setNumero] = useState(0);
  const [lecture, setLecture] = useState(false);
  const lectureRef = useRef(lecture);
  lectureRef.current = lecture;
  /** Fichiers PNG des images (130 ko chacun) et pixels décodés des dernières affichées (3,8 Mo chacun : huit au plus). */
  const fichiers = useRef(new Map<string, Promise<Blob>>());
  const decodees = useRef(new Map<string, Promise<ImageData | null>>());
  const exportEnCours = useRef(false);
  const [titreSaisi, setTitreSaisi] = useState<string | null>(null);
  const [sousSaisi, setSousSaisi] = useState<string | null>(null);
  const [avecVilles, setAvecVilles] = useState(true);
  const [largeurColonne, setLargeurColonne] = useState(800);
  const [etat, setEtat] = useState<string | null>(null);
  const [erreurExport, setErreurExport] = useState<string | null>(null);
  const colonneRef = useRef<HTMLDivElement>(null);
  const carteRef = useRef<HTMLDivElement>(null);
  const musique = useMusique();
  const mise = MISES.find((m) => m.id === formatId)!;
  const { L, H } = mise;
  const facteur = Math.min(1.25, largeurColonne / L, 1250 / H);
  const T = mise.texte;

  useEffect(() => {
    const colonne = colonneRef.current;
    if (!colonne) return;
    const observateur = new ResizeObserver(() => setLargeurColonne(colonne.clientWidth));
    observateur.observe(colonne);
    return () => observateur.disconnect();
  }, []);

  // Radar : l'index (et l'historique pour les dernières heures), puis les fichiers de toutes les images ; renouvelé toutes les 5 minutes.
  useEffect(() => {
    const controleur = new AbortController();
    let actif = true;
    const { dossier, heures } = DUREES_RADAR.find((d) => d.id === dureeId)!;
    const heuresPrevues = dossier && suite !== 'extrapolation' ? suite : 0;
    const charger = async (premiere: boolean) => {
      if (!premiere && exportEnCours.current) return;
      try {
        const [idx, hist, prev] = await Promise.all([
          chargerIndexRadar(controleur.signal),
          dossier ? chargerHistoriqueRadar(dossier, controleur.signal) : Promise.resolve(null),
          heuresPrevues ? chargerPrevisionRadar(controleur.signal) : Promise.resolve(null),
        ]);
        const frames = serieRadar(idx, hist, heures, prev ? { index: prev, heures: heuresPrevues } : null);
        const urls = frames.map((f) => urlImageRadar(idx, f));
        let faits = 0;
        const fichier = (url: string): Promise<Blob | null> => {
          let p = fichiers.current.get(url);
          if (!p) {
            const nouveau = chargerFichierRadar(url, controleur.signal);
            fichiers.current.set(url, nouveau);
            nouveau.catch(() => {
              if (fichiers.current.get(url) === nouveau) fichiers.current.delete(url);
            });
            p = nouveau;
          }
          return p
            .catch(() => null)
            .finally(() => {
              faits++;
              if (premiere && actif && urls.length > 12) setChargement(`Chargement des images du radar : ${faits} sur ${urls.length}…`);
            });
        };
        const blobs = await enParallele(urls, fichier);
        if (!actif) return;
        const fr = frames.filter((_, k) => blobs[k]);
        const ur = urls.filter((_, k) => blobs[k]);
        if (fr.length === 0) throw new Error('Images du radar indisponibles.');
        // Les images sorties de l'animation ne servent plus.
        const gardees = new Set(ur);
        for (const u of [...fichiers.current.keys()]) if (!gardees.has(u)) fichiers.current.delete(u);
        for (const u of [...decodees.current.keys()]) if (!gardees.has(u)) decodees.current.delete(u);
        setIndex(idx);
        setSerie({ frames: fr, urls: ur });
        if (prev) {
          const temps = new Set(fr.filter((f) => f.kind === 'prevision').map((f) => f.time));
          const montrees = prev.frames.filter((f) => temps.has(f.time));
          // Neige prévue en France : au moins quelques centaines de pixels (sur toute l'image) dans une des heures montrées.
          setPrevision({
            legendeNeige: prev.legend_neige,
            modeles: prev.modeles.map((m) => m.nom),
            neige: montrees.some((f) => f.neige >= 300),
            cases: prev.cases ?? null,
            neigeCases: new Set(montrees.flatMap((f) => f.neige_cases ?? [])),
          });
        } else setPrevision(null);
        setErreur(null);
        setNumero((n) =>
          !premiere ? Math.min(n, fr.length - 1) : heures > 0 ? rangMaintenant(fr) : Math.min(fr.length - 1, Math.max(0, idx.render.default_frame ?? fr.findIndex((f) => f.offset_minutes === 0)))
        );
      } catch (e) {
        if (actif && premiere && (e as Error).name !== 'AbortError') setErreur((e as Error).message || 'Radar momentanément indisponible.');
      } finally {
        if (actif && premiere) setChargement(null);
      }
    };
    charger(true);
    const id = setInterval(() => {
      if (!document.hidden) charger(false);
    }, 5 * 60_000);
    return () => {
      actif = false;
      controleur.abort();
      clearInterval(id);
    };
  }, [essai, dureeId, suite]);

  /** Pixels de l'image `i` de l'animation, décodés à la demande. */
  const pixelsDe = useCallback(
    (i: number): Promise<ImageData | null> => {
      if (!serie || i < 0 || i >= serie.urls.length) return Promise.resolve(null);
      const url = serie.urls[i];
      let p = decodees.current.get(url);
      if (p) decodees.current.delete(url);
      else {
        p = (fichiers.current.get(url) ?? chargerFichierRadar(url)).then(pixelsDuFichier).catch(() => null);
        p.then((px) => {
          if (!px && decodees.current.get(url) === p) decodees.current.delete(url);
        });
      }
      decodees.current.set(url, p);
      while (decodees.current.size > 8) decodees.current.delete(decodees.current.keys().next().value as string);
      return p;
    },
    [serie]
  );

  // Image demandée : affichée dès que ses pixels sont prêts ; pendant l'animation, la suivante est décodée d'avance.
  useEffect(() => {
    if (!serie) return;
    let actif = true;
    const n = serie.frames.length;
    const i = Math.min(numero, n - 1);
    pixelsDe(i).then((px) => {
      if (!actif) return;
      if (px) setAffiche({ i, image: serie.frames[i], pixels: px });
      else if (lectureRef.current) setNumero((k) => (k + 1) % n);
      if (lectureRef.current) pixelsDe((i + 1) % n);
    });
    return () => {
      actif = false;
    };
  }, [serie, numero, pixelsDe]);

  // Aperçu animé : l'image suivante quand la précédente est affichée ; la dernière reste un peu plus.
  useEffect(() => {
    if (!lecture || !serie || !affiche || affiche.i !== numero) return;
    const pas = serie.frames[numero]?.kind === 'prevision' ? APERCU_IMAGE_PREVUE / vitesse : duree.apercu / vitesse;
    const pause = numero === serie.frames.length - 1 ? Math.max(1500, pas) : pas;
    const id = setTimeout(() => setNumero((n) => (n + 1) % serie.frames.length), pause);
    return () => clearTimeout(id);
  }, [lecture, serie, affiche, numero, duree.apercu, vitesse]);

  const contoursDep = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, nomZone, dansZone, lieu } = useZoneAffiche(zoneEtat, contoursDep);
  const vue = useMemo(() => ajusterVue(boite, mise.france, niveau === 'france' ? 0.02 : 0.05), [boite, niveau, mise]);
  const transformation = `translate(${vue.tx} ${vue.ty}) scale(${vue.echelle})`;

  const image = affiche?.image ?? null;
  const pixels = affiche?.pixels ?? null;
  const longue = dureeId !== 'direct';

  /** Radar replacé dans la projection de la carte (moins fin pendant l'aperçu d'une longue animation, pour qu'il suive). */
  const finesse = lecture && longue ? 1 : 2;
  const radarUrl = useMemo(() => (index && pixels ? projeterRadar(pixels, index.render.bounds, vue, L, H, finesse) : null), [index, pixels, vue, L, H, finesse]);

  /** Classes de l'image affichée : celles du radar, et la neige pour une image prévue (couleurs à part). */
  const legendeImage: ClasseRadar[] = useMemo(() => (!index ? [] : image?.kind === 'prevision' && prevision ? [...index.legend, ...prevision.legendeNeige] : index.legend), [index, image?.kind, prevision]);

  /** Points de l'image radar dans la zone, calculés une fois pour toutes les images. */
  const masque = useMemo(() => (index && dansZone && niveau !== 'france' ? masqueZoneRadar(index.render.width, index.render.height, index.render.bounds, dansZone) : null), [index, dansZone, niveau]);
  const analyse: AnalyseRadar | null = useMemo(() => (index && pixels && dansZone ? analyserRadar(pixels, index.render.bounds, legendeImage, dansZone, 4, masque) : null), [index, pixels, dansZone, masque, legendeImage]);
  /** Neige prévue sur la zone : toute la France, ou les cases de 0,5° qui touchent la région ou le département. */
  const neigePrevue = useMemo(() => {
    if (!prevision) return false;
    if (!masque || !index || !prevision.cases) return prevision.neige;
    const zone = casesDeLaZone(masque, index.render.width, index.render.height, index.render.bounds, prevision.cases);
    for (const c of zone) if (prevision.neigeCases.has(c)) return true;
    return false;
  }, [prevision, masque, index]);

  /** Période d'une longue animation : première et dernière images observées, extrapolation ou non. */
  const periode = useMemo(() => {
    if (!longue || !serie) return null;
    const obs = serie.frames.filter((f) => f.kind === 'observation');
    if (obs.length === 0) return null;
    const debut = obs[0].time;
    const fin = obs[obs.length - 1].time;
    const heures = Math.max(1, Math.round((Date.parse(fin) - Date.parse(debut)) / 3_600_000));
    const prevues = serie.frames.filter((f) => f.kind === 'prevision');
    const finPrevue = prevues.length ? prevues[prevues.length - 1].time : null;
    return {
      debut,
      fin,
      heures,
      extrapolation: serie.frames.some((f) => f.kind === 'nowcast'),
      prevision: finPrevue ? { fin: finPrevue, heures: Math.max(1, Math.round((Date.parse(finPrevue) - Date.parse(fin)) / 3_600_000)) } : null,
    };
  }, [longue, serie]);

  /** Villes étiquetées : celles de la vue, des plus grandes aux plus petites, sans chevauchement. */
  const etiquettes: Etiquette[] = useMemo(() => {
    if (!avecVilles || !index || !pixels) return [];
    const cadre = mise.cadre;
    const maxVilles = choisiesZone.length || (niveau === 'france' ? 16 : niveau === 'region' ? 14 : 11);
    const choisies: Etiquette[] = [];
    const pris: { x: number; y: number; w: number; h: number }[] = [];
    const gene = (a: { x: number; y: number; w: number; h: number }, o: { x: number; y: number; w: number; h: number }) => a.x < o.x + o.w + 6 && a.x + a.w + 6 > o.x && a.y < o.y + o.h + 4 && a.y + a.h + 4 > o.y;
    // Villes de la zone d'abord, puis les voisines.
    const liste = choisiesZone.length
      ? choisiesZone.map((v) => [v.nom, v.lat, v.lon] as const)
      : [...VILLES_REPERES].sort((a, b) => Number(selection.has(b[3])) - Number(selection.has(a[3])) || 0);
    for (const [nom, lat, lon] of liste) {
      if (choisies.length >= maxVilles) break;
      const p = versEcran(versMonde(lat, lon), vue);
      if (p.x < cadre.gauche + 26 || p.x > cadre.droite - 26 || p.y < cadre.haut + 18 || p.y > cadre.bas - 16) continue;
      const classe = classeAuLieu(pixels, index.render.bounds, legendeImage, lat, lon, 2);
      // Lettres étroites et larges : la pastille d'intensité reste collée au nom.
      const wNom = [...nom].reduce((t, l) => t + (/[ijltfrI'’ -]/.test(l) ? 5.6 : /[mwMW]/.test(l) ? 13 : 9), 0) + 2;
      const wPastille = classe >= 0 ? legendeImage[classe].label.length * 7.4 + 20 : 0;
      const largeur = wNom + (wPastille ? wPastille + 6 : 0);
      // Le nom se place à droite du point, ou à gauche s'il sort du cadre ou gêne un autre nom.
      const point = { x: p.x - 7, y: p.y - 7, w: 14, h: 14 };
      const cotes = p.x + 12 + largeur > cadre.droite - 6 ? [true] : [false, true];
      let choix: { gauche: boolean; rect: { x: number; y: number; w: number; h: number } } | null = null;
      for (const g of cotes) {
        const rect = { x: g ? p.x - 9 - largeur : p.x + 9, y: p.y - 11, w: largeur, h: 22 };
        if (rect.x < cadre.gauche + 4) continue;
        if (pris.some((o) => gene(rect, o) || gene(point, o))) continue;
        choix = { gauche: g, rect };
        break;
      }
      if (!choix) continue;
      const gauche = choix.gauche;
      pris.push(choix.rect, point);
      choisies.push({ nom, x: p.x, y: p.y, gauche, classe, wNom, wPastille });
    }
    return choisies;
  }, [avecVilles, index, pixels, mise, niveau, selection, vue, choisiesZone, legendeImage]);

  const textes = useMemo(() => {
    if (!index || !image || !analyse) return { titre: '', sous: '' };
    if (periode)
      return textesSerieRadar({
        zone: lieu,
        heures: Math.min(periode.heures, duree.heures),
        debut: periode.debut,
        fin: periode.fin,
        extrapolation: periode.extrapolation,
        prevision: periode.prevision && prevision ? { heures: periode.prevision.heures, fin: periode.prevision.fin, neige: neigePrevue, modeles: prevision.modeles } : null,
      });
    let villeMax: { nom: string; km: number } | null = null;
    if (analyse.lieuMax) {
      for (const [nom, lat, lon] of VILLES_REPERES) {
        const km = distanceKm(analyse.lieuMax.lat, analyse.lieuMax.lon, lat, lon);
        if (!villeMax || km < villeMax.km) villeMax = { nom, km };
      }
    }
    return textesRadar({ zone: lieu, niveau, analyse, legende: index.legend, nature: image.kind, echeanceMin: image.lead_minutes, villeMax });
  }, [index, image, analyse, niveau, nomZone, periode, lieu, duree.heures, prevision, neigePrevue]);
  const titre = typographieFr(titreSaisi ?? textes.titre);
  const final = useEcranFin(titre, logoId);
  const sousTitre = typographieFr(sousSaisi ?? textes.sous);
  const morceauxTitre = titre.split(/(\[[^\]]*\])/).filter((m) => m !== '');

  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);
  const logoUrl = logo?.fichier || null;
  const instant = image?.time ?? '';
  const pastille = instant ? [dateCourte(instant), typographieFr(heureParis(instant))] : ['', ''];
  const nomsModeles = prevision ? (prevision.modeles.length > 1 ? `${prevision.modeles.slice(0, -1).join(', ')} et ${prevision.modeles[prevision.modeles.length - 1]}` : prevision.modeles.join('')) : '';
  const pied = periode?.prevision
    ? `Sources : radar Météo-France (mosaïque nationale, lame d’eau sur 5 minutes) jusqu’à ${heureParis(periode.fin)}, puis prévision heure par heure : moyenne des modèles ${nomsModeles}, calculée par Alertes-Météo.`
    : periode?.extrapolation
    ? `Source : radar Météo-France (mosaïque nationale, lame d’eau sur 5 minutes). Après ${heureParis(periode.fin)} : extrapolation calculée par Alertes-Météo, pas une prévision officielle de Météo-France.`
    : image?.kind === 'nowcast' ? 'Source : radar Météo-France (mosaïque nationale, lame d’eau sur 5 minutes). Extrapolation : calcul Alertes-Météo, pas une prévision officielle de Météo-France.' : 'Source : radar Météo-France, mosaïque nationale (lame d’eau sur 5 minutes).';
  const legende = index?.legend ?? [];
  /** Neige dans la légende : quand l'animation en prévoit (même sur les images observées, pour que la légende ne saute pas). */
  const legendeNeige = periode?.prevision && prevision && neigePrevue ? prevision.legendeNeige : [];
  const surlignage = { fond: hab.surlignage.bleu, texte: hab.surlignage.texte };

  const visible = (a: { minX: number; minY: number; maxX: number; maxY: number }) =>
    a.maxX * vue.echelle + vue.tx >= -20 && a.minX * vue.echelle + vue.tx <= L + 20 && a.maxY * vue.echelle + vue.ty >= -20 && a.minY * vue.echelle + vue.ty <= H + 20;

  const nomExport = `${normaliser(nomFichier).replace(/ /g, '-')}-${zoneEtat.nomFichier}`;
  const sortie = tailleSortie(mise, largeurCm);

  /** Villes de la zone sous la pluie sur l'image affichée, de la pluie la plus forte à la plus faible. */
  const villesSousLaPluie = () =>
    index && pixels && dansZone
      ? (choisiesZone.length ? choisiesZone.map((v) => [v.nom, v.lat, v.lon] as const) : VILLES_REPERES.filter(([, lat, lon]) => dansZone(lat, lon)))
          .map(([nom, lat, lon]) => ({ nom, classe: classeAuLieu(pixels, index.render.bounds, legendeImage, lat, lon, 2) }))
          .filter((v) => v.classe >= 0)
          .sort((a, b) => b.classe - a.classe)
          .slice(0, 6)
      : [];

  /** « Générer le texte » : le titre, le sous-titre et les villes sous la pluie, en lignes courtes. */
  const redigerRadar = async () => {
    if (!index || !instant) return null;
    const villes = villesSousLaPluie().map((v) => `${aLieu(v.nom)} (${legendeImage[v.classe].label.toLowerCase()})`);
    const liste = villes.length > 1 ? `${villes.slice(0, -1).join(', ')} et ${villes[villes.length - 1]}` : villes[0];
    const tete = periode ? `${titre.replace(/[[\]]/g, '')}, ${plageRadar(periode.debut, periode.fin)}.` : `${titre.replace(/[[\]]/g, '')}, à ${heureParis(instant)}.`;
    const quand =
      image?.kind === 'prevision'
        ? `Prévu de ${heureParis(new Date(Date.parse(instant) - 3_600_000).toISOString())} à ${heureParis(instant)}`
        : image?.kind === 'nowcast'
          ? 'Pluie attendue'
          : image && image.offset_minutes < 0 && periode
            ? `À ${heureParis(instant)}, pluie`
            : 'Il pleut';
    return typographieFr([tete, sousTitre, liste ? `${quand} ${liste}.` : ''].filter(Boolean).join('\n'));
  };

  /** Données du « Texte IA » : la part de la zone sous la pluie et l'intensité dans les villes, sur l'image affichée. */
  const donneesTexte = (): CarteTexte | null => {
    if (!index || !instant || !analyse) return null;
    const villes = villesSousLaPluie();
    return {
      type:
        image?.kind === 'prevision'
          ? `Prévision des précipitations de l’heure : moyenne des modèles ${nomsModeles}`
          : image?.kind === 'nowcast'
            ? 'Prévision à très court terme : extrapolation du radar de pluie'
            : 'Observations du radar de pluie de Météo-France',
      titre: titre.replace(/[[\]]/g, ''),
      periode: periode ? `image du ${dateCourte(instant).toLowerCase()} à ${heureParis(instant)}, dans une animation ${plageRadar(periode.debut, periode.fin)}` : `${dateCourte(instant).toLowerCase()} à ${heureParis(instant)}`,
      zone: nomZone,
      source: 'Radar de Météo-France',
      rubriques: [
        { nom: 'Part de la zone sous la pluie', unite: '%', sens: 'plus hautes', classement: [{ lieu: nomZone, valeur: Math.round(analyse.part * 100) }] },
        ...(villes.length
          ? [
              {
                nom: 'Intensité des précipitations dans les villes',
                unite: `niveau sur ${index.legend.length} pour la pluie, sur ${legendeImage.length - index.legend.length} pour la neige (1 : le plus faible)`,
                sens: 'plus hautes' as const,
                classement: villes.map((v) => {
                  const neige = v.classe >= index.legend.length;
                  const libelle = legendeImage[v.classe].label.toLowerCase();
                  return { lieu: `${v.nom} : ${neige ? libelle : `pluie ${libelle}`}`, valeur: neige ? v.classe - index.legend.length + 1 : v.classe + 1 };
                }),
              },
            ]
          : []),
      ],
    };
  };

  async function exporterJpg() {
    if (!carteRef.current) return;
    setErreurExport(null);
    setEtat('Export…');
    try {
      const suffixe = `${instant.slice(0, 10)}-${typographieFr(heureParis(instant)).replace(/[^0-9]+/g, 'h')}-${mise.id === 'print' ? 'imprime' : mise.id}`;
      await exporterEnJpg(carteRef.current, `${nomExport}-${suffixe}`, L, H, hab.mer, sortie.ratio, sortie.dpi);
    } catch (e) {
      console.error('Export de la vue radar', e);
      setErreurExport("L'export a échoué. Réessayez dans un instant.");
    } finally {
      setEtat(null);
    }
  }

  /**
   * Animation (MP4 ou GIF) : toutes les images, observées puis extrapolées ou prévues. Une longue animation garde chaque image en JPEG (PNG
   * pour le GIF) plutôt qu'en canevas ; son GIF garde une cinquantaine d'images au plus : une observée sur deux ou plus (la dernière
   * toujours), une prévue sur deux au-delà de 24, et toute l'extrapolation.
   */
  async function exporterAnimation(type: 'mp4' | 'gif') {
    if (!carteRef.current || !index || !serie) return;
    setErreurExport(null);
    setLecture(false);
    exportEnCours.current = true;
    const initial = numero;
    const idFormatVideo = mise.id === 'print' ? '4x5' : mise.id;
    const t = tailleExport(idFormatVideo);
    const tg = tailleGif(t.largeur, t.hauteur);
    const largeurSortie = type === 'gif' ? tg.largeur : t.largeur;
    const ratio = largeurSortie / L;
    const frames = serie.frames;
    const dernierObs = rangMaintenant(frames);
    const nPrevues = frames.filter((f) => f.kind === 'prevision').length;
    const pasObs = type === 'gif' && frames.length > 50 ? Math.max(1, Math.ceil((dernierObs + 1) / (nPrevues ? 30 : 45))) : 1;
    const pasPrev = type === 'gif' && nPrevues > 24 ? 2 : 1;
    const rangs = frames
      .map((_, i) => i)
      .filter((i) => (i <= dernierObs ? (dernierObs - i) % pasObs === 0 : frames[i].kind !== 'prevision' || (i - dernierObs) % pasPrev === 0 || i === frames.length - 1));
    const prises: ImageVideo[] = [];
    try {
      for (let k = 0; k < rangs.length; k++) {
        const i = rangs[k];
        setEtat(`Image ${k + 1} sur ${rangs.length}…`);
        const px = await pixelsDe(i);
        if (!px) continue;
        flushSync(() => {
          setNumero(i);
          setAffiche({ i, image: frames[i], pixels: px });
        });
        await new Promise((r) => setTimeout(r, longue ? 150 : 450));
        const c = await capturerCanevas(carteRef.current, L, H, ratio, hab.mer);
        const derniere = k === rangs.length - 1;
        // Longue animation : chaque image dure peu, la dernière observée un peu plus (avant l'extrapolation ou la prévision), la toute dernière encore plus.
        const base = frames[i].kind === 'prevision' ? DUREE_IMAGE_PREVUE * (type === 'gif' ? pasPrev : 1) : longue ? (type === 'gif' ? Math.max(0.2, duree.image * pasObs) : duree.image) : type === 'gif' ? 0.9 : 1.4;
        const dureeNormale = derniere ? (type === 'gif' ? 2.2 : 2.4) : longue && i === dernierObs && i < frames.length - 1 ? Math.max(1, base) : base;
        const dureeImage = dureeNormale / vitesse;
        prises.push(longue ? { fichier: await enFichier(c, type === 'gif' ? 'image/png' : 'image/jpeg'), duree: dureeImage } : { canevas: c, duree: dureeImage });
      }
      const nom = `${nomExport}-${instant.slice(0, 10)}-${longue ? `${duree.heures}h-` : ''}${nPrevues ? `prevision-${suite}h-` : ''}${idFormatVideo}`;
      if (final.fin) await policesFin();
      const suiteDuFilm = suiteFin(final.fin, L, H, ratio);
      if (type === 'gif') {
        const blob = await encoderGif(prises, tg.largeur, tg.hauteur, { suite: suiteDuFilm, progres: (p) => setEtat(`Création du GIF… ${Math.round(p * 100)} %`) });
        telechargerBlob(blob, `${nom}.gif`);
      } else {
        const blob = await encoderMp4(prises, t.largeur, t.hauteur, { suite: suiteDuFilm, musique: await musique.prete(), progres: (p) => setEtat(`Encodage de la vidéo… ${Math.round(p * 100)} %`) });
        telechargerBlob(blob, `${nom}.mp4`);
      }
    } catch (e) {
      console.error('Animation du radar', e);
      setErreurExport(e instanceof Error && e.message ? e.message : "L'animation a échoué. Réessayez dans un instant.");
    } finally {
      exportEnCours.current = false;
      flushSync(() => setNumero(initial));
      setEtat(null);
    }
  }

  const bouton = (actif: boolean) => `rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${actif ? 'border-brand bg-brand text-white' : 'border-border bg-bg hover:border-brand'}`;

  return (
    <div className="min-w-0" ref={colonneRef}>
      <div className="mb-3 flex flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border border-border bg-surface p-3">
        <ChoixFormatExport className="w-full" format={formatId} onFormat={(id) => setFormatId(id as IdFormat)} largeurCm={largeurCm} onLargeurCm={setLargeurCm} note={false} />
        <ChoixZone etat={zoneEtat} />
        <ChoixVilles etat={choixVilles} note="Seules ces villes sont écrites sur la carte, avec l’intensité de la pluie quand il pleut." />
        <label className="text-sm font-medium">
          <span className="mb-1 block">Animation</span>
          <select
            value={dureeId}
            disabled={!!etat}
            onChange={(e) => {
              setLecture(false);
              setDureeId(e.target.value as IdDureeRadar);
            }}
            className={selectBarre}
          >
            {DUREES_RADAR.map((d) => (
              <option key={d.id} value={d.id}>
                {d.libelle}
              </option>
            ))}
          </select>
        </label>
        {dureeId !== 'direct' && (
          <label className="text-sm font-medium">
            <span className="mb-1 block">Puis</span>
            <select
              value={String(suite)}
              disabled={!!etat}
              onChange={(e) => {
                setLecture(false);
                setSuite(e.target.value === 'extrapolation' ? 'extrapolation' : (Number(e.target.value) as SuiteRadar));
              }}
              className={selectBarre}
            >
              {SUITES_RADAR.map((x) => (
                <option key={x.id} value={String(x.id)}>
                  {x.libelle}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-sm font-medium">
          <span className="mb-1 block">Couleurs</span>
          <select value={habillageId} onChange={(e) => setHabillageId(e.target.value as IdHabillage)} className={selectBarre}>
            <option value="journal">Journal : ivoire et gris (par défaut)</option>
            <option value="chaud">Chaleureux : sable et brun</option>
            <option value="marine">Bleu nuit</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5 pb-1.5 text-sm font-medium">
          <input type="checkbox" checked={avecVilles} onChange={(e) => setAvecVilles(e.target.checked)} />
          Noms des villes
        </label>
        <div className="flex flex-wrap items-center gap-3 pb-0.5">
          <button type="button" onClick={exporterJpg} disabled={!!etat || !pixels} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
            {etat ?? `Exporter l’image en JPG (${sortie.largeur} × ${sortie.hauteur})`}
          </button>
          <button type="button" onClick={() => exporterAnimation('mp4')} disabled={!!etat || !pixels || musique.chargement} title="Toutes les images du radar : observées, puis extrapolées à une heure" className="rounded-lg border border-red-600 px-3 py-1.5 text-sm font-semibold text-red-600 disabled:opacity-60">
            🎬 Vidéo MP4 du radar{musique.musique ? ' avec musique' : ''}
          </button>
          <button type="button" onClick={() => exporterAnimation('gif')} disabled={!!etat || !pixels} title="Même animation en GIF, en boucle (grand côté de 960 px)" className="rounded-lg border border-red-600 px-3 py-1.5 text-sm font-semibold text-red-600 disabled:opacity-60">
            🖼 GIF animé du radar
          </button>
        </div>
        <div className="grid w-full gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">
            <span className="mb-1 block">
              Titre <span className="font-normal text-muted">(crochets : passage surligné)</span>
            </span>
            <textarea rows={2} lang="fr" spellCheck value={titreSaisi ?? textes.titre} onChange={(e) => setTitreSaisi(e.target.value)} className={champTexte} />
          </label>
          <label className="text-sm font-medium">
            <span className="mb-1 block">Sous-titre</span>
            <input lang="fr" spellCheck value={sousSaisi ?? textes.sous} onChange={(e) => setSousSaisi(e.target.value)} className={champTexte} />
          </label>
          {(titreSaisi != null || sousSaisi != null) && (
            <button type="button" onClick={() => { setTitreSaisi(null); setSousSaisi(null); }} className="w-fit rounded-lg border border-border px-3 py-1 text-sm">
              Revenir au texte proposé
            </button>
          )}
        </div>
        <ChoixVitesse etat={allure} />
        <ChoixFin etat={final} mise={mise} />
        <ChoixMusique etat={musique} />
        <div className="w-full">
          <TexteSurCarte cible={carteRef} donnees={donneesTexte} redacteur={redigerRadar} margeBas={mise.pied.bas + 125} />
        </div>
        {chargement && (
          <p role="status" className="w-full text-sm text-muted">
            {chargement}
          </p>
        )}
        {serie && (
          <div className="flex w-full flex-wrap items-center gap-2" role="group" aria-label="Image du radar">
            <button type="button" onClick={() => setLecture((v) => !v)} className={bouton(lecture)}>
              {lecture ? '⏸ Pause' : '▶ Animation'}
            </button>
            {longue ? (
              <>
                <input
                  type="range"
                  min={0}
                  max={serie.frames.length - 1}
                  step={1}
                  value={Math.min(numero, serie.frames.length - 1)}
                  onChange={(e) => {
                    setLecture(false);
                    setNumero(Number(e.target.value));
                  }}
                  aria-label="Image affichée"
                  className="min-w-[10rem] flex-1 accent-brand"
                />
                <span className="min-w-[8.5rem] text-sm font-semibold tabular-nums">{libelleImage(serie.frames[Math.min(numero, serie.frames.length - 1)])}</span>
                <button type="button" onClick={() => { setLecture(false); setNumero(rangMaintenant(serie.frames)); }} className={bouton(numero === rangMaintenant(serie.frames))}>
                  Maintenant
                </button>
              </>
            ) : (
              serie.frames.map((f, i) => (
                <button key={f.file} type="button" aria-pressed={numero === i} onClick={() => { setLecture(false); setNumero(i); }} className={bouton(numero === i)}>
                  {f.kind === 'observation' ? (f.offset_minutes === 0 ? 'Maintenant' : `${f.offset_minutes} min`) : `+${f.lead_minutes} min`}
                </button>
              ))
            )}
          </div>
        )}
        {periode && duree.heures > periode.heures && (
          <p className="w-full text-sm text-muted">
            Images disponibles {plageRadar(periode.debut, periode.fin)} : l’animation couvre {periode.heures}h au lieu de {duree.heures}h.
          </p>
        )}
      </div>
      {erreurExport && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {erreurExport}
        </p>
      )}

      {erreur ? (
        <p role="alert" className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4 text-danger">
          {erreur}
          <button type="button" onClick={() => setEssai((n) => n + 1)} className="rounded-lg border border-border px-3 py-1 text-sm text-text">
            Réessayer
          </button>
        </p>
      ) : !index || !pixels ? (
        <p className="text-sm text-muted">Chargement du radar…</p>
      ) : (
        <div {...clicPause(lecture, () => setLecture((v) => !v), !etat)} style={{ width: L * facteur, height: H * facteur, margin: '0 auto' }}>
          <div ref={carteRef} style={{ width: L, height: H, transform: `scale(${facteur})`, transformOrigin: 'top left', position: 'relative', overflow: 'hidden', background: hab.mer, fontFamily: POLICE, color: hab.titre }}>
            <svg width={L} height={H} viewBox={`0 0 ${L} ${H}`} style={{ position: 'absolute', left: 0, top: 0 }}>
              <rect width={L} height={H} fill={hab.mer} />
              <g transform={transformation}>
                <TerresCote terres={terres} visible={visible} departements={contoursDep} terre={hab.terres} frontiere={hab.frontieres} largeurFrontiere={1} />
                {contoursDep.map((c) => (
                  <path key={c.code} d={c.d} fill={hab.france} />
                ))}
              </g>
              {radarUrl && <image href={radarUrl} x={0} y={0} width={L} height={H} preserveAspectRatio="none" />}
              <g transform={transformation}>
                {contoursDep.map((c) => (
                  <path key={c.code} d={c.d} fill="none" stroke={hab.titre} strokeOpacity={selection.has(c.code) ? (niveau === 'france' ? 0.32 : 0.62) : 0.14} strokeWidth={selection.has(c.code) ? (niveau === 'france' ? 0.7 : 1.3) : 0.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                ))}
              </g>
              {etiquettes.map((e) => (
                <g key={e.nom}>
                  <circle cx={e.x} cy={e.y} r={4.2} fill={hab.point.fond} stroke={hab.point.bord} strokeWidth={1.5} />
                  <text x={e.gauche ? e.x - 9 : e.x + 9} y={e.y + 5.5} textAnchor={e.gauche ? 'end' : 'start'} fontFamily={POLICE} fontSize={15.5} fontWeight={800} fill={hab.ville.fond} stroke={hab.ville.halo} strokeWidth={3.4} strokeLinejoin="round" paintOrder="stroke">
                    {e.nom}
                  </text>
                </g>
              ))}
            </svg>

            {/* Haut : marque et heure, titre, sous-titre. */}
            <div style={{ position: 'absolute', left: T.x, top: T.y, width: T.w, display: 'flex', flexDirection: 'column' }}>
              <div style={{ height: 40, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
                <div style={{ height: 36, display: 'flex', alignItems: 'center', flex: 'none' }}>
                  {logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logoUrl} alt="" style={{ height: 36, width: 'auto', borderRadius: 6, background: logo?.fondBlanc !== false ? '#fff' : undefined, padding: logo?.fondBlanc !== false ? 2 : 0, boxSizing: 'border-box' }} />
                  ) : (
                    <span style={{ fontSize: T.w < 500 ? 21 : 24, fontWeight: 900, letterSpacing: '-0.02em', whiteSpace: 'nowrap', color: hab.signature }}>
                      <span style={{ color: '#e00020' }}>A</span>lertes-meteo.com
                    </span>
                  )}
                </div>
                <div style={{ height: 36, display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', borderRadius: 18, background: hab.date.fond, color: hab.date.texte, border: habillageId === 'marine' ? undefined : `1.5px solid ${hab.date.trait}`, boxSizing: 'border-box', fontSize: T.w < 500 ? 17 : 18, flex: 'none', fontWeight: 800, letterSpacing: '0.01em', whiteSpace: 'nowrap' }}>
                  <span>{pastille[0]}</span>
                  <span style={{ width: 1.5, height: 20, background: hab.date.trait }} />
                  <span>{pastille[1]}</span>
                </div>
              </div>
              <div style={{ marginTop: 18, fontSize: T.titre, fontWeight: 800, lineHeight: `${T.interligne}px`, letterSpacing: '-0.015em', whiteSpace: 'pre-wrap' }}>
                {morceauxTitre.map((m, i) =>
                  m.startsWith('[') && m.endsWith(']') ? (
                    <span key={i} style={{ display: 'inline-block', padding: '0 14px', margin: '0 2px', borderRadius: 14, lineHeight: 1.12, whiteSpace: 'nowrap', background: surlignage.fond, color: surlignage.texte }}>
                      {m.slice(1, -1)}
                    </span>
                  ) : (
                    <span key={i}>{m}</span>
                  )
                )}
              </div>
              <div style={{ marginTop: 8, fontSize: T.sous, fontWeight: 500, lineHeight: 1.3, color: hab.secondaire }}>{sousTitre}</div>
              {periode && serie && image && <FriseRadar frames={serie.frames} image={image} largeur={Math.min(T.w, 560)} rail={hab.contourLegende} plein={hab.titre} bord={hab.bordBulle} texte={hab.secondaire} />}
            </div>

            {/* Pastilles d'intensité aux villes sous la pluie. */}
            {etiquettes
              .filter((e) => e.classe >= 0)
              .map((e) => {
                const c = legendeImage[e.classe];
                return (
                  <div
                    key={`p${e.nom}`}
                    style={{
                      position: 'absolute',
                      left: e.gauche ? e.x - 9 - e.wNom - 6 - e.wPastille : e.x + 9 + e.wNom + 6,
                      top: e.y - 11,
                      height: 22,
                      width: e.wPastille,
                      padding: 0,
                      justifyContent: 'center',
                      borderRadius: 11,
                      background: c.color,
                      color: encreSur(c.color, hab.encreSurClair),
                      fontSize: 12.5,
                      fontWeight: 800,
                      whiteSpace: 'nowrap',
                      display: 'flex',
                      alignItems: 'center',
                      border: `2px solid ${hab.bordBulle}`,
                      boxShadow: hab.anneauBulle ? `0 0 0 1px ${hab.anneauBulle}` : undefined,
                      boxSizing: 'border-box',
                    }}
                  >
                    {c.label}
                  </div>
                );
              })}

            {/* Pied : légende de l'intensité, puis source. */}
            <div style={{ position: 'absolute', left: mise.pied.x, bottom: mise.pied.bas, width: mise.pied.w, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ width: mise.pied.legende }}>
                {/* La note passe entière à la ligne quand la légende est étroite (16:9) ; avec la prévision, la place de deux lignes est
                    gardée sur toutes les images, pour que la barre ne bouge pas quand « radar Météo-France » devient « prévision des modèles ». */}
                <div style={{ fontSize: 14, lineHeight: 1.25, display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', alignContent: 'flex-end', columnGap: 10, rowGap: 2, minHeight: periode?.prevision && mise.pied.legende < 480 ? 40 : undefined }}>
                  <span style={{ fontWeight: 900, letterSpacing: '0.07em', fontSize: 15, whiteSpace: 'nowrap' }}>{legendeNeige.length ? 'INTENSITÉ DES PRÉCIPITATIONS' : 'INTENSITÉ DE LA PLUIE'}</span>
                  <span style={{ whiteSpace: 'nowrap', fontWeight: image?.kind === 'prevision' ? 800 : 500, color: image?.kind === 'prevision' ? '#e00020' : hab.secondaire }}>{image?.kind === 'prevision' ? 'prévision des modèles' : 'radar Météo-France'}</span>
                </div>
                {(() => {
                  // Avec de la neige prévue : la pluie sur les trois quarts, la neige (roses) à droite.
                  const ecart = legendeNeige.length ? 12 : 0;
                  const wNeige = legendeNeige.length ? Math.round(mise.pied.legende * 0.26) : 0;
                  const wPluie = mise.pied.legende - wNeige - ecart;
                  const pasEtiquette = wPluie / legende.length >= 40 ? 2 : 4;
                  const barre = { display: 'flex', height: 13, borderRadius: 7, overflow: 'hidden', boxShadow: `0 0 0 1px ${hab.contourLegende}` } as const;
                  const etiquette = { position: 'absolute' as const, top: 0, textAlign: 'center' as const, fontSize: 14, fontWeight: 800, color: hab.reperes, lineHeight: '21px', whiteSpace: 'nowrap' as const };
                  return (
                    <>
                      <div style={{ marginTop: 7, display: 'flex', gap: ecart }}>
                        <div style={{ ...barre, width: wPluie }}>
                          {legende.map((c) => (
                            <div key={c.label} style={{ flex: 1, background: c.color }} />
                          ))}
                        </div>
                        {wNeige > 0 && (
                          <div style={{ ...barre, width: wNeige }}>
                            {legendeNeige.map((c) => (
                              <div key={c.label} style={{ flex: 1, background: c.color }} />
                            ))}
                          </div>
                        )}
                      </div>
                      <div style={{ position: 'relative', height: 21, marginTop: 5 }}>
                        {legende.map((c, i) =>
                          i % pasEtiquette === 0 ? (
                            <div key={c.label} style={{ ...etiquette, left: ((i + 0.5) / legende.length) * wPluie - 48, width: 96 }}>
                              {c.label}
                            </div>
                          ) : null
                        )}
                        {wNeige > 0 && <div style={{ ...etiquette, left: wPluie + ecart, width: wNeige }}>Neige</div>}
                      </div>
                    </>
                  );
                })()}
              </div>
              <div style={{ fontSize: 14, fontWeight: 500, lineHeight: 1.3, color: hab.source }}>{typographieFr(pied)}</div>
            </div>
          </div>
        </div>
      )}
      {index && (
        <p className="mt-2 text-xs text-muted">
          Format {mise.id === 'print' ? `presse imprimée (${sortie.largeur} × ${sortie.hauteur} px à ${DPI_IMPRESSION} dpi, ${largeurCm} cm de large)` : `${mise.ratio} (${sortie.largeur} × ${sortie.hauteur} px à l’export)`}. Radar : mosaïque nationale de Météo-France, une image toutes les 5 minutes ; les images « extrapolation » sont un calcul d’Alertes-Météo à partir du mouvement des pluies, pas une prévision officielle. {longue
            ? `Animation des dernières heures : une image toutes les ${duree.heures <= 3 ? 5 : 15} minutes (historique gardé sur notre serveur), puis ${periode?.prevision ? `la prévision heure par heure, moyenne des modèles ${nomsModeles} recalculée chaque heure sur notre serveur (pluie aux couleurs du radar, neige en roses)` : 'l’extrapolation'} ; ${serie?.frames.length ?? 0} images, vidéo d’environ ${Math.round((serie?.frames ?? []).reduce((t, f) => t + (f.kind === 'prevision' ? DUREE_IMAGE_PREVUE : duree.image), 3))} secondes en fondu enchaîné ; GIF en boucle, grand côté de 960 px, une cinquantaine d’images au plus.`
            : `La vidéo et le GIF sont faits des ${serie?.frames.length ?? 0} images (vidéo en fondu enchaîné ; GIF en boucle, grand côté de 960 px ; format 4:5 pour la presse imprimée).`}
        </p>
      )}
    </div>
  );
}
