import type { ReactNode } from 'react';
import { CANIGOU, HORIZON_CANIGOU } from './canigou';
import type { TypeParticule } from './particules-video';

/**
 * Thèmes de l'affiche « Météo de la semaine » : fond, couleurs et calque décoratif dessiné en SVG (aucune image externe).
 * Les décorations ne vont que dans les bandes libres (haut, bas, coins) : un masque retire la zone des sept jours et le titre,
 * elles ne cachent donc jamais une donnée. Chaque calque peut être coupé.
 */
export type IdThemeSemaine =
  | 'sobre' | 'nuit' | 'noel' | 'nouvel-an' | 'saint-valentin' | 'paques' | 'fete-nationale' | 'fete-musique' | 'halloween'
  | 'hiver' | 'printemps' | 'ete' | 'automne' | 'catalan' | 'sang-or' | 'saint-jean' | 'vendanges'
  | 'foot' | 'rugby' | 'orage' | 'canicule' | 'montagne' | 'mer';

export const GROUPES_THEMES = ['Classiques', 'Saisons', 'Fêtes', 'Pays catalan', 'Sport', 'Météo'] as const;
export type GroupeTheme = (typeof GROUPES_THEMES)[number];

/** Couleurs d'un club (principale, secondaire), pour les thèmes Foot et Rugby. Des couleurs seulement, jamais d'écusson ni de nom de club. */
export type CouleursClub = [string, string];
export const PALETTES_CLUB: { nom: string; couleurs: CouleursClub }[] = [
  { nom: 'Sang et Or', couleurs: ['#c8102e', '#f2c14e'] },
  { nom: 'Bleu et blanc', couleurs: ['#1d4ed8', '#ffffff'] },
  { nom: 'Rouge et blanc', couleurs: ['#d0102c', '#ffffff'] },
  { nom: 'Rouge et noir', couleurs: ['#c8102e', '#141414'] },
  { nom: 'Vert et blanc', couleurs: ['#0f8a3c', '#ffffff'] },
  { nom: 'Ciel et blanc', couleurs: ['#4fb3ea', '#ffffff'] },
  { nom: 'Violet et blanc', couleurs: ['#5b2a86', '#ffffff'] },
  { nom: 'Marine et or', couleurs: ['#0b2a5b', '#e2b33c'] },
  { nom: 'Jaune et bleu', couleurs: ['#ffd200', '#0b3c8c'] },
  { nom: 'Orange et noir', couleurs: ['#f47b20', '#141414'] },
];

export interface ZoneLibre {
  L: number;
  H: number;
  /** Rectangle des sept jours (jamais décoré). */
  jours: { x: number; y: number; w: number; h: number };
  /** Rectangle du titre (jamais décoré). */
  titre: { x: number; y: number; w: number; h: number };
  /** Couleurs du club (thèmes Foot et Rugby). */
  club: CouleursClub;
  /** Temps (s) de la vidéo : les décorations bougent. Absent sur l'affiche fixe, où tout reste au repos. */
  t?: number;
  /** Affiche du pays catalan (Pyrénées-Orientales) : Canigou et touches Sang et Or possibles. */
  catalan?: boolean;
  /** Rafale la plus forte annoncée (km/h) : plus il y a de vent, plus les boules se balancent. */
  vent?: number;
}

export interface ThemeSemaine {
  id: IdThemeSemaine;
  icone: string;
  nom: string;
  fond: string;
  /** Couleur de repli pour l'export (bords). */
  uni: string;
  /** Couleur du surlignage du titre. */
  accent: string;
  /** Calques décoratifs, dans l'ordre d'affichage. */
  calques: { id: string; nom: string; catalan?: boolean; dessin: (z: ZoneLibre) => ReactNode }[];
  groupe: GroupeTheme;
  /** Éléments qui passent devant l'écran dans la vidéo, proposés par défaut. */
  particules: TypeParticule[];
  /** Couleurs des confettis, cœurs et notes de la vidéo. */
  palette?: string[];
  /** Thème aux couleurs d'un club : fond, couleur unie et surlignage viennent des couleurs choisies. */
  selonClub?: (c: CouleursClub) => { fond: string; uni: string; accent: string };
}

/** Hasard reproductible : les décorations restent à la même place d'une image à l'autre. */
function hasard(graine: number) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Points au hasard dans les bandes libres (au-dessus et au-dessous des jours, à droite du titre). */
function pointsLibres(z: ZoneLibre, n: number, graine: number): { x: number; y: number; r: number }[] {
  const r = hasard(graine);
  const pts: { x: number; y: number; r: number }[] = [];
  for (let k = 0; pts.length < n && k < n * 40; k++) {
    const x = r() * z.L;
    const y = r() * z.H;
    const dedans = (b: ZoneLibre['jours'], m: number) => x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m;
    if (dedans(z.jours, 14) || dedans(z.titre, 10)) continue;
    pts.push({ x, y, r: r() });
  }
  return pts;
}

const echelle = (z: ZoneLibre) => Math.min(z.L, z.H) / 1080;

/* ── Animation des décorations (vidéo) : tout dépend de `z.t` ; sans lui, chaque élément est dessiné au repos. ── */
/** Oscillation de -1 à 1 (période en secondes), 0 au repos. */
const sinus = (z: ZoneLibre, periode: number, phase = 0) => (z.t == null ? 0 : Math.sin((z.t / periode) * Math.PI * 2 + phase));
/** Avancement de 0 à 1 dans un cycle (période en secondes), -1 au repos. */
const cycle = (z: ZoneLibre, periode: number, decalage = 0) => (z.t == null ? -1 : (((z.t / periode + decalage) % 1) + 1) % 1);
/** Scintillement (facteur d'opacité), 1 au repos. */
const scint = (z: ZoneLibre, k: number, r: number) => (z.t == null ? 1 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(z.t * (1.4 + r * 2.2) + k * 1.7)));
const rotation = (a: number, x: number, y: number) => `rotate(${a.toFixed(2)} ${x.toFixed(1)} ${y.toFixed(1)})`;
/** Transformation appliquée autour du point (x, y). */
const autour = (x: number, y: number, transformation: string) => `translate(${x.toFixed(1)} ${y.toFixed(1)}) ${transformation} translate(${(-x).toFixed(1)} ${(-y).toFixed(1)})`;
/** Élément animé : enveloppé dans un groupe transformé pendant la vidéo, rendu tel quel sur l'affiche fixe. */
function bouge(z: ZoneLibre, cle: string | number, transformation: string, enfant: ReactNode, opacite?: number) {
  if (z.t == null) return enfant;
  return (
    <g key={cle} transform={transformation || undefined} opacity={opacite}>
      {enfant}
    </g>
  );
}

function flocon(x: number, y: number, t: number, couleur = '#ffffff', opacite = 0.9, cle?: string | number) {
  const bras = [0, 60, 120].map((a) => (
    <g key={a} transform={`rotate(${a})`}>
      <line x1={-t} y1={0} x2={t} y2={0} />
      <line x1={t * 0.55} y1={0} x2={t * 0.8} y2={-t * 0.22} />
      <line x1={t * 0.55} y1={0} x2={t * 0.8} y2={t * 0.22} />
      <line x1={-t * 0.55} y1={0} x2={-t * 0.8} y2={-t * 0.22} />
      <line x1={-t * 0.55} y1={0} x2={-t * 0.8} y2={t * 0.22} />
    </g>
  ));
  return (
    <g key={cle} transform={`translate(${x} ${y})`} stroke={couleur} strokeWidth={Math.max(1.2, t / 7)} strokeLinecap="round" opacity={opacite}>
      {bras}
    </g>
  );
}

const neige = (graine: number, n: number) => (z: ZoneLibre) =>
  pointsLibres(z, n, graine).map((p, k) => flocon(p.x, p.y, (8 + p.r * 16) * echelle(z), '#ffffff', 0.45 + p.r * 0.5, k));

function boule(x: number, y: number, r: number, couleur: string, fil: number, cle: string | number, sangOr = false) {
  return (
    <g key={cle}>
      <line x1={x} y1={y - r - fil} x2={x} y2={y - r} stroke="#f5d27a" strokeWidth={2} />
      <rect x={x - r * 0.28} y={y - r - r * 0.32} width={r * 0.56} height={r * 0.36} rx={r * 0.08} fill="#e8c35a" />
      <circle cx={x} cy={y} r={r} fill={couleur} />
      {/* Sang et Or : quatre bandes rouges sur la boule dorée. */}
      {sangOr && [-0.72, -0.24, 0.24, 0.72].map((f) => {
        const l = r * Math.sqrt(1 - f * f) - r * 0.03;
        return <line key={f} x1={x + f * r} x2={x + f * r} y1={y - l} y2={y + l} stroke="#c8102e" strokeWidth={r * 0.22} />;
      })}
      <circle cx={x} cy={y} r={r} fill="url(#reflet-boule)" />
      <ellipse cx={x - r * 0.35} cy={y - r * 0.38} rx={r * 0.22} ry={r * 0.13} fill="#ffffff" opacity={0.75} transform={`rotate(-35 ${x - r * 0.35} ${y - r * 0.38})`} />
    </g>
  );
}

/** Force du vent dans les décorations : 0 sous 40 km/h de rafales, 10 à partir de 80. */
const forceVent = (z: ZoneLibre) => Math.max(0, Math.min(10, ((z.vent ?? 0) - 40) * 0.25));
/** Inclinaison (degrés) d'un sapin secoué par les rafales : il plie par à-coups, tremble, puis se redresse. */
function plieVent(z: ZoneLibre, decalage: number) {
  const f = forceVent(z);
  if (z.t == null || !f) return 0;
  const rafale = Math.max(0, Math.sin(((z.t - decalage) / 3.1) * Math.PI * 2)) ** 1.5;
  return f * (0.35 + 1.75 * rafale) + f * 0.16 * rafale * Math.sin(z.t * 17 + decalage * 9);
}

/** `plie` : inclinaison de la cime (degrés) ; le pied ne bouge pas, chaque étage penche un peu plus que celui du dessous. */
function sapin(x: number, y: number, h: number, cle: string | number, plie = 0) {
  const w = h * 0.62;
  const penche = (part: number) => (plie ? rotation(plie * part, x, y) : undefined);
  return (
    <g key={cle}>
      <rect x={x - h * 0.05} y={y - h * 0.1} width={h * 0.1} height={h * 0.12} fill="#5b3a1e" />
      {[0, 1, 2].map((i) => {
        const yy = y - h * 0.1 - i * h * 0.27;
        const ww = w * (1 - i * 0.25);
        return <path key={i} transform={penche(0.4 + i * 0.3)} d={`M${x - ww / 2} ${yy} L${x} ${yy - h * 0.42} L${x + ww / 2} ${yy} Z`} fill={i % 2 ? '#1f6b3d' : '#17582f'} stroke="#ffffff" strokeOpacity={0.55} strokeWidth={2} />;
      })}
      <path transform={penche(1.05)} d={`M${x} ${y - h * 1.03} l${h * 0.035} ${h * 0.07} l${h * 0.075} 0 l-${h * 0.06} ${h * 0.045} l${h * 0.025} ${h * 0.075} l-${h * 0.075} -${h * 0.045} l-${h * 0.075} ${h * 0.045} l${h * 0.025} -${h * 0.075} l-${h * 0.06} -${h * 0.045} l${h * 0.075} 0 Z`} fill="#f7d35c" />
    </g>
  );
}

function guirlande(z: ZoneLibre) {
  const s = echelle(z);
  const pts = Array.from({ length: 23 }, (_, k) => {
    const x = (k / 22) * z.L;
    const y = 10 * s + Math.sin((k / 22) * Math.PI * 4) * 10 * s + 12 * s;
    return { x, y };
  });
  const couleurs = ['#ff4b4b', '#ffd34d', '#4bd1ff', '#7dff7a'];
  return (
    <g>
      <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#1d3b2a" strokeWidth={3 * s} />
      {pts.map((p, k) => {
        const b = z.t == null ? null : 0.5 + 0.5 * Math.sin(z.t * 4 + k * 2.1);
        return (
          <g key={k}>
            <circle cx={p.x} cy={p.y + 9 * s} r={9 * s} fill={couleurs[k % 4]} opacity={b == null ? 0.35 : 0.08 + 0.5 * b} />
            <ellipse cx={p.x} cy={p.y + 9 * s} rx={4.5 * s} ry={6.5 * s} fill={couleurs[k % 4]} opacity={b == null ? undefined : 0.55 + 0.45 * b} />
          </g>
        );
      })}
    </g>
  );
}

function feuArtifice(x: number, y: number, r: number, couleur: string, cle: string | number) {
  return (
    <g key={cle} stroke={couleur} strokeLinecap="round">
      {Array.from({ length: 18 }, (_, k) => {
        const a = (k / 18) * Math.PI * 2;
        return <line key={k} x1={x + Math.cos(a) * r * 0.25} y1={y + Math.sin(a) * r * 0.25} x2={x + Math.cos(a) * r} y2={y + Math.sin(a) * r} strokeWidth={r / 28} opacity={0.9} />;
      })}
      {Array.from({ length: 18 }, (_, k) => {
        const a = (k / 18) * Math.PI * 2 + 0.17;
        return <circle key={`p${k}`} cx={x + Math.cos(a) * r * 1.12} cy={y + Math.sin(a) * r * 1.12} r={r / 30} fill={couleur} stroke="none" />;
      })}
    </g>
  );
}

/** Feu d'artifice animé : la gerbe s'ouvre puis s'éteint, en boucle (décalage `d` de 0 à 1). */
function feuAnime(z: ZoneLibre, x: number, y: number, r: number, couleur: string, cle: string, d: number) {
  const p = cycle(z, 2.2, d);
  if (p < 0) return feuArtifice(x, y, r, couleur, cle);
  const e = 0.3 + 0.8 * (1 - (1 - p) ** 3);
  return bouge(z, cle, autour(x, y, `scale(${e.toFixed(3)})`), feuArtifice(x, y, r, couleur, cle), p < 0.7 ? 1 : Math.max(0, (1 - p) / 0.3));
}

const confettis = (graine: number, n: number) => (z: ZoneLibre) => {
  const couleurs = ['#ffd34d', '#ff5fa2', '#5fd3ff', '#ffffff', '#f2a93b'];
  const s = echelle(z);
  return pointsLibres(z, n, graine).map((p, k) => (
    <rect key={k} x={p.x} y={p.y} width={(6 + p.r * 8) * s} height={(3 + p.r * 4) * s} fill={couleurs[k % couleurs.length]} transform={`rotate(${p.r * 360} ${p.x} ${p.y})`} opacity={0.9} />
  ));
};

function fleur(x: number, y: number, r: number, couleur: string, cle: string | number) {
  return (
    <g key={cle}>
      {Array.from({ length: 5 }, (_, k) => {
        const a = (k / 5) * 360;
        return <ellipse key={k} cx={x} cy={y - r * 0.55} rx={r * 0.38} ry={r * 0.6} fill={couleur} transform={`rotate(${a} ${x} ${y})`} />;
      })}
      <circle cx={x} cy={y} r={r * 0.32} fill="#ffd34d" />
    </g>
  );
}

function papillon(x: number, y: number, r: number, couleur: string, cle: string | number) {
  return (
    <g key={cle} transform={`translate(${x} ${y}) rotate(-15)`}>
      <ellipse cx={-r * 0.55} cy={-r * 0.3} rx={r * 0.6} ry={r * 0.45} fill={couleur} />
      <ellipse cx={r * 0.55} cy={-r * 0.3} rx={r * 0.6} ry={r * 0.45} fill={couleur} />
      <ellipse cx={-r * 0.4} cy={r * 0.35} rx={r * 0.38} ry={r * 0.3} fill={couleur} opacity={0.85} />
      <ellipse cx={r * 0.4} cy={r * 0.35} rx={r * 0.38} ry={r * 0.3} fill={couleur} opacity={0.85} />
      <rect x={-r * 0.07} y={-r * 0.6} width={r * 0.14} height={r * 1.2} rx={r * 0.07} fill="#2a2a2a" />
    </g>
  );
}

function feuille(x: number, y: number, r: number, couleur: string, angle: number, cle: string | number) {
  return (
    <g key={cle} transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path d={`M0 ${-r} C ${r * 0.9} ${-r * 0.6}, ${r * 0.8} ${r * 0.5}, 0 ${r} C ${-r * 0.8} ${r * 0.5}, ${-r * 0.9} ${-r * 0.6}, 0 ${-r} Z`} fill={couleur} />
      <line x1={0} y1={-r} x2={0} y2={r * 1.25} stroke="#5a2d0c" strokeWidth={r / 10} />
    </g>
  );
}

/** Collines enneigées au bas de l'affiche (sous les jours). */
function collines(z: ZoneLibre, couleurs: [string, string]) {
  const bas = z.H;
  const haut = z.jours.y + z.jours.h + 8;
  if (bas - haut < 20) return null;
  const h = bas - haut;
  return (
    <g>
      <path d={`M0 ${bas} L0 ${haut + h * 0.45} Q ${z.L * 0.25} ${haut} ${z.L * 0.5} ${haut + h * 0.5} T ${z.L} ${haut + h * 0.35} L ${z.L} ${bas} Z`} fill={couleurs[0]} opacity={0.85} />
      <path d={`M0 ${bas} L0 ${haut + h * 0.75} Q ${z.L * 0.35} ${haut + h * 0.35} ${z.L * 0.7} ${haut + h * 0.7} T ${z.L} ${haut + h * 0.6} L ${z.L} ${bas} Z`} fill={couleurs[1]} />
    </g>
  );
}

/**
 * Profil réel du Canigou vu de Perpignan (canigou.ts), sans déformation, dans la bande libre du bas : la crête, puis des pentes qui
 * descendent jusqu'à `base`. `centre` : abscisse du sommet, en part de la largeur.
 */
function creteCanigou(z: ZoneLibre, base: number, hauteur: number, centre = 0.3) {
  const forme = CANIGOU.hauteur / CANIGOU.largeur;
  const w = Math.min(z.L, hauteur / forme);
  const amp = w * forme;
  const x0 = w >= z.L ? 0 : Math.max(0, z.L * centre - w * 0.49);
  const n = HORIZON_CANIGOU.length - 1;
  const pts = HORIZON_CANIGOU.map((v, k) => `${(x0 + (k / n) * w).toFixed(1)} ${(base - (v / 100) * amp).toFixed(1)}`);
  const d = `M${(x0 - w * 0.4).toFixed(1)} ${base} L${pts.join(' L')} L${(x0 + w * 1.4).toFixed(1)} ${base} L${(x0 + w * 1.4).toFixed(1)} ${z.H} L${(x0 - w * 0.4).toFixed(1)} ${z.H} Z`;
  return { d, x0, w, sommet: base - amp, amp };
}

/** La montagne de `creteCanigou` : vrai relief enneigé en haut, fondu vers la couleur du thème en bas. */
function montagneCanigou(id: string, c: ReturnType<typeof creteCanigou>, couleur: string) {
  return (
    <>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={c.sommet} y2={c.sommet + c.amp}>
          <stop offset="0.2" stopColor={couleur} stopOpacity="0" />
          <stop offset="0.52" stopColor={couleur} />
        </linearGradient>
      </defs>
      <path d={c.d} fill={couleur} />
      <image href={CANIGOU.image} x={c.x0} y={c.sommet} width={c.w} height={c.amp} preserveAspectRatio="none" />
      <path d={c.d} fill={`url(#${id})`} />
    </>
  );
}

/** Le Canigou (profil réel, sommet enneigé) et la mer, au bas de l'affiche. */
function canigou(z: ZoneLibre) {
  const bas = z.H;
  const haut = z.jours.y + z.jours.h + 6;
  if (bas - haut < 24) return null;
  const h = bas - haut;
  const c = creteCanigou(z, haut + h * 0.8, h * 0.75);
  return (
    <g>
      {montagneCanigou('canigou-mer', c, '#3d4f6b')}
      <rect x={0} y={haut + h * 0.78} width={z.L} height={h * 0.22} fill="#1d6fa5" opacity={0.9} />
      {[0.84, 0.92].map((f, k) => (
        <polyline key={k} points={Array.from({ length: 24 }, (_, i) => `${(i / 23) * z.L},${haut + h * f + (i % 2 ? -3 : 3)}`).join(' ')} fill="none" stroke="#ffffff" strokeOpacity={0.45} strokeWidth={2} />
      ))}
    </g>
  );
}

/** Le Canigou vu de Perpignan, éclairé et enneigé d'après l'altitude réelle, au fond du paysage (formats en hauteur). */
function silhouetteCanigou(z: ZoneLibre) {
  const { haut, h } = basLibre(z);
  if (!z.catalan || !estVertical(z) || h < 80) return null;
  // Sous le pied de l'affiche (source, logo), qui occupe le haut de la bande libre.
  const y0 = haut + Math.min(h * 0.24, 115);
  const hImage = (CANIGOU.hauteur * z.L) / CANIGOU.largeur;
  return (
    <g>
      <defs>
        <linearGradient id="canigou-pied" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#4e6892" />
          <stop offset="1" stopColor="#1b3560" />
        </linearGradient>
      </defs>
      {y0 + hImage < z.H && <rect x={0} y={y0 + hImage - 2} width={z.L} height={z.H - y0 - hImage + 2} fill="url(#canigou-pied)" />}
      <image href={CANIGOU.image} x={0} y={y0} width={z.L} height={hImage} preserveAspectRatio="none" />
    </g>
  );
}

/** Barque catalane (coque et voile latine). */
function barque(x: number, y: number, t: number) {
  return (
    <g>
      <path d={`M${x - t} ${y} Q ${x} ${y + t * 0.45} ${x + t} ${y} L ${x + t * 0.8} ${y + t * 0.05} Q ${x} ${y + t * 0.32} ${x - t * 0.8} ${y + t * 0.05} Z`} fill="#c8102e" />
      <path d={`M${x - t * 0.95} ${y - t * 0.02} Q ${x} ${y + t * 0.18} ${x + t * 0.95} ${y - t * 0.02}`} fill="none" stroke="#f2c14e" strokeWidth={t * 0.06} />
      <line x1={x - t * 0.1} y1={y} x2={x - t * 0.1} y2={y - t * 1.05} stroke="#5b3a1e" strokeWidth={t * 0.05} />
      <path d={`M${x - t * 0.75} ${y - t * 0.15} L ${x + t * 0.35} ${y - t * 1.2} L ${x - t * 0.1} ${y - t * 0.1} Z`} fill="#fdf6e3" />
    </g>
  );
}

/** Tramontane : traits de vent venant du nord-ouest. */
function tramontane(z: ZoneLibre) {
  const s = echelle(z);
  return pointsLibres(z, 7, 77).map((p, k) => {
    const c = cycle(z, 1.9, k * 0.37);
    return (
      <path
        key={k}
        d={`M ${p.x} ${p.y} q ${40 * s} ${-12 * s} ${80 * s} 0 t ${70 * s} ${4 * s}`}
        fill="none"
        stroke="#ffffff"
        strokeOpacity={c < 0 ? 0.55 : 0.6 * Math.sin(Math.PI * c)}
        strokeWidth={3 * s}
        strokeLinecap="round"
        transform={c < 0 ? undefined : `translate(${((c - 0.5) * 140 * s).toFixed(1)} 0)`}
      />
    );
  });
}

/** Bandes Sang et Or, discrètes, en haut de l'affiche. */
function sangEtOr(z: ZoneLibre) {
  const h = 4 * echelle(z);
  return (
    <g>
      <rect x={0} y={0} width={z.L} height={h * 9} fill="#f2c14e" />
      {[1, 3, 5, 7].map((i) => (
        <rect key={i} x={0} y={i * h} width={z.L} height={h} fill="#c8102e" />
      ))}
    </g>
  );
}


/* ───────────────────────── Outils des thèmes ajoutés ───────────────────────── */

/** Bande libre sous les sept jours. */
const basLibre = (z: ZoneLibre) => {
  const haut = z.jours.y + z.jours.h + 6;
  return { haut, h: z.H - haut };
};
const estVertical = (z: ZoneLibre) => z.H > z.L * 1.2;

/**
 * Emplacement de l'ornement principal : à droite du titre (paysage et carré), à gauche de la bande du bas (stories, où le logo est à droite).
 * `t` : taille de référence de l'ornement.
 */
function emplacement(z: ZoneLibre) {
  if (estVertical(z)) {
    const { haut, h } = basLibre(z);
    return { cx: z.L * 0.2, cy: haut + h * 0.42, t: Math.max(30, Math.min(h * 0.4, 100)) };
  }
  const x0 = z.titre.w;
  const w = z.L - x0;
  const h = z.jours.y;
  return { cx: x0 + w * 0.55, cy: h * 0.5, t: Math.max(24, Math.min(w * 0.3, h * 0.4)) };
}

function hexRvb(c: string): [number, number, number] {
  let h = c.replace('#', '');
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** Mélange de deux couleurs « #rrggbb » (`f` : part de la première). */
function melange(a: string, b: string, f: number) {
  const A = hexRvb(a);
  const B = hexRvb(b);
  return `#${A.map((v, i) => Math.round(v * f + B[i] * (1 - f)).toString(16).padStart(2, '0')).join('')}`;
}
const luminance = (c: string) => {
  const [r, g, b] = hexRvb(c);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};

/** Fond, couleur unie et surlignage d'un thème aux couleurs d'un club : la couleur la plus « franche » fait le fond, la plus claire le surlignage. */
function fondClub(c: CouleursClub) {
  const base = c.filter((x) => luminance(x) >= 0.12 && luminance(x) <= 0.65).sort((x, y) => luminance(x) - luminance(y))[0] ?? '#0b2a5b';
  const clair = [...c].sort((x, y) => luminance(y) - luminance(x))[0];
  return {
    fond: `linear-gradient(170deg, #040a14 0%, ${melange(base, '#040a14', 0.4)} 38%, ${melange(base, '#040a14', 0.85)} 78%, ${melange(base, '#ffffff', 0.8)} 100%)`,
    uni: melange(base, '#040a14', 0.4),
    accent: luminance(clair) > 0.35 ? clair : '#ffd34d',
  };
}

/** Drapeau qui flotte (hampe à gauche) : bandes horizontales ou verticales, plis en lumière et en ombre. */
function drapeau(x: number, y: number, w: number, h: number, bandes: string[], cle: string, sens: 'horizontal' | 'vertical' = 'horizontal', t?: number) {
  const N = 28;
  // Vidéo : l'onde court le long du drapeau, de la hampe vers le bout.
  const onde = (f: number) => Math.sin(f * Math.PI * 2.1 - (t ?? 0) * 5) * h * (t == null ? 0.09 : 0.11) * f;
  const ligne = (yy: number, f0 = 0, f1 = 1) =>
    Array.from({ length: N + 1 }, (_, i) => {
      const f = f0 + ((f1 - f0) * i) / N;
      return `${(x + w * f).toFixed(1)} ${(yy + onde(f)).toFixed(1)}`;
    });
  const morceau = (y0: number, y1: number, f0: number, f1: number) => `M${ligne(y0, f0, f1).join(' L')} L${ligne(y1, f0, f1).reverse().join(' L')} Z`;
  const n = bandes.length;
  return (
    <g key={cle}>
      <defs>
        <linearGradient id={`pli-${cle}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.18" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="0.38" stopColor="#000000" stopOpacity="0.18" />
          <stop offset="0.6" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="0.8" stopColor="#000000" stopOpacity="0.2" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.05" />
        </linearGradient>
      </defs>
      <line x1={x} y1={y - h * 0.14} x2={x} y2={y + h * 1.9} stroke="#e4dfd2" strokeWidth={Math.max(2, h * 0.05)} strokeLinecap="round" />
      <circle cx={x} cy={y - h * 0.16} r={Math.max(2, h * 0.06)} fill="#e8c35a" />
      {bandes.map((c, k) => (
        <path key={k} d={sens === 'horizontal' ? morceau(y + (h * k) / n, y + (h * (k + 1)) / n, 0, 1) : morceau(y, y + h, k / n, (k + 1) / n)} fill={c} />
      ))}
      <path d={morceau(y, y + h, 0, 1)} fill={`url(#pli-${cle})`} />
    </g>
  );
}
const SENYERA = ['#f2c14e', '#c8102e', '#f2c14e', '#c8102e', '#f2c14e', '#c8102e', '#f2c14e', '#c8102e', '#f2c14e'];
const TRICOLORE = ['#0055a4', '#ffffff', '#ef4135'];

/** Ballon de football (pentagones noirs, ombre au sol). */
function ballonFoot(x: number, y: number, r: number, cle: string) {
  const penta = (cx: number, cy: number, rr: number, a0: number) =>
    Array.from({ length: 5 }, (_, k) => {
      const a = a0 + (k * 2 * Math.PI) / 5;
      return `${cx + Math.cos(a) * rr},${cy + Math.sin(a) * rr}`;
    }).join(' ');
  return (
    <g key={cle}>
      <defs>
        <clipPath id={`clip-${cle}`}>
          <circle cx={x} cy={y} r={r} />
        </clipPath>
      </defs>
      <ellipse cx={x + r * 0.15} cy={y + r * 1.08} rx={r * 0.8} ry={r * 0.15} fill="#000" opacity={0.25} />
      <circle cx={x} cy={y} r={r} fill="#ffffff" />
      <g clipPath={`url(#clip-${cle})`} fill="#1b1b1b">
        <polygon points={penta(x, y, r * 0.36, -Math.PI / 2)} />
        {Array.from({ length: 5 }, (_, k) => {
          const a = -Math.PI / 2 + Math.PI / 5 + (k * 2 * Math.PI) / 5;
          return <polygon key={k} points={penta(x + Math.cos(a) * r * 0.98, y + Math.sin(a) * r * 0.98, r * 0.3, a + Math.PI / 5)} />;
        })}
        {Array.from({ length: 5 }, (_, k) => {
          const a = -Math.PI / 2 + (k * 2 * Math.PI) / 5;
          return <line key={`l${k}`} x1={x + Math.cos(a) * r * 0.36} y1={y + Math.sin(a) * r * 0.36} x2={x + Math.cos(a) * r * 0.78} y2={y + Math.sin(a) * r * 0.78} stroke="#1b1b1b" strokeWidth={r * 0.05} />;
        })}
      </g>
      <circle cx={x} cy={y} r={r} fill="url(#reflet-boule)" />
      <circle cx={x} cy={y} r={r} fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth={r * 0.05} />
    </g>
  );
}

/** Ballon de rugby, avec deux bandes aux couleurs du club. */
function ballonRugby(x: number, y: number, r: number, angle: number, club: CouleursClub, cle: string) {
  return (
    <g key={cle} transform={`translate(${x} ${y}) rotate(${angle})`}>
      <defs>
        <clipPath id={`clip-${cle}`}>
          <ellipse cx={0} cy={0} rx={r} ry={r * 0.6} />
        </clipPath>
      </defs>
      <ellipse cx={0} cy={0} rx={r} ry={r * 0.6} fill="#f4f1ea" />
      <g clipPath={`url(#clip-${cle})`}>
        {[-1, 1].map((sg) => (
          <g key={sg}>
            <rect x={sg * r * 0.55 - r * 0.07} y={-r} width={r * 0.14} height={r * 2} fill={club[0]} />
            <rect x={sg * r * 0.55 + (sg > 0 ? r * 0.07 : -r * 0.12)} y={-r} width={r * 0.05} height={r * 2} fill={luminance(club[1]) > 0.9 ? '#1b1b1b' : club[1]} />
          </g>
        ))}
      </g>
      <path d={`M${-r} 0 Q 0 ${-r * 0.62} ${r} 0`} fill="none" stroke="#b7aa92" strokeWidth={r * 0.025} />
      <path d={`M${-r} 0 Q 0 ${r * 0.62} ${r} 0`} fill="none" stroke="#b7aa92" strokeWidth={r * 0.025} />
      <line x1={-r * 0.28} y1={-r * 0.27} x2={r * 0.28} y2={-r * 0.27} stroke="#6b5a44" strokeWidth={r * 0.03} />
      {Array.from({ length: 6 }, (_, k) => (
        <line key={k} x1={-r * 0.22 + k * r * 0.088} y1={-r * 0.33} x2={-r * 0.22 + k * r * 0.088} y2={-r * 0.21} stroke="#6b5a44" strokeWidth={r * 0.03} strokeLinecap="round" />
      ))}
      <ellipse cx={0} cy={0} rx={r} ry={r * 0.6} fill="url(#reflet-boule)" />
      <ellipse cx={0} cy={0} rx={r} ry={r * 0.6} fill="none" stroke="#9c8f78" strokeWidth={r * 0.03} />
    </g>
  );
}

/** Poteaux de rugby en H, protections aux couleurs du club ; `base` : le sol. */
function poteaux(x: number, base: number, h: number, club: CouleursClub, cle: string) {
  const w = h * 0.5;
  const e = Math.max(2, h * 0.03);
  const barre = base - h * 0.32;
  return (
    <g key={cle}>
      {[-1, 1].map((sg) => (
        <g key={sg}>
          <rect x={x + (sg * w) / 2 - e / 2} y={base - h} width={e} height={h} fill="#ffffff" />
          <rect x={x + (sg * w) / 2 - e * 1.8} y={base - h * 0.2} width={e * 3.6} height={h * 0.2} rx={e * 0.8} fill={club[0]} />
          <rect x={x + (sg * w) / 2 - e * 1.8} y={base - h * 0.13} width={e * 3.6} height={h * 0.04} fill={club[1]} />
        </g>
      ))}
      <rect x={x - w / 2} y={barre - e / 2} width={w} height={e} fill="#ffffff" />
    </g>
  );
}

/** Projecteur de stade : rampe de lampes sur un mât, faisceau vers le bas et vers la gauche. */
function projecteur(x: number, y: number, t: number, cle: string) {
  return (
    <g key={cle}>
      <defs>
        <linearGradient id={`faisceau-${cle}`} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffbe0" stopOpacity="0.5" />
          <stop offset="1" stopColor="#fffbe0" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`${x - t * 0.35},${y + t * 0.2} ${x + t * 0.35},${y + t * 0.2} ${x - t * 1.2},${y + t * 3.2} ${x - t * 3.4},${y + t * 2.4}`} fill={`url(#faisceau-${cle})`} />
      <rect x={x - t * 0.04} y={y + t * 0.3} width={t * 0.08} height={t * 3} fill="#5b6574" />
      <rect x={x - t * 0.4} y={y - t * 0.2} width={t * 0.8} height={t * 0.5} rx={t * 0.05} fill="#1b2230" stroke="#8a94a6" strokeWidth={t * 0.02} />
      {Array.from({ length: 8 }, (_, k) => {
        const cx = x - t * 0.3 + (k % 4) * t * 0.2;
        const cy = y - t * 0.08 + Math.floor(k / 4) * t * 0.24;
        return (
          <g key={k}>
            <circle cx={cx} cy={cy} r={t * 0.14} fill="#fffbe0" opacity={0.3} />
            <circle cx={cx} cy={cy} r={t * 0.075} fill="#fffef5" />
          </g>
        );
      })}
    </g>
  );
}

/** Pelouse rayée et lignes blanches dans la bande du bas. */
function pelouse(z: ZoneLibre) {
  const { haut, h } = basLibre(z);
  if (h < 16) return null;
  const s = echelle(z);
  const n = 14;
  const ligne = haut + Math.min(h * 0.18, 16 * s);
  const R = Math.min(h * 0.75, 110 * s);
  return (
    <g>
      {Array.from({ length: n }, (_, k) => (
        <rect key={k} x={(k * z.L) / n} y={haut} width={z.L / n + 1} height={h} fill={k % 2 ? '#2f8f3a' : '#3aa647'} />
      ))}
      <g stroke="#ffffff" strokeOpacity={0.85} strokeWidth={Math.max(2, 3 * s)} fill="none">
        <line x1={0} y1={ligne} x2={z.L} y2={ligne} />
        <line x1={z.L / 2} y1={ligne} x2={z.L / 2} y2={z.H} />
        <circle cx={z.L / 2} cy={ligne + R} r={R} />
      </g>
    </g>
  );
}

/** Place d'un ballon posé sur la pelouse (bande du bas) ; à défaut, à gauche de l'ornement du haut. */
function surLaPelouse(z: ZoneLibre) {
  const { haut, h } = basLibre(z);
  const s = echelle(z);
  if (h >= 34) {
    const r = Math.min(h * 0.32, 46 * s);
    return { x: z.L * 0.27, y: z.H - r * 1.35, r };
  }
  const e = emplacement(z);
  return { x: e.cx - e.t * 1.7, y: e.cy + e.t * 0.15, r: e.t * 0.45 };
}

/** Écharpe de supporter aux couleurs du club, en travers du coin haut droit (en bas sur les stories). */
function echarpe(z: ZoneLibre) {
  const s = echelle(z);
  const [a, b] = z.club;
  const long = 560 * s;
  const large = 54 * s;
  const n = 12;
  const x0 = estVertical(z) ? z.L * 0.5 : z.L - 300 * s;
  const y0 = estVertical(z) ? z.H - 120 * s : 60 * s;
  return (
    <g transform={`translate(${x0} ${y0}) rotate(${(-16 + 4 * sinus(z, 1.8)).toFixed(2)})`}>
      {Array.from({ length: n }, (_, k) => (
        <rect key={k} x={(k * long) / n} y={sinus(z, 1.1, -k * 0.6) * large * 0.12} width={long / n + 0.5} height={large} fill={k % 2 ? b : a} />
      ))}
      <rect x={0} y={large * 0.12} width={long} height={large * 0.08} fill="#ffffff" opacity={0.35} />
      <rect x={0} y={large * 0.8} width={long} height={large * 0.08} fill="#ffffff" opacity={0.35} />
      {Array.from({ length: 9 }, (_, k) => (
        <g key={k} stroke={k % 2 ? b : a} strokeWidth={3 * s} strokeLinecap="round">
          <line x1={-2} y1={(k * large) / 8} x2={-18 * s} y2={(k * large) / 8} />
          <line x1={long + 2} y1={(k * large) / 8} x2={long + 18 * s} y2={(k * large) / 8} />
        </g>
      ))}
      <rect x={0} y={0} width={long} height={large} fill="none" stroke="#000" strokeOpacity={0.25} strokeWidth={2 * s} />
    </g>
  );
}

function coeurSvg(x: number, y: number, r: number, couleur: string, cle: string | number, opacite = 0.9) {
  return (
    <path
      key={cle}
      d={`M${x} ${y + r * 0.9} C ${x - r * 1.3} ${y + r * 0.1}, ${x - r * 0.9} ${y - r * 0.9}, ${x} ${y - r * 0.3} C ${x + r * 0.9} ${y - r * 0.9}, ${x + r * 1.3} ${y + r * 0.1}, ${x} ${y + r * 0.9} Z`}
      fill={couleur}
      opacity={opacite}
    />
  );
}

/** Œuf de Pâques décoré (zigzag, bande, pois). */
function oeuf(x: number, y: number, r: number, c: [string, string, string], cle: string) {
  const zig = Array.from({ length: 9 }, (_, k) => `${x - r * 0.8 + k * r * 0.2},${y - r * 0.15 + (k % 2 ? -r * 0.14 : r * 0.14)}`).join(' ');
  return (
    <g key={cle}>
      <defs>
        <clipPath id={`clip-${cle}`}>
          <ellipse cx={x} cy={y} rx={r * 0.75} ry={r} />
        </clipPath>
      </defs>
      <ellipse cx={x} cy={y} rx={r * 0.75} ry={r} fill={c[0]} />
      <g clipPath={`url(#clip-${cle})`}>
        <polyline points={zig} fill="none" stroke={c[1]} strokeWidth={r * 0.14} strokeLinejoin="round" />
        <rect x={x - r} y={y + r * 0.28} width={r * 2} height={r * 0.16} fill={c[2]} />
        {[-0.35, 0, 0.35].map((d, k) => (
          <circle key={k} cx={x + d * r} cy={y - r * 0.58} r={r * 0.08} fill={c[1]} />
        ))}
        {[-0.45, -0.15, 0.15, 0.45].map((d, k) => (
          <circle key={`b${k}`} cx={x + d * r} cy={y + r * 0.68} r={r * 0.06} fill={c[2]} />
        ))}
      </g>
      <ellipse cx={x} cy={y} rx={r * 0.75} ry={r} fill="url(#reflet-boule)" />
    </g>
  );
}

/** Herbe au bas de l'affiche. */
function herbe(z: ZoneLibre, couleurs: [string, string] = ['#2f7d32', '#43a047']) {
  const { h } = basLibre(z);
  if (h < 12) return null;
  const s = echelle(z);
  const n = Math.round(z.L / (9 * s));
  const r = hasard(55);
  return (
    <g>
      <rect x={0} y={z.H - Math.min(h, 14 * s)} width={z.L} height={Math.min(h, 14 * s)} fill={couleurs[0]} />
      {Array.from({ length: n }, (_, k) => {
        const x = (k / n) * z.L;
        const hh = Math.min(h, (18 + r() * 26) * s);
        return <path key={k} d={`M${x} ${z.H} Q ${x + 3 * s} ${z.H - hh * 0.6} ${x + (r() - 0.3) * 10 * s} ${z.H - hh} Q ${x + 6 * s} ${z.H - hh * 0.5} ${x + 7 * s} ${z.H} Z`} fill={k % 3 ? couleurs[1] : couleurs[0]} />;
      })}
    </g>
  );
}

/** Citrouille sculptée ; `y` : le sol. */
function citrouille(x: number, y: number, r: number, cle: string) {
  const cy = y - r * 0.8;
  const cotes: [number, number, string][] = [
    [-0.48, 0.52, '#d9621a'],
    [0.48, 0.52, '#d9621a'],
    [-0.24, 0.56, '#ea7a22'],
    [0.24, 0.56, '#ea7a22'],
    [0, 0.5, '#f28c2a'],
  ];
  return (
    <g key={cle}>
      <ellipse cx={x} cy={cy} rx={r * 1.25} ry={r * 0.9} fill="#ffb347" opacity={0.18} />
      <path d={`M${x - r * 0.06} ${cy - r * 0.72} Q ${x - r * 0.1} ${cy - r * 1.05} ${x + r * 0.12} ${cy - r * 1.12}`} stroke="#3f6b25" strokeWidth={r * 0.14} fill="none" strokeLinecap="round" />
      {cotes.map(([d, rx, c], k) => (
        <ellipse key={k} cx={x + d * r} cy={cy} rx={r * rx} ry={r * 0.8} fill={c} stroke="#a8460f" strokeWidth={r * 0.03} />
      ))}
      <g fill="#ffd34d">
        <path d={`M${x - r * 0.42} ${cy - r * 0.08} l${r * 0.17} ${-r * 0.26} l${r * 0.17} ${r * 0.26} Z`} />
        <path d={`M${x + r * 0.08} ${cy - r * 0.08} l${r * 0.17} ${-r * 0.26} l${r * 0.17} ${r * 0.26} Z`} />
        <path d={`M${x - r * 0.46} ${cy + r * 0.2} L${x - r * 0.28} ${cy + r * 0.36} L${x - r * 0.12} ${cy + r * 0.24} L${x + r * 0.04} ${cy + r * 0.38} L${x + r * 0.2} ${cy + r * 0.24} L${x + r * 0.46} ${cy + r * 0.2} Q ${x} ${cy + r * 0.66} ${x - r * 0.46} ${cy + r * 0.2} Z`} />
      </g>
    </g>
  );
}

function chauveSouris(x: number, y: number, r: number, cle: string | number) {
  const aile = `M0 0 C ${-r * 0.25} ${-r * 0.35}, ${-r * 0.6} ${-r * 0.4}, ${-r} ${-r * 0.15} C ${-r * 0.85} ${-r * 0.05}, ${-r * 0.8} ${r * 0.1}, ${-r * 0.75} ${r * 0.2} C ${-r * 0.6} ${r * 0.05}, ${-r * 0.45} ${r * 0.05}, ${-r * 0.38} ${r * 0.22} C ${-r * 0.28} ${r * 0.08}, ${-r * 0.15} ${r * 0.08}, 0 ${r * 0.25} Z`;
  return (
    <g key={cle} transform={`translate(${x} ${y})`} fill="#120a1c">
      <path d={aile} />
      <path d={aile} transform="scale(-1 1)" />
      <ellipse cx={0} cy={r * 0.05} rx={r * 0.13} ry={r * 0.22} />
      <path d={`M${-r * 0.11} ${-r * 0.1} L${-r * 0.08} ${-r * 0.3} L${-r * 0.02} ${-r * 0.14} Z M${r * 0.11} ${-r * 0.1} L${r * 0.08} ${-r * 0.3} L${r * 0.02} ${-r * 0.14} Z`} />
    </g>
  );
}

/** Lune : pleine (avec cratères) ou en croissant, dans un halo. */
function lune(x: number, y: number, r: number, cle: string, croissant = false) {
  return (
    <g key={cle}>
      <defs>
        <radialGradient id={`halo-${cle}`}>
          <stop offset="0.45" stopColor="#fff3c4" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fff3c4" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y} r={r * 2} fill={`url(#halo-${cle})`} />
      {croissant ? (
        <path d={`M${x} ${y - r} A ${r} ${r} 0 1 0 ${x} ${y + r} A ${r * 0.78} ${r} 0 1 1 ${x} ${y - r} Z`} fill="#fff3c4" transform={`rotate(-20 ${x} ${y})`} />
      ) : (
        <>
          <circle cx={x} cy={y} r={r} fill="#fff3c4" />
          <circle cx={x - r * 0.3} cy={y - r * 0.2} r={r * 0.18} fill="#e8d9a0" opacity={0.7} />
          <circle cx={x + r * 0.28} cy={y + r * 0.25} r={r * 0.24} fill="#e8d9a0" opacity={0.6} />
          <circle cx={x + r * 0.1} cy={y - r * 0.45} r={r * 0.1} fill="#e8d9a0" opacity={0.7} />
        </>
      )}
    </g>
  );
}

/** Toile d'araignée accrochée au coin haut droit. */
function toile(z: ZoneLibre) {
  const s = echelle(z);
  const R = 190 * s;
  const cx = z.L;
  const cy = 0;
  const rayons = Array.from({ length: 7 }, (_, k) => Math.PI / 2 + (k / 6) * (Math.PI / 2));
  return (
    <g stroke="#ffffff" strokeOpacity={0.55} strokeWidth={Math.max(1, 1.6 * s)} fill="none">
      {rayons.map((a, k) => (
        <line key={k} x1={cx} y1={cy} x2={cx + Math.cos(a) * R} y2={cy + Math.sin(a) * R} />
      ))}
      {[0.3, 0.5, 0.7, 0.9].map((f, j) => (
        <path
          key={`a${j}`}
          d={rayons
            .map((a, k) => {
              const px = cx + Math.cos(a) * R * f;
              const py = cy + Math.sin(a) * R * f;
              if (!k) return `M${px} ${py}`;
              const am = (a + rayons[k - 1]) / 2;
              return `Q ${cx + Math.cos(am) * R * f * 0.86} ${cy + Math.sin(am) * R * f * 0.86} ${px} ${py}`;
            })
            .join(' ')}
        />
      ))}
      <line x1={cx - R * 0.42} y1={cy + R * 0.42} x2={cx - R * 0.42} y2={cy + R * 0.95} />
      <circle cx={cx - R * 0.42} cy={cy + R * 1} r={7 * s} fill="#120a1c" stroke="none" />
    </g>
  );
}

/** Éclair : zigzag jaune avec un halo. */
function eclairSvg(x: number, y: number, h: number, cle: string) {
  const w = h * 0.45;
  const pts = [
    [0.55, 0], [0.1, 0.52], [0.42, 0.52], [0.18, 1], [0.92, 0.38], [0.56, 0.38], [0.85, 0],
  ].map(([px, py]) => `${x - w / 2 + px * w},${y + py * h}`).join(' ');
  return (
    <g key={cle}>
      <polygon points={pts} fill="none" stroke="#ffe14d" strokeOpacity={0.3} strokeWidth={h * 0.08} strokeLinejoin="round" />
      <polygon points={pts} fill="#ffe14d" stroke="#fff6b0" strokeWidth={h * 0.015} strokeLinejoin="round" />
    </g>
  );
}

/** Nuage (sombre ou clair) ; `x`, `y` : centre de sa base, `w` : largeur. */
function nuage(x: number, y: number, w: number, couleur: string, clair: string, cle: string) {
  const bulles: [number, number, number][] = [[-0.3, -0.05, 0.2], [-0.1, -0.2, 0.28], [0.17, -0.14, 0.24], [0.36, -0.03, 0.16]];
  return (
    <g key={cle}>
      {bulles.map(([dx, dy, r], k) => (
        <circle key={k} cx={x + dx * w} cy={y + dy * w} r={r * w} fill={couleur} />
      ))}
      <rect x={x - w * 0.46} y={y - w * 0.08} width={w * 0.92} height={w * 0.16} rx={w * 0.08} fill={couleur} />
      {bulles.slice(0, 3).map(([dx, dy, r], k) => (
        <circle key={`c${k}`} cx={x + dx * w - r * w * 0.2} cy={y + dy * w - r * w * 0.25} r={r * w * 0.55} fill={clair} opacity={0.45} />
      ))}
    </g>
  );
}

/** Grand soleil avec halo. */
function soleilHalo(x: number, y: number, r: number, cle: string, rayons = true, t?: number) {
  return (
    <g key={cle}>
      <defs>
        <radialGradient id={`halo-${cle}`}>
          <stop offset="0.3" stopColor="#fff2a8" stopOpacity="0.9" />
          <stop offset="0.6" stopColor="#ffb52e" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ff7b2e" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y} r={r * 2.4 * (t == null ? 1 : 1 + 0.07 * Math.sin(t * 2.2))} fill={`url(#halo-${cle})`} />
      {rayons && (
        <g transform={t == null ? undefined : rotation(t * 10, x, y)}>
          {Array.from({ length: 16 }, (_, k) => {
            const a = (k / 16) * Math.PI * 2;
            const l = k % 2 ? 1.45 : 1.75;
            return <line key={k} x1={x + Math.cos(a) * r * 1.2} y1={y + Math.sin(a) * r * 1.2} x2={x + Math.cos(a) * r * l} y2={y + Math.sin(a) * r * l} stroke="#ffd34d" strokeWidth={r * 0.12} strokeLinecap="round" />;
          })}
        </g>
      )}
      <circle cx={x} cy={y} r={r} fill="#ffcf3a" />
      <circle cx={x - r * 0.25} cy={y - r * 0.25} r={r * 0.55} fill="#fff3b0" opacity={0.45} />
    </g>
  );
}

/** Ondes de chaleur (traits ondulés). */
function ondesChaleur(z: ZoneLibre) {
  const s = echelle(z);
  return pointsLibres(z, 8, 91).map((p, k) => {
    const l = 120 * s;
    const d = Array.from({ length: 13 }, (_, i) => `${i ? 'L' : 'M'}${p.x + (i / 12) * l} ${p.y + Math.sin((i / 12) * Math.PI * 3 - (z.t ?? 0) * 3.5) * 7 * s}`).join(' ');
    return <path key={k} d={d} fill="none" stroke="#fff3d6" strokeOpacity={0.45} strokeWidth={4 * s} strokeLinecap="round" />;
  });
}

function thermometre(x: number, y: number, h: number, cle: string) {
  const w = h * 0.16;
  return (
    <g key={cle}>
      <rect x={x - w / 2} y={y} width={w} height={h * 0.8} rx={w / 2} fill="#ffffff" stroke="#c9d3de" strokeWidth={h * 0.02} />
      <circle cx={x} cy={y + h * 0.86} r={w * 0.85} fill="#e0242b" stroke="#ffffff" strokeWidth={h * 0.02} />
      <rect x={x - w * 0.2} y={y + h * 0.12} width={w * 0.4} height={h * 0.74} rx={w * 0.2} fill="#e0242b" />
      {Array.from({ length: 5 }, (_, k) => (
        <line key={k} x1={x + w * 0.55} y1={y + h * (0.15 + k * 0.13)} x2={x + w * 0.95} y2={y + h * (0.15 + k * 0.13)} stroke="#ffffff" strokeWidth={h * 0.015} />
      ))}
    </g>
  );
}

/** Chaîne de montagnes (sommets enneigés) dans la bande du bas, en deux plans. */
function montagnes(z: ZoneLibre, couleurs: [string, string] = ['#9dbbdc', '#3f6188']) {
  const { haut, h } = basLibre(z);
  if (h < 18) return null;
  const plan = (pics: [number, number][], fill: string, k: number) => {
    const pts = pics.map(([fx, fy]) => [fx * z.L, haut + fy * h] as const);
    const calottes = pts.map((p, i) => {
      const g = pts[i - 1];
      const d = pts[i + 1];
      if (!g || !d || p[1] > g[1] || p[1] > d[1]) return null;
      // Neige sur le tiers haut des deux pentes, bord inférieur en dents de scie.
      const a = [p[0] + (g[0] - p[0]) * 0.3, p[1] + (g[1] - p[1]) * 0.3];
      const b = [p[0] + (d[0] - p[0]) * 0.3, p[1] + (d[1] - p[1]) * 0.3];
      const bas = Math.min(a[1], b[1]);
      return <path key={i} d={`M${a[0]} ${a[1]} L${p[0]} ${p[1]} L${b[0]} ${b[1]} L${(p[0] + b[0]) / 2} ${bas - (bas - p[1]) * 0.15} L${p[0]} ${bas + (bas - p[1]) * 0.05} L${(p[0] + a[0]) / 2} ${bas - (bas - p[1]) * 0.2} Z`} fill="#ffffff" />;
    });
    return (
      <g key={k}>
        <path d={`M0 ${z.H} L${pts.map((p) => p.join(' ')).join(' L')} L${z.L} ${z.H} Z`} fill={fill} />
        {calottes}
      </g>
    );
  };
  return (
    <g>
      {plan([[0, 0.55], [0.12, 0.12], [0.24, 0.45], [0.36, 0.02], [0.5, 0.42], [0.63, 0.1], [0.78, 0.48], [0.9, 0.06], [1, 0.4]], couleurs[0], 0)}
      {plan([[0, 0.72], [0.18, 0.32], [0.31, 0.62], [0.46, 0.26], [0.6, 0.66], [0.75, 0.28], [0.88, 0.58], [1, 0.42]], couleurs[1], 1)}
    </g>
  );
}

/** Vagues de la Méditerranée dans la bande du bas, avec l'écume. */
function vagues(z: ZoneLibre) {
  const { haut, h } = basLibre(z);
  if (h < 14) return null;
  const s = echelle(z);
  const couche = (f: number, a: number, lambda: number, phase: number, fill: string, k: number) => {
    const y0 = haut + h * f;
    const N = 60;
    const pts = Array.from({ length: N + 1 }, (_, i) => {
      const x = (i / N) * z.L;
      return `${x.toFixed(1)} ${(y0 + Math.sin((x / lambda) * Math.PI * 2 + phase - (z.t ?? 0) * (k === 1 ? -1.4 : 1.8 + k * 0.4)) * a).toFixed(1)}`;
    });
    return (
      <g key={k}>
        <path d={`M0 ${z.H} L${pts.join(' L')} L${z.L} ${z.H} Z`} fill={fill} />
        <path d={`M${pts.join(' L')}`} fill="none" stroke="#ffffff" strokeOpacity={0.55} strokeWidth={Math.max(1.5, 2.5 * s)} />
      </g>
    );
  };
  return (
    <g>
      {couche(0.15, 6 * s, 160 * s, 0, '#1b8fc4', 0)}
      {couche(0.45, 5 * s, 120 * s, 1.3, '#1576aa', 1)}
      {couche(0.75, 4 * s, 90 * s, 2.4, '#0f5e8c', 2)}
    </g>
  );
}

/** Voilier ; `y` : ligne de flottaison. */
function voilier(x: number, y: number, t: number, cle: string, foc = '#e94b3c') {
  return (
    <g key={cle}>
      <path d={`M${x - t * 0.55} ${y - t * 0.08} L${x + t * 0.6} ${y - t * 0.08} Q ${x + t * 0.45} ${y + t * 0.12} ${x + t * 0.3} ${y + t * 0.12} L${x - t * 0.4} ${y + t * 0.12} Z`} fill="#ffffff" stroke="#24456b" strokeWidth={t * 0.02} />
      <line x1={x} y1={y - t * 0.08} x2={x} y2={y - t * 1.2} stroke="#5b3a1e" strokeWidth={t * 0.035} />
      <path d={`M${x + t * 0.03} ${y - t * 1.15} L${x + t * 0.03} ${y - t * 0.15} L${x + t * 0.55} ${y - t * 0.15} Z`} fill="#fdf6e3" />
      <path d={`M${x - t * 0.03} ${y - t * 1.05} L${x - t * 0.03} ${y - t * 0.15} L${x - t * 0.45} ${y - t * 0.15} Z`} fill={foc} />
    </g>
  );
}

function mouette(x: number, y: number, r: number, cle: string | number) {
  return <path key={cle} d={`M${x - r} ${y} Q ${x - r * 0.5} ${y - r * 0.55} ${x} ${y} Q ${x + r * 0.5} ${y - r * 0.55} ${x + r} ${y}`} fill="none" stroke="#ffffff" strokeWidth={Math.max(1.5, r * 0.14)} strokeLinecap="round" strokeLinejoin="round" />;
}

/** Grappe de raisin ; `y` : haut de la grappe (la queue). */
function grappe(x: number, y: number, r: number, cle: string, couleur = '#5b2a6e') {
  const rangs = [4, 3, 3, 2, 1];
  const g = r * 0.2;
  return (
    <g key={cle}>
      <path d={`M${x} ${y + r * 0.2} Q ${x + r * 0.05} ${y - r * 0.05} ${x + r * 0.2} ${y - r * 0.15}`} stroke="#6b4a2a" strokeWidth={r * 0.06} fill="none" strokeLinecap="round" />
      <path d={`M${x + r * 0.1} ${y} q ${r * 0.3} ${-r * 0.1} ${r * 0.25} ${r * 0.12} q ${-r * 0.05} ${r * 0.1} ${-r * 0.12} 0`} stroke="#5e8c2c" strokeWidth={r * 0.03} fill="none" />
      {rangs.flatMap((n, i) =>
        Array.from({ length: n }, (_, k) => {
          const cx = x + (k - (n - 1) / 2) * g * 1.9;
          const cy = y + r * 0.35 + i * g * 1.65;
          return (
            <g key={`${i}-${k}`}>
              <circle cx={cx} cy={cy} r={g} fill={couleur} stroke="#2e1238" strokeWidth={g * 0.08} />
              <circle cx={cx - g * 0.35} cy={cy - g * 0.35} r={g * 0.28} fill="#ffffff" opacity={0.35} />
            </g>
          );
        })
      )}
    </g>
  );
}

/** Feuille de vigne (cinq lobes, queue en bas) avec ses nervures. */
function feuilleVigne(x: number, y: number, r: number, angle: number, couleur: string, cle: string | number) {
  // Lobes autour du centre, dans le sens des aiguilles d'une montre ; la queue (90°) est entre le dernier et le premier.
  const lobes = [160, 215, 270, 325, 20].map((a) => (a * Math.PI) / 180);
  const pt = (a: number, rr: number) => `${(Math.cos(a) * rr).toFixed(2)} ${(Math.sin(a) * rr).toFixed(2)}`;
  let d = `M${pt(lobes[0], r)}`;
  for (let k = 0; k < lobes.length; k++) {
    const a = lobes[k];
    const b = k + 1 < lobes.length ? lobes[k + 1] : lobes[0] + Math.PI * 2;
    const creux = (a + b) / 2;
    const profond = k === lobes.length - 1 ? 0.2 : 0.52;
    d += ` Q ${pt(a + (creux - a) * 0.55, r * 0.92)} ${pt(creux, r * profond)} Q ${pt(b - (b - creux) * 0.55, r * 0.92)} ${pt(b, r)}`;
  }
  d += ' Z';
  return (
    <g key={cle} transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path d={d} fill={couleur} stroke="rgba(0,0,0,0.25)" strokeWidth={r * 0.03} />
      {lobes.map((a, k) => (
        <line key={k} x1={0} y1={0} x2={Math.cos(a) * r * 0.85} y2={Math.sin(a) * r * 0.85} stroke="rgba(255,255,255,0.35)" strokeWidth={r * 0.03} />
      ))}
      <line x1={0} y1={0} x2={0} y2={r * 0.55} stroke="#6b4a2a" strokeWidth={r * 0.06} />
    </g>
  );
}

/** Feu de joie (bûches, flammes, lueur) ; `y` : le sol. */
function feuDeJoie(x: number, y: number, t: number, cle: string, temps?: number) {
  const flamme = (cx: number, w: number, h0: number, c: string, k: string, pente0 = 0) => {
    // Vidéo : chaque flamme grandit, rapetisse et penche à son rythme.
    const v = temps == null ? 0 : Math.sin(temps * 9 + k.charCodeAt(0) * 1.3);
    const h = h0 * (1 + 0.1 * v);
    const pente = pente0 + (temps == null ? 0 : Math.sin(temps * 5 + k.charCodeAt(0)) * t * 0.06);
    return <path key={k} d={`M${cx - w / 2} ${y - t * 0.12} Q ${cx - w * 0.65} ${y - h * 0.45} ${cx + pente} ${y - h} Q ${cx + w * 0.65} ${y - h * 0.45} ${cx + w / 2} ${y - t * 0.12} Z`} fill={c} />;
  };
  return (
    <g key={cle}>
      <defs>
        <radialGradient id={`lueur-${cle}`}>
          <stop offset="0" stopColor="#ffb347" stopOpacity="0.6" />
          <stop offset="1" stopColor="#ff7b2e" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y - t * 0.5} r={t * 1.5} fill={`url(#lueur-${cle})`} opacity={temps == null ? undefined : 0.8 + 0.2 * Math.sin(temps * 7)} />
      <rect x={x - t * 0.6} y={y - t * 0.16} width={t * 1.2} height={t * 0.14} rx={t * 0.06} fill="#5b3a1e" transform={`rotate(-12 ${x} ${y})`} />
      <rect x={x - t * 0.6} y={y - t * 0.16} width={t * 1.2} height={t * 0.14} rx={t * 0.06} fill="#6e4524" transform={`rotate(12 ${x} ${y})`} />
      {flamme(x - t * 0.28, t * 0.4, t * 0.8, '#e8461b', 'a', -t * 0.1)}
      {flamme(x + t * 0.28, t * 0.4, t * 0.85, '#e8461b', 'b', t * 0.12)}
      {flamme(x, t * 0.85, t * 1.35, '#e8461b', 'c')}
      {flamme(x, t * 0.62, t * 1.05, '#f7931e', 'd', t * 0.05)}
      {flamme(x, t * 0.34, t * 0.65, '#ffd34d', 'e', -t * 0.03)}
    </g>
  );
}

/** Guirlande de fanions sur toute la largeur, en haut. */
function fanions(z: ZoneLibre, couleurs: string[]) {
  const s = echelle(z);
  const pas = 46 * s;
  const n = Math.ceil(z.L / pas);
  const corde = (x: number) => 8 * s + Math.sin(((x % (z.L / 3)) / (z.L / 3)) * Math.PI) * 20 * s;
  return (
    <g>
      <path d={Array.from({ length: 61 }, (_, i) => `${i ? 'L' : 'M'}${(i / 60) * z.L} ${corde((i / 60) * z.L)}`).join(' ')} fill="none" stroke="#e9e3d0" strokeWidth={2 * s} />
      {Array.from({ length: n }, (_, k) => {
        const x = k * pas + pas / 2;
        const y = corde(x);
        return <path key={k} d={`M${x - 15 * s} ${y} L${x + 15 * s} ${y} L${x} ${y + 30 * s} Z`} fill={couleurs[k % couleurs.length]} stroke="rgba(0,0,0,0.15)" strokeWidth={s} transform={z.t == null ? undefined : rotation(9 * sinus(z, 1.5, k * 0.8), x, y)} />;
      })}
    </g>
  );
}

/** Note de musique (croche, ou double croche). */
function noteMusique(x: number, y: number, t: number, couleur: string, double: boolean, cle: string | number) {
  return (
    <g key={cle} fill={couleur} stroke={couleur}>
      <ellipse cx={x} cy={y} rx={t * 0.28} ry={t * 0.2} transform={`rotate(-20 ${x} ${y})`} stroke="none" />
      <line x1={x + t * 0.25} y1={y - t * 0.05} x2={x + t * 0.25} y2={y - t} strokeWidth={t * 0.07} />
      {double ? (
        <>
          <ellipse cx={x + t * 0.75} cy={y - t * 0.12} rx={t * 0.28} ry={t * 0.2} transform={`rotate(-20 ${x + t * 0.75} ${y - t * 0.12})`} stroke="none" />
          <line x1={x + t} y1={y - t * 0.17} x2={x + t} y2={y - t * 1.12} strokeWidth={t * 0.07} />
          <path d={`M${x + t * 0.22} ${y - t} L${x + t * 1.03} ${y - t * 1.12} L${x + t * 1.03} ${y - t * 0.98} L${x + t * 0.22} ${y - t * 0.86} Z`} stroke="none" />
        </>
      ) : (
        <path d={`M${x + t * 0.25} ${y - t} q ${t * 0.35} ${t * 0.15} ${t * 0.3} ${t * 0.55}`} fill="none" strokeWidth={t * 0.07} strokeLinecap="round" />
      )}
    </g>
  );
}

/** Portée musicale ondulée (cinq lignes) en travers de l'affiche. */
function portee(z: ZoneLibre) {
  const s = echelle(z);
  const y0 = estVertical(z) ? z.H - 170 * s : 40 * s;
  return (
    <g stroke="#ffffff" strokeOpacity={0.35} strokeWidth={2 * s} fill="none">
      {Array.from({ length: 5 }, (_, k) => (
        <path key={k} d={Array.from({ length: 41 }, (_, i) => `${i ? 'L' : 'M'}${(i / 40) * z.L} ${y0 + k * 11 * s + Math.sin((i / 40) * Math.PI * 2.5 + (z.t ?? 0) * 1.6) * 22 * s}`).join(' ')} />
      ))}
    </g>
  );
}

/** Étoiles : points et quelques étoiles à quatre branches. */
const etoiles = (graine: number, n: number) => (z: ZoneLibre) => {
  const s = echelle(z);
  return pointsLibres(z, n, graine).map((p, k) =>
    k % 7 === 0 ? (
      <path key={k} d={`M${p.x} ${p.y - 9 * s} Q ${p.x + 1.5 * s} ${p.y - 1.5 * s} ${p.x + 9 * s} ${p.y} Q ${p.x + 1.5 * s} ${p.y + 1.5 * s} ${p.x} ${p.y + 9 * s} Q ${p.x - 1.5 * s} ${p.y + 1.5 * s} ${p.x - 9 * s} ${p.y} Q ${p.x - 1.5 * s} ${p.y - 1.5 * s} ${p.x} ${p.y - 9 * s} Z`} fill="#fff6d0" opacity={0.9 * scint(z, k, p.r)} />
    ) : (
      <circle key={k} cx={p.x} cy={p.y} r={(0.8 + p.r * 2.2) * s} fill="#ffffff" opacity={(0.35 + p.r * 0.6) * scint(z, k, p.r)} />
    )
  );
};

function etoileFilante(z: ZoneLibre) {
  const s = echelle(z);
  const { cx, cy } = emplacement(z);
  const l = 220 * s;
  // Vidéo : passe pendant le premier quart de chaque cycle de 4,5 s, invisible le reste du temps.
  const p = cycle(z, 4.5, 0.1);
  const u = p < 0 ? 0.5 : p / 0.25;
  if (u > 1) return null;
  const d = (u - 0.5) * l * 2.4;
  return (
    <g transform={p < 0 ? undefined : `translate(${(d * Math.cos(0.314)).toFixed(1)} ${(d * Math.sin(0.314)).toFixed(1)})`} opacity={p < 0 ? undefined : Math.sin(Math.PI * u)}>
      <defs>
        <linearGradient id="trainee" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      <g transform={`translate(${cx - l * 0.3} ${cy - 30 * s}) rotate(18)`}>
        <rect x={-l} y={-2 * s} width={l} height={4 * s} fill="url(#trainee)" rx={2 * s} />
        <circle cx={0} cy={0} r={5 * s} fill="#ffffff" />
      </g>
    </g>
  );
}

/** Canigou (profil réel), aux couleurs choisies (sommet enneigé), sans la mer. */
function canigouSilhouette(z: ZoneLibre, couleur: string, lisere: string) {
  const { haut, h } = basLibre(z);
  if (h < 24) return null;
  const c = creteCanigou(z, z.H - h * 0.08, h * 0.8);
  const id = `canigou-${couleur.slice(1)}`;
  return (
    <g>
      {montagneCanigou(id, c, couleur)}
      <path d={c.d} fill="none" stroke={lisere} strokeWidth={Math.max(1.5, 3 * echelle(z))} strokeLinejoin="round" />
    </g>
  );
}

export const THEMES_SEMAINE: ThemeSemaine[] = [
  {
    id: 'sobre',
    groupe: 'Classiques',
    particules: [],
    icone: '💼',
    nom: 'Professionnel sobre',
    fond: 'linear-gradient(160deg, #0b2a4a 0%, #134a80 60%, #1f6aa8 100%)',
    uni: '#0b2a4a',
    accent: '#ffd34d',
    calques: [],
  },
  {
    id: 'noel',
    groupe: 'Fêtes',
    particules: ['neige'],
    icone: '🎄',
    nom: 'Noël',
    fond: 'linear-gradient(170deg, #071430 0%, #13356a 45%, #2b6a9b 75%, #b98a2c 100%)',
    uni: '#0b1f45',
    accent: '#f5c84c',
    calques: [
      { id: 'guirlande', nom: 'Guirlande lumineuse', dessin: guirlande },
      { id: 'neige', nom: 'Flocons', dessin: neige(12, 20) },
      { id: 'canigou', nom: 'Canigou', catalan: true, dessin: silhouetteCanigou },
      {
        id: 'boules',
        nom: 'Boules de Noël',
        dessin: (z) => {
          const s = echelle(z);
          // Vidéo : chaque boule se balance au bout de son fil, plus fort quand la Tramontane est annoncée (elle les pousse vers la droite).
          const vent = forceVent(z);
          const b = (x: number, y: number, r: number, c: string, fil: number, cle: string, ph: number, sangOr = false) => bouge(z, cle, rotation(vent * -0.25 + (6 + vent) * sinus(z, vent > 3 ? 1.9 : 2.4, ph) + (vent > 3 ? vent * 0.3 * sinus(z, 0.83, ph * 2) : 0), x, y - r - fil), boule(x, y, r, c, fil, cle, sangOr));
          // Jamais à moitié cachées par le titre : si l'une le touche, les trois se serrent dans la bande libre à sa droite.
          const larges: [number, number, number][] = [[z.L - 70 * s, 95 * s, 30 * s], [z.L - 150 * s, 70 * s, 22 * s], [z.L - 220 * s, 100 * s, 26 * s]];
          const touche = larges.some(([x, y, r]) => x - r < z.titre.x + z.titre.w && y + r > z.titre.y && y - r < z.titre.y + z.titre.h);
          const bord = z.titre.x + z.titre.w;
          const libre = Math.max(0, z.L - bord);
          const serres: [number, number, number][] = [
            [bord + libre * 0.62, 110 * s, Math.min(30 * s, libre * 0.24)],
            [bord + libre * 0.3, 55 * s, Math.min(20 * s, libre * 0.16)],
            [bord + libre * 0.38, 190 * s, Math.min(24 * s, libre * 0.19)],
          ];
          const [p1, p2, p3] = touche ? serres : larges;
          const fils = touche ? [80 * s, 30 * s, 160 * s] : [55 * s, 30 * s, 60 * s];
          return [b(p1[0], p1[1], p1[2], '#c8102e', fils[0], 'b1', 0), b(p2[0], p2[1], p2[2], '#e0b13a', fils[1], 'b2', 1.4, z.catalan), b(p3[0], p3[1], p3[2], '#1f8a4c', fils[2], 'b3', 2.7)];
        },
      },
      {
        id: 'sapins',
        nom: 'Sapins enneigés',
        dessin: (z) => {
          const s = echelle(z);
          const bas = z.H - 6 * s;
          // Cime et étoile sous la zone des jours, où toute décoration est effacée.
          const k = Math.min(1, (bas - (z.jours.y + z.jours.h + 8) - 3 * s) / (1.06 * 150 * s));
          return [<g key="collines">{collines(z.catalan && estVertical(z) ? { ...z, jours: { ...z.jours, h: z.jours.h + (z.H - z.jours.y - z.jours.h) * 0.62 } } : z, ['#dfeefa', '#ffffff'])}</g>, k < 0.2 ? null : sapin(70 * s, bas, 150 * s * k, 's1', plieVent(z, 0)), k < 0.2 ? null : sapin(150 * s, bas, 105 * s * k, 's2', plieVent(z, 0.18)), k < 0.2 ? null : sapin(z.L - 80 * s, bas, 140 * s * k, 's3', plieVent(z, 0.55))];
        },
      },
    ],
  },
  {
    id: 'nouvel-an',
    groupe: 'Fêtes',
    particules: ['feux', 'confettis'],
    icone: '🎆',
    nom: 'Nouvel An',
    fond: 'radial-gradient(ellipse at 50% 0%, #3a1d6e 0%, #150a35 55%, #05030f 100%)',
    uni: '#0b0620',
    accent: '#f5c84c',
    calques: [
      {
        id: 'feux',
        nom: "Feux d'artifice",
        dessin: (z) => {
          const s = echelle(z);
          return [feuAnime(z, z.L - 110 * s, 110 * s, 80 * s, '#ffd34d', 'f1', 0), feuAnime(z, z.L - 260 * s, 70 * s, 50 * s, '#ff5fa2', 'f2', 0.4), feuAnime(z, 90 * s, z.H - 90 * s, 60 * s, '#5fd3ff', 'f3', 0.7)];
        },
      },
      { id: 'confettis', nom: 'Confettis dorés', dessin: confettis(31, 60) },
      { id: 'etoiles', nom: 'Particules scintillantes', dessin: (z) => pointsLibres(z, 50, 5).map((p, k) => <circle key={k} cx={p.x} cy={p.y} r={(1 + p.r * 2.5) * echelle(z)} fill="#fff6d0" opacity={(0.5 + p.r * 0.5) * scint(z, k, p.r)} />) },
    ],
  },
  {
    id: 'hiver',
    groupe: 'Saisons',
    particules: ['neige'],
    icone: '❄️',
    nom: 'Hiver',
    fond: 'linear-gradient(175deg, #0b2c4d 0%, #1e5f8f 50%, #7fb8dc 85%, #d9eef9 100%)',
    uni: '#0b2c4d',
    accent: '#bfe6ff',
    calques: [
      { id: 'paysage', nom: 'Paysage enneigé', dessin: (z) => collines(z, ['#cfe6f5', '#ffffff']) },
      {
        id: 'cristaux',
        nom: 'Cristaux de glace',
        dessin: (z) => {
          const s = echelle(z);
          // Vidéo : les cristaux tournent lentement sur eux-mêmes.
          const c = (x: number, y: number, t: number, o: number, cle: string, v: number) => bouge(z, cle, rotation((z.t ?? 0) * v, x, y), flocon(x, y, t, '#e6f6ff', o, cle));
          return [c(z.L - 90 * s, 90 * s, 55 * s, 0.9, 'c1', 14), c(z.L - 190 * s, 60 * s, 30 * s, 0.8, 'c2', -20)];
        },
      },
      { id: 'neige', nom: 'Flocons', dessin: neige(7, 45) },
    ],
  },
  {
    id: 'printemps',
    groupe: 'Saisons',
    particules: ['petales'],
    icone: '🌷',
    nom: 'Printemps',
    fond: 'linear-gradient(170deg, #1d5a3a 0%, #3f8f5c 50%, #9fd39a 82%, #f6dbe6 100%)',
    uni: '#1d5a3a',
    accent: '#ffd34d',
    calques: [
      {
        id: 'fleurs',
        nom: 'Fleurs',
        dessin: (z) => {
          const s = echelle(z);
          const y = z.H - 40 * s;
          const couleurs = ['#ff7eb6', '#ffffff', '#ffb347', '#c38dff'];
          return Array.from({ length: Math.round(z.L / (70 * s)) }, (_, k) => {
            const x = 30 * s + k * 70 * s;
            const yy = y - (k % 2) * 22 * s;
            return bouge(z, k, rotation(12 * sinus(z, 3, k), x, yy), fleur(x, yy, (16 + (k % 3) * 5) * s, couleurs[k % 4], k));
          });
        },
      },
      {
        id: 'papillons',
        nom: 'Papillons',
        dessin: (z) => {
          const s = echelle(z);
          // Vidéo : les ailes battent, le papillon monte et descend.
          const p = (x: number, y: number, r: number, c: string, cle: string, ph: number) =>
            bouge(z, cle, autour(x, y, `translate(${(r * 0.5 * sinus(z, 3.1, ph)).toFixed(1)} ${(r * 0.35 * sinus(z, 1.7, ph)).toFixed(1)}) scale(${(1 - 0.6 * Math.abs(sinus(z, 0.38, ph))).toFixed(3)} 1)`), papillon(x, y, r, c, cle));
          return [p(z.L - 90 * s, 80 * s, 26 * s, '#ffb347', 'p1', 0), p(z.L - 190 * s, 120 * s, 18 * s, '#7ec8ff', 'p2', 2)];
        },
      },
    ],
  },
  {
    id: 'ete',
    groupe: 'Saisons',
    particules: ['paillettes'],
    icone: '☀️',
    nom: 'Été',
    fond: 'linear-gradient(175deg, #0a5f93 0%, #1f9ccc 50%, #6fd0e8 78%, #f7d48a 100%)',
    uni: '#0a5f93',
    accent: '#ffd34d',
    calques: [
      {
        id: 'soleil',
        nom: 'Soleil',
        dessin: (z) => {
          const s = echelle(z);
          const x = z.L - 110 * s;
          const y = 105 * s;
          return (
            <g>
              <g transform={z.t == null ? undefined : rotation(z.t * 12, x, y)}>
                {Array.from({ length: 12 }, (_, k) => {
                  const a = (k / 12) * Math.PI * 2;
                  return <line key={k} x1={x + Math.cos(a) * 58 * s} y1={y + Math.sin(a) * 58 * s} x2={x + Math.cos(a) * 82 * s} y2={y + Math.sin(a) * 82 * s} stroke="#ffd34d" strokeWidth={7 * s} strokeLinecap="round" />;
                })}
              </g>
              <circle cx={x} cy={y} r={48 * s} fill="#ffcf3a" />
            </g>
          );
        },
      },
      {
        id: 'plage',
        nom: 'Mer, plage et parasol',
        dessin: (z) => {
          const s = echelle(z);
          const haut = z.jours.y + z.jours.h + 8;
          const h = z.H - haut;
          if (h < 20) return null;
          return (
            <g>
              <rect x={0} y={haut} width={z.L} height={h * 0.55} fill="#1b8fc4" />
              <path d={`M0 ${haut + h * 0.5} Q ${z.L * 0.5} ${haut + h * 0.35} ${z.L} ${haut + h * 0.5} L ${z.L} ${z.H} L 0 ${z.H} Z`} fill="#f3d79a" />
              <line x1={90 * s} y1={z.H - 8 * s} x2={110 * s} y2={z.H - h * 0.95} stroke="#6b4a2a" strokeWidth={5 * s} />
              <path d={`M ${30 * s} ${z.H - h * 0.85} Q ${110 * s} ${z.H - h * 1.35} ${190 * s} ${z.H - h * 0.85} Z`} fill="#e94b3c" />
            </g>
          );
        },
      },
    ],
  },
  {
    id: 'automne',
    groupe: 'Saisons',
    particules: ['feuilles'],
    icone: '🍂',
    nom: 'Automne',
    fond: 'linear-gradient(170deg, #3a1c0c 0%, #7a3614 45%, #b9621f 80%, #e2a14a 100%)',
    uni: '#3a1c0c',
    accent: '#ffcf6b',
    calques: [
      {
        id: 'feuilles',
        nom: 'Feuilles mortes',
        dessin: (z) => {
          const couleurs = ['#d9822b', '#b5461b', '#e8b04a', '#8c3b12'];
          return pointsLibres(z, 26, 19).map((p, k) => bouge(z, k, rotation(16 * sinus(z, 2 + p.r, k), p.x, p.y), feuille(p.x, p.y, (12 + p.r * 16) * echelle(z), couleurs[k % 4], p.r * 360, k)));
        },
      },
    ],
  },
  {
    id: 'catalan',
    groupe: 'Pays catalan',
    particules: ['paillettes'],
    icone: '🟨',
    nom: 'Pays catalan',
    fond: 'linear-gradient(175deg, #0d3358 0%, #1b5f92 55%, #4f9cc8 85%, #9fd0e8 100%)',
    uni: '#0d3358',
    accent: '#f2c14e',
    calques: [
      { id: 'sang-or', nom: 'Sang et Or (liseré)', dessin: sangEtOr },
      { id: 'canigou', nom: 'Canigou et Méditerranée', dessin: canigou },
      {
        id: 'barque',
        nom: 'Barque catalane',
        dessin: (z) => {
          const haut = z.jours.y + z.jours.h + 6;
          const h = z.H - haut;
          if (h < 40) return null;
          const x = z.L * 0.86;
          const y = haut + h * 0.7;
          const t = Math.min(70, h * 0.5) * Math.max(0.6, echelle(z));
          // Vidéo : la barque tangue sur l'eau.
          return bouge(z, 'barque', autour(x, y, `translate(0 ${(t * 0.05 * sinus(z, 2.6)).toFixed(1)}) rotate(${(3.5 * sinus(z, 2.6, 1.2)).toFixed(2)})`), barque(x, y, t));
        },
      },
      { id: 'tramontane', nom: 'Tramontane', dessin: tramontane },
    ],
  },
  {
    id: 'nuit',
    groupe: 'Classiques',
    particules: ['paillettes'],
    icone: '🌙',
    nom: 'Nuit étoilée',
    fond: 'radial-gradient(ellipse at 75% 0%, #1c3b70 0%, #0b1a3a 50%, #040913 100%)',
    uni: '#0b1a3a',
    accent: '#ffe9a8',
    calques: [
      { id: 'lune', nom: 'Croissant de lune', dessin: (z) => { const e = emplacement(z); return lune(e.cx, e.cy, e.t * 0.55, 'nuit-lune', true); } },
      { id: 'etoiles', nom: 'Étoiles', dessin: etoiles(23, 70) },
      { id: 'filante', nom: 'Étoile filante', dessin: etoileFilante },
    ],
  },
  {
    id: 'saint-valentin',
    groupe: 'Fêtes',
    particules: ['coeurs'],
    palette: ['#ff4d6d', '#ff8fab', '#ffffff', '#ffd1dc'],
    icone: '💘',
    nom: 'Saint-Valentin',
    fond: 'linear-gradient(165deg, #4a0820 0%, #8f1239 45%, #d6336c 80%, #f7a1bf 100%)',
    uni: '#4a0820',
    accent: '#ffd1dc',
    calques: [
      {
        id: 'grand-coeur',
        nom: 'Cœurs entrelacés',
        dessin: (z) => {
          const e = emplacement(z);
          // Vidéo : les cœurs battent (double battement).
          const p = cycle(z, 1.2);
          const pic = (q: number, c: number) => Math.exp(-(((q - c) / 0.05) ** 2));
          const b = (d: number) => (p < 0 ? 1 : 1 + 0.1 * pic((p + d) % 1, 0.1) + 0.07 * pic((p + d) % 1, 0.3));
          const c = (x: number, y: number, r: number, couleur: string, cle: string, o: number, d: number) => bouge(z, cle, autour(x, y, `scale(${b(d).toFixed(3)})`), coeurSvg(x, y, r, couleur, cle, o));
          return [c(e.cx - e.t * 0.35, e.cy, e.t * 0.6, '#ff4d6d', 'c1', 0.95, 0), c(e.cx + e.t * 0.4, e.cy + e.t * 0.1, e.t * 0.45, '#ffd1dc', 'c2', 0.9, 0.15)];
        },
      },
      {
        id: 'coeurs',
        nom: 'Petits cœurs',
        dessin: (z) => {
          const couleurs = ['#ff4d6d', '#ff8fab', '#ffffff', '#c9184a'];
          return pointsLibres(z, 34, 14).map((p, k) => bouge(z, k, `translate(0 ${(6 * echelle(z) * sinus(z, 2 + p.r, k)).toFixed(1)})`, coeurSvg(p.x, p.y, (6 + p.r * 12) * echelle(z), couleurs[k % 4], k, 0.55 + p.r * 0.4)));
        },
      },
    ],
  },
  {
    id: 'paques',
    groupe: 'Fêtes',
    particules: ['petales'],
    icone: '🥚',
    nom: 'Pâques',
    fond: 'linear-gradient(170deg, #1c5a4a 0%, #3c9a7c 50%, #a6dcc0 82%, #f9e7b5 100%)',
    uni: '#1c5a4a',
    accent: '#ffd34d',
    calques: [
      { id: 'herbe', nom: 'Herbe', dessin: (z) => herbe(z) },
      {
        id: 'oeufs',
        nom: 'Œufs décorés',
        dessin: (z) => {
          const e = emplacement(z);
          const r = e.t * 0.5;
          // Vidéo : les œufs se dandinent sur leur base.
          const o = (x: number, y: number, rr: number, c: [string, string, string], cle: string, ph: number) => bouge(z, cle, rotation(8 * sinus(z, 1.6, ph), x, y + rr), oeuf(x, y, rr, c, cle));
          return [
            o(e.cx - r * 1.5, e.cy + r * 0.2, r * 0.85, ['#ff9ec4', '#ffffff', '#7b5cd6'], 'paques-o1', 0),
            o(e.cx, e.cy, r, ['#ffd34d', '#e94b3c', '#3c9a7c'], 'paques-o2', 2),
            o(e.cx + r * 1.5, e.cy + r * 0.25, r * 0.8, ['#7ec8ff', '#ffd34d', '#ffffff'], 'paques-o3', 4),
          ];
        },
      },
      {
        id: 'fleurs',
        nom: 'Fleurs',
        dessin: (z) => {
          const couleurs = ['#ff7eb6', '#ffffff', '#ffb347', '#c38dff'];
          return pointsLibres(z, 14, 88).map((p, k) => bouge(z, k, rotation(14 * sinus(z, 2.6, k), p.x, p.y), fleur(p.x, p.y, (9 + p.r * 9) * echelle(z), couleurs[k % 4], k)));
        },
      },
    ],
  },
  {
    id: 'fete-nationale',
    groupe: 'Fêtes',
    particules: ['feux', 'confettis'],
    palette: ['#0055a4', '#ffffff', '#ef4135'],
    icone: '🇫🇷',
    nom: '14 Juillet',
    fond: 'linear-gradient(170deg, #000f2a 0%, #00225a 55%, #0a3f8f 100%)',
    uni: '#00225a',
    accent: '#ffffff',
    calques: [
      { id: 'fanions', nom: 'Fanions tricolores', dessin: (z) => fanions(z, TRICOLORE) },
      {
        id: 'feux',
        nom: "Feux d'artifice tricolores",
        dessin: (z) => {
          const e = emplacement(z);
          return [feuAnime(z, e.cx, e.cy, e.t * 0.8, '#ffffff', 'f1', 0), feuAnime(z, e.cx - e.t * 1.4, e.cy + e.t * 0.2, e.t * 0.5, '#4f8bff', 'f2', 0.35), feuAnime(z, e.cx + e.t * 1.3, e.cy - e.t * 0.1, e.t * 0.55, '#ff5a4f', 'f3', 0.7)];
        },
      },
      {
        id: 'drapeau',
        nom: 'Drapeau',
        dessin: (z) => {
          const { haut, h } = basLibre(z);
          const t = Math.min(h * 0.45, 70 * echelle(z));
          if (t < 14) return null;
          return drapeau(z.L - t * 2.6, haut + h * 0.12, t * 1.6, t, TRICOLORE, 'fn-drapeau', 'vertical', z.t);
        },
      },
    ],
  },
  {
    id: 'fete-musique',
    groupe: 'Fêtes',
    particules: ['notes', 'paillettes'],
    palette: ['#ffffff', '#ffd34d', '#9fe3ff', '#ff8fd0'],
    icone: '🎶',
    nom: 'Fête de la musique',
    fond: 'linear-gradient(160deg, #1a0b3d 0%, #3b1a7a 45%, #7a2fb0 75%, #e0569b 100%)',
    uni: '#1a0b3d',
    accent: '#ffd34d',
    calques: [
      { id: 'portee', nom: 'Portée', dessin: portee },
      {
        id: 'notes',
        nom: 'Notes',
        dessin: (z) => {
          const couleurs = ['#ffffff', '#ffd34d', '#9fe3ff', '#ff8fd0'];
          // Vidéo : les notes dansent.
          return pointsLibres(z, 12, 61).map((p, k) =>
            bouge(z, k, autour(p.x, p.y, `translate(0 ${(9 * echelle(z) * sinus(z, 1.6, k)).toFixed(1)}) rotate(${(12 * sinus(z, 1.1, k)).toFixed(2)})`), noteMusique(p.x, p.y, (26 + p.r * 22) * echelle(z), couleurs[k % 4], k % 3 === 0, k)),
          );
        },
      },
    ],
  },
  {
    id: 'halloween',
    groupe: 'Fêtes',
    particules: ['feuilles', 'paillettes'],
    icone: '🎃',
    nom: 'Halloween',
    fond: 'radial-gradient(ellipse at 80% 10%, #4a2a6a 0%, #24123a 45%, #0e0718 85%)',
    uni: '#0e0718',
    accent: '#ff9b2f',
    calques: [
      { id: 'lune', nom: 'Pleine lune', dessin: (z) => { const e = emplacement(z); return lune(e.cx, e.cy, e.t * 0.6, 'hw-lune'); } },
      {
        id: 'chauves-souris',
        nom: 'Chauves-souris',
        dessin: (z) => {
          const e = emplacement(z);
          // Vidéo : les chauves-souris volettent en battant des ailes.
          const c = (x: number, y: number, r: number, cle: string, ph: number) =>
            bouge(z, cle, autour(x, y, `translate(${(e.t * 0.2 * sinus(z, 3.2, ph)).toFixed(1)} ${(e.t * 0.1 * sinus(z, 1.3, ph)).toFixed(1)}) scale(1 ${(1 - 0.65 * Math.abs(sinus(z, 0.42, ph))).toFixed(3)})`), chauveSouris(x, y, r, cle));
          return [c(e.cx - e.t * 1.1, e.cy - e.t * 0.3, e.t * 0.45, 'b1', 0), c(e.cx + e.t * 0.9, e.cy + e.t * 0.5, e.t * 0.32, 'b2', 2), c(e.cx - e.t * 0.2, e.cy + e.t * 0.75, e.t * 0.25, 'b3', 4)];
        },
      },
      { id: 'toile', nom: "Toile d'araignée", dessin: toile },
      {
        id: 'citrouilles',
        nom: 'Citrouilles',
        dessin: (z) => {
          const { h } = basLibre(z);
          const r = Math.min(h * 0.55, 60 * echelle(z));
          if (r < 12) return null;
          return [citrouille(r * 1.6, z.H - 2, r, 'c1'), citrouille(r * 3.4, z.H - 2, r * 0.7, 'c2'), citrouille(z.L - r * 1.8, z.H - 2, r * 0.85, 'c3')];
        },
      },
    ],
  },
  {
    id: 'sang-or',
    groupe: 'Pays catalan',
    particules: ['confettis'],
    palette: ['#c8102e', '#f2c14e', '#ffffff'],
    icone: '🟥',
    nom: 'Sang et Or',
    fond: 'linear-gradient(165deg, #3d0610 0%, #7c0f20 40%, #b3142b 72%, #d9902a 100%)',
    uni: '#5a0a14',
    accent: '#f2c14e',
    calques: [
      {
        id: 'senyera',
        nom: 'Senyera qui flotte',
        dessin: (z) => {
          const e = emplacement(z);
          const h = e.t * 1.1;
          return drapeau(e.cx - h * 0.7, e.cy - h * 0.55, h * 1.5, h, SENYERA, 'so-drapeau', 'horizontal', z.t);
        },
      },
      { id: 'canigou', nom: 'Canigou doré', dessin: (z) => canigouSilhouette(z, '#4a0812', '#f2c14e') },
      {
        id: 'bandeau',
        nom: 'Bandeau Sang et Or',
        dessin: (z) => {
          const h = 3 * echelle(z);
          return (
            <g>
              {SENYERA.map((c, k) => (
                <rect key={k} x={0} y={z.H - (SENYERA.length - k) * h} width={z.L} height={h} fill={c} />
              ))}
            </g>
          );
        },
      },
      {
        id: 'etoiles',
        nom: 'Étoiles dorées',
        dessin: (z) => pointsLibres(z, 22, 41).map((p, k) => <circle key={k} cx={p.x} cy={p.y} r={(1.2 + p.r * 2.6) * echelle(z)} fill="#f2c14e" opacity={(0.5 + p.r * 0.5) * scint(z, k, p.r)} />),
      },
    ],
  },
  {
    id: 'saint-jean',
    groupe: 'Pays catalan',
    particules: ['braises'],
    icone: '🔥',
    nom: 'Feux de la Saint-Jean',
    fond: 'radial-gradient(ellipse at 50% 115%, #f28c28 0%, #a8361a 24%, #3a1030 52%, #0d0b26 85%)',
    uni: '#0d0b26',
    accent: '#ffd34d',
    calques: [
      { id: 'etoiles', nom: 'Ciel étoilé', dessin: etoiles(9, 45) },
      { id: 'canigou', nom: 'Canigou', dessin: (z) => canigouSilhouette(z, '#1a0c22', '#ff9b2f') },
      {
        id: 'feux',
        nom: 'Feux de joie',
        dessin: (z) => {
          const { h } = basLibre(z);
          const t = Math.min(h * 0.6, 80 * echelle(z));
          if (t < 14) return null;
          return [feuDeJoie(z.L * 0.62, z.H - 4, t, 'sj-f1', z.t), feuDeJoie(z.L * 0.84, z.H - 4, t * 0.75, 'sj-f2', z.t)];
        },
      },
      {
        id: 'senyera',
        nom: 'Senyera',
        dessin: (z) => {
          const e = emplacement(z);
          const h = e.t * 0.9;
          return drapeau(e.cx - h * 0.6, e.cy - h * 0.5, h * 1.4, h, SENYERA, 'sj-drapeau', 'horizontal', z.t);
        },
      },
    ],
  },
  {
    id: 'vendanges',
    groupe: 'Pays catalan',
    particules: ['feuilles'],
    icone: '🍇',
    nom: 'Vendanges',
    fond: 'linear-gradient(165deg, #2a0a18 0%, #5c1530 45%, #8f2d3f 75%, #c98a3d 100%)',
    uni: '#2a0a18',
    accent: '#f2c14e',
    calques: [
      {
        id: 'grappes',
        nom: 'Grappes de raisin',
        dessin: (z) => {
          const e = emplacement(z);
          return [
            feuilleVigne(e.cx + e.t * 0.2, e.cy - e.t * 0.55, e.t * 0.55, -20, '#6b8e23', 'v1'),
            bouge(z, 'g1', rotation(4 * sinus(z, 2.8), e.cx - e.t * 0.35, e.cy - e.t * 0.5), grappe(e.cx - e.t * 0.35, e.cy - e.t * 0.5, e.t * 0.9, 'g1')),
            bouge(z, 'g2', rotation(4 * sinus(z, 2.8, 1.5), e.cx + e.t * 0.75, e.cy - e.t * 0.35), grappe(e.cx + e.t * 0.75, e.cy - e.t * 0.35, e.t * 0.75, 'g2', '#7b3f8c')),
          ];
        },
      },
      {
        id: 'feuilles',
        nom: 'Feuilles de vigne',
        dessin: (z) => {
          const couleurs = ['#6b8e23', '#b5461b', '#d9a12b', '#8c3b12'];
          return pointsLibres(z, 12, 73).map((p, k) => bouge(z, k, rotation(15 * sinus(z, 2.2 + p.r, k), p.x, p.y), feuilleVigne(p.x, p.y, (12 + p.r * 14) * echelle(z), p.r * 360, couleurs[k % 4], k)));
        },
      },
      { id: 'collines', nom: 'Coteaux', dessin: (z) => collines(z, ['#6b3a2a', '#4a2418']) },
    ],
  },
  {
    id: 'foot',
    groupe: 'Sport',
    particules: ['confettis'],
    icone: '⚽',
    nom: 'Foot (couleurs du club)',
    fond: '#0b2a5b',
    uni: '#0b2a5b',
    accent: '#ffd34d',
    selonClub: fondClub,
    calques: [
      { id: 'pelouse', nom: 'Pelouse', dessin: pelouse },
      {
        id: 'projecteurs',
        nom: 'Projecteurs du stade',
        dessin: (z) => {
          if (estVertical(z)) return null;
          const s = echelle(z);
          // Vidéo : les projecteurs balaient le terrain.
          return [
            bouge(z, 'p1', rotation(6 * sinus(z, 3.5), z.L - 60 * s, 34 * s), projecteur(z.L - 60 * s, 34 * s, 70 * s, 'p1')),
            bouge(z, 'p2', rotation(6 * sinus(z, 3.5, 2), z.L - 220 * s, 22 * s), projecteur(z.L - 220 * s, 22 * s, 55 * s, 'p2')),
          ];
        },
      },
      { id: 'echarpe', nom: 'Écharpe de supporter', dessin: echarpe },
      {
        id: 'ballon',
        nom: 'Ballon',
        dessin: (z) => {
          const b = surLaPelouse(z);
          // Vidéo : le ballon rebondit.
          const p = cycle(z, 1.1);
          return bouge(z, 'foot-ballon', `translate(0 ${(p < 0 ? 0 : -Math.abs(Math.sin(Math.PI * p)) * b.r * 0.9).toFixed(1)})`, ballonFoot(b.x, b.y, b.r, 'foot-ballon'));
        },
      },
      {
        id: 'confettis',
        nom: 'Confettis du club',
        dessin: (z) => {
          const s = echelle(z);
          return pointsLibres(z, 40, 27).map((p, k) => (
            <rect key={k} x={p.x} y={p.y} width={(7 + p.r * 8) * s} height={(3 + p.r * 4) * s} fill={k % 3 === 2 ? '#ffffff' : z.club[k % 2]} transform={`rotate(${p.r * 360} ${p.x} ${p.y})`} opacity={0.9} />
          ));
        },
      },
    ],
  },
  {
    id: 'rugby',
    groupe: 'Sport',
    particules: ['confettis'],
    icone: '🏉',
    nom: 'Rugby (couleurs du club)',
    fond: '#5a0a14',
    uni: '#5a0a14',
    accent: '#f2c14e',
    selonClub: fondClub,
    calques: [
      { id: 'pelouse', nom: 'Pelouse', dessin: pelouse },
      { id: 'echarpe', nom: 'Écharpe de supporter', dessin: echarpe },
      {
        id: 'poteaux',
        nom: 'Poteaux',
        dessin: (z) => {
          const e = emplacement(z);
          return poteaux(e.cx + e.t * 0.6, e.cy + e.t * 1.0, e.t * 2, z.club, 'rg-poteaux');
        },
      },
      {
        id: 'ballon',
        nom: 'Ballon ovale',
        dessin: (z) => {
          const b = surLaPelouse(z);
          // Vidéo : le ballon ovale rebondit en vacillant.
          const p = cycle(z, 1.3);
          const saut = p < 0 ? 0 : -Math.abs(Math.sin(Math.PI * p)) * b.r * 0.8;
          return bouge(z, 'rg-ballon', autour(b.x, b.y, `translate(0 ${saut.toFixed(1)}) rotate(${(14 * sinus(z, 1.3)).toFixed(2)})`), ballonRugby(b.x, b.y, b.r * 1.3, -18, z.club, 'rg-ballon'));
        },
      },
    ],
  },
  {
    id: 'orage',
    groupe: 'Météo',
    particules: ['orage'],
    icone: '⛈️',
    nom: 'Orage',
    fond: 'linear-gradient(170deg, #070b16 0%, #1a2436 45%, #323f55 80%, #56657c 100%)',
    uni: '#1a2436',
    accent: '#ffe14d',
    calques: [
      {
        id: 'nuages',
        nom: 'Nuages noirs',
        dessin: (z) => {
          const e = emplacement(z);
          // Vidéo : les nuages dérivent lentement.
          return [
            bouge(z, 'n1', `translate(${(e.t * 0.3 * sinus(z, 7)).toFixed(1)} 0)`, nuage(e.cx - e.t * 0.6, e.cy, e.t * 2.2, '#2a3344', '#5b6a82', 'n1')),
            bouge(z, 'n2', `translate(${(e.t * 0.3 * sinus(z, 9, 2)).toFixed(1)} 0)`, nuage(e.cx + e.t * 0.9, e.cy - e.t * 0.3, e.t * 1.6, '#353f52', '#6b7a92', 'n2')),
          ];
        },
      },
      {
        id: 'eclairs',
        nom: 'Éclairs',
        dessin: (z) => {
          const e = emplacement(z);
          // Vidéo : chaque éclair jaillit deux fois de suite, puis s'éteint presque.
          const flash = (d: number) => {
            const p = cycle(z, 2.8, d);
            return p < 0 || p < 0.05 || (p > 0.09 && p < 0.15) ? 1 : 0.08;
          };
          return [
            bouge(z, 'e1', '', eclairSvg(e.cx - e.t * 0.4, e.cy + e.t * 0.05, e.t * 1.2, 'e1'), flash(0)),
            bouge(z, 'e2', '', eclairSvg(e.cx + e.t * 1.0, e.cy - e.t * 0.1, e.t * 0.8, 'e2'), flash(0.45)),
          ];
        },
      },
      {
        id: 'pluie',
        nom: 'Pluie',
        dessin: (z) => {
          const s = echelle(z);
          return pointsLibres(z, 60, 33).map((p, k) => <line key={k} x1={p.x} y1={p.y} x2={p.x - 6 * s} y2={p.y + (18 + p.r * 14) * s} stroke="#bcd7ff" strokeOpacity={0.5} strokeWidth={2 * s} strokeLinecap="round" />);
        },
      },
    ],
  },
  {
    id: 'canicule',
    groupe: 'Météo',
    particules: ['paillettes'],
    palette: ['#fff2a8', '#ffd34d'],
    icone: '🥵',
    nom: 'Canicule',
    fond: 'linear-gradient(170deg, #4a0e05 0%, #9b220b 40%, #dc5219 72%, #f7b13a 100%)',
    uni: '#4a0e05',
    accent: '#ffe27a',
    calques: [
      { id: 'soleil', nom: 'Soleil brûlant', dessin: (z) => { const e = emplacement(z); return soleilHalo(e.cx, e.cy, e.t * 0.45, 'can-soleil', true, z.t); } },
      { id: 'thermometre', nom: 'Thermomètre', dessin: (z) => { const e = emplacement(z); return estVertical(z) ? null : thermometre(e.cx - e.t * 1.6, e.cy - e.t * 0.8, e.t * 1.6, 'can-thermo'); } },
      { id: 'ondes', nom: 'Ondes de chaleur', dessin: ondesChaleur },
    ],
  },
  {
    id: 'montagne',
    groupe: 'Météo',
    particules: ['neige'],
    icone: '🏔️',
    nom: 'Montagne et ski',
    fond: 'linear-gradient(180deg, #0d3b66 0%, #2f6fa6 50%, #8ec1e6 85%, #e6f3fb 100%)',
    uni: '#0d3b66',
    accent: '#ffd34d',
    calques: [
      { id: 'montagnes', nom: 'Sommets enneigés', dessin: (z) => montagnes(z) },
      {
        id: 'sapins',
        nom: 'Sapins',
        dessin: (z) => {
          const { h } = basLibre(z);
          const t = Math.min(h * 0.9, 120 * echelle(z));
          if (t < 20) return null;
          return [sapin(t * 0.5, z.H - 4, t, 'm1', plieVent(z, 0)), sapin(t * 1.1, z.H - 4, t * 0.7, 'm2', plieVent(z, 0.18)), sapin(z.L - t * 0.6, z.H - 4, t * 0.9, 'm3', plieVent(z, 0.55))];
        },
      },
      { id: 'soleil', nom: 'Soleil d\'hiver', dessin: (z) => { const e = emplacement(z); return estVertical(z) ? null : soleilHalo(e.cx, e.cy, e.t * 0.35, 'mt-soleil', false, z.t); } },
      { id: 'neige', nom: 'Flocons', dessin: neige(17, 30) },
    ],
  },
  {
    id: 'mer',
    groupe: 'Météo',
    particules: ['bulles', 'vent'],
    icone: '⛵',
    nom: 'Méditerranée',
    fond: 'linear-gradient(180deg, #063b6b 0%, #0f6fa8 45%, #39a6d6 75%, #8fd6ee 100%)',
    uni: '#063b6b',
    accent: '#ffd34d',
    calques: [
      { id: 'soleil', nom: 'Soleil', dessin: (z) => { const e = emplacement(z); return soleilHalo(e.cx + e.t * 0.8, e.cy - e.t * 0.1, e.t * 0.32, 'mer-soleil', true, z.t); } },
      {
        id: 'voiliers',
        nom: 'Voiliers',
        dessin: (z) => {
          const e = emplacement(z);
          // Vidéo : les voiliers tanguent.
          const v = (x: number, y: number, t: number, cle: string, ph: number, foc?: string) =>
            bouge(z, cle, autour(x, y, `translate(0 ${(t * 0.05 * sinus(z, 2.4, ph)).toFixed(1)}) rotate(${(4 * sinus(z, 2.4, ph + 1.2)).toFixed(2)})`), voilier(x, y, t, cle, foc));
          return [v(e.cx - e.t * 0.6, e.cy + e.t * 0.7, e.t * 0.9, 'v1', 0), v(e.cx + e.t * 0.5, e.cy + e.t * 0.8, e.t * 0.55, 'v2', 1.7, '#ffd34d')];
        },
      },
      {
        id: 'mouettes',
        nom: 'Mouettes',
        // Vidéo : les mouettes planent en battant des ailes.
        dessin: (z) =>
          pointsLibres(z, 7, 52).map((p, k) => {
            const r = (10 + p.r * 10) * echelle(z);
            return bouge(z, k, autour(p.x, p.y, `translate(${(r * 2 * sinus(z, 5, k)).toFixed(1)} ${(r * 0.6 * sinus(z, 2, k)).toFixed(1)}) scale(1 ${(1 - 0.7 * Math.abs(sinus(z, 0.7, k))).toFixed(3)})`), mouette(p.x, p.y, r, k));
          }),
      },
      { id: 'vagues', nom: 'Vagues', dessin: vagues },
    ],
  },
];
