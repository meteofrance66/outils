/**
 * Éléments qui passent devant l'écran dans les vidéos (neige, pluie, feuilles, confettis…), dessinés au canevas.
 * Sans état : la position de chaque élément ne dépend que du temps, l'aperçu animé et la vidéo MP4 montrent donc exactement la même chose.
 */
export type TypeParticule =
  | 'neige'
  | 'pluie'
  | 'orage'
  | 'feuilles'
  | 'petales'
  | 'confettis'
  | 'coeurs'
  | 'paillettes'
  | 'braises'
  | 'brume'
  | 'bulles'
  | 'ballons'
  | 'notes'
  | 'vent'
  | 'feux';

export const PARTICULES: { id: TypeParticule; nom: string; icone: string }[] = [
  { id: 'neige', nom: 'Neige', icone: '❄️' },
  { id: 'pluie', nom: 'Pluie', icone: '🌧️' },
  { id: 'orage', nom: 'Orage (pluie et éclairs)', icone: '⛈️' },
  { id: 'feuilles', nom: 'Feuilles', icone: '🍂' },
  { id: 'petales', nom: 'Pétales', icone: '🌸' },
  { id: 'confettis', nom: 'Confettis', icone: '🎊' },
  { id: 'coeurs', nom: 'Cœurs', icone: '💗' },
  { id: 'paillettes', nom: 'Paillettes', icone: '✨' },
  { id: 'braises', nom: 'Braises', icone: '🔥' },
  { id: 'brume', nom: 'Brume', icone: '🌫️' },
  { id: 'bulles', nom: 'Bulles', icone: '🫧' },
  { id: 'ballons', nom: 'Ballons de foot', icone: '⚽' },
  { id: 'notes', nom: 'Notes de musique', icone: '🎵' },
  { id: 'vent', nom: 'Vent', icone: '🌬️' },
  { id: 'feux', nom: "Feux d'artifice", icone: '🎆' },
];

/** Hasard reproductible. */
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

interface Element_ {
  x: number;
  y: number;
  v: number;
  taille: number;
  phase: number;
  r: number;
  couleur: string;
}

const mod = (a: number, b: number) => ((a % b) + b) % b;

/** Nombre d'éléments de chaque sorte pour une image de 1080 px de côté, à intensité 1. */
const NOMBRE: Record<TypeParticule, number> = {
  neige: 140, pluie: 260, orage: 300, feuilles: 26, petales: 46, confettis: 90, coeurs: 26, paillettes: 60, braises: 70, brume: 9, bulles: 34, ballons: 7, notes: 18, vent: 16, feux: 4,
};

const COULEURS_PAR_DEFAUT: Partial<Record<TypeParticule, string[]>> = {
  feuilles: ['#d9822b', '#b5461b', '#e8b04a', '#8c3b12', '#c9a227'],
  petales: ['#ffc2d9', '#ff9ec4', '#ffffff', '#ffd6e7'],
  confettis: ['#ffd34d', '#ff5fa2', '#5fd3ff', '#ffffff', '#7dff7a', '#f2a93b'],
  coeurs: ['#ff4d6d', '#ff8fab', '#ffffff', '#c9184a'],
  paillettes: ['#fff6d0', '#ffd34d', '#ffffff'],
  braises: ['#ffb347', '#ff7b2e', '#ffd34d'],
  notes: ['#ffffff', '#ffd34d', '#9fe3ff'],
  feux: ['#ffd34d', '#ff5a4f', '#5fd3ff', '#ffffff', '#c792ff', '#7dff7a'],
};

/**
 * Prépare le dessin des éléments choisis pour une image `L` × `H`. `intensite` : 0,3 (quelques-uns) à 2 (beaucoup).
 * `palette` : couleurs du thème pour les confettis, cœurs et notes (sinon des couleurs par défaut).
 * Rend une fonction qui dessine l'instant `t` (secondes) sur un contexte 2D à la taille `L` × `H`.
 */
export function preparerParticules(types: TypeParticule[], L: number, H: number, intensite = 1, palette?: string[]) {
  const s = Math.min(L, H) / 1080;
  const surface = (L * H) / (1080 * 1080);
  const groupes = types.map((type, g) => {
    const r = hasard(1000 + g * 7919 + type.length * 31);
    const n = Math.max(type === 'brume' || type === 'ballons' || type === 'feux' ? 2 : 4, Math.round(NOMBRE[type] * intensite * Math.sqrt(surface) * (type === 'brume' || type === 'feux' ? 1 : surface > 1.5 ? 1.2 : 1)));
    const couleurs = (palette?.length && (type === 'confettis' || type === 'coeurs' || type === 'notes' || type === 'feux') ? palette : COULEURS_PAR_DEFAUT[type]) ?? ['#ffffff'];
    const elements: Element_[] = Array.from({ length: n }, () => ({
      x: r(),
      y: r(),
      v: r(),
      taille: r(),
      phase: r() * Math.PI * 2,
      r: r(),
      couleur: couleurs[Math.floor(r() * couleurs.length)],
    }));
    return { type, elements };
  });

  /** Position d'un élément qui tombe (v > 0) ou monte (v < 0), en boucle, avec un balancement. */
  const position = (e: Element_, t: number, vitesse: number, balancement: number, marge: number) => {
    const course = H + 2 * marge;
    const y = mod(e.y * course + vitesse * t, course) - marge;
    const x = mod(e.x * (L + 2 * marge) + Math.sin(t * (0.6 + e.r * 0.9) + e.phase) * balancement, L + 2 * marge) - marge;
    return { x, y };
  };

  function coeur(ctx: CanvasRenderingContext2D, r: number) {
    ctx.beginPath();
    ctx.moveTo(0, r * 0.9);
    ctx.bezierCurveTo(-r * 1.3, r * 0.1, -r * 0.9, -r * 0.9, 0, -r * 0.3);
    ctx.bezierCurveTo(r * 0.9, -r * 0.9, r * 1.3, r * 0.1, 0, r * 0.9);
    ctx.fill();
  }

  function feuille(ctx: CanvasRenderingContext2D, r: number) {
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.bezierCurveTo(r * 0.9, -r * 0.6, r * 0.8, r * 0.5, 0, r);
    ctx.bezierCurveTo(-r * 0.8, r * 0.5, -r * 0.9, -r * 0.6, 0, -r);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,30,8,0.6)';
    ctx.lineWidth = Math.max(1, r / 9);
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(0, r * 1.2);
    ctx.stroke();
  }

  function ballon(ctx: CanvasRenderingContext2D, r: number) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b1b1b';
    const penta = (cx: number, cy: number, rr: number, a0: number) => {
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const a = a0 + (k / 5) * Math.PI * 2;
        ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    };
    penta(0, 0, r * 0.36, -Math.PI / 2);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + Math.PI / 5 + (k / 5) * Math.PI * 2;
      penta(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98, r * 0.3, a + Math.PI / 5);
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = Math.max(1, r / 14);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  /** Éclair : zigzag lumineux, d'en haut vers le milieu de l'image. */
  function eclair(ctx: CanvasRenderingContext2D, x0: number, graine: number, alpha: number) {
    const r = hasard(graine);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#f4f8ff';
    ctx.shadowColor = '#bcd7ff';
    ctx.shadowBlur = 24 * s;
    ctx.lineWidth = 5 * s;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let x = x0;
    let y = -10;
    ctx.moveTo(x, y);
    while (y < H * 0.55) {
      x += (r() - 0.5) * 90 * s;
      y += (30 + r() * 50) * s;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  return function dessiner(ctx: CanvasRenderingContext2D, t: number) {
    ctx.save();
    for (const { type, elements } of groupes) {
      for (const e of elements) {
        switch (type) {
          case 'neige': {
            const rr = (2 + e.taille * 5.5) * s;
            const { x, y } = position(e, t, (45 + e.v * 85) * s, (18 + e.r * 30) * s, 20 * s);
            ctx.globalAlpha = 0.55 + e.taille * 0.45;
            const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
            g.addColorStop(0, 'rgba(255,255,255,1)');
            g.addColorStop(0.55, 'rgba(255,255,255,0.85)');
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(x, y, rr, 0, Math.PI * 2);
            ctx.fill();
            break;
          }
          case 'pluie':
          case 'orage': {
            const lg = (22 + e.taille * 30) * s;
            const vit = (950 + e.v * 650) * s;
            const { y } = position(e, t, vit, 0, lg + 10);
            // Pluie un peu oblique : la goutte se déplace dans le sens de sa traînée.
            const pente = 0.2;
            const x = mod(e.x * (L + H * pente) - pente * vit * t, L + H * pente);
            ctx.globalAlpha = 0.28 + e.taille * 0.35;
            ctx.strokeStyle = '#d6ecff';
            ctx.lineWidth = Math.max(1, (1.2 + e.r * 1.4) * s);
            ctx.beginPath();
            ctx.moveTo(x + pente * lg, y);
            ctx.lineTo(x, y + lg);
            ctx.stroke();
            break;
          }
          case 'feuilles': {
            const rr = (14 + e.taille * 16) * s;
            const { x, y } = position(e, t, (55 + e.v * 80) * s, (50 + e.r * 70) * s, rr * 2);
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(t * (0.8 + e.r * 1.6) * (e.r > 0.5 ? 1 : -1) + e.phase);
            ctx.scale(Math.cos(t * (1.5 + e.v * 2) + e.phase), 1);
            ctx.globalAlpha = 0.92;
            ctx.fillStyle = e.couleur;
            feuille(ctx, rr);
            ctx.restore();
            break;
          }
          case 'petales': {
            const rr = (6 + e.taille * 7) * s;
            const { x, y } = position(e, t, (35 + e.v * 55) * s, (40 + e.r * 60) * s, rr * 2);
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(t * (1 + e.r) + e.phase);
            ctx.scale(1, Math.abs(Math.cos(t * (2 + e.v * 2) + e.phase)) * 0.8 + 0.2);
            ctx.globalAlpha = 0.9;
            ctx.fillStyle = e.couleur;
            ctx.beginPath();
            ctx.ellipse(0, 0, rr, rr * 0.6, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            break;
          }
          case 'confettis': {
            const rr = (7 + e.taille * 7) * s;
            const { x, y } = position(e, t, (110 + e.v * 130) * s, (25 + e.r * 35) * s, rr * 2);
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(t * (2 + e.r * 4) + e.phase);
            ctx.scale(Math.cos(t * (4 + e.v * 5) + e.phase), 1);
            ctx.globalAlpha = 0.95;
            ctx.fillStyle = e.couleur;
            ctx.fillRect(-rr / 2, -rr / 4, rr, rr / 2);
            ctx.restore();
            break;
          }
          case 'coeurs': {
            const rr = (10 + e.taille * 14) * s;
            // Les cœurs montent doucement.
            const { x, y } = position(e, t, -(35 + e.v * 45) * s, (25 + e.r * 30) * s, rr * 2);
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(Math.sin(t * 1.3 + e.phase) * 0.3);
            ctx.globalAlpha = 0.75 + e.r * 0.25;
            ctx.fillStyle = e.couleur;
            coeur(ctx, rr);
            ctx.restore();
            break;
          }
          case 'paillettes': {
            // Scintillement sur place, avec une lente dérive vers le haut.
            const { x, y } = position(e, t, -(6 + e.v * 10) * s, 4 * s, 10 * s);
            const a = Math.max(0, Math.sin(t * (1.6 + e.r * 2.4) + e.phase));
            const rr = (5 + e.taille * 11) * s * (0.5 + a * 0.5);
            ctx.save();
            ctx.translate(x, y);
            ctx.globalAlpha = a * 0.95;
            ctx.fillStyle = e.couleur;
            ctx.shadowColor = e.couleur;
            ctx.shadowBlur = 10 * s;
            ctx.beginPath();
            ctx.moveTo(0, -rr);
            ctx.quadraticCurveTo(rr * 0.12, -rr * 0.12, rr, 0);
            ctx.quadraticCurveTo(rr * 0.12, rr * 0.12, 0, rr);
            ctx.quadraticCurveTo(-rr * 0.12, rr * 0.12, -rr, 0);
            ctx.quadraticCurveTo(-rr * 0.12, -rr * 0.12, 0, -rr);
            ctx.fill();
            ctx.restore();
            break;
          }
          case 'braises': {
            const rr = (1.6 + e.taille * 3.2) * s;
            const { x, y } = position(e, t, -(70 + e.v * 110) * s, (20 + e.r * 40) * s, 20 * s);
            ctx.save();
            ctx.globalAlpha = (0.5 + 0.5 * Math.abs(Math.sin(t * (5 + e.r * 6) + e.phase))) * Math.min(1, y / (H * 0.35) + 0.1);
            ctx.fillStyle = e.couleur;
            ctx.shadowColor = '#ff7b2e';
            ctx.shadowBlur = 12 * s;
            ctx.beginPath();
            ctx.arc(x, y, rr, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            break;
          }
          case 'brume': {
            const rr = (260 + e.taille * 260) * s;
            const vit = (18 + e.v * 22) * s * (e.r > 0.5 ? 1 : -1);
            const x = mod(e.x * (L + 2 * rr) + vit * t, L + 2 * rr) - rr;
            const y = H * (0.15 + e.y * 0.8);
            const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
            g.addColorStop(0, 'rgba(235,242,250,0.07)');
            g.addColorStop(1, 'rgba(235,242,250,0)');
            ctx.globalAlpha = 1;
            ctx.fillStyle = g;
            ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
            break;
          }
          case 'bulles': {
            const rr = (6 + e.taille * 16) * s;
            const { x, y } = position(e, t, -(40 + e.v * 60) * s, (14 + e.r * 20) * s, rr * 2);
            ctx.globalAlpha = 0.7;
            ctx.strokeStyle = 'rgba(255,255,255,0.85)';
            ctx.lineWidth = Math.max(1, 1.6 * s);
            ctx.beginPath();
            ctx.arc(x, y, rr, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = 'rgba(255,255,255,0.55)';
            ctx.beginPath();
            ctx.ellipse(x - rr * 0.35, y - rr * 0.4, rr * 0.25, rr * 0.15, -0.6, 0, Math.PI * 2);
            ctx.fill();
            break;
          }
          case 'ballons': {
            const rr = (26 + e.taille * 22) * s;
            const { x, y } = position(e, t, (70 + e.v * 70) * s, (40 + e.r * 50) * s, rr * 2);
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(t * (1.2 + e.r * 1.5) + e.phase);
            ctx.globalAlpha = 0.95;
            ctx.shadowColor = 'rgba(0,0,0,0.45)';
            ctx.shadowBlur = 10 * s;
            ballon(ctx, rr);
            ctx.restore();
            break;
          }
          case 'notes': {
            const rr = (28 + e.taille * 26) * s;
            const { x, y } = position(e, t, -(30 + e.v * 40) * s, (30 + e.r * 40) * s, rr * 2);
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(Math.sin(t * 1.4 + e.phase) * 0.35);
            ctx.globalAlpha = 0.85;
            ctx.fillStyle = e.couleur;
            ctx.shadowColor = 'rgba(0,0,0,0.4)';
            ctx.shadowBlur = 6 * s;
            ctx.font = `700 ${rr}px 'Segoe UI Symbol', 'DejaVu Sans', sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(e.r > 0.5 ? '♫' : '♪', 0, 0);
            ctx.restore();
            break;
          }
          case 'vent': {
            // Filet d'air qui traverse l'écran de gauche à droite en ondulant, plus visible en son milieu.
            const long = (160 + e.taille * 260) * s;
            const vit = (380 + e.v * 420) * s;
            const x0 = mod(e.x * (L + 2 * long) + vit * t, L + 2 * long) - long;
            const y0 = H * (0.06 + e.y * 0.88);
            const amp = (5 + e.r * 9) * s;
            const g = ctx.createLinearGradient(x0, 0, x0 + long, 0);
            g.addColorStop(0, 'rgba(255,255,255,0)');
            g.addColorStop(0.55, 'rgba(255,255,255,0.55)');
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.globalAlpha = 1;
            ctx.strokeStyle = g;
            ctx.lineWidth = Math.max(1, (1.4 + e.taille * 1.6) * s);
            ctx.lineCap = 'round';
            ctx.beginPath();
            for (let k = 0; k <= 16; k++) {
              const x = x0 + (long * k) / 16;
              const y = y0 + Math.sin(x / (70 * s) + t * 2.2 + e.phase) * amp;
              if (k) ctx.lineTo(x, y);
              else ctx.moveTo(x, y);
            }
            ctx.stroke();
            break;
          }
          case 'feux': {
            // Chaque emplacement tire une fusée à son rythme : montée, gerbe qui s'ouvre et retombe en s'éteignant.
            const periode = 2.4 + e.v * 1.6;
            const k = Math.floor((t + e.phase) / periode);
            const u = t + e.phase - k * periode;
            const r = hasard(k * 7907 + Math.round(e.r * 1e6));
            const bx = L * (0.1 + r() * 0.8);
            const by = H * (0.08 + r() * 0.3);
            const couleur = e.couleur;
            const montee = 0.55;
            ctx.save();
            if (u < montee) {
              const p = u / montee;
              const y = H + (by - H) * (1 - (1 - p) ** 2);
              ctx.globalAlpha = 0.9;
              ctx.strokeStyle = '#fff3c4';
              ctx.lineWidth = 2.5 * s;
              ctx.beginPath();
              ctx.moveTo(bx, y);
              ctx.lineTo(bx, y + 40 * s);
              ctx.stroke();
            } else if (u < montee + 1.5) {
              const p = (u - montee) / 1.5;
              const rayon = (90 + e.taille * 120) * s * (1 - (1 - p) ** 3);
              const chute = 60 * s * p * p;
              ctx.globalAlpha = Math.max(0, 1 - p ** 1.6);
              ctx.fillStyle = couleur;
              ctx.shadowColor = couleur;
              ctx.shadowBlur = 12 * s;
              const nb = 34;
              for (let j = 0; j < nb; j++) {
                const a = (j / nb) * Math.PI * 2 + k;
                const rr = rayon * (0.75 + 0.25 * Math.sin(j * 7.3));
                ctx.beginPath();
                ctx.arc(bx + Math.cos(a) * rr, by + Math.sin(a) * rr + chute, (2.6 - p * 1.4) * s, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.restore();
            break;
          }
        }
      }
      // Orage : deux ou trois éclairs (et un flash) toutes les quelques secondes.
      if (type === 'orage') {
        const periode = 3.4;
        const k = Math.floor(t / periode);
        const dt = t - k * periode - 0.6;
        if (dt > 0 && dt < 0.35) {
          const alpha = dt < 0.08 ? 1 : dt < 0.14 ? 0.35 : dt < 0.22 ? 0.9 : Math.max(0, 1 - (dt - 0.22) / 0.13);
          ctx.globalAlpha = alpha * 0.22;
          ctx.fillStyle = '#e8f1ff';
          ctx.fillRect(0, 0, L, H);
          const r = hasard(k * 131 + 7);
          eclair(ctx, L * (0.12 + r() * 0.76), k * 977 + 3, alpha);
        }
      }
    }
    ctx.restore();
  };
}
