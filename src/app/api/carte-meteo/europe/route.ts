import { gunzipSync } from 'node:zlib';
import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { VILLES_EUROPE, VILLES_FRANCE, type GrilleEurope } from '@/lib/carte-meteo/isobares';
import { calculerFronts } from '@/lib/carte-meteo/fronts';

export const dynamic = 'force-dynamic';

/**
 * Pression au niveau de la mer sur l'Europe (carte des isobares des cartes infos), et pour le style « pluie et
 * températures » (?complet=1) la pluie de la période et la température à 2 m des grandes villes.
 *   - CEP : grilles « CEV1 » (sondes) des cartes Europe du pipeline CEP (ECMWF IFS 0,25°, Mercator -45° à 41°, 28° à 61° N,
 *     toutes les 3 h puis 6 h jusqu'à +240 h), dépôt meteofrance66/ECMWF, branche data (index : maps-europe/index.json) ;
 *   - GFS : mêmes grilles, même cadre et même format, produites par scripts/update_gfs_europe.py du dépôt meteofrance66/GFS
 *     (GFS 0,25°, toutes les 3 h jusqu'à +120 h puis 6 h jusqu'à +360 h), branche data-europe.
 *   - ARPEGE : mêmes grilles (pression, température, pluie ; ni fronts ni jet stream), cadre identique, produites par
 *     scripts/update_arpege_europe.py du dépôt meteofrance66/ARPEGE-0.25, branche data-europe (ARPEGE 0,25°, toutes les 3 h jusqu'à +102 h).
 *   GET /api/carte-meteo/europe/?modele=cep|gfs|arpege|aifs|iconeu|icon|ukmo                  → passage et échéances disponibles
 *   GET /api/carte-meteo/europe/?modele=cep|gfs&h=24[&complet=1][&fronts=1][&jet=1] → grilles (× 10, régulières en latitude et longitude) ;
 *   ?jet=1 : vent à 300 hPa (jet stream, km/h), et pour le GFS ses composantes (flèches de direction).
 *   ?air=1 : température (°C) et géopotentiel (m) à 850 hPa, grille de 0,5° (flux d'air froid du bulletin « Neige possible »).
 *   ?tempete=1 (CEP) : pression, pluie, neige et vent moyen sur l'Europe de l'Ouest (25° O à 25° E, 36° à 61° N), grille de 0,5°
 *   (animation « Pluie, neige, isobares et vent » : environ 100 ko par échéance).
 */
type Modele = 'cep' | 'gfs' | 'arpege' | 'aifs' | 'iconeu' | 'icon' | 'ukmo';
const SOURCES: Record<Modele, string> = {
  cep: 'https://raw.githubusercontent.com/meteofrance66/ECMWF/data',
  // Variable d'environnement : essais sur une copie locale des grilles.
  // ARPEGE 0,25° de Météo-France : grilles de scripts/update_arpege_europe.py (dépôt ARPEGE-0.25), pression réduite au niveau de la mer du paquet SP1, toutes les 3 h jusqu'à +102 h.
  arpege: 'https://raw.githubusercontent.com/meteofrance66/ARPEGE-0.25/data-europe',
  // AIFS (ECMWF, IA) : update_aifs_europe.py du dépôt aifs, toutes les 6 h jusqu'à +360 h. ICON-EU (DWD) : update_icon_eu_europe.py, toutes les 3 h jusqu'à +120 h, domaine -23,5° à 62,5° E.
  aifs: 'https://raw.githubusercontent.com/meteofrance66/aifs/data-europe',
  iconeu: 'https://raw.githubusercontent.com/meteofrance66/ICON-EU-7-km/data-europe',
  // ICON global (DWD, jusqu'à +180 h) et UKMO (Met Office, jusqu'à +168 h) : scripts update_icon_global_europe.py et update_ukmo_europe.py du dépôt ICON-EU-7-km.
  icon: 'https://raw.githubusercontent.com/meteofrance66/ICON-EU-7-km/data-europe-icon-global',
  ukmo: 'https://raw.githubusercontent.com/meteofrance66/ICON-EU-7-km/data-europe-ukmo',
  gfs: (process.env.CARTE_EUROPE_GFS_SOURCE || 'https://raw.githubusercontent.com/meteofrance66/GFS/data-europe').replace(/\/$/, ''),
};
const INDEX_TTL_MS = 10 * 60_000;

interface Echeance {
  h: number;
  valide: string;
  /** Fichier de l'échéance dans la source : grille de pression (CEV1). */
  fichier: string;
  /** Grilles de pluie (depuis l'échéance précédente) et de température. */
  pluie?: string;
  temperature?: string;
  /** Température, humidité et géopotentiel à 850 hPa (fronts). */
  t850?: string;
  hr850?: string;
  z850?: string;
  /** Durée (h) de la période de pluie qui se termine à l'échéance. */
  periode?: number;
  /** Vent à 300 hPa (jet stream, km/h) et ses composantes vers l'est et vers le nord (GFS seulement). */
  jet?: string;
  jetU?: string;
  jetV?: string;
  /** Neige (CEP : même unité que la pluie, sur l'heure) et vent moyen à 10 m (km/h). */
  neige?: string;
  vent?: string;
}
interface Index {
  run: string;
  genere: string;
  echeances: Echeance[];
  bornes?: { south: number; west: number; north: number; east: number };
}

/** Index du passage de chaque modèle, relu toutes les 10 minutes. */
const indexCourants = new Map<Modele, { lu: number; donnees: Index }>();
/** Grilles déjà extraites (clé : passage, échéance, style), les plus anciennes retirées au-delà de 40. */
const grilles = new Map<string, GrilleEurope>();

async function lire(url: string): Promise<Response> {
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(25_000) });
  if (!r.ok) throw new Error(`Carte Europe : ${r.status} sur ${url}`);
  return r;
}

async function indexModele(modele: Modele): Promise<Index> {
  const courant = indexCourants.get(modele);
  if (courant && Date.now() - courant.lu < INDEX_TTL_MS) return courant.donnees;
  const j = (await (await lire(`${SOURCES[modele]}/maps-europe/index.json`)).json()) as {
    run_time: string;
    generated_at: string;
    bounds: Index['bornes'];
    steps: { lead_hour: number; valid_time: string; probes?: Record<string, string> }[];
  };
  const etapes = j.steps.filter((s) => s.probes?.pression);
  const donnees: Index = {
    run: j.run_time,
    genere: j.generated_at,
    bornes: j.bounds,
    echeances: etapes.map((s, k) => ({
      h: s.lead_hour,
      valide: s.valid_time,
      fichier: s.probes!.pression,
      pluie: s.probes!.pluie_1h,
      temperature: s.probes!.temperature,
      t850: s.probes!.temperature_850,
      hr850: s.probes!.humidite_850,
      z850: s.probes!.geopotentiel_850,
      jet: s.probes!.jet_stream,
      jetU: s.probes!.vent_300_u,
      jetV: s.probes!.vent_300_v,
      neige: s.probes!.neige,
      vent: s.probes!.vent,
      periode: k > 0 ? s.lead_hour - etapes[k - 1].lead_hour : undefined,
    })),
  };
  indexCourants.set(modele, { lu: Date.now(), donnees });
  return donnees;
}

const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const cheminSur = (f?: string) => f != null && /^[\w./-]+$/.test(f) && !f.includes('..');

/**
 * Grille CEP « CEV1 » (gzip) : en-tête <4sHHff (« CEV1 », largeur, hauteur, minimum, maximum), puis largeur × hauteur entiers
 * 16 bits (ligne 0 au nord, Mercator), 65535 = hors domaine. Renvoie la valeur interpolée en un point (lon, lat).
 */
function lecteurCep(brut: Buffer, bornes: NonNullable<Index['bornes']>) {
  // Fichier .gz servi tel quel (ou déjà décompressé si le serveur l'a envoyé avec Content-Encoding : gzip).
  const b = brut[0] === 0x1f && brut[1] === 0x8b ? gunzipSync(brut) : brut;
  if (b.toString('latin1', 0, 4) !== 'CEV1') throw new Error('Grille CEP inattendue');
  const w = b.readUInt16LE(4);
  const h = b.readUInt16LE(6);
  const min = b.readFloatLE(8);
  const max = b.readFloatLE(12);
  const brute = (r: number, c: number) => {
    const q = b.readUInt16LE(16 + 2 * (r * w + c));
    return q === 65535 ? null : min + (q / 65534) * (max - min);
  };
  const yN = merc(bornes.north);
  const yS = merc(bornes.south);
  return (lon: number, lat: number): number | null => {
    const fr = ((yN - merc(lat)) / (yN - yS)) * (h - 1);
    const fc = ((lon - bornes.west) / (bornes.east - bornes.west)) * (w - 1);
    if (fr < 0 || fc < 0 || fr > h - 1 || fc > w - 1) return null;
    const r0 = Math.min(h - 2, Math.floor(fr));
    const c0 = Math.min(w - 2, Math.floor(fc));
    const dr = fr - r0;
    const dc = fc - c0;
    const q = [brute(r0, c0), brute(r0, c0 + 1), brute(r0 + 1, c0), brute(r0 + 1, c0 + 1)];
    if (q.some((x) => x == null)) return null;
    const [a, bb, c, d] = q as number[];
    return (a * (1 - dc) + bb * dc) * (1 - dr) + (c * (1 - dc) + d * dc) * dr;
  };
}

/** Champ échantillonné sur la grille régulière de la réponse (× 10, entiers). */
function echantillonner(lecteur: (lon: number, lat: number) => number | null, lat0: number, lon0: number, pas: number, nLat: number, nLon: number) {
  const sortie: (number | null)[] = [];
  for (let i = 0; i < nLat; i++)
    for (let j = 0; j < nLon; j++) {
      const v = lecteur(lon0 + j * pas, lat0 + i * pas);
      sortie.push(v == null ? null : Math.round(v * 10));
    }
  return sortie;
}

const temperaturesVilles = (lecteur: (lon: number, lat: number) => number | null, france: boolean) =>
  (france ? VILLES_FRANCE : VILLES_EUROPE).flatMap(([nom, lat, lon]) => {
    const t = lecteur(lon, lat);
    return t == null ? [] : [{ nom, lat, lon, t: Math.round(t) }];
  });

async function grilleModele(modele: Modele, idx: Index, e: Echeance, complet: boolean, avecFronts: boolean, avecJet: boolean, france = false, avecAir = false): Promise<GrilleEurope> {
  const bornes = idx.bornes!;
  const charger = async (f: string) => lecteurCep(Buffer.from(await (await lire(`${SOURCES[modele]}/${f}`)).arrayBuffer()), bornes);
  const pas = 0.25;
  const nLat = Math.round((bornes.north - bornes.south) / pas) + 1;
  const nLon = Math.round((bornes.east - bornes.west) / pas) + 1;
  const frontsPossibles = avecFronts && cheminSur(e.t850) && cheminSur(e.hr850) && cheminSur(e.z850);
  const airPossible = avecAir && cheminSur(e.t850) && cheminSur(e.z850);
  const jetPossible = avecJet && cheminSur(e.jet);
  const flechesJet = jetPossible && cheminSur(e.jetU) && cheminSur(e.jetV);
  const [pression, pluie, temperature, t850, hr850, z850, jet, jetU, jetV] = await Promise.all([
    charger(e.fichier),
    complet && cheminSur(e.pluie) ? charger(e.pluie!) : null,
    complet && cheminSur(e.temperature) ? charger(e.temperature!) : null,
    frontsPossibles || airPossible ? charger(e.t850!) : null,
    frontsPossibles ? charger(e.hr850!) : null,
    frontsPossibles || airPossible ? charger(e.z850!) : null,
    jetPossible ? charger(e.jet!) : null,
    flechesJet ? charger(e.jetU!) : null,
    flechesJet ? charger(e.jetV!) : null,
  ]);
  // Jet stream : grille deux fois moins fine (0,5°), suffisante pour un champ aussi lisse et deux fois plus légère.
  const pasJet = 0.5;
  const nLatJet = Math.round((bornes.north - bornes.south) / pasJet) + 1;
  const nLonJet = Math.round((bornes.east - bornes.west) / pasJet) + 1;
  const fronts = t850 && hr850 && z850 ? calculerFronts(t850, hr850, z850, { sud: bornes.south, ouest: bornes.west, nord: bornes.north, est: bornes.east }, {}, pression) : undefined;
  return {
    run: idx.run,
    valide: e.valide,
    h: e.h,
    lat0: bornes.south,
    lon0: bornes.west,
    pas,
    nLat,
    nLon,
    p: echantillonner(pression, bornes.south, bornes.west, pas, nLat, nLon),
    ...(fronts ? { fronts } : {}),
    ...(airPossible && t850 && z850 ? { air: { pas: pasJet, nLat: nLatJet, nLon: nLonJet, t: echantillonner(t850, bornes.south, bornes.west, pasJet, nLatJet, nLonJet), z: echantillonner(z850, bornes.south, bornes.west, pasJet, nLatJet, nLonJet) } } : {}),
    ...(jet
      ? {
          jet: {
            pas: pasJet,
            nLat: nLatJet,
            nLon: nLonJet,
            v: echantillonner(jet, bornes.south, bornes.west, pasJet, nLatJet, nLonJet),
            ...(jetU && jetV ? { u: echantillonner(jetU, bornes.south, bornes.west, pasJet, nLatJet, nLonJet), w: echantillonner(jetV, bornes.south, bornes.west, pasJet, nLatJet, nLonJet) } : {}),
          },
        }
      : {}),
    ...(complet
      ? {
          pluie: pluie ? echantillonner(pluie, bornes.south, bornes.west, pas, nLat, nLon) : undefined,
          periodePluie: e.periode,
          villes: temperature ? temperaturesVilles(temperature, france) : [],
          t: temperature ? echantillonner(temperature, bornes.south, bornes.west, pas, nLat, nLon) : undefined,
        }
      : {}),
  };
}

/** Animation « tempête » : quatre champs sur l'Europe de l'Ouest, au pas de 0,5° (léger, assez fin pour un champ animé). */
async function grilleTempete(modele: Modele, idx: Index, e: Echeance): Promise<GrilleEurope> {
  const bornes = idx.bornes!;
  const charger = async (f?: string) => (cheminSur(f) ? lecteurCep(Buffer.from(await (await lire(`${SOURCES[modele]}/${f}`)).arrayBuffer()), bornes) : null);
  const [lat0, lon0, pas] = [36, -25, 0.5];
  const [nLat, nLon] = [Math.round((61 - lat0) / pas) + 1, Math.round((25 - lon0) / pas) + 1];
  const [pression, pluie, neige, vent] = await Promise.all([charger(e.fichier), charger(e.pluie), charger(e.neige), charger(e.vent)]);
  if (!pression) throw new Error('Pression absente');
  const champ = (l: ((lon: number, lat: number) => number | null) | null) => (l ? echantillonner(l, lat0, lon0, pas, nLat, nLon) : undefined);
  return { run: idx.run, valide: e.valide, h: e.h, lat0, lon0, pas, nLat, nLon, p: champ(pression)!, pluie: champ(pluie), neige: champ(neige), vent: champ(vent) };
}

export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`carte-europe:${ip}`, 240, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const url = new URL(req.url);
  const demande = url.searchParams.get('modele');
  const modele: Modele = demande === 'gfs' || demande === 'arpege' || demande === 'aifs' || demande === 'iconeu' || demande === 'icon' || demande === 'ukmo' ? demande : 'cep';
  const complet = url.searchParams.get('complet') === '1';
  // Fronts : champs à 850 hPa (CEP et GFS).
  const avecFronts = url.searchParams.get('fronts') === '1';
  const avecJet = url.searchParams.get('jet') === '1';
  const avecAir = url.searchParams.get('air') === '1';
  const tempete = url.searchParams.get('tempete') === '1';
  // Page « France isobares » : mêmes grilles, températures des villes françaises.
  const france = url.searchParams.get('zone') === 'france';
  try {
    const idx = await indexModele(modele);
    const h = url.searchParams.get('h');
    if (h == null) {
      return NextResponse.json(
        { modele, run: idx.run, genere: idx.genere, echeances: idx.echeances.map(({ h, valide, jet }) => ({ h, valide, jet: cheminSur(jet) })) },
        { headers: { 'Cache-Control': 'public, max-age=300' } }
      );
    }
    const e = idx.echeances.find((x) => String(x.h) === h);
    if (!e || !cheminSur(e.fichier)) return NextResponse.json({ erreur: 'Échéance inconnue.' }, { status: 404 });

    const cle = `${modele}|${idx.run}|${idx.genere}|${e.h}|${complet ? 'complet' : 'pression'}|${avecFronts ? 'fronts' : ''}|${avecJet ? 'jet' : ''}|${france ? 'france' : ''}|${avecAir ? 'air' : ''}|${tempete ? 'tempete' : ''}`;
    let grille = grilles.get(cle);
    if (!grille) {
      grille = tempete ? await grilleTempete(modele, idx, e) : await grilleModele(modele, idx, e, complet, avecFronts, avecJet, france, avecAir);
      grilles.set(cle, grille);
      if (grilles.size > 40) grilles.delete(grilles.keys().next().value!);
    }
    return NextResponse.json(grille, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Carte Europe', modele, erreur);
    return NextResponse.json({ erreur: 'Données du modèle momentanément indisponibles.' }, { status: 503 });
  }
}
