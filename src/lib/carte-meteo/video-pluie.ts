/**
 * Ciel animé des vidéos de précipitations : nuages sur les secteurs arrosés, averses inclinées sur plusieurs profondeurs et ronds
 * d'impact au sol, d'autant plus nombreux que la pluie est forte. L'image ne dépend que de l'instant : l'export MP4 est identique
 * à l'aperçu.
 */

/** Rectangle des pixels calculés (sortie) et masque des pixels de la zone. */
interface ZoneCalculee {
  x: number;
  y: number;
  w: number;
  h: number;
  indice: Int32Array;
}

/** Intensité (mm/h) du pixel actif à cet instant. */
type Intensite = (pixel: number) => number;

interface Goutte {
  x: number;
  y: number;
  couche: number;
  /** La goutte ne tombe que si la densité de la pluie dépasse ce seuil : averse clairsemée ou dense. */
  seuil: number;
}
interface Impact {
  x: number;
  y: number;
  phase: number;
  periode: number;
  seuil: number;
}
interface Nuage {
  x: number;
  y: number;
  taille: number;
  phase: number;
}
export interface Pluie {
  gouttes: Goutte[];
  impacts: Impact[];
  nuages: Nuage[];
}

/** Trois profondeurs : loin (fines, lentes) à près (longues, rapides). Tailles logiques, vitesse en px/s. */
const COUCHES = [
  { vitesse: 230, longueur: 10, largeur: 1.1, opacite: 0.6 },
  { vitesse: 330, longueur: 16, largeur: 1.5, opacite: 0.8 },
  { vitesse: 450, longueur: 24, largeur: 2.2, opacite: 0.95 },
];
/** Inclinaison du vent : déplacement horizontal par pixel de chute. */
const PENTE = 0.2;
const densite = (mmh: number) => (mmh < 0.05 ? 0 : Math.min(1, 0.22 + mmh / 3));
const modulo = (a: number, b: number) => ((a % b) + b) % b;

export function creerPluie(zone: ZoneCalculee, ratio: number): Pluie {
  let graine = 54321;
  const hasard = () => ((graine = (graine * 16807) % 2147483647) - 1) / 2147483646;
  const surface = (zone.w * zone.h) / (ratio * ratio);
  const gouttes = Array.from({ length: Math.min(2600, Math.round(surface / 230)) }, (_, i) => ({ x: hasard() * zone.w, y: hasard() * zone.h, couche: i % 3, seuil: hasard() }));
  const impacts = Array.from({ length: Math.min(520, Math.round(surface / 1200)) }, () => ({ x: hasard() * zone.w, y: hasard() * zone.h, phase: hasard(), periode: 0.8 + hasard() * 0.6, seuil: hasard() }));
  // Nuages : un tous les ~115 px, un peu décalés au hasard, là où il y a de la terre dessous.
  const nuages: Nuage[] = [];
  const pas = 115 * ratio;
  for (let y = pas * 0.4, rang = 0; y < zone.h; y += pas * 0.8, rang++)
    for (let x = pas * (rang % 2 ? 0.95 : 0.45); x < zone.w; x += pas) {
      const nx = x + (hasard() - 0.5) * pas * 0.5;
      const ny = y + (hasard() - 0.5) * pas * 0.4;
      if (nx >= 0 && nx < zone.w && ny >= 0 && ny < zone.h && zone.indice[Math.floor(ny) * zone.w + Math.floor(nx)] >= 0) nuages.push({ x: nx, y: ny, taille: 0.75 + hasard() * 0.45, phase: hasard() * Math.PI * 2 });
    }
  return { gouttes, impacts, nuages };
}

interface Sprites {
  /** Traînées, avec la position de leur tête (point d'arrivée au sol) dans l'image. */
  gouttes: { image: HTMLCanvasElement; tx: number; ty: number }[];
  nuage: HTMLCanvasElement;
}
const sprites = new Map<number, Sprites>();

/** Traînées et nuage dessinés une fois par taille de sortie, puis recopiés. */
function preparer(ratio: number): Sprites {
  const connus = sprites.get(ratio);
  if (connus) return connus;
  const toile = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w);
    c.height = Math.ceil(h);
    return c;
  };
  const gouttes = COUCHES.map(({ longueur, largeur }) => {
    const l = longueur * ratio;
    const e = largeur * ratio;
    const c = toile(l * PENTE + 2 * e + 4, l + 2 * e + 4);
    const ctx = c.getContext('2d')!;
    const tx = e + 2;
    const ty = c.height - e - 2;
    ctx.lineCap = 'round';
    ctx.lineWidth = e;
    // Une ombre bleue à côté du trait clair : lisible sur les couleurs pâles comme sur les foncées.
    for (const [decalage, couleur, fin] of [[0.9 * ratio, '12,52,104', 0.6], [0, '255,255,255', 1]] as const) {
      const d = ctx.createLinearGradient(tx + l * PENTE, ty - l, tx, ty);
      d.addColorStop(0, `rgba(${couleur},0)`);
      d.addColorStop(1, `rgba(${couleur},${fin})`);
      ctx.strokeStyle = d;
      ctx.beginPath();
      ctx.moveTo(tx + l * PENTE + decalage, ty - l);
      ctx.lineTo(tx + decalage, ty);
      ctx.stroke();
    }
    return { image: c, tx, ty };
  });

  const nuage = toile(150 * ratio, 90 * ratio);
  const ctx = nuage.getContext('2d')!;
  ctx.scale(ratio, ratio);
  for (const [x, y, r] of [[38, 56, 26], [66, 40, 34], [98, 46, 30], [120, 60, 22], [58, 60, 28], [90, 62, 28], [22, 63, 17]]) {
    const d = ctx.createRadialGradient(x, y, r * 0.35, x, y, r);
    d.addColorStop(0, 'rgba(255,255,255,0.97)');
    d.addColorStop(0.7, 'rgba(255,255,255,0.8)');
    d.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = d;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Dessous gris-bleu, comme un nuage de pluie.
  ctx.globalCompositeOperation = 'source-atop';
  const ombre = ctx.createLinearGradient(0, 30, 0, 84);
  ombre.addColorStop(0, 'rgba(120,142,170,0)');
  ombre.addColorStop(1, 'rgba(120,142,170,0.75)');
  ctx.fillStyle = ombre;
  ctx.fillRect(0, 0, 150, 90);
  const prets = { gouttes, nuage };
  sprites.set(ratio, prets);
  return prets;
}

/** Nuages au-dessus des secteurs où il pleut ou neige à cet instant (à dessiner sous les noms). */
export function dessinerNuages(ctx: CanvasRenderingContext2D, pluie: Pluie, zone: ZoneCalculee, intensite: Intensite, s: number, ratio: number) {
  const { nuage } = preparer(ratio);
  for (const n of pluie.nuages) {
    const a = zone.indice[Math.floor(n.y) * zone.w + Math.floor(n.x)];
    const force = a < 0 ? 0 : Math.min(1, (intensite(a) - 0.1) / 1.4);
    if (force <= 0) continue;
    const w = nuage.width * n.taille;
    const h = nuage.height * n.taille;
    // Jamais opaques : la couleur du cumul doit rester lisible dessous.
    ctx.globalAlpha = 0.18 + 0.42 * force;
    ctx.drawImage(nuage, zone.x + n.x - w / 2 + 16 * ratio * Math.sin(s * 0.55 + n.phase), zone.y + n.y - h * 0.85, w, h);
  }
  ctx.globalAlpha = 1;
}

/** Averses et ronds d'impact là où il pleut à cet instant. */
export function dessinerAverses(ctx: CanvasRenderingContext2D, pluie: Pluie, zone: ZoneCalculee, intensite: Intensite, s: number, ratio: number) {
  const { x, y, w, h, indice } = zone;
  const actif = (px: number, py: number) => (px >= 0 && px < w && py >= 0 && py < h ? indice[Math.floor(py) * w + Math.floor(px)] : -1);

  // Ronds d'impact : une ellipse qui s'élargit et s'efface.
  ctx.lineWidth = 1.2 * ratio;
  for (const i of pluie.impacts) {
    const a = actif(i.x, i.y);
    if (a < 0 || i.seuil >= densite(intensite(a))) continue;
    const p = (s / i.periode + i.phase) % 1;
    const rx = (1.2 + 7 * p) * ratio;
    const opacite = (1 - p) * (1 - p);
    ctx.beginPath();
    ctx.ellipse(x + i.x, y + i.y + 0.9 * ratio, rx, rx * 0.36, 0, 0, Math.PI * 2);
    ctx.globalAlpha = opacite * 0.55;
    ctx.strokeStyle = '#0c3468';
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x + i.x, y + i.y, rx, rx * 0.36, 0, 0, Math.PI * 2);
    ctx.globalAlpha = opacite;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }

  const { gouttes } = preparer(ratio);
  for (const g of pluie.gouttes) {
    const couche = COUCHES[g.couche];
    const chute = couche.vitesse * ratio * s;
    const gy = modulo(g.y + chute, h + couche.longueur * ratio);
    const gx = modulo(g.x - PENTE * chute, w);
    const a = actif(gx, gy);
    if (a < 0 || g.seuil >= densite(intensite(a))) continue;
    const { image, tx, ty } = gouttes[g.couche];
    ctx.globalAlpha = couche.opacite;
    ctx.drawImage(image, x + gx - tx, y + gy - ty);
  }
  ctx.globalAlpha = 1;
}
