import { NextResponse } from 'next/server';
import type { SerieMondiale } from '@/lib/temperature-mondiale/donnees';
import { lireHadcrut5 } from '@/lib/temperature-mondiale/met-office';
import SECOURS from '@/lib/temperature-mondiale/secours.json';

export const revalidate = 86400;

/**
 * GET /api/temperature-mondiale/ : température moyenne du globe depuis 1850 (HadCRUT5), en écart à la moyenne 1850-1900. Lue chez le
 * Met Office une fois par jour au plus ; la copie du site (scripts/temperature-mondiale-secours.ts) quand il ne répond pas.
 */
export async function GET() {
  try {
    return NextResponse.json(await lireHadcrut5(), { headers: { 'Cache-Control': 'public, max-age=3600' } });
  } catch {
    const secours: SerieMondiale = { ...(SECOURS as SerieMondiale), secours: true };
    return NextResponse.json(secours, { headers: { 'Cache-Control': 'public, max-age=600' } });
  }
}
