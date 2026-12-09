'use client';

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ajusterVue, versEcran, versMonde, type Vue } from '@/lib/carte-meteo/projection-france';
import { exporterEnJpg } from '@/lib/carte-meteo/ExportJpg';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { nomPropre } from '@/lib/carte-meteo/noms-stations';
import { calculerChamp, type ChampTemperature } from '@/lib/carte-meteo/degrade-temperature';
import { DEGRADE_LEGENDE, REPERES, T_TABLE_MIN, T_TABLE_PAS, couleurAffiche, rvbTemperature, tableCouleurs, texteSurRvb } from '@/lib/carte-meteo/palette-affiche';
import type { ModeTemperature, ReleveTemperature, ReponseTemperature } from '@/lib/carte-meteo/obs-temperature';
import { BOITE_FRANCE, FICHIERS_CONTOURS, normaliser, useContours } from './CarteMeteo';
import { useTerres } from './FondStyle';

/** Taille logique de l'affiche (format 4:5, exportée en 1,5 ×). */
const L = 800;
const H = 1000;
/** Cadre de la carte : sous les pastilles d'en-tête, au-dessus de la légende. */
const CARTE = { gauche: 0, haut: 172, droite: L, bas: 704 };
const FOND = '#0b152e';
const POLICE = "Inter, 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";
const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';

const MODES: { id: ModeTemperature; libelle: string; legende: string }[] = [
  { id: 'direct', libelle: 'En direct', legende: 'TEMPÉRATURE' },
  { id: 'maxi', libelle: 'Maximale du jour', legende: 'TEMPÉRATURE MAXIMALE' },
  { id: 'mini', libelle: 'Minimale du jour', legende: 'TEMPÉRATURE MINIMALE' },
];

/** Grandes villes : nom, latitude, longitude. Les premières sont étiquetées en priorité. */
const VILLES: [string, number, number][] = [
  ['Lille', 50.63, 3.07], ['Rennes', 48.11, -1.68], ['Nantes', 47.22, -1.55], ['Bordeaux', 44.84, -0.58], ['Toulouse', 43.6, 1.44],
  ['Nice', 43.7, 7.27], ['Rouen', 49.44, 1.1], ['Orléans', 47.9, 1.91], ['Dijon', 47.32, 5.04], ['Marseille', 43.3, 5.37],
  ['Montpellier', 43.61, 3.88], ['Clermont-Ferrand', 45.78, 3.08], ['Brest', 48.39, -4.49], ['Strasbourg', 48.57, 7.75], ['Lyon', 45.76, 4.84],
  ['Paris', 48.86, 2.35], ['Limoges', 45.83, 1.26], ['Poitiers', 46.58, 0.34], ['Reims', 49.26, 4.03], ['Metz', 49.12, 6.18], ['Perpignan', 42.7, 2.9],
];
/** Villes dont la station est mise en bulle (en plus des extrêmes), quand elle est assez loin des extrêmes ; motif du nom de leur station de référence. */
const VILLES_BULLE: [string, RegExp][] = [['Paris', /montsouris/i], ['Lyon', /bron/i]];

/** Valeur à la française, avec le vrai signe moins. */
const nombre = (v: number) => (Math.abs(v) < 0.05 ? '0,0' : v.toFixed(1).replace('.', ',').replace('-', '−'));
/** « Les Arcs » → « aux Arcs », « Le Luc » → « au Luc », sinon « à … ». */
const aLieu = (nom: string) => (/^les /i.test(nom) ? `aux ${nom.slice(4)}` : /^le /i.test(nom) ? `au ${nom.slice(3)}` : `à ${nom}`);

const partiesParis = (iso: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { h: Number(p.hour), m: Number(p.minute) };
};
const heure = (iso: string) => {
  const { h, m } = partiesParis(iso);
  return `${h} h ${String(m).padStart(2, '0')}`;
};
const dateCourte = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso)).toUpperCase();
const jourCourt = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso));
/** Moment d'un extrême : l'heure exacte, ou l'heure complète qui le contient (« 0 h–1 h »). */
function momentExtreme(r: ReleveTemperature): string {
  if (!r.h) return '';
  if (r.exacte) return heure(r.h);
  const fin = partiesParis(r.h).h;
  const debut = partiesParis(new Date(Date.parse(r.h) - 3600_000).toISOString()).h;
  return `${debut} h–${fin === 0 ? 24 : fin} h`;
}

/** Point de la carte, en pixels de l'affiche. */
interface Position {
  x: number;
  y: number;
}
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
const seTouchent = (a: Rect, b: Rect, marge = 0) => a.x < b.x + b.w + marge && a.x + a.w + marge > b.x && a.y < b.y + b.h + marge && a.y + a.h + marge > b.y;

interface Bulle {
  id: string;
  releve: ReleveTemperature;
  pos: Position;
  role: 'froid' | 'chaud' | 'ville';
  /** Nom de la station et moment de l'extrême, sur une ligne ou (nom long) sur deux. */
  nom: string;
  moment: string;
  deuxLignes: boolean;
  /** Largeur de la pastille et du texte sous la pastille. */
  w: number;
  lw: number;
}
const BULLE_H = 40;
const NOM_H = 19;
const NOM_H_DEUX = 34;

const LARGEURS: Record<string, number> = { ',': 7, '−': 14, '.': 7 };
const largeurValeur = (texte: string) => [...texte].reduce((s, c) => s + (LARGEURS[c] ?? 15), 0);

interface BulleChoisie extends Bulle {
  centre: Position;
  /** Pastille de valeur, nom de la station, et ensemble des deux (pour éviter les chevauchements). */
  bulle: Rect;
  etiquette: Rect;
  rect: Rect;
  /** Point de la pastille d'où part le trait vers la station. */
  ancre: Position;
}

/** Longueur (pixels) du trait qui passe sur le territoire : un trait qui traverse la France est moins lisible. */
function longueurSurTerre(surTerre: (x: number, y: number) => boolean, a: Position, b: Position): number {
  const longueur = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(2, Math.round(longueur / 8));
  let sur = 0;
  // Les 12 premiers pixels, du côté de la station, sont sur le territoire par nature.
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    if (longueur * (1 - f) < 12) continue;
    if (surTerre(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f)) sur++;
  }
  return (sur * longueur) / n;
}

/** Position de chaque bulle (pastille + nom) : près de sa station, du côté du large, sans toucher une autre bulle, le territoire ni un trait trop long sur la terre. */
function placerBulles(bulles: Bulle[], surTerre: ((x: number, y: number) => boolean) | null, centre: Position, interdits: Rect[]): BulleChoisie[] {
  const placees: BulleChoisie[] = [];
  for (const b of bulles) {
    const hNom = b.deuxLignes ? NOM_H_DEUX : NOM_H;
    const hEnsemble = BULLE_H + 3 + hNom;
    const dehors = Math.atan2(b.pos.y - centre.y, b.pos.x - centre.x);
    let choix: BulleChoisie | null = null;
    let meilleurScore = Infinity;
    for (const rayon of [60, 82, 108, 136, 168, 205, 245]) {
      for (let i = 0; i < 32; i++) {
        const angle = (i * Math.PI * 2) / 32 - Math.PI;
        const cx = b.pos.x + rayon * Math.cos(angle);
        const cy = b.pos.y + rayon * Math.sin(angle);
        const haut = cy - hEnsemble / 2;
        const bulle = { x: cx - b.w / 2, y: haut, w: b.w, h: BULLE_H };
        // Le trait part du bas de la pastille (côté de la station) si la station est dessous, du haut si elle est dessus, du côté sinon.
        const dessous = b.pos.y >= bulle.y + BULLE_H + 2;
        const dessus = b.pos.y <= bulle.y - 2;
        const aGauche = b.pos.x < cx;
        const ancre = dessous
          ? { x: aGauche ? bulle.x + 17 : bulle.x + b.w - 17, y: bulle.y + BULLE_H }
          : dessus
            ? { x: Math.max(bulle.x + 18, Math.min(bulle.x + b.w - 18, b.pos.x)), y: bulle.y }
            : { x: aGauche ? bulle.x : bulle.x + b.w, y: bulle.y + BULLE_H / 2 };
        // Le nom s'éloigne du trait (il commence après l'angle d'où part le trait) ; à défaut de place, il est centré sous la pastille.
        const alignements = dessous ? [aGauche ? bulle.x + 26 : bulle.x + b.w - 26 - b.lw, cx - b.lw / 2] : [cx - b.lw / 2];
        alignements.forEach((xNom, rang) => {
          const etiquette = { x: xNom, y: haut + BULLE_H + 3, w: b.lw, h: hNom };
          const x1 = Math.min(bulle.x, etiquette.x);
          const x2 = Math.max(bulle.x + bulle.w, etiquette.x + etiquette.w);
          const rect = { x: x1, y: haut, w: x2 - x1, h: hEnsemble };
          if (rect.x < 8 || rect.x + rect.w > L - 8 || rect.y < CARTE.haut + 2 || rect.y + rect.h > CARTE.bas - 2) return;
          if (interdits.some((o) => seTouchent(rect, o, 4)) || placees.some((o) => seTouchent(rect, o.rect, 10))) return;
        // Part de la bulle sur le territoire (marge de 5 px) : un peu est toléré, pas davantage.
        let sur = 0;
        let total = 0;
        let ligneSurTerre = 0;
        if (surTerre) {
          for (let u = 0; u <= 8; u++)
            for (let v = 0; v <= 4; v++) {
              total++;
              if (surTerre(rect.x - 5 + ((rect.w + 10) * u) / 8, rect.y - 5 + ((rect.h + 10) * v) / 4)) sur++;
            }
          ligneSurTerre = longueurSurTerre(surTerre, ancre, b.pos);
        }
        const partTerre = total ? sur / total : 0;
        if (partTerre > 0.025) return;
        const ecart = Math.abs(Math.atan2(Math.sin(angle - dehors), Math.cos(angle - dehors)));
        const score = rayon * 0.7 + ecart * 38 + ligneSurTerre * 1.1 + rang * 6;
        if (score < meilleurScore) {
          meilleurScore = score;
          choix = { ...b, centre: { x: cx, y: cy }, bulle, etiquette, rect, ancre };
        }
        });
      }
    }
    if (choix) placees.push(choix);
  }
  return placees;
}

/** Zone du pays où se trouvent ces stations : « dans le Nord-Est »… */
function zoneDe(stations: ReleveTemperature[]): string {
  const lat = stations.reduce((s, r) => s + r.lat, 0) / stations.length;
  const lon = stations.reduce((s, r) => s + r.lon, 0) / stations.length;
  const ns = lat > 48 ? 'Nord' : lat < 45 ? 'Sud' : '';
  const eo = lon > 4.2 ? 'Est' : lon < 0.2 ? 'Ouest' : '';
  return `dans le ${ns && eo ? `${ns}-${eo}` : ns || eo || 'Centre'}`;
}

/** Titre et sous-titre proposés d'après les relevés (modifiables à la main). Les crochets entourent le passage surligné. */
function texteAutomatique(mode: ModeTemperature, jour: 0 | -1, stations: ReleveTemperature[], altMax: number): { titre: string; sous: string } {
  const base = stations.filter((s) => (s.alt ?? 0) <= altMax);
  if (base.length < 5) return { titre: '', sous: '' };
  const trie = [...base].sort((a, b) => a.v - b.v);
  const froid = trie[0];
  const chaud = trie[trie.length - 1];
  const f = { ...froid, nom: nomPropre(froid.nom) };
  const c = { ...chaud, nom: nomPropre(chaud.nom) };
  if (mode === 'direct') {
    const ecart = Math.floor(chaud.v - froid.v);
    return { titre: `Plus de [${ecart} °C]
d'écart au même moment`, sous: `${nombre(f.v)} °C ${aLieu(f.nom)}, ${nombre(c.v)} °C ${aLieu(c.nom)}` };
  }
  if (mode === 'maxi') {
    const gel = trie.filter((s) => s.v < 0);
    if (gel.length >= 3) {
      const noms = gel.slice(0, 2).map((s) => nomPropre(s.nom));
      return { titre: `${jour === 0 ? 'Toujours' : 'Resté'} [sous 0 °C]
${zoneDe(gel)}`, sous: `${noms.join(' et ')} : ${gel.length} stations sans dégel` };
    }
    return { titre: `Jusqu'à [${nombre(c.v)} °C]
${aLieu(c.nom)}`, sous: `Le plus froid : ${nombre(f.v)} °C ${aLieu(f.nom)}` };
  }
  const gel = trie.filter((s) => s.v <= 0);
  return {
    titre: `Jusqu'à [${nombre(f.v)} °C]
${aLieu(f.nom)}`,
    sous: `${gel.length} station${gel.length > 1 ? 's' : ''} à 0 °C ou moins · le plus doux : ${nombre(c.v)} °C ${aLieu(c.nom)}`,
  };
}

/** Champ interpolé → image (PNG en data:) de la zone `rect` (pixels de l'affiche), un pixel de l'image valant 1/`echelle` pixel. */
function rasteriser(champ: ChampTemperature, vue: Vue, rect: Rect, echelle: number, table: Uint8Array): string | null {
  const w = Math.ceil(rect.w * echelle);
  const h = Math.ceil(rect.h * echelle);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(w, h);
  const { val, nx, ny, x0, y0, pas } = champ;
  for (let py = 0; py < h; py++) {
    const wy = (rect.y + (py + 0.5) / echelle - vue.ty) / vue.echelle;
    const fm = (wy - y0) / pas + 1;
    const m0 = Math.floor(fm);
    if (m0 < 1 || m0 > ny - 3) continue;
    const ty = fm - m0;
    for (let px = 0; px < w; px++) {
      const wx = (rect.x + (px + 0.5) / echelle - vue.tx) / vue.echelle;
      const fk = (wx - x0) / pas + 1;
      const k0 = Math.floor(fk);
      if (k0 < 1 || k0 > nx - 3) continue;
      const tx = fk - k0;
      const i = m0 * nx + k0;
      const t = (val[i] * (1 - tx) + val[i + 1] * tx) * (1 - ty) + (val[i + nx] * (1 - tx) + val[i + nx + 1] * tx) * ty;
      const idx = Math.max(0, Math.min(table.length / 3 - 1, Math.round((t - T_TABLE_MIN) / T_TABLE_PAS))) * 3;
      const o = (py * w + px) * 4;
      image.data[o] = table[idx];
      image.data[o + 1] = table[idx + 1];
      image.data[o + 2] = table[idx + 2];
      image.data[o + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

function Flocon({ couleur, taille }: { couleur: string; taille: number }) {
  return (
    <svg viewBox="-10 -10 20 20" width={taille} height={taille} aria-hidden style={{ flex: 'none' }}>
      <g stroke={couleur} strokeWidth={1.9} strokeLinecap="round" fill="none">
        {[0, 60, 120].map((a) => (
          <g key={a} transform={`rotate(${a})`}>
            <path d="M0 -9 L0 9" />
            <path d="M-2.6 -6.6 L0 -4.4 L2.6 -6.6" />
            <path d="M-2.6 6.6 L0 4.4 L2.6 6.6" />
          </g>
        ))}
      </g>
    </svg>
  );
}

interface Props {
  logoId: string;
  /** Début du nom du fichier exporté. */
  nomFichier: string;
}

/**
 * Affiche des températures observées (format 4:5 pour les réseaux sociaux) : la France colorée par les relevés des stations Météo-France
 * interpolés, des bulles aux stations les plus froides et les plus chaudes (hors montagne) et aux grandes villes, la légende, puis un titre
 * à surligner. Trois cartes : la température du moment, la plus haute ou la plus basse de la journée.
 */
export default function CarteObsTemperature({ logoId, nomFichier }: Props) {
  const [mode, setMode] = useState<ModeTemperature>('direct');
  const [jour, setJour] = useState<0 | -1>(0);
  const [donnees, setDonnees] = useState<ReponseTemperature | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [essai, setEssai] = useState(0);
  const [nbExtremes, setNbExtremes] = useState(2);
  const [avecVilles, setAvecVilles] = useState(true);
  const [sansMontagne, setSansMontagne] = useState(true);
  const [surlignage, setSurlignage] = useState<'auto' | 'bleu' | 'jaune'>('auto');
  // Textes modifiés à la main ; nuls = texte proposé d'après les relevés.
  const [titreSaisi, setTitreSaisi] = useState<string | null>(null);
  const [sousSaisi, setSousSaisi] = useState<string | null>(null);
  const [pied, setPied] = useState('Stations Météo-France, températures interpolées · stations de plus de 1000 m écartées');
  const [facteur, setFacteur] = useState(1);
  const [enExport, setEnExport] = useState(false);
  const [erreurExport, setErreurExport] = useState<string | null>(null);
  const colonneRef = useRef<HTMLDivElement>(null);
  const carteRef = useRef<HTMLDivElement>(null);
  const idClip = useId().replace(/:/g, '');
  const idFond = useId().replace(/:/g, '');
  const altMax = sansMontagne ? 1000 : 5000;

  useEffect(() => {
    const colonne = colonneRef.current;
    if (!colonne) return;
    const observateur = new ResizeObserver(() => setFacteur(Math.min(1.25, colonne.clientWidth / L)));
    observateur.observe(colonne);
    return () => observateur.disconnect();
  }, []);

  useEffect(() => {
    const controleur = new AbortController();
    setErreur(null);
    setDonnees(null);
    setTitreSaisi(null);
    setSousSaisi(null);
    fetch(`/api/carte-meteo/observations-temperature/?mode=${mode}&jour=${jour}`, { signal: controleur.signal })
      .then(async (r) => {
        const json = (await r.json().catch(() => null)) as (ReponseTemperature & { erreur?: string }) | null;
        // Requête remplacée entre-temps (changement de carte) : sa réponse ne compte plus.
        if (controleur.signal.aborted) return;
        if (!r.ok || !json?.stations) throw new Error(json?.erreur ?? 'Observations momentanément indisponibles.');
        setDonnees(json);
      })
      .catch((e: Error) => {
        if (e.name !== 'AbortError' && !controleur.signal.aborted) setErreur(e.message);
      });
    return () => controleur.abort();
  }, [mode, jour, essai]);

  // Le direct et la journée en cours se renouvellent tout seuls.
  useEffect(() => {
    if (jour === -1) return;
    const id = setInterval(() => {
      if (document.hidden || titreSaisi != null || sousSaisi != null) return;
      fetch(`/api/carte-meteo/observations-temperature/?mode=${mode}&jour=0`)
        .then((r) => (r.ok ? (r.json() as Promise<ReponseTemperature>) : null))
        .then((json) => json?.stations && setDonnees(json))
        .catch(() => {});
    }, 5 * 60_000);
    return () => clearInterval(id);
  }, [mode, jour, titreSaisi, sousSaisi]);

  const contoursDep = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const vue = useMemo(() => ajusterVue(BOITE_FRANCE, CARTE, 0.02), []);
  const transformation = `translate(${vue.tx} ${vue.ty}) scale(${vue.echelle})`;

  /** Une position de l'affiche est-elle sur le territoire (départements) ? */
  const surTerre = useMemo(() => {
    if (typeof document === 'undefined' || contoursDep.length === 0) return null;
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return null;
    const chemins = contoursDep.map((c) => ({ boite: c.boite, chemin: new Path2D(c.d) }));
    return (x: number, y: number) => {
      const mx = (x - vue.tx) / vue.echelle;
      const my = (y - vue.ty) / vue.echelle;
      return chemins.some((c) => mx >= c.boite.minX && mx <= c.boite.maxX && my >= c.boite.minY && my <= c.boite.maxY && ctx.isPointInPath(c.chemin, mx, my));
    };
  }, [contoursDep, vue]);

  /** Image du champ de températures : les relevés de toutes les stations, interpolés, colorés pixel par pixel. */
  const champ = useMemo(() => {
    if (!donnees || typeof document === 'undefined') return null;
    const marge = 0.03 * (BOITE_FRANCE.maxX - BOITE_FRANCE.minX);
    const zone = { x0: BOITE_FRANCE.minX - marge, y0: BOITE_FRANCE.minY - marge, x1: BOITE_FRANCE.maxX + marge, y1: BOITE_FRANCE.maxY + marge };
    const points = donnees.stations.filter((s) => (s.alt ?? 0) <= altMax).map((s) => ({ ...versMonde(s.lat, s.lon), v: s.v }));
    const grille = calculerChamp(points, zone, 3 / vue.echelle);
    if (!grille) return null;
    const a = versEcran({ x: zone.x0, y: zone.y0 }, vue);
    const b = versEcran({ x: zone.x1, y: zone.y1 }, vue);
    const rect = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    const url = rasteriser(grille, vue, rect, 1.25, tableCouleurs());
    return url ? { url, rect } : null;
  }, [donnees, vue, altMax]);

  const stationsEcran = useMemo(() => (donnees?.stations ?? []).map((s) => ({ s, ...versEcran(versMonde(s.lat, s.lon), vue) })), [donnees, vue]);

  /** Bulles : stations les plus froides et les plus chaudes (hors montagne), puis Paris et Lyon. */
  const bulles = useMemo(() => {
    if (!donnees) return [];
    const base = stationsEcran.filter((c) => (c.s.alt ?? 0) <= altMax);
    if (base.length < 5) return [];
    const choisies: Bulle[] = [];
    const loin = (c: { x: number; y: number }, ecart: number) => choisies.every((b) => Math.hypot(b.pos.x - c.x, b.pos.y - c.y) >= ecart);
    const ajouter = (c: { s: ReleveTemperature; x: number; y: number }, role: Bulle['role']) => {
      const nom = nomPropre(c.s.nom);
      const moment = donnees.mode === 'direct' ? '' : momentExtreme(c.s);
      const texteNom = moment ? `${nom} · ${moment}` : nom;
      const deuxLignes = !!moment && texteNom.length > 28;
      const valeur = nombre(c.s.v);
      const w = 30 + largeurValeur(valeur) * 1.0 + 28 + (c.s.v <= 0 ? 26 : 0);
      choisies.push({ id: c.s.id, releve: c.s, pos: { x: c.x, y: c.y }, role, nom, moment, deuxLignes, w, lw: (deuxLignes ? Math.max(nom.length, moment.length) : texteNom.length) * 6.7 + 6 });
    };
    const extremes = (ordre: (a: typeof base[number], b: typeof base[number]) => number, role: Bulle['role']) => {
      let n = 0;
      for (const c of [...base].sort(ordre)) {
        if (n >= nbExtremes) break;
        if (choisies.some((b) => b.id === c.s.id) || !loin(c, 70)) continue;
        ajouter(c, role);
        n++;
      }
    };
    extremes((a, b) => a.s.v - b.s.v, 'froid');
    extremes((a, b) => b.s.v - a.s.v, 'chaud');
    for (const [nomVille, motif] of VILLES_BULLE) {
      const [, lat, lon] = VILLES.find((v) => v[0] === nomVille)!;
      const ville = versEcran(versMonde(lat, lon), vue);
      // La station de référence de la ville si elle est là, sinon la plus proche du centre.
      const voisines = base.filter((c) => Math.hypot(c.x - ville.x, c.y - ville.y) < 28);
      const proche = voisines.find((c) => motif.test(c.s.nom)) ?? voisines.sort((a, b) => Math.hypot(a.x - ville.x, a.y - ville.y) - Math.hypot(b.x - ville.x, b.y - ville.y))[0];
      if (proche && !choisies.some((b) => b.id === proche.s.id) && loin(proche, 60)) ajouter(proche, 'ville');
    }
    return choisies;
  }, [donnees, stationsEcran, altMax, nbExtremes, vue]);

  const interdits: Rect[] = useMemo(() => [{ x: 0, y: 0, w: L, h: CARTE.haut }, { x: 0, y: CARTE.bas, w: L, h: H - CARTE.bas }], []);
  const placees = useMemo(() => {
    const centre = versEcran({ x: (BOITE_FRANCE.minX + BOITE_FRANCE.maxX) / 2, y: (BOITE_FRANCE.minY + BOITE_FRANCE.maxY) / 2 }, vue);
    // Le centre de gravité de la France métropolitaine est plus au nord-ouest que le centre de sa boîte (Corse comprise).
    return placerBulles(bulles, surTerre, { x: centre.x - 18, y: centre.y - 24 }, interdits);
  }, [bulles, surTerre, vue, interdits]);

  /** Villes étiquetées (point + nom), loin des bulles et sans se chevaucher. */
  const etiquettes = useMemo(() => {
    if (!avecVilles || !surTerre) return [];
    const obstacles = [...interdits, ...placees.map((b) => b.rect)];
    const points = placees.map((b) => b.pos);
    const posees: { nom: string; pos: Position; rect: Rect; gauche: boolean }[] = [];
    for (const [nom, lat, lon] of VILLES) {
      if (posees.length >= 8) break;
      const pos = versEcran(versMonde(lat, lon), vue);
      if (!surTerre(pos.x, pos.y) || points.some((p) => Math.hypot(p.x - pos.x, p.y - pos.y) < 46)) continue;
      const w = nom.length * 8.8 + 6;
      for (const gauche of [false, true]) {
        const rect = { x: gauche ? pos.x - 8 - w : pos.x + 8, y: pos.y - 10, w, h: 20 };
        if (rect.x < 6 || rect.x + rect.w > L - 6) continue;
        if (obstacles.some((o) => seTouchent(rect, o, 3)) || posees.some((o) => seTouchent(rect, o.rect, 4))) continue;
        posees.push({ nom, pos, rect, gauche });
        break;
      }
    }
    return posees;
  }, [avecVilles, surTerre, placees, vue, interdits]);

  const auto = useMemo(() => (donnees ? texteAutomatique(donnees.mode, jour, donnees.stations, altMax) : { titre: '', sous: '' }), [donnees, jour, altMax]);
  const titre = titreSaisi ?? auto.titre;
  const sousTitre = sousSaisi ?? auto.sous;
  const couleurSurlignage = surlignage === 'auto' ? (/sous 0|[-−]\d|gel/i.test(titre.match(/\[([^\]]*)\]/)?.[1] ?? '') ? 'bleu' : 'jaune') : surlignage;

  const infoMode = MODES.find((m) => m.id === mode)!;
  const jusqua = donnees?.jusqua ?? '';
  const jourEntier = !!donnees && donnees.mode !== 'direct' && donnees.complete;
  const pastille = !donnees ? ['', ''] : jourEntier ? [dateCourte(donnees.debut), 'JOURNÉE'] : [dateCourte(jusqua), heure(jusqua)];
  const sousLegende = !donnees
    ? ''
    : mode === 'direct'
      ? `°C, relevé de ${heure(jusqua)}`
      : jourEntier
        ? `°C, journée du ${jourCourt(donnees.debut)}`
        : `°C, de 0 h 00 à ${heure(jusqua)} (journée en cours)`;

  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);
  const logoUrl = logo?.fichier || null;

  async function exporter() {
    if (!carteRef.current) return;
    setErreurExport(null);
    setEnExport(true);
    try {
      await exporterEnJpg(carteRef.current, `${normaliser(nomFichier).replace(/ /g, '-')}-${mode}${mode === 'direct' ? '' : jour === 0 ? '' : '-hier'}`, L, H, FOND);
    } catch (e) {
      console.error("Export de l'affiche des températures", e);
      setErreurExport("L'export a échoué. Réessayez dans un instant.");
    } finally {
      setEnExport(false);
    }
  }

  const bouton = (actif: boolean) => `rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${actif ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-bg hover:border-[#e00020]'}`;
  const champTexte = 'w-full rounded-lg border border-border bg-surface p-1.5 text-sm';

  const styleSurlignage: CSSProperties = {
    display: 'inline-block',
    padding: '0 14px',
    margin: '0 2px',
    borderRadius: 14,
    lineHeight: 1.12,
    background: couleurSurlignage === 'bleu' ? '#a4d6f9' : '#ffd23f',
    color: '#0f2347',
    border: '2px solid rgba(255,255,255,0.55)',
    boxDecorationBreak: 'clone',
  };
  const morceauxTitre = titre.split(/(\[[^\]]*\])/).filter((m) => m !== '');

  const visible = (a: { minX: number; minY: number; maxX: number; maxY: number }) =>
    a.maxX * vue.echelle + vue.tx >= -20 && a.minX * vue.echelle + vue.tx <= L + 20 && a.maxY * vue.echelle + vue.ty >= -20 && a.minY * vue.echelle + vue.ty <= H + 20;

  return (
    <div className="min-w-0" ref={colonneRef}>
      <div className="mb-3 flex flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Carte">
          {MODES.map((m) => (
            <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => { setMode(m.id); if (m.id === 'direct') setJour(0); }} className={bouton(mode === m.id)}>
              {m.libelle}
            </button>
          ))}
        </div>
        {mode !== 'direct' && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Jour">
            {([[0, 'Aujourd’hui'], [-1, 'Hier']] as const).map(([j, libelle]) => (
              <button key={j} type="button" aria-pressed={jour === j} onClick={() => setJour(j)} className={bouton(jour === j)}>
                {libelle}
              </button>
            ))}
          </div>
        )}
        <label className="text-sm font-medium">
          <span className="mb-1 block">Extrêmes en bulle</span>
          <select value={nbExtremes} onChange={(e) => setNbExtremes(Number(e.target.value))} className={selectBarre}>
            {[1, 2, 3].map((n) => (
              <option key={n} value={n}>
                {n} plus froid{n > 1 ? 's' : ''} + {n} plus chaud{n > 1 ? 's' : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Surlignage du titre</span>
          <select value={surlignage} onChange={(e) => setSurlignage(e.target.value as typeof surlignage)} className={selectBarre}>
            <option value="auto">Automatique</option>
            <option value="bleu">Bleu clair</option>
            <option value="jaune">Jaune</option>
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-3 pb-0.5">
          <label className="flex items-center gap-1.5 text-sm font-medium">
            <input type="checkbox" checked={avecVilles} onChange={(e) => setAvecVilles(e.target.checked)} />
            Noms des villes
          </label>
          <label className="flex items-center gap-1.5 text-sm font-medium" title="Ignore les stations au-dessus de 1000 m : ni bulle, ni couleur">
            <input type="checkbox" checked={sansMontagne} onChange={(e) => setSansMontagne(e.target.checked)} />
            Sans stations au-dessus de 1000 m
          </label>
          <button type="button" onClick={exporter} disabled={enExport || !donnees} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
            {enExport ? 'Export…' : 'Exporter en JPG'}
          </button>
        </div>
        <div className="grid w-full gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">
            <span className="mb-1 block">
              Titre <span className="font-normal text-muted">(crochets : passage surligné)</span>
            </span>
            <textarea rows={2} value={titre} onChange={(e) => setTitreSaisi(e.target.value)} className={champTexte} />
          </label>
          <div className="grid gap-3">
            <label className="text-sm font-medium">
              <span className="mb-1 block">Sous-titre</span>
              <input value={sousTitre} onChange={(e) => setSousSaisi(e.target.value)} className={champTexte} />
            </label>
            <label className="text-sm font-medium">
              <span className="mb-1 block">Source</span>
              <input value={pied} onChange={(e) => setPied(e.target.value)} className={champTexte} />
            </label>
          </div>
          {(titreSaisi != null || sousSaisi != null) && (
            <button type="button" onClick={() => { setTitreSaisi(null); setSousSaisi(null); }} className="w-fit rounded-lg border border-border px-3 py-1 text-sm">
              Revenir au texte proposé
            </button>
          )}
        </div>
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
      ) : !donnees ? (
        <p className="text-sm text-muted">Chargement des observations…</p>
      ) : donnees.stations.length < 5 ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">Pas assez de relevés pour dessiner la carte.</p>
      ) : (
        <div style={{ width: L * facteur, height: H * facteur, margin: '0 auto' }}>
          <div ref={carteRef} style={{ width: L, height: H, transform: `scale(${facteur})`, transformOrigin: 'top left', position: 'relative', overflow: 'hidden', background: FOND, fontFamily: POLICE, color: '#fff' }}>
            <svg width={L} height={H} viewBox={`0 0 ${L} ${H}`} style={{ position: 'absolute', left: 0, top: 0 }}>
              <defs>
                <linearGradient id={idFond} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#101e3d" />
                  <stop offset="0.55" stopColor="#0b152e" />
                  <stop offset="1" stopColor="#0a1228" />
                </linearGradient>
                <clipPath id={idClip}>
                  {contoursDep.map((c) => (
                    <path key={c.code} d={c.d} transform={transformation} />
                  ))}
                </clipPath>
              </defs>
              <rect width={L} height={H} fill={`url(#${idFond})`} />
              <g transform={transformation}>
                {terres.anneaux.filter(visible).map((a, i) => (
                  <path key={i} d={a.d} fill="#1b2a4d" />
                ))}
                {terres.frontieres.filter(visible).map((a, i) => (
                  <path key={i} d={a.d} fill="none" stroke="#344a76" strokeWidth={0.9} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                ))}
              </g>
              {champ && <image href={champ.url} x={champ.rect.x} y={champ.rect.y} width={champ.rect.w} height={champ.rect.h} preserveAspectRatio="none" clipPath={`url(#${idClip})`} />}
              <g transform={transformation}>
                {contoursDep.map((c) => (
                  <path key={c.code} d={c.d} fill="none" stroke="#ffffff" strokeOpacity={0.3} strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
                ))}
              </g>
              {/* Traits reliant chaque bulle à sa station. */}
              {placees.map((b) => (
                <line key={`l${b.id}`} x1={b.ancre.x} y1={b.ancre.y} x2={b.pos.x} y2={b.pos.y} stroke="#ffffff" strokeWidth={1.3} strokeOpacity={0.92} />
              ))}
              {placees.map((b) => (
                <circle key={`p${b.id}`} cx={b.pos.x} cy={b.pos.y} r={4.6} fill="#ffffff" stroke="#0b152e" strokeWidth={1.6} />
              ))}
              {etiquettes.map((e) => (
                <g key={e.nom}>
                  <circle cx={e.pos.x} cy={e.pos.y} r={4.2} fill="#ffffff" stroke="#0b152e" strokeWidth={1.5} />
                  <text
                    x={e.gauche ? e.pos.x - 9 : e.pos.x + 9}
                    y={e.pos.y + 5.5}
                    textAnchor={e.gauche ? 'end' : 'start'}
                    fontFamily={POLICE}
                    fontSize={16}
                    fontWeight={800}
                    fill="#ffffff"
                    stroke="rgba(8,16,40,0.6)"
                    strokeWidth={3}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                  >
                    {e.nom}
                  </text>
                </g>
              ))}
            </svg>

            {/* En-tête : logo, date et heure, puces. */}
            <div style={{ position: 'absolute', left: 78, top: 56, height: 50, display: 'flex', alignItems: 'center' }}>
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt="" style={{ height: 50, width: 'auto', borderRadius: 8, background: logo?.fondBlanc !== false ? '#fff' : undefined, padding: logo?.fondBlanc !== false ? 3 : 0, boxSizing: 'border-box' }} />
              ) : (
                <span style={{ fontSize: 30, fontWeight: 900, letterSpacing: '-0.02em', textShadow: '0 2px 8px rgba(0,0,0,0.4)' }}>
                  <span style={{ color: '#e00020' }}>A</span>lertes-meteo.com
                </span>
              )}
            </div>
            <div style={{ position: 'absolute', left: logoUrl ? 78 + 50 * (logo?.id.startsWith('pays-catalan') ? 1 : 2.33) + 22 : 370, top: 62, height: 40, display: 'flex', alignItems: 'center', gap: 13, padding: '0 22px', borderRadius: 20, background: '#fff', color: '#172145', fontSize: 21, fontWeight: 800, letterSpacing: '0.01em', whiteSpace: 'nowrap' }}>
              <span>{pastille[0]}</span>
              <span style={{ width: 1.5, height: 22, background: '#b9c2d8' }} />
              <span>{pastille[1]}</span>
            </div>
            <div style={{ position: 'absolute', left: 78, top: 126, display: 'flex', gap: 8 }}>
              {[
                { texte: 'TEMPÉRATURES', icone: <path d="M8 3a2.2 2.2 0 0 1 4.4 0v7.2a4 4 0 1 1-4.4 0z" fill="none" stroke="#fff" strokeWidth={1.7} strokeLinejoin="round" transform="translate(-0.2 0)" /> },
                { texte: 'FRANCE', icone: <path d="M10 18s-5.5-5.2-5.5-9.3a5.5 5.5 0 0 1 11 0C15.5 12.8 10 18 10 18zm0-7.2a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" fill="none" stroke="#fff" strokeWidth={1.6} strokeLinejoin="round" /> },
                { texte: 'OBSERVÉ', icone: <circle cx={10} cy={10} r={4.4} fill="#e8eefc" /> },
              ].map((c) => (
                <div key={c.texte} style={{ height: 36, display: 'flex', alignItems: 'center', gap: 7, padding: '0 17px 0 12px', borderRadius: 18, border: '1.5px solid rgba(255,255,255,0.28)', background: 'rgba(14,26,56,0.78)', fontSize: 15.5, fontWeight: 800, letterSpacing: '0.03em' }}>
                  <svg viewBox="0 0 20 20" width={19} height={19} aria-hidden>
                    {c.icone}
                  </svg>
                  {c.texte}
                </div>
              ))}
            </div>

            {/* Bulles de température. */}
            {placees.map((b) => {
              const rvb = rvbTemperature(b.releve.v);
              const encre = texteSurRvb(rvb);
              const valeur = nombre(b.releve.v);
                            return (
                <div key={b.id}>
                  <div
                    style={{
                      position: 'absolute',
                      left: b.bulle.x,
                      top: b.bulle.y,
                      width: b.bulle.w,
                      height: BULLE_H,
                      boxSizing: 'border-box',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      borderRadius: BULLE_H / 2,
                      background: `rgb(${rvb.join(',')})`,
                      border: '2.5px solid rgba(255,255,255,0.88)',
                      boxShadow: '0 3px 14px rgba(0,0,0,0.38)',
                      color: encre,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {b.releve.v <= 0 && <Flocon couleur={encre} taille={16} />}
                    <span style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1 }}>{valeur}</span>
                    <span style={{ fontSize: 12, fontWeight: 700, marginTop: 5, marginLeft: -2 }}>°C</span>
                  </div>
                  <div
                    style={{
                      position: 'absolute',
                      left: b.etiquette.x,
                      width: b.etiquette.w,
                      top: b.etiquette.y,
                      height: b.etiquette.h,
                      fontSize: 13.5,
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      textShadow: '0 1px 4px rgba(0,0,0,0.75)',
                    }}
                  >
                    <span>
                      {b.nom}
                      {b.moment && (b.deuxLignes ? <><br /><span style={{ fontWeight: 500, opacity: 0.85 }}>{b.moment}</span></> : <span style={{ fontWeight: 500, opacity: 0.85 }}> · {b.moment}</span>)}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Légende : dégradé des températures. */}
            <div style={{ position: 'absolute', left: 78, top: 710, width: 600, whiteSpace: 'nowrap', fontSize: 14, lineHeight: 1 }}>
              <span style={{ fontWeight: 900, letterSpacing: '0.07em', fontSize: 15 }}>{infoMode.legende}</span>
              <span style={{ marginLeft: 10, fontWeight: 500, color: '#c3cee5' }}>{sousLegende}</span>
            </div>
            <div style={{ position: 'absolute', left: 78, top: 731, width: 538, height: 13, borderRadius: 7, background: DEGRADE_LEGENDE, boxShadow: '0 0 0 1px rgba(255,255,255,0.18)' }} />
            {REPERES.map((r) => (
              <div key={r.t} style={{ position: 'absolute', left: 78 + r.pos * 538 - 30, top: 750, width: 60, textAlign: 'center', fontSize: 15.5, fontWeight: 800, color: '#dfe8f8' }}>
                {r.t < 0 ? `−${-r.t}` : r.t}
              </div>
            ))}

            {/* Titre. */}
            <div style={{ position: 'absolute', left: 78, top: 784, width: 650, fontSize: 46, fontWeight: 800, lineHeight: '58px', letterSpacing: '-0.015em', whiteSpace: 'pre-wrap', textShadow: '0 2px 10px rgba(0,0,0,0.35)' }}>
              {morceauxTitre.map((m, i) => (m.startsWith('[') && m.endsWith(']') ? <span key={i} style={styleSurlignage}>{m.slice(1, -1)}</span> : <span key={i}>{m}</span>))}
            </div>
            <div style={{ position: 'absolute', left: 78, top: 910, width: 650, fontSize: 20.5, fontWeight: 500, color: '#c3cee5', whiteSpace: 'nowrap' }}>{sousTitre}</div>
            <div style={{ position: 'absolute', left: 78, top: 950, width: 660, fontSize: 15, fontWeight: 500, color: '#8394b6', whiteSpace: 'nowrap' }}>{pied}</div>
          </div>
        </div>
      )}
      {donnees && (
        <p className="mt-2 text-xs text-muted">
          Format 4:5 (1200 × 1500 px à l&apos;export). Les couleurs viennent des relevés des stations Météo-France interpolés ; les bulles marquent les stations les plus
          froides et les plus chaudes{sansMontagne ? ' (stations de plus de 1000 m écartées, aussi du fond de couleurs)' : ''}. {mode !== 'direct' && 'Pour les extrêmes, l’heure est celle de l’heure complète qui contient l’extrême, ou l’heure exacte si elle est récente. '}
          Titre et sous-titre sont proposés d&apos;après les relevés : modifiez-les librement.
        </p>
      )}
    </div>
  );
}
