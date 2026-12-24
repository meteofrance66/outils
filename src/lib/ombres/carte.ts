import type { Mise } from '@/lib/carte-meteo/affiche-style';
import { ecrireOmbre, hauteurSoleil, ombre, soleilA } from './soleil';
import type { VilleOmbre, ZoneOmbre } from './villes';

/** Carte « Longueur des ombres » : fond, nuit qui avance, silhouettes et leurs ombres, dessinés sur un canevas à l'instant demandé. */
const POLICE = "'Inter Meteo', Inter, 'Segoe UI', system-ui, Arial, sans-serif";
const TITRE = `'Montserrat Meteo', ${POLICE}`;
const R = Math.PI / 180;

export interface GeoEurope { terres: number[][]; frontieres: number[][] }
/** Projection azimutale équivalente (Lambert), ajustée à la zone. */
export interface Projection {
  versEcran: (lat: number, lon: number) => [number, number];
  versCarte: (x: number, y: number) => [number, number];
}
/** Partie de l'affiche laissée à la carte. */
const CADRES: Record<string, [number, number, number, number]> = { '4x5': [50, 262, 750, 905], '16x9': [500, 70, 1210, 640], '9x16': [50, 330, 670, 1110] };

export function projectionPour(zone: ZoneOmbre, mise: Mise): Projection {
  const lats = zone.cadre.map((c) => c[0]);
  const lons = zone.cadre.map((c) => c[1]);
  const f0 = ((Math.min(...lats) + Math.max(...lats)) / 2) * R;
  const l0 = ((Math.min(...lons) + Math.max(...lons)) / 2) * R;
  const brut = (lat: number, lon: number): [number, number] => {
    const f = lat * R;
    const l = lon * R - l0;
    const k = Math.sqrt(2 / (1 + Math.sin(f0) * Math.sin(f) + Math.cos(f0) * Math.cos(f) * Math.cos(l)));
    return [k * Math.cos(f) * Math.sin(l), -k * (Math.cos(f0) * Math.sin(f) - Math.sin(f0) * Math.cos(f) * Math.cos(l))];
  };
  const p = zone.cadre.map(([a, b]) => brut(a, b));
  const [x0, x1] = [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0]))];
  const [y0, y1] = [Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))];
  const [g, h, d, b] = CADRES[mise.id] ?? CADRES['4x5'];
  const e = Math.min((d - g) / (x1 - x0), (b - h) / (y1 - y0));
  const cx = (g + d) / 2 - (e * (x0 + x1)) / 2;
  const cy = (h + b) / 2 - (e * (y0 + y1)) / 2;
  return {
    versEcran: (lat, lon) => {
      const [x, y] = brut(lat, lon);
      return [cx + e * x, cy + e * y];
    },
    versCarte: (px, py) => {
      const x = (px - cx) / e;
      const y = -(py - cy) / e;
      const r = Math.max(1e-9, Math.hypot(x, y));
      const c = 2 * Math.asin(Math.min(1, r / 2));
      const f = Math.asin(Math.cos(c) * Math.sin(f0) + (y * Math.sin(c) * Math.cos(f0)) / r);
      const l = l0 + Math.atan2(x * Math.sin(c), r * Math.cos(f0) * Math.cos(c) - y * Math.sin(f0) * Math.sin(c));
      return [f / R, l / R];
    },
  };
}

type Boite = { x: number; y: number; w: number; h: number };
export interface PlanOmbres {
  mise: Mise;
  zone: ZoneOmbre;
  proj: Projection;
  fond: HTMLCanvasElement;
  /** Latitude et longitude de chaque point de la grille de lumière. */
  grille: { l: number; h: number; lat: Float32Array; lon: Float32Array; toile: HTMLCanvasElement };
  villes: { v: VilleOmbre; x: number; y: number; boite: Boite }[];
}
const PAS = 6;

/** Tout ce qui ne change pas avec l'heure. `ratio` : pixels par point de l'affiche ; `hautLibre` et `gaucheLibre` : fin du bloc de titre. */
export function preparerPlan(geo: GeoEurope, zone: ZoneOmbre, mise: Mise, nombre: number, ratio: number): PlanOmbres {
  const { L, H } = mise;
  const proj = projectionPour(zone, mise);
  const fond = document.createElement('canvas');
  fond.width = Math.round(L * ratio);
  fond.height = Math.round(H * ratio);
  const ctx = fond.getContext('2d')!;
  ctx.scale(ratio, ratio);
  const mer = ctx.createLinearGradient(0, 0, 0, H);
  mer.addColorStop(0, '#6fb3dd');
  mer.addColorStop(1, '#3f8fc6');
  ctx.fillStyle = mer;
  ctx.fillRect(0, 0, L, H);
  const tracer = (p: number[]) => {
    for (let i = 0; i < p.length; i += 2) {
      // Le fond s'arrête à 26° N et 56° E : ses bords coupés sont repoussés hors de l'image.
      const [x, y] = proj.versEcran(p[i + 1] <= 26.01 ? 8 : p[i + 1], p[i] >= 55.98 ? 85 : p[i]);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
  };
  ctx.lineJoin = 'round';
  ctx.beginPath();
  geo.terres.forEach((p) => {
    tracer(p);
    ctx.closePath();
  });
  ctx.save();
  ctx.shadowColor = 'rgba(10,40,80,0.45)';
  ctx.shadowBlur = 10 * ratio;
  ctx.shadowOffsetY = 3 * ratio;
  ctx.fillStyle = '#e9dfb8';
  ctx.fill('evenodd');
  ctx.restore();
  ctx.strokeStyle = 'rgba(94,84,48,0.75)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.beginPath();
  geo.frontieres.forEach(tracer);
  ctx.strokeStyle = 'rgba(120,104,58,0.6)';
  ctx.stroke();

  const l = Math.ceil(L / PAS) + 1;
  const h = Math.ceil(H / PAS) + 1;
  const lat = new Float32Array(l * h);
  const lon = new Float32Array(l * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < l; i++) [lat[j * l + i], lon[j * l + i]] = proj.versCarte(i * PAS, j * PAS);
  const toile = document.createElement('canvas');
  toile.width = l;
  toile.height = h;

  // Étiquette sous les pieds de la silhouette : l'ombre part surtout vers le nord, elle ne la recouvre pas.
  const villes: PlanOmbres['villes'] = [];
  const [cg, ch, cd, cb] = [mise.id === '16x9' ? 470 : 6, mise.id === '16x9' ? 74 : mise.id === '9x16' ? 300 : 232, L - 6, H - (mise.id === '9x16' ? 150 : 50)];
  for (const v of zone.villes) {
    if (villes.length >= nombre) break;
    const [x, y] = proj.versEcran(v.lat, v.lon);
    ctx.font = `700 14px ${POLICE}`;
    const w = Math.max(ctx.measureText(v.nom).width, 58) + 14;
    const boite = { x: Math.max(cg, Math.min(cd - w, x - w / 2)), y: y + 4, w, h: 39 };
    if (x < cg + 4 || x > cd - 4 || y - 32 < ch || boite.y + boite.h > cb) continue;
    const place = { x: boite.x, y: y - 34, w, h: boite.h + 38 };
    if (villes.some((o) => place.x < o.boite.x + o.boite.w + 4 && o.boite.x < place.x + w + 4 && place.y < o.boite.y + o.boite.h + 2 && o.y - 34 < place.y + place.h + 2)) continue;
    villes.push({ v, x, y, boite });
  }
  return { mise, zone, proj, fond, grille: { l, h, lat, lon, toile }, villes };
}

/** Silhouette debout de hauteur 1, pieds en (0, 0), tête vers y = −1. */
function silhouette(ctx: CanvasRenderingContext2D): void {
  ctx.moveTo(0.1, -0.87);
  ctx.ellipse(0, -0.87, 0.1, 0.13, 0, 0, Math.PI * 2);
  ctx.moveTo(-0.17, -0.7);
  ctx.quadraticCurveTo(0, -0.77, 0.17, -0.7);
  ctx.lineTo(0.2, -0.38);
  ctx.lineTo(0.13, -0.38);
  ctx.lineTo(0.12, 0);
  ctx.lineTo(0.02, 0);
  ctx.lineTo(0, -0.34);
  ctx.lineTo(-0.02, 0);
  ctx.lineTo(-0.12, 0);
  ctx.lineTo(-0.13, -0.38);
  ctx.lineTo(-0.2, -0.38);
  ctx.closePath();
}

const melange = (h: number, a: number, b: number) => Math.max(0, Math.min(1, (h - a) / (b - a)));
/** Lumière à une hauteur du soleil : couleur et opacité du voile posé sur la carte. */
function voile(h: number): [number, number, number, number] {
  const nuit = 0.86 * (1 - melange(h, -11, 3)) ** 0.8;
  const lueur = 0.5 * Math.exp(-(((h - 0.5) / 4.2) ** 2));
  const a = nuit + lueur * (1 - nuit);
  if (a < 0.004) return [0, 0, 0, 0];
  const p = (lueur * (1 - nuit)) / a;
  return [7 + (255 - 7) * p, 14 + (132 - 14) * p, 44 + (40 - 44) * p, a * 255];
}

export interface TextesOmbres { titre: string; sousTitre: string; source: string; logo: HTMLImageElement | null }

export function dessinerOmbres(ctx: CanvasRenderingContext2D, plan: PlanOmbres, instant: number, taille: number, textes: TextesOmbres, ratio: number): void {
  const { mise, grille, villes } = plan;
  const { L, H } = mise;
  const astre = soleilA(instant);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.drawImage(plan.fond, 0, 0, L, H);

  const g = grille.toile.getContext('2d')!;
  const im = g.createImageData(grille.l, grille.h);
  for (let i = 0; i < grille.lat.length; i++) im.data.set(voile(hauteurSoleil(astre, grille.lat[i], grille.lon[i]).hauteur), i * 4);
  g.putImageData(im, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(grille.toile, -PAS / 2, -PAS / 2, grille.l * PAS, grille.h * PAS);

  const etats = villes.map(({ v, x, y, boite }) => ({ v, x, y, boite, ...hauteurSoleil(astre, v.lat, v.lon) }));
  const PERSONNE = 32;
  // Ombres au sol : direction opposée au soleil, longueur vraie jusqu'à la limite du dessin.
  for (const e of etats) {
    const m = ombre(e.hauteur, taille);
    if (m == null) {
      const halo = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, 22);
      const force = Math.min(1, -e.hauteur / 6);
      halo.addColorStop(0, `rgba(255,214,110,${0.75 * force})`);
      halo.addColorStop(1, 'rgba(255,214,110,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(e.x - 22, e.y - 22, 44, 44);
      continue;
    }
    // Nord local de la projection : un petit pas vers le nord.
    const n = plan.proj.versEcran(e.v.lat + 0.2, e.v.lon);
    const nord = Math.atan2(n[0] - e.x, e.y - n[1]);
    const a = nord + (e.azimut + 180) * R;
    const long = Math.min(120, (m / taille) * PERSONNE);
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(a);
    ctx.scale(PERSONNE, long);
    ctx.beginPath();
    silhouette(ctx);
    ctx.fillStyle = `rgba(16,24,58,${0.72 * Math.min(1, e.hauteur / 1.2)})`;
    ctx.fill();
    ctx.restore();
  }
  for (const e of etats) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(PERSONNE, PERSONNE);
    ctx.beginPath();
    silhouette(ctx);
    ctx.lineWidth = 0.09;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0b152e';
    ctx.stroke();
    ctx.fillStyle = e.hauteur > 0 ? '#ffffff' : '#9fb0d0';
    ctx.fill();
    ctx.restore();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const e of etats) {
    const jour = e.hauteur > 0;
    ctx.fillStyle = jour ? 'rgba(11,21,46,0.9)' : 'rgba(11,21,46,0.72)';
    ctx.beginPath();
    ctx.roundRect(e.boite.x, e.boite.y, e.boite.w, e.boite.h, 9);
    ctx.fill();
    const x = e.boite.x + e.boite.w / 2;
    ctx.font = `700 14px ${POLICE}`;
    ctx.fillStyle = '#d6e2f5';
    ctx.fillText(e.v.nom, x, e.boite.y + 12);
    const m = ombre(e.hauteur, taille);
    ctx.font = `900 ${m != null && m > 50 ? 13 : 17}px ${POLICE}`;
    ctx.fillStyle = jour ? '#ffd23f' : '#9fb0d0';
    ctx.fillText(ecrireOmbre(m), x, e.boite.y + 28.5);
  }

  // Titre sur un fondu, à gauche en 16:9, en haut sinon.
  const large = mise.id === '16x9';
  const bande = large ? ctx.createLinearGradient(0, 0, 560, 0) : ctx.createLinearGradient(0, 0, 0, mise.id === '9x16' ? 400 : 300);
  bande.addColorStop(0, 'rgba(9,18,44,0.96)');
  bande.addColorStop(0.72, 'rgba(9,18,44,0.84)');
  bande.addColorStop(1, 'rgba(9,18,44,0)');
  ctx.fillStyle = bande;
  ctx.fillRect(0, 0, large ? 560 : L, large ? H : 400);
  const pied = ctx.createLinearGradient(0, H - (mise.id === '9x16' ? 170 : 70), 0, H);
  pied.addColorStop(0, 'rgba(9,18,44,0)');
  pied.addColorStop(0.6, 'rgba(9,18,44,0.85)');
  pied.addColorStop(1, 'rgba(9,18,44,0.95)');
  ctx.fillStyle = pied;
  ctx.fillRect(0, H - 170, L, 170);

  const X = mise.id === '9x16' ? 44 : 40;
  const Y = mise.id === '9x16' ? 92 : large ? 44 : 28;
  ctx.textAlign = 'left';
  if (textes.logo) ctx.drawImage(textes.logo, X, Y - 2, (textes.logo.naturalWidth / textes.logo.naturalHeight) * 44, 44);
  else {
    ctx.font = `900 25px ${TITRE}`;
    ctx.fillStyle = '#ff5a6e';
    ctx.fillText('A', X, Y + 20);
    const a = ctx.measureText('A').width;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('lertes-meteo.com', X + a, Y + 20);
  }
  let y = Y + (large ? 104 : 86);
  ctx.font = `900 ${large ? 32 : 40}px ${TITRE}`;
  let bleu = false;
  const largeur = large ? 430 : L - 2 * X;
  for (const bloc of textes.titre.split('\n')) {
    let x = X;
    for (const mot of bloc.split(/(\s+|[[\]])/)) {
      if (mot === '[' || mot === ']') {
        bleu = mot === '[';
        continue;
      }
      const w = ctx.measureText(mot).width;
      if (x > X && mot.trim() && x + w > X + largeur) {
        x = X;
        y += 44;
      }
      if (x === X && !mot.trim()) continue;
      ctx.fillStyle = bleu ? '#ffd23f' : '#ffffff';
      ctx.fillText(mot, x, y);
      x += w;
    }
    y += 44;
  }
  ctx.font = `600 19px ${POLICE}`;
  ctx.fillStyle = '#c3cee5';
  let ligne = '';
  for (const mot of [...textes.sousTitre.split(' '), '\n']) {
    if (mot === '\n' || ctx.measureText(`${ligne} ${mot}`).width > largeur) {
      ctx.fillText(ligne, X, y);
      y += 26;
      ligne = mot;
    } else ligne = ligne ? `${ligne} ${mot}` : mot;
  }

  // Date et heure de Paris.
  const d = new Date(instant);
  const f = (o: Intl.DateTimeFormatOptions) => d.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', ...o });
  const [hh, mm] = f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).split(':');
  const jour = f({ weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase();
  const heure = `${Number(hh)} H ${mm}`;
  const grande = large ? 34 : 26;
  ctx.font = `900 ${grande}px ${POLICE}`;
  const wh = ctx.measureText('23 H 59').width;
  ctx.font = `800 17px ${POLICE}`;
  const wj = ctx.measureText('MER. 30 SEPT.').width;
  const hb = grande + 22;
  const wb = wh + wj + 58;
  const xb = large ? X : L - X - wb;
  const yb = large ? H - 158 : Y - 4;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(xb, yb, wb, hb, hb / 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#172145';
  ctx.fillText(jour, xb + 22 + wj / 2, yb + hb / 2 + 1);
  ctx.fillStyle = '#b9c2d8';
  ctx.fillRect(xb + 32 + wj, yb + 10, 1.5, hb - 20);
  ctx.font = `900 ${grande}px ${POLICE}`;
  ctx.fillStyle = '#e00020';
  ctx.fillText(heure, xb + 40 + wj + wh / 2, yb + hb / 2 + 1);
  ctx.textAlign = 'left';
  ctx.font = `600 14px ${POLICE}`;
  ctx.fillStyle = '#c3cee5';
  if (large) ctx.fillText('Heure de Paris', X + 4, yb + hb + 18);
  ctx.font = `500 13px ${POLICE}`;
  ctx.fillText(`${large ? '' : 'Heure de Paris. '}${textes.source}`, X, H - (mise.id === '9x16' ? 118 : 24));
}
