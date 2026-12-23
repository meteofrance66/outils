/**
 * Prévisions saisonnières NASA GEOS-S2S-3 : écarts mensuels à la normale 2001-2020 des rétroprévisions du modèle, sur 9 mois.
 * Le fichier nasa.json est produit une fois par mois par le dépôt cfsv2 (branche data) : moyenne de toutes les simulations, alors que
 * l'image « ensemble mean » du site de la NASA n'en montre parfois qu'une. Absent ou illisible : les pages restent sur CFSv2.
 */
import { lireC3S, moisCourantParis, type MoisC3S } from './c3s';
import { lireFrance, type SaisonnierFrance } from './france';

export const NASA_URL = process.env.NASA_URL ?? 'https://gitlab.com/alertes-meteo-group/cfsv2/-/raw/data/nasa.json';

export type SaisonnierNasa = {
  /** Cartes et tableau de la France. */
  france: SaisonnierFrance;
  /** Écarts par zone, pour les barres. */
  mois: MoisC3S[];
  /** « publication de décembre 2026 » */
  publication: string;
};

const entier = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);

/** Les mois déjà passés sont retirés (la publication d'un mois sert jusqu'à la suivante). */
export function lireNasa(brut: unknown, moisCourant: string): SaisonnierNasa | null {
  const d = (brut ?? {}) as { init?: unknown; mensuel?: unknown };
  const france = lireFrance(brut);
  const c3s = lireC3S({ init: d.init, modeles: [{ id: 'nasa', nom: 'NASA', mensuel: d.mensuel }] });
  if (!france || !c3s) return null;
  const simulations = new Map((d.mensuel as Record<string, unknown>[]).map((m) => [m.mois, { total: entier(m.membres), chaudes: entier(m.membres_plus_chauds) }]));
  const mensuel = france.mensuel
    .filter((e) => e.cle >= moisCourant)
    .map((e) => {
      const s = simulations.get(e.cle);
      return s?.total && s.chaudes !== null ? { ...e, simulations: { total: s.total, chaudes: s.chaudes } } : e;
    });
  if (!mensuel.length) return null;
  const mois = new Date(`${france.init}T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return { france: { ...france, mensuel }, mois: c3s.modeles[0].mensuel.filter((m) => m.mois >= moisCourant), publication: `publication ${/^[ao]/.test(mois) ? 'd’' : 'de '}${mois}` };
}

export async function chargerNasa(): Promise<SaisonnierNasa | null> {
  try {
    const res = await fetch(NASA_URL, { next: { revalidate: 3600 } });
    return res.ok ? lireNasa(await res.json(), moisCourantParis()) : null;
  } catch {
    return null;
  }
}
