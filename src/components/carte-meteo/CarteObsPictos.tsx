'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ajusterVue, unirBoites, versEcran, versMonde } from '@/lib/carte-meteo/projection-france';
import { placerSansChevauchement, type Rect } from '@/lib/carte-meteo/placement';
import { useFormatExport } from './FormatExport';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { grandeZone } from '@/lib/carte-meteo/grandes-zones';
import { averseNuageGris, estPictoNeige, pictoDepuisPrevision } from '@/lib/carte-meteo/pictos';
import { angleFleche } from '@/lib/carte-meteo/vent';
import { nomPropre } from '@/lib/carte-meteo/noms-stations';
import { calculerDegrade, couleurTemperature } from '@/lib/carte-meteo/degrade-temperature';
import { statsDe, type CarteTexte, type RubriqueTexte } from '@/lib/carte-meteo/texte-ia';
import type { PeriodeObs, PointPicto, ReponsePictos } from '@/lib/carte-meteo/obs-pictos';
import CarteRendu, { ECHELLE_VENT_REDUIT, HAUTEUR_CARTE, HAUTEUR_VENT, LARGEUR_CARTE, LARGEUR_VENT, SEUIL_VENT_REDUIT, type Marqueur } from './CarteRendu';
import { BOITE_FRANCE, FICHIERS_CONTOURS, LARGEUR_FRANCE, ZONE_UTILE, codesDeLaZone, normaliser, useContours, useFleuves, zoneFranceLargeur } from './CarteMeteo';
import { useTexteIA } from './TexteIA';
import { useNomZone } from './NomZone';
import TexteSurCarte from './TexteSurCarte';

const JEU = 'alertes-pro' as const;
const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';

const PERIODES: { id: PeriodeObs; libelle: string; heures: string }[] = [
  { id: 'direct', libelle: 'En direct', heures: '' },
  { id: 'matin', libelle: 'Matin', heures: '6 h-12 h' },
  { id: 'apres-midi', libelle: 'Après-midi', heures: '12 h-18 h' },
  { id: 'journee', libelle: 'Journée', heures: '0 h-24 h' },
];

/** Nombre de stations affichées selon la zone et la densité : le reste est écarté pour garder une carte lisible. */
const NOMBRE: Record<'france' | 'region' | 'departement', Record<'leger' | 'moyen' | 'eleve', number>> = {
  france: { leger: 30, moyen: 55, eleve: 90 },
  region: { leger: 12, moyen: 22, eleve: 34 },
  departement: { leger: 6, moyen: 12, eleve: 20 },
};
/** Même taille des pictos et des températures que la carte météo à pictos. */
const K_PICTO_LOCAL = 1.05;
const K_TEMP_LOCAL = 1.15;
const ECHELLE_FRANCE = 0.72;
/** Légende du fond de températures (pixels de la carte) : posée en bas à droite, au-dessus de la signature. */
const LEGENDE = { w: 290, h: 62, bas: 40 };
/** Pas (pixels de la carte) du calcul du fond de températures. */
const PAS_DEGRADE = 4;

/** « BALAN_AERO » → « Balan Aero ». */
const pluiePicto = (mm: number | null) => (mm == null ? null : mm > 1 ? mm : 0);
const jourLong = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const heureParis = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).replace(':', ' h ').replace(/ h 00$/, ' h');

/** Le ciel d'une station est connu : ensoleillement mesuré, ou pluie à signaler. */
/** Au-dessus de cette altitude (m), aucune température : celle d'un sommet ne dit rien du temps qu'il fait en bas, ni sur le fond de couleurs. */
const ALTITUDE_MAX = 1000;
const sousLimiteAltitude = (s: { alt: number | null }) => (s.alt ?? 0) <= ALTITUDE_MAX;

const ciel = (c: { s: PointPicto }) =>c.s.nuages != null || (c.s.pluie ?? 0) > 1;

interface Candidat {
  s: PointPicto;
  x: number;
  y: number;
}

/** Part des stations choisies qui ont un ciel connu (un picto) ; les autres, des thermomètres, comblent les vides (montagne, stations sans mesure du soleil). */
const PART_CIEL = 0.75;

/**
 * Stations réparties sur la carte : la plus chaude, la plus froide, puis à chaque fois la plus éloignée de celles déjà choisies.
 * Les stations avec un picto passent d'abord, les thermomètres viennent combler les vides.
 */
function repartir(candidats: Candidat[], n: number): Candidat[] {
  if (candidats.length <= n) return candidats;
  const choisis: Candidat[] = [];
  const pris = new Set<Candidat>();
  const dernierMaxi = (c: Candidat) => c.s.maxi ?? 0;
  const chaud = candidats.reduce((a, b) => (dernierMaxi(b) > dernierMaxi(a) ? b : a));
  const froid = candidats.reduce((a, b) => (dernierMaxi(b) < dernierMaxi(a) ? b : a));
  const distance = new Map(candidats.map((c) => [c, Infinity]));
  const ajouter = (c: Candidat) => {
    choisis.push(c);
    pris.add(c);
    for (const d of candidats) distance.set(d, Math.min(distance.get(d)!, Math.hypot(d.x - c.x, d.y - c.y)));
  };
  ajouter(chaud);
  if (froid !== chaud) ajouter(froid);
  const completer = (retenue: (c: Candidat) => boolean, jusqua: number) => {
    while (choisis.length < jusqua) {
      let meilleur: Candidat | null = null;
      for (const c of candidats) if (!pris.has(c) && retenue(c) && (!meilleur || distance.get(c)! > distance.get(meilleur)!)) meilleur = c;
      if (!meilleur) break;
      ajouter(meilleur);
    }
  };
  completer(ciel, Math.ceil(n * PART_CIEL));
  completer(() => true, n);
  return choisis;
}

/** Retouches faites à la main sur la carte, par code de station : positions, icônes choisies, rafales, marqueurs retirés. */
interface Retouches {
  positions: Record<string, { x: number; y: number }>;
  /** Pastille de rafale : décalage par rapport à son picto. */
  vents: Record<string, { dx: number; dy: number }>;
  pictos: Record<string, string>;
  /** D'où vient le vent (degrés), choisi sur la rose des vents. */
  directions: Record<string, number>;
  altitudes: Record<string, string>;
  retires: string[];
  rafalesRetirees: string[];
}
const SANS_RETOUCHE: Retouches = { positions: {}, vents: {}, pictos: {}, directions: {}, altitudes: {}, retires: [], rafalesRetirees: [] };
const nombreRetouches = (r: Retouches) =>
  Object.keys(r.positions).length + Object.keys(r.vents).length + Object.keys(r.pictos).length + Object.keys(r.directions).length + Object.keys(r.altitudes).length + r.retires.length + r.rafalesRetirees.length;

interface Props {
  zone: string;
  logoId: string;
  /** Début du nom du fichier exporté. */
  nomFichier: string;
}

/**
 * Observations en pictos : la carte du temps relevé par les stations Météo-France pendant le matin, l'après-midi ou la journée
 * d'aujourd'hui ou d'hier, présentée comme la carte météo à pictos (picto, température, rafales). Le ciel est déduit de
 * l'ensoleillement : seules les stations qui le mesurent ont un picto ; la pluie et la neige viennent de leurs relevés.
 */
export default function CarteObsPictos({ zone, logoId, nomFichier }: Props) {
  // Au départ : les relevés du moment.
  const [jour, setJour] = useState<0 | -1>(0);
  const [periode, setPeriode] = useState<PeriodeObs>('direct');
  const [densite, setDensite] = useState<'leger' | 'moyen' | 'eleve'>('moyen');
  const [tailleIcones, setTailleIcones] = useState(100);
  const [seuilChoisi, setSeuilChoisi] = useState<number | null>(null);
  const [avecNoms, setAvecNoms] = useState(false);
  const [degrade, setDegrade] = useState(true);
  const [donnees, setDonnees] = useState<ReponsePictos | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [essai, setEssai] = useState(0);
  /** Valeurs corrigées à la main (clic sur une valeur de la carte). */
  const [corrections, setCorrections] = useState<Record<string, { valeur?: string; mini?: string; rafale?: string }>>({});
  /** Pictos déplacés, icônes changées, marqueurs ou rafales retirés (à la souris, sur la carte). */
  const [retouches, setRetouches] = useState<Retouches>(SANS_RETOUCHE);
  const [paletteOuvertePour, setPaletteOuvertePour] = useState<string | null>(null);
  const [pictosSelectionnes, setPictosSelectionnes] = useState<Set<string>>(new Set());
  const carteRef = useRef<HTMLDivElement>(null);
  const emplacementTexte = useRef<HTMLDivElement>(null);
  const colonneRef = useRef<HTMLDivElement>(null);
  const [facteur, setFacteur] = useState(1);
  const [enExport, setEnExport] = useState(false);
  const [erreurExport, setErreurExport] = useState<string | null>(null);

  const enFrance = zone === 'france';
  const enDepartement = zone.startsWith('dep:');
  const niveau = enFrance ? 'france' : enDepartement ? 'departement' : 'region';
  const formatExport = useFormatExport('origine');
  // France : 960 × 720 (4:3) ; en 16:9, carte pleine largeur (1280 × 720) pour remplir tout le cadre.
  const largeur = enFrance ? (formatExport.en16x9 ? LARGEUR_CARTE : LARGEUR_FRANCE) : LARGEUR_CARTE;
  const seuilRafales = seuilChoisi ?? (enDepartement ? 35 : 50);
  const { prefixe: prefixeZone, caseNom } = useNomZone(zone);

  useEffect(() => {
    const colonne = colonneRef.current;
    if (!colonne) return;
    const observateur = new ResizeObserver(() => setFacteur(colonne.clientWidth / largeur));
    observateur.observe(colonne);
    return () => observateur.disconnect();
  }, [largeur]);

  // Autre zone ou autre cadre : les positions déplacées à la main (pixels de la carte) ne valent plus.
  useEffect(() => {
    setRetouches(SANS_RETOUCHE);
    setPaletteOuvertePour(null);
    setPictosSelectionnes(new Set());
  }, [zone, largeur]);

  useEffect(() => {
    const controleur = new AbortController();
    setErreur(null);
    setDonnees(null);
    setCorrections({});
    setRetouches(SANS_RETOUCHE);
    setPaletteOuvertePour(null);
    setPictosSelectionnes(new Set());
    fetch(`/api/carte-meteo/observations-pictos/?jour=${jour}&periode=${periode}`, { signal: controleur.signal })
      .then(async (r) => {
        const json = (await r.json().catch(() => null)) as (ReponsePictos & { erreur?: string }) | null;
        // Requête remplacée entre-temps (changement de période) : sa réponse ne compte plus.
        if (controleur.signal.aborted) return;
        if (!r.ok || !json?.stations) throw new Error(json?.erreur ?? 'Observations momentanément indisponibles.');
        setDonnees(json);
      })
      .catch((e: Error) => {
        if (e.name !== 'AbortError' && !controleur.signal.aborted) setErreur(e.message);
      });
    return () => controleur.abort();
  }, [jour, periode, essai]);

  // Le direct se renouvelle tout seul (relevés toutes les 6 minutes), sauf si des valeurs ont été corrigées à la main.
  const corrige = useRef(false);
  corrige.current = Object.keys(corrections).length > 0 || nombreRetouches(retouches) > 0;
  useEffect(() => {
    if (periode !== 'direct') return;
    const id = setInterval(() => {
      if (corrige.current || document.hidden) return;
      fetch('/api/carte-meteo/observations-pictos/?jour=0&periode=direct')
        .then((r) => (r.ok ? (r.json() as Promise<ReponsePictos>) : null))
        .then((json) => json?.stations && setDonnees(json))
        .catch(() => {});
    }, 5 * 60_000);
    return () => clearInterval(id);
  }, [periode]);

  const fleuves = useFleuves(true);
  const contoursDep = useContours(FICHIERS_CONTOURS.departements);
  const codes = useMemo(() => codesDeLaZone(zone), [zone]);
  const selection = useMemo(() => new Set(codes), [codes]);
  const departements = useMemo(() => (enFrance ? contoursDep : contoursDep.filter((c) => selection.has(c.code))), [contoursDep, selection, enFrance]);
  const vue = useMemo(() => {
    const boite = unirBoites(contoursDep.filter((c) => selection.has(c.code)).map((c) => c.boite)) ?? BOITE_FRANCE;
    return enFrance ? ajusterVue(boite, zoneFranceLargeur(largeur), 0.01) : ajusterVue(boite, ZONE_UTILE, enDepartement ? 0.03 : 0.06);
  }, [contoursDep, selection, enFrance, enDepartement, largeur]);

  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);
  const logoUrl = logo?.fichier || null;
  const hauteurLogo = logoUrl ? (zone === 'dep:66' && logoId.startsWith('pays-catalan') ? 105 : 83) : 0;
  const largeurLogo = Math.max(205, hauteurLogo);
  const echelleMarqueurs = enFrance ? ECHELLE_FRANCE : Math.min(enDepartement ? 1.15 : 1.2, Math.max(0.7, vue.echelle * 1.4));
  const tailleVent = enFrance ? 115 : 160;
  const em = 22 * echelleMarqueurs;
  const journee = periode === 'journee';

  const infosPeriode = PERIODES.find((p) => p.id === periode)!;
  const dateLongue = donnees ? jourLong(donnees.jour) : '';
  const titre = `OBSERVATIONS · ${dateLongue.toUpperCase()}`.trim();
  const direct = periode === 'direct';
  const libellePeriode = direct
    ? `EN DIRECT${donnees ? ` · RELEVÉS DE ${heureParis(donnees.jusqua).toUpperCase()}` : ''}`
    : `${infosPeriode.libelle.toUpperCase()} (${infosPeriode.heures.toUpperCase()})${donnees && !donnees.complete ? ` · JUSQU'À ${heureParis(donnees.jusqua).toUpperCase()}` : ''}`;
  const sousTitre = `${prefixeZone}${libellePeriode}`;

  const idClip = useId().replace(/:/g, '');
  // En bas à gauche : sur l'océan pour la France (la Corse et la Méditerranée sont à droite) ; sur une carte locale, au-dessus du logo s'il y en a un (il est en bas à gauche).
  const legendeX = enFrance ? 28 : 29;
  const legendeY = enFrance || !logoUrl ? HAUTEUR_CARTE - LEGENDE.bas - LEGENDE.h : HAUTEUR_CARTE - 21 - hauteurLogo - 1 - 12 - LEGENDE.h;

  /** Une position de la carte (pixels) est-elle sur le territoire affiché ? Nul tant que les contours ne sont pas chargés. */
  const surTerre = useMemo(() => {
    if (typeof document === 'undefined' || contoursDep.length === 0) return null;
    const retenus = contoursDep.filter((c) => selection.has(c.code));
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx || retenus.length === 0) return null;
    const chemins = retenus.map((c) => ({ boite: c.boite, chemin: new Path2D(c.d) }));
    return (x: number, y: number) => {
      const mx = (x - vue.tx) / vue.echelle;
      const my = (y - vue.ty) / vue.echelle;
      return chemins.some((c) => mx >= c.boite.minX && mx <= c.boite.maxX && my >= c.boite.minY && my <= c.boite.maxY && ctx.isPointInPath(c.chemin, mx, my));
    };
  }, [contoursDep, selection, vue]);

  /** Fond de températures : relevés de toutes les stations (aussi celles hors de la zone, pour des bords justes) interpolés sur la carte. */
  const champ = useMemo(() => {
    if (!degrade || !donnees || contoursDep.length === 0) return null;
    const points = donnees.stations.filter((s) => s.maxi != null && sousLimiteAltitude(s)).map((s) => ({ ...versMonde(s.lat, s.lon), v: s.maxi! }));
    const zoneVue = { x0: -vue.tx / vue.echelle, y0: -vue.ty / vue.echelle, x1: (largeur - vue.tx) / vue.echelle, y1: (HAUTEUR_CARTE - vue.ty) / vue.echelle };
    return calculerDegrade(points, zoneVue, PAS_DEGRADE / vue.echelle);
  }, [degrade, donnees, contoursDep.length, vue, largeur]);

  /** Stations de la zone, avec leur position sur la carte. */
  const dansZone = useMemo(
    () => (donnees?.stations ?? []).filter((s) => selection.has(s.dep) && s.maxi != null && sousLimiteAltitude(s)).map((s) => ({ s, ...versEcran(versMonde(s.lat, s.lon), vue) })),
    [donnees, selection, vue]
  );

  /** Marqueurs placés sans chevauchement, puis pastilles de rafale collées à leur picto. */
  const marqueurs: Marqueur[] = useMemo(() => {
    if (dansZone.length === 0 || contoursDep.length === 0) return [];
    const kPicto = (enFrance ? 1 : K_PICTO_LOCAL) * (tailleIcones / 100);
    const kTemp = enFrance ? 1 : K_TEMP_LOCAL;
    const dimensions = (c: Candidat) => {
      const mini = journee && c.s.mini != null;
      const avecCiel = ciel(c);
      const largeurLigne = (avecCiel ? 2.35 * kPicto : 0.9 * kPicto) + (mini ? 2.55 : enFrance ? 1.85 : 2.25) * kTemp;
      // Sans ciel : un thermomètre et la température, plus bas qu'un picto.
      const hautLigne = avecCiel ? Math.max(mini ? 3.4 * kTemp : 2.6 * kPicto, 2.3 * kPicto) : Math.max(mini ? 3.4 * kTemp : 1.75 * Math.max(kTemp, kPicto), 1.75);
      const nomLarge = avecNoms ? nomPropre(c.s.nom).length * 0.32 * em : 0;
      return { demi: (Math.max(largeurLigne * em, nomLarge) + 4) / 2, haut: hautLigne * em + (avecNoms ? 0.9 * em : 0) };
    };
    const nombre = NOMBRE[niveau][densite];
    // Rafales à signaler : toujours affichées (les plus fortes d'abord, sans en entasser plusieurs au même endroit), puis les stations les mieux réparties.
    const fortes: Candidat[] = [];
    for (const c of dansZone.filter((c) => (c.s.raf ?? 0) >= seuilRafales).sort((a, b) => (b.s.raf ?? 0) - (a.s.raf ?? 0))) {
      if (fortes.length >= Math.max(3, Math.round(nombre / 4))) break;
      if (fortes.every((f) => Math.hypot(f.x - c.x, f.y - c.y) >= 6 * em)) fortes.push(c);
    }
    const reste = repartir(dansZone.filter((c) => !fortes.includes(c)), Math.max(0, nombre - fortes.length) + Math.ceil(nombre * 0.4));
    const ordre = [...fortes, ...reste];
    const largeurTitre = Math.min(largeur - 60, Math.max(titre.length * 16.5, sousTitre.length * 12) + 30);
    const obstacles: Rect[] = [
      enFrance ? { x: largeur - 28 - largeurLogo, y: 21, w: largeurLogo, h: hauteurLogo + 1 } : { x: 29, y: HAUTEUR_CARTE - 21 - hauteurLogo - 1, w: 29 + Math.max(205, hauteurLogo) - 29, h: hauteurLogo + 1 },
      enFrance ? { x: 28, y: 6, w: largeurTitre, h: 67 } : { x: largeur - 28 - largeurTitre, y: 6, w: largeurTitre, h: 67 },
      { x: enFrance ? 28 : 29, y: HAUTEUR_CARTE - 36, w: 300, h: 36 },
      ...(degrade ? [{ x: legendeX, y: legendeY, w: LEGENDE.w, h: LEGENDE.h } as Rect] : []),
    ];
    const elements = ordre.map((c, i) => {
      const { demi, haut } = dimensions(c);
      return { code: c.s.id, x: c.x, y: c.y, gauche: demi, droite: demi, haut: haut / 2, bas: haut / 2, priorite: i < fortes.length ? 0 : 1 };
    });
    // Jamais de picto en mer : un marqueur décalé pour éviter un voisin doit rester sur la terre (le picto est à gauche de la température).
    // Seule exception, une rafale à signaler laissée à la place de sa station (elle est sur la terre, même au bord de l'eau).
    const decalagePicto = (enFrance ? 1.2 : 1.5) * em * (tailleIcones / 100);
    const versLePicto = new Map(ordre.map((c) => [c.s.id, decalagePicto * (ciel(c) ? 0.47 : 0.2)]));
    // « Bien sur terre » : le centre du picto et quatre points autour (la largeur d'un chiffre) y sont, à une exception près. Une station
    // sur un îlot (Ouessant, Batz) ou au bout d'un cap n'y est pas : son marqueur serait seul au milieu de l'eau.
    const bienSurTerre = (x: number, y: number) => [[0, 0], [-11, 0], [11, 0], [0, -9], [0, 9]].filter(([dx, dy]) => surTerre!(x + dx, y + dy)).length >= 4;
    const places = placerSansChevauchement(
      elements,
      obstacles,
      { largeur, hauteur: HAUTEUR_CARTE },
      (enDepartement ? 4 : 2.4) * em,
      surTerre ? (e, x, y) => (e.priorite === 0 && x === e.x && y === e.y) || bienSurTerre(x - (versLePicto.get(e.code) ?? 0), y) : undefined
    );
    const retenus = ordre.filter((c) => places.has(c.s.id)).slice(0, Math.max(nombre, fortes.length));
    const rects = new Map(
      retenus.map((c) => {
        const p = places.get(c.s.id)!;
        const e = elements.find((x) => x.code === c.s.id)!;
        return [c.s.id, { x: p.x - e.gauche, y: p.y - e.haut, w: e.gauche + e.droite, h: e.haut + e.bas } as Rect];
      })
    );
    // Pastilles de rafale : dessous, dessus, puis à droite ou à gauche du picto, sans toucher un autre marqueur ni une autre pastille.
    const occupes: Rect[] = [...obstacles, ...rects.values()];
    const pastilles: Rect[] = [];
    const touche = (r: Rect, o: Rect, marge: number) => r.x < o.x + o.w + marge && r.x + r.w + marge > o.x && r.y < o.y + o.h + marge && r.y + r.h + marge > o.y;
    const vent = new Map<string, { dx: number; dy: number; reduit: boolean }>();
    for (const c of [...retenus].filter((r) => (r.s.raf ?? 0) >= seuilRafales).sort((a, b) => (b.s.raf ?? 0) - (a.s.raf ?? 0))) {
      const reduit = (c.s.raf ?? 0) < SEUIL_VENT_REDUIT;
      const k = (reduit ? ECHELLE_VENT_REDUIT : 1) * em * (tailleVent / 100);
      const w = LARGEUR_VENT.pastille * k;
      const h = HAUTEUR_VENT.pastille * k;
      const p = places.get(c.s.id)!;
      const propre = rects.get(c.s.id)!;
      const autres = occupes.filter((o) => o !== propre);
      const essais: [number, number][] = [
        [0, propre.h / 2 + h / 2 + 2],
        [0, -(propre.h / 2 + h / 2 + 2)],
        [propre.w / 2 + w / 2 + 2, 0],
        [-(propre.w / 2 + w / 2 + 2), 0],
      ];
      const choix = essais.find(([dx, dy]) => {
        const r = { x: p.x + dx - w / 2, y: p.y + dy - h / 2, w, h };
        return r.x >= 2 && r.y >= 2 && r.x + r.w <= largeur - 2 && r.y + r.h <= HAUTEUR_CARTE - 2 && !autres.some((o) => touche(r, o, 4)) && !pastilles.some((o) => touche(r, o, 0.7 * em));
      });
      if (!choix) continue;
      const rect = { x: p.x + choix[0] - w / 2, y: p.y + choix[1] - h / 2, w, h };
      occupes.push(rect);
      pastilles.push(rect);
      vent.set(c.s.id, { dx: Math.round(choix[0]), dy: Math.round(choix[1]), reduit });
    }
    return retenus.map((c): Marqueur => {
      const p = places.get(c.s.id)!;
      const v = vent.get(c.s.id);
      // Sans mesure d'ensoleillement ni pluie (le direct, la nuit), le ciel est inconnu : pas de picto plutôt qu'un picto inventé.
      const picto = ciel(c)
        ? averseNuageGris(pictoDepuisPrevision({ code: null, nuages: c.s.nuages ?? 90, pluie: pluiePicto(c.s.pluie), temperature: c.s.maxi, voile: false }, JEU), JEU)
        : ('' as Marqueur['picto']);
      const avecCiel = ciel(c);
      const corr = corrections[c.s.id];
      return {
        code: c.s.id,
        x: p.x,
        y: p.y,
        nom: nomPropre(c.s.nom),
        picto,
        valeur: corr?.valeur ?? String(Math.round(c.s.maxi!)),
        mini: journee && c.s.mini != null ? (corr?.mini ?? String(Math.round(c.s.mini))) : null,
        rafale: v ? c.s.raf : null,
        rafaleTexte: corr?.rafale,
        vent: v ? { dx: v.dx, dy: v.dy } : undefined,
        ventReduit: v?.reduit,
        // La flèche de la pastille : là où souffle le vent à l'heure de la rafale (sans direction relevée, pastille seule).
        direction: v ? angleFleche(c.s.dir) : null,
        ton: null,
        thermometre: !avecCiel,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dansZone, contoursDep.length, densite, tailleIcones, seuilRafales, journee, niveau, enFrance, enDepartement, largeur, em, hauteurLogo, corrections, titre, sousTitre, avecNoms, surTerre, degrade, legendeX, legendeY]);

  /** Plages de couleurs sur le territoire (une par degré), limites des départements par-dessus. */
  const calque = champ ? (
    <>
      <defs>
        <clipPath id={idClip}>
          {departements.filter((c) => selection.has(c.code)).map((c) => (
            <path key={c.code} d={c.d} />
          ))}
        </clipPath>
      </defs>
      <g clipPath={`url(#${idClip})`} opacity={0.88}>
        <g transform={`translate(${champ.x0} ${champ.y0})`}>
          <rect x={-champ.pas} y={-champ.pas} width={champ.largeur + 2 * champ.pas} height={champ.hauteur + 2 * champ.pas} fill={champ.plages.fond} />
          {champ.plages.plages.map((p) => (
            <path key={p.seuil} d={p.d} fill={p.couleur} fillRule="evenodd" />
          ))}
          {/* Courbes tous les 2 degrés. */}
          {champ.plages.plages.filter((p) => p.seuil % 2 === 0).map((p) => (
            <path key={`c${p.seuil}`} d={p.d} fill="none" stroke="#0f172a" strokeOpacity={0.4} strokeWidth={0.9} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          ))}
        </g>
      </g>
      {departements.filter((c) => selection.has(c.code)).map((c) => (
        <path key={c.code} d={c.d} fill="none" stroke="#ffffff" strokeOpacity={0.55} strokeWidth={0.7} vectorEffect="non-scaling-stroke" />
      ))}
    </>
  ) : null;

  /** Légende : un carreau par degré, repères tous les 2 ou 5 degrés. */
  const legende = champ ? (
    (() => {
      const { bas, haut } = champ;
      const nombre = haut - bas + 1;
      const pasRepere = nombre <= 12 ? 2 : 5;
      const reperes: number[] = [];
      for (let t = bas; t <= haut + 1; t++) if (t % pasRepere === 0) reperes.push(t);
      return (
        <div style={{ position: 'absolute', left: legendeX, top: legendeY, width: LEGENDE.w, height: LEGENDE.h, boxSizing: 'border-box', padding: '5px 12px 0', background: 'rgba(255,255,255,0.9)', border: '1px solid rgba(15,23,42,0.35)', borderRadius: 8, color: '#0f172a', lineHeight: 1.1 }}>
          <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 4 }}>Températures relevées (°C)</div>
          <div style={{ display: 'flex', height: 14, overflow: 'hidden', borderRadius: 3, border: '1px solid rgba(15,23,42,0.4)' }}>
            {Array.from({ length: nombre }, (_, i) => (
              <div key={i} style={{ flex: 1, background: couleurTemperature(bas + i + 0.5) }} />
            ))}
          </div>
          <div style={{ position: 'relative', height: 16, fontSize: 13, fontWeight: 800 }}>
            {reperes.map((t) => (
              <span key={t} style={{ position: 'absolute', left: `${((t - bas) / nombre) * 100}%`, top: 2, transform: 'translateX(-50%)' }}>
                {t}
              </span>
            ))}
          </div>
        </div>
      );
    })()
  ) : null;

  /** Marqueurs tels qu'affichés : placement automatique, puis retouches faites à la main (sans nouveau calcul du placement). */
  const marqueursAffiches: Marqueur[] = useMemo(
    () =>
      marqueurs
        .filter((m) => !retouches.retires.includes(m.code))
        .map((m) => {
          const choisi = retouches.pictos[m.code] as Marqueur['picto'] | undefined;
          const picto = choisi ?? m.picto;
          const neige = !!picto && estPictoNeige(picto);
          const direction = retouches.directions[m.code];
          const sansRafale = retouches.rafalesRetirees.includes(m.code);
          return {
            ...m,
            ...retouches.positions[m.code],
            picto,
            thermometre: m.thermometre && !choisi,
            neige,
            altitude: neige ? retouches.altitudes[m.code] : undefined,
            ...(m.vent && retouches.vents[m.code] ? { vent: retouches.vents[m.code] } : {}),
            ...(direction != null ? { direction: angleFleche(direction) } : {}),
            ...(sansRafale ? { rafale: null, vent: undefined } : {}),
          };
        }),
    [marqueurs, retouches]
  );

  const modifier = (code: string, champ: string, valeur: string, partout = false) => {
    if (champ === 'direction') {
      setRetouches((r) => ({ ...r, directions: { ...r.directions, [code]: Number(valeur) } }));
      return;
    }
    if (champ === 'altitude') {
      setRetouches((r) => ({ ...r, altitudes: { ...r.altitudes, [code]: valeur } }));
      return;
    }
    if (champ === 'picto') {
      // Un seul picto, ceux de la sélection (Ctrl/Maj + clic), ou toute la carte.
      const vises = partout ? marqueursAffiches.map((m) => m.code) : pictosSelectionnes.size > 0 ? [...new Set([...pictosSelectionnes, code])] : [code];
      setRetouches((r) => ({ ...r, pictos: { ...r.pictos, ...Object.fromEntries(vises.map((c) => [c, valeur])) } }));
      setPaletteOuvertePour(null);
      setPictosSelectionnes(new Set());
      return;
    }
    if (champ !== 'valeur' && champ !== 'mini' && champ !== 'rafale') return;
    if (valeur !== '' && !/^-?\d{0,3}$/.test(valeur)) return;
    setCorrections((c) => ({ ...c, [code]: { ...c[code], [champ]: valeur } }));
  };

  /** Clic sur un picto : sa palette d'icônes ; avec Ctrl ou Maj, il rejoint (ou quitte) la sélection à modifier ensemble. */
  const basculerPalette = (code: string, multiple: boolean) => {
    if (multiple) {
      const suivante = new Set(pictosSelectionnes);
      if (suivante.has(code)) suivante.delete(code);
      else suivante.add(code);
      setPictosSelectionnes(suivante);
      setPaletteOuvertePour(suivante.has(code) ? code : null);
    } else {
      if (!pictosSelectionnes.has(code)) setPictosSelectionnes(new Set());
      setPaletteOuvertePour((c) => (c === code ? null : code));
    }
  };

  const nbRetouches = nombreRetouches(retouches) + Object.keys(corrections).length;
  const toutRetablir = () => {
    setRetouches(SANS_RETOUCHE);
    setCorrections({});
    setPaletteOuvertePour(null);
    setPictosSelectionnes(new Set());
  };

  const nomZone = enFrance ? 'France métropolitaine' : enDepartement ? `${DEPARTEMENTS_FR[zone.slice(4)]} (${zone.slice(4)})` : zone.startsWith('gz:') ? grandeZone(zone.slice(3))?.nom ?? zone.slice(3) : zone.slice(4);

  const texteIA = useTexteIA(
    () => {
      if (dansZone.length === 0) return null;
      const rubrique = (nom: string, unite: string, valeurs: { lieu: string; departement: string; valeur: number }[], sens: RubriqueTexte['sens'] = 'plus hautes'): RubriqueTexte[] =>
        valeurs.length ? [{ nom, unite, sens, classement: valeurs.slice(0, 8), stats: statsDe(valeurs.map((v) => v.valeur)) }] : [];
      const lieux = dansZone.map((c) => ({ ...c.s, nom: nomPropre(c.s.nom) }));
      const parMaxi = lieux.filter((s) => s.maxi != null).sort((a, b) => b.maxi! - a.maxi!).map((s) => ({ lieu: s.nom, departement: s.dep, valeur: s.maxi! }));
      const parMini = lieux.filter((s) => s.mini != null).sort((a, b) => a.mini! - b.mini!).map((s) => ({ lieu: s.nom, departement: s.dep, valeur: s.mini! }));
      const rafales = lieux.filter((s) => (s.raf ?? 0) >= seuilRafales).sort((a, b) => b.raf! - a.raf!).map((s) => ({ lieu: s.nom, departement: s.dep, valeur: s.raf! }));
      const pluies = lieux.filter((s) => (s.pluie ?? 0) > 1).sort((a, b) => b.pluie! - a.pluie!).map((s) => ({ lieu: s.nom, departement: s.dep, valeur: Math.round(s.pluie!) }));
      return {
        type: direct ? 'Observations des stations Météo-France : temps relevé en ce moment' : 'Observations des stations Météo-France : temps relevé',
        titre,
        periode: libellePeriode,
        zone: nomZone,
        source: 'Relevés horaires des stations Météo-France ; le ciel est déduit de l’ensoleillement',
        rubriques: [
          ...rubrique(direct ? 'Températures relevées en ce moment' : 'Températures maximales relevées', '°C', parMaxi),
          ...(journee ? rubrique('Températures minimales relevées', '°C', parMini, 'plus basses') : []),
          ...rubrique(direct ? 'Rafales de la dernière heure' : 'Rafales maximales', 'km/h', rafales),
          ...rubrique('Pluie cumulée', 'mm', pluies),
        ],
      };
    },
    { x: 0, largeur: 0 },
    true
  );

  async function exporter() {
    if (!carteRef.current) return;
    setPaletteOuvertePour(null);
    setErreurExport(null);
    setEnExport(true);
    try {
      // Laisse React retirer la palette et les poignées ; requestAnimationFrame ne se déclenche pas dans un onglet masqué : délai de secours.
      await new Promise((r) => {
        const secours = setTimeout(r, 250);
        requestAnimationFrame(() => requestAnimationFrame(() => (clearTimeout(secours), r(null))));
      });
      await formatExport.exporter(carteRef.current, `${normaliser(nomFichier).replace(/ /g, '-')}-${donnees?.jour ?? 'jour'}-${periode}`, largeur, HAUTEUR_CARTE);
    } catch (e) {
      console.error('Export de la carte des observations en pictos', e);
      setErreurExport("L'export a échoué (fond de carte injoignable ?). Réessayez dans un instant.");
    } finally {
      setEnExport(false);
    }
  }

  const bouton = (actif: boolean) => `rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${actif ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-bg hover:border-[#e00020]'}`;

  return (
    <div className="min-w-0" ref={colonneRef}>
      <div className="mb-3 flex flex-wrap items-end gap-x-5 gap-y-2 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Jour">
          {([[0, 'Aujourd’hui'], [-1, 'Hier']] as const).map(([j, libelle]) => (
            <button
              key={j}
              type="button"
              aria-pressed={jour === j}
              onClick={() => {
                setJour(j);
                // Aujourd'hui : les relevés du moment ; hier : le direct n'existe plus, on passe à la journée.
                if (j === 0) setPeriode('direct');
                else if (periode === 'direct') setPeriode('journee');
              }}
              className={bouton(jour === j)}
            >
              {libelle}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Période">
          {PERIODES.filter((p) => jour === 0 || p.id !== 'direct').map((p) => (
            <button key={p.id} type="button" aria-pressed={periode === p.id} onClick={() => setPeriode(p.id)} className={bouton(periode === p.id)}>
              {p.libelle} {p.heures && <span className="font-normal opacity-80">({p.heures})</span>}
            </button>
          ))}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Densité</span>
          <select value={densite} onChange={(e) => setDensite(e.target.value as typeof densite)} className={selectBarre}>
            <option value="leger">Léger</option>
            <option value="moyen">Moyen</option>
            <option value="eleve">Élevé</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Taille des pictos</span>
          <select value={tailleIcones} onChange={(e) => setTailleIcones(Number(e.target.value))} className={selectBarre}>
            {[70, 85, 100, 125, 150].map((n) => (
              <option key={n} value={n}>
                {n} %
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Rafales à partir de</span>
          <select value={seuilRafales} onChange={(e) => setSeuilChoisi(Number(e.target.value))} className={selectBarre}>
            {[30, 35, 40, 50, 60, 70, 80, 100].map((v) => (
              <option key={v} value={v}>
                {v} km/h
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-2 pb-0.5">
          <label className="flex items-center gap-1.5 text-sm font-medium">
            <input type="checkbox" checked={avecNoms} onChange={(e) => setAvecNoms(e.target.checked)} />
            Noms des stations
          </label>
          <label className="flex items-center gap-1.5 text-sm font-medium">
            <input type="checkbox" checked={degrade} onChange={(e) => setDegrade(e.target.checked)} />
            Fond de températures
          </label>
          {caseNom}
          {texteIA.bouton}
          <TexteSurCarte cible={carteRef} donnees={texteIA.construire} enLigne emplacement={emplacementTexte} />
          {nbRetouches > 0 && (
            <button type="button" onClick={toutRetablir} className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium" title="Remet les pictos à leur place et les valeurs d'origine">
              Tout remettre comme au départ ({nbRetouches})
            </button>
          )}
          <button type="button" onClick={exporter} disabled={enExport || marqueursAffiches.length === 0} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
            {enExport ? 'Export…' : 'Exporter en JPG'}
          </button>
        </div>
      </div>
      {formatExport.selecteur}
      <div ref={emplacementTexte} />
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
      ) : !donnees ? (
        <p className="text-sm text-muted">Chargement des observations…</p>
      ) : donnees.stations.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
          Pas encore de relevé pour cette période : {infosPeriode.libelle.toLowerCase()} {donnees.jour === '' ? '' : `du ${jourLong(donnees.jour)}`}. Choisissez une période déjà commencée.
        </p>
      ) : dansZone.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">{direct ? 'Aucune station de cette zone n’a de relevé récent.' : 'Aucune station avec un ciel mesuré dans cette zone pour cette période.'}</p>
      ) : (
        formatExport.apercu(
<CarteRendu
          carteRef={carteRef}
          facteur={facteur}
          largeur={largeur}
          fleuves={fleuves}
          densiteFleuves={enDepartement ? 'moyen' : 'faible'}
          afficherRelief
          reliefVisible={0.28}
          sansBandes={!enDepartement}
          vue={vue}
          departements={departements}
          regions={null}
          selection={selection}
          calqueTerritoire={calque}
          surcouche={legende}
          marqueurs={marqueursAffiches}
          onDeplacerPicto={enExport ? undefined : (code, x, y) => setRetouches((r) => ({ ...r, positions: { ...r.positions, [code]: { x, y } } }))}
          onDeplacerRafale={enExport ? undefined : (code, dx, dy) => setRetouches((r) => ({ ...r, vents: { ...r.vents, [code]: { dx, dy } } }))}
          onSupprimer={enExport ? undefined : (code) => setRetouches((r) => ({ ...r, retires: [...r.retires, code] }))}
          onSupprimerRafale={enExport ? undefined : (code) => setRetouches((r) => ({ ...r, rafalesRetirees: [...r.rafalesRetirees, code] }))}
          echelleMarqueurs={echelleMarqueurs}
          echellePictos={tailleIcones / 100}
          afficherNoms={avecNoms}
          titre={titre}
          sousTitre={sousTitre}
          logoUrl={logoUrl}
          logoFondBlanc={logo?.fondBlanc !== false}
          hauteurLogo={hauteurLogo || undefined}
          pied="alertes-meteo.com"
          titreGauche={enFrance ? 28 : undefined}
          piedGauche={enFrance}
          titreADroite={!enFrance}
          logoEnBas={!enFrance}
          etiquetteMer
          logoDroite={enFrance ? largeur - 28 : null}
          carteLocale={!enFrance}
          pictosEmoji={false}
          styleVent="pastille"
          flecheVentGrande
          echelleVent={tailleVent / 100}
          moyennes={[]}
          paletteOuvertePour={enExport ? null : paletteOuvertePour}
          pictosSelectionnes={enExport ? undefined : pictosSelectionnes}
          onBasculerPalette={basculerPalette}
          onModifier={modifier}
        />
)
      )}
      {donnees && donnees.stations.length > 0 && (
        <p className="mt-2 text-xs text-muted">
          {direct
            ? 'En direct : température et rafales (dernière heure) relevées toutes les 6 minutes par les stations Météo-France ; ciel et pluie d’après les relevés horaires des 3 dernières heures. '
            : `Valeurs relevées par les stations Météo-France (température la plus haute${journee ? ' et la plus basse' : ''} de la période, rafale maximale). `}
          Le ciel est déduit de l&apos;ensoleillement : seules les stations qui le mesurent (ou qui ont plu, plus d&apos;1 mm) ont un picto, les autres un thermomètre. Les stations au-dessus de 1000 m ne sont pas affichées. La flèche d&apos;une rafale indique où souffle le vent. Cliquez sur une valeur pour la corriger, sur un picto pour changer son icône ou le retirer, et glissez un picto ou une rafale pour les déplacer.
        </p>
      )}
      {texteIA.panneau}
    </div>
  );
}
