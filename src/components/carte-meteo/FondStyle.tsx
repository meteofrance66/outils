'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MONDE_PX, versMonde, type Vue } from '@/lib/carte-meteo/projection-france';
import { STYLES_FOND, type Peinture, type StyleFond } from '@/lib/carte-meteo/styles-fond';
import { cheminBordTerrestre, cheminEtranger, LISERE, retenirTerres } from '@/lib/carte-meteo/lisere-cote';

interface Anneau {
  d: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** Points en pixels monde, aplatis [x, y, x, y…] (test « un point est-il sur cette terre ? »). */
  pts: number[];
}

export interface Terres {
  /** Terres (anneaux fermés). */
  anneaux: Anneau[];
  /** Frontières terrestres (lignes ouvertes). */
  frontieres: Anneau[];
}

const VIDE: Terres = { anneaux: [], frontieres: [] };

function tracer(lignes: number[][], fermer: boolean): Anneau[] {
  return lignes.map((ligne) => {
    let d = '';
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const pts: number[] = [];
    for (let k = 0; k < ligne.length; k += 2) {
      const { x, y } = versMonde(ligne[k + 1], ligne[k]);
      d += `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      pts.push(x, y);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { d: fermer ? `${d}Z` : d, minX, minY, maxX, maxY, pts };
  });
}

/** Terres et frontières d'Europe (public/geo/europe.json, Natural Earth 1:50 m), chargées une seule fois. */
let promesseTerres: Promise<Terres> | null = null;
function chargerTerres(): Promise<Terres> {
  promesseTerres ??= fetch('/geo/europe.json')
    .then((r) => (r.ok ? (r.json() as Promise<{ terres: number[][]; frontieres: number[][] }>) : Promise.reject(new Error('europe.json'))))
    .then((j) => {
      const t = { anneaux: tracer(j.terres, true), frontieres: tracer(j.frontieres, false) };
      retenirTerres(t);
      return t;
    });
  promesseTerres.catch(() => {
    promesseTerres = null;
  });
  return promesseTerres;
}

export function useTerres(actif: boolean): Terres {
  const [terres, setTerres] = useState<Terres>(VIDE);
  useEffect(() => {
    if (!actif) return;
    let vivant = true;
    chargerTerres().then((t) => vivant && setTerres(t)).catch(() => {});
    return () => {
      vivant = false;
    };
  }, [actif]);
  return terres;
}


const visible = (a: Anneau, x0: number, y0: number, w: number, h: number) => a.maxX >= x0 && a.minX <= x0 + w && a.maxY >= y0 && a.minY <= y0 + h;

/**
 * Fond de la carte : mer (toujours), terres autour du territoire, frontières. À placer dans le groupe transformé par `vue`.
 * Le long de la côte française, la terre du Natural Earth dépasse un peu des contours des départements : ce liseré est masqué
 * (sauf près des frontières terrestres, où l'on retrouve bien la terre voisine).
 */
export function FondStyleSvg({ style, vue, largeur, hauteur, terres, departements }: { style: StyleFond; vue: Vue; largeur: number; hauteur: number; terres: Terres; departements: { code: string; d: string }[] }) {
  const def = STYLES_FOND[style];
  const id = `fs${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const x0 = -vue.tx / vue.echelle;
  const y0 = -vue.ty / vue.echelle;
  const w = largeur / vue.echelle;
  const h = hauteur / vue.echelle;
  const anneaux = useMemo(() => terres.anneaux.filter((a) => visible(a, x0, y0, w, h)), [terres, x0, y0, w, h]);
  const frontieres = useMemo(() => terres.frontieres.filter((a) => visible(a, x0, y0, w, h)), [terres, x0, y0, w, h]);
  const degrade = (nom: string, p: Peinture) =>
    typeof p === 'string' ? null : (
      <linearGradient id={`${id}-${nom}`} gradientUnits="userSpaceOnUse" x1={x0} y1={y0} x2={x0 + w} y2={y0 + h}>
        <stop offset="0" stopColor={p[0]} />
        <stop offset="1" stopColor={p[1]} />
      </linearGradient>
    );
  const remplir = (nom: string, p: Peinture) => (typeof p === 'string' ? p : `url(#${id}-${nom})`);
  const dFrontieres = frontieres.map((a) => a.d).join('');
  const dansFrance = useMemo(() => {
    if (typeof document === 'undefined' || departements.length === 0) return () => false;
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return () => false;
    const france = new Path2D(departements.map((c) => c.d).join(''));
    return (x: number, y: number) => ctx.isPointInPath(france, x, y);
  }, [departements]);
  const dEtranger = useMemo(() => cheminEtranger(frontieres, LISERE * 0.38, dansFrance), [frontieres, dansFrance]);
  return (
    <g>
      <defs>
        {degrade('mer', def.mer)}
        {degrade('terre', def.terre)}
        <mask id={`${id}-masque`} maskUnits="userSpaceOnUse" x={x0 - 1} y={y0 - 1} width={w + 2} height={h + 2}>
          <rect x={x0 - 1} y={y0 - 1} width={w + 2} height={h + 2} fill="#fff" />
          {/* Liseré hors des départements : retiré ; l'intérieur des départements et les abords des frontières restent. */}
          <g fill="none" stroke="#000" strokeWidth={LISERE} strokeLinejoin="round">
            {departements.map((c) => (
              <path key={c.code} d={c.d} />
            ))}
          </g>
          <g fill="#fff" stroke="none">
            {departements.map((c) => (
              <path key={c.code} d={c.d} />
            ))}
          </g>
          <path d={dEtranger} fill="none" stroke="#fff" strokeWidth={LISERE * 1.15} strokeLinecap="butt" strokeLinejoin="round" />
        </mask>
      </defs>
      <rect x={x0 - 1} y={y0 - 1} width={w + 2} height={h + 2} fill={remplir('mer', def.mer)} />
      <g mask={`url(#${id}-masque)`}>
        <path d={anneaux.map((a) => a.d).join('')} fill={remplir('terre', def.terre)} />
      </g>
      {/* Tous les départements français partagent la même teinte ; la sélection est dessinée au-dessus. */}
      {def.franceVoisine && departements.map((c) => (
        <path key={`voisin-${c.code}`} d={c.d} fill={def.franceVoisine} stroke={def.voisins} strokeWidth={1} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      ))}
      {/* Frontières Natural Earth (1:50 m) : masquées le long des contours des départements, qui les dessinent déjà plus précisément
          (sinon une seconde ligne, légèrement décalée, double le contour). Seules restent celles qui ne sont pas des contours français. */}
      <mask id={`${id}-front`} maskUnits="userSpaceOnUse" x={x0 - 1} y={y0 - 1} width={w + 2} height={h + 2}>
        <rect x={x0 - 1} y={y0 - 1} width={w + 2} height={h + 2} fill="#fff" />
        <g fill="none" stroke="#000" strokeWidth={LISERE * 1.6} strokeLinejoin="round">
          {departements.map((c) => (
            <path key={c.code} d={c.d} />
          ))}
        </g>
      </mask>
      <path d={dFrontieres} mask={`url(#${id}-front)`} fill="none" stroke={def.voisins} strokeWidth={1.4} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </g>
  );
}

/**
 * Terres voisines et frontières des affiches simples (observations, radar), à placer dans le groupe transformé par la vue :
 * le liseré de terre Natural Earth qui dépasse de la côte des départements est retiré ; le long des frontières terrestres, la
 * terre voisine reprend jusqu'au contour exact des départements, et la frontière de la France suit ce contour (le tracé
 * Natural Earth, plus grossier, est effacé près de la France).
 */
export function TerresCote({ terres, visible, departements, terre, frontiere, largeurFrontiere }: { terres: Terres; visible: (a: Anneau) => boolean; departements: { code: string; d: string }[]; terre: string; frontiere: string; largeurFrontiere: number }) {
  const id = `tc${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const dBord = useMemo(() => cheminBordTerrestre(departements, terres.frontieres, terres.anneaux), [departements, terres]);
  // Bande de terre voisine au-delà des frontières (côté étranger seulement).
  const dEtranger = useMemo(() => {
    if (typeof document === 'undefined' || !departements.length) return '';
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return '';
    const france = new Path2D(departements.map((c) => c.d).join(''));
    // Frontières autour de la France métropolitaine et de la Corse seulement.
    const no = versMonde(51.6, -5.6);
    const se = versMonde(41.2, 10.2);
    const proches = terres.frontieres.filter((f) => f.maxX >= no.x && f.minX <= se.x && f.maxY >= no.y && f.minY <= se.y);
    return cheminEtranger(proches, LISERE * 0.5, (x, y) => ctx.isPointInPath(france, x, y));
  }, [departements, terres]);
  const anneaux = terres.anneaux.filter(visible);
  const frontieres = terres.frontieres.filter(visible);
  if (!anneaux.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const a of [...anneaux, ...frontieres]) {
    x0 = Math.min(x0, a.minX);
    y0 = Math.min(y0, a.minY);
    x1 = Math.max(x1, a.maxX);
    y1 = Math.max(y1, a.maxY);
  }
  const zone = { maskUnits: 'userSpaceOnUse' as const, x: x0 - LISERE * 3, y: y0 - LISERE * 3, width: x1 - x0 + LISERE * 6, height: y1 - y0 + LISERE * 6 };
  const fond = <rect x={zone.x} y={zone.y} width={zone.width} height={zone.height} />;
  const dDeps = departements.map((c) => c.d).join('');
  const dFront = frontieres.map((a) => a.d).join('');
  return (
    <g>
      <defs>
        <mask id={`${id}-t`} {...zone}>
          <g fill="#fff">{fond}</g>
          <path d={dDeps} fill="none" stroke="#000" strokeWidth={LISERE} strokeLinejoin="round" />
          {dBord && <path d={dBord} fill="none" stroke="#fff" strokeWidth={LISERE * 1.3} strokeLinecap="butt" strokeLinejoin="round" />}
          {dEtranger && <path d={dEtranger} fill="none" stroke="#fff" strokeWidth={LISERE * 1.1} strokeLinecap="butt" strokeLinejoin="round" />}
        </mask>
        <mask id={`${id}-f`} {...zone}>
          <g fill="#fff">{fond}</g>
          <path d={dDeps} fill="#000" stroke="#000" strokeWidth={LISERE * 2} strokeLinejoin="round" />
        </mask>
      </defs>
      <path d={anneaux.map((a) => a.d).join('')} fill={terre} mask={`url(#${id}-t)`} />
      <path d={dFront} mask={`url(#${id}-f)`} fill="none" stroke={frontiere} strokeWidth={largeurFrontiere} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {dBord && <path d={dBord} fill="none" stroke={frontiere} strokeWidth={largeurFrontiere * 2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
    </g>
  );
}

const enLonLat =(x: number, y: number) => ({ lon: (x / MONDE_PX) * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / MONDE_PX))) * 180) / Math.PI });

function surTerre(anneaux: Anneau[], x: number, y: number): boolean {
  for (const a of anneaux) {
    if (x < a.minX || x > a.maxX || y < a.minY || y > a.maxY) continue;
    const p = a.pts;
    let dedans = false;
    for (let i = 0, k = p.length - 2; i < p.length; k = i, i += 2) {
      if (p[i + 1] > y !== p[k + 1] > y && x < ((p[k] - p[i]) * (y - p[i + 1])) / (p[k + 1] - p[i + 1]) + p[i]) dedans = !dedans;
    }
    if (dedans) return true;
  }
  return false;
}

/** Point de la mer Méditerranée (pixels écran) le mieux centré dans la partie visible de la mer ; nul s'il n'y en a pas assez. */
export type BassinMer = 'mediterranee' | 'atlantique' | 'manche' | 'nord';
/** Clé d'un nom de mer dans les positions figées. */
export type CleMer = 'med' | 'atl' | 'man' | 'nord';
export type PositionsMers = Partial<Record<CleMer, { x: number; y: number }>>;
const NOMS_MERS: Record<BassinMer, string[]> = { mediterranee: ['Mer', 'Méditerranée'], atlantique: ['Océan', 'Atlantique'], manche: ['La Manche'], nord: ['Mer du Nord'] };
export function positionMer(terres: Terres, vue: Vue, largeur: number, hauteur: number, bassin: BassinMer = 'mediterranee'): { x: number; y: number } | null {
  if (!terres.anneaux.length) return null;
  const pas = 20;
  const colonnes = Math.floor(largeur / pas);
  const lignes = Math.floor(hauteur / pas);
  const mer: boolean[] = new Array(colonnes * lignes).fill(false);
  const x0 = -vue.tx / vue.echelle;
  const y0 = -vue.ty / vue.echelle;
  const w = largeur / vue.echelle;
  const h = hauteur / vue.echelle;
  const proches = terres.anneaux.filter((a) => visible(a, x0, y0, w, h));
  for (let j = 0; j < lignes; j++) {
    for (let i = 0; i < colonnes; i++) {
      const mx = (i * pas + pas / 2 - vue.tx) / vue.echelle;
      const my = (j * pas + pas / 2 - vue.ty) / vue.echelle;
      const { lon, lat } = enLonLat(mx, my);
      // Méditerranée : ni golfe de Gascogne ni mer Noire.
      if (bassin === 'atlantique') {
        if (lon < -30 || lon > -1 || lat < 43.3 || lat > 48.5) continue;
      } else if (bassin === 'manche') {
        if (lon < -5.2 || lon > 1.6 || lat < 48.55 || lat > 50.95) continue;
      } else if (bassin === 'nord') {
        if (lon < 1.6 || lon > 9 || lat < 51 || lat > 58) continue;
      } else if (lon < -5.3 || lon > 36 || lat < 30 || lat > 46 || (lat > 43.3 && lon < 3) || (lon > 27.5 && lat > 40.5)) continue;
      mer[j * colonnes + i] = !surTerre(proches, mx, my);
    }
  }
  // Marges : le libellé tient dans le cadre (hors titre en haut).
  const iMin = Math.ceil(75 / pas);
  const iMax = colonnes - Math.ceil(75 / pas);
  const jMin = Math.ceil(80 / pas);
  const jMax = lignes - Math.ceil(50 / pas);
  let total = 0;
  let sx = 0;
  let sy = 0;
  for (let j = jMin; j < jMax; j++) {
    for (let i = iMin; i < iMax; i++) {
      if (mer[j * colonnes + i]) {
        total++;
        sx += i;
        sy += j;
      }
    }
  }
  if (total < 12) return null;
  const cx = sx / total;
  const cy = sy / total;
  let meilleur: { i: number; j: number; score: number; d: number } | null = null;
  for (let j = jMin; j < jMax; j++) {
    for (let i = iMin; i < iMax; i++) {
      if (!mer[j * colonnes + i]) continue;
      let score = 0;
      for (let dj = -2; dj <= 2; dj++) for (let di = -4; di <= 4; di++) if (mer[(j + dj) * colonnes + (i + di)]) score++;
      const d = Math.hypot(i - cx, j - cy);
      // Cases de mer tout autour d'abord, puis la plus proche du centre de la mer visible.
      if (!meilleur || score > meilleur.score + 2 || (score >= meilleur.score - 2 && d < meilleur.d)) meilleur = { i, j, score, d };
    }
  }
  if (!meilleur || meilleur.score < 30) return null;
  return { x: meilleur.i * pas + pas / 2, y: meilleur.j * pas + pas / 2 };
}

const JAUNE = '#fcdd09';
const ROUGE = '#da121a';

/** Décor posé sur la carte (coordonnées écran) : bandes de la senyera en coin et nom de la mer, centré dans la mer visible. */
export function DecorStyle({ style, largeur, hauteur, mer, bandes: avecBandes = true }: { style: StyleFond; largeur: number; hauteur: number; mer: { x: number; y: number } | null; bandes?: boolean }) {
  const def = STYLES_FOND[style];
  const l = largeur;
  const h = hauteur;
  // Bandes dessinées pour une carte de 1 280 px de large, mises à l'échelle des petites cartes (planches, tendances).
  const k = Math.min(1, l / 1280);
  const bandes = Array.from({ length: 5 }, (_, n) => (
    <path
      key={n}
      d={`M -40 ${120 + n * 27} C ${1280 * 0.08} ${112 + n * 25}, ${1280 * 0.17} ${60 + n * 19}, ${1280 * 0.3 + n * 30} -40`}
      fill="none"
      stroke={n % 2 === 0 ? JAUNE : ROUGE}
      strokeWidth={27}
      strokeLinecap="butt"
    />
  ));
  return (
    <svg className="cmap-decor" viewBox={`0 0 ${l} ${h}`} width={l} height={h} aria-hidden>
      {def.senyera && avecBandes && (
        <>
          <g opacity={0.96} transform={`scale(${k})`}>{bandes}</g>
          <g opacity={0.96} transform={`rotate(180 ${l / 2} ${h / 2}) scale(${k})`}>
            {bandes}
          </g>
        </>
      )}
      {mer && <EtiquetteMer mer={mer} couleur={def.texteMer} />}
    </svg>
  );
}

/** Bandes de la senyera dans le coin haut gauche seul (carte locale à habillage catalan). */
export function BandesCoin({ largeur, hauteur }: { largeur: number; hauteur: number }) {
  const k = Math.min(1, largeur / 1280);
  return (
    <svg className="cmap-decor" viewBox={`0 0 ${largeur} ${hauteur}`} width={largeur} height={hauteur} aria-hidden>
      <g opacity={0.96} transform={`scale(${k})`}>
        {Array.from({ length: 5 }, (_, n) => (
          <path key={n} d={`M -40 ${120 + n * 27} C ${1280 * 0.08} ${112 + n * 25}, ${1280 * 0.17} ${60 + n * 19}, ${1280 * 0.3 + n * 30} -40`} fill="none" stroke={n % 2 === 0 ? JAUNE : ROUGE} strokeWidth={27} strokeLinecap="butt" />
        ))}
      </g>
    </svg>
  );
}

/** « La Manche » ou « Mer du Nord » : une ligne ; des vagues sous la Manche seulement (la mer du Nord tient dans un coin de carte). */
function EtiquetteCourte({ mer, couleur, bassin, echelle }: { mer: { x: number; y: number }; couleur: string; bassin: BassinMer; echelle: number }) {
  const vagues = `M ${mer.x - 34} ${mer.y + 17} q 11 -9 22 0 t 22 0 t 22 0 M ${mer.x - 34} ${mer.y + 27} q 11 -9 22 0 t 22 0 t 22 0`;
  return (
    <g fill={couleur} fontFamily="Arial, Helvetica, sans-serif" fontStyle="italic" fontWeight={700} fontSize={16} textAnchor="middle" transform={`translate(${mer.x} ${mer.y}) scale(${echelle}) translate(${-mer.x} ${-mer.y})`}>
      <text x={mer.x} y={mer.y} stroke="rgba(5,25,60,0.85)" strokeWidth={4} paintOrder="stroke" strokeLinejoin="round">{NOMS_MERS[bassin][0]}</text>
      {bassin === 'manche' && <path d={vagues} fill="none" stroke="rgba(5,25,60,0.85)" strokeWidth={5.4} strokeLinecap="round" />}
      {bassin === 'manche' && <path d={vagues} fill="none" stroke={couleur} strokeWidth={2.4} strokeLinecap="round" />}
    </g>
  );
}

/** « Mer Méditerranée » et deux vagues, centrés sur le point donné (pixels écran). Avec `contour`, un liseré sombre aide la lecture sur photos. */
function EtiquetteMer({ mer, couleur, contour = false, atlantique = false, echelle = 1 }: { mer: { x: number; y: number }; couleur: string; contour?: boolean; atlantique?: boolean; echelle?: number }) {
  const halo = contour ? { stroke: 'rgba(5,25,60,0.85)', strokeWidth: 4, paintOrder: 'stroke' as const, strokeLinejoin: 'round' as const } : {};
  return (
    <g fill={couleur} fontFamily="Arial, Helvetica, sans-serif" fontStyle="italic" fontWeight={700} fontSize={16} textAnchor="middle" transform={echelle !== 1 ? `translate(${mer.x} ${mer.y}) scale(${echelle}) translate(${-mer.x} ${-mer.y})` : undefined}>
      <text x={mer.x} y={mer.y - 12} {...halo}>{atlantique ? 'Océan' : 'Mer'}</text>
      <text x={mer.x} y={mer.y + 12} {...halo}>{atlantique ? 'Atlantique' : 'Méditerranée'}</text>
      {contour && <path d={`M ${mer.x - 34} ${mer.y + 30} q 11 -9 22 0 t 22 0 t 22 0 M ${mer.x - 34} ${mer.y + 40} q 11 -9 22 0 t 22 0 t 22 0`} fill="none" stroke="rgba(5,25,60,0.85)" strokeWidth={5.4} strokeLinecap="round" />}
      <path d={`M ${mer.x - 34} ${mer.y + 30} q 11 -9 22 0 t 22 0 t 22 0 M ${mer.x - 34} ${mer.y + 40} q 11 -9 22 0 t 22 0 t 22 0`} fill="none" stroke={couleur} strokeWidth={2.4} strokeLinecap="round" />
    </g>
  );
}

/** Nom de la mer seul, sur une carte à fond photo (sans style de fond). */
export function DecorMer({ largeur, hauteur, mer: merAuto, bassin = 'mediterranee', deplacable = false, couleur = '#ffffff', echelle = 1, figee = null, onPosition, onDeplacerFigee }: { largeur: number; hauteur: number; mer: { x: number; y: number } | null; bassin?: BassinMer; deplacable?: boolean; couleur?: string; echelle?: number; /** Position figée (pixels de la carte) : remplace la position automatique, quel que soit le cadrage. */ figee?: { x: number; y: number } | null; /** Appelée avec la position réelle du nom (position de base + déplacement), et avec null quand le nom disparaît. */ onPosition?: (p: { x: number; y: number } | null) => void; /** Nom figé déplacé à la main : nouvelle position figée (fin du geste). */ onDeplacerFigee?: (p: { x: number; y: number }) => void }) {
  // Deux décalages : celui du nom libre (relatif à sa place automatique) et celui du geste en cours sur un nom figé (versé dans la
  // position figée en fin de geste). Un seul décalage ajouterait une seconde fois le déplacement déjà compris dans la position figée.
  const [decalageLibre, setDecalageLibre] = useState({ x: 0, y: 0 });
  const [decalageFige, setDecalageFige] = useState({ x: 0, y: 0 });
  const decalage = figee ? decalageFige : decalageLibre;
  const setDecalage = figee ? setDecalageFige : setDecalageLibre;
  const glissement = useRef<{ x: number; y: number; dx: number; dy: number; facteur: number } | null>(null);
  const mer = figee ?? merAuto;
  const court = NOMS_MERS[bassin].length === 1;
  const rapport = useRef(onPosition);
  rapport.current = onPosition;
  const posX = mer ? mer.x + decalage.x : null;
  const posY = mer ? mer.y + decalage.y : null;
  useEffect(() => {
    if (posX != null && posY != null) rapport.current?.({ x: posX, y: posY });
  }, [posX, posY]);
  // Nom retiré (mer hors cadre, autre zone) : sa position ne doit pas être figée par la suite.
  useEffect(() => () => rapport.current?.(null), []);
  if (!mer) return null;
  return (
    // En mode déplacement, le nom passe au-dessus des pictos et des pastilles de vent : sinon ils captent le geste quand ils le recouvrent.
    // touch-action sur le <svg> : Chrome l'ignore sur un <g>, et le défilement tactile de la page annulerait alors le geste au doigt.
    <svg className="cmap-decor" viewBox={`0 0 ${largeur} ${hauteur}`} width={largeur} height={hauteur} aria-hidden style={deplacable ? { zIndex: 8, touchAction: 'none' } : undefined}>
      <g
        style={{ pointerEvents: deplacable ? 'all' : 'none', cursor: deplacable ? 'grab' : undefined, touchAction: 'none' }}
        transform={decalage.x || decalage.y ? `translate(${decalage.x} ${decalage.y})` : undefined}
        onPointerDown={(e) => {
          if (!deplacable) return;
          e.stopPropagation(); e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          const rect = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
          glissement.current = { x: e.clientX, y: e.clientY, dx: decalage.x, dy: decalage.y, facteur: largeur / rect.width };
        }}
        onPointerMove={(e) => {
          const g = glissement.current;
          if (!g) return;
          e.stopPropagation();
          setDecalage({
            x: Math.max(75 - mer.x, Math.min(largeur - 75 - mer.x, g.dx + (e.clientX - g.x) * g.facteur)),
            y: Math.max((court ? 16 : 30) - mer.y, Math.min(hauteur - 55 - mer.y, g.dy + (e.clientY - g.y) * g.facteur)),
          });
        }}
        onPointerUp={(e) => {
          if (!glissement.current) return;
          e.stopPropagation();
          glissement.current = null;
          e.currentTarget.releasePointerCapture(e.pointerId);
          // Nom figé : le déplacement devient la nouvelle position figée.
          if (figee && onDeplacerFigee && (decalage.x || decalage.y)) {
            onDeplacerFigee({ x: figee.x + decalage.x, y: figee.y + decalage.y });
            setDecalage({ x: 0, y: 0 });
          }
        }}
        onPointerCancel={() => {
          glissement.current = null;
          if (figee) setDecalageFige({ x: 0, y: 0 });
        }}
        onClick={(e) => { if (deplacable) e.stopPropagation(); }}
      >
        {deplacable && <rect x={mer.x - 72} y={mer.y - (court ? 18 : 28)} width={144} height={bassin === 'nord' ? 26 : court ? 52 : 78} rx={8} fill="rgba(255,255,255,0.12)" stroke="#fff" strokeDasharray="4 3" />}
        {court ? <EtiquetteCourte mer={mer} couleur={couleur} bassin={bassin} echelle={echelle} /> : <EtiquetteMer mer={mer} couleur={couleur} contour atlantique={bassin === 'atlantique'} echelle={echelle} />}
      </g>
    </svg>
  );
}
