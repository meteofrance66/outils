import 'server-only';
import { lecteurPrevisions, type BasePrevisions, type FichierCommunes } from './base-previsions';
import { instantParis, jourParis } from './obs-pictos';
import type { ReponseTemperature } from './obs-temperature';
import { ajouterJours } from './pluie-totale';
import { detailSoleil, heuresSoleil, joursWeekEnd, type Ciel, type SoleilPresse, type SoleilWeekEnd } from './soleil-week-end';

/** Soleil du samedi et du dimanche : ARPEGE 0,1° (quatre jours, heure par heure) puis CEP (quinze jours), une commune (la plus peuplée) par carré d'environ 10 km. */
const H = 3_600_000;
type Modele = 'arpege' | 'cep';
const MODELES: Record<Modele, Pick<SoleilWeekEnd, 'modele' | 'source'>> = { arpege: { modele: 'ARPEGE 0,1°', source: 'Météo-France' }, cep: { modele: 'CEP', source: 'Centre européen' } };
/** Villes citées par le Studio Presse (habitants). */
const VILLE_MIN = 15_000;

export interface PointSoleil {
  id: string;
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number;
  hab: number;
  /** Heures de soleil par jour ; nulles sans prévision. */
  jours: Record<string, number | null>;
}

/** Samedis et dimanches couverts du matin (8 h) au soir (21 h, ou 18 h d'octobre à mars). */
export function joursCouverts(premiere: number, derniere: number): string[] {
  const jours: string[] = [];
  for (let d = jourParis(premiere); d <= jourParis(derniere); d = ajouterJours(d, 1)) {
    const soir = [10, 11, 12, 1, 2, 3].includes(Number(d.slice(5, 7))) ? 18 : 21;
    if ([0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay()) && premiere <= instantParis(d, 8) && derniere >= instantParis(d, soir)) jours.push(d);
  }
  return jours;
}

export function pointsSoleil(f: FichierCommunes, dep: string): { points: PointSoleil[]; jours: string[] } {
  const [iC, iB, iM, iHaut] = ['cloud_cover_pct', 'cloud_low_pct', 'cloud_mid_pct', 'cloud_high_pct'].map((n) => f.columns.values.indexOf(n));
  if (iC < 0) throw new Error(`soleil : nuages absents (${dep})`);
  const instants = f.forecast.map(([t]) => Date.parse(t));
  const jours = joursCouverts(instants[0], instants[instants.length - 1]);
  const carres = new Map<string, FichierCommunes['communes'][number]>();
  for (const c of f.communes) {
    const cle = `${Math.floor(c[4] / 0.09)}|${Math.floor(c[5] / 0.125)}`;
    const deja = carres.get(cle);
    if (!deja || c[3] > deja[3]) carres.set(cle, c);
  }
  const lire = (v: (number | null)[] | undefined, i: number) => (i >= 0 && typeof v?.[i] === 'number' ? (v[i] as number) : null);
  const points = [...carres.values()].map((c): PointSoleil => {
    const ciels = f.forecast.flatMap(([, valeurs], k): Ciel[] => {
      const v = valeurs[c[6]];
      const total = lire(v, iC);
      // Échéance sans nuages prévus : les voisines suffisent.
      return total == null ? [] : [{ t: instants[k], total, bas: lire(v, iB), moyens: lire(v, iM), hauts: lire(v, iHaut) }];
    });
    const parJour = jours.map((j): [string, number | null] => {
      const [debut, fin] = [instantParis(j, 0), instantParis(ajouterJours(j, 1), 0)];
      if (ciels.filter((x) => x.t >= debut && x.t < fin).length < 2) return [j, null];
      const h = heuresSoleil(ciels, c[4], c[5], debut, fin);
      return [j, h == null ? null : Math.round(h * 10) / 10];
    });
    return { id: `c${c[0]}`, nom: c[1], dep, lat: Math.round(c[4] * 1000) / 1000, lon: Math.round(c[5] * 1000) / 1000, alt: f.points?.[c[6]]?.[3] ?? 0, hab: c[3], jours: Object.fromEntries(parJour) };
  });
  return { points, jours };
}

const lecteur = lecteurPrevisions<PointSoleil, Modele>({ nom: 'soleil', version: 1, ageMax: 48 * H, resumer: pointsSoleil });

const aVenir = (maintenant: number) => {
  const jour = jourParis(maintenant);
  return joursWeekEnd(jour, (maintenant - instantParis(jour, 0)) / H);
};

/** `demande` : un des jours du week-end, sinon les deux additionnés. */
export function reponseSoleil(modele: Modele, base: Pick<BasePrevisions<PointSoleil>, 'passage' | 'jours' | 'points'>, demande: string, maintenant: number): { reponse: ReponseTemperature; villes: SoleilPresse['points'] } | null {
  const choix = aVenir(maintenant);
  if (!choix.every((j) => base.jours.includes(j))) return null;
  const jours = choix.includes(demande) ? [demande] : choix;
  const passage = base.passage.split('|')[0];
  const lus = base.points.flatMap((p) => {
    const h = jours.map((j) => p.jours[j]);
    if (h.some((x) => x == null)) return [];
    // Les heures écrites pour chaque jour font bien le total affiché.
    const heures = h.map((x) => Math.round(x!));
    return [{ hab: p.hab, s: { id: p.id, nom: p.nom, dep: p.dep, lat: p.lat, lon: p.lon, alt: p.alt, v: heures.reduce((a, b) => a + b, 0), h: null, exacte: false, moment: detailSoleil(jours, heures) } }];
  });
  if (lus.length < 200) return null;
  lus.sort((a, b) => b.s.v - a.s.v || b.hab - a.hab);
  return {
    reponse: {
      majA: passage, mode: 'maxi', jour: jours[0], debut: new Date(instantParis(jours[0], 0)).toISOString(), jusqua: new Date(instantParis(jours[jours.length - 1], 22)).toISOString(), complete: true,
      soleil: { jours, choix, ...MODELES[modele], passage }, stations: lus.map((l) => l.s), ecartees: [],
    },
    villes: lus.filter((l) => l.hab >= VILLE_MIN).map(({ s: { nom, dep, lat, lon, alt, v, moment } }) => ({ nom, dep, lat, lon, alt, v, moment })),
  };
}

async function calculer(demande: string, attendre: boolean) {
  const maintenant = Date.now();
  // Le CEP n'est lu que si ARPEGE ne va pas jusqu'au bout du week-end.
  for (const m of ['arpege', 'cep'] as const) {
    const base = await lecteur.lire(m, attendre).catch((e: Error) => (console.error('Soleil', m, e.message), null));
    const r = base && reponseSoleil(m, base, demande, maintenant);
    if (r) return r;
  }
  return null;
}

export const soleilWeekEnd = async (demande = ''): Promise<ReponseTemperature | null> => (await calculer(demande, true))?.reponse ?? null;

/** Studio Presse : ce qui est prêt seulement. */
export async function soleilPresse(): Promise<SoleilPresse | undefined> {
  const r = await calculer('', false);
  return r?.reponse.soleil && { soleil: r.reponse.soleil, points: r.villes };
}

export async function preparerSoleil(): Promise<void> {
  await lecteur.preparer('arpege');
  if (!(await calculer('', false))) await lecteur.preparer('cep');
}
