import 'server-only';
import { Reserve } from '../reserve';
import { depotSim, type IndexSim } from './depot-sim';
import type { EtatLogements, FichierChaleur, FichierFissures, FichierPrevision, GrilleLogements } from './logements';
import { jourParis } from './obs-pictos';

/** Fichiers calculés chaque matin sur le serveur de données (scripts/logements). */
const BASE = (process.env.LOGEMENTS_URL || 'https://data.alertes-meteo.com/logements').replace(/\/$/, '');
const gardes = new Reserve<string, unknown>(10);
const depot = depotSim(BASE, 'Logements', () => gardes.clear());

async function lire<T>(fichier: string): Promise<T> {
  let v = gardes.get(fichier) as T | undefined;
  if (v) return v;
  const r = await fetch(`${BASE}/${fichier}`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`Logements, ${fichier} : HTTP ${r.status}`);
  v = (await r.json()) as T;
  gardes.set(fichier, v);
  return v;
}
const plein = (n: number, ...l: number[][]) => {
  if (l.some((v) => v?.length !== n || !v.every(Number.isFinite))) throw new Error('Logements : fichier incohérent');
};
const etat = (ix: IndexSim): EtatLogements => ({ fin: ix.fin, premiere: ix.premiere, ete: (ix as IndexSim & { ete: number }).ete });

export async function grilleLogements(): Promise<GrilleLogements> {
  const ix = await depot.index();
  const [g, a] = await Promise.all([depot.grille(ix.mailles), lire<{ forte: number[]; moyenne: number[] }>('argiles.json')]);
  plein(ix.mailles, a.forte, a.moyenne);
  return { ...g, ...a };
}
/** Année demandée ramenée aux années connues ; « recent » : les trois derniers mois. */
export async function fissures(quand: string): Promise<EtatLogements & { fissures: FichierFissures }> {
  const ix = await depot.index();
  const e = etat(ix);
  const a = Number(quand);
  const f = await lire<FichierFissures>(`fissures/${/^\d{4}$/.test(quand) ? Math.max(e.premiere, Math.min(e.ete, a)) : 'recent'}.json`);
  plein(ix.mailles, f.v, f.r);
  return { ...e, fissures: f };
}
export async function chaleur(quand: string): Promise<EtatLogements & { chaleur: FichierChaleur }> {
  const ix = await depot.index();
  const e = etat(ix);
  const derniere = Number(e.fin.slice(0, 4));
  const annee = /^\d{4}$/.test(quand) ? Math.max(e.premiere, Math.min(derniere, Number(quand))) : derniere;
  const [f, normale] = await Promise.all([lire<Omit<FichierChaleur, 'annee' | 'normale'>>(`chaleur/${annee}.json`), lire<FichierChaleur['normale']>('chaleur/normale.json')]);
  plein(ix.mailles, f.a, f.b, normale.a, normale.b);
  return { ...e, chaleur: { ...f, annee, normale } };
}
/** Jours encore à venir seulement (dès 20 h, on passe au jour suivant) ; nulle si le calcul est trop vieux. */
export function previsionUtile(p: FichierPrevision, maintenant: number): FichierPrevision | null {
  const debut = jourParis(maintenant + 4 * 3_600_000);
  const garder = p.jours.flatMap((j, k) => (j >= debut ? [k] : []));
  if (garder.length < 2 || p.m.length !== p.jours.length) return null;
  return { run: p.run, jours: garder.map((k) => p.jours[k]), m: garder.map((k) => p.m[k]) };
}
export async function previsionChaleur(): Promise<EtatLogements & { prevision: FichierPrevision | null }> {
  const ix = await depot.index();
  const p = previsionUtile(await lire<FichierPrevision>('chaleur/prevision.json'), Date.now());
  if (p) plein(ix.mailles, ...p.m);
  return { ...etat(ix), prevision: p };
}
