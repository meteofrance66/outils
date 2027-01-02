import 'server-only';
import { ideesDuJour, lireMonde, lireVeille, type Idee } from './idees-posts';
import { lireVigilance, vigilance66, type Vigilance, type Vigilance66 } from './vigilance-officielle';
import { jourParis } from './obs-pictos';
import { journee66 } from './le66-serveur';
import { historique66 } from './le66-histo-serveur';
import { preparerHisto } from './le66-suite';
import { donneesPresse } from './studio-presse-donnees';
import { lireVeilleThemes, type VeilleThemes } from '@/lib/studio/idees-creations';

const BASE = (process.env.IDEES_POSTS_URL || 'https://data.alertes-meteo.com').replace(/\/$/, '');
const DUREE = 10 * 60_000;
export interface ReponseIdees { jour: string; maj: string; idees: Idee[]; /** Sources muettes : leurs idées manquent. */ absentes: string[]; veille: VeilleThemes | null; /** Vigilance du 66 ; null : bulletin illisible ou trop vieux. */ vigilance: Vigilance66 | null }

async function json(chemin: string): Promise<unknown> {
  const r = await fetch(`${BASE}${chemin}`, { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
  if (!r.ok) throw new Error(`${chemin} : ${r.status}`);
  return r.json();
}
/** Une source en panne ou trop lente laisse ses idées de côté, sans bloquer les autres. */
async function sur<T>(nom: string, p: Promise<T | null>, absentes: string[]): Promise<T | null> {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  try {
    const v = await Promise.race([p, new Promise<never>((_, non) => { minuterie = setTimeout(() => non(new Error('trop lent')), 25_000); })]);
    if (v == null) absentes.push(nom);
    return v;
  } catch (e) {
    console.error(`[idees-posts] ${nom}`, (e as Error).message);
    absentes.push(nom);
    return null;
  } finally {
    clearTimeout(minuterie);
  }
}

async function calculer(jour: string): Promise<ReponseIdees> {
  const t = Date.now();
  const absentes: string[] = [];
  const [hier66, direct66, histo, presse, monde, veille, vigilance] = await Promise.all([
    sur('relevés du 66', journee66('hier'), absentes),
    sur('relevés du 66 en direct', journee66('aujourdhui'), absentes),
    sur('historique du 66', historique66().then((h) => h && preparerHisto(h)), absentes),
    sur('sujets de France', donneesPresse(), absentes),
    sur('relevés du monde', json('/idees-posts/monde.json').then((x) => lireMonde(x, t)), absentes),
    sur('veille', json('/idees-posts/veille.json').then((x) => lireVeille(x, t)), absentes),
    sur('vigilance', json('/vigilance/vigilance.json').then((x) => lireVigilance(x, t)), absentes),
  ]);
  return { jour, maj: new Date(t).toISOString(), idees: ideesDuJour({ jour, hier66, direct66, histo, presse, monde, veille, vigilance }), absentes, veille: veille && { maj: veille.maj, sites: veille.sites, articles: veille.articles, articles_po: veille.articles_po, france: veille.france, po: veille.po }, vigilance: vigilance && vigilance66(vigilance) };
}

let garde: { jour: string; le: number; complet: boolean; p: Promise<ReponseIdees> } | null = null;
/** Refait toutes les dix minutes, et chaque minute tant qu'une source manque. */
let gardeVeille: { le: number; p: Promise<VeilleThemes | null> } | null = null;
/** Seulement la veille (nombres d'articles par thème), pour les idées de créations du tableau de bord ; gardée 10 minutes. */
export function veilleThemes(): Promise<VeilleThemes | null> {
  if (!gardeVeille || Date.now() - gardeVeille.le > DUREE) {
    const g = { le: Date.now(), p: json('/idees-posts/veille.json').then((x) => lireVeilleThemes(x, Date.now())) };
    gardeVeille = g;
    g.p.catch(() => { if (gardeVeille === g) gardeVeille = null; });
  }
  return gardeVeille.p;
}

let gardeAlertes: { le: number; p: Promise<Vigilance | null> } | null = null;
/** Dernier bulletin bien lu : servi encore 30 minutes si la relecture échoue. */
let derniereVigilance: { le: number; v: Vigilance } | null = null;
/** Une lecture bloquée (le délai de fetch ne suffit pas toujours) ne retient pas les pages plus de 12 secondes. */
function avant<T>(p: Promise<T>, ms: number): Promise<T> {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<never>((_, non) => { minuterie = setTimeout(() => non(new Error('trop lent')), ms); })]).finally(() => clearTimeout(minuterie));
}
/** Vigilance officielle lue telle quelle, pour les alertes en tête de la page des outils ; gardée 5 minutes. */
export function vigilanceDuJour(): Promise<Vigilance | null> {
  if (!gardeAlertes || Date.now() - gardeAlertes.le > 5 * 60_000) {
    const g = {
      le: Date.now(),
      p: avant(json('/vigilance/vigilance.json').then((x) => lireVigilance(x, Date.now())), 12_000).then((v) => {
        if (v) derniereVigilance = { le: Date.now(), v };
        return v;
      }),
    };
    gardeAlertes = g;
    g.p.catch(() => { if (gardeAlertes === g) gardeAlertes = null; });
  }
  return gardeAlertes.p.catch((e: Error) => {
    if (derniereVigilance && Date.now() - derniereVigilance.le < 30 * 60_000) return derniereVigilance.v;
    throw e;
  });
}

export function ideesPosts(): Promise<ReponseIdees> {
  const jour = jourParis(Date.now());
  if (!garde || garde.jour !== jour || Date.now() - garde.le > (garde.complet ? DUREE : 60_000)) {
    const g = { jour, le: Date.now(), complet: true, p: calculer(jour) };
    garde = g;
    g.p.then((r) => { g.complet = !r.absentes.length; }, () => { if (garde === g) garde = null; });
  }
  return garde.p;
}
