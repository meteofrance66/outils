import { depuisLambert2e } from '../neige-france/donnees';
import { avance, css, dessinerCadre, encreSur, hex, type Outils } from './affiche-fiche';
import { CARTES_CIEL, type FondCiel } from './ciel-gris-dessin';
import { calculerChamp } from './degrade-temperature';
import { casesMois, couleurMois, ECHELLES_MOIS, ecrireP, ecrireT, estEntiere, NOMS_MOIS, recordMois, type FichierMois, type VilleMois, type VueMois } from './mois-annee';
import { ajusterVue, versMonde, type Vue } from './projection-france';
import type { Dessin } from '@/components/carte-meteo/AfficheFiche';

const [ECART, LEGENDE, HAUT, CASES, LIGNE] = [7, 46, 23, 25, 17];
/** Points de couleur par pixel de l'affiche. */
const FINESSE = 2;

/** Douze petites cartes (quatre par rangée), chacune avec ses deux chiffres et ceux d'une ville. */
export function dessinateurMois({ fichier: f, vue: mesure, ville, fond }: { fichier: FichierMois; vue: VueMois; ville: VilleMois | null; fond: FondCiel }): Dessin {
  const monde = f.x.map((x, i) => {
    const [lon, lat] = depuisLambert2e(x, f.y[i]);
    return versMonde(lat, lon);
  });
  const zone = new Path2D(fond.france.filter((d) => fond.selection.has(d.code)).map((d) => d.d).join(''));
  const echelle = ECHELLES_MOIS[mesure];
  const prets = new Map<string, { vue: Vue; images: HTMLCanvasElement[]; w: number; h: number; hc: number }>();
  const preparer = (format: keyof typeof CARTES_CIEL) => {
    const connu = prets.get(format);
    if (connu) return connu;
    const b = CARTES_CIEL[format];
    const [w, h] = [(b.w - 3 * ECART) / 4, (b.h - LEGENDE - 3 * ECART) / 3];
    const hc = h - HAUT - CASES - (ville ? LIGNE : 0) - 8;
    const vue = ajusterVue(fond.boite, { gauche: 0, haut: 0, droite: w, bas: hc }, 0.035);
    const [x0, y0] = [-vue.tx / vue.echelle, -vue.ty / vue.echelle];
    const images = f.mois.map((m) => {
      const v = mesure === 'pluie' ? m.p : m.t;
      const champ = calculerChamp(monde.map((p, i) => ({ ...p, v: mesure === 'pluie' ? v[i] : v[i] / 10 })), { x0, y0, x1: x0 + w / vue.echelle, y1: y0 + hc / vue.echelle }, 1 / FINESSE / vue.echelle, 0.5, 1);
      const image = document.createElement('canvas');
      if (!champ) return image;
      [image.width, image.height] = [champ.nx - 3, champ.ny - 3];
      const g = image.getContext('2d')!;
      const px = g.createImageData(image.width, image.height);
      for (let l = 0; l < image.height; l++)
        for (let k = 0; k < image.width; k++) {
          const o = 4 * (l * image.width + k);
          [px.data[o], px.data[o + 1], px.data[o + 2]] = hex(couleurMois(mesure, champ.val[(l + 1) * champ.nx + k + 1]));
          px.data[o + 3] = 255;
        }
      g.putImageData(px, 0, 0);
      return image;
    });
    const pret = { vue, images, w, h, hc };
    prets.set(format, pret);
    return pret;
  };

  /** Case de couleur avec un petit dessin (thermomètre ou goutte) et son chiffre. */
  const chiffre = ({ ctx, ecrire }: Outils, x: number, y: number, w: number, type: VueMois, v: number) => {
    const fondCase = couleurMois(type, v);
    const encre = encreSur(hex(fondCase));
    ctx.beginPath();
    ctx.roundRect(x, y, w, CASES - 2, 7);
    ctx.fillStyle = fondCase;
    ctx.fill();
    ctx.fillStyle = encre;
    const [px, py] = [x + 9, y + (CASES - 2) / 2];
    ctx.beginPath();
    if (type === 'pluie') {
      ctx.moveTo(px, py - 7);
      ctx.bezierCurveTo(px + 6, py, px + 5, py + 6, px, py + 6);
      ctx.bezierCurveTo(px - 5, py + 6, px - 6, py, px, py - 7);
    } else {
      ctx.roundRect(px - 1.8, py - 7, 3.6, 10, 1.8);
      ctx.moveTo(px + 3.8, py + 3.5);
      ctx.arc(px, py + 3.5, 3.8, 0, 2 * Math.PI);
    }
    ctx.fill();
    ecrire(type === 'pluie' ? ecrireP(v) : ecrireT(v), x + 16 + (w - 18) / 2, y + 17, 15.5, 900, encre, w - 21, 'center');
  };

  return (ctx, mise, hab, textes, ratio, instant = Infinity) => {
    const format = mise.id === 'print' ? '4x5' : mise.id;
    dessinerCadre(ctx, {
      cases: casesMois(f),
      pastille: estEntiere(f) ? `ANNÉE ${f.annee}` : `${f.annee}, PROVISOIRE`,
      temperature: [0, 0, 0],
      sansJours: true,
      deuxLignes: true,
      graphe(o) {
        const { t, sombre, bord, carte, ecrire, boite } = o;
        const b = CARTES_CIEL[format];
        const { vue, images, w, h, hc } = preparer(format);
        const encre = sombre ? '#ffffff' : '#161b26';
        const second = sombre ? '#c9d4ee' : '#4a5361';
        NOMS_MOIS.forEach((nom, i) => {
          const a = avance(t, 0.8 + i * 0.36, 0.5);
          if (a <= 0) return;
          const m = f.mois[i];
          const [x, y] = [b.x + (i % 4) * (w + ECART), b.y + Math.floor(i / 4) * (h + ECART) + (1 - a) * 12];
          ctx.globalAlpha = a;
          boite({ x, y, w, h }, carte, bord, 10);
          const record = !!m && recordMois(m, mesure);
          ecrire(m && !m.entier ? `${nom} (au ${Number(m.au.slice(8))})` : nom, x + 9, y + 18, 15.5, 900, encre, w - (record ? 76 : 16));
          if (record) {
            boite({ x: x + w - 66, y: y + 5, w: 60, h: 17 }, '#ffc72c', null, 8.5);
            ecrire('RECORD', x + w - 36, y + 17.5, 11.5, 900, '#202020', 54, 'center');
          }
          if (!m) {
            ecrire('à venir', x + w / 2, y + h / 2, 14, 600, second, w - 16, 'center');
            ctx.globalAlpha = 1;
            return;
          }
          ctx.save();
          ctx.translate(x + vue.tx, y + HAUT + vue.ty);
          ctx.scale(vue.echelle, vue.echelle);
          ctx.save();
          ctx.clip(zone);
          const im = images[i];
          if (im.width) ctx.drawImage(im, -vue.tx / vue.echelle, -vue.ty / vue.echelle, im.width / FINESSE / vue.echelle, im.height / FINESSE / vue.echelle);
          ctx.restore();
          ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.4)' : 'rgba(40,48,64,0.38)';
          ctx.lineWidth = (fond.selection.size > 30 ? 0.22 : 0.8) / vue.echelle;
          ctx.stroke(zone);
          ctx.restore();
          const [yc, l] = [y + HAUT + hc + 3, (w - 17) / 2];
          chiffre(o, x + 6, yc, l, 'temperature', m.zoneT.v);
          chiffre(o, x + 11 + l, yc, l, 'pluie', m.zoneP.v);
          if (ville) ecrire(`${ville.nom} ${ecrireT(ville.t[i])}, ${ecrireP(ville.p[i])}`, x + w / 2, yc + CASES + 11, 12.5, 700, second, w - 12, 'center');
          ctx.globalAlpha = 1;
        });

        // Échelle des couleurs de la carte.
        const y0 = b.y + b.h - LEGENDE + 2;
        const n = echelle.couleurs.length;
        const [xl, wl] = [b.x + 236, b.w - 236];
        ecrire(echelle.nom, b.x, y0 + 14, 14, 800, encre, 226);
        ecrire('Cases : moyenne de la zone', b.x, y0 + 33, 12.5, 600, second, 226);
        echelle.couleurs.forEach((c, i) => {
          ctx.fillStyle = css(hex(c));
          ctx.fillRect(xl + (i * wl) / n, y0 + 2, wl / n + 0.5, 15);
        });
        echelle.bornes.forEach((v, i) => ecrire(v === 0 ? 'normale' : echelle.ecrire(v), xl + ((i + 1) * wl) / n, y0 + 33, 12.5, 700, encre, wl / n, 'center'));
      },
    }, mise, hab, textes, ratio, instant);
  };
}
