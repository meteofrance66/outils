/**
 * Indice ATMO (qualité de l'air) d'Atmo France, agrégateur des AASQA : https://admindata.atmo-france.org/api/doc/v2
 * Données ouvertes (licence ODbL), mention obligatoire « Source : Atmo France / AASQA ».
 * Accès par compte (ATMO_FRANCE_USER, ATMO_FRANCE_PASSWORD dans le .env du serveur) : jeton JWT valable 24 h.
 *
 * Chaque AASQA publie vers 11 h l'indice du jour (J0) et du lendemain (J+1), par commune ou par intercommunalité (EPCI) ;
 * l'indice de la veille (J-1) reste lisible avec la date d'hier.
 * Un indice d'EPCI est reporté sur toutes ses communes (table communes → EPCI de geo.api.gouv.fr) ; celui d'une commune prime.
 */
import type { Indices, JourAtmo, ReponseAtmo } from './atmo-commun';

const BASE = 'https://admindata.atmo-france.org';
const URL_EPCI = 'https://geo.api.gouv.fr/communes?fields=code,codeEpci&format=json';
/** Les indices changent une à deux fois par jour : on relit au plus toutes les 30 min. */
const VALIDITE_MS = 30 * 60_000;
const VALIDITE_JETON_MS = 23 * 3_600_000;

export class ErreurAtmo extends Error {
  constructor(
    message: string,
    /** non_configure : identifiants absents du .env ; refuse : identifiants refusés ; indisponible : service injoignable. */
    readonly motif: 'non_configure' | 'refuse' | 'indisponible',
  ) {
    super(message);
  }
}

interface ProprietesAtmo {
  code_zone?: string | number;
  type_zone?: string;
  lib_zone?: string;
  code_qual?: number;
  code_no2?: number;
  code_so2?: number;
  code_o3?: number;
  code_pm10?: number;
  code_pm25?: number;
  date_ech?: string;
  date_dif?: string;
  date_maj?: string;
  source?: string;
}

const etat = ((globalThis as { __atmoFrance?: unknown }).__atmoFrance ??= {
  jeton: null as { valeur: string; t: number } | null,
  epci: null as Promise<Map<string, string[]>> | null,
  reponse: null as { t: number; valeur: ReponseAtmo } | null,
  enCours: null as Promise<ReponseAtmo> | null,
}) as {
  jeton: { valeur: string; t: number } | null;
  epci: Promise<Map<string, string[]>> | null;
  reponse: { t: number; valeur: ReponseAtmo } | null;
  enCours: Promise<ReponseAtmo> | null;
};

async function jeton(renouveler = false): Promise<string> {
  if (!renouveler && etat.jeton && Date.now() - etat.jeton.t < VALIDITE_JETON_MS) return etat.jeton.valeur;
  const username = process.env.ATMO_FRANCE_USER;
  const password = process.env.ATMO_FRANCE_PASSWORD;
  if (!username || !password) throw new ErreurAtmo('Identifiants Atmo France absents du .env du serveur (ATMO_FRANCE_USER, ATMO_FRANCE_PASSWORD).', 'non_configure');
  let r: Response;
  try {
    r = await fetch(`${BASE}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }), cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    throw new ErreurAtmo(`Atmo France injoignable : ${(e as Error).message}`, 'indisponible');
  }
  if (r.status === 401) throw new ErreurAtmo('Identifiants Atmo France refusés.', 'refuse');
  const j = (await r.json().catch(() => ({}))) as { token?: string };
  if (!r.ok || !j.token) throw new ErreurAtmo(`Connexion à Atmo France : HTTP ${r.status}`, 'indisponible');
  etat.jeton = { valeur: j.token, t: Date.now() };
  return j.token;
}

/** Communes de chaque EPCI (code SIREN → codes INSEE). */
function communesParEpci(): Promise<Map<string, string[]>> {
  etat.epci ??= fetch(URL_EPCI, { signal: AbortSignal.timeout(60_000) })
    .then((r) => {
      if (!r.ok) throw new Error(`geo.api.gouv.fr : HTTP ${r.status}`);
      return r.json() as Promise<{ code: string; codeEpci?: string }[]>;
    })
    .then((liste) => {
      const m = new Map<string, string[]>();
      for (const c of liste) if (c.codeEpci) (m.get(c.codeEpci) ?? m.set(c.codeEpci, []).get(c.codeEpci)!).push(c.code);
      return m;
    })
    .catch((e) => {
      etat.epci = null;
      throw e;
    });
  return etat.epci;
}

async function lireIndices(date: string): Promise<ProprietesAtmo[]> {
  const url = `${BASE}/api/v2/data/indices/atmo?format=geojson&date=${date}`;
  for (const renouveler of [false, true]) {
    let r: Response;
    try {
      r = await fetch(url, { headers: { Authorization: `Bearer ${await jeton(renouveler)}` }, cache: 'no-store', signal: AbortSignal.timeout(90_000) });
    } catch (e) {
      if (e instanceof ErreurAtmo) throw e;
      throw new ErreurAtmo(`Atmo France injoignable : ${(e as Error).message}`, 'indisponible');
    }
    // Jeton expiré ou révoqué : on se reconnecte une fois.
    if (r.status === 401 && !renouveler) continue;
    if (r.status === 401 || r.status === 403) throw new ErreurAtmo(`Accès aux indices ATMO refusé (HTTP ${r.status}) : le compte doit être autorisé pour l'API.`, 'refuse');
    if (!r.ok) throw new ErreurAtmo(`Indices ATMO : HTTP ${r.status}`, 'indisponible');
    const j = (await r.json()) as { features?: { properties?: ProprietesAtmo }[] };
    return (j.features ?? []).map((f) => f.properties ?? {});
  }
  return [];
}

const jourIso = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const decaler = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const entier = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0);

/**
 * Regroupe les indices par jour d'échéance (de la veille à J+1) et par commune. Pour une même zone et un même jour, la diffusion la plus récente l'emporte ;
 * pour une commune, son propre indice l'emporte sur celui de son EPCI.
 */
export function regrouper(proprietes: ProprietesAtmo[], epci: Map<string, string[]>, aujourdhui: string): JourAtmo[] {
  type Retenu = { p: ProprietesAtmo; dif: string };
  const parJour = new Map<string, { communes: Map<string, Retenu>; epci: Map<string, Retenu> }>();
  const veille = decaler(aujourdhui, -1);
  for (const p of proprietes) {
    const ech = String(p.date_ech ?? '').slice(0, 10);
    const code = String(p.code_zone ?? '').trim();
    if (!ech || !code || ech < veille) continue;
    const dif = String(p.date_maj ?? p.date_dif ?? '');
    const jour = parJour.get(ech) ?? parJour.set(ech, { communes: new Map(), epci: new Map() }).get(ech)!;
    const table = /commune/i.test(p.type_zone ?? '') || /^(\d{5}|2[AB]\d{3})$/.test(code) ? jour.communes : jour.epci;
    const deja = table.get(code);
    if (!deja || dif > deja.dif) table.set(code, { p, dif });
  }
  return [...parJour.keys()].sort().map((date) => {
    const { communes, epci: parEpci } = parJour.get(date)!;
    const zones: string[] = [];
    const indexZone = new Map<string, number>();
    const zoneDe = (p: ProprietesAtmo) => {
      const nom = String(p.lib_zone ?? '').trim();
      let i = indexZone.get(nom);
      if (i == null) {
        i = zones.push(nom) - 1;
        indexZone.set(nom, i);
      }
      return i;
    };
    const vers = (p: ProprietesAtmo): Indices => [entier(p.code_qual), entier(p.code_no2), entier(p.code_so2), entier(p.code_o3), entier(p.code_pm10), entier(p.code_pm25), zoneDe(p)];
    const c: Record<string, Indices> = {};
    for (const [code, { p }] of parEpci) for (const commune of epci.get(code) ?? []) c[commune] = vers(p);
    for (const [code, { p }] of communes) c[code] = vers(p);
    const sources = [...new Set([...communes.values(), ...parEpci.values()].map((x) => x.p.source).filter((s): s is string => !!s))].sort();
    const maj = [...communes.values(), ...parEpci.values()].reduce((m, x) => (x.dif > m ? x.dif : m), '');
    return { date, maj, sources, zones, communes: c };
  });
}

async function construire(): Promise<ReponseAtmo> {
  const aujourdhui = jourIso(new Date());
  // La date demandée peut être celle de diffusion ou d'échéance selon les AASQA : hier, aujourd'hui et demain couvrent J-1, J0 et J+1.
  const [lots, epci] = await Promise.all([
    Promise.allSettled([-1, 0, 1].map((n) => lireIndices(decaler(aujourdhui, n)))),
    communesParEpci().catch(() => new Map<string, string[]>()),
  ]);
  const refus = lots.find((l): l is PromiseRejectedResult => l.status === 'rejected' && l.reason instanceof ErreurAtmo && l.reason.motif !== 'indisponible');
  if (refus) throw refus.reason;
  const proprietes = lots.flatMap((l) => (l.status === 'fulfilled' ? l.value : []));
  if (!proprietes.length) {
    const echec = lots.find((l): l is PromiseRejectedResult => l.status === 'rejected');
    throw echec?.reason instanceof ErreurAtmo ? echec.reason : new ErreurAtmo('Aucun indice ATMO publié pour le moment.', 'indisponible');
  }
  return { genere: new Date().toISOString(), aujourdhui, jours: regrouper(proprietes, epci, aujourdhui).filter((j) => Object.keys(j.communes).length > 0) };
}

/** Indices ATMO de J-1, J0 et J+1 par commune, gardés 30 min en mémoire (le dernier bon résultat est resservi si Atmo France est injoignable). */
export async function indicesAtmo(): Promise<ReponseAtmo> {
  const connu = etat.reponse;
  if (connu && Date.now() - connu.t < VALIDITE_MS && connu.valeur.aujourdhui === jourIso(new Date())) return connu.valeur;
  etat.enCours ??= construire()
    .then((valeur) => {
      etat.reponse = { t: Date.now(), valeur };
      return valeur;
    })
    .catch((e) => {
      if (connu && !(e instanceof ErreurAtmo && e.motif !== 'indisponible')) return connu.valeur;
      throw e;
    })
    .finally(() => {
      etat.enCours = null;
    });
  return etat.enCours;
}
