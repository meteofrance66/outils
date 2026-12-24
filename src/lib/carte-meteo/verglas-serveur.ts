import 'server-only';
import { lecteurPrevisions, type BasePrevisions, type FichierCommunes } from './base-previsions';
import { instantParis, jourParis } from './obs-pictos';
import type { ReleveTemperature, ReponseTemperature } from './obs-temperature';
import { ajouterJours } from './pluie-totale';
import { HEURES_NUIT, heuresVerglas, niveauxVerglas, plageVerglas, type HeurePrevue, type NuitVerglas, type VerglasPresse } from './verglas';

/**
 * Verglas heure par heure : prévisions d'AROME 0,01° (deux jours) puis d'ARPEGE 0,1° (quatre jours) pour chaque commune, dans les paquets
 * départementaux de sources.ts. On garde une commune (la plus peuplée) par carré d'environ 10 km.
 */
const H = 3_600_000;
const VERSION = 2;
/** Un passage plus vieux ne décrit plus la nuit à venir. */
const PASSAGE_MAX = 36 * H;
const NUITS_MAX = 3;
type Modele = 'arome' | 'arpege';
const LIBELLES: Record<Modele, string> = { arome: 'AROME 0,01°', arpege: 'ARPEGE 0,1°' };

export interface PointVerglas {
  id: string;
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number;
  hab: number;
  /** Par soir : un chiffre par heure de 18 h à 12 h (« - » : prévision absente). */
  nuits: Record<string, string>;
}

/** Soirs dont la nuit (18 h à midi) est couverte jusqu'au bout. */
export function soirsCouverts(premiere: number, derniere: number): string[] {
  const soirs: string[] = [];
  for (let d = ajouterJours(jourParis(premiere), -1); instantParis(ajouterJours(d, 1), 12) <= derniere; d = ajouterJours(d, 1)) if (instantParis(ajouterJours(d, 1), 12) > premiere) soirs.push(d);
  return soirs;
}

/** Une commune par carré d'environ 10 km, avec ses niveaux de verglas. */
export function pointsDepartement(f: FichierCommunes, dep: string): { points: PointVerglas[]; jours: string[] } {
  const col = (n: string) => f.columns.values.indexOf(n);
  const [iT, iTd, iH, iP, iS, iB, iM, iHaut, iC, iV, iVis] = ['temperature_c', 'dewpoint_c', 'humidity_pct', 'precipitation_mm', 'snowfall_mm', 'cloud_low_pct', 'cloud_mid_pct', 'cloud_high_pct', 'cloud_cover_pct', 'wind_speed_kmh', 'visibility_km'].map(col);
  if (iT < 0 || iP < 0) throw new Error(`verglas : colonnes absentes (${dep})`);
  const instants = f.forecast.map(([t]) => Date.parse(t));
  const soirs = soirsCouverts(instants[0], instants[instants.length - 1]);
  const carres = new Map<string, { c: FichierCommunes['communes'][number]; alt: number }>();
  for (const c of f.communes) {
    const alt = f.points?.[c[6]]?.[3] ?? 0;
    const cle = `${Math.floor(c[4] / 0.09)}|${Math.floor(c[5] / 0.125)}`;
    const deja = carres.get(cle);
    // En plaine et en vallée d'abord : la carte écarte les points au-dessus de 1000 m.
    if (!deja || Number(alt <= 1000) - Number(deja.alt <= 1000) > 0 || (alt <= 1000 === deja.alt <= 1000 && c[3] > deja.c[3])) carres.set(cle, { c, alt });
  }
  const lire = (v: (number | null)[] | undefined, i: number) => (i >= 0 && typeof v?.[i] === 'number' ? (v[i] as number) : null);
  const points = [...carres.values()].map(({ c, alt }): PointVerglas => {
    const heures = f.forecast.map(([, valeurs], k): HeurePrevue => {
      const v = valeurs[c[6]];
      const [bas, moyens] = [lire(v, iB), lire(v, iM)];
      return {
        t: instants[k], temp: lire(v, iT), rosee: lire(v, iTd), humidite: lire(v, iH), pluie: lire(v, iP), neige: lire(v, iS),
        nuagesBas: bas == null && moyens == null ? lire(v, iC) : Math.max(bas ?? 0, moyens ?? 0), nuagesHauts: lire(v, iHaut), vent: lire(v, iV), visibilite: lire(v, iVis),
      };
    });
    const niveaux = new Map(niveauxVerglas(heures, c[4], c[5]).map((n, k) => [instants[k], n]));
    const nuits = Object.fromEntries(soirs.map((s) => {
      const t0 = instantParis(s, 18);
      // L'heure de 18 h à 19 h est décrite par l'échéance de 19 h (pluie de l'heure écoulée).
      return [s, Array.from({ length: HEURES_NUIT }, (_, i) => niveaux.get(t0 + (i + 1) * H) ?? -1).map((n) => (n < 0 ? '-' : n)).join('')];
    }));
    return { id: `c${c[0]}`, nom: c[1], dep, lat: Math.round(c[4] * 1000) / 1000, lon: Math.round(c[5] * 1000) / 1000, alt, hab: c[3], nuits };
  });
  return { points, jours: soirs };
}

const lecteur = lecteurPrevisions<PointVerglas, Modele>({ nom: 'verglas', version: VERSION, ageMax: PASSAGE_MAX, resumer: pointsDepartement });

/** Première nuit proposée : celle qui finit ce matin jusqu'à 10 h, ensuite celle qui vient. */
export function soirParDefaut(maintenant: number): string {
  const jour = jourParis(maintenant);
  return maintenant < instantParis(jour, 10) ? ajouterJours(jour, -1) : jour;
}

export function reponseVerglas(prets: { modele: Modele; base: Pick<BasePrevisions<PointVerglas>, 'passage' | 'jours' | 'points'> }[], demande: string, maintenant: number): ReponseTemperature | null {
  const premier = soirParDefaut(maintenant);
  const nuits = [...new Set(prets.flatMap((p) => p.base.jours))].filter((s) => s >= premier).sort().slice(0, NUITS_MAX);
  const soir = nuits.includes(demande) ? demande : nuits[0];
  // AROME d'abord (1,3 km), ARPEGE pour les nuits qu'il ne couvre pas.
  const choix = prets.find((p) => p.base.jours.includes(soir));
  if (!soir || !choix) return null;
  const t0 = instantParis(soir, 18);
  const passe = Math.max(0, Math.min(HEURES_NUIT - 1, Math.floor((maintenant - t0) / H)));
  const passage = choix.base.passage.split('|')[0];
  const nuit: NuitVerglas = { soir, de: (18 + passe) % 24, modele: LIBELLES[choix.modele], passage, nuits };
  const lus = choix.base.points.flatMap((p) => {
    const niveaux = [...(p.nuits[soir] ?? '')].map((c) => (c === '-' ? -1 : Number(c)));
    if (niveaux.slice(passe).filter((n) => n >= 0).length < (HEURES_NUIT - passe) * 0.8) return [];
    return [{ p, plage: plageVerglas(niveaux, passe) }];
  });
  if (lus.length < 200) return null;
  lus.sort((a, b) => b.plage.niveau - a.plage.niveau || b.plage.fin - b.plage.debut - (a.plage.fin - a.plage.debut) || b.p.hab - a.p.hab);
  const stations: ReleveTemperature[] = lus.map(({ p, plage }) => ({ id: p.id, nom: p.nom, dep: p.dep, lat: p.lat, lon: p.lon, alt: p.alt, v: plage.niveau, h: null, exacte: false, moment: heuresVerglas(plage) }));
  return {
    majA: passage, mode: 'maxi', jour: soir, debut: new Date(t0 + passe * H).toISOString(), jusqua: new Date(instantParis(ajouterJours(soir, 1), 12)).toISOString(), complete: true,
    verglas: nuit, stations, ecartees: [],
  };
}

/** Réponse de l'affiche « Verglas : les heures à risque » ; `demande` : jour du soir voulu, vide pour la nuit à venir. */
export async function verglasNuit(demande = '', attendre = true): Promise<ReponseTemperature | null> {
  const [arome, arpege] = await Promise.all((['arome', 'arpege'] as const).map((m) => lecteur.lire(m, attendre).catch((e: Error) => (console.error('Verglas', m, e.message), null))));
  return reponseVerglas([...(arome ? [{ modele: 'arome' as const, base: arome }] : []), ...(arpege ? [{ modele: 'arpege' as const, base: arpege }] : [])], demande, Date.now());
}

/** Studio Presse : ce qui est prêt seulement, la page n'attend pas la lecture des prévisions. */
export async function verglasPresse(): Promise<VerglasPresse | undefined> {
  const r = await verglasNuit('', false);
  return r?.verglas && { nuit: r.verglas, points: r.stations.filter((s) => s.v >= 2).map(({ nom, dep, lat, lon, alt, v, moment }) => ({ nom, dep, lat, lon, alt, v, moment })) };
}

/** Saison du verglas (octobre à avril) : les nouvelles prévisions sont lues d'avance. */
export async function preparerVerglas(): Promise<void> {
  if ([5, 6, 7, 8, 9].includes(new Date().getUTCMonth() + 1)) return;
  for (const m of ['arome', 'arpege'] as const) await lecteur.preparer(m);
}
