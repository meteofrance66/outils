'use client';

import { clicPause } from '@/lib/clic-pause';
import { useEffect, useMemo, useRef, useState } from 'react';
import { chargerNeige, dateDuJour, derniereNeige, DIX_ANS, jourDeLaDate, moyennesHivers, SURFACE_FRANCE, type DonneesNeige } from '@/lib/neige-france/donnees';
import { avancementVideo, encoderAnime, type SortieVideo } from '@/lib/carte-meteo/video-gif';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import { AMBRE, BLANC, chargerGeo, chargerRelief, dessinerVilles, estAllongee, MOIS, partsZone, peindreCarte, peindreMailles, POLICE, POLICE_TITRE, pourcent, preparerFixe, RAMPE, reliefDeLaZone, rgb, surfaceArrondie, type Cadre, type CouleursMailles, type Fixe, type Geo, type Relief, type Vue } from '@/lib/neige-france/carte';
import SelecteurZone from '@/components/carte-meteo/SelecteurZone';
import { surfaceZone, VALEUR_MEDITERRANEE, villesDeLaZone, zoneNeige, type Ville } from '@/lib/neige-france/zones';
import BoutonGif from '@/components/carte-meteo/BoutonGif';
import ChoixMusique, { useMusique } from '@/components/carte-meteo/ChoixMusique';
import { useApercu } from '@/components/climat-video/commun';
import ReglagesClimat from '@/components/climat-video/ReglagesClimat';
import TexteClimat from '@/components/climat-video/TexteClimat';
import { resumeNeige } from '@/lib/climat-video/textes';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { decoderAudio } from '@/lib/carte-meteo/studio-medias';
import { creerChronologie } from '@/lib/climat-video/chronologie';
import { CONFIG_CLIMAT, rampe, rvb, ZONES_SURES, type ConfigClimat, type SujetClimat } from '@/lib/climat-video/config';
import { chargerPolices, dessinerHabillage, miseClimat, preparerGrapheClimat, type GrapheClimat, type MiseClimat } from '@/lib/climat-video/habillage';
import { grandsEpisodes, sujetNeige } from '@/lib/neige-france/sujet';

/**
 * « La neige en France » : chaque maille de 8 km garde la date de sa dernière neige (au moins 1 cm au sol dans la journée, ou une chute d'environ 2 cm), jour après jour depuis 1958,
 * d'après la réanalyse SIM2 de Météo-France. Blanc : neige ce jour-là ; du bleu glacé au gris : dernière neige de plus en plus ancienne ;
 * ambre : aucune neige depuis dix ans. Sous la carte, la surface enneigée du pays, jour par jour et en moyenne de chaque hiver.
 * Tout est dessiné sur un canevas : l'aperçu, l'image et la vidéo sont la même chose.
 */

const FORMATS = [
  { id: 'carre', nom: 'Carré', L: 1080, H: 1080 },
  { id: 'portrait', nom: 'Portrait', L: 1080, H: 1350 },
  { id: 'tiktok', nom: 'TikTok / Reels', L: 1080, H: 1920 },
  { id: 'paysage', nom: 'Paysage', L: 1920, H: 1080 },
] as const;
type IdFormat = (typeof FORMATS)[number]['id'];

const VITESSES = [
  { jours: 30, nom: '1 mois par seconde' },
  { jours: 91, nom: '3 mois par seconde' },
  { jours: 182, nom: '6 mois par seconde' },
  { jours: 365, nom: '1 an par seconde' },
  { jours: 730, nom: '2 ans par seconde' },
];

interface Mise {
  u: number;
  carte: Cadre;
  titre: { x: number; y: number };
  panneau: { x: number; y: number; aligne: CanvasTextAlign };
  legende: { x: number; y: number };
  graphe: Cadre;
  pied: { x: number; y: number };
}

/** Mise en page de chaque format (TikTok : dans les zones que l'application ne recouvre pas). */
function miseEnPage(id: IdFormat, zone: boolean, allongee = false): Mise {
  if (zone) {
    // Un département ou une région remplit son cadre : rien ne se pose sur la carte, contrairement à la France entourée de mer.
    if (id === 'carre' && allongee) return { u: 1, titre: { x: 50, y: 36 }, panneau: { x: 50, y: 156, aligne: 'left' }, carte: { x: 50, y: 432, w: 980, h: 396 }, legende: { x: 650, y: 210 }, graphe: { x: 90, y: 880, w: 920, h: 104 }, pied: { x: 50, y: 1056 } };
    if (id === 'carre') return { u: 1, titre: { x: 50, y: 44 }, panneau: { x: 50, y: 190, aligne: 'left' }, carte: { x: 400, y: 172, w: 640, h: 650 }, legende: { x: 50, y: 610 }, graphe: { x: 90, y: 880, w: 920, h: 104 }, pied: { x: 50, y: 1056 } };
    if (id === 'portrait') return { u: 1, titre: { x: 56, y: 50 }, panneau: { x: 56, y: 186, aligne: 'left' }, carte: { x: 50, y: 450, w: 980, h: 585 }, legende: { x: 640, y: 240 }, graphe: { x: 96, y: 1096, w: 924, h: 134 }, pied: { x: 56, y: 1318 } };
    if (id === 'tiktok') return { ...miseEnPage(id, false), carte: { x: 56, y: 585, w: 850, h: 660 } };
  }
  switch (id) {
    case 'portrait':
      return { u: 1, titre: { x: 56, y: 64 }, panneau: { x: 1024, y: 64, aligne: 'right' }, carte: { x: 112, y: 240, w: 960, h: 790 }, legende: { x: 30, y: 872 }, graphe: { x: 80, y: 1090, w: 940, h: 140 }, pied: { x: 56, y: 1318 } };
    case 'tiktok':
      return { u: 1, titre: { x: 56, y: 190 }, panneau: { x: 56, y: 330, aligne: 'left' }, carte: { x: 30, y: 545, w: 900, h: 715 }, legende: { x: 630, y: 360 }, graphe: { x: 100, y: 1300, w: 810, h: 120 }, pied: { x: 56, y: 1500 } };
    case 'paysage':
      return { u: 1, titre: { x: 1180, y: 80 }, panneau: { x: 1180, y: 250, aligne: 'left' }, carte: { x: 40, y: 30, w: 1100, h: 1020 }, legende: { x: 1180, y: 560 }, graphe: { x: 1200, y: 800, w: 680, h: 160 }, pied: { x: 1180, y: 1030 } };
    default:
      return { u: 1, titre: { x: 50, y: 60 }, panneau: { x: 1030, y: 60, aligne: 'right' }, carte: { x: 148, y: 200, w: 860, h: 640 }, legende: { x: 30, y: 584 }, graphe: { x: 80, y: 880, w: 920, h: 104 }, pied: { x: 50, y: 1056 } };
  }
}

/** Graphique de la surface enneigée (fond fixe) : courbe jour par jour et barres de la moyenne de chaque hiver. */
function preparerGraphe(d: DonneesNeige, m: Mise, hivers: ReturnType<typeof moyennesHivers>, debutVue: number, k: number, vue: Vue | null) {
  const g = m.graphe;
  const c = document.createElement('canvas');
  c.width = Math.ceil(g.x + g.w + 10) * k;
  c.height = Math.ceil(g.y + g.h + 40) * k;
  const ctx = c.getContext('2d')!;
  ctx.scale(k, k);
  // France : milliers de km². Zone : part du territoire, sur une échelle qui s'arrête juste au-dessus de son record.
  const cent = vue ? vue.total * 64 : 0;
  let max = 0;
  if (vue) for (const v of d.surface) if (v > max) max = v;
  const plafond = [0.1, 0.2, 0.5, 1].find((p) => max <= p * cent * 1.0001) ?? 1;
  const vmax = vue ? cent * plafond : 500_000;
  const xj = (j: number) => g.x + ((j - debutVue) / (d.nbJours - 1 - debutVue)) * g.w;
  const yv = (v: number) => g.y + g.h - (Math.min(v, vmax) / vmax) * g.h;
  ctx.font = `500 18px ${POLICE}`;
  ctx.fillStyle = 'rgba(220,230,245,0.75)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const n of [0, 1, 2, 3, 4, 5]) {
    const v = (n / 5) * vmax;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(g.x, yv(v));
    ctx.lineTo(g.x + g.w, yv(v));
    ctx.stroke();
    if (vue ? n === 0 || n === 5 : n % 2 === 0) ctx.fillText(vue ? `${Math.round(n * 20 * plafond)} %` : String(v / 1000), g.x - 8, yv(v));
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const a0 = dateDuJour(d, debutVue).getUTCFullYear();
  const a1 = dateDuJour(d, d.nbJours - 1).getUTCFullYear();
  for (let a = Math.ceil(a0 / 10) * 10; a <= a1; a += 10) {
    const j = jourDeLaDate(d, `${a}-01-01`);
    if (j > debutVue) ctx.fillText(String(a), xj(j), g.y + g.h + 8);
  }
  for (const h of hivers) {
    if (h.fin < debutVue) continue;
    ctx.fillStyle = 'rgba(96,165,250,0.55)';
    const x0 = xj(Math.max(h.debut, debutVue));
    ctx.fillRect(x0, yv(h.moyenne), xj(h.fin) - x0 - 1, g.y + g.h - yv(h.moyenne));
  }
  ctx.strokeStyle = 'rgba(235,242,252,0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let j = debutVue; j < d.nbJours; j++) {
    if (Number.isNaN(d.surface[j])) continue;
    const x = xj(j);
    if (j === debutVue) ctx.moveTo(x, yv(d.surface[j]));
    else ctx.lineTo(x, yv(d.surface[j]));
  }
  ctx.stroke();
  return { image: c, xj, yv };
}

interface Rendu {
  d: DonneesNeige;
  m: Mise;
  fixe: Fixe;
  graphe: ReturnType<typeof preparerGraphe>;
  L: number;
  H: number;
  /** Pixels réels par pixel de la mise en page (2 : image haute définition). */
  k: number;
  vue: Vue | null;
  /** Format TikTok : habillage de lib/climat-video, à la place de celui des autres formats. */
  video?: { config: ConfigClimat; mise: MiseClimat; sujet: SujetClimat; graphe: GrapheClimat; couleurs: CouleursMailles; compte: { sans: number }; logo: HTMLImageElement | null };
}

const CLE_CONFIG = 'climat-video-neige';

/** Affiche complète, hors du temps de la vidéo. */
const FIXE = { t: Infinity, fin: -1 };

/** Vidéo verticale : la carte du jour `n`, puis l'habillage à l'instant donné. */
function dessinerVideo(ctx: CanvasRenderingContext2D, r: Rendu, n: number, dernier: Int32Array, instant: { t: number; fin: number }) {
  const { d, fixe, k, vue } = r;
  const v = r.video!;
  let sansNeige = 0;
  for (let i = 0; i < d.x.length; i++) {
    const age = n - dernier[i];
    const p = fixe.pix[i];
    const vieux = age > DIX_ANS;
    const sans = vieux && n >= DIX_ANS;
    if (sans) sansNeige += vue ? vue.parts[i] : 1;
    fixe.champs.neige[p] = age === 0 ? 1 : 0;
    fixe.champs.ambre[p] = sans ? 1 : 0;
    fixe.champs.inconnu[p] = vieux && !sans ? 1 : 0;
    fixe.champs.age[p] = vieux ? 1 : age / DIX_ANS;
  }
  v.compte.sans = (sansNeige / (vue ? vue.total : d.x.length)) * 100;
  (v.config.contours === 'doux' ? peindreCarte : peindreMailles)(fixe, v.couleurs);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(fixe.fond, 0, 0);
  ctx.drawImage(fixe.calque, fixe.zx, fixe.zy);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  dessinerVilles(ctx, fixe);
  dessinerHabillage(ctx, v.sujet, v.config, v.mise, v.graphe, { n, date: dateDuJour(d, n), ...instant }, v.logo);
}

/** Dessine l'image du jour `n` (état des dernières neiges fourni). Renvoie la part des mailles sans neige depuis dix ans. */
function dessiner(ctx: CanvasRenderingContext2D, r: Rendu, n: number, dernier: Int32Array) {
  const { d, m, fixe, L, k, vue } = r;
  // Une valeur par maille : neige ce jour-là, sans neige depuis dix ans, ancienneté de la dernière neige (0 à 1).
  let sansNeige = 0;
  for (let i = 0; i < d.x.length; i++) {
    const age = n - dernier[i];
    const p = fixe.pix[i];
    const vieux = age > DIX_ANS;
    // Avant 1968, moins de dix ans de recul : « aucune neige depuis dix ans » ne peut pas encore se dire.
    const sans = vieux && n >= DIX_ANS;
    if (sans) sansNeige += vue ? vue.parts[i] : 1;
    fixe.champs.neige[p] = age === 0 ? 1 : 0;
    fixe.champs.ambre[p] = sans ? 1 : 0;
    fixe.champs.age[p] = vieux ? 1 : age / DIX_ANS;
  }
  peindreCarte(fixe);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(fixe.fond, 0, 0);
  ctx.drawImage(fixe.calque, fixe.zx, fixe.zy);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  dessinerVilles(ctx, fixe);

  // Titre.
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  const lignes = !vue ? ['La neige en France'] : L > 1080 ? ['La neige', vue.zone.lieu] : [`La neige ${vue.zone.lieu}`];
  let corps = 64;
  ctx.font = `900 ${corps}px ${POLICE_TITRE}`;
  // Un titre long rapetisse pour tenir (TikTok : à gauche des boutons de l'application).
  const place = (r.H > 1500 ? 900 : L - 40) - m.titre.x;
  if (vue) corps = Math.floor(Math.min(64, (64 * place) / Math.max(...lignes.map((l) => ctx.measureText(l).width))));
  ctx.font = `900 ${corps}px ${POLICE_TITRE}`;
  // Deux lignes (paysage) : la première remonte, le sous-titre reste à sa place.
  lignes.forEach((l, i) => ctx.fillText(l, m.titre.x, m.titre.y + 52 - (lignes.length - 1 - i) * (corps + 6)));
  ctx.font = `500 26px ${POLICE}`;
  ctx.fillStyle = 'rgba(225,235,248,0.85)';
  ctx.fillText('La dernière neige de chaque lieu, jour après jour', m.titre.x, m.titre.y + 94);

  // Panneau : année, date, surface enneigée.
  const date = dateDuJour(d, n);
  const surface = d.surface[n];
  const pa = m.panneau;
  ctx.textAlign = pa.aligne;
  ctx.fillStyle = '#7cc4ff';
  ctx.font = `900 112px ${POLICE_TITRE}`;
  ctx.fillText(String(date.getUTCFullYear()), pa.x, pa.y + 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 32px ${POLICE}`;
  const jourMois = `${date.getUTCDate() === 1 ? '1er' : date.getUTCDate()} ${MOIS[date.getUTCMonth()]}`;
  ctx.fillText(jourMois, pa.x, pa.y + 138);
  ctx.font = `800 46px ${POLICE}`;
  ctx.fillText(Number.isNaN(surface) ? '–' : `${surfaceArrondie(surface)} km²`, pa.x, pa.y + 196);
  ctx.font = `600 20px ${POLICE}`;
  ctx.fillStyle = 'rgba(225,235,248,0.85)';
  const partSurface = pourcent((surface / (vue ? vue.total * 64 : SURFACE_FRANCE)) * 100);
  if (Number.isNaN(surface)) ctx.fillText('', pa.x, pa.y + 226);
  else if (vue) {
    ctx.fillText('SOUS LA NEIGE, SOIT', pa.x, pa.y + 226);
    ctx.fillText(`${partSurface} % ${vue.zone.de.toUpperCase()}`, pa.x, pa.y + 252);
  } else ctx.fillText(`ENNEIGÉS · ${partSurface} % DE LA FRANCE`, pa.x, pa.y + 226);
  const partSans = (sansNeige / (vue ? vue.total : d.x.length)) * 100;

  // Légende.
  const lg = m.legende;
  ctx.textAlign = 'left';
  ctx.font = `600 21px ${POLICE}`;
  const pastille = (y: number, c: number[], texte: string) => {
    ctx.fillStyle = rgb(c);
    ctx.beginPath();
    ctx.roundRect(lg.x, y - 16, 24, 22, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(texte, lg.x + 34, y + 1);
  };
  pastille(lg.y, BLANC, 'Neige ce jour-là');
  pastille(lg.y + 34, AMBRE, 'Pas de neige depuis 10 ans');
  if (n >= DIX_ANS) {
    ctx.fillStyle = 'rgb(240,190,120)';
    ctx.fillText(`${pourcent(partSans)} % ${vue ? vue.zone.de : 'du pays'}`, lg.x + 34, lg.y + 62);
    ctx.fillStyle = '#ffffff';
  }
  ctx.fillText('Dernière neige il y a…', lg.x, lg.y + 106);
  const lr = 300;
  const grad = ctx.createLinearGradient(lg.x, 0, lg.x + lr, 0);
  RAMPE.forEach(([f, c]) => grad.addColorStop(f, rgb(c)));
  ctx.fillStyle = grad;
  ctx.fillRect(lg.x, lg.y + 118, lr, 16);
  ctx.font = `500 18px ${POLICE}`;
  ctx.fillStyle = 'rgba(225,235,248,0.9)';
  ctx.fillText('récente', lg.x, lg.y + 156);
  ctx.textAlign = 'center';
  ctx.fillText('5 ans', lg.x + lr / 2, lg.y + 156);
  ctx.textAlign = 'right';
  ctx.fillText('10 ans', lg.x + lr, lg.y + 156);

  // Graphique : dévoilé jusqu'au jour affiché.
  const g = m.graphe;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 22px ${POLICE}`;
  ctx.fillText('SURFACE ENNEIGÉE', g.x - 50, g.y - 16);
  const lt = ctx.measureText('SURFACE ENNEIGÉE  ').width;
  ctx.font = `500 18px ${POLICE}`;
  ctx.fillStyle = 'rgba(225,235,248,0.8)';
  const unite = vue ? `en % ${vue.zone.de}` : 'milliers de km²';
  const sousTitre = `${unite} · barres : moyenne de chaque hiver (sept. à août)`;
  // Trop long pour la ligne (paysage) : l'unité seule, à côté du titre.
  ctx.fillText(g.x - 50 + lt + ctx.measureText(sousTitre).width > L - 20 ? `${unite} · barres : moyenne de l’hiver` : sousTitre, g.x - 50 + lt, g.y - 16);
  const xc = r.graphe.xj(n);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, g.y - 12, xc + 1, g.h + 58);
  ctx.rect(0, g.y + g.h + 3, L, 47);
  ctx.clip();
  ctx.drawImage(r.graphe.image, 0, 0, r.graphe.image.width / k, r.graphe.image.height / k);
  ctx.restore();
  if (!Number.isNaN(surface)) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(xc, r.graphe.yv(surface), 6, 0, 2 * Math.PI);
    ctx.fill();
  }

  // Source.
  ctx.font = `500 16px ${POLICE}`;
  ctx.fillStyle = 'rgba(210,222,240,0.7)';
  ctx.textAlign = 'left';
  const pied = 'Données : Météo-France, réanalyse SIM2 (Safran-Isba), maille 8 km, Licence Ouverte · Neige : au moins 1 cm au sol dans la journée, ou chute d’environ 2 cm · alertes-meteo.com';
  const largeurPied = r.L - m.pied.x - 30;
  if (ctx.measureText(pied).width > largeurPied) {
    ctx.fillText('Données : Météo-France, réanalyse SIM2 (Safran-Isba), maille 8 km, Licence Ouverte', m.pied.x, m.pied.y - 20);
    ctx.fillText('Neige : au moins 1 cm au sol dans la journée, ou chute d’environ 2 cm · alertes-meteo.com', m.pied.x, m.pied.y);
  } else ctx.fillText(pied, m.pied.x, m.pied.y);
  return partSans;
}

export default function NeigeFrance() {
  const [toutes, setToutes] = useState<DonneesNeige | null>(null);
  const [zoneId, setZoneId] = useState('france');
  const [decor, setDecor] = useState<{ id: string; relief: Relief; villes: Ville[] } | null>(null);
  const [progres, setProgres] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [geo, setGeo] = useState<Geo | null>(null);
  const [jour, setJour] = useState(0);
  const [lecture, setLecture] = useState(false);
  const [vitesse, setVitesse] = useState(365);
  const [formatId, setFormatId] = useState<IdFormat>('carre');
  const [debutVideo, setDebutVideo] = useState('1968-09-01');
  const [finVideo, setFinVideo] = useState('');
  const [export_, setExport] = useState<string | null>(null);
  const musique = useMusique();
  // Vidéo verticale : réglages gardés dans le navigateur, instant de l'aperçu, voix off.
  const [config, setConfig] = useState<ConfigClimat>(CONFIG_CLIMAT);
  const [instant, setInstant] = useState<{ t: number; fin: number }>(FIXE);
  const [apercu, setApercu] = useState(false);
  const [zonesTikTok, setZonesTikTok] = useState(false);
  const [voix, setVoix] = useState<{ nom: string; buffer: AudioBuffer } | null>(null);
  const [erreurVoix, setErreurVoix] = useState<string | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [policesPretes, setPolicesPretes] = useState(false);
  const regler = (c: Partial<ConfigClimat>) =>
    setConfig((avant) => {
      const apres = { ...avant, ...c };
      try {
        localStorage.setItem(CLE_CONFIG, JSON.stringify(apres));
      } catch {}
      return apres;
    });
  useEffect(() => {
    try {
      const garde = JSON.parse(localStorage.getItem(CLE_CONFIG) ?? 'null') as Partial<ConfigClimat> | null;
      if (garde) setConfig({ ...CONFIG_CLIMAT, ...garde, couleurs: { ...CONFIG_CLIMAT.couleurs, ...garde.couleurs } });
    } catch {}
    void chargerPolices().then(() => setPolicesPretes(true));
  }, []);
  useEffect(() => {
    const fichier = LOGOS_PRESETS.find((l) => l.id === config.logoId)?.fichier;
    if (!fichier) return setLogo(null);
    const im = new Image();
    im.onload = () => setLogo(im);
    im.src = fichier;
    return () => {
      im.onload = null;
    };
  }, [config.logoId]);
  const toile = useRef<HTMLCanvasElement>(null);
  const etat = useRef<{ jour: number; dernier: Int32Array } | null>(null);

  useEffect(() => {
    chargerNeige(setProgres)
      .then((x) => {
        setToutes(x);
        setJour(x.nbJours - 1);
        setFinVideo(dateDuJour(x, x.nbJours - 1).toISOString().slice(0, 10));
      })
      .catch((e: Error) => setErreur(e.message));
    chargerGeo()
      .then(setGeo)
      .catch(() => setErreur('Contours indisponibles.'));
  }, []);

  const format = FORMATS.find((f) => f.id === formatId)!;
  const m = useMemo(() => {
    const zone = zoneNeige(zoneId);
    return miseEnPage(formatId, !!zone, !!zone && !!geo && estAllongee(geo, zone.codes));
  }, [formatId, zoneId, geo]);
  const video = formatId === 'tiktok';
  const miseVideo = useMemo(() => miseClimat(config, zoneId !== 'france'), [config, zoneId]);
  // Zone : relief fin et villes repères, chargés à la demande.
  useEffect(() => {
    const zone = zoneNeige(zoneId);
    if (!zone || !geo) return;
    let actif = true;
    Promise.all([chargerRelief(reliefDeLaZone(geo, zone.codes)).catch(() => geo.relief), villesDeLaZone(zone.codes).catch(() => [])]).then(([relief, villes]) => {
      if (actif) setDecor({ id: zoneId, relief, villes });
    });
    return () => {
      actif = false;
    };
  }, [zoneId, geo]);
  // Données de la zone : les mêmes mailles, avec la surface enneigée de la zone à la place de celle du pays.
  const calcul = useMemo(() => {
    const zone = zoneNeige(zoneId);
    if (!zone || !toutes || !geo) return null;
    const parts = partsZone(toutes, geo, zone.codes);
    return { zone, parts, total: parts.reduce((a, b) => a + b, 0), d: { ...toutes, surface: surfaceZone(toutes, parts) } as DonneesNeige };
  }, [zoneId, toutes, geo]);
  const d = calcul?.d ?? toutes;
  const vue = useMemo<Vue | null>(() => (calcul && decor?.id === zoneId ? { zone: calcul.zone, parts: calcul.parts, total: calcul.total, relief: decor.relief, villes: decor.villes } : null), [calcul, decor, zoneId]);
  const attente = !!calcul && !vue;
  const zone = calcul?.zone ?? null;
  const aireZone = calcul ? calcul.total * 64 : SURFACE_FRANCE;
  const hivers = useMemo(() => (d ? moyennesHivers(d) : []), [d]);
  const minJour = 0;
  // Le fond de carte ne dépend que du cadre et de deux couleurs : changer un texte ne le recalcule pas.
  const cadre = video ? miseVideo.carte : m.carte;
  const cleCadre = `${cadre.x},${cadre.y},${cadre.w},${cadre.h}`;
  const { mer, terres } = config.couleurs;
  const fabriquerFixe = useMemo(() => {
    const faits = new Map<number, Fixe>();
    return (kk: number): Fixe | null => {
      if (!d || !geo || attente) return null;
      const f = faits.get(kk) ?? preparerFixe(d, { carte: cadre }, geo, format.L, format.H, kk, vue, video ? { mer, terres, frontieres: '#2c3f64' } : undefined);
      faits.set(kk, f);
      return f;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, geo, cleCadre, format.L, format.H, vue, attente, video, video && mer, video && terres]);
  const periode = useMemo(() => {
    if (!d) return null;
    const j0 = Math.max(0, jourDeLaDate(d, debutVideo || d.debut) || 0);
    const j1 = Math.min(d.nbJours - 1, jourDeLaDate(d, finVideo || '9999-12-31'));
    return j1 > j0 ? { j0, j1 } : null;
  }, [d, debutVideo, finVideo]);
  const episodes = useMemo(() => (d && periode ? grandsEpisodes(d, hivers, config.choixEvenements, periode.j0, periode.j1) : []), [d, hivers, periode, config.choixEvenements]);
  const compte = useRef({ sans: 0 });
  const sujet = useMemo(
    () => (d && periode ? sujetNeige({ d, zone, aire: aireZone, hivers, evenements: episodes, j0: periode.j0, partSans: () => compte.current.sans }) : null),
    [d, zone, aireZone, hivers, episodes, periode],
  );
  const chrono = useMemo(
    () => (periode ? creerChronologie({ ...periode, duree: Math.max(15, config.duree), fin: config.fin, evenements: config.evenements && config.ralentir ? episodes.filter((e) => e.actif).map((e) => e.jour) : [] }) : null),
    [periode, config.duree, config.fin, config.evenements, config.ralentir, episodes],
  );
  // Aperçu de la vidéo verticale, avec sa vraie chronologie (accroche, ralentis, fin).
  const { pause, basculerPause } = useApercu({
    actif: apercu && video,
    total: chrono?.total ?? 0,
    image: (t) => {
      if (!chrono) return;
      setJour(chrono.jour(t));
      setInstant({ t, fin: chrono.fin(t) });
    },
    finir: () => setApercu(false),
    musique: musique.musique,
    voix,
  });
  // Double définition à l'arrêt et pour l'image ; taille simple pendant la lecture, pour rester fluide.
  const k = lecture || (apercu && !pause) ? 1 : 2;
  const fabriquer = useMemo(() => {
    const faits = new Map<number, Rendu>();
    return (kk: number): Rendu | null => {
      let r = faits.get(kk);
      if (r) return r;
      const fixe = fabriquerFixe(kk);
      if (!d || !fixe) return null;
      r = { d, m, fixe, graphe: preparerGraphe(d, m, hivers, minJour, kk, vue), L: format.L, H: format.H, k: kk, vue };
      if (video && sujet && periode && policesPretes) {
        const c = config.couleurs;
        r.video = {
          config, mise: miseVideo, sujet, logo, compte: compte.current,
          graphe: preparerGrapheClimat(sujet, miseVideo, config, periode.j0, periode.j1, (n) => dateDuJour(d, n), kk),
          couleurs: { neige: rvb(c.actuel), ambre: rvb(c.absent), age: rampe(c), inconnu: rvb(c.inconnu) },
        };
      }
      faits.set(kk, r);
      return r;
    };
  }, [fabriquerFixe, d, m, hivers, minJour, format.L, format.H, vue, video, sujet, periode, config, miseVideo, logo, policesPretes]);

  // Statistiques de la page : record, moyennes des dix premiers et des dix derniers hivers, tendance par décennie.
  const stats = useMemo(() => {
    if (!d || !hivers.length) return null;
    let rec = 0;
    // Une petite zone peut être couverte en entier plusieurs fois : le record montré est le plus récent.
    for (let j = 1; j < d.nbJours; j++) if (d.surface[j] >= (d.surface[rec] || 0)) rec = j;
    let fois = 0;
    for (const v of d.surface) if (v === d.surface[rec]) fois++;
    const complets = hivers.filter((h) => h.fin - h.debut >= 360 && h.annee >= 1968);
    const moy = (l: typeof complets) => l.reduce((s, h) => s + h.moyenne, 0) / l.length;
    const premiers = complets.slice(0, 10);
    const derniers = complets.slice(-10);
    // Pente (moindres carrés) de la moyenne d'hiver, rapportée à la moyenne : % par décennie.
    const xm = complets.reduce((s, h) => s + h.annee, 0) / complets.length;
    const ym = moy(complets);
    const pente = complets.reduce((s, h) => s + (h.annee - xm) * (h.moyenne - ym), 0) / complets.reduce((s, h) => s + (h.annee - xm) ** 2, 0);
    return { rec, fois, premiers, derniers, mp: moy(premiers), md: moy(derniers), parDecennie: ((pente * 10) / ym) * 100 };
  }, [d, hivers]);

  // Image affichée : recalculée à chaque jour (avance d'un pas si possible).
  useEffect(() => {
    const c = toile.current;
    const rendu = fabriquer(k);
    if (!c || !rendu || (video && !rendu.video)) return;
    if (c.width !== rendu.L * k || c.height !== rendu.H * k) {
      c.width = rendu.L * k;
      c.height = rendu.H * k;
    }
    // La vidéo ne montre que sa période.
    const n = video && periode ? Math.max(periode.j0, Math.min(periode.j1, jour)) : Math.max(minJour, jour);
    etat.current = derniereNeige(rendu.d, n, etat.current ?? undefined);
    if (video) dessinerVideo(c.getContext('2d')!, rendu, n, etat.current.dernier, instant);
    else dessiner(c.getContext('2d')!, rendu, n, etat.current.dernier);
  }, [fabriquer, k, jour, minJour, video, periode, instant]);

  // Lecture : `vitesse` jours par seconde.
  useEffect(() => {
    if (!lecture || !d) return;
    let id = 0;
    let avant = performance.now();
    let reste = 0;
    const pas = (t: number) => {
      reste += ((t - avant) / 1000) * vitesse;
      avant = t;
      const k = Math.floor(reste);
      if (k > 0) {
        reste -= k;
        setJour((j) => {
          const s = Math.min(d.nbJours - 1, j + k);
          if (s >= d.nbJours - 1) setLecture(false);
          return s;
        });
      }
      id = requestAnimationFrame(pas);
    };
    id = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(id);
  }, [lecture, vitesse, d]);

  const basculerLecture = () => {
    if (d && jour >= d.nbJours - 1) setJour(minJour);
    setLecture((l) => !l);
  };

  const nomFichier = (ext: string) => `neige-${zone?.id ?? 'france'}-${d ? dateDuJour(d, jour).toISOString().slice(0, 10) : ''}-${formatId}.${ext}`;

  async function exporterImage() {
    const c = toile.current;
    if (!c) return;
    if (lecture || (apercu && !pause)) {
      setExport('Mettez la lecture en pause pour enregistrer l’image.');
      return;
    }
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    if (blob) telechargerBlob(blob, nomFichier('png'));
  }

  async function exporterVideo(sortie: SortieVideo) {
    const rendu = fabriquer(1);
    if (!rendu || !d) return;
    setLecture(false);
    setApercu(false);
    const j0 = Math.max(minJour, jourDeLaDate(d, debutVideo));
    const j1 = Math.min(d.nbJours - 1, jourDeLaDate(d, finVideo || '9999-12-31'));
    if (!(j1 > j0)) {
      setExport('La fin de la vidéo doit venir après son début.');
      return;
    }
    const debutExport = sortie === 'gif' ? 'Création du GIF…' : 'Création de la vidéo…';
    if (rendu.video && chrono) {
      try {
        setExport(debutExport);
        let e = derniereNeige(d, j0);
        const blob = await encoderAnime(
          sortie,
          chrono.total,
          rendu.L,
          rendu.H,
          (ctx, t) => {
            const n = chrono.jour(t);
            e = derniereNeige(d, n, e);
            dessinerVideo(ctx, rendu, n, e.dernier, { t, fin: chrono.fin(t) });
          },
          { musique: sortie === 'mp4' ? await musique.prete() : null, voix: voix?.buffer, fps: config.fps, debit: config.fps === 60 ? 14_000_000 : 10_000_000, progres: (p) => setExport(avancementVideo(sortie, p)) },
        );
        telechargerBlob(blob, `neige-${zone?.id ?? 'france'}-${debutVideo}-${finVideo}-tiktok.${sortie}`);
        setExport(null);
      } catch (err) {
        setExport(err instanceof Error ? err.message : "L'animation n'a pas pu être créée.");
      }
      return;
    }
    // Une seconde d'arrêt sur la première image et trois sur la dernière.
    const duree = 1 + (j1 - j0) / vitesse + 3;
    let e = derniereNeige(d, j0);
    try {
      setExport(debutExport);
      const blob = await encoderAnime(
        sortie,
        duree,
        rendu.L,
        rendu.H,
        (ctx, t) => {
          const n = Math.min(j1, j0 + Math.max(0, Math.round((t - 1) * vitesse)));
          e = derniereNeige(d, n, e);
          dessiner(ctx, rendu, n, e.dernier);
        },
        { musique: sortie === 'mp4' ? await musique.prete() : null, fonduNoir: 0.8, progres: (p) => setExport(avancementVideo(sortie, p)) },
      );
      telechargerBlob(blob, `neige-${zone?.id ?? 'france'}-${debutVideo}-${finVideo}-${formatId}.${sortie}`);
      setExport(null);
    } catch (err) {
      setExport(err instanceof Error ? err.message : "L'animation n'a pas pu être créée.");
    }
  }

  const bouton = (actif: boolean) => `rounded-full border px-3 py-1 text-[13px] font-semibold ${actif ? 'border-brand bg-brand text-white' : 'border-border bg-bg hover:border-brand'}`;
  const champ = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
  const iso = (n: number) => (d ? dateDuJour(d, n).toISOString().slice(0, 10) : '');
  const dateLongue = (n: number) => (d ? new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(dateDuJour(d, n)).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ') : '');
  const largeurApercu = video ? 540 : Math.min(900, format.L);

  if (erreur) return <p role="alert" className="text-sm text-danger">{erreur}</p>;
  if (!d || !geo) return <p className="text-sm text-muted">Chargement de 69 ans de neige… {Math.round(progres * 100)} %</p>;

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-end gap-3">
          <SelecteurZone valeur={zoneId} onChange={setZoneId} />
          <button type="button" aria-pressed={zoneId === VALEUR_MEDITERRANEE} onClick={() => setZoneId(VALEUR_MEDITERRANEE)} className={bouton(zoneId === VALEUR_MEDITERRANEE)}>
            🌊 Pourtour méditerranéen
          </button>
          {attente && <span className="text-sm text-muted" aria-live="polite">Chargement de la zone…</span>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {video ? (
            <>
              <button type="button" disabled={!chrono} onClick={() => { setLecture(false); if (apercu && instant.fin < 0) setInstant(FIXE); setApercu(!apercu); }} className="rounded-lg bg-brand px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
                {apercu ? '⏹ Arrêter' : '▶ Aperçu de la vidéo'}
              </button>
              {apercu && (
                <button type="button" onClick={basculerPause} className="rounded-lg border border-border px-4 py-1.5 text-sm font-semibold">
                  {pause ? '▶ Reprendre' : '⏸ Pause'}
                </button>
              )}
              <button type="button" aria-pressed={!apercu && instant.fin >= 0} onClick={() => { setApercu(false); if (instant.fin >= 0) setInstant(FIXE); else { setInstant({ t: Infinity, fin: 3 }); if (periode) setJour(periode.j1); } }} className={bouton(!apercu && instant.fin >= 0)}>
                Voir la fin
              </button>
              <label className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" checked={zonesTikTok} onChange={(e) => setZonesTikTok(e.target.checked)} />
                Zones cachées par TikTok
              </label>
            </>
          ) : (<>
          <button type="button" onClick={basculerLecture} className="rounded-lg bg-brand px-4 py-1.5 text-sm font-semibold text-white">
            {lecture ? '⏸ Pause' : '▶ Lecture'}
          </button>
          <label className="flex items-center gap-2 text-sm">
            Vitesse
            <select value={vitesse} onChange={(e) => setVitesse(Number(e.target.value))} className={champ}>
              {VITESSES.map((v) => (
                <option key={v.jours} value={v.jours}>{v.nom}</option>
              ))}
            </select>
          </label>
          </>)}
          <label className="flex items-center gap-2 text-sm">
            Jour
            <input type="date" value={iso(Math.max(minJour, jour))} min={iso(minJour)} max={iso(d.nbJours - 1)} onChange={(e) => { if (!e.target.value) return; setApercu(false); setInstant(FIXE); setJour(Math.max(minJour, Math.min(d.nbJours - 1, jourDeLaDate(d, e.target.value)))); }} className={champ} />
          </label>
          {stats && (
            <button type="button" onClick={() => { setLecture(false); setApercu(false); setInstant(FIXE); setJour(stats.rec); }} className={bouton(jour === stats.rec)}>
              ❄️ {stats.fois > 1 ? `Couvert à ${pourcent((d.surface[stats.rec] / aireZone) * 100)} %` : 'Record'} : {dateLongue(stats.rec)}
            </button>
          )}
          <button type="button" onClick={() => { setLecture(false); setApercu(false); setInstant(FIXE); setJour(d.nbJours - 1); }} className={bouton(jour === d.nbJours - 1)}>
            Dernier jour connu
          </button>
        </div>
        <input type="range" min={minJour} max={d.nbJours - 1} value={Math.max(minJour, jour)} onChange={(e) => { setLecture(false); setApercu(false); setInstant(FIXE); setJour(Number(e.target.value)); }} aria-label="Jour affiché" className="w-full" />
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Format">
          <span className="mr-1 text-sm font-medium">Format</span>
          {FORMATS.map((f) => (
            <button key={f.id} type="button" aria-pressed={f.id === formatId} onClick={() => { setFormatId(f.id); setLecture(false); setApercu(false); setInstant(FIXE); if (f.id === 'tiktok' && debutVideo === '1968-09-01') setDebutVideo('1960-01-01'); }} className={bouton(f.id === formatId)}>
              {f.nom} <span className="opacity-70">{f.L}×{f.H}</span>
            </button>
          ))}
          <button type="button" onClick={exporterImage} className="ml-2 rounded-lg bg-brand px-3 py-1.5 text-sm font-semibold text-white">
            Image PNG haute définition ({format.L * 2}×{format.H * 2})
          </button>
        </div>
        <TexteClimat
          resume={() =>
            d && stats
              ? resumeNeige({
                  zone,
                  aire: aireZone,
                  debut: dateDuJour(d, 0).getUTCFullYear(),
                  jour: { date: dateLongue(jour), surface: d.surface[jour] || 0 },
                  record: { date: dateLongue(stats.rec), surface: d.surface[stats.rec], fois: stats.fois },
                  moyennes: {
                    premiers: `${stats.premiers[0].annee}-${stats.premiers[stats.premiers.length - 1].annee + 1}`,
                    mp: stats.mp,
                    derniers: `${stats.derniers[0].annee}-${stats.derniers[stats.derniers.length - 1].annee + 1}`,
                    md: stats.md,
                  },
                  parDecennie: stats.parDecennie,
                  episodes: episodes.map((e) => ({ date: dateLongue(e.jour), surface: e.valeur })),
                })
              : null
          }
        />
        <fieldset className="grid gap-2 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-semibold">🎬 Vidéo</legend>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2">
              Du
              <input type="date" value={debutVideo} min={iso(minJour)} max={iso(d.nbJours - 1)} onChange={(e) => setDebutVideo(e.target.value)} className={champ} />
            </label>
            <label className="flex items-center gap-2">
              au
              <input type="date" value={finVideo} min={iso(minJour)} max={iso(d.nbJours - 1)} onChange={(e) => setFinVideo(e.target.value)} className={champ} />
            </label>
            <span className="text-muted">
              {video ? (chrono ? `durée : ${Math.round(chrono.total)} s` : 'La fin doit venir après le début.') : <>{VITESSES.find((v) => v.jours === vitesse)?.nom} · durée : {Math.round(1 + Math.max(0, jourDeLaDate(d, finVideo || iso(d.nbJours - 1)) - jourDeLaDate(d, debutVideo)) / vitesse + 3)} s</>}
            </span>
          </div>
          {video && sujet && periode && (
            <ReglagesClimat config={config} onChange={regler} onReset={() => regler(CONFIG_CLIMAT)} titreAuto={sujet.titre} sousTitreAuto={sujet.sousTitre} evenements={episodes} texteEvenement={sujet.texteEvenement} vitesses={VITESSES.filter((v) => v.jours >= 91)} jours={periode.j1 - periode.j0} />
          )}
          <ChoixMusique etat={musique} />
          {video && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label className="cursor-pointer rounded-lg border border-border px-3 py-1.5 font-semibold focus-within:border-brand hover:border-brand">
                🎙️ {voix ? 'Changer la voix off' : 'Ajouter une voix off (fichier audio)'}
                <input
                  type="file"
                  accept="audio/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    setErreurVoix(null);
                    decoderAudio(f).then((buffer) => setVoix({ nom: f.name, buffer }), (x: Error) => setErreurVoix(x.message));
                  }}
                />
              </label>
              {voix && (
                <>
                  <span>{voix.nom} ({Math.round(voix.buffer.duration)} s)</span>
                  <button type="button" onClick={() => setVoix(null)} className="text-muted underline">Retirer</button>
                  {chrono && voix.buffer.duration + 0.4 > chrono.total && <span className="text-danger">La voix est plus longue que la vidéo : elle sera coupée.</span>}
                </>
              )}
              {erreurVoix && <span role="alert" className="text-danger">{erreurVoix}</span>}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!!export_?.endsWith('…') || !!export_?.includes('%')} onClick={() => exporterVideo('mp4')} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
              🎞️ Créer la vidéo MP4 ({format.nom} {format.L}×{format.H})
            </button>
            <BoutonGif disabled={!!export_?.endsWith('…') || !!export_?.includes('%')} onClick={() => exporterVideo('gif')} />
          </div>
          {export_ && <p className="text-sm text-muted" aria-live="polite">{export_}</p>}
        </fieldset>
      </div>

      <div style={{ position: 'relative', width: largeurApercu, maxWidth: '100%', margin: '0 auto' }}>
        <canvas
          ref={toile}
          {...clicPause(
            video ? apercu && !pause : lecture,
            video
              ? () => {
                  setLecture(false);
                  if (apercu) basculerPause();
                  else setApercu(true);
                }
              : basculerLecture,
            (!video || !!chrono) && !export_?.endsWith('…') && !export_?.includes('%'),
          )}
          style={{ width: '100%', height: 'auto', borderRadius: 10, display: 'block' }} aria-label={`Carte de la dernière neige ${zone?.lieu ?? 'en France'}`} />
        {video && zonesTikTok && (
          <div aria-hidden className="pointer-events-none absolute inset-0 text-center text-xs font-semibold text-white">
            <div className="absolute inset-x-0 top-0 bg-red-600/40" style={{ height: `${(ZONES_SURES.haut / 1920) * 100}%` }}>barre du haut</div>
            <div className="absolute inset-x-0 bottom-0 bg-red-600/40" style={{ height: `${(ZONES_SURES.bas / 1920) * 100}%` }}>description et navigation</div>
            <div className="absolute right-0 bg-red-600/40" style={{ width: `${(ZONES_SURES.droite / 1080) * 100}%`, top: '42%', bottom: `${(ZONES_SURES.bas / 1920) * 100}%` }}>boutons</div>
          </div>
        )}
      </div>

      {stats && (
        <section className="prose-tool max-w-3xl text-sm">
          <h2>Ce que disent les chiffres</h2>
          <ul>
            <li>
              Record d’enneigement {zone ? `${zone.lieu} ` : 'de la série '}: <strong>{dateLongue(stats.rec)}</strong>, {surfaceArrondie(d.surface[stats.rec])} km² sous la neige, soit {pourcent((d.surface[stats.rec] / aireZone) * 100)} % {zone?.de ?? 'de la France'} {stats.fois > 1 ? `(atteint ${stats.fois} jours depuis 1958, le dernier à cette date)` : ''}.
            </li>
            <li>
              Surface enneigée moyenne des hivers {stats.premiers[0].annee}-{stats.premiers[stats.premiers.length - 1].annee + 1} : <strong>{surfaceArrondie(stats.mp)} km²</strong> par jour ; des hivers{' '}
              {stats.derniers[0].annee}-{stats.derniers[stats.derniers.length - 1].annee + 1} : <strong>{surfaceArrondie(stats.md)} km²</strong>, soit {stats.md < stats.mp ? '−' : '+'}
              {Math.abs(Math.round((stats.md / stats.mp - 1) * 100))} %.
            </li>
            <li>
              Tendance sur les hivers complets depuis 1968 : <strong>{stats.parDecennie < 0 ? '−' : '+'}{pourcent(Math.abs(stats.parDecennie))} % par décennie</strong> (droite des moindres carrés sur la moyenne de chaque hiver, rapportée à la moyenne de la série).
            </li>
          </ul>
          <p className="text-xs text-muted">Données mises à jour le {new Date(d.maj).toLocaleDateString('fr-FR')} ; dernier jour connu : {dateLongue(d.nbJours - 1)}.</p>
        </section>
      )}
    </div>
  );
}
