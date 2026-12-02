/**
 * Prévisions saisonnières Copernicus C3S (Météo-France, CEP et leur moyenne) : écarts mensuels à la normale 1993-2016 des
 * rétroprévisions de chaque modèle, sur 6 mois. Le fichier c3s.json est produit une fois par mois par le dépôt cfsv2 (branche data),
 * à côté des fichiers CFSv2. Absent ou illisible : la page reste sur CFSv2.
 */
import type { Cellule } from './cfsv2';

export const C3S_URL = process.env.C3S_URL ?? 'https://gitlab.com/alertes-meteo-group/cfsv2/-/raw/data/c3s.json';

export type EcartC3S = { t2m: number | null; pluiePct: number | null };
export type MoisC3S = { mois: string; france: EcartC3S; occitanie: EcartC3S; po: EcartC3S; cellules: Cellule[] };
export type ModeleC3S = { id: string; nom: string; systeme: string | null; mensuel: MoisC3S[] };
export type SaisonnierC3S = { init: string; modeles: ModeleC3S[] };

const nombre = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function ecart(z: unknown): EcartC3S {
  const o = (z ?? {}) as { t2m?: { anomalie?: unknown }; pluie?: { anomalie_pct?: unknown } };
  return { t2m: nombre(o.t2m?.anomalie), pluiePct: nombre(o.pluie?.anomalie_pct) };
}

export function lireC3S(brut: unknown): SaisonnierC3S | null {
  const d = (brut ?? {}) as { init?: unknown; modeles?: unknown };
  if (typeof d.init !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.init) || !Array.isArray(d.modeles)) return null;
  const modeles = (d.modeles as Record<string, unknown>[])
    .filter((m) => typeof m.id === 'string' && typeof m.nom === 'string' && Array.isArray(m.mensuel))
    .map((m) => ({
      id: m.id as string,
      nom: m.nom as string,
      systeme: typeof m.systeme === 'string' ? m.systeme : null,
      mensuel: (m.mensuel as Record<string, unknown>[])
        .filter((x) => typeof x.mois === 'string' && /^\d{4}-\d{2}$/.test(x.mois as string))
        .map((x) => ({
          mois: x.mois as string,
          france: ecart(x.france),
          occitanie: ecart(x.occitanie),
          po: ecart(x.po),
          cellules: (Array.isArray(x.cellules) ? (x.cellules as unknown[]) : [])
            .filter((c): c is unknown[] => Array.isArray(c) && c.length >= 4 && nombre(c[0]) !== null && nombre(c[1]) !== null)
            .map((c): Cellule => [c[0] as number, c[1] as number, nombre(c[2]), nombre(c[3])]),
        })),
    }))
    .filter((m) => m.mensuel.length > 0);
  return modeles.length ? { init: d.init, modeles } : null;
}

export async function chargerC3S(): Promise<SaisonnierC3S | null> {
  try {
    const res = await fetch(C3S_URL, { next: { revalidate: 3600 } });
    return res.ok ? lireC3S(await res.json()) : null;
  } catch {
    return null;
  }
}

/** Mois en cours à Paris, AAAA-MM. */
export function moisCourantParis(maintenant = new Date()): string {
  const p = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit' }).formatToParts(maintenant);
  return `${p.find((x) => x.type === 'year')?.value}-${p.find((x) => x.type === 'month')?.value}`;
}
