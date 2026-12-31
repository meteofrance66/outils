/**
 * Animation « Pluie, neige, isobares et vent » : fond sombre, précipitations en couleurs (pluie en verts et jaunes, neige en bleus et violets),
 * isobares tous les 4 hPa avec les centres D et A, traînées blanches du vent qui suivent les isobares. 48 heures en une dizaine de secondes.
 */
import type { Habillage, Mise } from './affiche-style';
import { dessinerCadre, type Outils, type TextesFiche } from './affiche-fiche';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { MONDE_PX } from './projection-france';
import { centresAction, pressionEn, tracerIsobares, valeurEn, type Cadre, type GrilleEurope } from './isobares';
import { casesTempete, couleurEchelle, ECHELLE_NEIGE, ECHELLE_PLUIE, melanger, momentTempete, precipitationEn, type BilanTempete } from './tempete-europe';

type Bloc = { x: number; y: number; w: number; h: number };
const POLICE = "'Inter Meteo', Inter, sans-serif";
const RAD = Math.PI / 180;
const LEGENDE = 70;
const DEBUT = 0.8;
const FILM = 10;
export const DUREE_TEMPETE = DEBUT + FILM + 1.6;
/** Zone montrée : des îles Britanniques à l'Italie, la France au centre. */
export const VUE_TEMPETE = { ouest: -16, est: 21, sud: 37.5 };
const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2));

export function dessinateurTempete(grilles: GrilleEurope[], b: BilanTempete, fond: { terres: string[]; frontieres: string[] }) {
  const n = grilles.length;
  const cases = casesTempete(b);
  const prets = new Map<string, { cadre: Cadre; carte: Bloc; champs: HTMLCanvasElement[]; terres: Path2D; frontieres: Path2D; transfo: [number, number, number, number]; traits: { x: number; y: number; phase: number; lon: number; lat: number }[] }>();
  /** Isobares et centres d'une position (fractionnaire) du film, gardés pour ne pas les recalculer à chaque image. */
  const isos = new Map<string, { iso: ReturnType<typeof tracerIsobares>; centres: ReturnType<typeof centresAction>; g: GrilleEurope }>();

  const preparer = (g: Bloc) => {
    const cle = `${g.x},${g.y},${g.w},${g.h}`;
    const connu = prets.get(cle);
    if (connu) return connu;
    const carte = { x: g.x, y: g.y, w: g.w, h: g.h - LEGENDE };
    const cadre: Cadre = { ...VUE_TEMPETE, largeur: carte.w, hauteur: carte.h };
    const E = carte.w / ((cadre.est - cadre.ouest) * RAD);
    const yNord = merc(cadre.sud) + carte.h / E;
    // Pixels monde (contours des terres) → pixels de la carte : les deux sont en Mercator.
    const a = (2 * Math.PI * E) / MONDE_PX;
    const transfo: [number, number, number, number] = [a, (-180 - cadre.ouest) * RAD * E, a, (yNord - Math.PI) * E];
    const lon = (x: number) => cadre.ouest + x / E / RAD;
    const lat = (y: number) => (2 * Math.atan(Math.exp(yNord - y / E)) - Math.PI / 2) / RAD;
    const R = 2;
    const [L, H] = [Math.ceil(carte.w / R), Math.ceil(carte.h / R)];
    const champs = grilles.map((gr) => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [L, H];
      const g2 = c.getContext('2d')!;
      const img = g2.createImageData(L, H);
      for (let j = 0; j < H; j++) {
        const la = lat((j + 0.5) * R);
        for (let i = 0; i < L; i++) {
          const p = precipitationEn(gr, lon((i + 0.5) * R), la);
          if (!p) continue;
          const coul = couleurEchelle(p.neige ? ECHELLE_NEIGE : ECHELLE_PLUIE, p.mm);
          if (!coul) continue;
          const o = 4 * (j * L + i);
          img.data[o] = coul[0];
          img.data[o + 1] = coul[1];
          img.data[o + 2] = coul[2];
          img.data[o + 3] = 225;
        }
      }
      g2.putImageData(img, 0, 0);
      return c;
    });
    // Points de départ des traînées de vent, en quinconce un peu désordonné.
    let graine = 11;
    const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
    const traits: { x: number; y: number; phase: number; lon: number; lat: number }[] = [];
    for (let y = 10; y < carte.h; y += 26)
      for (let x = 10 + ((y / 26) % 2) * 13; x < carte.w; x += 30) {
        const [px, py] = [x + (hasard() - 0.5) * 18, y + (hasard() - 0.5) * 16];
        traits.push({ x: px, y: py, phase: hasard(), lon: lon(px), lat: lat(py) });
      }
    const p = { cadre, carte, champs, terres: new Path2D(fond.terres.join('')), frontieres: new Path2D(fond.frontieres.join('')), transfo, traits };
    prets.set(cle, p);
    return p;
  };

  const position = (t: number) => (Number.isFinite(t) ? Math.max(0, Math.min(n - 1, ((t - DEBUT) / FILM) * (n - 1))) : Math.max(0, grilles.findIndex((g) => g.valide === b.creux.quand)));

  const graphe = (o: Outils, g: Bloc) => {
    const { ctx, t, ecrire } = o;
    const p = preparer(g);
    const { carte, cadre } = p;
    const f = position(t);
    const k = Math.floor(f);
    const r = f - k;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 12);
    ctx.clip();
    ctx.fillStyle = '#0b1a33';
    ctx.fillRect(g.x, g.y, g.w, g.h);
    // Terres et frontières.
    ctx.save();
    ctx.translate(carte.x, carte.y);
    ctx.transform(p.transfo[0], 0, 0, p.transfo[2], p.transfo[1], p.transfo[3]);
    ctx.fillStyle = '#1f3253';
    ctx.fill(p.terres, 'evenodd');
    ctx.strokeStyle = 'rgba(160,185,225,0.45)';
    ctx.lineWidth = 0.9 / p.transfo[0];
    ctx.stroke(p.frontieres);
    ctx.strokeStyle = 'rgba(160,185,225,0.6)';
    ctx.stroke(p.terres);
    ctx.restore();
    // Précipitations : l'échéance, puis la suivante en fondu.
    // Léger flou : la grille du modèle (0,5°) ne fait pas de marches d'escalier.
    ctx.filter = 'blur(3px)';
    ctx.drawImage(p.champs[k], carte.x, carte.y, carte.w, carte.h);
    if (r > 0 && k + 1 < n) {
      ctx.globalAlpha = r;
      ctx.drawImage(p.champs[k + 1], carte.x, carte.y, carte.w, carte.h);
      ctx.globalAlpha = 1;
    }
    ctx.filter = 'none';
    // Pression du moment (interpolée au dixième d'échéance) : isobares, centres, vent.
    const cle = (Math.round(f * 10) / 10).toFixed(1);
    let iso = isos.get(cle);
    if (!iso) {
      const fk = Number(cle);
      const gk = melanger(grilles[Math.floor(fk)], grilles[Math.min(n - 1, Math.floor(fk) + 1)], fk - Math.floor(fk));
      iso = { iso: tracerIsobares(gk, cadre, 4), centres: centresAction(gk, cadre), g: gk };
      isos.set(cle, iso);
      if (isos.size > 400) isos.delete(isos.keys().next().value!);
    }
    // Traînées de vent : elles suivent les isobares (vent géostrophique tourné de 20° vers les basses pressions), d'autant plus longues que le vent est fort.
    const temps = Number.isFinite(t) ? t : 0.4;
    ctx.lineCap = 'round';
    for (const tr of p.traits) {
      const { lon, lat: la } = tr;
      const kmh = iso.g.vent ? valeurEn(iso.g, iso.g.vent, lon, la) : null;
      if (kmh == null || kmh < 18) continue;
      const d = 0.6;
      const [pe, po, pn, ps] = [pressionEn(iso.g, lon + d, la), pressionEn(iso.g, lon - d, la), pressionEn(iso.g, lon, la + d), pressionEn(iso.g, lon, la - d)];
      if (pe == null || po == null || pn == null || ps == null) continue;
      // Vent géostrophique : u = −∂p/∂y, v = ∂p/∂x (à un facteur près), puis 20° vers les basses pressions.
      const u = -(pn - ps);
      const v = (pe - po) / Math.cos(la * RAD);
      const ang = Math.atan2(v, u) + 20 * RAD;
      const [ux, uy] = [Math.cos(ang), -Math.sin(ang)];
      const longueur = Math.min(30, 6 + kmh * 0.32);
      const course = 34;
      const av = ((temps * (10 + kmh * 0.5) + tr.phase * course) % course) - course / 2;
      const vie = 1 - Math.abs(av) / (course / 2);
      const x = carte.x + tr.x + ux * av;
      const y = carte.y + tr.y + uy * av;
      const grad = ctx.createLinearGradient(x - ux * longueur, y - uy * longueur, x, y);
      const alpha = Math.min(0.95, 0.35 + kmh / 110) * Math.min(1, vie * 1.8);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, `rgba(255,255,255,${alpha.toFixed(3)})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = kmh >= 60 ? 2.4 : 1.7;
      ctx.beginPath();
      ctx.moveTo(x - ux * longueur, y - uy * longueur);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    // Isobares.
    ctx.save();
    ctx.translate(carte.x, carte.y);
    for (const l of iso.iso) {
      ctx.beginPath();
      for (let q = 0; q < l.points.length; q += 2) (q ? ctx.lineTo : ctx.moveTo).call(ctx, l.points[q], l.points[q + 1]);
      // Liseré sombre sous le trait blanc : lisible sur les couleurs vives.
      ctx.strokeStyle = 'rgba(8,18,40,0.55)';
      ctx.lineWidth = 3.4;
      ctx.stroke();
      ctx.strokeStyle = l.niveau % 20 === 0 ? '#ffffff' : 'rgba(255,255,255,0.85)';
      ctx.lineWidth = l.niveau % 20 === 0 ? 1.8 : 1.2;
      ctx.stroke();
    }
    ctx.restore();
    for (const c of iso.centres) {
      const [x, y] = [carte.x + c.x, carte.y + c.y];
      ecrire(c.type, x, y + 4, 30, 900, c.type === 'D' ? '#ff5a5a' : '#5aa9ff', 60, 'center');
      ecrire(`${c.hpa}`, x, y + 24, 15, 800, '#ffffff', 60, 'center');
    }
    // Moment montré.
    const quand = momentTempete(grilles[Math.min(n - 1, Math.round(f))].valide);
    ctx.font = `800 17px ${POLICE}`;
    const wq = ctx.measureText(quand).width + 26;
    ctx.beginPath();
    ctx.roundRect(carte.x + 12, carte.y + 12, wq, 34, 17);
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.fill();
    ecrire(quand.charAt(0).toUpperCase() + quand.slice(1), carte.x + 25, carte.y + 35, 17, 800, '#0b1a33', wq - 20);
    if (Number.isFinite(t)) {
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(carte.x + 26, carte.y + 52, wq - 28, 3);
      ctx.fillStyle = '#e00020';
      ctx.fillRect(carte.x + 26, carte.y + 52, (wq - 28) * (f / Math.max(1, n - 1)), 3);
    }
    // Légende : pluie et neige.
    const y0 = carte.y + carte.h;
    ctx.fillStyle = '#0f1f45';
    ctx.fillRect(g.x, y0, g.w, LEGENDE);
    const barre = (titre: string, e: [number, [number, number, number]][], x: number, w: number, y: number) => {
      ecrire(titre, x, y + 12, 12.5, 800, '#ffffff', 80);
      const xb = x + 82;
      const wb = w - 82;
      const pas = wb / e.length;
      e.forEach(([v, c], i) => {
        ctx.fillStyle = `rgb(${c.join(',')})`;
        ctx.fillRect(xb + i * pas, y + 2, pas + 0.5, 12);
        if (i % (e.length > 6 ? 2 : 1) === 0) ecrire(String(v).replace('.', ','), xb + i * pas, y + 27, 10.5, 700, '#c9d4ee', pas * 2);
      });
    };
    const demi = (g.w - 48) / 2;
    barre('Pluie (mm/3 h)', ECHELLE_PLUIE, g.x + 16, demi, y0 + 10);
    barre('Neige', ECHELLE_NEIGE, g.x + 32 + demi, demi, y0 + 10);
    ecrire('Isobares tous les 4 hPa · D : dépression · A : anticyclone · traits blancs : vent', g.x + 16, y0 + 60, 11.5, 600, '#c9d4ee', g.w - 32);
    ctx.restore();
  };

  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(ctx, { cases, pastille: 'TEMPÊTE', temperature: [43, 111, 214], sansJours: true, deuxLignes: true, graphe: (o) => graphe(o, bloc) }, mise, hab, textes, ratio, instant);
  };
}
