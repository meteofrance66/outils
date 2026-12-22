/**
 * Lecture de HadCRUT5 chez le Met Office, côté serveur (route /api/temperature-mondiale/ et script de la copie de secours) : le Met Office
 * n'autorise pas la lecture directe depuis le navigateur. La version la plus récente annoncée sur la page d'accueil est essayée d'abord,
 * puis la dernière version connue.
 */
import { construireSerie, lireAnnuel, lireMensuel, type SerieMondiale } from './donnees';

export const HADCRUT5 = 'https://www.metoffice.gov.uk/hadobs/hadcrut5/';
export const VERSION_CONNUE = '5.2.0.0';
/** Une lecture par jour au plus (cache de Next.js ; ignoré hors de Next.js), abandonnée après 15 s : la copie de secours prend le relais. */
const lire = (url: string) => fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(15_000) } as RequestInit);

const ordre = (v: string) => v.split('.').map((n) => n.padStart(4, '0')).join('.');

async function versions(): Promise<string[]> {
  try {
    const r = await lire(HADCRUT5);
    const annoncees = r.ok ? [...(await r.text()).matchAll(/HadCRUT\.(5\.\d+\.\d+\.\d+)/g)].map((m) => m[1]) : [];
    const recente = annoncees.sort((p, q) => ordre(q).localeCompare(ordre(p)))[0];
    return recente && ordre(recente) > ordre(VERSION_CONNUE) ? [recente, VERSION_CONNUE] : [VERSION_CONNUE];
  } catch {
    return [VERSION_CONNUE];
  }
}

export async function lireHadcrut5(): Promise<SerieMondiale> {
  let erreur: unknown = null;
  for (const v of await versions()) {
    try {
      const base = `${HADCRUT5}data/HadCRUT.${v}/analysis/diagnostics/HadCRUT.${v}.analysis.summary_series.global.`;
      const [a, m] = await Promise.all([lire(`${base}annual.csv`), lire(`${base}monthly.csv`)]);
      if (!a.ok || !m.ok) throw new Error(`HadCRUT ${v} : réponses ${a.status} et ${m.status}`);
      const date = a.headers.get('last-modified');
      const maj = date && !Number.isNaN(Date.parse(date)) ? new Date(date).toISOString() : null;
      return construireSerie(lireAnnuel(await a.text()), lireMensuel(await m.text()), v, maj);
    } catch (e) {
      erreur = e;
    }
  }
  throw erreur instanceof Error ? erreur : new Error('HadCRUT5 illisible');
}
