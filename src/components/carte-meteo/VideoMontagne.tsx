'use client';

import { clicPause } from '@/lib/clic-pause';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo } from 'mediabunny';
import { HABILLAGES, MISES, type IdFormat, type IdHabillage } from '@/lib/carte-meteo/affiche-style';
import { tailleExport } from '@/lib/carte-meteo/formats-export';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { typographieFr } from '@/lib/carte-meteo/affiche-textes';
import { MODELES, type ModeleMeteo } from '@/lib/carte-meteo/previsions-modeles';
import { horsZone, infoModeleVideo, nomCompletModele, texteRun } from '@/lib/carte-meteo/modeles-video';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import type { PointsNeige } from '@/lib/carte-meteo/sources';
import { capturerCalqueTexte } from '@/lib/carte-meteo/ExportJpg';
import { statsDe, type CarteTexte, type RubriqueTexte } from '@/lib/carte-meteo/texte-ia';
import { ZONES_NEIGE, zoneNeige, type IdZoneNeige } from '@/lib/carte-meteo/zones-neige';
import {
  POLICE_NEIGE,
  calculerChamp,
  chargerRelief,
  creerFlocons,
  dessinerDessus,
  dessinerFond,
  dessinerImage,
  dureesVideo,
  enEau,
  geometrie,
  ombrageFond,
  periodeChamp,
  placer,
  textesAuto,
  type Champ,
  type GrandeurVideo,
  type Relief,
  type Scene,
} from '@/lib/carte-meteo/video-neige';
import { creerPluie } from '@/lib/carte-meteo/video-pluie';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { useTerres } from './FondStyle';
import TexteSurCarte from './TexteSurCarte';
import ChoixVilles, { useVillesChoisies, type VilleChoisie } from './ChoixVilles';
import ChoixMusique, { useMusique } from './ChoixMusique';
import { preparerPisteSon } from '@/lib/carte-meteo/video-musique';
import { arrondiPluie, bornesDe, libelleBorne, periodesProposees, pluieDeLaPeriode, stationDeLaVille, stationsDesBulles, type Periode, type ReponsePluieRelevee } from '@/lib/carte-meteo/pluie-relevee';
const JOURS_MAX = 7;
const AUCUNE_HEURE: string[] = [];
/** Pluie et neige tombées (radar, pluviomètres, AROME, stations) : explication sous la vidéo, à la place de celle de la prévision. */
const EXPLICATION_TOMBEE: Partial<Record<GrandeurVideo, string>> = {
  neige: 'Neige fraîche tombée',
  'pluie-neige': 'Pluie (turquoise, puis jaune et rouge quand elle a été forte) et neige fraîche (du bleu au violet) tombées : la couleur est celle de ce qui a dominé à chaque endroit',
  total: 'Total des précipitations tombées, pluie et neige comptées en eau',
};
/** « mercredi 23, 7h00 » */
const jourHeure = (ms: number) =>
  `${new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric' }).format(ms)}, ${Number(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', hourCycle: 'h23' }).format(ms).replace(/\D/g, ''))}h00`;
const FORMATS: { id: IdFormat; libelle: string }[] = [
  { id: '4x5', libelle: '4:5 · Facebook / Instagram' },
  { id: '9x16', libelle: '9:16 · Stories / TikTok' },
  { id: '16x9', libelle: '16:9 · Presse en ligne, YouTube' },
];
const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
const champTexte = 'w-full rounded-lg border border-border bg-surface p-1.5 text-sm';
const bouton = (actif: boolean) => `rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${actif ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-bg hover:border-[#e00020]'}`;

const jourEtHeure = (ms: number) => `${new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long' }).format(ms)} ${new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', hourCycle: 'h23' }).format(ms)}`;

/** Relief chargé une seule fois par page, d'une zone et d'une vidéo à l'autre. */
const reliefsCharges = new Map<string, Promise<Relief>>();
/** Ligne de source d'une carte fixe : plus d'« heure affichée », c'est le bilan de la période. */
const sourceFixe = (s: string) =>
  s
    .replace('● température prévue à l’heure affichée, ▼ la plus basse depuis le début.', '● température la plus basse prévue sur la période.')
    .replace('⚡ orage prévu à l’heure affichée · hachures : risque d’orage', '⚡ orage prévu pendant la période · hachures : risque d’orage le plus fort');

const relief = (nom: string) => {
  let p = reliefsCharges.get(nom);
  if (!p) {
    p = chargerRelief(nom);
    reliefsCharges.set(nom, p);
    p.catch(() => reliefsCharges.delete(nom));
  }
  return p;
};
const INFOS: Record<GrandeurVideo, { fichier: string; aria: string; explication: string }> = {
  'pluie-obs': { fichier: 'pluies-tombees', aria: 'Vidéo des pluies tombées', explication: 'Pluie tombée, mesurée heure par heure par les stations Météo-France' },
  neige: { fichier: 'neige', aria: 'Vidéo des chutes de neige', explication: 'Neige fraîche prévue' },
  'pluie-neige': { fichier: 'pluie-neige', aria: 'Vidéo de la pluie et de la neige', explication: 'Pluie (turquoise, puis jaune et rouge quand elle est forte) et neige fraîche (du bleu au violet) prévues : la couleur est celle de ce qui domine à chaque endroit' },
  total: { fichier: 'precipitations', aria: 'Vidéo du total des précipitations', explication: 'Total des précipitations prévues, pluie et neige comptées en eau' },
  orages: {
    fichier: 'orages',
    aria: 'Vidéo des précipitations et des orages',
    explication:
      'Total des précipitations prévues (pluie et neige comptées en eau), avec le risque d’orage heure par heure : hachures jaunes (faible), orange (modéré), rouges (fort) ou violettes (sévère), et éclairs là où le risque est au moins modéré. Risque d’orage du modèle (pas de risque sans pluie)',
  },
  rafales: {
    fichier: 'rafales',
    aria: 'Vidéo des rafales de vent',
    explication: 'Rafales de vent prévues : la plus forte depuis le début de la vidéo, coloriée à partir de 35 km/h (vert) jusqu’aux tempêtes (rouge puis violet)',
  },
  froid: {
    fichier: 'froid',
    aria: 'Vidéo de la vague de froid',
    explication:
      'Température prévue heure par heure, avec des cristaux de givre qui scintillent là où il gèle (plus nombreux et plus grands quand il fait plus froid), une ligne bleu nuit à 0 °C et un filet blanc tous les 5 °C',
  },
};

/**
 * Vidéo de neige et de pluie (France, massifs, Pyrénées-Orientales, pourtour méditerranéen), dans le style des affiches : la neige, la
 * pluie et la neige, le total des précipitations, ou le total avec les orages, s'accumulent heure après heure, suivant le relief, avec
 * les stations de ski, villes et sommets.
 * Export en MP4 (avec une musique au choix) et en JPG, avec le texte posé sur la carte.
 */
export default function VideoMontagne({ logoId = 'aucun', grandeur, dejaTombe = false }: { logoId?: string; grandeur: GrandeurVideo; dejaTombe?: boolean }) {
  /** Pluies tombées : relevés des stations, et non la prévision d'un modèle. */
  const releves = grandeur === 'pluie-obs';
  /** Neige, pluie et neige, total : prévu par les modèles, ou déjà tombé (radar et pluviomètres de Météo-France, AROME, stations). */
  const tombeePossible = grandeur === 'neige' || grandeur === 'pluie-neige' || grandeur === 'total';
  const [tombeChoisi, setTombe] = useState(false);
  // « Neige tombée (hier…) » de la page Actu : déjà tombé d'emblée, sans le choix « Prévu ».
  const tombe = tombeePossible && (dejaTombe || tombeChoisi);
  // Les pluies tombées s'ouvrent sur les Pyrénées-Orientales, et gardent leur zone à part.
  const cleZone = releves ? 'video-pluies-tombees-zone' : 'video-montagne-zone';
  const [zoneId, setZoneId] = useState<IdZoneNeige>(releves ? 'po' : 'pyrenees');
  // Zone gardée d'une visite à l'autre.
  useEffect(() => {
    try {
      const gardee = localStorage.getItem(cleZone);
      setZoneId(!gardee && releves ? 'po' : zoneNeige(gardee).id);
    } catch {}
  }, [cleZone, releves]);
  const choisirZone = (id: IdZoneNeige) => {
    setZoneId(id);
    try {
      localStorage.setItem(cleZone, id);
    } catch {}
  };
  const zone = zoneNeige(zoneId);
  const info = INFOS[grandeur];
  // Villes importantes choisies pour la zone (vide : bulles automatiques).
  const choixVilles = useVillesChoisies(zone.deps);
  const choisies = choixVilles.villes;
  const zoneChoisie = useMemo(() => ({ ...zone, choisies: choisies.map((v) => ({ nom: v.nom, lat: v.lat, lon: v.lon, bas: v.alt, haut: v.alt, simple: true })) }), [zone, choisies]);
  /** Sommets et stations de ski de la zone, proposés avec les communes. */
  const lieuxZone = useMemo(() => {
    const vus = new Map<string, VilleChoisie>();
    for (const s of [...zone.stations, ...(zone.stationsPluie ?? [])]) if (!vus.has(s.nom)) vus.set(s.nom, { nom: s.nom, lat: s.lat, lon: s.lon, alt: s.simple ? s.haut : s.bas, dep: zone.deps.length === 1 ? zone.deps[0] : '' });
    return zone.id === 'france' || releves ? [] : [...vus.values()];
  }, [zone, releves]);
  const [modeleChoisi, setModele] = useState<ModeleMeteo>('cep');
  // Modèle qui ne couvre pas la zone : la vidéo passe au CEP, et la page dit pourquoi.
  const raison = horsZone(modeleChoisi, zone.deps);
  const modele: ModeleMeteo = raison ? 'cep' : modeleChoisi;
  const [jours, setJours] = useState(3);
  /** Jour de début de la vidéo : 0 aujourd'hui (minuit), 1 demain… */
  const [debutJour, setDebutJour] = useState(0);
  // Vitesse de l'animation en %, de 5 en 5 (100 % : vitesse normale), gardée d'une visite à l'autre.
  const [pourcent, setPourcent] = useState(100);
  useEffect(() => {
    try {
      const v = Number(localStorage.getItem('video-montagne-vitesse-pct'));
      if (v >= 5 && v <= 100 && v % 5 === 0) setPourcent(v);
    } catch {}
  }, []);
  const choisirPourcent = (v: number) => {
    setPourcent(v);
    try {
      localStorage.setItem('video-montagne-vitesse-pct', String(v));
    } catch {}
  };
  const vitesse = pourcent / 100;
  // Vidéo animée, ou carte fixe : le bilan de toute la période sur une seule image.
  const [fixe, setFixe] = useState(false);
  const [formatId, setFormatId] = useState<IdFormat>('4x5');
  const [habillageId, setHabillageId] = useState<IdHabillage>('journal');
  const [titreSaisi, setTitreSaisi] = useState<string | null>(null);
  const [donnees, setDonnees] = useState<{ cle: string; d: PointsNeige | null } | null>(null);
  const [reliefsZone, setReliefs] = useState<{ zone: IdZoneNeige; liste: Relief[] } | null>(null);
  const reliefs = reliefsZone?.zone === zone.id ? reliefsZone.liste : null;
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [policePrete, setPolicePrete] = useState(false);
  const [lecture, setLecture] = useState(true);
  const [temps, setTemps] = useState(0);
  const [etat, setEtat] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [largeurColonne, setLargeurColonne] = useState(800);
  const colonneRef = useRef<HTMLDivElement>(null);
  const carteRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const calqueRef = useRef<HTMLCanvasElement | null>(null);
  const tempsRef = useRef(0);
  const musique = useMusique();

  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const hab = HABILLAGES[habillageId];
  const mise = useMemo(() => {
    const m = MISES.find((x) => x.id === formatId)!;
    // 9:16 : en-tête descendu sous les boutons de TikTok / Stories (3 lignes de titre tiennent encore au-dessus de la carte).
    return m.id === '9x16' ? { ...m, texte: { ...m.texte, y: 160 } } : m;
  }, [formatId]);

  useEffect(() => {
    let actif = true;
    Promise.all(zone.reliefs.map(relief))
      .then((liste) => actif && setReliefs({ zone: zone.id, liste }))
      .catch(() => actif && setErreur('Relief indisponible.'));
    return () => {
      actif = false;
    };
  }, [zone]);
  useEffect(() => {
    document.fonts
      .load(`800 40px ${POLICE_NEIGE}`)
      .then(() => document.fonts.load(`500 20px ${POLICE_NEIGE}`))
      .catch(() => {})
      .finally(() => setPolicePrete(true));
    const colonne = colonneRef.current;
    if (!colonne) return;
    const observateur = new ResizeObserver(() => setLargeurColonne(colonne.clientWidth));
    observateur.observe(colonne);
    return () => observateur.disconnect();
  }, []);
  // Textes proposés de nouveau quand la zone ou la carte change.
  useEffect(() => {
    setTitreSaisi(null);
  }, [zone.id, grandeur]);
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

  const orages = grandeur === 'orages';
  const rafales = grandeur === 'rafales';
  const cle = tombe ? `${zone.id}|observe` : `${zone.id}|${modele}|${orages ? 'orage' : ''}${rafales ? 'rafale' : ''}`;
  useEffect(() => {
    if (releves || donnees?.cle === cle) return;
    const controleur = new AbortController();
    setErreur(null);
    fetch(`/api/carte-meteo/neige-massif/?massif=${zone.id}&modele=${tombe ? 'observe' : modele}${orages ? '&orage=1' : ''}${rafales ? '&rafale=1' : ''}&v=6`, { signal: controleur.signal })
      .then(async (r) => {
        if (r.ok) return (await r.json()) as PointsNeige;
        // Le serveur explique pourquoi (modèle arrêté, rien publié pour la zone…).
        const corps = (await r.json().catch(() => null)) as { erreur?: string } | null;
        throw new Error(corps?.erreur ?? (tombe ? 'Cumuls tombés indisponibles pour le moment.' : 'Prévisions indisponibles pour le moment.'));
      })
      .then((d) => setDonnees({ cle, d }))
      .catch((e: Error) => {
        if (e.name === 'AbortError') return;
        setErreur(e.message);
        setDonnees({ cle, d: null });
      });
    return () => controleur.abort();
  }, [cle, zone.id, modele, orages, releves, tombe, donnees?.cle]);

  // Pluies tombées : relevés horaires des quatre derniers jours, puis la période choisie.
  const [pluies, setPluies] = useState<{ zone: IdZoneNeige; r: ReponsePluieRelevee } | null>(null);
  // Pluie et neige tombées : d'hier minuit à maintenant, ou tout ce qui est gardé.
  const [periodeChoisie, setPeriodeChoisie] = useState<{ id: string; periode?: Periode }>({ id: releves ? 'hier' : 'hier-aujourdhui' });
  useEffect(() => {
    if (!releves) return;
    const controleur = new AbortController();
    setErreur(null);
    fetch(`/api/carte-meteo/pluie-relevee/?massif=${zone.id}`, { signal: controleur.signal })
      .then(async (r) => {
        const corps = (await r.json().catch(() => null)) as (ReponsePluieRelevee & { erreur?: string }) | null;
        if (!r.ok || !corps?.heures) throw new Error(corps?.erreur ?? 'Relevés indisponibles pour le moment.');
        setPluies({ zone: zone.id, r: corps });
      })
      .catch((e: Error) => {
        if (e.name !== 'AbortError') setErreur(e.message);
      });
    return () => controleur.abort();
  }, [releves, zone.id]);
  const reponsePluies = releves && pluies?.zone === zone.id ? pluies.r : null;
  const tombees = tombe && donnees?.cle === cle ? donnees.d : null;
  const heuresPeriode = releves ? (reponsePluies?.heures ?? AUCUNE_HEURE) : (tombees?.t ?? AUCUNE_HEURE);
  const bornes = useMemo(() => bornesDe(heuresPeriode), [heuresPeriode]);
  const proposees = useMemo(() => {
    const liste: { id: string; libelle: string; periode: Periode }[] = periodesProposees(bornes, Date.now());
    if (!tombe || bornes.length < 3) return liste;
    // Tout ce qui est gardé (quatre jours au plus), proposé en premier.
    const tout = { debut: bornes[0], fin: bornes[bornes.length - 1] };
    return [{ id: 'tout', libelle: `Tout, depuis ${libelleBorne(tout.debut, false)}`, periode: tout }, ...liste.filter((p) => p.periode.debut !== tout.debut || p.periode.fin !== tout.fin)];
  }, [bornes, tombe]);
  const periode = useMemo((): Periode | null => {
    if (!bornes.length) return null;
    const p = periodeChoisie.periode;
    if (p && p.debut >= bornes[0] && p.fin <= bornes[bornes.length - 1]) return p;
    return (proposees.find((x) => x.id === periodeChoisie.id) ?? proposees[0])?.periode ?? { debut: bornes[0], fin: bornes[bornes.length - 1] };
  }, [bornes, periodeChoisie, proposees]);
  const cumuls = useMemo(() => (reponsePluies && periode ? pluieDeLaPeriode(reponsePluies, zone.deps, periode) : null), [reponsePluies, periode, zone]);
  /** Villes choisies : la station qui les représente (null : aucune assez proche). */
  const stationsVilles = useMemo(() => (cumuls ? choisies.map((v) => ({ v, s: stationDeLaVille(cumuls.completes, v) })) : []), [cumuls, choisies]);
  const pointsReleves = useMemo((): PointsNeige | null => {
    if (!cumuls) return null;
    const cleDe = (s: { lat: number; lon: number }) => `${s.lat}|${s.lon}`;
    // Deux villes choisies, même station : une seule bulle.
    const voulues = [...new Map(stationsVilles.flatMap(({ s }) => (s ? [[cleDe(s), s] as const] : [])).reverse()).values()].reverse();
    const liste = voulues.length ? voulues : stationsDesBulles(cumuls.completes, zone.lieux, zone.deps.length > 5 ? 26 : 16);
    // La plus arrosée est toujours dans la liste : c'est elle que cite le titre.
    const premiere = cumuls.completes[0];
    const avec = liste.some((s) => cleDe(s) === cleDe(premiere)) ? liste : [...liste, premiere];
    return { ...cumuls.points, releves: avec.map((s) => ({ nom: s.nom, lat: s.lat, lon: s.lon, alt: s.alt, serie: s.serie, choisie: voulues.includes(s) })) };
  }, [cumuls, stationsVilles, zone]);

  /** Pluie et neige tombées : les heures de la période choisie. */
  const pointsTombes = useMemo((): PointsNeige | null => {
    if (!tombees || !periode) return null;
    const gardes = tombees.t.flatMap((t, i) => (Date.parse(t) > periode.debut && Date.parse(t) <= periode.fin ? [i] : []));
    if (!gardes.length) return null;
    const couper = <T,>(serie: T[]) => gardes.map((i) => serie[i]);
    return { ...tombees, debut: new Date(periode.debut).toISOString(), t: couper(tombees.t), p: tombees.p.map(couper), tc: tombees.tc.map(couper) };
  }, [tombees, periode]);
  /** Heures de la période où le radar n'est lu que sur ses images de 15 minutes (avant le début de son archive). */
  const heuresImages = pointsTombes?.observe?.heuresImages.filter((h) => pointsTombes.t.includes(h)) ?? [];

  const pointsComplets = releves ? pointsReleves : tombe ? pointsTombes : donnees?.cle === cle ? donnees.d : null;
  const dernier = pointsComplets ? Date.parse(pointsComplets.t[pointsComplets.t.length - 1]) : 0;
  const minuitDepart = pointsComplets ? Date.parse(pointsComplets.debut ?? pointsComplets.t[0]) : 0;
  /** Jours couverts par le modèle depuis minuit aujourd'hui. */
  const joursModele = pointsComplets ? Math.max(1, Math.min(JOURS_MAX, Math.floor((dernier - minuitDepart) / 86_400_000 + 0.25))) : JOURS_MAX;
  const decalage = releves || tombe ? 0 : Math.min(debutJour, joursModele - 1);
  // Vidéo qui commence un autre jour : les pas avant ce minuit-là sont retirés (les cumuls et les extrêmes repartent de zéro).
  const points = useMemo((): PointsNeige | null => {
    if (!pointsComplets || decalage === 0) return pointsComplets;
    const debut = minuitDepart + decalage * 86_400_000;
    const gardes = pointsComplets.t.flatMap((t, i) => (Date.parse(t) > debut + 60_000 ? [i] : []));
    const couper = <T,>(serie: T[]) => gardes.map((i) => serie[i]);
    return {
      ...pointsComplets,
      debut: new Date(debut).toISOString(),
      t: couper(pointsComplets.t),
      p: pointsComplets.p.map(couper),
      tc: pointsComplets.tc.map(couper),
      ...(pointsComplets.o ? { o: pointsComplets.o.map(couper) } : {}),
      ...(pointsComplets.r ? { r: pointsComplets.r.map(couper) } : {}),
    };
  }, [pointsComplets, decalage, minuitDepart]);
  const joursMax = Math.max(1, joursModele - decalage);
  const joursRetenus = releves || tombe ? (periode ? (periode.fin - periode.debut) / 86_400_000 : 1) : Math.min(jours, joursMax);
  /** « dim. 20 déc. » d'un jour de la période proposée. */
  const jourDuDebut = (k: number) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(minuitDepart + k * 86_400_000 + 12 * 3_600_000));
  // « Modèle CEP (ECMWF) », ou « Moyenne de 12 modèles » (leur liste est écrite sous les boutons : trop longue pour l'image).
  const moyennes = points?.modeles?.map((m) => `${infoModeleVideo(m).libelle}${points.runs?.[m] ? ` (${texteRun(points.runs[m], true)})` : ''}`).join(', ');
  // Passage (run) du modèle choisi.
  const run = points && !releves && !tombe && modele !== 'moyenne' ? texteRun(points.runTime) : null;
  const sourceModele = releves
    ? 'Relevés des stations Météo-France'
    : tombe
      ? 'Radar et pluviomètres de Météo-France, modèle AROME là où le radar voit mal, températures des stations'
      : modele === 'moyenne' ? (points?.modeles ? `Moyenne de ${points.modeles.length} modèles` : 'Moyenne des modèles') : `Modèle ${nomCompletModele(modele)}`;

  // Calculs lourds, par étapes : géométrie et relief ombré (format), champ de neige (données), fond, textes.
  const largeurSortie = tailleExport(formatId).largeur;
  // Contours des départements de la zone : la carte 16:9 glisse vers le milieu sans toucher le titre ni la légende.
  const contoursZone = useMemo(() => contours.filter((c) => zone.deps.includes(c.code)), [contours, zone]);
  const g = useMemo(() => geometrie(mise, largeurSortie, zone.boite, contoursZone), [mise, largeurSortie, zone, contoursZone]);
  const ombre = useMemo(() => (reliefs ? ombrageFond(g, reliefs, zone.latitude) : null), [g, reliefs, zone]);
  const contoursCarte = useMemo(() => contours.map((c) => ({ code: c.code, d: c.d, boite: c.boite })), [contours]);
  const champ = useMemo(
    () => (points && reliefs && ombre && contoursCarte.length ? calculerChamp(g, zoneChoisie, grandeur, points, reliefs, contoursCarte, joursRetenus, ombre) : null),
    [g, zoneChoisie, grandeur, points, reliefs, ombre, contoursCarte, joursRetenus]
  );
  const fond = useMemo(() => (ombre && contoursCarte.length && terres.anneaux.length ? dessinerFond(g, hab, terres, contoursCarte, ombre) : null), [g, hab, terres, contoursCarte, ombre]);
  const auto = useMemo(() => (champ ? textesAuto(champ, sourceModele, zone) : null), [champ, sourceModele, zone]);
  const placement = useMemo(() => (champ ? placer(g, champ, (formatId === '16x9' ? 9 : 8) + (releves ? (zone.deps.length > 5 ? 6 : 3) : 0), zone.villes, !!zone.plaine && !releves) : null), [g, champ, formatId, zone, releves]);
  const titre = typographieFr(titreSaisi ?? auto?.titre ?? '');
  const sousTitre = typographieFr(auto?.sousTitre ?? '');
  const dessus = useMemo(
    () => (auto && placement && champ && policePrete ? dessinerDessus(g, hab, terres, contoursCarte, placement, { titre, sousTitre, source: fixe ? sourceFixe(auto.source) : auto.source, fixe }, logo, champ) : null),
    [g, hab, terres, contoursCarte, placement, titre, sousTitre, auto, logo, policePrete, champ, fixe]
  );
  const flocons = useMemo(() => (champ ? creerFlocons(champ, g.ratio) : []), [champ, g.ratio]);
  const pluie = useMemo(() => (champ ? creerPluie(champ, g.ratio) : null), [champ, g.ratio]);
  const scene: Scene | null = useMemo(
    () => (champ && fond && dessus && placement && pluie ? { g, hab, champ, fond, dessus, placement, flocons, pluie, jours: joursRetenus, vitesse, fixe } : null),
    [g, hab, champ, fond, dessus, placement, flocons, pluie, joursRetenus, vitesse, fixe]
  );
  const duree = dureesVideo(joursRetenus, vitesse).total;

  // Lecture : une image par rafraîchissement de l'écran (à l'arrêt, l'image du moment choisi).
  useEffect(() => {
    if (!canvasRef.current) return;
    const c = canvasRef.current;
    // Sans données (modèle indisponible, chargement) : pas de carte d'un autre modèle laissée à l'écran.
    if (!scene) {
      c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
      return;
    }
    if (c.width !== g.L) c.width = g.L;
    if (c.height !== g.H) c.height = g.H;
    const ctx = c.getContext('2d')!;
    calqueRef.current ??= document.createElement('canvas');
    // À l'arrêt : dessin immédiat, sans attendre un rafraîchissement d'écran (absent quand l'onglet est en arrière-plan).
    if (!lecture || scene.fixe) {
      dessinerImage(ctx, scene, tempsRef.current, calqueRef.current);
      return;
    }
    let id = 0;
    let avant = performance.now();
    let dernierAffichage = 0;
    const boucle = (maintenant: number) => {
      // L'heure de la première image peut précéder `avant` : jamais de temps négatif.
      tempsRef.current = (tempsRef.current + Math.max(0, maintenant - avant) / 1000) % duree;
      if (maintenant - dernierAffichage > 200) {
        setTemps(tempsRef.current);
        dernierAffichage = maintenant;
      }
      avant = maintenant;
      dessinerImage(ctx, scene, tempsRef.current, calqueRef.current!);
      id = requestAnimationFrame(boucle);
    };
    id = requestAnimationFrame(boucle);
    return () => cancelAnimationFrame(id);
  }, [scene, lecture, duree, g.L, g.H]);

  const nomFichier = (ext: string) =>
    (releves || tombe) && periode
      ? `${info.fichier}${tombe ? '-tombee' : ''}-${zone.id}-${new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(periode.debut)}-${Math.round(joursRetenus * 24)}h-${formatId}${fixe ? '-carte-fixe' : ''}.${ext}`
      : `${info.fichier}-${zone.id}-${points?.t[0]?.slice(0, 10) ?? ''}-${joursRetenus}-jours-${modele}-${formatId}${fixe ? '-carte-fixe' : ''}.${ext}`;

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
      const texte = carteRef.current ? await capturerCalqueTexte(carteRef.current, mise.L, mise.H, g.L / mise.L) : null;
      const out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
      const source = new CanvasSource(c, { codec: 'avc', bitrate: debit, keyFrameInterval: 2 });
      out.addVideoTrack(source, { frameRate: fps });
      const envoyerSon = await preparerPisteSon(out, await musique.prete(), duree);
      await out.start();
      await envoyerSon();
      const nb = Math.round(duree * fps);
      for (let i = 0; i < nb; i++) {
        dessinerImage(ctx, scene, i / fps, calque);
        if (texte) ctx.drawImage(texte, 0, 0, g.L, g.H);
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
      console.error('Vidéo de montagne', e);
      setErreur((e as Error).message || "La vidéo n'a pas pu être créée.");
    } finally {
      setEtat(null);
    }
  }

  async function exporterJpg() {
    if (!scene) return;
    setErreur(null);
    try {
      const c = document.createElement('canvas');
      c.width = g.L;
      c.height = g.H;
      const ctx = c.getContext('2d')!;
      // En lecture : l'image finale (tout le cumul de la période) ; à l'arrêt : l'image affichée.
      dessinerImage(ctx, scene, lecture ? duree - 0.01 : tempsRef.current, document.createElement('canvas'));
      const texte = carteRef.current ? await capturerCalqueTexte(carteRef.current, mise.L, mise.H, g.L / mise.L) : null;
      if (texte) ctx.drawImage(texte, 0, 0, g.L, g.H);
      c.toBlob((b) => b && telechargerBlob(b, nomFichier('jpg')), 'image/jpeg', 0.92);
    } catch (e) {
      console.error('Image de la vidéo de montagne', e);
      setErreur("L'image n'a pas pu être créée.");
    }
  }

  /** Données du texte (« Générer le texte » et « Texte IA ») : les cumuls de la vidéo, rien d'autre. */
  const donneesTexte = (): CarteTexte | null => {
    const d = donneesBrutes();
    // Musique ajoutée à la vidéo : son crédit à la fin des textes.
    return d && musique.musique && !fixe ? { ...d, mention: '🎵 Musique originale : @RefletPopMusic' } : d;
  };
  const donneesBrutes = (): CarteTexte | null => {
    if (!champ) return null;
    if (releves) {
      if (!cumuls) return null;
      const court = titre.replace(/[[\]]/g, '');
      const valeurs = cumuls.completes.map((s) => ({ lieu: s.nom, departement: s.dep, valeur: arrondiPluie(s.total) }));
      const arrosees = valeurs.filter((v) => v.valeur > 0);
      return {
        type: 'Observations (stations Météo-France) : pluie tombée, cumul sur la période',
        titre: court.startsWith(zone.titre) && court.includes(':') ? court.slice(court.indexOf(':') + 1).trim() : court,
        periode: periodeChamp(champ),
        zone: zone.nom,
        source: 'Relevés horaires des stations Météo-France',
        // Rien n'est tombé : les stations à 0 mm, pour que le texte le dise.
        rubriques: [{ nom: 'Pluie tombée', unite: 'mm', sens: 'plus hautes', classement: (arrosees.length ? arrosees : valeurs).slice(0, 8), stats: statsDe(valeurs.map((v) => v.valeur)) }],
      };
    }
    const n = champ.cumuls.length - 1;
    type Station = Champ['stations'][number];
    if (grandeur === 'froid') {
      const court = titre.replace(/[[\]]/g, '');
      const lieu = (s: Station) => (s.a?.startsWith('au ') ? `Le ${s.a.slice(3)}` : s.nom);
      const valeurs = champ.stations.map((s) => ({ lieu: lieu(s), valeur: Math.round(s.bas[n]) }));
      return {
        type: `Prévision (${sourceModele}) : températures heure par heure, vague de froid`,
        titre: court.startsWith(zone.titre) && court.includes(':') ? court.slice(court.indexOf(':') + 1).trim() : court,
        periode: periodeChamp(champ),
        zone: zone.nom,
        source: `${sourceModele}, température ramenée à l’altitude par Alertes-Météo`,
        rubriques: [
          {
            nom: 'Température la plus basse prévue',
            unite: '°C',
            sens: 'plus basses',
            classement: [...valeurs].sort((a, b) => a.valeur - b.valeur).slice(0, 8),
            stats: statsDe(valeurs.map((v) => v.valeur)),
          },
        ],
      };
    }
    if (grandeur === 'rafales') {
      const court = titre.replace(/[[\]]/g, '');
      const valeurs = champ.stations.map((s) => ({ lieu: s.a?.startsWith('au ') ? `Le ${s.a.slice(3)}` : s.nom, valeur: Math.round(s.haut[n]) }));
      return {
        type: `Prévision (${sourceModele}) : rafales de vent maximales`,
        titre: court.startsWith(zone.titre) && court.includes(':') ? court.slice(court.indexOf(':') + 1).trim() : court,
        periode: periodeChamp(champ),
        zone: zone.nom,
        source: `${sourceModele}, calcul Alertes-Météo`,
        rubriques: [
          {
            nom: 'Rafale la plus forte prévue',
            unite: 'km/h',
            sens: 'plus hautes',
            classement: [...valeurs].sort((a, b) => b.valeur - a.valeur).slice(0, 8),
            stats: statsDe(valeurs.map((v) => v.valeur)),
          },
        ],
      };
    }
    // Pluie et neige tombées : « tombée » dans le nom de chaque rubrique.
    const t1 = tombe ? ' tombée' : '';
    const rubrique = (nom: string, unite: string, liste: Station[], serie: (s: Station) => number[]): RubriqueTexte => ({
      nom,
      unite,
      sens: 'plus hautes',
      // Les lieux sans rien ne sont pas classés (« 0 cm à… » n'apprend rien). « au mont Aigoual » : « Le mont Aigoual ».
      classement: liste.map((s) => ({ lieu: s.a?.startsWith('au ') ? `Le ${s.a.slice(3)}` : s.nom, valeur: Math.round(serie(s)[n]) })).filter((l) => l.valeur > 0).sort((a, b) => b.valeur - a.valeur).slice(0, 8),
    });
    const ski = champ.stations.filter((s) => !s.simple);
    const lieux = champ.stations.filter((s) => s.simple);
    // La zone est déjà nommée à part : le titre la perd (« PYRÉNÉES : … »).
    const court = titre.replace(/[[\]]/g, '');
    const titreSansZone = court.startsWith(zone.titre) && court.includes(':') ? court.slice(court.indexOf(':') + 1).trim() : court;
    return {
      type: tombe
        ? `Observations (${sourceModele}) : ${grandeur === 'neige' ? `neige fraîche tombée${zone.plaine ? '' : ' en montagne'}` : grandeur === 'total' ? 'total des précipitations tombées (pluie et neige en eau)' : `pluie et neige tombées${zone.plaine ? '' : ' en montagne'}`}, cumul sur la période`
        : `Prévision (${sourceModele}) : ${grandeur === 'neige' ? `neige fraîche cumulée${zone.plaine ? '' : ' en montagne'}` : grandeur === 'total' ? 'total des précipitations (pluie et neige en eau)' : grandeur === 'orages' ? 'total des précipitations (pluie et neige en eau) et risque d’orage' : `pluie et neige cumulées${zone.plaine ? '' : ' en montagne'}`}`,
      titre: titreSansZone,
      periode: periodeChamp(champ),
      zone: zone.nom,
      source: `${sourceModele}, calcul Alertes-Météo`,
      rubriques: (
        enEau(grandeur)
          ? [
              rubrique(tombe ? 'Total des précipitations tombées' : 'Total des précipitations', 'mm', champ.stations, (s) => s.haut),
              // Plus fort risque de la période, lu comme une dernière valeur de la série.
              ...(grandeur === 'orages' ? [rubrique('Risque d’orage le plus fort (1 faible, 2 modéré, 3 fort, 4 sévère)', '', champ.stations, (s) => [...s.orage.slice(0, n), Math.round(Math.max(0, ...s.orage))])] : []),
            ]
          : zone.plaine
            ? [
                rubrique(`Neige fraîche${t1} dans les villes`, 'cm', lieux, (s) => s.haut),
                ...(grandeur === 'pluie-neige' ? [rubrique(`Pluie${t1} dans les villes`, 'mm', lieux, (s) => s.pluieHaut)] : []),
              ]
            : grandeur === 'neige'
            ? [
                rubrique(`Neige fraîche${t1} en haut des domaines skiables`, 'cm', ski, (s) => s.haut),
                rubrique(`Neige fraîche${t1} en bas des domaines skiables`, 'cm', ski, (s) => s.bas),
                rubrique(`Neige fraîche${t1} sur les sommets`, 'cm', lieux, (s) => s.haut),
              ]
            : [
                rubrique(`Pluie${t1} dans les villes`, 'mm', lieux, (s) => s.pluieHaut),
                rubrique(`Neige fraîche${t1} en haut des domaines skiables`, 'cm', ski, (s) => s.haut),
                rubrique(`Pluie${t1} en bas des domaines skiables`, 'mm', ski, (s) => s.pluieBas),
                rubrique(`Neige fraîche${t1} sur les sommets et les villes`, 'cm', lieux, (s) => s.haut),
              ]
      ).filter((r) => r.classement.length),
    };
  };

  // Modèles qui ne couvrent pas la zone, regroupés par raison.
  const indisponibles: { pourquoi: string; noms: string[] }[] = [];
  for (const m of MODELES) {
    const pourquoi = horsZone(m.id, zone.deps);
    if (!pourquoi) continue;
    const connu = indisponibles.find((x) => x.pourquoi === pourquoi);
    if (connu) connu.noms.push(m.libelle);
    else indisponibles.push({ pourquoi, noms: [m.libelle] });
  }

  const facteur = Math.min(largeurColonne, formatId === '16x9' ? 1000 : formatId === '9x16' ? 420 : 640) / mise.L;
  const pret = !!scene;
  return (
    <div className="min-w-0" ref={colonneRef}>
      <div className="mb-3 flex flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border border-border bg-surface p-3">
        <fieldset className="w-full">
          <legend className="mb-1 text-sm font-medium">Rendu</legend>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={!fixe} onClick={() => setFixe(false)} className={bouton(!fixe)}>
              🎬 Vidéo animée
            </button>
            <button type="button" aria-pressed={fixe} onClick={() => setFixe(true)} className={bouton(fixe)}>
              🖼️ Carte fixe
            </button>
          </div>
        </fieldset>
        {tombeePossible && !dejaTombe && (
          <fieldset className="w-full">
            <legend className="mb-1 text-sm font-medium">Données</legend>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" aria-pressed={!tombe} onClick={() => setTombe(false)} className={bouton(!tombe)}>
                🔮 Prévu (modèles)
              </button>
              <button type="button" aria-pressed={tombe} onClick={() => setTombe(true)} className={bouton(tombe)}>
                📡 Déjà tombé (radar et stations)
              </button>
            </div>
          </fieldset>
        )}
        <fieldset className="w-full">
          <legend className="mb-1 text-sm font-medium">Zone</legend>
          <div className="flex flex-wrap gap-1.5">
            {ZONES_NEIGE.map((z) => (
              <button key={z.id} type="button" aria-pressed={z.id === zone.id} onClick={() => choisirZone(z.id)} className={bouton(z.id === zone.id)}>
                {z.nom}
              </button>
            ))}
          </div>
        </fieldset>
        <ChoixVilles etat={choixVilles} lieux={lieuxZone} note={
            releves
              ? `Seules ces villes ont une bulle, avec la pluie mesurée par la station la plus proche (12 km au plus).${stationsVilles.some((x) => !x.s) ? ` Pas de station assez proche avec tous ses relevés : ${stationsVilles.filter((x) => !x.s).map((x) => x.v.nom).join(', ')}.` : ''}`
              : `Seuls ces lieux ont une bulle, avec la valeur ${tombe ? 'tombée' : 'prévue'} ; celui qui n’a pas la place n’a que son nom.`
          } />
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
        {(releves || tombe) && (
          <fieldset className="w-full">
            <legend className="mb-1 text-sm font-medium">Période</legend>
            <div className="flex flex-wrap gap-1.5">
              {proposees.map((p) => {
                const actif = periode?.debut === p.periode.debut && periode.fin === p.periode.fin;
                return (
                  <button key={p.id} type="button" aria-pressed={actif} onClick={() => setPeriodeChoisie({ id: p.id })} className={bouton(actif)}>
                    {p.libelle}
                  </button>
                );
              })}
            </div>
            {periode && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                <label className="flex items-center gap-1.5">
                  De
                  <select
                    value={periode.debut}
                    onChange={(e) => {
                      const debut = Number(e.target.value);
                      setPeriodeChoisie({ id: 'libre', periode: { debut, fin: periode.fin > debut ? periode.fin : Math.min(bornes[bornes.length - 1], debut + 86_400_000) } });
                    }}
                    className={selectBarre}
                  >
                    {bornes.slice(0, -1).map((b) => (
                      <option key={b} value={b}>
                        {libelleBorne(b, false)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1.5">
                  à
                  <select value={periode.fin} onChange={(e) => setPeriodeChoisie({ id: 'libre', periode: { debut: periode.debut, fin: Number(e.target.value) } })} className={selectBarre}>
                    {bornes
                      .filter((b) => b > periode.debut)
                      .map((b) => (
                        <option key={b} value={b}>
                          {libelleBorne(b, true)}
                        </option>
                      ))}
                  </select>
                </label>
                <span className="text-muted">soit {Math.round((periode.fin - periode.debut) / 3600_000)} h</span>
              </div>
            )}
            {cumuls && (
              <p className="mt-1.5 text-xs text-muted">
                {cumuls.completes.length > 1 ? `${cumuls.completes.length} stations ont tous leurs relevés.` : 'Une seule station a tous ses relevés.'}
                {cumuls.incompletes.length > 0 &&
                  ` Écartées, car il leur manque des heures : ${cumuls.incompletes.slice(0, 12).map((s) => `${s.nom} (${s.manque} h)`).join(', ')}${cumuls.incompletes.length > 12 ? '…' : ''}.`}
              </p>
            )}
            {!!cumuls?.heuresVides && (
              <p className="mt-1 text-sm font-medium text-danger">
                {cumuls.heuresVides} h sans aucun relevé sur la période : les cumuls peuvent être trop faibles.
              </p>
            )}
            {reponsePluies && !cumuls && <p className="mt-1 text-sm font-medium text-danger">Aucune station n’a tous ses relevés sur cette période : choisis-en une plus courte.</p>}
            {tombe && tombees && (
              <p className="mt-1.5 text-xs text-muted">
                Cumuls recalculés chaque heure et gardés quatre jours : du {jourHeure(Date.parse(tombees.debut))}, au {jourHeure(Date.parse(tombees.t[tombees.t.length - 1]))}.
                {heuresImages.length > 0 &&
                  ` Jusqu’au ${jourHeure(Date.parse(heuresImages[heuresImages.length - 1]))}, le radar n’est lu que sur ses images toutes les 15 minutes : cumuls un peu moins précis.`}
              </p>
            )}
          </fieldset>
        )}
        {!releves && !tombe && (
        <fieldset className="w-full">
          <legend className="mb-1 text-sm font-medium">Modèle</legend>
          <div className="flex flex-wrap gap-1.5">
            {MODELES.map((m) => {
              const pourquoi = horsZone(m.id, zone.deps);
              return (
                <button key={m.id} type="button" aria-pressed={m.id === modele} disabled={!!pourquoi} title={pourquoi ? `${m.libelle} ${pourquoi}` : m.fournisseur} onClick={() => setModele(m.id)} className={`${bouton(m.id === modele)} disabled:opacity-40`}>
                  {m.libelle}
                </button>
              );
            })}
          </div>
          {run && (
            <p className="mt-1.5 text-sm">
              <strong>Run {infoModeleVideo(modele).libelle}</strong> : {run}.
            </p>
          )}
          {modele === 'moyenne' && moyennes && (
            <p className="mt-1.5 text-sm">
              <strong>Runs de la moyenne</strong> : {moyennes}.
            </p>
          )}
          {raison && (
            <p className="mt-1.5 text-sm font-medium text-danger">
              {infoModeleVideo(modeleChoisi).libelle} {raison} : la vidéo utilise le CEP.
            </p>
          )}
          {indisponibles.length > 0 && (
            <ul className="mt-1.5 text-xs text-muted">
              {indisponibles.map((x) => (
                <li key={x.pourquoi}>
                  Non disponible ici : <strong>{x.noms.join(', ')}</strong> ({x.noms.length > 1 ? x.pourquoi.replace(/^n’est publié/, 'ne sont publiés').replace(/^ne couvre/, 'ne couvrent') : x.pourquoi}).
                </li>
              ))}
            </ul>
          )}
          {points && joursModele < JOURS_MAX && (
            <p className="mt-1 text-xs text-muted">
              {infoModeleVideo(modele).libelle} : prévisions jusqu’à {jourEtHeure(dernier)}, soit {joursModele} jour{joursModele > 1 ? 's' : ''} au plus. Pour 7 jours : CEP, GFS, AIFS, ICON ou UKMO.
            </p>
          )}
          {modele === 'moyenne' && moyennes && <p className="mt-1 text-xs text-muted">Les modèles à courte échéance ne comptent que sur les jours qu’ils couvrent.</p>}
        </fieldset>
        )}
        {!releves && !tombe && (
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Début de la vidéo</legend>
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: JOURS_MAX }, (_, k) => k).map((k) => (
              <button key={k} type="button" aria-pressed={k === decalage} disabled={!pointsComplets || k >= joursModele} onClick={() => setDebutJour(k)} className={`${bouton(k === decalage)} disabled:opacity-40`}>
                {k === 0 ? 'Aujourd’hui' : k === 1 ? 'Demain' : ''}{k < 2 ? ' · ' : ''}{pointsComplets ? jourDuDebut(k) : `J+${k}`} 0h00
              </button>
            ))}
          </div>
        </fieldset>
        )}
        {!releves && !tombe && (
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
        )}
        {!fixe && (
        <label className="text-sm font-medium">
          <span className="mb-1 block">
            Vitesse : {pourcent} % · vidéo de {duree.toFixed(1).replace('.', ',')} s
          </span>
          <span className="flex items-center gap-2">
            <span className="whitespace-nowrap text-xs text-muted">5 %</span>
            <input
              type="range"
              min={5}
              max={100}
              step={5}
              value={pourcent}
              onChange={(e) => choisirPourcent(Number(e.target.value))}
              aria-label="Vitesse de la vidéo (%)"
              className="w-full max-w-xs accent-red-600"
            />
            <span className="whitespace-nowrap text-xs text-muted">100 %</span>
          </span>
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
        <label className="w-full text-sm font-medium">
          Titre <span className="font-normal text-muted">(crochets : passage surligné)</span>
          <input value={titreSaisi ?? auto?.titre ?? ''} onChange={(e) => setTitreSaisi(e.target.value)} className={champTexte} />
        </label>
        {titreSaisi != null && (
          <button
            type="button"
            onClick={() => setTitreSaisi(null)}
            className="text-sm text-muted underline"
          >
            Revenir aux textes proposés
          </button>
        )}
        {!fixe && <ChoixMusique etat={musique} />}
        <div className="w-full">
          <TexteSurCarte key={`${zone.id}|${grandeur}`} cible={carteRef} donnees={donneesTexte} margeBas={mise.pied.bas + 125} />
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-3">
        {!fixe && (
        <>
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
        <button type="button" onClick={exporterMp4} disabled={!!etat || !pret || musique.chargement} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {etat ?? `🎬 Vidéo MP4 (${g.L} × ${g.H})${musique.musique ? ' avec musique' : ''}`}
        </button>
        </>
        )}
        <button
          type="button"
          onClick={exporterJpg}
          disabled={!!etat || !pret}
          className={`rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60 ${fixe ? 'bg-red-600 text-white' : 'border border-red-600 text-red-600'}`}
        >
          {fixe ? `🖼️ Carte fixe JPG (${g.L} × ${g.H})` : 'Image JPG'}
        </button>
      </div>
      {erreur && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {erreur}
        </p>
      )}
      {!pret && !erreur && <p className="mb-3 text-sm text-muted">Préparation de la carte (relief, {releves ? 'relevés' : tombe ? 'cumuls tombés' : 'prévisions'})…</p>}

      {/* Le canevas, à la taille logique de l'affiche puis réduit : le texte posé sur la carte garde ainsi sa place à l'export. */}
      <div className="mx-auto overflow-hidden rounded-xl ring-1 ring-border" style={{ width: mise.L * facteur, height: mise.H * facteur }}>
        <div ref={carteRef} style={{ width: mise.L, height: mise.H, transform: `scale(${facteur})`, transformOrigin: 'top left', position: 'relative' }}>
          <canvas ref={canvasRef} {...clicPause(lecture, () => setLecture((v) => !v), pret && !fixe && !etat)} width={g.L} height={g.H} style={{ display: 'block', width: mise.L, height: mise.H }} aria-label={`${info.aria} : ${zone.nom}`} />
        </div>
      </div>
      {fixe && (
        <p className="mt-2 text-xs font-medium text-muted">
          Carte fixe : le bilan de toute la période choisie sur une seule image,{' '}
          {grandeur === 'froid'
            ? 'avec la température la plus basse prévue en chaque point et dans chaque ville.'
            : grandeur === 'orages'
              ? 'avec les cumuls de fin de période et, en hachures, le risque d’orage le plus fort de la période (anneau jaune : orage prévu dans la ville).'
              : grandeur === 'rafales'
                ? 'avec la rafale la plus forte prévue sur la période, en chaque point et dans chaque ville.'
              : 'avec les cumuls de fin de période.'}
        </p>
      )}
      {releves ? (
        <p className="mt-2 text-xs text-muted">
          {info.explication}. Bulles : pluie mesurée par la station depuis le début de la période. Entre deux stations, la couleur est une estimation
          d&apos;après les 8 stations les plus proches : une averse tombée entre deux stations n&apos;y est pas. Relevés en direct, avant contrôle par
          Météo-France.
        </p>
      ) : tombe ? (
        <p className="mt-2 text-xs text-muted">
          {EXPLICATION_TOMBEE[grandeur]}, heure par heure : radar de Météo-France corrigé par ses pluviomètres (rapport sur 13 heures, puis écart de
          chaque heure autour des stations), complété par le modèle AROME là où le radar voit mal (relief masqué, bords de sa zone). La température
          vient des stations Météo-France, ramenée à l&apos;altitude de chaque pixel du relief (0,6°C par 100 m) : il neige sous 0,5°C, il pleut
          au-dessus de 2°C, avec un mélange entre les deux. 1 mm d&apos;eau = 1 cm de neige (neige fraîche, sans tassement ni fonte).{' '}
          {enEau(grandeur)
            ? 'Bulles : cumul tombé dans la ville.'
            : zone.plaine
              ? 'Bulles : cumul tombé dans la ville (goutte : pluie, flocon : neige), les villes les plus enneigées d’abord.'
              : 'Bulles : cumul tombé en bas du domaine skiable, ou dans la ville et au sommet indiqués (goutte : pluie, flocon : neige).'}{' '}
          Calcul Alertes-Météo sur des relevés en direct, avant contrôle par Météo-France : une estimation, pas une mesure de la neige au sol.
        </p>
      ) : grandeur === 'rafales' ? (
        <p className="mt-2 text-xs text-muted">
          {info.explication}. {sourceModele}. Les rafales des points du modèle sont interpolées entre eux, sans correction d&apos;altitude. Bulles : plus
          forte rafale prévue dans la ville depuis le début de la vidéo, les villes les plus ventées d&apos;abord. Calcul Alertes-Météo, pas une prévision
          officielle de Météo-France.
        </p>
      ) : grandeur === 'froid' ? (
        <p className="mt-2 text-xs text-muted">
          {info.explication}. {sourceModele}. La température des points du modèle est interpolée puis ramenée à l&apos;altitude de chaque pixel du relief
          (0,6 °C par 100 m). Bulles : température prévue dans la ville à l&apos;heure affichée, et en dessous (▼) la plus basse depuis le début de la
          vidéo{zone.plaine ? ', les villes de plaine les plus froides d’abord' : ''}. Calcul Alertes-Météo, pas une prévision officielle de Météo-France.
        </p>
      ) : (
      <p className="mt-2 text-xs text-muted">
        {info.explication}. {sourceModele}. Les valeurs sont recalculées pour chaque pixel selon l&apos;altitude du relief : la pluie et la température des points du
        modèle sont interpolées, la température ramenée à l&apos;altitude (0,6 °C par 100 m) ; il neige sous 0,5 °C, il pleut au-dessus de 2 °C, avec un mélange entre les
        deux. 1 mm d&apos;eau = 1 cm de neige (neige fraîche, sans tassement ni fonte). {enEau(grandeur)
          ? `Bulles : cumul prévu dans la ville${grandeur === 'orages' ? ' (éclair et anneau jaune : orage prévu à cette heure)' : ''}.`
          : zone.plaine
            ? 'Bulles : cumul prévu dans la ville (goutte : pluie, flocon : neige), les villes les plus enneigées d’abord.'
            : 'Bulles : cumul en haut (▲) et en bas (▼) du domaine skiable, ou dans la ville et au sommet indiqués (goutte : pluie, flocon : neige).'} Calcul
        Alertes-Météo, pas une prévision officielle de Météo-France.
      </p>
      )}
    </div>
  );
}
