/**
 * Carte des projections de population par département : quatre classes de couleur, l'écart en étiquette sur chaque département,
 * un médaillon pour Paris et la petite couronne, l'outre-mer en pastilles. L'animation fait défiler les années de 2023 à l'année choisie.
 */
import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type Outils, type TextesFiche } from './affiche-fiche';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { ajusterVue, versEcran, type Boite, type Vue } from './projection-france';
import { dessinerFrontieres } from './lisere-cote';
import { casesPopulation, classePopulation, CLASSES_POPULATION, ecartPopulationA, OUTRE_MER, PETITE_COURONNE, pourcent, type BilanPopulation, type FichierPopulation } from './population-2070';

type Bloc = { x: number; y: number; w: number; h: number };
type Dep = { code: string; nom: string; d: string; boite: Boite };
const POLICE = "'Inter Meteo', Inter, sans-serif";
const LEGENDE = 64;
const DEBUT = 0.9;
const FILM = 5.5;
export const DUREE_POPULATION = DEBUT + FILM + 2.6;
const ILE_DE_FRANCE = ['75', '77', '78', '91', '92', '93', '94', '95'];

/** Point bien à l'intérieur de chaque département (le plus loin du bord parmi une grille), en pixels monde ; calculé une fois. */
const interieurs = new WeakMap<Dep[], Map<string, { x: number; y: number }>>();
function pointsInterieurs(deps: Dep[]) {
  const connu = interieurs.get(deps);
  if (connu) return connu;
  const ctx = document.createElement('canvas').getContext('2d')!;
  const sortie = new Map<string, { x: number; y: number }>();
  for (const dep of deps) {
    const p = new Path2D(dep.d);
    const { minX, minY, maxX, maxY } = dep.boite;
    const [w, h] = [maxX - minX, maxY - minY];
    let meilleur = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, r: -1 };
    const N = 11;
    for (let j = 1; j < N; j++)
      for (let i = 1; i < N; i++) {
        const x = minX + (w * i) / N;
        const y = minY + (h * j) / N;
        if (!ctx.isPointInPath(p, x, y)) continue;
        // Distance au bord : le plus court des huit rayons.
        let r = Infinity;
        for (let a = 0; a < 8 && r > meilleur.r; a++) {
          const [dx, dy] = [Math.cos((a * Math.PI) / 4), Math.sin((a * Math.PI) / 4)];
          let s = 0;
          const pas = Math.max(w, h) / 24;
          while (s < Math.max(w, h) && ctx.isPointInPath(p, x + dx * (s + pas), y + dy * (s + pas))) s += pas;
          // Les étiquettes sont plus larges que hautes : le bord gauche et droit compte double.
          r = Math.min(r, a % 4 === 0 ? s / 1.6 : s);
        }
        if (r > meilleur.r) meilleur = { x, y, r };
      }
    sortie.set(dep.code, meilleur);
  }
  interieurs.set(deps, sortie);
  return sortie;
}

export function dessinateurPopulation(f: FichierPopulation, b: BilanPopulation, fond: { france: Dep[]; terres: string[]; frontieres: string[] }) {
  const deps = fond.france.filter((d) => f.departements[d.code]);
  const cases = casesPopulation(b);
  const centres = pointsInterieurs(fond.france);
  const prets = new Map<string, { vue: Vue; carte: Bloc; chemins: Map<string, Path2D>; terres: Path2D; frontieres: Path2D; france: Path2D; medaillon: { x: number; y: number; r: number; vue: Vue } }>();
  const unir = (l: Dep[]): Boite => l.reduce((a, d) => ({ minX: Math.min(a.minX, d.boite.minX), minY: Math.min(a.minY, d.boite.minY), maxX: Math.max(a.maxX, d.boite.maxX), maxY: Math.max(a.maxY, d.boite.maxY) }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });

  const preparer = (g: Bloc) => {
    const cle = `${g.x},${g.y},${g.w},${g.h}`;
    const connu = prets.get(cle);
    if (connu) return connu;
    const carte = { x: g.x, y: g.y, w: g.w, h: g.h - LEGENDE };
    const vue = ajusterVue(unir(deps), { gauche: carte.x, haut: carte.y, droite: carte.x + carte.w, bas: carte.y + carte.h }, 0.035);
    const r = Math.min(carte.w, carte.h) * 0.15;
    const m = { x: carte.x + r + 14, y: carte.y + r + 14, r };
    const idf = unir(deps.filter((d) => ILE_DE_FRANCE.includes(d.code)));
    const vueM = ajusterVue(idf, { gauche: m.x - r * 0.74, haut: m.y - r * 0.74, droite: m.x + r * 0.74, bas: m.y + r * 0.74 }, 0);
    const p = { vue, carte, chemins: new Map(deps.map((d) => [d.code, new Path2D(d.d)])), terres: new Path2D(fond.terres.join('')), frontieres: new Path2D(fond.frontieres.join('')), france: new Path2D(deps.map((d) => d.d).join('')), medaillon: { ...m, vue: vueM } };
    prets.set(cle, p);
    return p;
  };

  /** Année montrée à l'instant t. */
  const anneeA = (t: number) => (Number.isFinite(t) ? f.debut + (b.annee - f.debut) * avance(t, DEBUT, FILM) : b.annee);

  const etiquette = (o: Outils, s: string, x: number, y: number, taille: number, encre: string) => {
    o.ctx.lineJoin = 'round';
    o.ecrire(s, x, y + taille * 0.36, taille, 900, encre, Infinity, 'center');
  };

  const graphe = (o: Outils, g: Bloc) => {
    const { ctx, t, sombre, ecrire } = o;
    const p = preparer(g);
    const { carte, vue, medaillon: m } = p;
    const annee = anneeA(t);
    const valeur = (code: string) => ecartPopulationA(f, code, annee) ?? 0;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 12);
    ctx.clip();
    ctx.fillStyle = sombre ? '#14284f' : '#dde7ee';
    ctx.fillRect(g.x, g.y, g.w, g.h);
    const trait = sombre ? '#0f1f45' : '#ffffff';
    const remplir = (v: Vue, codes: string[], epaisseur: number) => {
      ctx.save();
      ctx.translate(v.tx, v.ty);
      ctx.scale(v.echelle, v.echelle);
      for (const c of codes) {
        const chemin = p.chemins.get(c);
        if (!chemin) continue;
        ctx.fillStyle = classePopulation(valeur(c)).couleur;
        ctx.fill(chemin);
        ctx.strokeStyle = trait;
        ctx.lineWidth = epaisseur / v.echelle;
        ctx.lineJoin = 'round';
        ctx.stroke(chemin);
      }
      ctx.restore();
    };
    // Pays voisins, puis les départements.
    ctx.save();
    ctx.translate(vue.tx, vue.ty);
    ctx.scale(vue.echelle, vue.echelle);
    ctx.fillStyle = sombre ? '#25365f' : '#eceae3';
    ctx.fill(p.terres, 'evenodd');
    dessinerFrontieres(ctx, p.france, p.frontieres, null, sombre ? '#445784' : '#c4c0b4', 1);
    ctx.restore();
    remplir(vue, deps.map((d) => d.code), 1.1);
    // Étiquettes, sauf Paris et la petite couronne (dans le médaillon).
    for (const d of deps) {
      if (ILE_DE_FRANCE.includes(d.code)) continue;
      const c = centres.get(d.code);
      if (!c) continue;
      const e = versEcran(c, vue);
      const v = valeur(d.code);
      const largeur = (d.boite.maxX - d.boite.minX) * vue.echelle;
      const taille = largeur < 34 ? 9.5 : largeur < 46 ? 11 : 12.5;
      // Dans le cadre, même au bord (Corse, Alsace).
      const x = Math.max(carte.x + 32, Math.min(carte.x + carte.w - 32, e.x));
      const y = Math.min(carte.y + carte.h - 8, e.y);
      // Plus large que le département : sur une pastille de sa couleur, pour rester lisible au-dessus de la mer ou du voisin.
      ctx.font = `900 ${taille}px ${POLICE}`;
      const w = ctx.measureText(pourcent(v)).width + 8;
      if (w > largeur * 1.3) {
        ctx.beginPath();
        ctx.roundRect(x - w / 2, y - taille * 0.75, w, taille * 1.5, taille * 0.75);
        ctx.fillStyle = classePopulation(v).couleur;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      etiquette(o, pourcent(v), x, y, taille, classePopulation(v).encre);
    }
    // Médaillon : Paris et la petite couronne, avec un trait vers Paris.
    const paris = centres.get('75');
    if (paris) {
      const e = versEcran(paris, vue);
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = sombre ? '#dfe6f7' : '#33435a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const a = Math.atan2(e.y - m.y, e.x - m.x);
      ctx.moveTo(m.x + Math.cos(a) * m.r, m.y + Math.sin(a) * m.r);
      ctx.lineTo(e.x, e.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.save();
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, 2 * Math.PI);
    ctx.fillStyle = sombre ? '#1b2d57' : '#f4f6f8';
    ctx.fill();
    ctx.clip();
    remplir(m.vue, ILE_DE_FRANCE, 1.6);
    for (const c of ['75', '77', '78', '91', '95']) {
      const centre = centres.get(c);
      if (!centre) continue;
      const e = versEcran(centre, m.vue);
      const v = valeur(c);
      // Paris est petit : son étiquette va sur une pastille.
      if (c === '75') {
        const s = pourcent(v);
        ctx.font = `900 11.5px ${POLICE}`;
        const w = ctx.measureText(s).width + 10;
        ctx.beginPath();
        ctx.roundRect(e.x - w / 2, e.y - 9, w, 18, 9);
        ctx.fillStyle = classePopulation(v).couleur;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      etiquette(o, pourcent(v), e.x, e.y, 11.5, classePopulation(v).encre);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, 2 * Math.PI);
    ctx.strokeStyle = sombre ? '#dfe6f7' : '#33435a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ecrire('Île-de-France', m.x, m.y + m.r + 16, 12, 800, sombre ? '#ffffff' : '#13233d', m.r * 2.4, 'center');
    // La petite couronne, trop petite pour ses étiquettes : en liste sous le médaillon.
    ctx.beginPath();
    // Dans l'Atlantique, au-dessus de l'outre-mer : la Bretagne et le Nord gardent leurs étiquettes.
    const nOm = OUTRE_MER.filter((c) => f.departements[c]).length;
    const [lx, ly, lw] = [carte.x + 14, carte.y + carte.h - 12 - nOm * 29 - 24 - (3 * 18 + 8) - 22, 156];
    ctx.roundRect(lx, ly, lw, 3 * 18 + 8, 8);
    ctx.fillStyle = sombre ? 'rgba(11,21,51,0.9)' : 'rgba(255,255,255,0.92)';
    ctx.fill();
    ecrire('Petite couronne', lx, ly - 5, 12, 800, sombre ? '#ffffff' : '#13233d');
    PETITE_COURONNE.filter((c) => c !== '75').forEach((c, i) => {
      const v = valeur(c);
      const yy = ly + 5 + i * 18;
      ctx.beginPath();
      ctx.roundRect(lx + 6, yy, 13, 12, 3);
      ctx.fillStyle = classePopulation(v).couleur;
      ctx.fill();
      ecrire(`${c} ${f.departements[c].nom} ${pourcent(v)}`, lx + 24, yy + 10.5, 10.5, 700, sombre ? '#dfe6f7' : '#22324a', lw - 30);
    });
    // Outre-mer, en pastilles dans l'Atlantique.
    const om = OUTRE_MER.filter((c) => f.departements[c]);
    const hp = 24;
    let y = carte.y + carte.h - 12 - om.length * (hp + 5);
    ecrire('Outre-mer', carte.x + 14, y - 5, 12, 800, sombre ? '#ffffff' : '#13233d');
    for (const c of om) {
      const v = valeur(c);
      const k = classePopulation(v);
      const nom = f.departements[c].nom;
      const s = `${nom}  ${pourcent(v)}`;
      ctx.font = `800 12px ${POLICE}`;
      const w = ctx.measureText(s).width + 16;
      ctx.beginPath();
      ctx.roundRect(carte.x + 14, y, w, hp, hp / 2);
      ctx.fillStyle = k.couleur;
      ctx.fill();
      ecrire(s, carte.x + 22, y + 16.5, 12, 800, k.encre);
      y += hp + 5;
    }
    // Année montrée, en haut à droite.
    const an = String(Math.round(annee));
    ctx.font = `900 30px ${POLICE}`;
    const wa = ctx.measureText(an).width + 26;
    ctx.beginPath();
    ctx.roundRect(carte.x + carte.w - wa - 12, carte.y + 12, wa, 44, 12);
    ctx.fillStyle = sombre ? 'rgba(11,21,51,0.88)' : 'rgba(255,255,255,0.94)';
    ctx.fill();
    ecrire(an, carte.x + carte.w - wa / 2 - 12, carte.y + 45, 30, 900, sombre ? '#ffffff' : '#13233d', wa, 'center');
    // Légende : les quatre classes, sur deux colonnes.
    const y0 = carte.y + carte.h;
    ctx.fillStyle = sombre ? '#0f1f45' : '#ffffff';
    ctx.fillRect(g.x, y0, g.w, LEGENDE);
    const col = (g.w - 32) / 2;
    CLASSES_POPULATION.forEach((k, i) => {
      const x = g.x + 16 + (i % 2) * col;
      const yy = y0 + 12 + Math.floor(i / 2) * 26;
      ctx.beginPath();
      ctx.roundRect(x, yy, 26, 18, 4);
      ctx.fillStyle = k.couleur;
      ctx.fill();
      ecrire(k.nom, x + 34, yy + 14, 13.5, 700, sombre ? '#dfe6f7' : '#22324a', col - 40);
    });
    ctx.restore();
  };

  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(ctx, { cases, pastille: 'POPULATION', temperature: [29, 122, 75], sansJours: true, deuxLignes: true, graphe: (o) => graphe(o, bloc) }, mise, hab, textes, ratio, instant);
  };
}
