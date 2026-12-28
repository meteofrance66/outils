import { Readable } from 'node:stream';
import { ouvrirGif } from '@/lib/gifs-partages';

export const dynamic = 'force-dynamic';

const entetes = (taille: number) => ({ 'Content-Type': 'image/gif', 'Content-Length': String(taille), 'Cache-Control': 'public, max-age=31536000, immutable', 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin' });
const absent = () => new Response('Ce GIF n’existe pas, ou plus.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
type Ctx = { params: Promise<{ fichier: string }> };

/** GET /gif/<nom>.gif : GIF partagé par un lien, ouvert à tous. Lu au fil de l'eau, sans le garder en mémoire. */
export async function GET(_req: Request, { params }: Ctx) {
  const g = await ouvrirGif((await params).fichier);
  if (!g) return absent();
  return new Response(Readable.toWeb(g.f.createReadStream()) as ReadableStream, { headers: entetes(g.taille) });
}
export async function HEAD(_req: Request, { params }: Ctx) {
  const g = await ouvrirGif((await params).fichier);
  if (!g) return absent();
  await g.f.close();
  return new Response(null, { headers: entetes(g.taille) });
}
