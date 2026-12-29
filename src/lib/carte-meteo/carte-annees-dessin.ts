import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type TextesFiche } from './affiche-fiche';
import { CARTES_CIEL, type FondCiel } from './ciel-gris-dessin';
import type { CasesClimat } from './fiche-climat';
import { feuxArtifice, pictoSoir } from './reveillon-dessin';
import type { CielSoir } from './reveillon';
import { ajusterVue, versEcran, versMonde, type Boite, type Vue } from './projection-france';
import { bordFrance, dessinerFrontieres } from './lisere-cote';

/** Une station : sa couleur, et ce que dit son étiquette (« 1962 », « 20 cm »). */
export interface PointAnnee { nom: string; lat: number; lon: number; alt: number; couleur: string; grand: string; petit: string; /** Picto de nuit devant l'étiquette. */ ciel?: CielSoir; /** Étiquette de préférence à gauche du point. */ aGauche?: boolean }
/** Carte « une année par ville » : un point de couleur par station, une étiquette par grande ville (Noël blanc, premier 40°C). */
export interface CarteAnnees {
  points: PointAnnee[];
  villes: PointAnnee[];
  nbVilles: number;
  cases: CasesClimat;
  legende: { nom: string; couleur: string }[];
  pastille: string;
  flocons?: boolean;
  /** Feux d'artifice ou flocons, sur la mer seulement. */
  fete?: 'noel' | 'nouvel-an';
  /** Couleurs en aplat, sans contour de points : écart entre deux points (degrés de latitude). */
  aplat?: number;
  /** Bords des aplats adoucis. */
  lisse?: boolean;
  /** Routes en couleur (tracé dans le repère de la carte), sous les étiquettes. */
  lignes?: { d: string; couleur: string }[];
  /** Mer en couleurs : image dans la projection de la carte, et la boîte qu'elle couvre (repère de la carte). */
  mer?: { image: HTMLCanvasElement; boite: Boite };
  /** Villes en file le long d'une côte : étiquettes d'abord à côté du point, vers la terre puis vers la mer. */
  surCote?: boolean;
  /** Points serrés : l'étiquette va à la place libre la plus proche, reliée à son point par un trait. */
  relies?: boolean;
  fond: FondCiel;
}
type Ctx = CanvasRenderingContext2D;
interface Place { s: PointAnnee; x: number; y: number; w: number; px: number; py: number; /** Bout du trait, au bord de l'étiquette. */ lien?: [number, number] }
interface Prepare { vue: Vue; places: Place[]; points: { x: number; y: number; c: string }[]; lignes: { p: Path2D; couleur: string }[]; zone: Path2D; france: Path2D; terres: Path2D; frontieres: Path2D }
const HV = 40;
const POLICE = "'Inter Meteo', Inter, sans-serif";
/** Pied de la carte : la légende sur deux rangs. */
const LEGENDE = 62;
/** Largeur du picto de nuit d'une étiquette. */
const PICTO = 24;

export function dessinateurAnnees(c: CarteAnnees): (ctx: Ctx, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, t?: number) => void {
  // Des centaines de stations : des points plus petits.
  const rayon = c.points.length > 400 ? 3.1 : 4.6;
  const prets = new Map<string, Prepare>();
  const preparer = (ctx: Ctx, format: keyof typeof CARTES_CIEL): Prepare => {
    const connu = prets.get(format);
    if (connu) return connu;
    const b = CARTES_CIEL[format];
    const vue = ajusterVue(c.fond.boite, { gauche: b.x, haut: b.y + 4, droite: b.x + b.w, bas: b.y + b.h - LEGENDE }, 0.025);
    const places: Place[] = [];
    const aPlacer: { s: PointAnnee; x: number; y: number; w: number }[] = [];
    const points = c.points.map((s) => ({ ...versEcran(versMonde(s.lat, s.lon), vue), c: s.couleur }));
    for (const s of c.villes) {
      if (places.length >= c.nbVilles) break;
      const e = versEcran(versMonde(s.lat, s.lon), vue);
      ctx.font = `900 17px ${POLICE}`;
      const l1 = ctx.measureText(s.grand).width;
      ctx.font = `700 11.5px ${POLICE}`;
      const l2 = ctx.measureText(s.petit).width + 5;
      ctx.font = `800 12.5px ${POLICE}`;
      const w = Math.max(l1 + l2 + 16 + (s.ciel ? PICTO : 0), ctx.measureText(nomCarte(s)).width + 12);
      if (c.relies) {
        aPlacer.push({ s, x: e.x, y: e.y, w });
        if (aPlacer.length >= c.nbVilles) break;
        continue;
      }
      // Étiquette au-dessus du point, ou dessous si la place est prise ; sinon, décalée sur le côté. Perpignan d'abord un peu vers la mer, entre Toulouse et Marseille.
      const devant = (s.aGauche ? [-1, 1] : [1, -1]).map((d) => [e.x + d * (w / 2 + 9), e.y - HV / 2]).filter(([x]) => c.surCote && x - w / 2 > b.x + 4 && x + w / 2 < b.x + b.w - 4);
      const libre = [...devant, ...(s.nom.endsWith('Perpignan') ? [0.17, 0.36, 0, -0.36] : s.aGauche ? [-0.36, 0, 0.36] : [0, -0.36, 0.36]).flatMap((d) => [e.y - 6 - HV, e.y + 7].map((h) => [Math.max(b.x + w / 2 + 4, Math.min(b.x + b.w - w / 2 - 4, e.x + d * w)), h]))].find(([x, h]) => h > b.y + 4 && h + HV < b.y + b.h - LEGENDE + 6 && !places.some((o) => Math.abs(o.x - x) < (o.w + w) / 2 + 3 && Math.abs(o.y - h) < HV + 3) && !places.some((o) => Math.abs(o.px - x) < w / 2 + 6 && o.py > h - 6 && o.py < h + HV + 6));
      if (!libre || places.some((o) => Math.abs(o.x - e.x) < o.w / 2 + 6 && e.y > o.y - 6 && e.y < o.y + HV + 6)) continue;
      const [x, y] = libre;
      places.push({ s, x, y, w, px: e.x, py: e.y });
    }
    if (c.relies) places.push(...placerRelies(aPlacer, points, { x: b.x + 4, y: b.y + 4, w: b.w - 8, h: b.h - LEGENDE - 6 }).map(({ rang, ...o }) => ({ ...o, s: aPlacer[rang].s })));
    const chemin = (l: string[]) => new Path2D(l.join(''));
    const pret = { vue, places, points, lignes: (c.lignes ?? []).map((l) => ({ p: new Path2D(l.d), couleur: l.couleur })), zone: chemin(c.fond.france.filter((d) => c.fond.selection.has(d.code)).map((d) => d.d)), france: chemin(c.fond.france.map((d) => d.d)), terres: chemin(c.fond.terres), frontieres: chemin(c.fond.frontieres) };
    prets.set(format, pret);
    return pret;
  };

  /** Chaque pixel prend la couleur du point le plus proche : calculé une fois par format. */
  const aplats = new Map<string, HTMLCanvasElement>();
  const aplat = (points: Prepare['points'], pas: number, b: { x: number; y: number; w: number; h: number }) => {
    const cle = `${b.w}x${b.h}`;
    const connu = aplats.get(cle);
    if (connu) return connu;
    const NET = 2;
    const image = document.createElement('canvas');
    [image.width, image.height] = [b.w * NET, b.h * NET];
    const g = image.getContext('2d')!;
    // Des disques de plus en plus petits : chaque point garde le terrain le plus proche de lui.
    for (const k of [2.6, 1.9, 1.4, 1.1, 0.9, 0.75, 0.6, 0.45])
      for (const p of points) {
        g.beginPath();
        g.arc((p.x - b.x) * NET, (p.y - b.y) * NET, pas * k * NET, 0, 2 * Math.PI);
        g.fillStyle = p.c;
        g.fill();
      }
    let rendu = image;
    if (c.lisse) {
      rendu = document.createElement('canvas');
      [rendu.width, rendu.height] = [image.width, image.height];
      const doux = rendu.getContext('2d')!;
      // Le fond net reste dessous : le flou ne rend pas les bords du cadre transparents.
      doux.drawImage(image, 0, 0);
      doux.filter = `blur(${2.6 * NET}px)`;
      doux.drawImage(image, 0, 0);
    }
    aplats.set(cle, rendu);
    return rendu;
  };

  return (ctx, mise, hab, textes, ratio, instant = Infinity) => {
    const format = mise.id === 'print' ? '4x5' : mise.id;
    dessinerCadre(ctx, {
      cases: c.cases,
      pastille: c.pastille,
      temperature: [0, 0, 0],
      sansJours: true,
      deuxLignes: true,
      graphe({ t, sombre, bord, ecrire, boite }) {
        const b = CARTES_CIEL[format];
        const { vue, places, points, lignes, zone, france, terres, frontieres } = preparer(ctx, format);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 12);
        ctx.clip();
        ctx.fillStyle = sombre ? '#14284f' : '#cfe0ec';
        ctx.fillRect(b.x, b.y, b.w, b.h);
        if (c.fete === 'nouvel-an') feuxArtifice(ctx, b, Number.isFinite(t) ? t : null, sombre);
        ctx.save();
        ctx.translate(vue.tx, vue.ty);
        ctx.scale(vue.echelle, vue.echelle);
        const trait = (p: Path2D, couleur: string, l: number) => {
          ctx.strokeStyle = couleur;
          ctx.lineWidth = l / vue.echelle;
          ctx.lineJoin = 'round';
          ctx.stroke(p);
        };
        ctx.fillStyle = sombre ? '#25365f' : '#e6e3da';
        ctx.fill(terres, 'evenodd');
        // Les côtes du monde sont grossières : la mer les recouvre un peu, puis la France, plus précise, recouvre la mer.
        if (c.mer) {
          const m = c.mer.boite;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(c.mer.image, m.minX, m.minY, m.maxX - m.minX, m.maxY - m.minY);
        }
        ctx.fill(france);
        dessinerFrontieres(ctx, france, frontieres, null, sombre ? '#445784' : '#b3afa3', 1);
        ctx.fillStyle = sombre ? '#3a4d7d' : '#fbfcfe';
        ctx.fill(zone);
        trait(zone, sombre ? 'rgba(255,255,255,0.35)' : '#b9c4d3', 0.9);
        const bordTerre = bordFrance(c.fond.france);
        if (bordTerre) trait(bordTerre, sombre ? '#445784' : '#b3afa3', 1.6);
        ctx.restore();

        // Flocons : ils tombent dans la vidéo, immobiles sur l'image.
        const temps = Number.isFinite(t) ? t : 0;
        ctx.fillStyle = sombre ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.95)';
        for (let i = 0; (c.flocons || c.fete === 'noel') && i < 70; i++) {
          const r = 1.4 + (i % 4) * 0.7;
          const x = b.x + ((i * 137.5) % b.w) + 6 * Math.sin(temps * 1.1 + i);
          const y = b.y + ((i * 83.7 + temps * (16 + (i % 5) * 6)) % b.h);
          ctx.beginPath();
          ctx.arc(x, y, r, 0, 2 * Math.PI);
          ctx.fill();
        }

        const aL = lignes.length ? avance(t, 0.5, 0.8) : 0;
        if (aL > 0) {
          ctx.save();
          ctx.globalAlpha = aL;
          ctx.translate(vue.tx, vue.ty);
          ctx.scale(vue.echelle, vue.echelle);
          ctx.lineCap = 'round';
          for (const l of lignes) trait(l.p, sombre ? '#0b152e' : '#ffffff', 6.4);
          for (const l of lignes) trait(l.p, l.couleur, 4.2);
          ctx.restore();
        }
        const a0 = avance(t, 0.6, 0.8);
        if (a0 > 0 && c.aplat) {
          const pas = Math.abs(versEcran(versMonde(46, 2), vue).y - versEcran(versMonde(46 + c.aplat, 2), vue).y);
          ctx.save();
          ctx.globalAlpha = a0 * 0.8;
          ctx.translate(vue.tx, vue.ty);
          ctx.scale(vue.echelle, vue.echelle);
          ctx.clip(zone);
          ctx.scale(1 / vue.echelle, 1 / vue.echelle);
          ctx.translate(-vue.tx, -vue.ty);
          ctx.drawImage(aplat(points, pas, b), b.x, b.y, b.w, b.h);
          ctx.restore();
        } else if (a0 > 0) {
          ctx.globalAlpha = a0;
          for (const p of points) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, rayon, 0, 2 * Math.PI);
            ctx.fillStyle = p.c;
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = rayon > 4 ? 1.3 : 0.7;
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        places.forEach(({ px, py, lien }, i) => {
          const a = avance(t, 1.6 + (i / places.length) * 3.6, 0.4);
          if (a <= 0 || !lien) return;
          ctx.globalAlpha = a;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(...lien);
          ctx.strokeStyle = sombre ? '#ffffff' : '#39465c';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.globalAlpha = 1;
        });
        places.forEach(({ s, x, y, w, px, py }, i) => {
          const a = avance(t, 1.6 + (i / places.length) * 3.6, 0.4);
          if (a <= 0) return;
          ctx.globalAlpha = a;
          const haut = y + (1 - a) * 8;
          const { couleur } = s;
          boite({ x: x - w / 2, y: haut, w, h: HV }, '#ffffff', couleur, 9);
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(x - w / 2, haut, w, 23, [9, 9, 0, 0]);
          ctx.fillStyle = couleur;
          ctx.fill();
          ctx.restore();
          ctx.font = `900 17px ${POLICE}`;
          const l1 = ctx.measureText(s.grand).width;
          ctx.font = `700 11.5px ${POLICE}`;
          const l2 = ctx.measureText(s.petit).width + 5;
          const g = x - (l1 + l2 - (s.ciel ? PICTO : 0)) / 2;
          if (s.ciel) pictoSoir(ctx, s.ciel, g - PICTO / 2 - 1, haut + 11.5, 9);
          ecrire(s.grand, g, haut + 18, 17, 900, '#ffffff');
          ecrire(s.petit, g + l1 + 5, haut + 17.5, 11.5, 700, '#ffffff');
          ecrire(nomCarte(s), x, haut + 35, 12.5, 800, '#161b26', w - 6, 'center');
          // Le point de la station reste visible.
          ctx.beginPath();
          ctx.arc(px, py, 4.6, 0, 2 * Math.PI);
          ctx.fillStyle = couleur;
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.3;
          ctx.stroke();
          ctx.globalAlpha = 1;
        });

        // Légende : une couleur par époque.
        const encre = sombre ? '#ffffff' : '#202020';
        const y0 = b.y + b.h - LEGENDE + 6;
        boite({ x: b.x + 8, y: y0, w: b.w - 16, h: LEGENDE - 14 }, sombre ? 'rgba(11,21,46,0.92)' : 'rgba(255,255,255,0.94)', null, 12);
        // Quatre entrées : deux par rang, pour deux rangs pleins.
        const parRang = c.legende.length === 4 ? 2 : 3;
        c.legende.forEach((k, i) => {
          const [x, y] = [b.x + 26 + (i % parRang) * ((b.w - 30) / parRang), y0 + 16 + Math.floor(i / parRang) * 20];
          ctx.beginPath();
          ctx.arc(x, y, 6, 0, 2 * Math.PI);
          ctx.fillStyle = k.couleur;
          ctx.fill();
          ecrire(k.nom, x + 12, y + 5, 14, 700, encre);
        });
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
interface XY { x: number; y: number }
/** Place libre la plus proche du point : sans couvrir une étiquette ni un point, et sans croiser un autre trait. */
function placeLibre(p: XY, w: number, places: Omit<Place, 's'>[], points: XY[], cadre: { x: number; y: number; w: number; h: number }, depart: number): { x: number; y: number; lien: [number, number] } | null {
  const cote = (a: XY, b: XY, d: XY) => Math.sign((b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x));
  const croise = (a: XY, b: XY, d: XY, f: XY) => cote(a, b, d) !== cote(a, b, f) && cote(d, f, a) !== cote(d, f, b);
  const couvre = (x: number, y: number, l: number, q: XY, m: number) => Math.abs(q.x - x) < l / 2 + m && q.y > y - m && q.y < y + HV + m;
  const bout = (x: number, y: number): [number, number] => [Math.max(x - w / 2 + 8, Math.min(x + w / 2 - 8, p.x)), Math.max(y, Math.min(y + HV, p.y))];
  for (let r = depart; r <= 330; r += 10)
    for (let k = 0; k < 32; k++) {
      // D'abord au-dessus et au-dessous, puis de plus en plus de côté.
      const angle = (k % 2 ? 1 : -1) * (Math.PI / 2 + (Math.floor(k / 4) * Math.PI * (k % 4 < 2 ? 1 : -1)) / 16);
      const x = p.x + Math.cos(angle) * (r + (Math.abs(Math.cos(angle)) * w) / 2);
      const y = p.y + Math.sin(angle) * (r + 29) - HV / 2;
      if (x - w / 2 < cadre.x || x + w / 2 > cadre.x + cadre.w || y < cadre.y || y + HV > cadre.y + cadre.h) continue;
      if (couvre(x, y, w, p, 5) || points.some((q) => couvre(x, y, w, q, 6)) || places.some((o) => Math.abs(o.x - x) < (o.w + w) / 2 + 6 && Math.abs(o.y - y) < HV + 6)) continue;
      const lien = bout(x, y);
      const fin = { x: lien[0], y: lien[1] };
      // Un trait qui frôle un autre point ferait croire que l'étiquette est la sienne.
      const [vx, vy] = [fin.x - p.x, fin.y - p.y];
      const l2 = vx * vx + vy * vy || 1;
      const frole = points.some((q) => {
        if (Math.hypot(q.x - p.x, q.y - p.y) < 1) return false;
        const u = Math.max(0, Math.min(1, ((q.x - p.x) * vx + (q.y - p.y) * vy) / l2));
        return Math.hypot(q.x - p.x - u * vx, q.y - p.y - u * vy) < 6;
      });
      if (frole) continue;
      const traverse = places.some((o) => {
        if (o.lien && croise(p, fin, { x: o.px, y: o.py }, { x: o.lien[0], y: o.lien[1] })) return true;
        for (let i = 0; i <= 24; i++) {
          const q = { x: p.x + ((fin.x - p.x) * i) / 24, y: p.y + ((fin.y - p.y) * i) / 24 };
          if (couvre(o.x, o.y, o.w, q, 3)) return true;
          if (o.lien && couvre(x, y, w, { x: o.px + ((o.lien[0] - o.px) * i) / 24, y: o.py + ((o.lien[1] - o.py) * i) / 24 }, 3)) return true;
        }
        return false;
      });
      if (!traverse) return { x, y, lien };
    }
  return null;
}
/** Plusieurs rangements essayés (ordre, distance de départ) : on garde celui qui montre le plus d'étiquettes, les premières d'abord, puis les traits les plus courts. */
export function placerRelies(villes: (XY & { w: number })[], points: XY[], cadre: { x: number; y: number; w: number; h: number }): (Omit<Place, 's'> & { rang: number })[] {
  const rangs = villes.map((_, i) => i);
  const parX = [...rangs].sort((a, b) => villes[a].x - villes[b].x);
  const milieu = [...rangs].sort((a, b) => Math.abs(villes[a].x - cadre.x - cadre.w / 2) - Math.abs(villes[b].x - cadre.x - cadre.w / 2));
  const parY = [...rangs].sort((a, b) => villes[a].y - villes[b].y);
  let meilleur: (Omit<Place, 's'> & { rang: number })[] = [];
  let record = -Infinity;
  for (const ordre of [rangs, parX, [...parX].reverse(), milieu, [...milieu].reverse(), parY, [...parY].reverse()])
    for (const depart of [0, 30, 60, 100, 150]) {
      const posees: typeof meilleur = [];
      let note = 0;
      for (const rang of ordre) {
        const v = villes[rang];
        const l = placeLibre(v, v.w, posees, points, cadre, depart) ?? (depart ? placeLibre(v, v.w, posees, points, cadre, 0) : null);
        if (!l) continue;
        posees.push({ ...l, w: v.w, px: v.x, py: v.y, rang });
        note += (rang < 4 ? 4000 : 1000) - Math.hypot(l.lien[0] - v.x, l.lien[1] - v.y);
      }
      if (note > record) [record, meilleur] = [note, posees];
    }
  return meilleur.sort((a, b) => a.rang - b.rang);
}
const nomCarte = (s: PointAnnee) => (s.alt >= 700 ? `${s.nom} ${s.alt} m` : s.nom);
