import 'server-only';
import type { Histo66Brut } from './le66-suite';

/** Historique des stations du 66, préparé chaque matin sur le VPS (scripts/le66/le66.py). */
const SOURCE = process.env.LE66_URL || 'https://data.alertes-meteo.com/le-66/index.json';
const DUREE = 30 * 60_000;
let garde: { lu: number; h: Histo66Brut } | null = null;
let encours: Promise<Histo66Brut | null> | null = null;

async function charger(): Promise<Histo66Brut | null> {
  try {
    const r = await fetch(SOURCE, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const h = (await r.json()) as Histo66Brut;
    if (!h.fin || !h.debut || Object.keys(h.stations ?? {}).length < 15) throw new Error('fichier incomplet');
    garde = { lu: Date.now(), h };
  } catch (erreur) {
    console.error('Le 66, historique', erreur);
    // La version précédente reste bonne : nouvel essai dans cinq minutes.
    if (garde) garde.lu = Date.now() - DUREE + 5 * 60_000;
  }
  return garde?.h ?? null;
}
export async function historique66(): Promise<Histo66Brut | null> {
  if (garde && Date.now() - garde.lu < DUREE) return garde.h;
  encours ??= charger().finally(() => { encours = null; });
  return encours;
}
