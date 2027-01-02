import { Reserve } from '@/lib/reserve';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { dernierReleveSix, getRecords, getSix, getSnapshot, obsConfigured } from '@/lib/obs/store';
import { GRANDEURS_VEILLE, MODES_TEMPERATURE, temperaturesObservees, type JourneeTemperature, type ModeTemperature, type ReponseTemperature } from '@/lib/carte-meteo/obs-temperature';
import { TYPES_BILAN } from '@/lib/carte-meteo/bilans-temperature';
import { extremesDuMois, recordsDuJour, recordsDuMois } from '@/lib/carte-meteo/obs-bilans';
import { ecartsNormales } from '@/lib/carte-meteo/obs-ecart';
import { depuisDernierGel } from '@/lib/carte-meteo/dernier-gel-serveur';
import { heuresDeFroid } from '@/lib/carte-meteo/froid-serveur';
import { deuxMesures } from '@/lib/carte-meteo/croise-serveur';
import { jourPasse } from '@/lib/carte-meteo/jour-passe-serveur';
import { niveauNappes } from '@/lib/carte-meteo/nappes-serveur';
import { solaireFrance } from '@/lib/carte-meteo/solaire-france-serveur';
import { depuisDernierePluie } from '@/lib/carte-meteo/sans-pluie-serveur';
import { soleilWeekEnd } from '@/lib/carte-meteo/soleil-week-end-serveur';
import { verglasNuit } from '@/lib/carte-meteo/verglas-serveur';
import { variation24h } from '@/lib/carte-meteo/obs-variation';
import { DUREES_VARIATION } from '@/lib/carte-meteo/variation-24h';
import { MESURES_ECART } from '@/lib/carte-meteo/ecart-normale';
import { pluieTotale } from '@/lib/carte-meteo/pluie-periode';
import { pluieEtNormale } from '@/lib/carte-meteo/pluie-normale-sim';
import { humiditeDesSols } from '@/lib/carte-meteo/sols-sim';
import { estComptee, MESURES_JAMAIS } from '@/lib/carte-meteo/jamais-vu';
import { jamaisVu } from '@/lib/carte-meteo/jamais-vu-sim';
import { jourParis } from '@/lib/carte-meteo/obs-pictos';
import { veilleObservee } from '@/lib/carte-meteo/obs-veille';

export const dynamic = 'force-dynamic';

/** Réponse partagée entre visiteurs tant que les observations n'ont pas changé (une entrée par mode et par jour). */
/** Au plus une quarantaine de cartes en mémoire (dates choisies à la main). */
const caches = new Reserve<string, { cle: string; reponse: ReponseTemperature }>(40);

/** Cartes sur la grille de 8 km : un demi-mégaoctet de nombres, compressés ici (l'hébergement ne compresse que les pages).
 * Pas d'en-tête Content-Encoding : il se perd avec Next.js 15.5.31. La page décompresse elle-même (lire-json.ts). */
const compresser = promisify(gzip);
async function envoyerGrille(req: Request, reponse: ReponseTemperature) {
  const headers = { 'Cache-Control': 'public, max-age=900', 'Content-Type': 'application/json', Vary: 'Accept-Encoding' };
  const texte = JSON.stringify(reponse);
  if (!/\bgzip\b/.test(req.headers.get('accept-encoding') ?? '')) return new NextResponse(texte, { headers });
  return new NextResponse(new Uint8Array(await compresser(texte)), { headers: { ...headers, 'Content-Type': 'application/gzip' } });
}

/**
 * GET /api/carte-meteo/observations-temperature/?mode=direct|maxi|mini&jour=0|-1&journee=0-24|6-6 : température de chaque station Météo-France, du moment
 * (« direct ») ou la plus haute / la plus basse de la journée (aujourd'hui depuis 0 h, ou hier), pour l'affiche des températures observées.
 * ?mode=pluie|rafales|soleil : pluie, rafale maximale ou ensoleillement de la veille (6 h UTC → 6 h UTC), pour la même affiche ;
 * ?mode=maxi|mini&bilan=mois|record-mois|record-jour&periode=AAAA-MM|MM|MM-JJ : extrêmes du mois, ou records de climatologie du mois ou du jour.
 * ?mode=pluie&cumul=30j|mois|annee|AAAA-MM-JJ_AAAA-MM-JJ : pluie additionnée sur la période (13 mois au plus).
 * ?mode=pluie&normale=mois|30j|… : pluie de chaque maille SIM (8 km) et sa normale 1991-2020 aux mêmes dates, mêmes périodes que « cumul ».
 * ?sols=dernier|AAAA-MM-JJ : humidité des sols de chaque maille SIM ce jour-là, sa normale et sa place parmi toutes les années depuis 1959.
 * ?jamais=pluie|moy|maxi|mini|gel|chaud|eau&periode=auto|annee-auto|mois-entier|saison-gel|mois|30j|…|AAAA-MM-JJ_AAAA-MM-JJ : la période (un an au plus) comparée aux mêmes dates depuis 1959, maille par maille.
 * ?ecart=moy|maxi|mini&periode=hier|AAAA-MM : écart à la normale 1991-2020 de la dernière journée complète ou du mois.
 * ?variation=24h|48h|72h : température de la dernière heure pleine moins celle de la même heure un, deux ou trois jours plus tôt.
 * ?froid=auto|octobre|dernier|AAAA-MM-JJ_AAAA-MM-JJ : heures à moins de 7,2°C de chaque station, et celles des dix hivers d'avant aux mêmes dates.
 * ?nappes=auto|mois|an|AAAA-MM-JJ : niveau de l'eau sous terre dans chaque puits, sur une dizaine de jours, et sa place parmi les autres années.
 * ?solaire=janv|12m|3m|AAAA : énergie solaire reçue par chaque station équipée, son écart à la moyenne et ses records.
 * ?passe=auto|AAAA-MM-JJ&mesure=tx|tn|rr|sol : maximales, minimales, pluie ou soleil d'un jour passé (« auto » : il y a dix ans, jour pour jour).
 * ?croise=temps&periode=(comme « jamais ») : écarts de température et de pluie à la normale ; ?croise=sols&periode=3|7 : humidité des sols et pluie prévue.
 * ?depuis=gel : nombre de jours depuis la dernière minimale de 0°C ou moins ; ?depuis=pluie : depuis le dernier jour de 1 mm ou plus.
 * ?soleil=week-end|AAAA-MM-JJ : durée de soleil prévue le week-end qui vient (ou un seul de ses jours), d'après ARPEGE, sinon le CEP.
 * ?verglas=nuit|AAAA-MM-JJ : risque de verglas de la nuit qui vient (ou de celle qui commence ce jour-là), d'après les prévisions de Météo-France.
 * avec &jour=0, pluie ou rafales de la journée en cours, depuis minuit (heure de Paris) ; &heures=1 ou &heures=chaque : heure par heure.
 */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`observations-temperature:${ip}`, 90, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  if (!obsConfigured()) return NextResponse.json({ erreur: 'Observations non disponibles.' }, { status: 503 });

  const url = new URL(req.url);
  const demande = url.searchParams.get('mode');
  const grandeur = GRANDEURS_VEILLE.find((g) => g === demande);
  const mode: ModeTemperature = MODES_TEMPERATURE.find((m) => m === demande) ?? 'direct';
  const jour = mode !== 'direct' && url.searchParams.get('jour') === '-1' ? -1 : 0;
  // Pluie, rafales : la veille par défaut, la journée en cours sur demande.
  const jourGrandeur = url.searchParams.get('jour') === '0' ? 0 : -1;
  // Heure par heure, pour la vidéo de la pluie ou des rafales : depuis minuit, ou toute la journée de la veille ; la plus forte depuis
  // le début (`heures=1`) ou la valeur de chaque heure seule (`heures=chaque`).
  const demandeHeures = url.searchParams.get('heures');
  const parHeure = demandeHeures === '1' ? 'cumul' : demandeHeures === 'chaque' ? 'chaque' : false;
  // Maximales : journée de 0 h à 24 h (par défaut) ou de 6 h UTC à 6 h UTC (journée climatologique de Météo-France).
  const journee: JourneeTemperature = mode === 'maxi' && url.searchParams.get('journee') === '6-6' ? '6-6' : '0-24';

  const bilan = mode === 'direct' ? undefined : TYPES_BILAN.find((t) => t === url.searchParams.get('bilan'));
  const demandee = url.searchParams.get('periode') ?? '';
  const periode = /^[\d-]{2,7}$/.test(demandee) ? demandee : '';

  try {
    const rapport = grandeur === 'pluie' ? url.searchParams.get('normale') : null;
    if (rapport) return await envoyerGrille(req, await pluieEtNormale(rapport.slice(0, 21)));
    const sols = url.searchParams.get('sols');
    if (sols) return await envoyerGrille(req, await humiditeDesSols(sols.slice(0, 10)));
    const mesureDemandee = url.searchParams.get('jamais');
    const jamais = estComptee(mesureDemandee) || mesureDemandee === 'eau' ? mesureDemandee : MESURES_JAMAIS.find((m) => m.id === mesureDemandee)?.id;
    if (jamais) return await envoyerGrille(req, await jamaisVu(jamais, demandee.slice(0, 21) || 'auto'));
    const croise = url.searchParams.get('croise');
    if (croise) {
      const reponse = await deuxMesures(croise === 'sols' ? 'sols' : 'temps', demandee.slice(0, 21) || 'auto');
      return reponse ? await envoyerGrille(req, reponse) : NextResponse.json({ erreur: 'Prévisions momentanément indisponibles. Réessayez dans quelques minutes.' }, { status: 503 });
    }
    const froid = url.searchParams.get('froid');
    if (froid) return await envoyerGrille(req, await heuresDeFroid(froid.slice(0, 21)));
    const nappes = url.searchParams.get('nappes');
    if (nappes) return await envoyerGrille(req, await niveauNappes(nappes.slice(0, 10)));
    const solaire = url.searchParams.get('solaire');
    if (solaire) {
      const reponse = await solaireFrance(solaire.slice(0, 4));
      return reponse ? await envoyerGrille(req, reponse) : NextResponse.json({ erreur: 'Trop peu de stations ont mesuré le soleil sur cette période pour dessiner une carte. Choisissez-en une autre.' }, { status: 404 });
    }
    const passe = url.searchParams.get('passe');
    if (passe) {
      const reponse = await jourPasse(passe.slice(0, 10), url.searchParams.get('mesure'));
      return reponse ? await envoyerGrille(req, reponse) : NextResponse.json({ erreur: 'Trop peu de stations ont mesuré ce jour-là pour dessiner une carte. Choisissez une autre date.' }, { status: 404 });
    }
    const verglas = url.searchParams.get('verglas');
    if (verglas) {
      const reponse = await verglasNuit(verglas.slice(0, 10));
      return reponse ? await envoyerGrille(req, reponse) : NextResponse.json({ erreur: 'Prévisions de Météo-France momentanément indisponibles. Réessayez dans quelques minutes.' }, { status: 503 });
    }
    const soleil = url.searchParams.get('soleil');
    if (soleil) {
      const reponse = await soleilWeekEnd(soleil.slice(0, 10));
      return reponse ? await envoyerGrille(req, reponse) : NextResponse.json({ erreur: 'Prévisions momentanément indisponibles. Réessayez dans quelques minutes.' }, { status: 503 });
    }
    const snap = await getSnapshot();
    // Les relevés 6 minutes arrivent plus souvent que les relevés horaires : ils font changer la réponse du jour même.
    const cle = `${snap.updatedAt}|${dernierReleveSix()}`;
    const cumul = grandeur === 'pluie' ? url.searchParams.get('cumul') : null;
    if (cumul) return NextResponse.json(await pluieTotale(snap, cumul.slice(0, 21)), { headers: { 'Cache-Control': 'public, max-age=900' } });
    const mesure = MESURES_ECART.find((m) => m.id === url.searchParams.get('ecart'))?.id;
    if (mesure) {
      const nom = `ecart|${mesure}|${periode}`;
      const cleEcart = `${snap.updatedAt}|${jourParis(Date.now())}`;
      let garde = caches.get(nom);
      if (garde?.cle !== cleEcart) {
        const reponse = await ecartsNormales(snap, getSix(), await getRecords(), mesure, periode);
        if (!reponse) return NextResponse.json({ erreur: 'Écarts à la normale non disponibles pour cette période. Réessayez dans une minute, ou choisissez une autre période.' }, { status: 503 });
        garde = { cle: cleEcart, reponse };
        caches.set(nom, garde);
      }
      return NextResponse.json(garde.reponse, { headers: { 'Cache-Control': 'public, max-age=300' } });
    }
    if (bilan && mode !== 'direct') {
      const nom = `${bilan}|${mode}|${periode}`;
      const cleBilan = `${snap.updatedAt}|${jourParis(Date.now())}`;
      let garde = caches.get(nom);
      if (garde?.cle !== cleBilan) {
        const reponse = bilan === 'mois' ? await extremesDuMois(snap, getSix(), mode, periode) : bilan === 'record-mois' ? recordsDuMois(snap, await getRecords(), mode, periode) : await recordsDuJour(snap, mode, periode);
        if (!reponse) return NextResponse.json({ erreur: 'Données en cours de chargement. Réessayez dans une minute.' }, { status: 503 });
        garde = { cle: cleBilan, reponse };
        caches.set(nom, garde);
      }
      return NextResponse.json(garde.reponse, { headers: { 'Cache-Control': 'public, max-age=300' } });
    }
    const variation = DUREES_VARIATION.find((d) => url.searchParams.get('variation') === `${d}h`);
    const gel = url.searchParams.get('depuis') === 'gel';
    const sec = url.searchParams.get('depuis') === 'pluie';
    const nom = sec ? `sec|${jourParis(Date.now())}` : gel ? `gel|${jourParis(Date.now())}` : variation ? `variation|${variation}` : grandeur ? `${grandeur}|${jourGrandeur}|${parHeure}` : `${mode}|${jour}|${journee}`;
    let cache = caches.get(nom);
    if (cache?.cle !== cle) {
      const reponse = sec ? await depuisDernierePluie(snap) : gel ? await depuisDernierGel(snap, getSix()) : variation ? variation24h(snap, getSix(), variation) : grandeur ? veilleObservee(snap, getSix(), grandeur, jourGrandeur, parHeure) : temperaturesObservees(snap, getSix(), mode, jour, journee);
      if (!reponse) return NextResponse.json({ erreur: 'Observations momentanément indisponibles.' }, { status: 503 });
      cache = { cle, reponse };
      caches.set(nom, cache);
    }
    return NextResponse.json(cache.reponse, { headers: { 'Cache-Control': 'public, max-age=300' } });
  } catch (erreur) {
    console.error('Observations des températures', erreur);
    return NextResponse.json({ erreur: 'Observations momentanément indisponibles.' }, { status: 503 });
  }
}
