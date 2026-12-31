/**
 * Carte animée de la hauteur des vagues autour de la France : le champ coloré passe d'une échéance à l'autre (fondu),
 * des crêtes blanches avancent dans le sens de la houle, et les hauteurs s'affichent le long des côtes.
 */
import type { Habillage, Mise } from './affiche-style';
import { dessinerCadre, type Outils, type TextesFiche } from './affiche-fiche';
import { ajusterVue, MONDE_PX, versEcran, versMonde, type Vue } from './projection-france';
import { dessinerFrontieres } from './lisere-cote';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { casesVagues, COTES, couleurVague, directionEn, ECHELLE_VAGUES, hauteurCoteA, hauteurEn, metres, momentVagues, type BilanVagues, type VaguesFrance } from './vagues-france';

type Bloc = { x: number; y: number; w: number; h: number };
const POLICE = "'Inter Meteo', Inter, sans-serif";
const LEGENDE = 58;
/** Le film des échéances : départ, durée (s). Ensuite, la dernière image reste. */
const DEBUT = 0.8;
const FILM = 9.5;
export const DUREE_VAGUES = DEBUT + FILM + 1.7;
/** Zone montrée : France et ses mers, Corse comprise. */
const BOITE = (() => {
  const a = versMonde(51.4, -7.9);
  const b = versMonde(40.9, 10);
  return { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y };
})();

const latDeY = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / MONDE_PX))) * 180) / Math.PI;
const lonDeX = (x: number) => (x / MONDE_PX) * 360 - 180;

export interface FondVagues {
  terres: string[];
  frontieres: string[];
  france: string[];
}

interface Prepare {
  vue: Vue;
  carte: Bloc;
  /** Champ coloré de chaque échéance, à la taille de la carte (moitié de la résolution). */
  champs: HTMLCanvasElement[];
  cretes: { x: number; y: number; lat: number; lon: number; graine: number }[];
  etiquettes: { nom: string; lat: number; lon: number; x: number; y: number }[];
  terres: Path2D;
  frontieres: Path2D;
  france: Path2D;
}

export function dessinateurVagues(v: VaguesFrance, b: BilanVagues, fond: FondVagues, fixe: number | null) {
  const n = v.index.echeances.length;
  const cases = casesVagues(b);
  const prets = new Map<string, Prepare>();

  const preparer = (ctx: CanvasRenderingContext2D, g: Bloc): Prepare => {
    const cle = `${g.x},${g.y},${g.w},${g.h}`;
    const connu = prets.get(cle);
    if (connu) return connu;
    const carte = { x: g.x, y: g.y, w: g.w, h: g.h - LEGENDE };
    const vue = ajusterVue(BOITE, { gauche: carte.x, haut: carte.y, droite: carte.x + carte.w, bas: carte.y + carte.h }, 0.005);
    // Pas de vide à l'ouest, au-delà de la grille du modèle : la carte glisse vers l'est (l'Italie est coupée, pas l'Atlantique).
    const bordOuest = versEcran(versMonde(45, v.index.ouest + 0.1), vue).x;
    if (bordOuest > carte.x) vue.tx -= bordOuest - carte.x;
    // Pour chaque pixel (une fois sur deux), sa latitude et sa longitude.
    const R = 2;
    const L = Math.ceil(carte.w / R);
    const H = Math.ceil(carte.h / R);
    const lats = Float64Array.from({ length: H }, (_, j) => latDeY((carte.y + (j + 0.5) * R - vue.ty) / vue.echelle));
    const lons = Float64Array.from({ length: L }, (_, i) => lonDeX((carte.x + (i + 0.5) * R - vue.tx) / vue.echelle));
    const champs = v.hauteurs.map((_, k) => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [L, H];
      const g2 = c.getContext('2d')!;
      const img = g2.createImageData(L, H);
      for (let j = 0; j < H; j++)
        for (let i = 0; i < L; i++) {
          const h = hauteurEn(v, k, lats[j], lons[i]);
          if (h == null) continue;
          const [r, gg, bb] = couleurVague(h);
          const o = 4 * (j * L + i);
          img.data[o] = r;
          img.data[o + 1] = gg;
          img.data[o + 2] = bb;
          img.data[o + 3] = 255;
        }
      g2.putImageData(img, 0, 0);
      return c;
    });
    // Crêtes : une graine tous les 0,4° sur la mer, un peu décalée pour ne pas faire de quadrillage.
    const cretes: Prepare['cretes'] = [];
    let graine = 7;
    const hasard = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);
    for (let lat = 52.8; lat > 38.2; lat -= 0.42)
      for (let lon = -7.8; lon < 11.8; lon += 0.5) {
        const la = lat + (hasard() - 0.5) * 0.3;
        const lo = lon + (hasard() - 0.5) * 0.34;
        if (hauteurEn(v, b.pic, la, lo) == null) continue;
        const e = versEcran(versMonde(la, lo), vue);
        if (e.x < carte.x - 20 || e.x > carte.x + carte.w + 20 || e.y < carte.y - 20 || e.y > carte.y + carte.h + 20) continue;
        cretes.push({ ...e, lat: la, lon: lo, graine: hasard() });
      }
    // Étiquettes des côtes, sans chevauchement, les repères les plus exposés d'abord.
    ctx.font = `900 17px ${POLICE}`;
    const places: Prepare['etiquettes'] = [];
    const maxi = g.w < 700 ? 13 : 16;
    const classes = COTES.map((c) => ({ c, h: Math.max(...v.index.echeances.map((_, k) => hauteurCoteA(v, k, c) ?? 0)) })).sort((x, y) => y.h - x.h);
    for (const { c } of classes) {
      if (places.length >= maxi) break;
      const e = versEcran(versMonde(c.lat, c.lon), vue);
      if (e.x < carte.x + 26 || e.x > carte.x + carte.w - 26 || e.y < carte.y + 40 || e.y > carte.y + carte.h - 16) continue;
      if (places.some((p) => Math.abs(p.x - e.x) < 54 && Math.abs(p.y - e.y) < 30)) continue;
      places.push({ nom: c.nom, lat: c.lat, lon: c.lon, ...e });
    }
    const chemin = (l: string[]) => new Path2D(l.join(''));
    const p = { vue, carte, champs, cretes, etiquettes: places, terres: chemin(fond.terres), frontieres: chemin(fond.frontieres), france: chemin(fond.france) };
    prets.set(cle, p);
    return p;
  };

  /** Position dans les échéances (0 à n − 1) à l'instant t. */
  const position = (t: number) => {
    if (!Number.isFinite(t)) return fixe ?? b.pic;
    return Math.max(0, Math.min(n - 1, ((t - DEBUT) / FILM) * (n - 1)));
  };

  const graphe = (o: Outils, g: Bloc) => {
    const { ctx, t, sombre, ecrire } = o;
    const p = preparer(ctx, g);
    const { carte, vue } = p;
    const f = position(t);
    const k = Math.floor(f);
    const r = f - k;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 12);
    ctx.clip();
    ctx.fillStyle = sombre ? '#14284f' : '#dbe9f3';
    ctx.fillRect(g.x, g.y, g.w, g.h);
    // Le champ : l'échéance, puis la suivante en fondu.
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(p.champs[k], carte.x, carte.y, carte.w, carte.h);
    if (r > 0 && k + 1 < n) {
      ctx.globalAlpha = r;
      ctx.drawImage(p.champs[k + 1], carte.x, carte.y, carte.w, carte.h);
      ctx.globalAlpha = 1;
    }
    // Les crêtes avancent dans le sens de la houle, d'autant plus marquées que la mer est forte.
    const temps = Number.isFinite(t) ? t : 0.37;
    ctx.lineCap = 'round';
    for (const c of p.cretes) {
      const h = hauteurEn(v, Math.min(n - 1, Math.round(f)), c.lat, c.lon);
      const d = directionEn(v, Math.min(n - 1, Math.round(f)), c.lat, c.lon);
      if (h == null || d == null || h < 0.4) continue;
      const a = (d * Math.PI) / 180;
      const [ux, uy] = [Math.sin(a), -Math.cos(a)];
      const pas = 30;
      const avance = (((temps * (14 + h * 3) + c.graine * pas) % pas) + pas) % pas - pas / 2;
      const x = c.x + ux * avance;
      const y = c.y + uy * avance;
      if (x < carte.x || x > carte.x + carte.w || y < carte.y || y > carte.y + carte.h) continue;
      const taille = 4 + Math.min(8, h * 1.3);
      // Fondu à l'entrée et à la sortie du trajet : pas de saut quand la crête repart.
      const vie = 1 - Math.abs(avance) / (pas / 2);
      ctx.globalAlpha = Math.min(1, vie * 1.6) * (h < 1 ? 0.45 : 0.8);
      ctx.strokeStyle = h >= 4 ? '#ffffff' : 'rgba(255,255,255,0.9)';
      ctx.lineWidth = h >= 5 ? 2.2 : 1.6;
      ctx.beginPath();
      // Un arc ouvert vers l'arrière, comme une crête qui déferle vers l'avant.
      const devant = Math.atan2(uy, ux);
      ctx.arc(x - ux * taille, y - uy * taille, taille, devant - 0.95, devant + 0.95);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Les terres par-dessus le champ.
    ctx.save();
    ctx.translate(vue.tx, vue.ty);
    ctx.scale(vue.echelle, vue.echelle);
    ctx.fillStyle = sombre ? '#25365f' : '#ecebe5';
    ctx.fill(p.terres, 'evenodd');
    dessinerFrontieres(ctx, p.france, p.frontieres, null, sombre ? '#445784' : '#b3afa3', 1);
    ctx.fillStyle = sombre ? '#33467a' : '#fbfcfe';
    ctx.fill(p.france);
    ctx.strokeStyle = sombre ? '#7d90c0' : '#5d6b7a';
    ctx.lineWidth = 1.1 / vue.echelle;
    ctx.stroke(p.france);
    ctx.restore();
    // Hauteurs le long des côtes.
    for (const e of p.etiquettes) {
      const h = hauteurCoteA(v, f, e);
      if (h == null) continue;
      const s = `${metres(h)} m`;
      ctx.font = `900 16px ${POLICE}`;
      const w = ctx.measureText(s).width + 14;
      const [cr, cg, cb] = couleurVague(h);
      ctx.beginPath();
      ctx.roundRect(e.x - w / 2, e.y - 13, w, 26, 13);
      ctx.fillStyle = `rgb(${cr | 0},${cg | 0},${cb | 0})`;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      const clair = 0.299 * cr + 0.587 * cg + 0.114 * cb > 150;
      ecrire(s, e.x, e.y + 6, 16, 900, clair ? '#13233d' : '#ffffff', w, 'center');
    }
    // Moment montré, en haut à gauche.
    const quand = momentVagues(v.index.echeances[Math.min(n - 1, Math.round(f))]);
    ctx.font = `800 17px ${POLICE}`;
    const wq = ctx.measureText(quand).width + 26;
    ctx.beginPath();
    ctx.roundRect(carte.x + 12, carte.y + 12, wq, 34, 17);
    ctx.fillStyle = sombre ? 'rgba(11,21,51,0.86)' : 'rgba(255,255,255,0.92)';
    ctx.fill();
    ecrire(quand.charAt(0).toUpperCase() + quand.slice(1), carte.x + 25, carte.y + 35, 17, 800, sombre ? '#ffffff' : '#13233d', wq - 20);
    // Avancement du film, sous le moment.
    if (Number.isFinite(t)) {
      ctx.fillStyle = sombre ? 'rgba(255,255,255,0.25)' : 'rgba(19,35,61,0.18)';
      ctx.fillRect(carte.x + 26, carte.y + 52, wq - 28, 3);
      ctx.fillStyle = '#e00020';
      ctx.fillRect(carte.x + 26, carte.y + 52, (wq - 28) * (f / Math.max(1, n - 1)), 3);
    }
    // Échelle des hauteurs.
    const y0 = carte.y + carte.h;
    ctx.fillStyle = sombre ? '#0f1f45' : '#ffffff';
    ctx.fillRect(g.x, y0, g.w, LEGENDE);
    const x0 = g.x + 150;
    const lg = g.w - 150 - 24;
    const MAX = 8;
    const grad = ctx.createLinearGradient(x0, 0, x0 + lg, 0);
    for (const [h] of ECHELLE_VAGUES.filter(([h]) => h <= MAX)) {
      const [cr, cg, cb] = couleurVague(h);
      grad.addColorStop(h / MAX, `rgb(${cr | 0},${cg | 0},${cb | 0})`);
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x0, y0 + 12, lg, 14, 7);
    ctx.fill();
    ecrire('Hauteur des vagues', g.x + 16, y0 + 24, 14, 800, sombre ? '#ffffff' : '#13233d', 128);
    ecrire('(mètres)', g.x + 16, y0 + 42, 12, 600, sombre ? '#b9c4e0' : '#5d6b7a', 128);
    for (let h = 0; h <= MAX; h++) ecrire(h === MAX ? '8 et +' : String(h), x0 + (lg * h) / MAX, y0 + 44, 12.5, 800, sombre ? '#dfe6f7' : '#33435a', 60, h === 0 ? 'left' : h === MAX ? 'right' : 'center');
    ctx.restore();
  };

  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    // La carte prend la place des autres cartes de l'affiche.
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(ctx, { cases, pastille: 'VAGUES', temperature: [31, 102, 184], sansJours: true, deuxLignes: true, graphe: (o) => graphe(o, bloc) }, mise, hab, textes, ratio, instant);
  };
}
