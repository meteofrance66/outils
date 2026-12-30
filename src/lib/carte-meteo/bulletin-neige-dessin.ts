import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type TextesFiche } from './affiche-fiche';
import { casesBulletin, nombre, type Bulletin, type TypeZone } from './bulletin-neige';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { dessinerPictoAnime, type PictoAnime } from './pictos-animes';
import { ajusterVue, MONDE_PX, versEcran, versMonde, type Boite, type Vue } from './projection-france';
import { bordFrance, dessinerFrontieres, effacerCote } from './lisere-cote';

/**
 * Dessin du bulletin « Neige possible » : départements teintés par zone, étiquettes reliées aux pictos, flèche du flux d'air, dépression
 * et anticyclone, villes repères. Animé : les zones apparaissent l'une après l'autre, la flèche avance, les pictos bougent, la neige tombe
 * sur les zones de neige ; l'image fixe montre tout.
 */
export interface FondBulletin { france: { code: string; d: string }[]; terres: string[]; frontieres: string[]; boite: Boite }
export interface MasquesBulletin { neige: boolean; pluie: boolean; verglas: boolean; fleches: boolean; centres: boolean; vent: boolean; tombe: boolean }
/** Textes retouchés : par clé « zone-0 », « fleche-0 » ; [titre, détail]. */
export type Retouches = Record<string, [string, string]>;
type Ctx = CanvasRenderingContext2D;

export const STYLE_ZONES: Record<TypeZone, { fond: string; trait: string; nom: string; picto: string }> = {
  neige: { fond: 'rgba(125,190,245,0.5)', trait: '#3b8fd6', nom: 'Neige possible', picto: '/pictos-alertes/neige.svg' },
  pluie: { fond: 'rgba(37,99,235,0.42)', trait: '#1d4ed8', nom: 'Pluie abondante', picto: '/pictos-alertes/forte-pluie.svg' },
  verglas: { fond: 'rgba(147,51,234,0.16)', trait: '#9333ea', nom: 'Risque de verglas', picto: '/pictos-alertes/verglas.svg' },
};
/** Villes repères ; « g » : nom à gauche du point (Clermont-Ferrand, à la hauteur de Lyon). */
export const VILLES_BULLETIN: [string, number, number, 'g'?][] = [
  ['Lille', 50.63, 3.06], ['Rouen', 49.44, 1.1], ['Paris', 48.86, 2.35], ['Reims', 49.26, 4.03], ['Strasbourg', 48.57, 7.75], ['Rennes', 48.11, -1.68],
  ['Nantes', 47.22, -1.55], ['Dijon', 47.32, 5.04], ['Lyon', 45.76, 4.84], ['Clermont-Fd', 45.78, 3.08, 'g'], ['Bordeaux', 44.84, -0.58], ['Toulouse', 43.6, 1.44],
  ['Montpellier', 43.61, 3.88], ['Marseille', 43.3, 5.37], ['Nice', 43.7, 7.27], ['Perpignan', 42.7, 2.9], ['Ajaccio', 41.93, 8.74],
];
const POLICE = "'Inter Meteo', Inter, sans-serif";
const LEGENDE = 46;

/** Secondes réelles par seconde d'animation : un vent de 15 m/s parcourt 90 km par seconde de vidéo. */
const ACCELERE = 6000;
const PAS_VENT = 14;
/** Hasard reproductible : la même image pour le même instant, à l'aperçu comme à l'export. */
const hasard = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Vent en pixels par seconde d'animation, sur une grille d'écran (tous les PAS_VENT pixels du cadre). */
interface Rect { x: number; y: number; w: number; h: number }
const recouvre = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
interface VentEcran { x0: number; y0: number; nx: number; ny: number; dx: number[]; dy: number[]; moyen: [number, number] }
interface Prepare { vue: Vue; deps: Map<string, Path2D>; france: Path2D; terres: Path2D; frontieres: Path2D; vent: VentEcran | null; tombe: { type: 'neige' | 'pluie'; force: number; zone: Path2D }[] }

/** Point d'une flèche à l'écran, avec sa distance depuis la queue. */
interface PointFleche { x: number; y: number; s: number }
/** Trajet du flux rééchantillonné tous les 4 px puis lissé : une courbe souple, sans les coudes de la ligne de courant. */
function lisserFleche(brut: { x: number; y: number }[]): PointFleche[] {
  const pas = 4;
  let pts: { x: number; y: number }[] = [brut[0]];
  for (let k = 1; k < brut.length; k++) {
    const [a, b] = [brut[k - 1], brut[k]];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.round(d / pas));
    for (let j = 1; j <= n; j++) pts.push({ x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n });
  }
  // Moyennes glissantes successives, les deux bouts restant en place.
  for (let passe = 0; passe < 4; passe++) {
    const r = 6;
    pts = pts.map((p, k) => {
      if (k === 0 || k === pts.length - 1) return p;
      const m = Math.min(r, k, pts.length - 1 - k);
      let [x, y] = [0, 0];
      for (let j = -m; j <= m; j++) [x, y] = [x + pts[k + j].x, y + pts[k + j].y];
      return { x: x / (2 * m + 1), y: y / (2 * m + 1) };
    });
  }
  let s = 0;
  return pts.map((p, k) => {
    if (k) s += Math.hypot(p.x - pts[k - 1].x, p.y - pts[k - 1].y);
    return { ...p, s };
  });
}
function couperFleche(pts: PointFleche[], jusqua: number): PointFleche[] {
  const r = pts.filter((p) => p.s <= jusqua);
  const suivant = pts[r.length];
  if (suivant && r.length) {
    const a = r[r.length - 1];
    const f = (jusqua - a.s) / Math.max(1e-6, suivant.s - a.s);
    r.push({ x: a.x + (suivant.x - a.x) * f, y: a.y + (suivant.y - a.y) * f, s: jusqua });
  }
  return r;
}
/** Contour de la flèche : corps qui s'élargit depuis une queue fine, puis une large pointe dans l'axe de la courbe. */
function rubanFleche(pts: PointFleche[]): { forme: Path2D; base: PointFleche[] } {
  const L = pts[pts.length - 1].s;
  const tete = Math.min(40, L * 0.35);
  const corps = pts.filter((p) => p.s <= L - tete);
  if (corps.length < 2) corps.splice(0, corps.length, pts[0], pts[1]);
  const largeur = (s: number) => 5 + 15 * Math.min(1, s / Math.max(1, (L - tete) * 0.6));
  const tangente = (k: number, l: PointFleche[]) => {
    const [a, b] = [l[Math.max(0, k - 2)], l[Math.min(l.length - 1, k + 2)]];
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
  };
  const gauche: { x: number; y: number }[] = [];
  const droite: { x: number; y: number }[] = [];
  corps.forEach((p, k) => {
    const d = tangente(k, corps);
    const w = largeur(p.s) / 2;
    gauche.push({ x: p.x - d.y * w, y: p.y + d.x * w });
    droite.push({ x: p.x + d.y * w, y: p.y - d.x * w });
  });
  // Pointe : dans l'axe de la fin du corps, deux fois plus large que lui.
  const b = corps[corps.length - 1];
  const d = tangente(corps.length - 1, corps);
  const lt = largeur(b.s) + 22;
  const pointe = { x: b.x + d.x * tete, y: b.y + d.y * tete };
  const forme = new Path2D();
  gauche.forEach((p, k) => (k ? forme.lineTo(p.x, p.y) : forme.moveTo(p.x, p.y)));
  forme.lineTo(b.x - d.y * (lt / 2), b.y + d.x * (lt / 2));
  forme.lineTo(pointe.x, pointe.y);
  forme.lineTo(b.x + d.y * (lt / 2), b.y - d.x * (lt / 2));
  for (let k = droite.length - 1; k >= 0; k--) forme.lineTo(droite[k].x, droite[k].y);
  // Queue arrondie.
  forme.arc(corps[0].x, corps[0].y, largeur(0) / 2, Math.atan2(droite[0].y - corps[0].y, droite[0].x - corps[0].x), Math.atan2(gauche[0].y - corps[0].y, gauche[0].x - corps[0].x), true);
  forme.closePath();
  return { forme, base: corps.slice(0, Math.max(2, corps.length - 3)) };
}

export function dessinateurBulletin(b: Bulletin, fond: FondBulletin, masques: MasquesBulletin, retouches: Retouches, pictos: Map<string, PictoAnime | HTMLImageElement>) {
  const prets = new Map<string, Prepare>();
  /** Place de chaque étiquette (zones, flèche) par format : calculée une fois, sans chevauchement. */
  const placees = new Map<string, Map<string, Rect>>();
  const zones = b.zones.map((z, i) => ({ z, cle: `zone-${i}` })).filter(({ z }) => masques[z.type]);
  const fleches = masques.fleches ? b.fleches : [];
  const centres = masques.centres ? b.centres : [];
  const texte = (cle: string, defaut: [string, string]) => retouches[cle] ?? defaut;

  const preparer = (format: keyof typeof CARTES_CIEL): Prepare => {
    const connu = prets.get(format);
    if (connu) return connu;
    const c = CARTES_CIEL[format];
    const vue = ajusterVue(fond.boite, { gauche: c.x, haut: c.y, droite: c.x + c.w, bas: c.y + c.h - LEGENDE }, 0.04);
    const deps = new Map(fond.france.map((d) => [d.code, new Path2D(d.d)]));
    const tombe: Prepare['tombe'] = [];
    // La neige ne tombe pas ici : son picto est déjà animé (flocons qui tombent du nuage).
    for (const type of ['pluie'] as const)
      for (const force of [1, 2, 3]) {
        const l = b.pluies.filter((p) => p.type === type && p.force === force);
        if (!l.length) continue;
        const zone = new Path2D();
        for (const p of l) {
          const d = deps.get(p.dep);
          if (d) zone.addPath(d);
        }
        tombe.push({ type, force, zone });
      }
    const pret = { vue, deps, france: new Path2D(fond.france.map((d) => d.d).join('')), terres: new Path2D(fond.terres.join('')), frontieres: new Path2D(fond.frontieres.join('')), vent: ventEcran(vue, c), tombe };
    prets.set(format, pret);
    return pret;
  };

  /** Vent du CEP ramené à l'écran : la carte est en Mercator, donc l'est est à droite et le nord en haut partout. */
  function ventEcran(vue: Vue, c: { x: number; y: number; w: number; h: number }): VentEcran | null {
    const g = b.vent;
    if (!g) return null;
    const nx = Math.ceil(c.w / PAS_VENT) + 1;
    const ny = Math.ceil(c.h / PAS_VENT) + 1;
    const dx: number[] = [];
    const dy: number[] = [];
    let [sx, sy] = [0, 0];
    for (let i = 0; i < ny; i++)
      for (let j = 0; j < nx; j++) {
        const wx = (c.x + j * PAS_VENT - vue.tx) / vue.echelle;
        const wy = (c.y + i * PAS_VENT - vue.ty) / vue.echelle;
        const lon = (wx / MONDE_PX) * 360 - 180;
        const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * wy) / MONDE_PX))) * 180) / Math.PI;
        const fi = Math.max(0, Math.min(g.nLat - 1.001, (lat - g.lat0) / g.pas));
        const fj = Math.max(0, Math.min(g.nLon - 1.001, (lon - g.lon0) / g.pas));
        const [a, bb] = [Math.floor(fi), Math.floor(fj)];
        const [p, q] = [fi - a, fj - bb];
        const lire = (t: number[]) => (1 - p) * ((1 - q) * t[a * g.nLon + bb] + q * t[a * g.nLon + bb + 1]) + p * ((1 - q) * t[(a + 1) * g.nLon + bb] + q * t[(a + 1) * g.nLon + bb + 1]);
        // Pixels par mètre à cette latitude.
        const pxm = (vue.echelle * MONDE_PX) / 360 / (111_320 * Math.cos((lat * Math.PI) / 180));
        const [u, v] = [lire(g.u) * ACCELERE * pxm, -lire(g.v) * ACCELERE * pxm];
        dx.push(u);
        dy.push(v);
        sx += u;
        sy += v;
      }
    return { x0: c.x, y0: c.y, nx, ny, dx, dy, moyen: [sx / dx.length, sy / dx.length] };
  }

  return (ctx: Ctx, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const format = mise.id === 'print' ? '4x5' : mise.id;
    dessinerCadre(ctx, {
      cases: casesBulletin(b),
      pastille: 'BULLETIN',
      temperature: [0, 0, 0],
      sansJours: true,
      deuxLignes: true,
      graphe({ t, sombre, bord, ecrire, boite }) {
        const c = CARTES_CIEL[format];
        const cadre = c;
        const { vue, deps, france, terres, frontieres } = preparer(format);
        const ecran = (lat: number, lon: number) => versEcran(versMonde(lat, lon), vue);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(cadre.x, cadre.y, cadre.w, cadre.h, 12);
        ctx.clip();
        ctx.fillStyle = sombre ? '#14284f' : '#cfe0ec';
        ctx.fillRect(cadre.x, cadre.y, cadre.w, cadre.h);
        const monde = (dessin: () => void) => {
          ctx.save();
          ctx.translate(vue.tx, vue.ty);
          ctx.scale(vue.echelle, vue.echelle);
          dessin();
          ctx.restore();
        };
        const trait = (p: Path2D, couleur: string, l: number) => {
          ctx.strokeStyle = couleur;
          ctx.lineWidth = l / vue.echelle;
          ctx.lineJoin = 'round';
          ctx.stroke(p);
        };
        monde(() => {
          ctx.fillStyle = sombre ? '#25365f' : '#e6e3da';
          ctx.fill(terres, 'evenodd');
          effacerCote(ctx, fond.france, france, sombre ? '#14284f' : '#cfe0ec');
          dessinerFrontieres(ctx, france, frontieres, null, sombre ? '#445784' : '#b3afa3', 1);
          ctx.fillStyle = sombre ? '#3a4d7d' : '#fbfcfe';
          ctx.fill(france);
          for (const p of deps.values()) trait(p, sombre ? 'rgba(255,255,255,0.18)' : '#d3dae4', 0.7);
          const bord = bordFrance(fond.france);
          if (bord) trait(bord, sombre ? '#445784' : '#b3afa3', 1.6);
        });

        // Zones, l'une après l'autre ; le verglas en hachures par-dessus.
        zones.forEach(({ z }, i) => {
          const a = avance(t, 0.5 + i * 0.45, 0.6);
          if (a <= 0) return;
          const style = STYLE_ZONES[z.type];
          const union = new Path2D();
          for (const d of z.deps) {
            const p = deps.get(d);
            if (p) union.addPath(p);
          }
          ctx.save();
          ctx.globalAlpha = a;
          monde(() => {
            if (z.type === 'verglas') {
              ctx.save();
              ctx.clip(union);
              ctx.scale(1 / vue.echelle, 1 / vue.echelle);
              ctx.strokeStyle = 'rgba(147,51,234,0.55)';
              ctx.lineWidth = 2;
              for (let x = -4000; x < 4000; x += 9) {
                ctx.beginPath();
                ctx.moveTo(x, -4000);
                ctx.lineTo(x + 4000, 0);
                ctx.stroke();
              }
              ctx.restore();
            }
            ctx.fillStyle = style.fond;
            ctx.fill(union);
            trait(union, style.trait, z.type === 'neige' ? 2.2 : 1.6);
          });
          ctx.restore();
        });

        // Pluie et neige qui tombent, là où le modèle en prévoit ; l'image fixe les montre figées.
        const prepare = preparer(format);
        const tt = Number.isFinite(t) ? t : 4.1;
        if (masques.tombe && prepare.tombe.length) {
          const apparu = Number.isFinite(t) ? avance(t, 0.3, 0.8) : 1;
          // Dérive horizontale avec le vent moyen, bornée pour rester lisible.
          const derive = prepare.vent ? Math.max(-60, Math.min(60, prepare.vent.moyen[0])) : 0;
          for (const { type, force, zone } of prepare.tombe) {
            ctx.save();
            // Découpe aux départements : posée hors de monde(), dont le restore l'annulerait.
            const m = ctx.getTransform();
            ctx.translate(vue.tx, vue.ty);
            ctx.scale(vue.echelle, vue.echelle);
            ctx.clip(zone);
            ctx.setTransform(m);
            ctx.globalAlpha = apparu;
            const n = Math.round((type === 'pluie' ? [0, 150, 260, 380] : [0, 120, 190, 270])[force] * (cadre.w * cadre.h) / 300_000);
            if (type === 'pluie') {
              // Gouttes fines et courtes, plus nettes en tête qu'en queue.
              const vy = 360;
              const vx = derive * 0.8;
              ctx.lineCap = 'round';
              ctx.lineWidth = 1.3;
              const tete = sombre ? 'rgba(186,215,255,0.8)' : 'rgba(37,99,235,0.55)';
              const queue = sombre ? 'rgba(186,215,255,0.25)' : 'rgba(37,99,235,0.16)';
              const traits: [number, number, number, number][] = [];
              for (let i = 0; i < n; i++) {
                const k = i * 7.13 + force * 1000;
                const v = vy * (0.85 + 0.3 * hasard(k + 3));
                const l = 6 + force * 1.5 + hasard(k + 4) * 3;
                const y = cadre.y + ((hasard(k) * cadre.h + tt * v) % cadre.h);
                const x = cadre.x + ((((hasard(k + 1) * cadre.w + tt * vx) % cadre.w) + cadre.w) % cadre.w);
                traits.push([x, y, (vx / v) * l, l]);
              }
              for (const [coul, de, a2] of [[queue, 1, 0.45], [tete, 0.45, 0]] as const) {
                ctx.strokeStyle = coul;
                ctx.beginPath();
                for (const [x, y, dx, l] of traits) {
                  ctx.moveTo(x - dx * de, y - l * de);
                  ctx.lineTo(x - dx * a2, y - l * a2);
                }
                ctx.stroke();
              }
            } else {
              // Vrais flocons : étoiles à six branches qui tournent doucement et se balancent en tombant.
              ctx.lineCap = 'round';
              for (let i = 0; i < n; i++) {
                const k = i * 5.71 + force * 2000;
                const v = 22 + 18 * hasard(k + 3);
                const r = 3 + force * 0.6 + hasard(k + 5) * 2.5;
                const y = cadre.y + ((hasard(k) * cadre.h + tt * v) % cadre.h);
                const x = cadre.x + ((((hasard(k + 1) * cadre.w + tt * derive * 0.4 + 9 * Math.sin(tt * 0.9 + i * 1.7)) % cadre.w) + cadre.w) % cadre.w);
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(hasard(k + 6) * Math.PI + tt * 0.6 * (hasard(k + 7) - 0.5));
                ctx.beginPath();
                for (let b6 = 0; b6 < 3; b6++) {
                  const ang = (b6 * Math.PI) / 3;
                  const [c6, s6] = [Math.cos(ang) * r, Math.sin(ang) * r];
                  ctx.moveTo(-c6, -s6);
                  ctx.lineTo(c6, s6);
                }
                ctx.strokeStyle = sombre ? 'rgba(20,40,90,0.35)' : 'rgba(59,130,200,0.45)';
                ctx.lineWidth = 3.2;
                ctx.stroke();
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.4;
                ctx.stroke();
                ctx.restore();
              }
            }
            ctx.restore();
          }
        }

        // Vent à 1 500 m : quelques longs filets discrets qui glissent dans le sens du vent, plus vite là où il souffle fort.
        const ve = prepare.vent;
        if (masques.vent && ve) {
          const apparu = Number.isFinite(t) ? avance(t, 0.2, 1) : 1;
          const lire = (x: number, y: number): [number, number] => {
            const fj = Math.max(0, Math.min(ve.nx - 1.001, (x - ve.x0) / PAS_VENT));
            const fi = Math.max(0, Math.min(ve.ny - 1.001, (y - ve.y0) / PAS_VENT));
            const [a, c] = [Math.floor(fi), Math.floor(fj)];
            const [p, q] = [fi - a, fj - c];
            const m = (tab: number[]) => (1 - p) * ((1 - q) * tab[a * ve.nx + c] + q * tab[a * ve.nx + c + 1]) + p * ((1 - q) * tab[(a + 1) * ve.nx + c] + q * tab[(a + 1) * ve.nx + c + 1]);
            return [m(ve.dx), m(ve.dy)];
          };
          const VIE = 3.2;
          const DT = 1 / 15;
          const TRAINE = 14;
          const n = Math.round((cadre.w * cadre.h) / 4200);
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          const teinte = sombre ? '255,255,255' : '51,65,85';
          for (let i = 0; i < n; i++) {
            const phase = hasard(i * 3.7) * VIE;
            const cycle = Math.floor((tt + phase) / VIE);
            const age = tt + phase - cycle * VIE;
            let x = cadre.x + hasard(i * 1.3 + cycle * 91.7) * cadre.w;
            let y = cadre.y + hasard(i * 2.9 + cycle * 53.1) * cadre.h;
            const pts: [number, number][] = [[x, y]];
            const pas = Math.floor(age / DT);
            for (let k = 0; k < pas; k++) {
              const [u, v] = lire(x, y);
              x += u * DT;
              y += v * DT;
              pts.push([x, y]);
            }
            const [u, v] = lire(x, y);
            pts.push([x + u * (age - pas * DT), y + v * (age - pas * DT)]);
            const vus = pts.slice(-TRAINE);
            if (vus.length < 3) continue;
            // Apparaît et s'efface en douceur ; la queue s'estompe (trois tronçons).
            const vie = Math.sin((Math.PI * age) / VIE);
            const base = apparu * vie * (sombre ? 0.55 : 0.32);
            const tiers = Math.max(1, Math.floor((vus.length - 1) / 3));
            for (let k = 0; k < 3; k++) {
              const morceau = vus.slice(k * tiers, k === 2 ? vus.length : (k + 1) * tiers + 1);
              if (morceau.length < 2) continue;
              ctx.strokeStyle = `rgba(${teinte},${base * (0.25 + 0.375 * k)})`;
              ctx.lineWidth = 1 + 0.3 * k;
              ctx.beginPath();
              morceau.forEach(([px, py], j) => (j ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
              ctx.stroke();
            }
          }
          ctx.restore();
        }

        // Étiquettes : placées une fois pour toutes, chacune au plus près de son point sans recouvrir les autres, les villes, la dépression.
        const mesure = (titre: string, detail: string) => {
          ctx.save();
          ctx.font = `800 15px ${POLICE}`;
          const w1 = ctx.measureText(titre).width;
          ctx.font = `600 12.5px ${POLICE}`;
          const w2 = detail ? ctx.measureText(detail).width : 0;
          ctx.restore();
          return { w: Math.min(cadre.w - 20, Math.max(w1, w2) + 24), h: detail ? 44 : 28 };
        };
        let places = placees.get(format);
        if (!places) {
          places = new Map();
          const obstacles: { r: Rect; poids: number }[] = [];
          ctx.save();
          ctx.font = `700 12.5px ${POLICE}`;
          for (const [nom, lat, lon, cote] of VILLES_BULLETIN) {
            const e = ecran(lat, lon);
            const w = ctx.measureText(nom).width + 10;
            obstacles.push({ r: { x: cote ? e.x - w : e.x - 4, y: e.y - 9, w: w + 4, h: 18 }, poids: 2 });
          }
          ctx.restore();
          for (const cn of centres) {
            const e = ecran(cn.lat, cn.lon);
            obstacles.push({ r: { x: e.x - 70, y: e.y - 24, w: 140, h: 88 }, poids: 6 });
          }
          // Pictos des zones : le premier au-dessus du cœur de la zone.
          for (const { z } of zones) z.pictos.forEach((p, k) => { const e = ecran(p.lat, p.lon); const tl = k ? 34 : 44; obstacles.push({ r: { x: e.x - tl / 2, y: e.y - tl / 2 - (k ? 0 : 34), w: tl, h: tl }, poids: 3 }); });
          for (const f of fleches) for (const p of f.points) { const e = ecran(p.lat, p.lon); obstacles.push({ r: { x: e.x - 8, y: e.y - 8, w: 16, h: 16 }, poids: 1 }); }
          const demandes = [
            ...zones.map(({ z, cle }) => { const e = ecran(z.lat, z.lon); const [ti, de] = texte(cle, [z.titre, z.detail]); return { cle, ax: e.x, ay: e.y + 14, ...mesure(ti, de) }; }),
            ...fleches.map((f, i) => { const e = ecran(f.points[0].lat, f.points[0].lon); const [ti, de] = texte(`fleche-${i}`, [f.titre, f.detail]); return { cle: `fleche-${i}`, ax: e.x, ay: e.y - 22, ...mesure(ti, de) }; }),
          ];
          const posees: Rect[] = [];
          for (const d of demandes) {
            let meilleur: { r: Rect; score: number } | null = null;
            // Grille de positions autour du point (jusqu'à une largeur d'étiquette de côté, 120 px en hauteur).
            for (let dy = -d.h - 120; dy <= 120; dy += 12)
              for (let dx = -1.2 * d.w; dx <= 1.2 * d.w + 1; dx += d.w / 8) {
                const r = {
                  x: Math.max(cadre.x + 8, Math.min(cadre.x + cadre.w - d.w - 8, d.ax - d.w / 2 + dx)),
                  y: Math.max(cadre.y + 8, Math.min(cadre.y + cadre.h - LEGENDE - d.h - 4, d.ay + dy)),
                  w: d.w,
                  h: d.h,
                };
                const score = posees.reduce((t2, q) => t2 + 30 * recouvre(r, q), 0) + obstacles.reduce((t2, o) => t2 + o.poids * recouvre(r, o.r), 0) + 2 * Math.hypot(Math.max(0, r.x - d.ax, d.ax - r.x - r.w), Math.max(0, r.y - d.ay, d.ay - r.y - r.h));
                if (!meilleur || score < meilleur.score) meilleur = { r, score };
              }
            posees.push(meilleur!.r);
            places.set(d.cle, meilleur!.r);
          }
          placees.set(format, places);
        }

        // Flèche du flux d'air : elle avance, tête comprise.
        fleches.forEach((f, i) => {
          const a = avance(t, 1.4, 1.4);
          if (a <= 0) return;
          const tout = lisserFleche(f.points.map((p) => ecran(p.lat, p.lon)));
          const longueur = tout[tout.length - 1].s;
          // Elle grandit depuis sa queue ; la pointe la suit.
          const vus = couperFleche(tout, longueur * a);
          if (vus.length >= 2 && vus[vus.length - 1].s >= 40) {
            const { forme, base } = rubanFleche(vus);
            ctx.save();
            ctx.shadowColor = 'rgba(15,23,42,0.28)';
            ctx.shadowBlur = 10;
            ctx.shadowOffsetY = 3;
            const [q0, q1] = [vus[0], vus[vus.length - 1]];
            const degrade = ctx.createLinearGradient(q0.x, q0.y, q1.x, q1.y);
            degrade.addColorStop(0, 'rgba(125,211,252,0.75)');
            degrade.addColorStop(0.55, '#38bdf8');
            degrade.addColorStop(1, '#0284c7');
            ctx.fillStyle = degrade;
            ctx.fill(forme);
            ctx.shadowColor = 'transparent';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.5;
            ctx.lineJoin = 'round';
            ctx.stroke(forme);
            // Une fois posée, de fins tirets blancs coulent au milieu dans le sens du flux (vidéo).
            if (Number.isFinite(t) && a >= 1) {
              ctx.beginPath();
              base.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
              ctx.setLineDash([9, 17]);
              ctx.lineDashOffset = -t * 60;
              ctx.lineCap = 'round';
              ctx.strokeStyle = 'rgba(255,255,255,0.8)';
              ctx.lineWidth = 2.5;
              ctx.stroke();
              ctx.setLineDash([]);
            }
            ctx.restore();
          }
          const [titre, detail] = texte(`fleche-${i}`, [f.titre, f.detail]);
          const r = places.get(`fleche-${i}`);
          if (r) etiquette(r, titre, detail, '#0284c7', avance(t, 1.6, 0.5));
        });

        // Villes repères.
        for (const [nom, lat, lon, cote] of VILLES_BULLETIN) {
          const e = ecran(lat, lon);
          ctx.beginPath();
          ctx.arc(e.x, e.y, 3.2, 0, 2 * Math.PI);
          ctx.fillStyle = sombre ? '#ffffff' : '#1f2937';
          ctx.fill();
          ctx.save();
          ctx.font = `700 12.5px ${POLICE}`;
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = sombre ? 'rgba(11,21,46,0.85)' : 'rgba(255,255,255,0.92)';
          ctx.lineJoin = 'round';
          ctx.textAlign = cote ? 'right' : 'left';
          const nx = cote ? e.x - 6 : e.x + 6;
          ctx.strokeText(nom, nx, e.y + 4);
          ctx.fillStyle = sombre ? '#ffffff' : '#1f2937';
          ctx.fillText(nom, nx, e.y + 4);
          ctx.restore();
        }

        // Dépression et anticyclone.
        centres.forEach((cn, i) => {
          const a = avance(t, 1.8 + i * 0.3, 0.5);
          if (a <= 0) return;
          const e = ecran(cn.lat, cn.lon);
          if (e.x < cadre.x + 20 || e.x > cadre.x + cadre.w - 20 || e.y < cadre.y + 20 || e.y > cadre.y + cadre.h - LEGENDE) return;
          ctx.save();
          ctx.globalAlpha = a;
          ctx.translate(e.x, e.y);
          ctx.scale(0.6 + 0.4 * a, 0.6 + 0.4 * a);
          ctx.beginPath();
          ctx.arc(0, 0, 21, 0, 2 * Math.PI);
          ctx.fillStyle = cn.type === 'D' ? '#dc2626' : '#2563eb';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
          ecrire(cn.type, 0, 9, 25, 900, '#ffffff', 40, 'center');
          ctx.restore();
          ctx.globalAlpha = a;
          const [titre, detail] = texte(`centre-${i}`, [cn.type === 'D' ? 'Dépression' : 'Anticyclone', `${nombre(cn.hpa)} hPa`]);
          // Texte gardé dans le cadre : décalé vers l'intérieur près d'un bord.
          const tx = Math.max(cadre.x + 70, Math.min(cadre.x + cadre.w - 70, e.x));
          ecrire(titre, tx, e.y + 40, 14, 800, sombre ? '#ffffff' : '#1f2937', 130, 'center');
          ecrire(detail, tx, e.y + 56, 12.5, 600, sombre ? '#dbe4f3' : '#475569', 130, 'center');
          ctx.globalAlpha = 1;
        });

        // Étiquettes des zones et pictos animés.
        zones.forEach(({ z, cle }, i) => {
          const a = avance(t, 2.4 + i * 0.4, 0.5);
          if (a <= 0) return;
          const style = STYLE_ZONES[z.type];
          const picto = pictos.get(style.picto);
          z.pictos.forEach((p, k) => {
            const e = ecran(p.lat, p.lon);
            const taille = k ? 34 : 44;
            ctx.save();
            ctx.globalAlpha = a;
            const x = e.x - taille / 2;
            const y = e.y - taille / 2 - (k ? 0 : 34);
            if (picto && 'couches' in picto) dessinerPictoAnime(ctx, picto, x, y, taille, Number.isFinite(t) ? t : 0, i + k);
            else if (picto) ctx.drawImage(picto, x, y, taille, taille);
            ctx.restore();
          });
          const [titre, detail] = texte(cle, [z.titre, z.detail]);
          const r = places.get(cle);
          if (r) etiquette(r, titre, detail, style.trait, a);
        });

        function etiquette({ x: bx, y: by, w, h }: Rect, titre: string, detail: string, couleur: string, a: number) {
          if (a <= 0) return;
          ctx.save();
          ctx.globalAlpha = a;
          boite({ x: bx, y: by + (1 - a) * 6, w, h }, sombre ? 'rgba(11,21,46,0.92)' : 'rgba(255,255,255,0.96)', couleur, 9);
          ctx.fillStyle = couleur;
          ctx.fillRect(bx, by + (1 - a) * 6 + 6, 4, h - 12);
          ecrire(titre, bx + 12, by + (1 - a) * 6 + 19, 15, 800, sombre ? '#ffffff' : '#111827', w - 18);
          if (detail) ecrire(detail, bx + 12, by + (1 - a) * 6 + 36, 12.5, 600, sombre ? '#dbe4f3' : '#475569', w - 18);
          ctx.restore();
        }

        // Légende : les éléments montrés.
        const entrees: { nom: string; dessin: (x: number, y: number) => void }[] = [
          ...(['neige', 'pluie', 'verglas'] as const).filter((ty) => zones.some(({ z }) => z.type === ty)).map((ty) => ({
            nom: STYLE_ZONES[ty].nom,
            dessin: (x: number, y: number) => {
              boite({ x: x - 9, y: y - 8, w: 18, h: 14 }, STYLE_ZONES[ty].fond, STYLE_ZONES[ty].trait, 3);
            },
          })),
          ...(!fleches.length && masques.vent && b.vent ? [{ nom: 'Vent à 1 500 m', dessin: (x: number, y: number) => { ctx.strokeStyle = sombre ? '#ffffff' : '#17306e'; ctx.lineWidth = 2; ctx.lineCap = 'round'; for (const d of [-4, 4]) { ctx.beginPath(); ctx.moveTo(x - 10, y + d); ctx.lineTo(x + 8, y + d); ctx.stroke(); } } }] : []),
          ...(fleches.length ? [{ nom: 'Flux d’air à 1 500 m', dessin: (x: number, y: number) => { ctx.beginPath(); ctx.moveTo(x - 12, y - 1.5); ctx.lineTo(x + 2, y - 4); ctx.lineTo(x + 2, y - 8); ctx.lineTo(x + 13, y); ctx.lineTo(x + 2, y + 8); ctx.lineTo(x + 2, y + 4); ctx.lineTo(x - 12, y + 1.5); ctx.closePath(); ctx.fillStyle = '#0ea5e9'; ctx.fill(); } }] : []),
        ];
        const y0 = cadre.y + cadre.h - LEGENDE + 6;
        boite({ x: cadre.x + 8, y: y0, w: cadre.w - 16, h: LEGENDE - 14 }, sombre ? 'rgba(11,21,46,0.92)' : 'rgba(255,255,255,0.94)', null, 12);
        const pas = (cadre.w - 30) / Math.max(1, entrees.length);
        entrees.forEach((k, i) => {
          const x = cadre.x + 30 + i * pas;
          k.dessin(x, y0 + 16);
          ecrire(k.nom, x + 18, y0 + 21, 13.5, 700, sombre ? '#ffffff' : '#202020', pas - 30);
        });
        ctx.restore();
        ctx.beginPath();
        ctx.roundRect(cadre.x, cadre.y, cadre.w, cadre.h, 12);
        ctx.strokeStyle = bord;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      },
    }, mise, hab, textes, ratio, instant);
  };
}
