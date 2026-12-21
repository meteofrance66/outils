/**
 * Pictogrammes météo en relief, dessinés au canevas (soleil, nuages, pluie, neige, éclair, brouillard) : volumes modelés par des dégradés,
 * lumière en haut à gauche. Tout dépend du seul instant `t` : le soleil tourne, les nuages dérivent, la pluie et la neige tombent.
 * Vidéo TikTok de « Météo à plusieurs jours » ; l'affiche fixe montre l'instant 0.
 */
interface Scene {
  soleil?: 'seul' | 'grand' | 'petit' | 'voile';
  lune?: boolean;
  nuage?: 'clair' | 'gris' | 'sombre';
  /** Second nuage derrière le premier. */
  double?: boolean;
  chute?: 'fine' | 'pluie' | 'forte' | 'neige' | 'grele';
  eclair?: boolean;
  brume?: boolean;
}

const SCENES: Record<string, Scene> = {
  'am:soleil': { soleil: 'seul' },
  'am:ciel-voile': { soleil: 'voile' },
  'am:peu-nuageux': { soleil: 'grand', nuage: 'clair' },
  'am:eclaircies': { soleil: 'petit', nuage: 'clair', double: true },
  'am:couvert': { nuage: 'gris', double: true },
  'am:pluie-faible': { nuage: 'gris', chute: 'fine' },
  'am:pluie': { nuage: 'gris', double: true, chute: 'pluie' },
  'am:forte-pluie': { nuage: 'sombre', double: true, chute: 'forte' },
  'am:averses': { soleil: 'petit', nuage: 'clair', chute: 'pluie' },
  'am:averses-neige': { soleil: 'petit', nuage: 'clair', chute: 'neige' },
  'am:neige': { nuage: 'gris', chute: 'neige' },
  'am:forte-neige': { nuage: 'gris', double: true, chute: 'neige' },
  'am:brouillard': { nuage: 'gris', brume: true },
  'am:orage': { nuage: 'sombre', double: true, eclair: true },
  'am:orage-pluie': { nuage: 'sombre', double: true, eclair: true, chute: 'forte' },
  'am:orage-grele': { nuage: 'sombre', double: true, eclair: true, chute: 'grele' },
  'am:averse-orageuse': { soleil: 'petit', nuage: 'sombre', eclair: true, chute: 'pluie' },
  'am:nuit-claire': { lune: true },
};

/** Un picto en relief existe-t-il pour ce temps ? (Sinon, le picto habituel.) */
export const aPicto3d = (picto: string | null | undefined): picto is string => !!picto && picto in SCENES;

const TEINTES = {
  clair: ['#ffffff', '#e6f0fb', '#a9c3e0'],
  gris: ['#f3f7fb', '#c6d2df', '#8296ad'],
  sombre: ['#b9c4d2', '#76859a', '#3f4c60'],
} as const;

const mod = (a: number, b: number) => ((a % b) + b) % b;

/** Boules du nuage (repère : largeur 1, base à y = 0). */
const BOULES: [number, number, number][] = [[-0.3, -0.15, 0.17], [-0.08, -0.29, 0.235], [0.17, -0.22, 0.195], [0.35, -0.13, 0.135]];

function nuage(ctx: CanvasRenderingContext2D, cx: number, base: number, w: number, teinte: keyof typeof TEINTES, s: number) {
  const [clair, milieu, fonce] = TEINTES[teinte];
  const p = new Path2D();
  p.roundRect(cx - w * 0.48, base - w * 0.24, w * 0.96, w * 0.24, w * 0.12);
  for (const [dx, dy, r] of BOULES) {
    p.moveTo(cx + (dx + r) * w, base + dy * w);
    p.arc(cx + dx * w, base + dy * w, r * w, 0, Math.PI * 2);
  }
  const haut = base - w * 0.53;
  const g = ctx.createLinearGradient(0, haut, 0, base);
  g.addColorStop(0, clair);
  g.addColorStop(0.55, milieu);
  g.addColorStop(1, fonce);
  ctx.save();
  ctx.shadowColor = 'rgba(4,12,32,0.45)';
  ctx.shadowBlur = 7 * s;
  ctx.shadowOffsetY = 3.5 * s;
  // Dessous clair, puis le volume légèrement décalé : un liseré de lumière reste sur le dessus.
  ctx.fillStyle = '#ffffff';
  ctx.fill(p);
  ctx.restore();
  ctx.save();
  ctx.clip(p);
  ctx.translate(w * 0.008, w * 0.02);
  ctx.fillStyle = g;
  ctx.fill(p);
  // Chaque boule est modelée : reflet en haut à gauche, ombre propre en bas à droite.
  for (const [dx, dy, r] of [BOULES[0], BOULES[3], BOULES[2], BOULES[1]]) {
    const x = cx + dx * w;
    const y = base + dy * w;
    const R = r * w;
    const b = ctx.createRadialGradient(x - R * 0.4, y - R * 0.5, R * 0.05, x, y, R * 1.05);
    b.addColorStop(0, clair);
    b.addColorStop(0.5, clair + 'b0');
    b.addColorStop(0.85, milieu + '90');
    b.addColorStop(1, milieu + '00');
    ctx.fillStyle = b;
    ctx.beginPath();
    ctx.arc(x, y, R * 1.05, 0, Math.PI * 2);
    ctx.fill();
  }
  const o = ctx.createLinearGradient(0, base - w * 0.2, 0, base);
  o.addColorStop(0, fonce + '00');
  o.addColorStop(1, fonce + 'd0');
  ctx.fillStyle = o;
  ctx.fillRect(cx - w, base - w * 0.2, w * 2, w * 0.2);
  ctx.restore();
}

function soleil(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, s: number, voile = false) {
  const pouls = 1 + 0.03 * Math.sin(t * 2.2);
  const halo = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 2.1 * pouls);
  halo.addColorStop(0, 'rgba(255,205,70,0.55)');
  halo.addColorStop(1, 'rgba(255,170,40,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.1 * pouls, 0, Math.PI * 2);
  ctx.fill();
  if (!voile) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 0.45);
    for (let k = 0; k < 10; k++) {
      ctx.rotate((Math.PI * 2) / 10);
      const l = r * (k % 2 ? 0.34 : 0.48) * pouls;
      const g = ctx.createLinearGradient(-r * 0.11, 0, r * 0.11, 0);
      g.addColorStop(0, '#fff0a0');
      g.addColorStop(0.5, '#ffc52e');
      g.addColorStop(1, '#ee8a12');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(-r * 0.11, -r * 1.22 - l, r * 0.22, l, r * 0.11);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.save();
  ctx.shadowColor = 'rgba(120,50,0,0.45)';
  ctx.shadowBlur = 5 * s;
  ctx.shadowOffsetY = 2.5 * s;
  const g = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.05, x, y, r);
  g.addColorStop(0, '#fffbd6');
  g.addColorStop(0.32, '#ffe066');
  g.addColorStop(0.72, '#ffb41f');
  g.addColorStop(1, '#f07c0c');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.38, y - r * 0.48, r * 0.26, r * 0.15, -0.65, 0, Math.PI * 2);
  ctx.fill();
}

function lune(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const g = ctx.createRadialGradient(x - r * 0.5, y - r * 0.4, r * 0.1, x, y, r * 1.1);
  g.addColorStop(0, '#fffdf0');
  g.addColorStop(0.6, '#ffe9a3');
  g.addColorStop(1, '#d9ad4c');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI * 0.42, Math.PI * 0.72, true);
  ctx.arc(x + r * 0.42, y - r * 0.16, r * 0.78, Math.PI * 0.78, -Math.PI * 0.42);
  ctx.fill();
}

function chute(ctx: CanvasRenderingContext2D, sorte: NonNullable<Scene['chute']>, cx: number, w: number, y0: number, t: number) {
  const n = sorte === 'fine' ? 3 : sorte === 'forte' ? 6 : 4;
  const course = 96 - y0;
  for (let k = 0; k < n; k++) {
    const neige = sorte === 'neige';
    const f = mod(t * (neige ? 0.42 : 1.15) + k * 0.618, 1);
    const x = cx + ((k + 0.5) / n - 0.5) * w * 0.8 + (neige ? Math.sin(t * 2 + k * 2) * 2.5 : -f * 5);
    const y = y0 + f * course;
    ctx.save();
    ctx.globalAlpha = Math.min(1, f * 6, (1 - f) * 5);
    ctx.translate(x, y);
    if (neige) {
      ctx.rotate(t * 0.8 + k);
      ctx.strokeStyle = '#ffffff';
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.8;
      for (let b = 0; b < 3; b++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(-5, 0);
        ctx.lineTo(5, 0);
        ctx.stroke();
      }
    } else if (sorte === 'grele') {
      const g = ctx.createRadialGradient(-1, -1.2, 0.3, 0, 0, 3.6);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, '#9fc0e0');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Goutte bombée, penchée dans le sens de sa chute.
      const h = sorte === 'fine' ? 6 : 8.5;
      ctx.rotate(0.24);
      const g = ctx.createRadialGradient(-h * 0.15, h * 0.05, h * 0.05, 0, h * 0.1, h * 0.75);
      g.addColorStop(0, '#d9f1ff');
      g.addColorStop(0.45, '#4db2ff');
      g.addColorStop(1, '#0f63cf');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -h);
      ctx.bezierCurveTo(h * 0.2, -h * 0.4, h * 0.45, -h * 0.05, h * 0.45, h * 0.22);
      ctx.arc(0, h * 0.22, h * 0.45, 0, Math.PI);
      ctx.bezierCurveTo(-h * 0.45, -h * 0.05, -h * 0.2, -h * 0.4, 0, -h);
      ctx.fill();
    }
    ctx.restore();
  }
}

function eclair(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, t: number, s: number) {
  const p = mod(t, 2.4);
  const eclat = p < 0.12 || (p > 0.22 && p < 0.42) ? 1 : 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = eclat ? '#fff3a0' : 'rgba(60,30,0,0.5)';
  ctx.shadowBlur = (eclat ? 14 : 4) * s;
  const g = ctx.createLinearGradient(-h * 0.2, 0, h * 0.25, h);
  g.addColorStop(0, '#fff9c9');
  g.addColorStop(0.5, '#ffd52e');
  g.addColorStop(1, '#f59a0b');
  ctx.fillStyle = eclat ? '#fffbe0' : g;
  ctx.beginPath();
  for (const [px, py] of [[0.1, 0], [-0.24, 0.55], [0, 0.55], [-0.12, 1], [0.28, 0.38], [0.05, 0.38], [0.26, 0]]) ctx.lineTo(px * h, py * h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Dessine le picto dans le carré (x, y, taille) à l'instant `t` ; `decalage` désynchronise deux pictos voisins. */
export function dessinerPicto3d(ctx: CanvasRenderingContext2D, picto: string, x: number, y: number, taille: number, t: number, decalage = 0) {
  const c = SCENES[picto];
  if (!c) return;
  const s = taille / 100;
  const tt = t + decalage;
  // Les nuages glissent lentement, le second à contretemps du premier.
  const derive = t === 0 ? 0 : Math.sin(tt * 0.75) * 5;
  const derive2 = t === 0 ? 0 : Math.sin(tt * 0.5 + 0.8) * 6;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (c.lune) lune(ctx, 50, 50, 32);
  if (c.soleil === 'seul') soleil(ctx, 50, 50, 25, tt, s);
  if (c.soleil === 'voile') soleil(ctx, 50, 46, 25, tt, s, true);
  if (c.soleil === 'grand') soleil(ctx, 40, 38, 21, tt, s);
  if (c.soleil === 'petit') soleil(ctx, 33, 32, 17, tt, s);
  const base = c.chute || c.eclair || c.brume ? 64 : 82;
  if (c.nuage && c.double) nuage(ctx, 66 - derive2, base - 16, 54, c.nuage === 'clair' ? 'gris' : c.nuage === 'gris' ? 'clair' : 'gris', s);
  if (c.chute) chute(ctx, c.chute, 50 + derive, 66, base - 2, tt);
  if (c.eclair) eclair(ctx, 52 + derive, base - 6, 36, tt, s);
  if (c.nuage) nuage(ctx, (c.soleil === 'grand' ? 58 : 48) + derive, base, c.soleil === 'grand' ? 66 : 76, c.nuage, s);
  if (c.soleil === 'voile' || c.brume) {
    ctx.lineCap = 'round';
    [0, 1, 2].forEach((k) => {
      const d = t === 0 ? 0 : Math.sin(tt * 0.8 + k * 1.7) * 5;
      const yy = (c.brume ? 73 : 58) + k * 9;
      const g = ctx.createLinearGradient(0, yy - 4, 0, yy + 4);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(1, 'rgba(170,190,214,0.9)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(14 + d + k * 6, yy - 3, 66 - k * 4, 6, 3);
      ctx.fill();
    });
  }
  ctx.restore();
}

const images = new Map<string, string>();
/** Image fixe du picto (data: URL), pour l'affiche. */
export function imagePicto3d(picto: string): string {
  let url = images.get(picto);
  if (!url) {
    const c = document.createElement('canvas');
    c.width = c.height = 440;
    dessinerPicto3d(c.getContext('2d')!, picto, 0, 0, 440, 0);
    url = c.toDataURL('image/png');
    images.set(picto, url);
  }
  return url;
}
