import type { captureRequestError } from '@sentry/nextjs';

/** Suivi des erreurs (Sentry) côté serveur. Sans NEXT_PUBLIC_SENTRY_DSN, rien n'est chargé ni envoyé. */
export async function register() {
  // Cache de la carte de France préchauffé en tâche de fond (en production seulement : « next dev » ne doit pas solliciter GitHub).
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NODE_ENV === 'production') {
    const { demarrerPrechauffage } = await import('./lib/carte-meteo/prechauffage');
    demarrerPrechauffage();
    // Observations Météo-France : collecte lancée au démarrage puis vérifiée toutes les 10 minutes, sans attendre qu'un visiteur ouvre une page
    // (sinon la date de mise à jour restait bloquée sur la veille tant que personne ne venait, et le premier visiteur voyait des relevés périmés).
    const { getSnapshot, obsConfigured } = await import('./lib/obs/store');
    if (obsConfigured()) {
      const verifier = () => void getSnapshot().catch((e) => console.error('[obs] vérification périodique', e));
      setTimeout(verifier, 20_000);
      setInterval(verifier, 10 * 60_000);
      // Tableau de bord du Studio Presse, gardé 20 minutes : refait toutes les 10 minutes, sinon le premier visiteur attendait tout le calcul.
      // Par une requête locale : les routes n'ont pas les mêmes caches en mémoire que ce fichier.
      const preparerStudio = () =>
        void fetch(`http://127.0.0.1:${process.env.PORT || 3000}/api/studio-presse/`, { cache: 'no-store', signal: AbortSignal.timeout(120_000) })
          .then(async (r) => {
            await r.arrayBuffer();
            if (!r.ok) console.warn(`[studio-presse] préparation : HTTP ${r.status}`);
          })
          .catch((e) => console.error('[studio-presse] préparation', e instanceof Error ? e.message : e));
      // Énergie solaire en France : 66 fichiers à lire, gardés trois heures.
      const preparerSolaire = () =>
        void fetch(`http://127.0.0.1:${process.env.PORT || 3000}/api/carte-meteo/observations-temperature/?solaire=janv`, { cache: 'no-store', signal: AbortSignal.timeout(180_000) })
          .then(async (r) => {
            await r.arrayBuffer();
            if (!r.ok) console.warn(`[énergie solaire] préparation : HTTP ${r.status}`);
          })
          .catch((e) => console.error('[énergie solaire] préparation', e instanceof Error ? e.message : e));
      setTimeout(preparerSolaire, 90_000);
      setInterval(preparerSolaire, 60 * 60_000);
      setTimeout(preparerStudio, 60_000);
      setInterval(preparerStudio, 10 * 60_000);
    }
  }
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
  if (process.env.NEXT_RUNTIME === 'nodejs') await import('./sentry.server.config');
}

export const onRequestError: typeof captureRequestError = async (...args) => {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
  const { captureRequestError: envoyer } = await import('@sentry/nextjs');
  return envoyer(...args);
};
