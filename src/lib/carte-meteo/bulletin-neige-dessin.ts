import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type TextesFiche } from './affiche-fiche';
import { casesBulletin, nombre, type Bulletin, type TypeZone } from './bulletin-neige';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { dessinerPictoAnime, type PictoAnime } from './pictos-animes';
import { ajusterVue, versEcran, versMonde, type Boite, type Vue } from './projection-france';

/**
 * Dessin du bulletin « Neige possible » : départements teintés par zone, étiquettes reliées aux pictos, flèche du flux d'air, dépression
 * et anticyclone, villes repères. Animé : les zones apparaissent l'une après l'autre, la flèche avance, les pictos bougent, la neige tombe
 * sur les zones de neige ; l'image fixe montre tout.
 */
export interface FondBulletin { france: { code: string; d: string }[]; terres: string[]; frontieres: string[]; boite: Boite }
export interface MasquesBulletin { neige: boolean; pluie: boolean; verglas: boolean; fleches: boolean; centres: boolean }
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

interface Prepare { vue: Vue; deps: Map<string, Path2D>; france: Path2D; terres: Path2D; frontieres: Path2D }

export function dessinateurBulletin(b: Bulletin, fond: FondBulletin, masques: MasquesBulletin, retouches: Retouches, pictos: Map<string, PictoAnime | HTMLImageElement>) {
  const prets = new Map<string, Prepare>();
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
    const pret = { vue, deps, france: new Path2D(fond.france.map((d) => d.d).join('')), terres: new Path2D(fond.terres.join('')), frontieres: new Path2D(fond.frontieres.join('')) };
    prets.set(format, pret);
    return pret;
  };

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
          trait(frontieres, sombre ? '#445784' : '#b3afa3', 1);
          ctx.fillStyle = sombre ? '#3a4d7d' : '#fbfcfe';
          ctx.fill(france);
          for (const p of deps.values()) trait(p, sombre ? 'rgba(255,255,255,0.18)' : '#d3dae4', 0.7);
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

        // Flocons qui tombent sur les zones de neige (vidéo).
        const zonesNeige = zones.filter(({ z }) => z.type === 'neige');
        if (zonesNeige.length && Number.isFinite(t)) {
          ctx.save();
          monde(() => {
            const union = new Path2D();
            for (const { z } of zonesNeige) for (const d of z.deps) { const p = deps.get(d); if (p) union.addPath(p); }
            ctx.clip(union);
          });
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = 'rgba(90,169,230,0.6)';
          for (let i = 0; i < 160; i++) {
            const x = cadre.x + ((i * 97.3) % cadre.w) + 5 * Math.sin(t * 1.3 + i);
            const y = cadre.y + ((i * 61.7 + t * (22 + (i % 5) * 7)) % cadre.h);
            ctx.beginPath();
            ctx.arc(x, y, 1.6 + (i % 3) * 0.6, 0, 2 * Math.PI);
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }

        // Flèche du flux d'air : elle avance, tête comprise.
        fleches.forEach((f, i) => {
          const a = avance(t, 1.4, 1.4);
          if (a <= 0) return;
          const pts = f.points.map((p) => ecran(p.lat, p.lon));
          const n = Math.max(2, Math.ceil(pts.length * a));
          const vus = pts.slice(0, n);
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (const [l, coul] of [[17, 'rgba(255,255,255,0.95)'], [11, '#38bdf8']] as const) {
            ctx.beginPath();
            vus.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
            ctx.strokeStyle = coul;
            ctx.lineWidth = l;
            ctx.stroke();
          }
          const [p1, p2] = [vus[vus.length - 2], vus[vus.length - 1]];
          const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
          ctx.translate(p2.x, p2.y);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(18, 0);
          ctx.lineTo(-6, -15);
          ctx.lineTo(-6, 15);
          ctx.closePath();
          ctx.fillStyle = '#38bdf8';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fill();
          ctx.restore();
          const [titre, detail] = texte(`fleche-${i}`, [f.titre, f.detail]);
          etiquette(pts[0].x, pts[0].y, titre, detail, '#0284c7', avance(t, 1.6, 0.5), true);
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
          const e = ecran(z.lat, z.lon);
          const [titre, detail] = texte(cle, [z.titre, z.detail]);
          etiquette(e.x, e.y + 14, titre, detail, style.trait, a, false);
        });

        function etiquette(x: number, y: number, titre: string, detail: string, couleur: string, a: number, aGauche: boolean) {
          if (a <= 0) return;
          ctx.save();
          ctx.globalAlpha = a;
          ctx.font = `800 15px ${POLICE}`;
          const w1 = ctx.measureText(titre).width;
          ctx.font = `600 12.5px ${POLICE}`;
          const w2 = detail ? ctx.measureText(detail).width : 0;
          const w = Math.min(cadre.w - 20, Math.max(w1, w2) + 24);
          const h = detail ? 44 : 28;
          const bx = Math.max(cadre.x + 8, Math.min(cadre.x + cadre.w - w - 8, aGauche ? x - w / 2 : x - w / 2));
          const by = Math.max(cadre.y + 8, Math.min(cadre.y + cadre.h - LEGENDE - h - 4, y));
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
          ...(fleches.length ? [{ nom: 'Flux d’air à 1 500 m', dessin: (x: number, y: number) => { ctx.fillStyle = '#38bdf8'; ctx.fillRect(x - 10, y - 3, 16, 6); ctx.beginPath(); ctx.moveTo(x + 11, y); ctx.lineTo(x + 4, y - 7); ctx.lineTo(x + 4, y + 7); ctx.fill(); } }] : []),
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
