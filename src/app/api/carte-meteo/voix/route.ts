import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { COOKIE_ACCES, cleAcces, egalSur } from '@/lib/acces';
import { rateLimit } from '@/lib/rate-limit';
import { texteVoix } from '@/lib/carte-meteo/texte-voix';

export const dynamic = 'force-dynamic';

/** Voix françaises neurales d'Azure proposées dans l'outil vidéo. */
const VOIX_AZURE = {
  denise: 'fr-FR-DeniseNeural',
  henri: 'fr-FR-HenriNeural',
  vivienne: 'fr-FR-VivienneMultilingualNeural',
  remy: 'fr-FR-RemyMultilingualNeural',
  eloise: 'fr-FR-EloiseNeural',
  brigitte: 'fr-FR-BrigitteNeural',
  alain: 'fr-FR-AlainNeural',
  jerome: 'fr-FR-JeromeNeural',
} as const;

/**
 * Voix ElevenLabs passées par OpenRouter (clé OPENROUTER_API_KEY, déjà utilisée pour les textes IA) : modèle multilingue,
 * qui parle français avec ces voix. Environ 0,08 $ pour 1 000 caractères.
 */
const VOIX_OPENROUTER = {
  'el-brian': 'brian',
  'el-daniel': 'daniel',
  'el-liam': 'liam',
  'el-sarah': 'sarah',
  'el-jessica': 'jessica',
  'el-matilda': 'matilda',
} as const;
const MODELE_OPENROUTER = 'elevenlabs/eleven-multilingual-v2';
/** Si Azure ne répond pas, voix ElevenLabs du même genre. */
const REPLI_OPENROUTER: Record<keyof typeof VOIX_AZURE, keyof typeof VOIX_OPENROUTER> = {
  denise: 'el-sarah',
  henri: 'el-daniel',
  vivienne: 'el-jessica',
  remy: 'el-liam',
  eloise: 'el-jessica',
  brigitte: 'el-matilda',
  alain: 'el-brian',
  jerome: 'el-daniel',
};

/** Identifiants des mêmes voix chez ElevenLabs (voix « premade », communes à tous les comptes). */
const ID_ELEVENLABS: Record<keyof typeof VOIX_OPENROUTER, string> = {
  'el-brian': 'nPczCjzI2devNBz1zQrb',
  'el-daniel': 'onwK4e9ZLuTAKqWW03F9',
  'el-liam': 'TX3LPaxmHKxFdv7VOQHJ',
  'el-sarah': 'EXAVITQu4vr4xnSDxMaL',
  'el-jessica': 'cgSgspJ2msm6clMCkdW9',
  'el-matilda': 'XrExE9yKIg1WjnnlVkGX',
};

/**
 * Voix ElevenLabs : d'abord en direct avec la clé ELEVENLABS_API_KEY (crédit du compte ElevenLabs), puis par OpenRouter
 * si cette clé manque, est refusée ou n'a plus de crédit. Audio MP3, ou message d'erreur.
 */
async function voixOpenRouter(texte: string, voix: keyof typeof VOIX_OPENROUTER, vitesse: number): Promise<NextResponse> {
  const cleEleven = process.env.ELEVENLABS_API_KEY;
  if (cleEleven) {
    try {
      const rep = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${ID_ELEVENLABS[voix]}?output_format=mp3_44100_128`, {
        method: 'POST',
        headers: { 'xi-api-key': cleEleven, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
        body: JSON.stringify({ text: texte, model_id: 'eleven_multilingual_v2', language_code: 'fr', voice_settings: { stability: 0.5, similarity_boost: 0.75, speed: Math.min(1.2, Math.max(0.7, vitesse)) } }),
        signal: AbortSignal.timeout(60_000),
      });
      if (rep.ok) return new NextResponse(await rep.arrayBuffer(), { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } });
      console.error('ElevenLabs voix', rep.status, (await rep.text().catch(() => '')).slice(0, 300));
    } catch (e) {
      console.error('ElevenLabs voix', e);
    }
  }
  const cle = process.env.OPENROUTER_API_KEY;
  if (!cle) return NextResponse.json({ erreur: cleEleven ? 'Crédit ElevenLabs épuisé ou clé refusée (ELEVENLABS_API_KEY).' : 'La voix n’est pas encore activée sur ce serveur.' }, { status: cleEleven ? 502 : 503 });
  try {
    const rep = await fetch('https://openrouter.ai/api/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json', 'X-Title': 'Alertes-Meteo outils' },
      body: JSON.stringify({ model: MODELE_OPENROUTER, input: texte, voice: VOIX_OPENROUTER[voix], response_format: 'mp3', speed: Math.min(1.2, Math.max(0.7, vitesse)) }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!rep.ok) {
      console.error('OpenRouter voix', rep.status, (await rep.text().catch(() => '')).slice(0, 300));
      const message =
        rep.status === 401 ? 'Clé OpenRouter refusée : vérifiez OPENROUTER_API_KEY.' : rep.status === 402 ? 'Crédit OpenRouter épuisé.' : rep.status === 429 ? 'Trop de demandes de voix pour le moment.' : 'La synthèse vocale a échoué.';
      return NextResponse.json({ erreur: message }, { status: 502 });
    }
    return new NextResponse(await rep.arrayBuffer(), { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('OpenRouter voix', e);
    return NextResponse.json({ erreur: 'La synthèse vocale ne répond pas.' }, { status: 502 });
  }
}

const MAX_CARACTERES = 1500;
/** Plafond de voix générées par jour pour tout le site (le palier gratuit d'Azure couvre 500 000 caractères par mois). */
const PLAFOND_JOUR = 150;
let compteur = { jour: '', n: 0 };

const echapper = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * POST /api/carte-meteo/voix/ : voix de synthèse pour la vidéo (Azure Speech, ou ElevenLabs par OpenRouter).
 * Corps : { texte, voix?: voix Azure (denise, henri…) ou ElevenLabs (el-brian, el-sarah…), vitesse?: 0.8 à 1.3 } ;
 * réponse : audio WAV 24 kHz mono (Azure) ou MP3 (OpenRouter).
 * Variables du serveur : AZURE_SPEECH_KEY et AZURE_SPEECH_REGION ; OPENROUTER_API_KEY. Une voix Azure passe par ElevenLabs
 * si Azure n'est pas configuré ou refuse la clé (abonnement suspendu).
 */
export async function POST(req: Request) {
  const cle = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION;
  const azureActif = !!cle && !!region && /^[a-z0-9]+$/i.test(region);
  if (!azureActif && !process.env.OPENROUTER_API_KEY && !process.env.ELEVENLABS_API_KEY) {
    return NextResponse.json({ erreur: 'La voix n’est pas encore activée sur ce serveur.' }, { status: 503 });
  }
  // Les routes /api sont ouvertes à tous : la voix (payante au-delà du palier gratuit) exige le cookie d'accès au site.
  const motDePasse = process.env.SITE_PASSWORD;
  if (motDePasse) {
    const cookie = (await cookies()).get(COOKIE_ACCES)?.value ?? '';
    if (!cookie || !egalSur(cookie, await cleAcces(motDePasse))) {
      return NextResponse.json({ erreur: 'Accès réservé : connectez-vous au site.' }, { status: 401 });
    }
  }
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`carte-voix:${ip}`, 8, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de demandes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const jour = new Date().toISOString().slice(0, 10);
  if (compteur.jour !== jour) compteur = { jour, n: 0 };
  if (compteur.n >= PLAFOND_JOUR) {
    return NextResponse.json({ erreur: 'Quota de voix du jour atteint. Réessayez demain.' }, { status: 429 });
  }

  let corps: { texte?: unknown; voix?: unknown; vitesse?: unknown };
  try {
    corps = JSON.parse(await req.text());
  } catch {
    return NextResponse.json({ erreur: 'Demande invalide.' }, { status: 400 });
  }
  // Jamais « Celsius » : les températures sont dites en « degrés ».
  const texte = typeof corps.texte === 'string' ? texteVoix(corps.texte) : '';
  if (!texte) return NextResponse.json({ erreur: 'Aucun texte à dire.' }, { status: 400 });
  if (texte.length > MAX_CARACTERES) return NextResponse.json({ erreur: `Texte trop long (${MAX_CARACTERES} caractères au plus).` }, { status: 413 });
  const vitesse = typeof corps.vitesse === 'number' && corps.vitesse >= 0.8 && corps.vitesse <= 1.3 ? corps.vitesse : 1;
  const demandee = typeof corps.voix === 'string' ? corps.voix : 'denise';
  if (demandee in VOIX_OPENROUTER) {
    compteur.n++;
    return voixOpenRouter(texte, demandee as keyof typeof VOIX_OPENROUTER, vitesse);
  }
  const idAzure = (demandee in VOIX_AZURE ? demandee : 'denise') as keyof typeof VOIX_AZURE;
  if (!azureActif) {
    compteur.n++;
    return voixOpenRouter(texte, REPLI_OPENROUTER[idAzure], vitesse);
  }
  const voix = VOIX_AZURE[idAzure];

  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="fr-FR"><voice name="${voix}"><prosody rate="${Math.round((vitesse - 1) * 100)}%">${echapper(texte)}</prosody></voice></speak>`;
  compteur.n++;
  try {
    const rep = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': cle,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm',
        'User-Agent': 'meteo-outils',
      },
      body: ssml,
      signal: AbortSignal.timeout(30_000),
    });
    if (!rep.ok) {
      console.error('Azure Speech', rep.status, (await rep.text().catch(() => '')).slice(0, 200));
      // Clé refusée (abonnement Azure suspendu…) : la même demande passe par ElevenLabs.
      if ((rep.status === 401 || rep.status === 403) && (process.env.OPENROUTER_API_KEY || process.env.ELEVENLABS_API_KEY)) return voixOpenRouter(texte, REPLI_OPENROUTER[idAzure], vitesse);
      const message = rep.status === 401 || rep.status === 403 ? 'Clé Azure refusée : vérifiez AZURE_SPEECH_KEY et AZURE_SPEECH_REGION.' : rep.status === 429 ? 'Quota Azure atteint pour le moment.' : 'La synthèse vocale a échoué.';
      return NextResponse.json({ erreur: message }, { status: 502 });
    }
    return new NextResponse(await rep.arrayBuffer(), { headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('Azure Speech', e);
    return NextResponse.json({ erreur: 'La synthèse vocale ne répond pas.' }, { status: 502 });
  }
}
