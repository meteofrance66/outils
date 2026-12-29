import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { carteEpoqueServeur } from '@/lib/carte-meteo/el-nino-epoque-serveur';

export const dynamic = 'force-dynamic';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** GET /api/el-nino/epoque/?type=pluie|neige&du=AAAA-MM-JJ&au=AAAA-MM-JJ : pluie ou jours de neige au sol de chaque carré SIM2 de 8 km (cent jours au plus, depuis 1959). */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`el-nino-epoque:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const q = new URL(req.url).searchParams;
  const type = q.get('type');
  const [du, au] = [q.get('du') ?? '', q.get('au') ?? ''];
  if ((type !== 'pluie' && type !== 'neige') || !DATE.test(du) || !DATE.test(au) || du < '1959-01-01' || au < du || Date.parse(au) - Date.parse(du) > 100 * 86_400_000)
    return NextResponse.json({ erreur: 'Demande incorrecte.' }, { status: 400 });
  try {
    const c = await carteEpoqueServeur(type, du, au);
    return NextResponse.json(c, { headers: { 'Cache-Control': 'public, max-age=3600' } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ erreur: 'Cartes de l’époque momentanément indisponibles. Réessayez plus tard.' }, { status: 503 });
  }
}
