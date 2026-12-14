import type { ReactNode } from 'react';

/**
 * Thèmes de l'affiche « Météo de la semaine » : fond, couleurs et calque décoratif dessiné en SVG (aucune image externe).
 * Les décorations ne vont que dans les bandes libres (haut, bas, coins) : un masque retire la zone des sept jours et le titre,
 * elles ne cachent donc jamais une donnée. Chaque calque peut être coupé.
 */
export type IdThemeSemaine = 'sobre' | 'noel' | 'nouvel-an' | 'hiver' | 'printemps' | 'ete' | 'automne' | 'catalan';

export interface ZoneLibre {
  L: number;
  H: number;
  /** Rectangle des sept jours (jamais décoré). */
  jours: { x: number; y: number; w: number; h: number };
  /** Rectangle du titre (jamais décoré). */
  titre: { x: number; y: number; w: number; h: number };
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
  calques: { id: string; nom: string; dessin: (z: ZoneLibre) => ReactNode }[];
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

function boule(x: number, y: number, r: number, couleur: string, fil: number, cle: string | number) {
  return (
    <g key={cle}>
      <line x1={x} y1={y - r - fil} x2={x} y2={y - r} stroke="#f5d27a" strokeWidth={2} />
      <rect x={x - r * 0.28} y={y - r - r * 0.32} width={r * 0.56} height={r * 0.36} rx={r * 0.08} fill="#e8c35a" />
      <circle cx={x} cy={y} r={r} fill={couleur} />
      <circle cx={x} cy={y} r={r} fill="url(#reflet-boule)" />
      <ellipse cx={x - r * 0.35} cy={y - r * 0.38} rx={r * 0.22} ry={r * 0.13} fill="#ffffff" opacity={0.75} transform={`rotate(-35 ${x - r * 0.35} ${y - r * 0.38})`} />
    </g>
  );
}

function sapin(x: number, y: number, h: number, cle: string | number) {
  const w = h * 0.62;
  return (
    <g key={cle}>
      <rect x={x - h * 0.05} y={y - h * 0.1} width={h * 0.1} height={h * 0.12} fill="#5b3a1e" />
      {[0, 1, 2].map((i) => {
        const yy = y - h * 0.1 - i * h * 0.27;
        const ww = w * (1 - i * 0.25);
        return <path key={i} d={`M${x - ww / 2} ${yy} L${x} ${yy - h * 0.42} L${x + ww / 2} ${yy} Z`} fill={i % 2 ? '#1f6b3d' : '#17582f'} stroke="#ffffff" strokeOpacity={0.55} strokeWidth={2} />;
      })}
      <path d={`M${x} ${y - h * 1.03} l${h * 0.035} ${h * 0.07} l${h * 0.075} 0 l-${h * 0.06} ${h * 0.045} l${h * 0.025} ${h * 0.075} l-${h * 0.075} -${h * 0.045} l-${h * 0.075} ${h * 0.045} l${h * 0.025} -${h * 0.075} l-${h * 0.06} -${h * 0.045} l${h * 0.075} 0 Z`} fill="#f7d35c" />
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
      {pts.map((p, k) => (
        <g key={k}>
          <circle cx={p.x} cy={p.y + 9 * s} r={9 * s} fill={couleurs[k % 4]} opacity={0.35} />
          <ellipse cx={p.x} cy={p.y + 9 * s} rx={4.5 * s} ry={6.5 * s} fill={couleurs[k % 4]} />
        </g>
      ))}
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

/** Le Canigou (silhouette, sommet enneigé) et la mer, au bas de l'affiche. */
function canigou(z: ZoneLibre) {
  const bas = z.H;
  const haut = z.jours.y + z.jours.h + 6;
  if (bas - haut < 24) return null;
  const h = bas - haut;
  const sx = z.L * 0.3;
  const sommet = haut + h * 0.05;
  return (
    <g>
      <path d={`M0 ${bas} L0 ${haut + h * 0.7} L ${z.L * 0.12} ${haut + h * 0.48} L ${sx - z.L * 0.06} ${haut + h * 0.3} L ${sx} ${sommet} L ${sx + z.L * 0.05} ${haut + h * 0.22} L ${sx + z.L * 0.16} ${haut + h * 0.42} L ${z.L * 0.62} ${haut + h * 0.72} L ${z.L * 0.62} ${bas} Z`} fill="#3d4f6b" opacity={0.95} />
      <path d={`M ${sx - z.L * 0.035} ${haut + h * 0.2} L ${sx} ${sommet} L ${sx + z.L * 0.03} ${haut + h * 0.16} L ${sx + z.L * 0.01} ${haut + h * 0.21} L ${sx - z.L * 0.012} ${haut + h * 0.17} Z`} fill="#ffffff" />
      <rect x={0} y={haut + h * 0.78} width={z.L} height={h * 0.22} fill="#1d6fa5" opacity={0.9} />
      {[0.84, 0.92].map((f, k) => (
        <polyline key={k} points={Array.from({ length: 24 }, (_, i) => `${(i / 23) * z.L},${haut + h * f + (i % 2 ? -3 : 3)}`).join(' ')} fill="none" stroke="#ffffff" strokeOpacity={0.45} strokeWidth={2} />
      ))}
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
  return pointsLibres(z, 7, 77).map((p, k) => (
    <path key={k} d={`M ${p.x} ${p.y} q ${40 * s} ${-12 * s} ${80 * s} 0 t ${70 * s} ${4 * s}`} fill="none" stroke="#ffffff" strokeOpacity={0.55} strokeWidth={3 * s} strokeLinecap="round" />
  ));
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

export const THEMES_SEMAINE: ThemeSemaine[] = [
  {
    id: 'sobre',
    icone: '💼',
    nom: 'Professionnel sobre',
    fond: 'linear-gradient(160deg, #0b2a4a 0%, #134a80 60%, #1f6aa8 100%)',
    uni: '#0b2a4a',
    accent: '#ffd34d',
    calques: [],
  },
  {
    id: 'noel',
    icone: '🎄',
    nom: 'Noël',
    fond: 'linear-gradient(170deg, #071430 0%, #13356a 45%, #2b6a9b 75%, #b98a2c 100%)',
    uni: '#0b1f45',
    accent: '#f5c84c',
    calques: [
      { id: 'guirlande', nom: 'Guirlande lumineuse', dessin: guirlande },
      { id: 'neige', nom: 'Flocons', dessin: neige(12, 40) },
      {
        id: 'boules',
        nom: 'Boules de Noël',
        dessin: (z) => {
          const s = echelle(z);
          return [
            boule(z.L - 70 * s, 95 * s, 30 * s, '#c8102e', 55 * s, 'b1'),
            boule(z.L - 150 * s, 70 * s, 22 * s, '#e0b13a', 30 * s, 'b2'),
            boule(z.L - 220 * s, 100 * s, 26 * s, '#1f8a4c', 60 * s, 'b3'),
          ];
        },
      },
      {
        id: 'sapins',
        nom: 'Sapins enneigés',
        dessin: (z) => {
          const s = echelle(z);
          const bas = z.H - 6 * s;
          return [<g key="collines">{collines(z, ['#dfeefa', '#ffffff'])}</g>, sapin(70 * s, bas, 150 * s, 's1'), sapin(150 * s, bas, 105 * s, 's2'), sapin(z.L - 80 * s, bas, 140 * s, 's3')];
        },
      },
    ],
  },
  {
    id: 'nouvel-an',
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
          return [feuArtifice(z.L - 110 * s, 110 * s, 80 * s, '#ffd34d', 'f1'), feuArtifice(z.L - 260 * s, 70 * s, 50 * s, '#ff5fa2', 'f2'), feuArtifice(90 * s, z.H - 90 * s, 60 * s, '#5fd3ff', 'f3')];
        },
      },
      { id: 'confettis', nom: 'Confettis dorés', dessin: confettis(31, 60) },
      { id: 'etoiles', nom: 'Particules scintillantes', dessin: (z) => pointsLibres(z, 50, 5).map((p, k) => <circle key={k} cx={p.x} cy={p.y} r={(1 + p.r * 2.5) * echelle(z)} fill="#fff6d0" opacity={0.5 + p.r * 0.5} />) },
    ],
  },
  {
    id: 'hiver',
    icone: '❄️',
    nom: 'Hiver',
    fond: 'linear-gradient(175deg, #0b2c4d 0%, #1e5f8f 50%, #7fb8dc 85%, #d9eef9 100%)',
    uni: '#0b2c4d',
    accent: '#bfe6ff',
    calques: [
      { id: 'paysage', nom: 'Paysage enneigé', dessin: (z) => collines(z, ['#cfe6f5', '#ffffff']) },
      { id: 'cristaux', nom: 'Cristaux de glace', dessin: (z) => [flocon(z.L - 90 * echelle(z), 90 * echelle(z), 55 * echelle(z), '#e6f6ff', 0.9, 'c1'), flocon(z.L - 190 * echelle(z), 60 * echelle(z), 30 * echelle(z), '#e6f6ff', 0.8, 'c2')] },
      { id: 'neige', nom: 'Flocons', dessin: neige(7, 45) },
    ],
  },
  {
    id: 'printemps',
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
          return Array.from({ length: Math.round(z.L / (70 * s)) }, (_, k) => fleur(30 * s + k * 70 * s, y - (k % 2) * 22 * s, (16 + (k % 3) * 5) * s, couleurs[k % 4], k));
        },
      },
      {
        id: 'papillons',
        nom: 'Papillons',
        dessin: (z) => {
          const s = echelle(z);
          return [papillon(z.L - 90 * s, 80 * s, 26 * s, '#ffb347', 'p1'), papillon(z.L - 190 * s, 120 * s, 18 * s, '#7ec8ff', 'p2')];
        },
      },
    ],
  },
  {
    id: 'ete',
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
              {Array.from({ length: 12 }, (_, k) => {
                const a = (k / 12) * Math.PI * 2;
                return <line key={k} x1={x + Math.cos(a) * 58 * s} y1={y + Math.sin(a) * 58 * s} x2={x + Math.cos(a) * 82 * s} y2={y + Math.sin(a) * 82 * s} stroke="#ffd34d" strokeWidth={7 * s} strokeLinecap="round" />;
              })}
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
          return pointsLibres(z, 26, 19).map((p, k) => feuille(p.x, p.y, (12 + p.r * 16) * echelle(z), couleurs[k % 4], p.r * 360, k));
        },
      },
    ],
  },
  {
    id: 'catalan',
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
          return barque(z.L * 0.86, haut + h * 0.7, Math.min(70, h * 0.5) * Math.max(0.6, echelle(z)));
        },
      },
      { id: 'tramontane', nom: 'Tramontane', dessin: tramontane },
    ],
  },
];
