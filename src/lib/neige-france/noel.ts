import type { ConfigClimat, Evenement, SujetClimat } from '@/lib/climat-video/config';
import { pourcent } from './carte';
import { dateDuJour, jourDeLaDate, neigeLe, type DonneesNeige } from './donnees';
import type { ZoneNeige } from './zones';

/**
 * Noëls blancs : pour chaque maille, neige ou non le 25 décembre (au moins 1 cm au sol dans la journée, ou une chute d'environ 2 cm), et
 * nombre d'années depuis le dernier Noël blanc. Même série que « La neige en France ».
 */
export interface Noels {
  annees: number[];
  /** Jour (indice dans la série) de chaque 25 décembre. */
  jours: number[];
  /** Années depuis le dernier Noël blanc, Noël après Noël : 0 = neige ce jour-là, JAMAIS = aucun depuis le début de la série. */
  depuis: Uint8Array;
}
export const JAMAIS = 255;
/** Au-delà, l'échelle de couleur ne change plus. */
export const ECHELLE_ANS = 20;

const neigeOuChute = (d: DonneesNeige, j: number, i: number) => neigeLe(d, j, i) || (d.chutes[j * d.octetsParJour + (i >> 3)] >> (i & 7)) & 1;

export function calculerNoels(d: DonneesNeige): Noels {
  const nb = d.x.length;
  const annees: number[] = [];
  const jours: number[] = [];
  for (let a = dateDuJour(d, 0).getUTCFullYear(); ; a++) {
    const j = jourDeLaDate(d, `${a}-12-25`);
    if (j >= d.nbJours) break;
    if (Number.isNaN(d.surface[j])) continue;
    annees.push(a);
    jours.push(j);
  }
  const depuis = new Uint8Array(annees.length * nb);
  const dernier = new Int32Array(nb).fill(-1);
  jours.forEach((j, k) => {
    for (let i = 0; i < nb; i++) {
      if (neigeOuChute(d, j, i)) dernier[i] = annees[k];
      depuis[k * nb + i] = dernier[i] < 0 ? JAMAIS : annees[k] - dernier[i];
    }
  });
  return { annees, jours, depuis };
}

/** Parts du territoire (%), Noël après Noël : enneigé ce jour-là, sans Noël blanc depuis vingt ans ou plus, jamais depuis le début. */
export function partsNoel(noels: Noels, nb: number, parts: Float32Array | null) {
  let total = 0;
  for (let i = 0; i < nb; i++) total += parts ? parts[i] : 1;
  return noels.annees.map((_, k) => {
    const s = [0, 0, 0];
    for (let i = 0; i < nb; i++) {
      const v = noels.depuis[k * nb + i];
      const p = parts ? parts[i] : 1;
      if (v === 0) s[0] += p;
      if (v >= ECHELLE_ANS) s[1] += p;
      if (v === JAMAIS) s[2] += p;
    }
    return { blanc: (s[0] / total) * 100, vingtAns: (s[1] / total) * 100, jamais: (s[2] / total) * 100 };
  });
}
export type PartsNoel = ReturnType<typeof partsNoel>;

/** Les Noëls les plus enneigés du territoire ; les quatre premiers sont affichés d'office. */
export function grandsNoels(d: DonneesNeige, noels: Noels, parts: PartsNoel, choix: ConfigClimat['choixEvenements']): Evenement[] {
  return noels.jours
    .map((jour, k) => ({ jour, k }))
    .filter(({ k }) => parts[k].blanc > 0)
    .sort((a, b) => parts[b.k].blanc - parts[a.k].blanc || b.k - a.k)
    .slice(0, 8)
    .map(({ jour, k }, rang) => {
      const date = dateDuJour(d, jour).toISOString().slice(0, 10);
      return { jour, date, valeur: parts[k].blanc, nom: choix[date]?.nom || `Noël ${noels.annees[k]}`, actif: choix[date]?.actif ?? rang < 4 };
    });
}

const pc = (v: number) => (v > 0 && v < 0.05 ? '< 0,1 %' : `${pourcent(v)} %`);

/** Les Noëls blancs, présentés au moteur d'habillage : une seule valeur par an, celle du 25 décembre. */
export function sujetNoel(o: { zone: ZoneNeige | null; noels: Noels; parts: PartsNoel; evenements: Evenement[] }): SujetClimat {
  const { zone, noels, parts } = o;
  const rang = new Map(noels.jours.map((j, k) => [j, k]));
  const de = (zone?.de ?? 'du pays').toUpperCase();
  const debut = noels.annees[0];
  const fin = noels.jours[noels.jours.length - 1];
  const valeurs = new Float32Array(fin + 1).fill(NaN);
  noels.jours.forEach((j, k) => (valeurs[j] = parts[k].blanc));
  const haut = Math.max(...parts.map((p) => p.blanc));
  const max = [5, 10, 20, 50, 100].find((v) => haut <= v) ?? 100;
  return {
    titre: 'DEPUIS QUAND N’A-T-IL PAS [NEIGÉ À NOËL] {CHEZ VOUS} ?',
    sousTitre: `Tous les 25 décembre ${zone?.lieu ?? 'en France'} depuis ${debut}`,
    indicateurs: (n) => {
      const p = parts[rang.get(n) ?? 0];
      return [
        { valeur: pc(p.blanc), legende: [`${de}`, 'SOUS LA NEIGE'], ton: 'froid' },
        n - noels.jours[0] >= (ECHELLE_ANS - 1) * 365
          ? { valeur: pc(p.vingtAns), legende: ['PAS DE NOËL', 'BLANC EN 20 ANS'], ton: 'froid' }
          : { valeur: '–', legende: ['EN 20 ANS :', `CONNU DÈS ${debut + ECHELLE_ANS - 1}`], ton: 'froid' },
        { valeur: pc(p.jamais), legende: ['JAMAIS DE NEIGE', `À NOËL DEPUIS ${debut}`], ton: 'chaud' },
      ];
    },
    legende: () => ({
      actuel: ['NEIGE', 'CE NOËL-LÀ'],
      echelle: ['ANNÉES DEPUIS LE', 'DERNIER NOËL BLANC'],
      reperes: ['0', '10 ANS', '20 ET +'],
      absent: ['AUCUN NOËL', 'BLANC DEPUIS', String(debut)],
      inconnu: null,
    }),
    graphe: {
      titre: `TERRITOIRE ENNEIGÉ LE 25 DÉCEMBRE (%)`,
      valeurs,
      // Une barre par Noël, dévoilée quand le curseur atteint sa date.
      saisons: noels.jours.map((j, k) => ({ debut: j - 290, fin: j, moyenne: parts[k].blanc })),
      max,
      graduations: [0, 0.5, 1].map((p) => ({ v: p * max, texte: String(p * max).replace('.', ',') })),
      legendeJour: '',
      legendeSaison: 'chaque Noël',
    },
    evenements: o.evenements,
    texteEvenement: (e) => `${pc(e.valeur)} ${zone?.de ?? 'du pays'} sous la neige`,
    sources: [
      'Météo-France, réanalyse SIM2 (Safran-Isba), grille de 8 km, Licence Ouverte.',
      'Neige reconstituée sur une grille à partir des observations, pas mesurée dans chaque commune.',
      'Noël blanc : au moins 1 cm au sol dans la journée du 25, ou chute d’environ 2 cm.',
    ],
  };
}

/** Chronologie : chaque Noël tient le même temps à l'écran, les épisodes affichés un peu plus. Jamais d'image entre deux Noëls. */
export function chronologieNoel(noels: Noels, duree: number, finale: number, lents: number[]) {
  const accroche = 1.4;
  const defilement = Math.max(4, duree - finale - accroche);
  const n = noels.jours.length;
  const plus = lents.length ? Math.min(1.1, (defilement * 0.4) / lents.length) : 0;
  const base = (defilement - plus * lents.length) / n;
  const bornes: number[] = [];
  let t = accroche;
  for (const j of noels.jours) {
    t += base + (lents.includes(j) ? plus : 0);
    bornes.push(t);
  }
  const total = accroche + defilement + finale;
  return {
    total,
    rang: (s: number) => {
      const k = bornes.findIndex((b) => s < b);
      return k < 0 ? n - 1 : k;
    },
    fin: (s: number) => (s >= accroche + defilement ? s - accroche - defilement : -1),
  };
}
