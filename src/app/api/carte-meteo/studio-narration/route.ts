import Anthropic from '@anthropic-ai/sdk';
import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { nettoyerNarration } from '@/lib/carte-meteo/texte-ia';
import { cleDe, ErreurIA, fournisseurIA, texteAutreFournisseur, type PartieDemande } from '@/lib/carte-meteo/ia-fournisseurs';

export const dynamic = 'force-dynamic';

const PLAFOND_JOUR = Number(process.env.CARTE_TEXTE_IA_PAR_JOUR || 300);
let compteur = { jour: '', n: 0 };

const SYSTEME = `Tu es le rédacteur météo du site alertes-meteo.com. Tu écris la NARRATION d'une vidéo météo : un texte parlé, lu à voix haute par une voix pendant que les images défilent à l'écran. On te donne, pour chaque partie de la vidéo, ses images (cartes météo, souvent avec des chiffres), son titre, son texte affiché, sa durée et le nombre de mots à écrire.

Règles absolues :
- Décris ce que montrent les images : lis les titres, les légendes, les valeurs et les lieux visibles sur les cartes. N'invente aucune valeur, aucun lieu, aucune cause ni aucune tendance qui ne se voit pas sur l'image ou dans le texte fourni. Si un chiffre est illisible, ne le cite pas.
- Respecte le nombre de mots demandé pour chaque partie, à 10 % près : il est calculé pour que la voix finisse juste avant le changement d'image. Ne dépasse jamais.
- Aucune parenthèse, jamais, ni crochet : si une précision est utile, mets-la dans la phrase, avec des mots.
- Ne parle jamais des terres, de la mer, de la côte, du littoral ni de l'intérieur. Cite simplement les villes ou départements visibles.
- Aucune virgule décimale dans les nombres : arrondis à l'entier le plus proche. Sous 1 mm de pluie, dis « moins d'un millimètre ».
- Écris les unités en toutes lettres, comme on les dit : « 21 degrés », « 65 kilomètres par heure », « 8 millimètres ». Jamais de symbole ni d'abréviation (°C, km/h, mm, %).
- N'écris jamais « demain » ni « après-demain » : dis le nom du jour (« lundi », « mardi »…) ou la date lue sur l'image.
- Texte brut : pas de titre, pas de liste, pas de markdown, pas d'emoji. Pas de deux-points ni de point-virgule : la voix les lit mal.

Style : celui d'un présentateur à l'antenne, dynamique, fluide, vivant. Phrases courtes à moyennes, une idée par phrase, enchaînements naturels d'une partie à l'autre (la vidéo se lit d'une traite : ne répète pas la même formule d'accroche). La première partie accueille le public et annonce le sujet ; la dernière conclut et invite à retrouver les prévisions sur alertes-meteo.com. Une partie sans image se raconte à partir de son titre et de son texte.

Réponse : uniquement un objet JSON valide, sans texte autour, dont les clés sont exactement les clés des parties et les valeurs les narrations. Exemple : {"couverture":"Bonjour à toutes et à tous…","a1b2c3":"…"}`;

interface SceneDemande {
  cle: string;
  type: string;
  titre: string;
  texte: string;
  duree: number;
  mots: number;
  images: string[];
}

function lireDemande(brut: unknown): { contexte: string; scenes: SceneDemande[] } | null {
  if (!brut || typeof brut !== 'object') return null;
  const b = brut as { contexte?: unknown; scenes?: unknown };
  if (!Array.isArray(b.scenes) || b.scenes.length === 0 || b.scenes.length > 30) return null;
  const scenes: SceneDemande[] = [];
  for (const x of b.scenes) {
    if (!x || typeof x !== 'object') return null;
    const s = x as Record<string, unknown>;
    if (typeof s.cle !== 'string' || !/^[\w-]{1,40}$/.test(s.cle)) return null;
    const images = Array.isArray(s.images) ? s.images : [];
    if (images.length > 2 || images.some((i) => typeof i !== 'string' || i.length > 700_000 || !/^[A-Za-z0-9+/=]+$/.test(i))) return null;
    scenes.push({
      cle: s.cle,
      type: typeof s.type === 'string' ? s.type.slice(0, 20) : 'sequence',
      titre: typeof s.titre === 'string' ? s.titre.slice(0, 200) : '',
      texte: typeof s.texte === 'string' ? s.texte.slice(0, 400) : '',
      duree: typeof s.duree === 'number' ? Math.round(s.duree * 10) / 10 : 0,
      mots: typeof s.mots === 'number' ? Math.max(0, Math.min(400, Math.round(s.mots))) : 0,
      images: images as string[],
    });
  }
  return { contexte: typeof b.contexte === 'string' ? b.contexte.slice(0, 600) : '', scenes };
}

const entete = (s: SceneDemande) =>
  `PARTIE « ${s.cle} » (${s.type === 'couverture' ? 'couverture' : s.type === 'conclusion' ? 'conclusion' : 'séquence'}) : durée ${s.duree} s, écris ${s.mots} mots.` +
  `${s.titre ? ` Titre affiché : ${s.titre}.` : ''}${s.texte ? ` Texte affiché : ${s.texte}.` : ''}${s.images.length ? ` ${s.images.length} image(s) :` : ' Aucune image.'}`;

/** Extrait l'objet JSON de la réponse (le modèle peut l'entourer de ```json). */
function lireNarrations(texte: string, scenes: SceneDemande[]): Record<string, string> | null {
  const a = texte.indexOf('{');
  const b = texte.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    const o = JSON.parse(texte.slice(a, b + 1)) as Record<string, unknown>;
    const r: Record<string, string> = {};
    for (const s of scenes) {
      const v = o[s.cle];
      if (typeof v === 'string' && v.trim()) r[s.cle] = nettoyerNarration(v.trim());
    }
    return Object.keys(r).length ? r : null;
  } catch {
    return null;
  }
}

/**
 * POST /api/carte-meteo/studio-narration/ : voix off du studio vidéo, rédigée d'après les images de chaque séquence et sa durée.
 * Corps : { contexte, scenes: [{ cle, type, titre, texte, duree, mots, images (JPEG en base64) }] } ; réponse : { narrations: { cle: texte } }.
 */
export async function POST(req: Request) {
  const fournisseur = fournisseurIA();
  if (!process.env[cleDe(fournisseur)]) {
    return NextResponse.json({ erreur: 'Le texte IA n’est pas encore activé sur ce serveur.' }, { status: 503 });
  }
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`studio-narration-ia:${ip}`, 4, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de demandes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const jour = new Date().toISOString().slice(0, 10);
  if (compteur.jour !== jour) compteur = { jour, n: 0 };
  if (compteur.n >= PLAFOND_JOUR) return NextResponse.json({ erreur: 'Quota de textes IA du jour atteint. Réessayez demain.' }, { status: 429 });

  const brut = await req.text();
  if (brut.length > 14_000_000) return NextResponse.json({ erreur: 'Demande trop volumineuse (trop d’images).' }, { status: 413 });
  let demande;
  try {
    demande = lireDemande(JSON.parse(brut));
  } catch {
    return NextResponse.json({ erreur: 'Demande invalide.' }, { status: 400 });
  }
  if (!demande) return NextResponse.json({ erreur: 'Demande invalide.' }, { status: 400 });
  compteur.n++;

  const intro = `Vidéo : ${demande.contexte || 'point météo'}. ${demande.scenes.length} parties, dans l'ordre :`;
  try {
    let texte: string;
    if (fournisseur !== 'anthropic') {
      const parties: PartieDemande[] = [{ type: 'text', text: intro }];
      for (const s of demande.scenes) {
        parties.push({ type: 'text', text: entete(s) });
        for (const i of s.images) parties.push({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${i}` } });
      }
      texte = await texteAutreFournisseur(fournisseur, SYSTEME, parties);
    } else {
      const contenu: Anthropic.Beta.BetaContentBlockParam[] = [{ type: 'text', text: intro }];
      for (const s of demande.scenes) {
        contenu.push({ type: 'text', text: entete(s) });
        for (const i of s.images) contenu.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: i } });
      }
      const reponse = await new Anthropic().beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 16000,
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SYSTEME,
        messages: [{ role: 'user', content: contenu }],
      });
      if (reponse.stop_reason === 'refusal') return NextResponse.json({ erreur: 'Le texte n’a pas pu être rédigé pour ces images.' }, { status: 422 });
      texte = reponse.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n');
    }
    const narrations = lireNarrations(texte, demande.scenes);
    if (!narrations) return NextResponse.json({ erreur: 'Réponse inexploitable. Réessayez.' }, { status: 502 });
    return NextResponse.json({ narrations });
  } catch (erreur) {
    if (erreur instanceof ErreurIA) return NextResponse.json({ erreur: erreur.message }, { status: erreur.statut });
    if (erreur instanceof Anthropic.RateLimitError) return NextResponse.json({ erreur: 'Service IA saturé. Réessayez dans un instant.' }, { status: 429 });
    if (erreur instanceof Anthropic.AuthenticationError) {
      console.error('Narration studio : clé API refusée');
      return NextResponse.json({ erreur: 'Le texte IA est mal configuré sur ce serveur.' }, { status: 503 });
    }
    console.error('Narration studio', erreur instanceof Anthropic.APIError ? `${erreur.status} ${erreur.message}` : erreur);
    return NextResponse.json({ erreur: 'Service IA momentanément indisponible.' }, { status: 503 });
  }
}
