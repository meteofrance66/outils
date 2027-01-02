import 'server-only';
import donnees from '@/data/vigilances-rouges.json';
import { DEPARTEMENTS_FR } from './departements-fr';
import { episodesDesJours, type EpisodeRouge, type JourRouge, type PhenomeneRouge, type ReponseVigilancesRouges } from './vigilances-rouges';

/**
 * Vigilances rouges depuis 2001 : les épisodes des archives et les jours rouges des cartes déjà lues (fichier du dépôt), plus les cartes
 * publiées depuis sur data.gouv.fr (vigilance archivée, Licence Ouverte), lues à chaque calcul : leur couleur maximale d'abord (600
 * premiers octets), puis en entier celles qui ont du rouge.
 */
const SOURCE = (process.env.VIGILANCE_ARCHIVEE_URL || 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/vigilance').replace(/\/$/, '');
const PHENOMENES: Record<string, PhenomeneRouge> = { 1: 'vent', 2: 'pluie-inondation', 3: 'orages', 5: 'neige-verglas', 6: 'canicule', 7: 'grand-froid', 8: 'avalanches', 9: 'vagues-submersion' };

interface Donnees {
  archives: { du: string; au: string; episodes: EpisodeRouge[] };
  /** `jusqua` : dernière carte lue, « AAAA/MM/JJ/HHMMSS » (heure UTC). */
  cartes: { depuis: string; jusqua: string; jours: JourRouge[] };
}
type Arbre = Record<string, Record<string, Record<string, Record<string, string[]>>>>;
interface Carte {
  product?: {
    update_time?: string;
    periods?: { begin_validity_time?: string; timelaps?: { domain_ids?: { domain_id: string; phenomenon_items?: { phenomenon_id: string | number; phenomenon_max_color_id?: number | string }[] }[] } }[];
  };
}

const jourParis = (t: number) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
/** « 2027/01/02/090011 » → instant (les dossiers portent l'heure UTC de la carte). */
const instant = (c: string) => Date.parse(`${c.slice(0, 10).replace(/\//g, '-')}T${c.slice(11, 13)}:${c.slice(13, 15)}:${c.slice(15, 17)}Z`);
const url = (c: string) => `${SOURCE}/metropole/${c}/CDP_CARTE_EXTERNE.json`;

async function lire(adresse: string, init?: RequestInit): Promise<Response> {
  const r = await fetch(adresse, { cache: 'no-store', signal: AbortSignal.timeout(15_000), ...init });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${adresse}`);
  return r;
}

/** Couleur maximale d'une carte (1 à 4), lue au début du fichier. */
async function couleur(c: string): Promise<number> {
  const debut = await (await lire(url(c), { headers: { Range: 'bytes=0-599' } })).text();
  const m = debut.match(/"global_max_color_id"\s*:\s*"?(\d)/);
  if (!m) throw new Error(`couleur introuvable ${c}`);
  return Number(m[1]);
}

/** Départements en rouge, phénomène par phénomène, pour chacune des deux journées de la carte (crues à part). */
function rougesDe(carte: Carte): JourRouge[] {
  const out = new Map<string, JourRouge>();
  for (const per of carte.product?.periods ?? []) {
    const jour = jourParis(Date.parse(per.begin_validity_time ?? ''));
    for (const d of per.timelaps?.domain_ids ?? []) {
      if (!DEPARTEMENTS_FR[d.domain_id] || d.domain_id === '99') continue;
      for (const ph of d.phenomenon_items ?? []) {
        const p = PHENOMENES[String(ph.phenomenon_id)];
        if (!p || Number(ph.phenomenon_max_color_id) !== 4) continue;
        const j = out.get(`${p}|${jour}`) ?? { jour, phenomene: p, departements: [] };
        j.departements.push(d.domain_id);
        out.set(`${p}|${jour}`, j);
      }
    }
  }
  return [...out.values()];
}

/** `f` sur chaque élément, `n` à la fois. */
async function parLots<T, R>(liste: T[], n: number, f: (x: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = new Array(liste.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, liste.length) }, async () => {
    while (i < liste.length) {
      const k = i++;
      out[k] = await f(liste[k]).then((value) => ({ status: 'fulfilled', value }) as const, (reason) => ({ status: 'rejected', reason }) as const);
    }
  }));
  return out;
}

export async function vigilancesRouges(): Promise<ReponseVigilancesRouges> {
  const { archives, cartes } = donnees as Donnees;
  const arbre = (await (await lire(`${SOURCE}/vigilance-hexagone-tree.json`)).json()) as Arbre;
  const toutes = Object.entries(arbre)
    .flatMap(([a, v]) => Object.entries(v).flatMap(([m, w]) => Object.entries(w).flatMap(([j, x]) => Object.entries(x).filter(([, f]) => f.includes('CDP_CARTE_EXTERNE.json')).map(([h]) => `${a}/${m}/${j}/${h}`))))
    .sort();
  const nouvelles = toutes.filter((c) => c > cartes.jusqua);
  const derniere = toutes[toutes.length - 1] ?? cartes.jusqua;
  // La dernière carte est toujours relue : son rouge dit si un épisode est en cours.
  const aLire = nouvelles.length ? nouvelles : [derniere];
  const couleurs = await parLots(aLire, 8, couleur);
  const rouges = aLire.filter((_, i) => couleurs[i].status === 'fulfilled' && (couleurs[i] as PromiseFulfilledResult<number>).value === 4);
  const lues = await parLots(rouges, 4, async (c) => (await (await lire(url(c))).json()) as Carte);
  const jours = [...cartes.jours];
  const vues = new Set<string>();
  let rougesDerniere: JourRouge[] = [];
  lues.forEach((l, i) => {
    if (l.status !== 'fulfilled') return;
    const r = rougesDe(l.value);
    if (rouges[i] === derniere) rougesDerniere = r;
    // Une carte copiée sous une autre date (il y en a) n'ajoute rien de neuf.
    const maj = l.value.product?.update_time ?? rouges[i];
    if (vues.has(maj)) return;
    vues.add(maj);
    jours.push(...r);
  });
  const episodes = [...archives.episodes.map((e) => ({ ...e })), ...episodesDesJours(jours)];
  for (const e of episodes) {
    if (rougesDerniere.some((j) => j.phenomene === e.phenomene && j.jour >= e.debut && j.jour <= e.fin)) e.enCours = true;
  }
  const incomplet = couleurs.some((c) => c.status === 'rejected') || lues.some((l) => l.status === 'rejected');
  return { episodes, jusqua: jourParis(instant(derniere)), ...(incomplet ? { incomplet } : {}) };
}

/** Sans réseau : les épisodes du fichier seul. */
export function vigilancesRougesDuFichier(): ReponseVigilancesRouges {
  const { archives, cartes } = donnees as Donnees;
  return { episodes: [...archives.episodes.map((e) => ({ ...e })), ...episodesDesJours(cartes.jours)], jusqua: jourParis(instant(cartes.jusqua)), incomplet: true };
}
