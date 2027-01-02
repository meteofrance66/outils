import { NextResponse } from 'next/server';
import { ALTITUDES_PALMARES, recordsDepartements } from '@/lib/carte-meteo/palmares';
import { nomFichierPalmares, reglagePalmares, telechargerPalmares } from '@/lib/carte-meteo/palmares-serveur';
import type { ReponseRecordsDepartements } from '@/lib/carte-meteo/records-departements';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/** Les fichiers sont refaits chaque matin : le résultat est gardé trois heures. */
const DUREE = 3 * 3600_000;
const gardes = new Map<string, { lu: number; reponse: ReponseRecordsDepartements }>();
const enCours = new Map<string, Promise<ReponseRecordsDepartements>>();

async function calculer(alt: number, depuis: number): Promise<ReponseRecordsDepartements> {
  // Les douze mois, lus ensemble puis oubliés : seul le record de chaque département est gardé.
  const fichiers = await Promise.all(Array.from({ length: 12 }, (_, i) => telechargerPalmares(nomFichierPalmares(i + 1, alt, depuis))));
  const fin = fichiers.map((f) => f.fin).sort()[0];
  return { fin, alt, depuis, x: recordsDepartements(fichiers, 'x', alt, depuis), n: recordsDepartements(fichiers, 'n', alt, depuis) };
}

/**
 * GET /api/records-departements/?alt=2200|1500|800|300&depuis=0|1950… : record absolu de chaleur (TX) et de froid (TN) de chaque
 * département, tiré des douze palmarès mensuels (toutes les stations Météo-France, valeurs isolées écartées).
 */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`records-departements:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const q = new URL(req.url).searchParams;
  const alt = Number(q.get('alt') ?? ALTITUDES_PALMARES[0][0]);
  const depuis = Number(q.get('depuis') ?? 0);
  if (!reglagePalmares(alt, depuis)) return NextResponse.json({ erreur: 'Réglage inconnu.' }, { status: 400 });
  const cle = `${alt}-${depuis}`;
  let garde = gardes.get(cle);
  if (!garde || Date.now() - garde.lu > DUREE) {
    try {
      let p = enCours.get(cle);
      if (!p) {
        p = calculer(alt, depuis).finally(() => enCours.delete(cle));
        enCours.set(cle, p);
      }
      garde = { lu: Date.now(), reponse: await p };
      gardes.set(cle, garde);
    } catch (erreur) {
      console.error('Records par département', erreur);
      // Le résultat précédent reste bon : nouvel essai dans dix minutes.
      if (!garde) return NextResponse.json({ erreur: 'Records momentanément indisponibles.' }, { status: 503 });
      garde.lu = Date.now() - DUREE + 10 * 60_000;
    }
  }
  return NextResponse.json(garde.reponse, { headers: { 'Cache-Control': 'public, max-age=1800' } });
}
