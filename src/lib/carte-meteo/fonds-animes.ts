import type { IdHabillage } from './affiche-style';

/** Fonds animés des vidéos verticales (9 secondes, 1080 × 1920), choisis dans les affiches de Studio Presse. L'habillage donne des textes lisibles dessus. */
export interface FondAnime { id: string; nom: string; fichier: string; habillage: IdHabillage }
export const FONDS_ANIMES: FondAnime[] = [
  { id: 'fetes', nom: '🎄 Noël', fichier: '/fonds-animes/fetes.mp4', habillage: 'marine' },
  { id: 'prestige', nom: '✨ Prestige', fichier: '/fonds-animes/prestige.mp4', habillage: 'marine' },
  { id: 'reseau', nom: '🔷 Réseau', fichier: '/fonds-animes/reseau.mp4', habillage: 'marine' },
  { id: 'lagon', nom: '🌊 Lagon', fichier: '/fonds-animes/lagon.mp4', habillage: 'journal' },
];

/**
 * Lit les images d'un fond une par une, pour l'export : `image(t)` rend celle de l'instant `t`. La lecture avance avec la vidéo ; un retour en
 * arrière (le GIF parcourt la vidéo deux fois) la reprend au bon endroit.
 */
export async function lecteurFond(fichier: string): Promise<{ image: (t: number) => Promise<CanvasImageSource>; fermer: () => void }> {
  const { ALL_FORMATS, BlobSource, CanvasSink, Input } = await import('mediabunny');
  const r = await fetch(fichier).catch(() => null);
  if (!r?.ok) throw new Error('Le fond animé n’a pas pu être chargé : réessayez, ou choisissez « Sans fond ».');
  const entree = new Input({ source: new BlobSource(await r.blob()), formats: ALL_FORMATS });
  const piste = await entree.getPrimaryVideoTrack();
  if (!piste) throw new Error('Fond animé illisible.');
  const duree = await piste.computeDuration();
  const puits = new CanvasSink(piste, { poolSize: 3 });
  type Vue = { canvas: CanvasImageSource; timestamp: number };
  let suite: AsyncGenerator<Vue, void, unknown> | null = null;
  let actuelle: Vue | null = null;
  let suivante: Vue | null = null;
  return {
    image: async (instant) => {
      const t = instant % duree;
      if (!suite || !actuelle || t < actuelle.timestamp || t > actuelle.timestamp + 1) {
        await suite?.return();
        suite = puits.canvases(t) as AsyncGenerator<Vue, void, unknown>;
        actuelle = (await suite.next()).value ?? actuelle;
        suivante = (await suite.next()).value ?? null;
      }
      while (suivante && suivante.timestamp <= t + 1e-3) {
        actuelle = suivante;
        suivante = (await suite.next()).value ?? null;
      }
      if (!actuelle) throw new Error('Fond animé illisible.');
      return actuelle.canvas;
    },
    fermer: () => {
      void suite?.return();
      entree.dispose();
    },
  };
}
