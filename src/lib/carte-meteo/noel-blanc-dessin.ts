import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type TextesFiche } from './affiche-fiche';
import { CARTES_CIEL, type FondCiel } from './ciel-gris-dessin';
import { casesNoel, classesNoel, couleurNoel, type BilanNoel, type StationNoel } from './noel-blanc';
import { ajusterVue, versEcran, versMonde, type Vue } from './projection-france';

export interface CarteNoel { stations: StationNoel[]; villes: StationNoel[]; nbVilles: number; bilan: BilanNoel; fond: FondCiel }
type Ctx = CanvasRenderingContext2D;
interface Place { s: StationNoel; x: number; y: number; w: number; px: number; py: number }
interface Prepare { vue: Vue; places: Place[]; points: { x: number; y: number; c: string }[]; zone: Path2D; france: Path2D; terres: Path2D; frontieres: Path2D }
const HV = 40;
const POLICE = "'Inter Meteo', Inter, sans-serif";
/** Pied de la carte : la légende sur deux rangs. */
const LEGENDE = 62;

export function dessinateurNoel(c: CarteNoel): (ctx: Ctx, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, t?: number) => void {
  const { fin } = c.bilan;
  const prets = new Map<string, Prepare>();
  const preparer = (ctx: Ctx, format: keyof typeof CARTES_CIEL): Prepare => {
    const connu = prets.get(format);
    if (connu) return connu;
    const b = CARTES_CIEL[format];
    const vue = ajusterVue(c.fond.boite, { gauche: b.x, haut: b.y + 4, droite: b.x + b.w, bas: b.y + b.h - LEGENDE }, 0.025);
    const places: Place[] = [];
    for (const s of c.villes) {
      if (places.length >= c.nbVilles) break;
      const e = versEcran(versMonde(s.lat, s.lon), vue);
      ctx.font = `900 17px ${POLICE}`;
      const l1 = ctx.measureText(annee(s)).width;
      ctx.font = `700 11.5px ${POLICE}`;
      const l2 = ctx.measureText(suite(s)).width + 5;
      ctx.font = `800 12.5px ${POLICE}`;
      const w = Math.max(l1 + l2 + 16, ctx.measureText(nomCarte(s)).width + 12);
      const x = Math.max(b.x + w / 2 + 4, Math.min(b.x + b.w - w / 2 - 4, e.x));
      // Étiquette au-dessus du point, ou dessous si la place est prise.
      const y = [e.y - 6 - HV, e.y + 7].find((h) => h > b.y + 4 && h + HV < b.y + b.h - LEGENDE + 6 && !places.some((o) => Math.abs(o.x - x) < (o.w + w) / 2 + 3 && Math.abs(o.y - h) < HV + 3) && !places.some((o) => Math.abs(o.px - x) < w / 2 + 6 && o.py > h - 6 && o.py < h + HV + 6));
      if (y == null || places.some((o) => Math.abs(o.x - e.x) < o.w / 2 + 6 && e.y > o.y - 6 && e.y < o.y + HV + 6)) continue;
      places.push({ s, x, y, w, px: e.x, py: e.y });
    }
    const chemin = (l: string[]) => new Path2D(l.join(''));
    const points = c.stations.map((s) => ({ ...versEcran(versMonde(s.lat, s.lon), vue), c: couleurNoel(s.annee, fin) }));
    const pret = { vue, places, points, zone: chemin(c.fond.france.filter((d) => c.fond.selection.has(d.code)).map((d) => d.d)), france: chemin(c.fond.france.map((d) => d.d)), terres: chemin(c.fond.terres), frontieres: chemin(c.fond.frontieres) };
    prets.set(format, pret);
    return pret;
  };

  return (ctx, mise, hab, textes, ratio, instant = Infinity) => {
    const format = mise.id === 'print' ? '4x5' : mise.id;
    dessinerCadre(ctx, {
      cases: casesNoel(c.bilan),
      pastille: 'NOËL BLANC',
      temperature: [0, 0, 0],
      sansJours: true,
      deuxLignes: true,
      graphe({ t, sombre, bord, ecrire, boite }) {
        const b = CARTES_CIEL[format];
        const { vue, places, points, zone, france, terres, frontieres } = preparer(ctx, format);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 12);
        ctx.clip();
        ctx.fillStyle = sombre ? '#14284f' : '#cfe0ec';
        ctx.fillRect(b.x, b.y, b.w, b.h);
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
        ctx.fill(france);
        trait(frontieres, sombre ? '#445784' : '#b3afa3', 1);
        ctx.fillStyle = sombre ? '#3a4d7d' : '#fbfcfe';
        ctx.fill(zone);
        trait(zone, sombre ? 'rgba(255,255,255,0.35)' : '#b9c4d3', 0.9);
        ctx.restore();

        // Flocons : ils tombent dans la vidéo, immobiles sur l'image.
        const temps = Number.isFinite(t) ? t : 0;
        ctx.fillStyle = sombre ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.95)';
        for (let i = 0; i < 70; i++) {
          const r = 1.4 + (i % 4) * 0.7;
          const x = b.x + ((i * 137.5) % b.w) + 6 * Math.sin(temps * 1.1 + i);
          const y = b.y + ((i * 83.7 + temps * (16 + (i % 5) * 6)) % b.h);
          ctx.beginPath();
          ctx.arc(x, y, r, 0, 2 * Math.PI);
          ctx.fill();
        }

        const a0 = avance(t, 0.6, 0.8);
        if (a0 > 0) {
          ctx.globalAlpha = a0;
          for (const p of points) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 4.6, 0, 2 * Math.PI);
            ctx.fillStyle = p.c;
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.3;
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        places.forEach(({ s, x, y, w, px, py }, i) => {
          const a = avance(t, 1.6 + (i / places.length) * 3.6, 0.4);
          if (a <= 0) return;
          ctx.globalAlpha = a;
          const haut = y + (1 - a) * 8;
          const couleur = couleurNoel(s.annee, fin);
          boite({ x: x - w / 2, y: haut, w, h: HV }, '#ffffff', couleur, 9);
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(x - w / 2, haut, w, 23, [9, 9, 0, 0]);
          ctx.fillStyle = couleur;
          ctx.fill();
          ctx.restore();
          ctx.font = `900 17px ${POLICE}`;
          const l1 = ctx.measureText(annee(s)).width;
          ctx.font = `700 11.5px ${POLICE}`;
          const l2 = ctx.measureText(suite(s)).width + 5;
          const g = x - (l1 + l2) / 2;
          ecrire(annee(s), g, haut + 18, 17, 900, '#ffffff');
          ecrire(suite(s), g + l1 + 5, haut + 17.5, 11.5, 700, '#ffffff');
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
        classesNoel(fin).forEach((k, i) => {
          const [x, y] = [b.x + 26 + (i % 3) * ((b.w - 30) / 3), y0 + 16 + Math.floor(i / 3) * 20];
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
const annee = (s: StationNoel) => (s.annee ? String(s.annee) : 'aucun');
const suite = (s: StationNoel) => (s.annee ? `${s.cm} cm` : `depuis ${s.debut}`);
const nomCarte = (s: StationNoel) => (s.alt >= 700 ? `${s.nom} ${s.alt} m` : s.nom);
