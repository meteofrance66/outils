/**
 * Planche « cartes en couleurs » : une carte de France par jour (2 ou 4 jours), champ coloré lissé à partir des prévisions des 96
 * départements, isolignes blanches et étiquettes de fourchette (« 22 à 24°C »), dans le style des planches des réseaux sociaux :
 * bandeau rouge, échelle de couleurs, cadres violets. Thèmes : maxi, mini, pluie, rafales. Dessin en canvas 2D, sans React.
 */
import { PALETTES } from './animation-releves';
import { cheminPictoImage } from './pictos';
import { ajusterVue, versEcran, versMonde, type Boite, type Vue } from './projection-france';
import { texteRafaleIles } from './communes-iles';

/** `resume` : la pluie en couleurs, les rafales fortes (pastilles) et une flèche de tendance des maxi (hausse ou baisse sur la veille). */
export type ThemeChamp = 'tx' | 'tn' | 'pluie' | 'rafales' | 'resume';

/** Prévision d'un département pour un jour (valeurs du chef-lieu). */
export interface PointChampJour {
  code: string;
  /** Ville dont viennent les valeurs (chiffres clés de la vidéo). */
  nom?: string;
  lat: number;
  lon: number;
  tx: number | null;
  tn: number | null;
  /** Température de l'après-midi (15 h-18 h) : moyennes Nord et Sud du résumé. */
  tap?: number | null;
  pluie: number | null;
  /** Pluie de 5 h à minuit : remplace `pluie` pour aujourd'hui (J0). */
  pluie5?: number | null;
  rafale: number | null;
  /** Carte de France : rafale la plus forte des îles du département, à part de `rafale` (écrite « Loc. »). */
  rafaleIles?: number | null;
  /** Heure de Paris de chaque valeur (tableau sous les cartes). */
  heures?: { tx: number | null; tn: number | null; tap: number | null; rafale: number | null };
  /** Département de la ville (carte d'une région). */
  dep?: string;
  /** Temps de la journée (icône Alertes Météo « am:… ») : pictos des cartes du résumé sans pluie. */
  picto?: string;
  /** Neige du jour sur les hauteurs (commune de montagne du département, ou le point lui-même) : petit flocon du résumé. */
  flocon?: { lat: number; lon: number; neige: number };
}

/** Ce qui est écrit sur une carte (tableau des valeurs) : texte tel qu'affiché et départements (ou points) où il est posé. */
export interface EcritCarte {
  genre: 'temperature' | 'bande' | 'rafale' | 'gel' | 'neige';
  texte: string;
  /** Codes des points concernés (département pour la France), du plus proche de l'étiquette au plus lointain. */
  lieux: string[];
  /** Flèche de tendance des températures. */
  sens?: 'haut' | 'bas' | 'stable' | null;
  /** Rang dans le tableau : la valeur la plus forte d'abord. */
  rang: number;
}

type RGB = [number, number, number];
type Palier = [number, RGB];

interface DefTheme {
  id: ThemeChamp;
  /** Menu. */
  libelle: string;
  /** Titres de la planche. */
  titre: string;
  /** Titre court des cadres violets (par défaut `titre`). */
  court?: string;
  /** Titre de l'échelle de couleurs. */
  legende: string;
  paliers: Palier[];
  /** Bornes de l'échelle de couleurs et valeurs écrites dessous. */
  echelle: [number, number];
  graduations: number[];
  /** Échelle logarithmique (pluie). */
  log?: boolean;
  /** En dessous : terres sans couleur (pas de pluie). */
  sec?: number;
  valeur: (p: PointChampJour) => number | null;
  /** Niveaux des isolignes, d'après les valeurs extrêmes de la planche. */
  niveaux: (min: number, max: number) => number[];
  /** Étiquette de la bande comprise entre deux niveaux (null : sous le premier ou au-dessus du dernier) ; null = pas d'étiquette. */
  bande: (a: number | null, b: number | null) => string | null;
}

/** Niveaux de `pas` en `pas` (températures) : 2°C, ou 4°C si l'écart est grand. */
function niveauxReguliers(min: number, max: number): number[] {
  const pas = max - min > 20 ? 4 : 2;
  const o: number[] = [];
  for (let v = Math.ceil(min / pas) * pas; v <= max; v += pas) o.push(v);
  return o;
}

const bandeTemperature = (a: number | null, b: number | null) => (a == null ? `moins de ${b}°C` : b == null ? `plus de ${a}°C` : `${a} à ${b}°C`);

const THEME_PLUIE: DefTheme = {
  id: 'pluie',
  libelle: '🌧️ Pluie',
  titre: 'CUMULS DE PLUIE',
  legende: 'Pluie sur 24 h (mm)',
  paliers: [
    [0.5, [205, 232, 250]],
    [2, [130, 190, 250]],
    [5, [50, 120, 235]],
    [10, [40, 175, 90]],
    [20, [250, 205, 20]],
    [40, [240, 80, 20]],
    [80, [160, 20, 150]],
  ],
  echelle: [0.5, 100],
  graduations: [1, 2, 5, 10, 20, 40, 80],
  log: true,
  sec: 0.5,
  valeur: (p) => p.pluie,
  niveaux: (_min, max) => [1, 5, 10, 20, 40, 80].filter((v) => v < max),
  bande: (a, b) => (a == null ? null : b == null ? `plus de ${a} mm` : `${a} à ${b} mm`),
};

export const THEMES_CHAMPS: Record<ThemeChamp, DefTheme> = {
  tx: {
    id: 'tx',
    libelle: '🌡️ Maxi',
    titre: 'TEMPÉRATURES MAXIMALES',
    legende: 'Température maximale (°C)',
    paliers: PALETTES.t.paliers,
    echelle: [-10, 40],
    graduations: [-10, -5, 0, 5, 10, 15, 20, 25, 30, 35, 40],
    valeur: (p) => p.tx,
    niveaux: niveauxReguliers,
    bande: bandeTemperature,
  },
  tn: {
    id: 'tn',
    libelle: '🥶 Mini',
    titre: 'TEMPÉRATURES MINIMALES',
    legende: 'Température minimale (°C)',
    paliers: PALETTES.t.paliers,
    echelle: [-15, 30],
    graduations: [-15, -10, -5, 0, 5, 10, 15, 20, 25, 30],
    valeur: (p) => p.tn,
    niveaux: niveauxReguliers,
    bande: bandeTemperature,
  },
  pluie: THEME_PLUIE,
  rafales: {
    id: 'rafales',
    libelle: '💨 Rafales',
    titre: 'RAFALES DE VENT',
    legende: 'Rafales maximales (km/h)',
    paliers: PALETTES.raf.paliers,
    echelle: [0, 140],
    graduations: [0, 20, 40, 60, 80, 100, 120, 140],
    valeur: (p) => p.rafale,
    niveaux: (_min, max) => [30, 50, 70, 90, 110, 130].filter((v) => v < max),
    bande: (a, b) => (a == null ? null : b == null ? `plus de ${a} km/h` : `${a} à ${b} km/h`),
  },
  // Résumé : fond de pluie ; les rafales fortes et la tendance des maxi sont ajoutées par-dessus dans `carteChamp`.
  resume: {
    ...THEME_PLUIE,
    id: 'resume',
    libelle: '🧭 Résumé',
    // Pas de titre ni d'échelle de couleurs : le bandeau ne donne que les dates (ou la zone et les dates pour un département).
    titre: '',
  },
};

const SEC: RGB = [236, 236, 228];

export function couleurChamp(theme: DefTheme, v: number): RGB {
  if (theme.sec != null && v < theme.sec) return SEC;
  const p = theme.paliers;
  if (v <= p[0][0]) return p[0][1];
  for (let k = 1; k < p.length; k++) {
    if (v <= p[k][0]) {
      const [v0, c0] = p[k - 1];
      const [v1, c1] = p[k];
      const f = (v - v0) / (v1 - v0);
      return [0, 1, 2].map((j) => Math.round(c0[j] + (c1[j] - c0[j]) * f)) as RGB;
    }
  }
  return p[p.length - 1][1];
}

// ── Dates ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

const NOMS_JOURS = ['DIMANCHE', 'LUNDI', 'MARDI', 'MERCREDI', 'JEUDI', 'VENDREDI', 'SAMEDI'];
const NOMS_MOIS = ['JANVIER', 'FÉVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN', 'JUILLET', 'AOÛT', 'SEPTEMBRE', 'OCTOBRE', 'NOVEMBRE', 'DÉCEMBRE'];
const jourSemaine = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();
const quantieme = (iso: string) => (Number(iso.slice(8, 10)) === 1 ? '1ER' : String(Number(iso.slice(8, 10))));
const mois = (iso: string) => NOMS_MOIS[Number(iso.slice(5, 7)) - 1];
/** « SAM 28 » */
export const jourCourt = (iso: string) => `${NOMS_JOURS[jourSemaine(iso)].slice(0, 3)} ${Number(iso.slice(8, 10))}`;
/** « SAMEDI 28 NOVEMBRE » */
export const jourLong = (iso: string) => `${NOMS_JOURS[jourSemaine(iso)]} ${quantieme(iso)} ${mois(iso)}`;
/** « DU 28 AU 29 NOVEMBRE » ou « DU 30 NOVEMBRE AU 1ER DÉCEMBRE » */
export const plageCourte = (a: string, b: string) => (mois(a) === mois(b) ? `DU ${quantieme(a)} AU ${quantieme(b)} ${mois(b)}` : `DU ${quantieme(a)} ${mois(a)} AU ${quantieme(b)} ${mois(b)}`);
/** Titre automatique de la planche (deux lignes). */
export const titreAuto = (theme: ThemeChamp, jours: string[], zone?: string): [string, string] => [
  zone ? (THEMES_CHAMPS[theme].titre ? `${THEMES_CHAMPS[theme].titre} : ${zone}` : zone) : THEMES_CHAMPS[theme].titre,
  jours.length === 2 && mois(jours[0]) === mois(jours[1])
    ? `${NOMS_JOURS[jourSemaine(jours[0])]} ${quantieme(jours[0])} ET ${NOMS_JOURS[jourSemaine(jours[1])]} ${quantieme(jours[1])} ${mois(jours[1])}`
    : jours.length === 2
      ? `${jourLong(jours[0])} ET ${jourLong(jours[1])}`
      : `DU ${jourLong(jours[0])} AU ${jourLong(jours[jours.length - 1])}`,
];

// ── Champ, isolignes, étiquettes ────────────────────────────────────────────────────────────────────────────────────────

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Grille {
  x0: number;
  y0: number;
  pas: number;
  nx: number;
  ny: number;
  /** Valeurs aux nœuds (nx × ny), ligne par ligne. */
  v: Float32Array;
  /** Nœud sur les terres (France). */
  terre: Uint8Array;
}

/** Rayon du lissage (km), France entière : un peu moins que l'écart entre deux chefs-lieux voisins. */
export const SIGMA_FRANCE_KM = 48;

/** Valeurs aux nœuds d'une grille couvrant `r` : moyenne des points pondérée par une gaussienne de la distance. */
function calculerGrille(points: PointChampJour[], theme: DefTheme, vue: Vue, r: Rect, pas: number, terres: Path2D, sigmaKm: number): Grille | null {
  const pts = points.flatMap((p) => {
    const v = theme.valeur(p);
    if (v == null || !Number.isFinite(v)) return [];
    const e = versEcran(versMonde(p.lat, p.lon), vue);
    return [{ x: e.x, y: e.y, v }];
  });
  if (pts.length < 6) return null;
  const pxKm = Math.abs(versEcran(versMonde(46, 2), vue).y - versEcran(versMonde(46 + 1 / 111.2, 2), vue).y);
  const s2 = 2 * (sigmaKm * pxKm) ** 2;
  const nx = Math.ceil(r.w / pas) + 1;
  const ny = Math.ceil(r.h / pas) + 1;
  const v = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    const y = r.y + j * pas;
    for (let i = 0; i < nx; i++) {
      const x = r.x + i * pas;
      let somme = 0;
      let poids = 0;
      let proche = Infinity;
      let vProche = 0;
      for (const p of pts) {
        const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
        const w = Math.exp(-d2 / s2);
        somme += w * p.v;
        poids += w;
        if (d2 < proche) {
          proche = d2;
          vProche = p.v;
        }
      }
      v[j * nx + i] = poids > 1e-9 ? somme / poids : vProche;
    }
  }
  // Masque des terres : la France dessinée à la résolution de la grille (un pixel par nœud).
  const m = document.createElement('canvas');
  m.width = nx;
  m.height = ny;
  const mc = m.getContext('2d', { willReadFrequently: true })!;
  mc.setTransform(1 / pas, 0, 0, 1 / pas, -r.x / pas + 0.5, -r.y / pas + 0.5);
  mc.translate(vue.tx, vue.ty);
  mc.scale(vue.echelle, vue.echelle);
  mc.fillStyle = '#000';
  mc.fill(terres);
  const a = mc.getImageData(0, 0, nx, ny).data;
  const terre = new Uint8Array(nx * ny);
  for (let k = 0; k < nx * ny; k++) terre[k] = a[k * 4 + 3] > 100 ? 1 : 0;
  return { x0: r.x, y0: r.y, pas, nx, ny, v, terre };
}

type Pt = [number, number];

/** Isolignes d'un niveau (carrés marchants), en polylignes lissées. */
function isolignes(g: Grille, niveau: number): Pt[][] {
  const { nx, ny, v, pas, x0, y0 } = g;
  const val = (i: number, j: number) => v[j * nx + i];
  const point = new Map<string, Pt>();
  const voisins = new Map<string, string[]>();
  const arete = (id: string, ax: number, ay: number, bx: number, by: number, va: number, vb: number) => {
    if (!point.has(id)) {
      const f = vb === va ? 0.5 : (niveau - va) / (vb - va);
      point.set(id, [x0 + (ax + (bx - ax) * f) * pas, y0 + (ay + (by - ay) * f) * pas]);
    }
    return id;
  };
  const lier = (a: string, b: string) => {
    (voisins.get(a) ?? voisins.set(a, []).get(a)!).push(b);
    (voisins.get(b) ?? voisins.set(b, []).get(b)!).push(a);
  };
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const tl = val(i, j);
      const tr = val(i + 1, j);
      const br = val(i + 1, j + 1);
      const bl = val(i, j + 1);
      const cas = (tl >= niveau ? 8 : 0) | (tr >= niveau ? 4 : 0) | (br >= niveau ? 2 : 0) | (bl >= niveau ? 1 : 0);
      if (cas === 0 || cas === 15) continue;
      const haut = () => arete(`h${i},${j}`, i, j, i + 1, j, tl, tr);
      const droite = () => arete(`v${i + 1},${j}`, i + 1, j, i + 1, j + 1, tr, br);
      const bas = () => arete(`h${i},${j + 1}`, i, j + 1, i + 1, j + 1, bl, br);
      const gauche = () => arete(`v${i},${j}`, i, j, i, j + 1, tl, bl);
      const centre = (tl + tr + br + bl) / 4 >= niveau;
      switch (cas) {
        case 1: case 14: lier(gauche(), bas()); break;
        case 2: case 13: lier(bas(), droite()); break;
        case 3: case 12: lier(gauche(), droite()); break;
        case 4: case 11: lier(haut(), droite()); break;
        case 6: case 9: lier(haut(), bas()); break;
        case 7: case 8: lier(gauche(), haut()); break;
        case 5:
          if (centre) { lier(gauche(), haut()); lier(bas(), droite()); } else { lier(haut(), droite()); lier(gauche(), bas()); }
          break;
        case 10:
          if (centre) { lier(haut(), droite()); lier(gauche(), bas()); } else { lier(gauche(), haut()); lier(bas(), droite()); }
          break;
      }
    }
  }
  // Chaînage : on part des extrémités (bords de la grille) puis des boucles.
  const vus = new Set<string>();
  const lignes: Pt[][] = [];
  const suivre = (depart: string) => {
    const ids = [depart];
    vus.add(depart);
    let cour = depart;
    for (;;) {
      const suivant = (voisins.get(cour) ?? []).find((n) => !vus.has(n));
      if (!suivant) break;
      vus.add(suivant);
      ids.push(suivant);
      cour = suivant;
    }
    const pts = ids.map((id) => point.get(id)!);
    if ((voisins.get(depart) ?? []).includes(cour) && ids.length > 2) pts.push(pts[0]);
    if (pts.length > 2) lignes.push(lisser(pts, 2));
  };
  for (const [id, n] of voisins) if (n.length === 1 && !vus.has(id)) suivre(id);
  for (const id of voisins.keys()) if (!vus.has(id)) suivre(id);
  return lignes;
}

/** Lissage de Chaikin (les extrémités restent en place). */
function lisser(pts: Pt[], passes: number): Pt[] {
  let p = pts;
  for (let k = 0; k < passes; k++) {
    const o: Pt[] = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i];
      const [bx, by] = p[i + 1];
      o.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    o.push(p[p.length - 1]);
    p = o;
  }
  return p;
}

/** Une étiquette par zone d'une même bande, au point le plus éloigné de ses bords, sans chevauchement. */
function placerEtiquettes(ctx: CanvasRenderingContext2D, g: Grille, niveaux: number[], theme: DefTheme, r: Rect, taille: number, interdits: Rect[]): { texte: string; x: number; y: number; bande: number }[] {
  const posees: { texte: string; x: number; y: number; bande: number }[] = [];
  const { nx, ny, v, terre, pas } = g;
  const bandeDe = (x: number) => {
    let b = 0;
    while (b < niveaux.length && x >= niveaux[b]) b++;
    return b;
  };
  const bande = new Int16Array(nx * ny).fill(-1);
  for (let k = 0; k < nx * ny; k++) if (terre[k]) bande[k] = bandeDe(v[k]);
  const zone = new Int32Array(nx * ny).fill(-1);
  const minimum = Math.max(30, (70 * 70) / (pas * pas));
  const candidats: { texte: string; noeuds: number[]; prof: Int16Array; taille: number; bande: number }[] = [];
  let n = 0;
  for (let k0 = 0; k0 < nx * ny; k0++) {
    if (bande[k0] < 0 || zone[k0] >= 0) continue;
    const b = bande[k0];
    const noeuds: number[] = [];
    const pile = [k0];
    zone[k0] = n;
    while (pile.length) {
      const k = pile.pop()!;
      noeuds.push(k);
      const i = k % nx;
      const j = (k - i) / nx;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di;
        const jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const kk = jj * nx + ii;
        if (zone[kk] < 0 && bande[kk] === b) {
          zone[kk] = n;
          pile.push(kk);
        }
      }
    }
    const texte = theme.bande(b === 0 ? null : niveaux[b - 1], b === niveaux.length ? null : niveaux[b]);
    if (texte && noeuds.length >= minimum) {
      // Profondeur : distance (en nœuds) au bord de la zone, par propagation depuis les nœuds du bord.
      const prof = new Int16Array(nx * ny).fill(-1);
      let front: number[] = [];
      for (const k of noeuds) {
        const i = k % nx;
        const j = (k - i) / nx;
        const bord = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([di, dj]) => {
          const ii = i + di;
          const jj = j + dj;
          return ii < 0 || jj < 0 || ii >= nx || jj >= ny || zone[jj * nx + ii] !== n;
        });
        if (bord) {
          prof[k] = 0;
          front.push(k);
        }
      }
      while (front.length) {
        const suivant: number[] = [];
        for (const k of front) {
          const i = k % nx;
          const j = (k - i) / nx;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const ii = i + di;
            const jj = j + dj;
            if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
            const kk = jj * nx + ii;
            if (zone[kk] === n && prof[kk] < 0) {
              prof[kk] = prof[k] + 1;
              suivant.push(kk);
            }
          }
        }
        front = suivant;
      }
      candidats.push({ texte, noeuds, prof, taille: noeuds.length, bande: b });
    }
    n++;
  }
  // Les plus grandes zones d'abord : leurs étiquettes passent avant celles des petites.
  candidats.sort((a, b) => b.taille - a.taille);
  const police = Math.round(17 * taille);
  ctx.font = `bold ${police}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const pris = [...interdits];
  for (const c of candidats.slice(0, 14)) {
    const lw = ctx.measureText(c.texte).width + 16 * taille;
    const lh = police + 10 * taille;
    const ordre = [...c.noeuds].sort((a, b) => c.prof[b] - c.prof[a]).slice(0, 60);
    for (const k of ordre) {
      if (c.prof[k] < 2) break;
      const i = k % nx;
      const j = (k - i) / nx;
      const x = g.x0 + i * pas;
      const y = g.y0 + j * pas;
      const boite = { x: x - lw / 2, y: y - lh / 2, w: lw, h: lh };
      if (boite.x < r.x + 2 || boite.y < r.y + 2 || boite.x + lw > r.x + r.w - 2 || boite.y + lh > r.y + r.h - 2) continue;
      if (pris.some((p) => p.x < boite.x + boite.w + 4 && boite.x < p.x + p.w + 4 && p.y < boite.y + boite.h + 3 && boite.y < p.y + p.h + 3)) continue;
      pris.push(boite);
      ctx.fillStyle = 'rgba(28,24,30,0.86)';
      ctx.beginPath();
      ctx.roundRect(boite.x, boite.y, lw, lh, 6 * taille);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(c.texte, x, y + 1);
      posees.push({ texte: c.texte, x, y, bande: c.bande });
      break;
    }
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  return posees;
}

// ── Planche ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface GeoChamps {
  /** Limites intérieures (départements ; pixels monde). */
  departements: Path2D[];
  /** Zone coloriée (France, ou un département). */
  terres: Path2D;
  /** Cadre de la zone (pixels monde). */
  boite: Boite;
  /** Terres autour de la zone (pays et départements voisins), en gris foncé. */
  voisins?: Path2D[];
  /** Rayon du lissage (km). */
  sigmaKm: number;
  /** Villes repères (point et nom). */
  villes?: { nom: string; lat: number; lon: number }[];
}

export interface ParamsPlancheChamps {
  ctx: CanvasRenderingContext2D;
  largeur: number;
  hauteur: number;
  theme: ThemeChamp;
  jours: { iso: string; points: PointChampJour[] | null }[];
  titre: [string, string];
  geo: GeoChamps;
  /** Ligne du bas (source). */
  source: string;
  /** Prévisions de la veille du premier jour : sert à la flèche de tendance du thème « Résumé » (absentes : pas de flèche sur la première carte). */
  veille?: PointChampJour[] | null;
  /** Rempli pendant le dessin : ce qui est écrit sur chaque carte, un tableau par jour. */
  journal?: EcritCarte[][];
}

const POLICE = "Impact, 'Arial Narrow Bold', 'Arial Black', sans-serif";
const VIOLET = '#3b2a8a';

/** Texte centré, réduit pour tenir dans `largeurMax`. */
export function texteAjuste(ctx: CanvasRenderingContext2D, texte: string, x: number, y: number, taille: number, largeurMax: number, police = POLICE, graisse = '') {
  let t = Math.round(taille);
  ctx.font = `${graisse} ${t}px ${police}`;
  while (ctx.measureText(texte).width > largeurMax && t > 12) {
    t -= 1;
    ctx.font = `${graisse} ${t}px ${police}`;
  }
  ctx.fillText(texte, x, y);
}

export function fondCiel(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2c69c9');
  g.addColorStop(0.5, '#5b9fe8');
  g.addColorStop(1, '#2a63c2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Quelques nuages flous.
  for (const [fx, fy, r] of [[0.15, 0.3, 0.22], [0.85, 0.42, 0.26], [0.3, 0.72, 0.24], [0.8, 0.88, 0.2]]) {
    const x = fx * W;
    const y = fy * H;
    const R = r * W;
    const n = ctx.createRadialGradient(x, y, 0, x, y, R);
    n.addColorStop(0, 'rgba(255,255,255,0.32)');
    n.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = n;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1.6, 0.6);
    ctx.translate(-x, -y);
    ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
    ctx.restore();
  }
}

/** Hauteur du bandeau rouge pour une image de hauteur H. */
export const hauteurBandeau = (H: number) => Math.round(Math.min(200, Math.max(130, H * 0.1)));

/** Bandeau rouge du titre (deux lignes). */
export function bandeau(ctx: CanvasRenderingContext2D, W: number, hb: number, titre: [string, string]) {
  const gb = ctx.createLinearGradient(0, 0, 0, hb);
  gb.addColorStop(0, '#f2423a');
  gb.addColorStop(1, '#c9151c');
  ctx.fillStyle = gb;
  ctx.fillRect(0, 0, W, hb);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, hb, W, 6);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(80,0,0,0.6)';
  ctx.shadowOffsetY = 3;
  ctx.shadowBlur = 4;
  ctx.fillStyle = '#ffffff';
  if (titre[0]) {
    texteAjuste(ctx, titre[0], W / 2, hb * 0.44, hb * 0.34, W - 50);
    texteAjuste(ctx, titre[1], W / 2, hb * 0.86, hb * 0.3, W - 50);
  } else {
    // Une seule ligne (résumé de la France) : les dates, centrées et plus grandes.
    texteAjuste(ctx, titre[1], W / 2, hb * 0.67, hb * 0.4, W - 50);
  }
  ctx.restore();
}

/** Pied de page : site et source. */
export const HAUTEUR_PIED = 50;
export function pied(ctx: CanvasRenderingContext2D, W: number, H: number, source: string) {
  const hp = HAUTEUR_PIED;
  ctx.fillStyle = 'rgba(8,24,60,0.55)';
  ctx.fillRect(0, H - hp, W, hp);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('www.alertes-meteo.com', 20, H - hp / 2 + 9);
  ctx.textAlign = 'right';
  ctx.font = '19px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(source, W - 20, H - hp / 2 + 7);
  ctx.textAlign = 'left';
}

export const HAUTEUR_ECHELLE = 108;

export function echelleCouleurs(ctx: CanvasRenderingContext2D, idTheme: ThemeChamp, r: Rect) {
  const theme = THEMES_CHAMPS[idTheme];
  ctx.fillStyle = 'rgba(12,14,30,0.88)';
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  texteAjuste(ctx, theme.legende, r.x + r.w / 2, r.y + 32, 26, r.w - 40, 'Arial, sans-serif', 'bold');
  const x0 = r.x + 36;
  const x1 = r.x + r.w - 36;
  const yb = r.y + 46;
  const hb = 22;
  const [min, max] = theme.echelle;
  const pos = (v: number) => (theme.log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min));
  for (let x = x0; x <= x1; x++) {
    const f = (x - x0) / (x1 - x0);
    const v = theme.log ? min * (max / min) ** f : min + f * (max - min);
    const [cr, cg, cb] = couleurChamp(theme, v);
    ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
    ctx.fillRect(x, yb, 1.5, hb);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x0, yb, x1 - x0, hb, hb / 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px Arial, sans-serif';
  for (const gr of theme.graduations) ctx.fillText(String(gr), x0 + pos(gr) * (x1 - x0), yb + hb + 24);
  ctx.textAlign = 'left';
}

// ── Thème « Résumé » : rafales fortes, températures de l'après-midi et gel par-dessus la pluie ─────────────────────────────

/** Rafale (km/h) à partir de laquelle la valeur est écrite sur la carte du résumé. */
export const SEUIL_RAFALE_RESUME = 80;
/** Écart des moyennes (°C) en dessous duquel les températures sont dites stables. */
const SEUIL_TENDANCE = 1;
/** Latitude qui sépare le Nord du Sud de la France. */
const LATITUDE_NORD_SUD = 46.5;
/** Gel le matin (minimale à 0°C ou moins) sur plus de 3 départements : « GEL » est écrit sur la carte. */
const DEPARTEMENTS_GEL = 3;

/** Température de l'après-midi d'un point (à défaut, la maxi du jour). */
const tempApresMidi = (p: PointChampJour) => p.tap ?? p.tx;

function moyenne(points: PointChampJour[]): number | null {
  const v = points.map(tempApresMidi).filter((x): x is number => x != null && Number.isFinite(x));
  return v.length >= 3 ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/** Zone assez étendue (la France) pour être coupée en Nord et Sud ; un département garde une seule moyenne. */
/** Carte de la France entière (une région comme la Nouvelle-Aquitaine s'étend sur 4,5° de latitude, la France sur plus de 8°) : seule elle a Nord / Sud et « GEL ». */
const estNational = (points: PointChampJour[]) => {
  const lats = points.map((p) => p.lat);
  return lats.length > 0 && Math.max(...lats) - Math.min(...lats) >= 5;
};

/** Moyennes de la température de l'après-midi : Nord et Sud de la France, ou une seule ligne pour un département. */
export function moyennesApresMidi(points: PointChampJour[] | null | undefined): { lib: string; v: number | null }[] {
  const pts = points ?? [];
  if (!estNational(pts)) return [{ lib: 'Moyenne', v: moyenne(pts) }];
  return [
    { lib: 'Nord', v: moyenne(pts.filter((p) => p.lat >= LATITUDE_NORD_SUD)) },
    { lib: 'Sud', v: moyenne(pts.filter((p) => p.lat < LATITUDE_NORD_SUD)) },
  ];
}


/** Flèche pleine centrée en (cx, cy), de côté `s` : haut, bas ou (stable) vers la droite. */
function fleche(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, sens: 'haut' | 'bas' | 'stable', couleur: string) {
  ctx.save();
  ctx.translate(cx, cy);
  if (sens === 'bas') ctx.rotate(Math.PI);
  else if (sens === 'stable') ctx.rotate(Math.PI / 2);
  const h = s / 2;
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.lineTo(h * 0.95, -h * 0.05);
  ctx.lineTo(h * 0.38, -h * 0.05);
  ctx.lineTo(h * 0.38, h);
  ctx.lineTo(-h * 0.38, h);
  ctx.lineTo(-h * 0.38, -h * 0.05);
  ctx.lineTo(-h * 0.95, -h * 0.05);
  ctx.closePath();
  ctx.fillStyle = couleur;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.stroke();
  ctx.restore();
}

const seChevauchent = (a: Rect, b: Rect, marge = 4) => a.x < b.x + b.w + marge && b.x < a.x + a.w + marge && a.y < b.y + b.h + marge && b.y < a.y + a.h + marge;

/** Groupes de points voisins (moins de `km` l'un de l'autre, de proche en proche). */
function groupes(points: PointChampJour[], km: number): PointChampJour[][] {
  const reste = [...points];
  const o: PointChampJour[][] = [];
  while (reste.length) {
    const g = [reste.pop()!];
    for (let i = 0; i < g.length; i++) {
      for (let j = reste.length - 1; j >= 0; j--) {
        if (Math.hypot((reste[j].lat - g[i].lat) * 111, (reste[j].lon - g[i].lon) * 77) < km) g.push(...reste.splice(j, 1));
      }
    }
    o.push(g);
  }
  return o;
}

/**
 * Surcouche du résumé : « GEL » (plus de 3 départements gelés le matin), rafales de 80 km/h et plus écrites sur la carte, et en bas
 * à gauche la température moyenne de l'après-midi au Nord et au Sud avec une flèche de tendance sur la carte précédente (veille
 * pour la première). Renvoie les cadres à garder libres d'étiquettes de pluie et la fonction qui dessine le tout.
 */
function surcoucheResume(points: PointChampJour[] | null, vue: Vue, r: Rect, taille: number, avant: PointChampJour[] | null) {
  const pts = points ?? [];
  const national = estNational(pts);
  const marge = 8 * taille;
  const police1 = Math.round(16 * taille);
  const police2 = Math.round(23 * taille);
  const policeGel = Math.round(30 * taille);
  const dansLaCarte = (b: Rect) => b.x >= r.x + 2 && b.y >= r.y + 2 && b.x + b.w <= r.x + r.w - 2 && b.y + b.h <= r.y + r.h - 2;
  const mesure = (ctx: CanvasRenderingContext2D, texte: string, police: number, gras = true) => {
    ctx.font = `${gras ? 'bold ' : ''}${police}px Arial, sans-serif`;
    return ctx.measureText(texte).width;
  };

  // Températures : une ligne par zone (Nord, Sud), avec la tendance sur la carte précédente.
  const maintenant = moyennesApresMidi(pts);
  const precedent = moyennesApresMidi(avant);
  const lignes = maintenant
    .map((m, i) => {
      if (m.v == null) return null;
      const d = precedent[i]?.v != null ? m.v - precedent[i].v! : null;
      const sens: 'haut' | 'bas' | 'stable' | null = d == null ? null : d >= SEUIL_TENDANCE ? 'haut' : d <= -SEUIL_TENDANCE ? 'bas' : 'stable';
      return { texte: `${m.lib} ${Math.round(m.v)}°`, sens, d };
    })
    .filter((x): x is { texte: string; sens: 'haut' | 'bas' | 'stable' | null; d: number | null } => x != null);
  const hLigne = 32 * taille;
  const hEntete = 24 * taille;
  const hEncart = lignes.length ? hEntete + lignes.length * hLigne + 8 * taille : 0;
  const wFleche = 32 * taille;

  const mesureEncart = (ctx: CanvasRenderingContext2D) => {
    const lt = mesure(ctx, 'T° max', police1, false);
    const ll = Math.max(0, ...lignes.map((l) => mesure(ctx, l.texte, police2)));
    return Math.max(lt, ll + wFleche) + 24 * taille;
  };
  const boiteEncart = (ctx: CanvasRenderingContext2D): Rect | null => (lignes.length ? { x: r.x + marge, y: r.y + r.h - hEncart - marge, w: mesureEncart(ctx), h: hEncart } : null);

  // « GEL » : matin gelé en plaine (points de la France, tous à 500 m ou moins) sur plus de 3 départements.
  const gelees = national ? pts.filter((p) => p.tn != null && p.tn <= 0) : [];
  const etiquettesGel: { x: number; y: number; codes: string[] }[] = [];
  if (gelees.length > DEPARTEMENTS_GEL) {
    for (const g of groupes(gelees, 230)) {
      if (g.length < 2) continue;
      const centre = g.map((p) => versEcran(versMonde(p.lat, p.lon), vue));
      etiquettesGel.push({ x: centre.reduce((s, c) => s + c.x, 0) / centre.length, y: centre.reduce((s, c) => s + c.y, 0) / centre.length, codes: g.map((p) => p.code) });
    }
  }

  return {
    /** Cadres à garder libres d'étiquettes de pluie ; `ctx` sert à mesurer les textes. */
    /** Lignes de températures écrites en bas à gauche. */
    lignes,
    reserver(ctx: CanvasRenderingContext2D): Rect[] {
      const o: Rect[] = [];
      const e = boiteEncart(ctx);
      if (e) o.push(e);
      this.gel = [];
      for (const p of etiquettesGel) {
        const w = mesure(ctx, 'GEL', policeGel) + 30 * taille;
        const b = { x: p.x - w / 2, y: p.y - 22 * taille, w, h: 44 * taille };
        if (dansLaCarte(b) && !(e && seChevauchent(b, e)) && !this.gel.some((x) => seChevauchent(b, x.b, 40 * taille))) this.gel.push({ b, codes: p.codes });
      }
      o.push(...this.gel.map((x) => x.b));
      // Rafales de 80 km/h et plus : valeur écrite au point du département, les plus fortes d'abord, sans chevaucher le reste.
      this.rafales = [];
      // Îles (Belle-Île, Ouessant…) : leur rafale, à part de celle du département, est ajoutée « Loc. » quand elle est nettement plus forte.
      const plusForte = (p: PointChampJour) => Math.max(p.rafale ?? -1, p.rafaleIles ?? -1);
      const fortes = pts.filter((p) => plusForte(p) >= SEUIL_RAFALE_RESUME).sort((a, b) => plusForte(b) - plusForte(a));
      for (const p of fortes) {
        const e2 = versEcran(versMonde(p.lat, p.lon), vue);
        // Arrondi au 5 le plus proche (114 donne 115, et non plus 120).
        const cinq = (x: number | null | undefined) => (x == null ? null : Math.round(x / 5) * 5);
        const terre = cinq(p.rafale);
        const loc = texteRafaleIles(terre, cinq(p.rafaleIles));
        const v = terre ?? cinq(p.rafaleIles)!;
        const texte = loc && terre != null ? `${terre} km/h, ${loc}` : `${loc ?? v} km/h`;
        const w = mesure(ctx, texte, Math.round(19 * taille)) + 18 * taille;
        const b = { x: e2.x - w / 2, y: e2.y - 16 * taille, w, h: 32 * taille };
        if (!dansLaCarte(b) || o.some((x) => seChevauchent(b, x, 6)) || this.rafales.some((x) => seChevauchent(b, x.b, 6))) continue;
        this.rafales.push({ b, v, texte, code: p.code });
        if (this.rafales.length >= 9) break;
      }
      o.push(...this.rafales.map((x) => x.b));
      return o;
    },
    gel: [] as { b: Rect; codes: string[] }[],
    rafales: [] as { b: Rect; v: number; texte: string; code: string }[],
    dessiner(ctx: CanvasRenderingContext2D) {
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      // GEL.
      for (const { b } of this.gel) {
        ctx.fillStyle = 'rgba(190,232,255,0.96)';
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 10 * taille);
        ctx.fill();
        ctx.lineWidth = 3 * taille;
        ctx.strokeStyle = '#2f7fe6';
        ctx.stroke();
        ctx.fillStyle = '#0a3a78';
        ctx.font = `bold ${policeGel}px Arial, sans-serif`;
        ctx.fillText('GEL', b.x + b.w / 2, b.y + b.h / 2 + 1);
      }
      // Rafales : capsule sombre cerclée de la couleur de l'échelle des rafales.
      for (const { b, v, texte } of this.rafales) {
        const [cr, cg, cb] = couleurChamp(THEMES_CHAMPS.rafales, v);
        ctx.fillStyle = 'rgba(28,24,30,0.92)';
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, b.h / 2);
        ctx.fill();
        ctx.lineWidth = 3.5 * taille;
        ctx.strokeStyle = `rgb(${cr},${cg},${cb})`;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${Math.round(19 * taille)}px Arial, sans-serif`;
        ctx.fillText(texte, b.x + b.w / 2, b.y + b.h / 2 + 1);
      }
      // Températures de l'après-midi, Nord et Sud.
      const e = boiteEncart(ctx);
      if (e) {
        ctx.fillStyle = 'rgba(12,14,30,0.9)';
        ctx.beginPath();
        ctx.roundRect(e.x, e.y, e.w, e.h, 9 * taille);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.fillStyle = '#c9d1e2';
        ctx.font = `${police1}px Arial, sans-serif`;
        ctx.fillText('T° max', e.x + 12 * taille, e.y + hEntete * 0.62);
        lignes.forEach((l, i) => {
          const yc = e.y + hEntete + hLigne * (i + 0.5);
          if (l.sens) fleche(ctx, e.x + 12 * taille + wFleche / 2 - 4 * taille, yc, 26 * taille, l.sens, l.sens === 'haut' ? '#e8412c' : l.sens === 'bas' ? '#2f7fe6' : '#9aa3b2');
          const x = e.x + 12 * taille + (l.sens ? wFleche : 0);
          ctx.fillStyle = '#ffffff';
          ctx.font = `bold ${police2}px Arial, sans-serif`;
          ctx.fillText(l.texte, x, yc + 1);
        });
      }
      ctx.restore();
    },
  };
}

// ── Thème « Résumé » : pictos des cartes sans pluie et flocons de montagne ───────────────────────────────────────────────

/** Carte « vierge » : moins de cette part des points avec de la pluie. */
const PART_PLUIE_VIERGE = 0.1;
/** Carte en partie arrosée : un quart de la zone reçoit un picto si au moins cette part de ses points est sèche. */
const PART_SECHE_QUART = 0.7;
/** Neige (cm) à partir de laquelle un flocon est posé. */
export const SEUIL_FLOCON = 1;
const FICHIER_FLOCON = '/pictos-alertes/neige-flocon-seul.svg?v=7';

const images = new Map<string, HTMLImageElement>();
const fichierPicto = (picto: string) => cheminPictoImage(picto.replace(/^am:/, 'ap:'));

/** Charge les images des pictos avant de dessiner (le dessin du canevas est immédiat) ; une image manquante est simplement omise. */
export async function prechargerPictos(points: (PointChampJour[] | null | undefined)[]): Promise<void> {
  const fichiers = new Set([FICHIER_FLOCON]);
  for (const liste of points) for (const p of liste ?? []) {
    const f = p.picto ? fichierPicto(p.picto) : undefined;
    if (f) fichiers.add(f);
  }
  await Promise.all(
    [...fichiers].filter((f) => !images.has(f)).map(
      (f) => new Promise<void>((fin) => {
        const img = new Image();
        img.onload = () => {
          images.set(f, img);
          fin();
        };
        img.onerror = () => fin();
        img.src = f;
      })
    )
  );
}

/**
 * Un picto par quart de la zone (NO, NE, SO, SE) : sur une carte presque sans pluie, dans chaque quart ; sur une carte en partie
 * arrosée, seulement dans les quarts surtout secs, posé sur un point sec et jamais sur un point où il pleut (les zones vides
 * de la carte ne restent pas blanches). `occupes` : encadrés à ne jamais
 * couvrir ; `reperes` : noms des villes, évités si possible (sur une carte basse, celle d'un département, il n'y a souvent pas d'autre place).
 */
function pictosCarteVierge(ctx: CanvasRenderingContext2D, points: PointChampJour[], vue: Vue, r: Rect, taille: number, occupes: Rect[], reperes: Rect[], terres: Path2D): void {
  // Seulement les points sur le territoire coloré (quelques communes de montagne ont la position d'un point de grille voisin, hors de la zone).
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const surLaZone = (p: PointChampJour) => {
    const m = versMonde(p.lat, p.lon);
    return ctx.isPointInPath(terres, m.x, m.y);
  };
  const connus = points.filter((p) => p.picto && surLaZone(p));
  ctx.restore();
  if (!connus.length) return;
  const sec = (p: PointChampJour) => (p.pluie ?? 0) < THEME_PLUIE.sec!;
  const vierge = points.filter((p) => !sec(p)).length < points.length * PART_PLUIE_VIERGE;
  // Points arrosés à l'écran : un picto ne se pose jamais dessus.
  const arroses = vierge ? [] : points.filter((p) => !sec(p)).map((p) => versEcran(versMonde(p.lat, p.lon), vue));
  const milieu = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
  const latMilieu = milieu(connus.map((p) => p.lat));
  const lonMilieu = milieu(connus.map((p) => p.lon));
  // Taille du picto : bornée par la hauteur de la carte (les cartes d'un département sont des bandes basses).
  const coteMax = Math.min(78 * taille, r.h * 0.42);
  for (const [nord, est] of [[true, false], [true, true], [false, false], [false, true]]) {
    // La Corse ne tire pas le quart sud-est vers la mer.
    const tousQuart = connus.filter((p) => (p.lat >= latMilieu) === nord && (p.lon >= lonMilieu) === est && !(p.lon > 8.3 && p.lat < 43.3));
    const quart = vierge ? tousQuart : tousQuart.filter(sec);
    if (!quart.length || (!vierge && (quart.length < 3 || quart.length < tousQuart.length * PART_SECHE_QUART))) continue;
    const comptes = new Map<string, number>();
    for (const p of quart) comptes.set(p.picto!, (comptes.get(p.picto!) ?? 0) + 1);
    const picto = [...comptes.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const img = images.get(fichierPicto(picto) ?? '');
    if (!img) continue;
    const lat = quart.reduce((s, p) => s + p.lat, 0) / quart.length;
    const lon = quart.reduce((s, p) => s + p.lon, 0) / quart.length;
    // Au plus près du centre du quart, sur un point du territoire qui laisse le picto libre.
    const places = [...quart].sort((a, b) => Math.hypot(a.lat - lat, (a.lon - lon) * 0.7) - Math.hypot(b.lat - lat, (b.lon - lon) * 0.7));
    // Essais du plus confortable au plus serré : grand picto hors des noms de villes, puis plus petit, puis sur un nom de ville.
    const essais: [number, boolean][] = [[1, true], [0.8, true], [0.65, true], [1, false], [0.8, false], [0.65, false]];
    essais.some(([k, eviterReperes]) => {
      const cote = coteMax * k;
      for (const p of places) {
        const e = versEcran(versMonde(p.lat, p.lon), vue);
        const b = { x: e.x - cote / 2, y: e.y - cote / 2, w: cote, h: cote };
        // Le picto peut dépasser un peu du point (bord de la carte) : on le ramène dedans.
        b.x = Math.min(Math.max(b.x, r.x + 2), r.x + r.w - 2 - cote);
        b.y = Math.min(Math.max(b.y, r.y + 2), r.y + r.h - 2 - cote);
        if (occupes.some((o) => seChevauchent(b, o)) || (eviterReperes && reperes.some((o) => seChevauchent(b, o, 0)))) continue;
        const marge = cote * 0.25;
        if (arroses.some((a) => a.x > b.x - marge && a.x < b.x + b.w + marge && a.y > b.y - marge && a.y < b.y + b.h + marge)) continue;
        ctx.drawImage(img, b.x, b.y, b.w, b.h);
        occupes.push(b);
        return true;
      }
      return false;
    });
  }
}

/** Petits flocons là où il neige : un par massif (le point le plus enneigé d'abord). Renvoie leurs cadres et la fonction de dessin. */
function floconsNeige(points: PointChampJour[], vue: Vue, r: Rect, taille: number, occupes: Rect[]) {
  const cote = 34 * taille;
  const neiges = points.flatMap((p) => (p.flocon && p.flocon.neige >= SEUIL_FLOCON ? [{ ...p.flocon, code: p.code }] : [])).sort((a, b) => b.neige - a.neige);
  const cadres: Rect[] = [];
  const codes: string[] = [];
  const cm: number[] = [];
  for (const f of neiges) {
    const e = versEcran(versMonde(f.lat, f.lon), vue);
    const b = { x: e.x - cote / 2, y: e.y - cote / 2, w: cote, h: cote };
    if (b.x < r.x + 2 || b.y < r.y + 2 || b.x + b.w > r.x + r.w - 2 || b.y + b.h > r.y + r.h - 2) continue;
    if (occupes.some((o) => seChevauchent(b, o)) || cadres.some((o) => seChevauchent(b, o, 22 * taille))) continue;
    cadres.push(b);
    codes.push(f.code);
    cm.push(f.neige);
    if (cadres.length >= 8) break;
  }
  return {
    cadres,
    codes,
    /** Neige prévue (cm) de chaque flocon. */
    cm,
    dessiner(ctx: CanvasRenderingContext2D) {
      const img = images.get(FICHIER_FLOCON);
      for (const b of cadres) {
        ctx.beginPath();
        ctx.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(16,44,104,0.92)';
        ctx.fill();
        ctx.lineWidth = 2 * taille;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        if (img) ctx.drawImage(img, b.x + b.w * 0.08, b.y + b.h * 0.08, b.w * 0.84, b.h * 0.84);
      }
    },
  };
}

/** Nom court d'une ville repère. */
const nomCourt = (nom: string) => nom.replace('Font-Romeu-Odeillo-Via', 'Font-Romeu').replace(/^Saint-/, 'St-').replace(/-sur-Mer$/, '');

/**
 * Une carte : terres voisines, champ coloré sur la zone, isolignes, limites, villes repères, étiquettes de fourchette, puis le jour.
 * `jour` : étiquette violette dans un coin (null : aucune).
 */
export function carteChamp(ctx: CanvasRenderingContext2D, idTheme: ThemeChamp, niveaux: number[], points: PointChampJour[] | null, iso: string, r: Rect, geo: GeoChamps, coinJour: 'gauche' | 'droite' | null, avant: PointChampJour[] | null = null, ecrits?: EcritCarte[]) {
  const theme = THEMES_CHAMPS[idTheme];
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  const vue = ajusterVue(geo.boite, { gauche: r.x, haut: r.y, droite: r.x + r.w, bas: r.y + r.h }, geo.voisins ? 0.02 : 0.015);
  const taille = Math.min(1.35, Math.max(0.75, Math.min(r.w, r.h * 1.1) / 520));
  const pas = 5;
  const g = points ? calculerGrille(points, theme, vue, r, pas, geo.terres, geo.sigmaKm) : null;
  const versVue = () => {
    ctx.translate(vue.tx, vue.ty);
    ctx.scale(vue.echelle, vue.echelle);
  };
  if (geo.voisins) {
    ctx.save();
    versVue();
    ctx.fillStyle = '#2b2d38';
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1 / vue.echelle;
    for (const v of geo.voisins) {
      ctx.fill(v);
      ctx.stroke(v);
    }
    ctx.restore();
  }
  // Étiquette du jour (violette, dans un coin) : réservée avant les étiquettes de fourchette.
  ctx.font = `${Math.round(30 * taille)}px ${POLICE}`;
  const texteJour = jourCourt(iso);
  const lj = ctx.measureText(texteJour).width + 28 * taille;
  const hj = 48 * taille;
  const boiteJour = coinJour ? { x: coinJour === 'gauche' ? r.x : r.x + r.w - lj, y: r.y, w: lj, h: hj } : null;
  if (g) {
    const img = document.createElement('canvas');
    img.width = g.nx;
    img.height = g.ny;
    const ic = img.getContext('2d')!;
    const data = ic.createImageData(g.nx, g.ny);
    for (let k = 0; k < g.nx * g.ny; k++) {
      const [cr, cg, cb] = couleurChamp(theme, g.v[k]);
      data.data[k * 4] = cr;
      data.data[k * 4 + 1] = cg;
      data.data[k * 4 + 2] = cb;
      data.data[k * 4 + 3] = 255;
    }
    ic.putImageData(data, 0, 0);
    // Champ découpé sur la zone.
    ctx.save();
    versVue();
    ctx.clip(geo.terres);
    ctx.scale(1 / vue.echelle, 1 / vue.echelle);
    ctx.translate(-vue.tx, -vue.ty);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, r.x - pas / 2, r.y - pas / 2, g.nx * pas, g.ny * pas);
    // Isolignes : liseré sombre discret puis trait blanc.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const niveau of niveaux) {
      for (const ligne of isolignes(g, niveau)) {
        ctx.beginPath();
        ligne.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.lineWidth = 5 * taille;
        ctx.strokeStyle = 'rgba(60,20,20,0.25)';
        ctx.stroke();
        ctx.lineWidth = 2.8 * taille;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  // Limites intérieures et contour de la zone.
  ctx.save();
  versVue();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(20,10,10,0.32)';
  ctx.lineWidth = 0.6 / vue.echelle;
  for (const d of geo.departements) ctx.stroke(d);
  ctx.strokeStyle = 'rgba(10,5,5,0.9)';
  ctx.lineWidth = 1.6 / vue.echelle;
  ctx.stroke(geo.terres);
  ctx.restore();
  // Villes repères : point blanc et nom, réservés avant les étiquettes.
  const interdits: Rect[] = boiteJour ? [boiteJour] : [];
  const boitesReperes: Rect[] = [];
  const reperes: { x: number; y: number; nom: string; gauche: boolean }[] = [];
  ctx.font = `bold ${Math.round(18 * taille)}px Arial, sans-serif`;
  for (const v of geo.villes ?? []) {
    const e = versEcran(versMonde(v.lat, v.lon), vue);
    const nom = nomCourt(v.nom);
    const l = ctx.measureText(nom).width;
    const gauche = e.x + l + 14 * taille > r.x + r.w - 6;
    reperes.push({ x: e.x, y: e.y, nom, gauche });
    const b = { x: gauche ? e.x - l - 14 * taille : e.x - 6 * taille, y: e.y - 12 * taille, w: l + 20 * taille, h: 24 * taille };
    interdits.push(b);
    boitesReperes.push(b);
  }
  // Résumé : pastilles de rafales et encarts du bas, gardés libres d'étiquettes de pluie.
  const resume = idTheme === 'resume' && g ? surcoucheResume(points, vue, r, taille, avant) : null;
  if (resume) interdits.push(...resume.reserver(ctx));
  const flocons = resume ? floconsNeige(points!, vue, r, taille, interdits) : null;
  if (flocons) interdits.push(...flocons.cadres);
  const bandes = g ? placerEtiquettes(ctx, g, niveaux, theme, r, taille, interdits) : [];
  if (!g) {
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText('Prévision indisponible', r.x + r.w / 2, r.y + r.h / 2);
    ctx.textAlign = 'left';
  }
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const p of reperes) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5 * taille, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#111';
    ctx.stroke();
    ctx.font = `bold ${Math.round(18 * taille)}px Arial, sans-serif`;
    ctx.textAlign = p.gauche ? 'right' : 'left';
    const tx = p.gauche ? p.x - 9 * taille : p.x + 9 * taille;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(p.nom, tx, p.y);
    ctx.fillText(p.nom, tx, p.y);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  resume?.dessiner(ctx);
  flocons?.dessiner(ctx);
  if (ecrits && points) {
    // Points à l'écran : une étiquette est rattachée aux départements (ou points) les plus proches de l'endroit où elle est écrite.
    const ecran = points.map((p) => ({ code: p.code, ...versEcran(versMonde(p.lat, p.lon), vue) }));
    const proches = (x: number, y: number) => [...ecran].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, 3).map((e) => e.code);
    resume?.lignes.forEach((l, i) => ecrits.push({ genre: 'temperature', texte: l.texte, lieux: [], sens: l.sens, rang: -i }));
    for (const b of bandes) ecrits.push({ genre: 'bande', texte: b.texte, lieux: proches(b.x, b.y).slice(0, 1), rang: b.bande });
    for (const x of resume?.rafales ?? []) ecrits.push({ genre: 'rafale', texte: x.texte, lieux: [x.code], rang: x.v });
    for (const x of resume?.gel ?? []) ecrits.push({ genre: 'gel', texte: 'GEL', lieux: x.codes, rang: x.codes.length });
    flocons?.codes.forEach((c, i) => ecrits.push({ genre: 'neige', texte: `${Math.round(flocons.cm[i])} cm`, lieux: [c], rang: flocons.cm[i] }));
  }
  // Pictos du temps dans les zones sèches (toute la carte si elle est presque sans pluie), à l'écart de tout ce qui est déjà posé.
  if (resume) pictosCarteVierge(ctx, points!, vue, r, taille, interdits.filter((b) => !boitesReperes.includes(b)), boitesReperes, geo.terres);
  // Jour.
  if (boiteJour) {
    ctx.fillStyle = VIOLET;
    ctx.beginPath();
    ctx.roundRect(boiteJour.x, boiteJour.y, lj, hj, coinJour === 'gauche' ? [0, 0, 10 * taille, 0] : [0, 0, 0, 10 * taille]);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(30 * taille)}px ${POLICE}`;
    ctx.fillText(texteJour, boiteJour.x + lj / 2, boiteJour.y + hj / 2 + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
}

/** Niveaux des isolignes de toute la planche (valeurs extrêmes de tous les jours) : les mêmes lignes sur toutes les cartes. */
export function niveauxPlanche(idTheme: ThemeChamp, jours: ParamsPlancheChamps['jours']): number[] {
  const theme = THEMES_CHAMPS[idTheme];
  let min = Infinity;
  let max = -Infinity;
  for (const j of jours) {
    for (const p of j.points ?? []) {
      const v = theme.valeur(p);
      if (v == null || !Number.isFinite(v)) continue;
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
  }
  return Number.isFinite(min) ? theme.niveaux(min, max) : [];
}

/** Rapport largeur / hauteur de la zone à l'écran. */
export const rapportZone = (b: Boite) => (b.maxX - b.minX) / Math.max(1, b.maxY - b.minY);

/** Titre violet d'un cadre. */
export function titreCadre(ctx: CanvasRenderingContext2D, texte: string, r: Rect) {
  ctx.fillStyle = VIOLET;
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, [12, 12, 0, 0]);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  texteAjuste(ctx, texte, r.x + r.w / 2, r.y + r.h * 0.72, r.h * 0.6, r.w - 30);
  ctx.textAlign = 'left';
}

export function dessinerPlancheChamps({ ctx, largeur: W, hauteur: H, theme: idTheme, jours, titre, geo, source, veille, journal }: ParamsPlancheChamps) {
  if (journal) journal.splice(0, journal.length, ...jours.map(() => []));
  const theme = THEMES_CHAMPS[idTheme];
  const niveaux = niveauxPlanche(idTheme, jours);
  ctx.save();
  fondCiel(ctx, W, H);
  const hb = hauteurBandeau(H);
  bandeau(ctx, W, hb, titre);

  // Mise en page : une, deux ou quatre cartes par cadre, selon ce qui donne les plus grandes cartes (France : par deux ; département allongé : une par cadre ; image en paysage : toutes côte à côte).
  const pad = 20;
  // Résumé : ni échelle de couleurs ni titre de cadre (le bandeau donne les dates), donc des cartes plus grandes.
  const resume = idTheme === 'resume';
  const hl = resume ? 0 : HAUTEUR_ECHELLE;
  const hp = HAUTEUR_PIED;
  const ht = resume ? 0 : 56;
  const gapMin = 14;
  const nbGaps = (n: number) => n + (hl ? 2 : 1);
  const a = rapportZone(geo.boite) * (geo.voisins ? 1.05 : 1);
  const essai = (parCadre: number) => {
    const n = Math.ceil(jours.length / parCadre);
    const dispo = H - hb - 6 - hl - hp - nbGaps(n) * gapMin - n * ht;
    const lc = (W - 2 * pad) / parCadre;
    const hc = dispo / n;
    // Part de la hauteur disponible réellement occupée par les cartes (le reste serait du bleu vide).
    const hRaw = Math.min(Math.max(lc / a, lc * 0.5) * (geo.voisins ? 1.06 : 0.98), hc);
    return { parCadre, n, lc, hc, echelle: Math.min(lc / a, hc), dispo, remplissage: (n * hRaw) / dispo };
  };
  const essais = [4, 2, 1].filter((p) => p <= Math.max(1, jours.length)).map(essai);
  const meilleur = essais.reduce((m, e) => (e.echelle > m.echelle * 1.05 ? e : m));
  // Image haute (TikTok) ou large : si la plus grande carte laisse un grand vide, on prend la disposition qui remplit l'image
  // (une carte par ligne), pourvu que la carte ne rapetisse pas de plus d'un quart.
  const REMPLI = 0.88;
  const remplie = essais.filter((e) => e.remplissage >= REMPLI && e.echelle >= meilleur.echelle * 0.75).sort((x, y) => y.echelle - x.echelle)[0];
  const choix = meilleur.remplissage >= REMPLI || !remplie ? meilleur : remplie;
  const { parCadre, n, lc: largeurCarte, dispo } = choix;
  // Hauteur des cartes : la zone entière à la largeur disponible (un peu plus pour la France, qui est presque carrée), sans dépasser la place.
  const hCarte = Math.min(Math.max(largeurCarte / a, largeurCarte * 0.5) * (geo.voisins ? 1.06 : 0.98), dispo / n);
  const reste = dispo - n * hCarte;
  const gap = gapMin + reste / nbGaps(n);
  const cadres: (typeof jours)[] = [];
  for (let k = 0; k < jours.length; k += parCadre) cadres.push(jours.slice(k, k + parCadre));
  let y = hb + 6 + gap;
  if (!resume) {
    echelleCouleurs(ctx, idTheme, { x: pad, y, w: W - 2 * pad, h: hl });
    y += hl + gap;
  }
  for (const cadre of cadres) {
    if (!resume) {
      const nom = theme.court ?? theme.titre;
      const libelle = cadre.length === 1 ? `${nom} · ${jourLong(cadre[0].iso)}` : `${nom} ${plageCourte(cadre[0].iso, cadre[cadre.length - 1].iso)}`;
      titreCadre(ctx, libelle, { x: pad, y, w: W - 2 * pad, h: ht });
      y += ht;
    }
    ctx.fillStyle = '#0c0c12';
    ctx.beginPath();
    ctx.roundRect(pad, y, W - 2 * pad, hCarte, resume ? 12 : [0, 0, 12, 12]);
    ctx.fill();
    cadre.forEach((j, k) => {
      // Tendance : températures de la carte précédente (la veille du premier jour pour la première carte de la planche).
      const rang = jours.indexOf(j);
      const avant = resume ? (rang === 0 ? (veille ?? null) : jours[rang - 1].points) : null;
      carteChamp(ctx, idTheme, niveaux, j.points, j.iso, { x: pad + k * largeurCarte, y, w: largeurCarte, h: hCarte }, geo, k === 0 ? 'gauche' : 'droite', avant, journal?.[rang]);
    });
    y += hCarte + gap;
  }
  pied(ctx, W, H, source);
  ctx.restore();
}
