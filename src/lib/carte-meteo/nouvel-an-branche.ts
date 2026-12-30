import 'server-only';

/**
 * Fichiers du Nouvel An refaits par GitHub Actions sur la branche donnees-nouvel-an du dépôt public (pas sur main : pas de redéploiement) :
 * nouvel-an-pression.json (prévision, puis 1er janvier analysé) et nouvel-an.json (stations, 1er janvier de l'année ajouté début janvier).
 * Gardés 30 minutes ; null si la branche ou le fichier manque (la page garde alors le fichier livré avec le site).
 */
const BRANCHE = 'https://raw.githubusercontent.com/meteofrance66/outils/donnees-nouvel-an';
const memoire = new Map<string, { t: number; v: unknown }>();

export async function lireBranche<T>(nom: 'nouvel-an.json' | 'nouvel-an-pression.json'): Promise<T | null> {
  const m = memoire.get(nom);
  if (m && Date.now() - m.t < 30 * 60_000) return m.v as T | null;
  let v: unknown = null;
  try {
    const r = await fetch(`${BRANCHE}/${nom}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (r.ok) v = await r.json();
    else if (r.status !== 404) throw new Error(`HTTP ${r.status}`);
  } catch (erreur) {
    console.error('Nouvel An, branche de données', nom, (erreur as Error).message);
    // En cas d'erreur, nouvel essai dans 5 minutes.
    memoire.set(nom, { t: Date.now() - 25 * 60_000, v: m?.v ?? null });
    return (m?.v as T | null) ?? null;
  }
  memoire.set(nom, { t: Date.now(), v });
  return v as T | null;
}
