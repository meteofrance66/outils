import { avance, type Bloc, type Outils } from './affiche-fiche';
import { ajusterVue, versEcran, versMonde, type Boite, type Vue } from './projection-france';

/**
 * Carte des carrés SIM2 de 8 km (Météo-France) sur le fond de France : une couleur par classe, coupée au bord de la France, des étiquettes
 * de lieux qui ne se recouvrent pas et une légende. Sert aux cartes de l'époque d'El Niño et aux rétrospectives.
 */
const POLICE = "'Inter Meteo', Inter, sans-serif";
const LEGENDE = 46;

export interface FondSim { france: { code: string; d: string }[]; terres: string[]; frontieres: string[]; boite: Boite }
export interface EchelleSim {
  /** Bas de chaque classe (la première prend tout ce qui est dessous quand `dessous`). */
  seuils: number[];
  couleurs: string[];
  /** Texte sous chaque case de la légende. */
  libelles: string[];
  titre: string;
  dessous?: boolean;
}
export function couleurSim(e: Pick<EchelleSim, 'seuils' | 'couleurs' | 'dessous'>, v: number | null): string | null {
  if (v == null) return null;
  if (v < e.seuils[0]) return e.dessous ? e.couleurs[0] : null;
  let k = 0;
  while (k + 1 < e.seuils.length && v >= e.seuils[k + 1]) k++;
  return e.couleurs[k];
}
/** Lieu écrit sur la carte : nom et valeur ; `fort` : mis en avant (cadre de couleur). */
export interface PointSim { nom: string; lat: number; lon: number; valeur: string; couleur: string; fort?: boolean }

export interface CarteSimPrete {
  echelle: EchelleSim;
  classes: Path2D[];
  boite: Boite;
  france: Path2D;
  deps: Path2D[];
  terres: Path2D;
  frontieres: Path2D;
  vues: Map<string, Vue>;
}
/** Cadre en degrés [sud, nord, ouest, est] ; null : toute la France. */
export function preparerCarteSim(lat: number[], lon: number[], valeurs: (number | null)[], echelle: EchelleSim, fond: FondSim, cadre: [number, number, number, number] | null): CarteSimPrete {
  const classes = echelle.couleurs.map(() => new Path2D());
  const demi = 0.0375;
  for (let i = 0; i < valeurs.length; i++) {
    const coul = couleurSim(echelle, valeurs[i]);
    if (!coul) continue;
    const dl = demi / Math.cos((lat[i] * Math.PI) / 180);
    const a = versMonde(lat[i] + demi, lon[i] - dl);
    const b = versMonde(lat[i] - demi, lon[i] + dl);
    classes[echelle.couleurs.indexOf(coul)].rect(a.x, a.y, b.x - a.x, b.y - a.y);
  }
  const boite = cadre
    ? (() => {
        const [no, se] = [versMonde(cadre[1], cadre[2]), versMonde(cadre[0], cadre[3])];
        return { minX: no.x, minY: no.y, maxX: se.x, maxY: se.y };
      })()
    : fond.boite;
  return {
    echelle, classes, boite,
    france: new Path2D(fond.france.map((x) => x.d).join('')), deps: fond.france.map((x) => new Path2D(x.d)),
    terres: new Path2D(fond.terres.join('')), frontieres: new Path2D(fond.frontieres.join('')), vues: new Map(),
  };
}

export function dessinerCarteSim(o: Outils, g: Bloc, p: CarteSimPrete, points: PointSim[]) {
  const { ctx, t, sombre, ecrire } = o;
  const cle = `${g.x},${g.y},${g.w},${g.h}`;
  let v = p.vues.get(cle);
  if (!v) p.vues.set(cle, (v = ajusterVue(p.boite, { gauche: g.x, haut: g.y, droite: g.x + g.w, bas: g.y + g.h - LEGENDE }, 0.03)));
  const vu = v;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(g.x, g.y, g.w, g.h, 12);
  ctx.clip();
  ctx.fillStyle = sombre ? '#14284f' : '#cfe0ec';
  ctx.fillRect(g.x, g.y, g.w, g.h);
  const trait = (chemin: Path2D, couleur: string, l: number) => {
    ctx.strokeStyle = couleur;
    ctx.lineWidth = l / vu.echelle;
    ctx.lineJoin = 'round';
    ctx.stroke(chemin);
  };
  ctx.save();
  ctx.translate(vu.tx, vu.ty);
  ctx.scale(vu.echelle, vu.echelle);
  ctx.fillStyle = sombre ? '#25365f' : '#e6e3da';
  ctx.fill(p.terres, 'evenodd');
  trait(p.frontieres, sombre ? '#445784' : '#b3afa3', 1);
  ctx.fillStyle = sombre ? '#3a4d7d' : '#fbfcfe';
  ctx.fill(p.france);
  // Les carrés, classe après classe, coupés au bord de la France.
  ctx.save();
  ctx.clip(p.france);
  const n = p.classes.length;
  p.classes.forEach((chemin, k) => {
    const a = Number.isFinite(t) ? avance(t, 0.3 + (k * 1.6) / n, 0.5) : 1;
    if (a <= 0) return;
    ctx.globalAlpha = a;
    ctx.fillStyle = p.echelle.couleurs[k];
    ctx.fill(chemin);
  });
  ctx.restore();
  ctx.globalAlpha = 1;
  for (const dep of p.deps) trait(dep, sombre ? 'rgba(255,255,255,0.25)' : 'rgba(71,85,105,0.35)', 0.7);
  trait(p.france, sombre ? 'rgba(255,255,255,0.6)' : 'rgba(51,65,85,0.7)', 1.2);
  ctx.restore();

  // Lieux : à droite du point, sinon à gauche, au-dessus ou au-dessous, sans en recouvrir un autre.
  const posees: { x: number; y: number; w: number; h: number }[] = [];
  points.forEach((pt, k) => {
    const a = Number.isFinite(t) ? avance(t, 2.4 + k * 0.12, 0.4) : 1;
    const e = versEcran(versMonde(pt.lat, pt.lon), vu);
    if (e.x < g.x + 10 || e.x > g.x + g.w - 10 || e.y < g.y + 10 || e.y > g.y + g.h - LEGENDE - 10) return;
    ctx.font = `800 13px ${POLICE}`;
    const wn = ctx.measureText(pt.nom).width;
    ctx.font = `900 14px ${POLICE}`;
    const wv = pt.valeur ? ctx.measureText(pt.valeur).width : 0;
    const w = Math.max(wn, wv) + 14;
    const h = pt.valeur ? 38 : 22;
    const essais = [[e.x + 7, e.y - h / 2], [e.x - 7 - w, e.y - h / 2], [e.x - w / 2, e.y - h - 7], [e.x - w / 2, e.y + 7]];
    const dans = ([x, y]: number[]) => x >= g.x + 4 && x + w <= g.x + g.w - 4 && y >= g.y + 4 && y + h <= g.y + g.h - LEGENDE - 2;
    const libre = ([x, y]: number[]) => posees.every((r) => x + w + 3 < r.x || r.x + r.w + 3 < x || y + h + 3 < r.y || r.y + r.h + 3 < y);
    const place = essais.find((q) => dans(q) && libre(q));
    if (!place) return;
    const [x, y] = place;
    posees.push({ x, y, w, h }, { x: e.x - 4, y: e.y - 4, w: 8, h: 8 });
    if (a <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, a);
    ctx.beginPath();
    ctx.arc(e.x, e.y, pt.fort ? 4.5 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#111827';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.93)';
    ctx.shadowColor = 'rgba(15,23,42,0.2)';
    ctx.shadowBlur = 6;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    if (pt.fort) {
      ctx.strokeStyle = pt.couleur;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ecrire(pt.nom, x + 7, y + 15, 13, 800, '#1f2937');
    if (pt.valeur) ecrire(pt.valeur, x + 7, y + 32, 14, 900, pt.couleur);
    ctx.restore();
  });

  // Légende : une case par classe, son libellé dessous.
  const ly = g.y + g.h - LEGENDE + 6;
  ctx.fillStyle = sombre ? 'rgba(15,23,42,0.75)' : 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.roundRect(g.x + 8, ly, g.w - 16, LEGENDE - 14, 8);
  ctx.fill();
  ecrire(p.echelle.titre, g.x + 18, ly + 21, 13, 800, sombre ? '#ffffff' : '#1f2937', g.w * 0.3);
  const x0 = g.x + 18 + g.w * 0.31;
  const lw = (g.x + g.w - 18 - x0) / p.echelle.couleurs.length;
  p.echelle.couleurs.forEach((coul, k) => {
    ctx.fillStyle = coul;
    ctx.fillRect(x0 + k * lw, ly + 5, lw - 2, 11);
    ecrire(p.echelle.libelles[k] ?? '', x0 + k * lw + (lw - 2) / 2, ly + 29, 11, 700, sombre ? '#dbe4f3' : '#475569', lw - 2, 'center');
  });
  ctx.restore();
}
