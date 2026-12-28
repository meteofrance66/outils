import { avance } from './affiche-fiche';

/** Écran de fin des vidéos et des GIF : un panneau recouvre l'affiche, puis l'annonce et le texte arrivent mot par mot (« Demain : les températures les plus basses… »). */
export interface EcranFin { annonce: string; texte: string; logo: HTMLImageElement | null }

/** Durée ajoutée à la vidéo (s). */
export const DUREE_FIN = 5;
/** Plus rien ne bouge après ce temps. */
const IMMOBILE = 3;
/** Le panneau couvre toute l'affiche après ce temps. */
const PANNEAU = 0.6;
const POLICE = "'Inter Meteo', Inter, 'Segoe UI', system-ui, Arial, sans-serif";
const TITRE = `'Montserrat Meteo', ${POLICE}`;

const OPPOSES: [string, string][] = [['plus élevées', 'plus basses'], ['plus hautes', 'plus basses'], ['plus chaudes', 'plus froides'], ['plus chauds', 'plus froids'], ['maximales', 'minimales'], ['maxi', 'mini']];

/** Sujet suivant proposé d'après le titre de l'affiche : son contraire (« les plus élevées » devient « les plus basses ») ; vide quand il n'y en a pas.
 * Première ligne du titre seulement, et jamais une valeur mesurée : elle serait fausse pour le sujet suivant. */
export function suiteProposee(titre: string): string {
  const s = titre.replace(/[[\]]/g, '').trim().split('\n')[0].trim();
  if (/\d\s*(°|mm|cm|km|%)/.test(s)) return '';
  for (const [a, b] of OPPOSES)
    for (const [de, vers] of [[a, b], [b, a]]) {
      const m = new RegExp(`(?<!\\p{L})${de}(?!\\p{L})`, 'iu');
      if (m.test(s)) return s.replace(m, (x) => (/^\p{Lu}/u.test(x) ? vers[0].toUpperCase() + vers.slice(1) : vers));
    }
  return '';
}

/** Annonces proposées ; le jour de la semaine reste juste même si la vidéo est regardée plus tard. */
export function annonces(maintenant = new Date()): string[] {
  const jour = new Date(maintenant.getTime() + 24 * 3600_000).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'Europe/Paris' });
  return ['Demain', jour[0].toUpperCase() + jour.slice(1), 'Prochainement'];
}

/** Coupe un texte en lignes de la largeur donnée ; les retours à la ligne saisis sont gardés. */
export function couper(texte: string, max: number, mesurer: (s: string) => number): string[] {
  return texte.split('\n').flatMap((p) => {
    const l: string[] = [];
    // Pas \s : les espaces insécables restent collées.
    for (const mot of p.split(/[ \t]+/).filter(Boolean)) {
      const essai = l.length ? `${l[l.length - 1]} ${mot}` : mot;
      if (l.length && mesurer(essai) <= max) l[l.length - 1] = essai;
      else l.push(mot);
    }
    return l;
  });
}

/** Les mêmes lignes, de longueurs proches : pas de mot seul (« les ») au milieu ou à la fin. */
export function equilibrer(texte: string, max: number, mesurer: (s: string) => number): string[] {
  return texte.split('\n').flatMap((p) => {
    const mots = p.split(/[ \t]+/).filter(Boolean);
    const n = couper(p, max, mesurer).length;
    // Meilleure coupe en n lignes : la somme des carrés des vides est la plus petite.
    let etat: ({ cout: number; lignes: string[] } | null)[] = [{ cout: 0, lignes: [] }, ...mots.map(() => null)];
    for (let k = 0; k < n; k++) {
      const suivant: typeof etat = [null, ...mots.map(() => null)];
      etat.forEach((e, i) => {
        if (!e) return;
        for (let j = i + 1; j <= mots.length; j++) {
          const ligne = mots.slice(i, j).join(' ');
          const vide = max - mesurer(ligne);
          if (vide < 0 && j > i + 1) break;
          const cout = e.cout + vide * vide;
          if (!suivant[j] || cout < suivant[j]!.cout) suivant[j] = { cout, lignes: [...e.lignes, ligne] };
        }
      });
      etat = suivant;
    }
    return etat[mots.length]?.lignes ?? couper(p, max, mesurer);
  });
}

/** Haut du panneau qui monte ; `t` : secondes depuis le début de l'écran de fin. */
const hautPanneau = (H: number, t: number) => H * (1 - avance(t, 0, PANNEAU));

/** Dessine l'écran de fin par-dessus l'affiche ; `t` : secondes depuis le début de cet écran, `ratio` : pixels par unité de l'affiche (L × H). */
export function dessinerFin(ctx: CanvasRenderingContext2D, L: number, H: number, ratio: number, fin: EcranFin, t: number): void {
  ctx.save();
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const k = Math.min(L, H) / 720;
  const cx = L / 2;

  // Le panneau monte, précédé d'un liseré rouge.
  const bord = hautPanneau(H, t);
  const g = ctx.createLinearGradient(0, bord, L, bord + H);
  g.addColorStop(0, '#16244a');
  g.addColorStop(1, '#070d20');
  ctx.fillStyle = '#e00020';
  ctx.fillRect(0, bord - 10 * k, L, 12 * k);
  ctx.fillStyle = g;
  ctx.fillRect(0, bord, L, H + 1);

  // Texte : la plus grande taille qui tient dans la place.
  const large = L - 2 * Math.max(48 * k, L * 0.07);
  const annonce = fin.annonce.trim().toLocaleUpperCase('fr-FR');
  const place = H * (annonce ? 0.5 : 0.62);
  let taille = 66 * k;
  let lignes: string[] = [];
  const mesurer = (s: string) => ctx.measureText(s).width;
  for (; ; taille *= 0.94) {
    ctx.font = `900 ${taille}px ${TITRE}`;
    lignes = couper(fin.texte.trim(), large, mesurer);
    if (taille < 12 * k || (lignes.length * taille * 1.2 <= place && lignes.every((l) => mesurer(l) <= large))) break;
  }
  lignes = equilibrer(fin.texte.trim(), large, mesurer);
  const inter = taille * 1.2;
  const hAnnonce = annonce ? 74 * k : 0;
  const ecart = annonce ? 34 * k : 0;
  const haut = (H - (hAnnonce + ecart + lignes.length * inter)) / 2 - 20 * k;

  if (annonce) {
    const v = avance(t, PANNEAU, 0.45);
    let ta = 38 * k;
    ctx.font = `900 ${ta}px ${TITRE}`;
    const w = mesurer(annonce);
    if (w > large - 60 * k) ta *= (large - 60 * k) / w;
    ctx.font = `900 ${ta}px ${TITRE}`;
    const lb = mesurer(annonce) + 60 * k;
    ctx.save();
    ctx.globalAlpha = v;
    ctx.translate(cx, haut + hAnnonce / 2);
    ctx.scale(0.6 + 0.4 * v, 0.6 + 0.4 * v);
    ctx.beginPath();
    ctx.roundRect(-lb / 2, -hAnnonce / 2, lb, hAnnonce, hAnnonce / 2);
    ctx.fillStyle = '#e00020';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(annonce, 0, ta * 0.36);
    ctx.restore();
  }

  // Les mots arrivent l'un après l'autre, tous là en 1,6 s au plus.
  const debut = PANNEAU + (annonce ? 0.4 : 0);
  const total = lignes.reduce((n, l) => n + l.split(' ').length, 0);
  const pas = Math.min(0.16, 1.2 / Math.max(1, total));
  ctx.font = `900 ${taille}px ${TITRE}`;
  ctx.fillStyle = '#ffffff';
  let rang = 0;
  lignes.forEach((ligne, i) => {
    let x = cx - mesurer(ligne) / 2;
    const y = haut + hAnnonce + ecart + i * inter + taille * 0.9;
    for (const mot of ligne.split(' ')) {
      const v = avance(t, debut + rang++ * pas, 0.4);
      ctx.globalAlpha = v;
      ctx.fillText(mot, x, y + (1 - v) * 26 * k);
      x += mesurer(`${mot} `);
    }
  });

  // Trait qui s'étire, puis la marque.
  const fini = debut + total * pas + 0.2;
  const trait = avance(t, fini, 0.5) * 150 * k;
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffd23f';
  if (trait > 0) ctx.fillRect(cx - trait / 2, haut + hAnnonce + ecart + lignes.length * inter + 16 * k, trait, 6 * k);
  ctx.globalAlpha = avance(t, PANNEAU, 0.6);
  const bas = H - Math.max(44 * k, H * 0.075);
  if (fin.logo?.naturalWidth) {
    const hl = 62 * k;
    const ll = Math.min(large, (fin.logo.naturalWidth / fin.logo.naturalHeight) * hl);
    const [bl, bh] = [ll + 28 * k, hl + 18 * k];
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(cx - bl / 2, bas - bh, bl, bh, 14 * k);
    ctx.fill();
    ctx.drawImage(fin.logo, cx - ll / 2, bas - bh + 9 * k, ll, hl);
  } else {
    ctx.font = `900 ${28 * k}px ${POLICE}`;
    const a = mesurer('A');
    const x = cx - (a + mesurer('lertes-meteo.com')) / 2;
    ctx.fillStyle = '#ff5a67';
    ctx.fillText('A', x, bas);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('lertes-meteo.com', x + a, bas);
  }
  ctx.restore();
}

/** Écran de fin ajouté après une suite d'images fixes (radar) : `dessiner` peint par-dessus la dernière. */
export interface SuiteAnimee { duree: number; immobile: number; dessiner: (ctx: CanvasRenderingContext2D, t: number) => void }
export const suiteFin = (fin: EcranFin | null, L: number, H: number, ratio: number): SuiteAnimee | undefined =>
  fin ? { duree: DUREE_FIN, immobile: IMMOBILE, dessiner: (ctx, t) => dessinerFin(ctx, L, H, ratio, fin, t) } : undefined;

/** Neige, pluie, confettis… devant l'affiche : le panneau de fin les recouvre en montant, le texte reste lisible. */
export function sousPanneau(surcouche: ((ctx: CanvasRenderingContext2D, t: number) => void) | undefined, duree: number, L: number, H: number) {
  if (!surcouche) return undefined;
  return (ctx: CanvasRenderingContext2D, t: number) => {
    if (t < duree) return surcouche(ctx, t);
    if (t >= duree + PANNEAU) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, L, Math.max(0, hautPanneau(H, t - duree) - 10 * (Math.min(L, H) / 720)));
    ctx.clip();
    surcouche(ctx, t);
    ctx.restore();
  };
}

type Dessiner = (ctx: CanvasRenderingContext2D, t: number) => void | Promise<void>;
/** L'animation d'une affiche, suivie de l'écran de fin (sans changement si `fin` est nul). */
export function avecFin(duree: number, dessiner: Dessiner, fin: EcranFin | null, L: number, H: number, ratio: number): { duree: number; dessiner: Dessiner } {
  if (!fin) return { duree, dessiner };
  return {
    duree: duree + DUREE_FIN,
    dessiner: async (ctx, t) => {
      if (t < duree) return dessiner(ctx, t);
      // Une fois recouverte, l'affiche n'a plus à être dessinée.
      if (t < duree + PANNEAU) {
        ctx.save();
        await dessiner(ctx, duree - 0.02);
        ctx.restore();
      }
      dessinerFin(ctx, L, H, ratio, fin, t - duree);
    },
  };
}
