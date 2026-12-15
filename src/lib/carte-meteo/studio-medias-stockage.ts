/**
 * Fichiers importés dans le studio vidéo (cartes, GIF, vidéos), gardés dans ce navigateur (IndexedDB) :
 * sans ça, le projet était retrouvé à la réouverture mais tous ses fichiers étaient « manquants ».
 */
const BASE = 'studio-video-medias';
const MAGASIN = 'fichiers';

interface Entree {
  nom: string;
  blob: Blob;
  fichier: string;
  type: string;
  modifie: number;
}

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((ok, ko) => {
    const req = indexedDB.open(BASE, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(MAGASIN, { keyPath: 'nom' });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => ko(req.error ?? new Error('Stockage indisponible dans ce navigateur.'));
  });
}

async function transaction<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await ouvrir();
  try {
    return await new Promise<T>((ok, ko) => {
      const req = f(db.transaction(MAGASIN, mode).objectStore(MAGASIN));
      req.onsuccess = () => ok(req.result);
      req.onerror = () => ko(req.error ?? new Error('Erreur de stockage.'));
    });
  } finally {
    db.close();
  }
}

/** Garde un fichier importé sous son nom de média. Silencieux si le navigateur refuse (navigation privée, stockage plein). */
export async function garderFichier(nom: string, f: File): Promise<void> {
  try {
    const e: Entree = { nom, blob: f, fichier: f.name, type: f.type, modifie: f.lastModified };
    await transaction('readwrite', (s) => s.put(e));
  } catch {
    /* le fichier reste utilisable tant que la page est ouverte */
  }
}

export async function oublierFichier(nom: string): Promise<void> {
  try {
    await transaction('readwrite', (s) => s.delete(nom));
  } catch {
    /* rien à effacer */
  }
}

/** Tous les fichiers gardés, prêts à être rechargés sous leur nom de média. */
export async function fichiersGardes(): Promise<{ nom: string; fichier: File }[]> {
  try {
    const liste = await transaction<Entree[]>('readonly', (s) => s.getAll() as IDBRequest<Entree[]>);
    return liste.map((e) => ({ nom: e.nom, fichier: new File([e.blob], e.fichier, { type: e.type, lastModified: e.modifie }) }));
  } catch {
    return [];
  }
}
