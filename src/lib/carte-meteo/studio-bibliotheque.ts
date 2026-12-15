/**
 * Bibliothèque d'images du studio vidéo :
 * - « Fonds météo » : fonds dessinés à la taille de la vidéo (ciel en dégradé, pluie, neige, éclairs…) avec une illustration 3D de public/accroche-3d ;
 * - « Mes photos » : photos ajoutées par l'utilisateur, gardées dans ce navigateur (IndexedDB) d'un projet à l'autre.
 * Noms des médias : « biblio:<id> » et « perso:<nom du fichier> ».
 */

export const PREFIXE_FOND = 'biblio:';
export const PREFIXE_PHOTO = 'perso:';

type Decor = 'pluie' | 'neige' | 'eclairs' | 'chaleur' | 'vent' | 'etoiles' | 'aucun';
export interface FondBibliotheque {
  id: string;
  nom: string;
  ciel: [string, string];
  illustration: string;
  decor: Decor;
}

export const FONDS_BIBLIOTHEQUE: FondBibliotheque[] = [
  { id: 'orage', nom: 'Orage', ciel: ['#0b0d1d', '#35295e'], illustration: 'orage', decor: 'eclairs' },
  { id: 'tempete', nom: 'Tempête', ciel: ['#070c16', '#2c3d58'], illustration: 'tramontane', decor: 'vent' },
  { id: 'pluie', nom: 'Pluie', ciel: ['#18242f', '#4f6375'], illustration: 'pluie', decor: 'pluie' },
  { id: 'neige', nom: 'Neige', ciel: ['#0d2140', '#6c93c2'], illustration: 'neige', decor: 'neige' },
  { id: 'canicule', nom: 'Canicule', ciel: ['#3b0c04', '#f2892a'], illustration: 'chaleur', decor: 'chaleur' },
  { id: 'soleil', nom: 'Grand soleil', ciel: ['#0b54ad', '#8fd2ff'], illustration: 'soleil', decor: 'aucun' },
  { id: 'nuages', nom: 'Temps couvert', ciel: ['#36475a', '#a3b2c2'], illustration: 'couvert', decor: 'aucun' },
  { id: 'vent', nom: 'Tramontane', ciel: ['#0f2638', '#4a7b9b'], illustration: 'vent-catalan', decor: 'vent' },
  { id: 'montagne', nom: 'Montagne', ciel: ['#12335c', '#93bfe6'], illustration: 'montagnes-neige', decor: 'neige' },
  { id: 'canigou', nom: 'Canigou (Pays catalan)', ciel: ['#6d0d1c', '#f0b030'], illustration: 'canigou', decor: 'aucun' },
  { id: 'mer', nom: 'Mer', ciel: ['#03314b', '#2aa3cb'], illustration: 'mer', decor: 'aucun' },
  { id: 'froid', nom: 'Grand froid', ciel: ['#061633', '#3e6fae'], illustration: 'thermometre', decor: 'neige' },
  { id: 'alerte', nom: 'Alerte', ciel: ['#200404', '#8c0e0e'], illustration: 'alerte', decor: 'aucun' },
  { id: 'radar', nom: 'Radar', ciel: ['#04170f', '#0e4f3a'], illustration: 'radar', decor: 'etoiles' },
  { id: 'nuit', nom: 'Nuit étoilée', ciel: ['#02040d', '#1b2550'], illustration: 'eclair', decor: 'etoiles' },
];

export const urlIllustration = (f: FondBibliotheque) => `/accroche-3d/${f.illustration}.png`;

const illustrations = new Map<string, Promise<HTMLImageElement>>();
function chargerIllustration(f: FondBibliotheque): Promise<HTMLImageElement> {
  let p = illustrations.get(f.illustration);
  if (!p) {
    p = new Promise((ok, ko) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => ko(new Error(`Illustration introuvable : ${f.illustration}`));
      img.src = urlIllustration(f);
    });
    illustrations.set(f.illustration, p);
  }
  return p;
}

/** Tirage pseudo-aléatoire reproductible (le même fond à chaque fois). */
function hasard(graine: number) {
  let s = graine;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Dessine le fond `id` à la taille L × H (illustration à droite en paysage, en haut en vertical). */
export async function dessinerFond(id: string, L: number, H: number): Promise<HTMLCanvasElement> {
  const f = FONDS_BIBLIOTHEQUE.find((x) => x.id === id);
  if (!f) throw new Error(`Fond inconnu : ${id}`);
  const img = await chargerIllustration(f);
  const c = document.createElement('canvas');
  c.width = L;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const u = Math.min(L, H) / 1080;
  const ciel = ctx.createLinearGradient(0, 0, L * 0.3, H);
  ciel.addColorStop(0, f.ciel[0]);
  ciel.addColorStop(1, f.ciel[1]);
  ctx.fillStyle = ciel;
  ctx.fillRect(0, 0, L, H);

  const paysage = L >= H;
  const taille = paysage ? H * 0.72 : L * 0.78;
  const cx = paysage ? L * 0.72 : L / 2;
  const cy = paysage ? H * 0.4 : H * 0.34;
  // Halo derrière l'illustration.
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, taille * 0.75);
  halo.addColorStop(0, 'rgba(255,255,255,0.28)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, L, H);

  const r = hasard(id.length * 7919 + id.charCodeAt(0));
  ctx.save();
  if (f.decor === 'pluie' || f.decor === 'vent') {
    ctx.strokeStyle = f.decor === 'pluie' ? 'rgba(200,225,255,0.35)' : 'rgba(255,255,255,0.22)';
    ctx.lineCap = 'round';
    for (let i = 0; i < (f.decor === 'pluie' ? 260 : 60); i++) {
      const x = r() * L * 1.2;
      const y = r() * H;
      ctx.lineWidth = (f.decor === 'pluie' ? 2 : 3) * u * (0.6 + r());
      ctx.beginPath();
      if (f.decor === 'pluie') {
        ctx.moveTo(x, y);
        ctx.lineTo(x - 14 * u, y + 46 * u);
      } else {
        const l = (120 + r() * 260) * u;
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(x + l * 0.3, y - 18 * u, x + l * 0.6, y + 18 * u, x + l, y);
      }
      ctx.stroke();
    }
  } else if (f.decor === 'neige' || f.decor === 'etoiles') {
    for (let i = 0; i < (f.decor === 'neige' ? 220 : 180); i++) {
      const rr = (f.decor === 'neige' ? 2 + r() * 6 : 0.8 + r() * 2.2) * u;
      ctx.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.55})`;
      ctx.beginPath();
      ctx.arc(r() * L, r() * H, rr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (f.decor === 'eclairs') {
    ctx.strokeStyle = 'rgba(220,210,255,0.55)';
    ctx.shadowColor = 'rgba(180,160,255,0.9)';
    ctx.shadowBlur = 24 * u;
    for (let k = 0; k < 3; k++) {
      let x = (0.1 + 0.25 * k + r() * 0.1) * L;
      let y = 0;
      ctx.lineWidth = (3 + r() * 3) * u;
      ctx.beginPath();
      ctx.moveTo(x, y);
      while (y < H * (0.5 + r() * 0.3)) {
        x += (r() - 0.5) * 90 * u;
        y += (30 + r() * 60) * u;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (f.decor === 'chaleur') {
    const g = ctx.createRadialGradient(L * 0.8, H * 0.1, 0, L * 0.8, H * 0.1, Math.max(L, H) * 0.8);
    g.addColorStop(0, 'rgba(255,240,150,0.55)');
    g.addColorStop(1, 'rgba(255,120,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, L, H);
  }
  ctx.restore();

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 40 * u;
  ctx.shadowOffsetY = 20 * u;
  ctx.drawImage(img, cx - taille / 2, cy - taille / 2, taille, taille);
  ctx.restore();
  return c;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Mes photos (IndexedDB)

export interface PhotoPerso {
  nom: string;
  blob: Blob;
  vignette: string;
  ajout: number;
}

const BASE = 'studio-video';
const MAGASIN = 'photos';

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((ok, ko) => {
    const req = indexedDB.open(BASE, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(MAGASIN, { keyPath: 'nom' });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => ko(req.error ?? new Error('Bibliothèque indisponible dans ce navigateur.'));
  });
}

async function transaction<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await ouvrir();
  try {
    return await new Promise<T>((ok, ko) => {
      const req = f(db.transaction(MAGASIN, mode).objectStore(MAGASIN));
      req.onsuccess = () => ok(req.result);
      req.onerror = () => ko(req.error ?? new Error('Erreur de la bibliothèque.'));
    });
  } finally {
    db.close();
  }
}

export async function listerPhotos(): Promise<PhotoPerso[]> {
  const liste = await transaction<PhotoPerso[]>('readonly', (s) => s.getAll() as IDBRequest<PhotoPerso[]>);
  return liste.sort((a, b) => b.ajout - a.ajout);
}

export async function lirePhoto(nom: string): Promise<PhotoPerso | undefined> {
  return transaction<PhotoPerso | undefined>('readonly', (s) => s.get(nom) as IDBRequest<PhotoPerso | undefined>);
}

export async function ajouterPhoto(f: File): Promise<PhotoPerso> {
  if (!f.type.startsWith('image/') || f.type === 'image/svg+xml') throw new Error(`${f.name} : seules les photos (JPEG, PNG, WebP) vont dans la bibliothèque.`);
  if (f.size > 25_000_000) throw new Error(`${f.name} : photo trop lourde (25 Mo au plus).`);
  const bm = await createImageBitmap(f).catch(() => {
    throw new Error(`${f.name} : image illisible.`);
  });
  const c = document.createElement('canvas');
  c.width = 240;
  c.height = 135;
  const ctx = c.getContext('2d')!;
  const e = Math.max(c.width / bm.width, c.height / bm.height);
  ctx.drawImage(bm, (c.width - bm.width * e) / 2, (c.height - bm.height * e) / 2, bm.width * e, bm.height * e);
  bm.close();
  const photo: PhotoPerso = { nom: f.name, blob: f, vignette: c.toDataURL('image/jpeg', 0.75), ajout: Date.now() };
  await transaction('readwrite', (s) => s.put(photo));
  return photo;
}

export async function supprimerPhoto(nom: string): Promise<void> {
  await transaction('readwrite', (s) => s.delete(nom));
}

/** Libellé lisible d'un nom de média (fonds et photos de la bibliothèque). */
export function libelleMedia(nom: string): string {
  if (nom.startsWith(PREFIXE_FOND)) return `📚 ${FONDS_BIBLIOTHEQUE.find((f) => f.id === nom.slice(PREFIXE_FOND.length))?.nom ?? nom}`;
  if (nom.startsWith(PREFIXE_PHOTO)) return `🖼️ ${nom.slice(PREFIXE_PHOTO.length)}`;
  return nom;
}
