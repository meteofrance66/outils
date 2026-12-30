import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type Bloc, type TextesFiche } from './affiche-fiche';
import { casesCiel, cielDe, type BilanCiel, type Ciel, type PointCiel } from './ciel-gris';
import { calculerChamp } from './degrade-temperature';
import { bandeInversion } from './inversion-dessin';
import { ajusterVue, versEcran, versMonde, type Boite, type Point2D, type Vue } from './projection-france';
import { bordFrance, dessinerFrontieres, effacerCote } from './lisere-cote';

/** Lignes de pression et centres, en coordonnées « monde ». */
export interface Pression { lignes: { niveau: number; points: Point2D[] }[]; centres: (Point2D & { type: 'A' | 'D'; hpa: number })[] }
export interface FondCiel {
  /** Tous les départements, et ceux de la zone. */
  france: { code: string; d: string }[];
  selection: ReadonlySet<string>;
  terres: string[];
  frontieres: string[];
  boite: Boite;
}
export interface CarteCiel { /** Les trois étapes de l'inversion, sous la carte. */ explication?: boolean; lieu: string; points: PointCiel[]; villes: PointCiel[]; nbVilles: number; bilan: BilanCiel; pression: Pression | null; fond: FondCiel }

/** Place de la carte dans chaque format. */
export const CARTES_CIEL: Record<'4x5' | '16x9' | '9x16', Bloc> = {
  '4x5': { x: 48, y: 304, w: 704, h: 634 },
  '16x9': { x: 504, y: 36, w: 736, h: 622 },
  '9x16': { x: 40, y: 476, w: 640, h: 640 },
};
const BANDE = 184;
const LEGENDE = 330;
/** Part de soleil : du gris au jaune. */
const PALETTE: [number, [number, number, number]][] = [[0, [128, 137, 150]], [0.25, [172, 179, 189]], [0.45, [226, 226, 220]], [0.6, [255, 236, 170]], [1, [255, 199, 44]]];
function couleur(v: number): [number, number, number] {
  const k = Math.max(1, PALETTE.findIndex(([x]) => v <= x));
  const [[a, ca], [b, cb]] = v >= 1 ? [PALETTE[3], PALETTE[4]] : [PALETTE[k - 1], PALETTE[k]];
  const p = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return [0, 1, 2].map((i) => Math.round(ca[i] + (cb[i] - ca[i]) * p)) as [number, number, number];
}

type Ctx = CanvasRenderingContext2D;
const disque = (ctx: Ctx, x: number, y: number, r: number) => {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, 2 * Math.PI);
};
/** Picto du ciel, d'environ 2 r de large, centré en (x, y). */
function picto(ctx: Ctx, ciel: Ciel, x: number, y: number, r: number) {
  const soleil = (cx: number, cy: number, s: number) => {
    ctx.strokeStyle = '#f59f00';
    ctx.lineWidth = s * 0.28;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.moveTo(cx + Math.cos(a) * s * 1.42, cy + Math.sin(a) * s * 1.42);
      ctx.lineTo(cx + Math.cos(a) * s * 1.78, cy + Math.sin(a) * s * 1.78);
    }
    ctx.stroke();
    ctx.beginPath();
    disque(ctx, cx, cy, s);
    ctx.fillStyle = '#ffd43b';
    ctx.fill();
    ctx.lineWidth = s * 0.16;
    ctx.stroke();
  };
  const nuage = (cx: number, cy: number, s: number, fond: string) => {
    const trace = () => {
      ctx.beginPath();
      disque(ctx, cx - s * 0.62, cy + s * 0.12, s * 0.4);
      disque(ctx, cx - s * 0.08, cy - s * 0.18, s * 0.58);
      disque(ctx, cx + s * 0.58, cy + s * 0.08, s * 0.44);
      ctx.rect(cx - s * 0.62, cy + s * 0.05, s * 1.2, s * 0.47);
    };
    trace();
    ctx.strokeStyle = '#4a5361';
    ctx.lineWidth = s * 0.26;
    ctx.lineJoin = 'round';
    ctx.stroke();
    trace();
    ctx.fillStyle = fond;
    ctx.fill();
  };
  if (ciel === 'soleil') return soleil(x, y, r * 0.55);
  if (ciel === 'eclaircies') {
    soleil(x + r * 0.32, y - r * 0.26, r * 0.42);
    return nuage(x - r * 0.12, y + r * 0.24, r * 0.72, '#ffffff');
  }
  nuage(x, y - (ciel === 'pluie' ? r * 0.18 : 0), r * 0.88, ciel === 'pluie' ? '#8b95a5' : '#bcc3cd');
  if (ciel !== 'pluie') return;
  ctx.strokeStyle = '#1c7ed6';
  ctx.lineWidth = r * 0.17;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const dx of [-0.42, 0, 0.42]) {
    ctx.moveTo(x + dx * r, y + r * 0.52);
    ctx.lineTo(x + (dx - 0.12) * r, y + r * 0.86);
  }
  ctx.stroke();
}

interface Prepare { vue: Vue; image: HTMLCanvasElement; places: { p: PointCiel; x: number; y: number; w: number }[]; zone: Path2D; france: Path2D; terres: Path2D; frontieres: Path2D }
const HAUTEUR_VILLE = 50;

/** Dessinateur d'une carte : les calculs longs (couleurs, places des villes) ne sont faits qu'une fois par format, pas à chaque image de la vidéo. */
export function dessinateurCiel(c: CarteCiel): (ctx: Ctx, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, t?: number) => void {
  const prets = new Map<string, Prepare>();
  const place = (format: keyof typeof CARTES_CIEL): Bloc => (c.explication ? { ...CARTES_CIEL[format], h: CARTES_CIEL[format].h - BANDE - 10 } : CARTES_CIEL[format]);
  const preparer = (ctx: Ctx, format: keyof typeof CARTES_CIEL): Prepare => {
    const connu = prets.get(format);
    if (connu) return connu;
    const b = place(format);
    // Place gardée en bas pour la légende.
    const vue = ajusterVue(c.fond.boite, { gauche: b.x, haut: b.y + 6, droite: b.x + b.w, bas: b.y + b.h - (c.explication ? 12 : 44) }, 0.03);
    const monde = (x: number, y: number) => [(x - vue.tx) / vue.echelle, (y - vue.ty) / vue.echelle] as const;
    const [[x0, y0], [x1, y1]] = [monde(b.x, b.y), monde(b.x + b.w, b.y + b.h)];
    const marge = (x1 - x0) * 0.15;
    const proches = c.points.map((p) => ({ ...versMonde(p.lat, p.lon), v: p.part })).filter((p) => p.x > x0 - marge && p.x < x1 + marge && p.y > y0 - marge && p.y < y1 + marge);
    const champ = calculerChamp(proches, { x0, y0, x1, y1 }, 3 / vue.echelle, 0.22, 2);
    const image = document.createElement('canvas');
    if (champ) {
      image.width = champ.nx - 3;
      image.height = champ.ny - 3;
      const g = image.getContext('2d')!;
      const pixels = g.createImageData(image.width, image.height);
      for (let m = 0; m < image.height; m++)
        for (let k = 0; k < image.width; k++) {
          const o = 4 * (m * image.width + k);
          [pixels.data[o], pixels.data[o + 1], pixels.data[o + 2]] = couleur(champ.val[(m + 1) * champ.nx + k + 1]);
          pixels.data[o + 3] = 255;
        }
      g.putImageData(pixels, 0, 0);
    }
    const places: Prepare['places'] = [];
    for (const p of c.villes) {
      if (places.length >= c.nbVilles) break;
      const e = versEcran(versMonde(p.lat, p.lon), vue);
      ctx.font = "800 13px 'Inter Meteo', Inter, sans-serif";
      const w = Math.max(70, ctx.measureText(nomVille(p)).width + 8);
      // Au bord : le bloc glisse vers l'intérieur de la carte.
      const x = Math.max(b.x + w / 2 + 4, Math.min(b.x + b.w - w / 2 - 4, e.x));
      if (e.y < b.y + 26 || e.y > b.y + b.h - (x - w / 2 < b.x + LEGENDE + 14 ? 66 : 26)) continue;
      if (places.some((o) => Math.abs(o.x - x) < (o.w + w) / 2 + 2 && Math.abs(o.y - e.y) < HAUTEUR_VILLE)) continue;
      places.push({ p, x, y: e.y, w });
    }
    const chemin = (l: string[]) => new Path2D(l.join(''));
    const pret = { vue, image, places, zone: chemin(c.fond.france.filter((d) => c.fond.selection.has(d.code)).map((d) => d.d)), france: chemin(c.fond.france.map((d) => d.d)), terres: chemin(c.fond.terres), frontieres: chemin(c.fond.frontieres) };
    prets.set(format, pret);
    return pret;
  };

  return (ctx, mise, hab, textes, ratio, instant = Infinity) => {
    const format = mise.id === 'print' ? '4x5' : mise.id;
    dessinerCadre(ctx, {
      cases: casesCiel(c.bilan, c.lieu),
      pastille: 'CARTE MÉTÉO',
      temperature: [0, 0, 0],
      sansJours: true,
      deuxLignes: true,
      graphe(outils) {
        const { t, sombre, bord, ecrire, boite } = outils;
        const b = place(format);
        if (c.explication) bandeInversion(outils, { x: b.x, y: b.y + b.h + 10, w: b.w, h: BANDE }, 3.4);
        const { vue, image, places, zone, france, terres, frontieres } = preparer(ctx, format);
        const auMonde = (f: () => void) => {
          ctx.save();
          ctx.translate(vue.tx, vue.ty);
          ctx.scale(vue.echelle, vue.echelle);
          f();
          ctx.restore();
        };
        const trait = (p: Path2D, c1: string, l: number) => {
          ctx.strokeStyle = c1;
          ctx.lineWidth = l / vue.echelle;
          ctx.lineJoin = 'round';
          ctx.stroke(p);
        };
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 12);
        ctx.clip();
        ctx.fillStyle = sombre ? '#14284f' : '#cfe0ec';
        ctx.fillRect(b.x, b.y, b.w, b.h);
        auMonde(() => {
          ctx.fillStyle = sombre ? '#25365f' : '#e6e3da';
          ctx.fill(terres, 'evenodd');
          effacerCote(ctx, c.fond.france, france, sombre ? '#14284f' : '#cfe0ec');
          ctx.fill(france);
          dessinerFrontieres(ctx, france, frontieres, null, sombre ? '#445784' : '#b3afa3', 1);
        });
        ctx.save();
        ctx.translate(vue.tx, vue.ty);
        ctx.scale(vue.echelle, vue.echelle);
        ctx.clip(zone);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.globalAlpha = avance(t, 0.5, 1.2);
        ctx.imageSmoothingEnabled = true;
        if (image.width) ctx.drawImage(image, b.x, b.y, image.width * 3, image.height * 3);
        ctx.restore();
        auMonde(() => {
          trait(france, 'rgba(255,255,255,0.65)', 0.7);
          trait(zone, sombre ? 'rgba(255,255,255,0.8)' : 'rgba(70,76,88,0.6)', 0.9);
        });

        // Pression : lignes blanches et chiffres, puis les centres.
        const a = avance(t, 1.7, 1);
        if (c.pression && a > 0) {
          ctx.globalAlpha = a;
          const chiffres: Point2D[] = [];
          for (const l of c.pression.lignes) {
            const e = l.points.map((p) => versEcran(p, vue));
            const trace = () => {
              ctx.beginPath();
              e.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
            };
            ctx.lineJoin = 'round';
            trace();
            ctx.strokeStyle = 'rgba(35,48,72,0.55)';
            ctx.lineWidth = 3.4;
            ctx.stroke();
            trace();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.9;
            ctx.stroke();
            // Le chiffre là où la ligne est la plus loin des villes et des autres chiffres.
            const libre = (p: Point2D) => Math.min(...places.map((v) => Math.hypot((v.x - p.x) * 0.7, v.y - p.y)), ...chiffres.map((q) => Math.hypot(q.x - p.x, q.y - p.y) * 0.8), 90);
            const dedans = e.filter((p) => p.x > b.x + 26 && p.x < b.x + b.w - 26 && p.y > b.y + 16 && p.y < b.y + b.h - 62);
            const m = dedans.reduce<Point2D | null>((x, p) => (!x || libre(p) > libre(x) ? p : x), null);
            if (!m || libre(m) < 34) continue;
            chiffres.push(m);
            boite({ x: m.x - 19, y: m.y - 9, w: 38, h: 18 }, '#23304a', null, 9);
            ecrire(String(l.niveau), m.x, m.y + 4.5, 12.5, 800, '#ffffff', 34, 'center');
          }
          for (const k of c.pression.centres) {
            const p = versEcran(k, vue);
            if (p.x < b.x + 24 || p.x > b.x + b.w - 24 || p.y < b.y + 24 || p.y > b.y + b.h - 70 || places.some((v) => Math.abs(v.x - p.x) < v.w / 2 + 20 && Math.abs(v.y - p.y) < 46)) continue;
            ctx.beginPath();
            disque(ctx, p.x, p.y, 21);
            ctx.fillStyle = k.type === 'A' ? '#d2261b' : '#1c5fa8';
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ecrire(k.type, p.x, p.y + 10, 28, 900, '#ffffff', Infinity, 'center');
          }
          ctx.globalAlpha = 1;
        }

        places.forEach(({ p, x, y, w }, i) => {
          const av = avance(t, 2 + (i / places.length) * (c.explication ? 1.4 : 2.8), 0.4);
          if (av <= 0) return;
          ctx.globalAlpha = av;
          const haut = y - 24 + (1 - av) * 8;
          picto(ctx, cielDe(p), p.cielSeul ? x : x - 15, haut + 14, 16);
          const contour = (s: string, cx: number, cy: number, taille: number, align: CanvasTextAlign) => {
            ctx.font = `900 ${taille}px 'Inter Meteo', Inter, sans-serif`;
            ctx.textAlign = align;
            ctx.lineJoin = 'round';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 4;
            ctx.strokeText(s, cx, cy);
            ctx.fillStyle = '#161b26';
            ctx.fillText(s, cx, cy);
          };
          if (!p.cielSeul) contour(`${Math.round(p.tx)}°`, x + 4, haut + 21, 20, 'left');
          boite({ x: x - w / 2, y: haut + 30, w, h: 18 }, 'rgba(255,255,255,0.93)', null, 9);
          ecrire(nomVille(p), x, haut + 43.5, 13, 800, '#161b26', w - 6, 'center');
          ctx.globalAlpha = 1;
        });

        // Légende.
        const ly = b.y + b.h - 38;
        const lw = LEGENDE;
        boite({ x: b.x + 10, y: ly, w: lw, h: 29 }, sombre ? 'rgba(11,21,46,0.9)' : 'rgba(255,255,255,0.92)', null, 14);
        const encre = sombre ? '#ffffff' : '#202020';
        ecrire('Gris', b.x + 24, ly + 19.5, 14, 800, encre);
        ecrire('Grand soleil', b.x + lw - 4, ly + 19.5, 14, 800, encre, 100, 'right');
        const [g0, g1] = [b.x + 62, b.x + lw - 100];
        const g = ctx.createLinearGradient(g0, 0, g1, 0);
        for (let i = 0; i <= 10; i++) g.addColorStop(i / 10, `rgb(${couleur(i / 10).join(',')})`);
        ctx.beginPath();
        ctx.roundRect(g0, ly + 9, g1 - g0, 11, 5.5);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 12);
        ctx.strokeStyle = bord;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      },
    }, mise, hab, textes, ratio, instant);
  };
}
/** En montagne, l'altitude suit le nom : c'est elle qui explique le soleil. */
const nomVille = (p: PointCiel) => ((p.altVille ?? 0) >= 900 ? `${p.nom} ${p.altVille} m` : p.nom);
