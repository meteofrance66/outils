import 'server-only';
import { gunzipSync } from 'node:zlib';
import type { StationRecords } from '@/lib/obs/types';

/**
 * Pluie depuis le 1er janvier comparée à la normale 1991-2020, station par station (carte « Pluie de l'année »).
 * Source : fichiers mensuels Météo-France « Données climatologiques de base » (data.gouv.fr), un par département (≈ 5 Mo en tout),
 * mis à jour chaque jour : le mois en cours y figure avec son nombre de jours mesurés (NBRR). La normale de chaque mois est
 * ramenée à ce nombre de jours : un jour sans mesure ne compte ni dans le cumul, ni dans la normale.
 * En janvier, c'est l'année précédente, complète, qui est affichée (quelques jours de pluie ne disent rien d'une année).
 */
const BASE = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/MENS';
/** Départements métropolitains des fichiers Météo-France (la Corse est le « 20 »). */
const DEPS = Array.from({ length: 95 }, (_, i) => String(i + 1).padStart(2, '0'));
const CONCURRENCE = 8;
const TTL_MS = 6 * 3_600_000;
/** Après un échec, pas de nouvel essai avant ce délai. */
const REPRISE_MS = 10 * 60_000;
/** Un mois terminé est retenu s'il lui manque au plus 3 jours (même règle que le module Graph). */
const JOURS_MANQUANTS_MAX = 3;
const NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Par station : [pluie en mm, jours mesurés] de chaque mois (indice 0 = janvier), null sans mesure. */
export type MoisPluie = ([number, number] | null)[];
export interface PluieAnnee {
  annee: number;
  stations: Map<string, MoisPluie>;
}

const joursDuMois = (annee: number, mois: number) => new Date(Date.UTC(annee, mois + 1, 0)).getUTCDate();

/** Année affichée : l'année en cours, ou la précédente en janvier. */
export const anneeAffichee = (maintenant: number) => {
  const d = new Date(maintenant);
  return d.getUTCMonth() === 0 ? d.getUTCFullYear() - 1 : d.getUTCFullYear();
};

/** Lignes d'un fichier mensuel : pluie de chaque mois de `annee`, par station. */
export function lireMensuel(texte: string, annee: number, stations: Map<string, MoisPluie>) {
  const lignes = texte.split('\n');
  const colonnes = lignes[0].trim().split(';');
  const [iP, iD, iRR, iN] = ['NUM_POSTE', 'AAAAMM', 'RR', 'NBRR'].map((c) => colonnes.indexOf(c));
  if ([iP, iD, iRR, iN].some((i) => i < 0)) throw new Error('fichier mensuel : colonnes absentes');
  for (const ligne of lignes.slice(1)) {
    const c = ligne.split(';');
    if (!c[iD]?.startsWith(String(annee)) || !c[iRR]?.trim() || !c[iN]?.trim()) continue;
    const mois = Number(c[iD].slice(4, 6)) - 1;
    const rr = Number(c[iRR]);
    const jours = Number(c[iN]);
    if (!(rr >= 0) || !(jours > 0) || !(mois >= 0 && mois < 12)) continue;
    const id = c[iP].trim();
    let m = stations.get(id);
    if (!m) stations.set(id, (m = Array(12).fill(null)));
    m[mois] = [rr, Math.min(jours, joursDuMois(annee, mois))];
  }
}

async function charger(maintenant: number): Promise<PluieAnnee> {
  const annee = anneeAffichee(maintenant);
  const courante = new Date(maintenant).getUTCFullYear();
  // Le fichier change de nom au Nouvel An (« 2025-2026 » → « 2026-2027 »), pas forcément le jour même : les deux noms sont essayés.
  const periodes = [`${courante - 1}-${courante}`, `${courante - 2}-${courante - 1}`];
  const stations = new Map<string, MoisPluie>();
  let suivant = 0;
  let echecs = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCE }, async () => {
      while (suivant < DEPS.length) {
        const dep = DEPS[suivant++];
        try {
          let lu = false;
          for (const periode of periodes) {
            const r = await fetch(`${BASE}/MENSQ_${dep}_latest-${periode}.csv.gz`, { cache: 'no-store', signal: AbortSignal.timeout(60_000) });
            if (r.status === 404 || r.status === 403) continue;
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            lireMensuel(gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8'), annee, stations);
            lu = true;
            break;
          }
          if (!lu) throw new Error('fichier absent');
        } catch (e) {
          echecs++;
          console.error(`[pluie de l'année] département ${dep} :`, (e as Error).message);
        }
      }
    })
  );
  // Une carte de France trouée tromperait : au-delà de quelques départements absents, on garde la version précédente.
  if (echecs > 5) throw new Error(`${echecs} départements en échec`);
  return { annee, stations };
}

let memoire: { a: number; v: PluieAnnee } | null = null;
let enCours: Promise<void> | null = null;
let dernierEssai = 0;

/** Pluie de l'année, lue en arrière-plan (null tant que la première lecture n'est pas finie), relue toutes les 6 heures. */
export function pluieDeLAnnee(): PluieAnnee | null {
  const t = Date.now();
  if (!enCours && (!memoire || t - memoire.a > TTL_MS) && t - dernierEssai > REPRISE_MS) {
    dernierEssai = t;
    enCours = charger(t)
      .then((v) => {
        memoire = { a: Date.now(), v };
        console.log(`[pluie de l'année] ${v.annee} : ${v.stations.size} stations`);
      })
      .catch((e) => console.error("[pluie de l'année]", (e as Error).message))
      .finally(() => {
        enCours = null;
      });
  }
  return memoire?.v ?? null;
}

/** Écart (%) du cumul à la normale, par station, et période couverte ; null sans mois exploitable. */
export function ecartsPluieAnnee(
  { annee, stations }: PluieAnnee,
  positions: { id: string; lat: number; lon: number }[],
  normales: Record<string, StationRecords>
): { periode: string; valeurs: Map<string, number> } | null {
  // Dernier mois et dernier jour couverts : ceux de la plupart des stations.
  const parMois = Array.from({ length: 12 }, (_, m) => [...stations.values()].filter((s) => s[m]).length);
  const dernier = parMois.findLastIndex((n) => n > Math.max(...parMois) / 2);
  if (dernier < 0) return null;
  const frequences = new Map<number, number>();
  for (const s of stations.values()) if (s[dernier]) frequences.set(s[dernier]![1], (frequences.get(s[dernier]![1]) ?? 0) + 1);
  const jour = [...frequences].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];

  const bruts: { id: string; x: number; y: number; v: number }[] = [];
  for (const { id, lat, lon } of positions) {
    const s = stations.get(id);
    const n = normales[id]?.normals;
    if (!s || !n) continue;
    let cumul = 0;
    let normale = 0;
    let complet = true;
    for (let m = 0; m <= dernier && complet; m++) {
      const attendus = m === dernier ? jour : joursDuMois(annee, m);
      const rr = n[String(m + 1)]?.rr;
      if (!s[m] || rr == null || s[m]![1] < attendus - JOURS_MANQUANTS_MAX) complet = false;
      else {
        cumul += s[m]![0];
        normale += (rr * s[m]![1]) / joursDuMois(annee, m);
      }
    }
    if (complet && normale >= 20) bruts.push({ id, x: lon * Math.cos((lat * Math.PI) / 180) * 111, y: lat * 111, v: Math.round((cumul / normale - 1) * 100) });
  }
  // Pluviomètre en défaut (bouché, déréglé) : écart à plus de 40 points de la médiane de ses voisines (60 km, 4 au moins).
  const valeurs = new Map<string, number>();
  for (const p of bruts) {
    const voisines = bruts.filter((q) => q !== p && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 3600).map((q) => q.v).sort((a, b) => a - b);
    if (voisines.length < 4 || Math.abs(p.v - voisines[Math.floor(voisines.length / 2)]) <= 40) valeurs.set(p.id, p.v);
  }
  const fin = `${jour === 1 ? '1er' : jour} ${NOMS_MOIS[dernier]} ${annee}`;
  return { periode: dernier === 11 && jour === 31 ? `année ${annee}` : `du 1er janvier au ${fin}`, valeurs };
}
