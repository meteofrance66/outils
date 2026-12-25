import { typographieFr } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import { dateRecord, degres, deLieu, milliers, villeDe, type CaseClimat, type CasesClimat, type FicheClimat } from './fiche-climat';

/**
 * « Histoire d'une station » (Actu, Studio Presse) : depuis quand elle mesure la température, la pluie, le soleil, le vent…, ses déplacements, la
 * température de chaque année, ses records, et tout ce qu'elle a compté depuis le premier jour.
 */
export const NOMS_MESURES = { temperature: 'Température', pluie: 'Pluie', soleil: 'Soleil', vent: 'Vent', humidite: 'Humidité', pression: 'Pression' } as const;
export type Mesure = keyof typeof NOMS_MESURES;
/** Première année entière qui compte dans la frise : il lui manque au plus 3 % des jours. */
const COUVERTURE = 0.97;
/** Après un arrêt complet de plus de dix ans, l'histoire commence à la reprise ; ce qui précède est seulement cité. */
const ARRET = 10;

/** Résumé des fiches de Météo-France (scripts/generer-histoire-stations.mjs). Dates AAAA-MM-JJ ; fin vide : en cours. */
export interface PasseStation {
  fin: string;
  /** Date, altitude (m), distance depuis l'emplacement d'avant (m). */
  lieux: [string, number, number][];
  mesures: Partial<Record<Mesure, [string, string][]>>;
}
export interface HistoireStation {
  id: string;
  nom: string;
  dep: string;
  alt: number;
  /** Première mesure, et fermeture (vide : ouverte). */
  depuis: string;
  fin: string;
  /** Dernier jour des relevés. */
  au: string;
  /** Premières mesures isolées, avant un long arrêt : « 1888 » à « 1891 ». */
  avant: [number, number] | null;
  deplacements: [string, number, number][];
  mesures: { mesure: Mesure; periodes: [string, string][] }[];
  /** Température moyenne de chaque année assez mesurée. */
  annees: { annee: number; t: number }[];
  total: { jours: number; gel: number; chaud: number; tropicales: number; pluie: number };
  records: FicheClimat['records'];
  recordsDu: string;
  recordsAu: string;
}

type Serie = Map<number, (number | null)[]>;
/** Séries en dixièmes, 366 cases par an. `au` : dernier jour relevé. Nulle sans température ni pluie. */
export function calculerHistoire(f: FicheClimat, passe: PasseStation, { rr, tn, tx }: { rr: Serie; tn: Serie; tx: Serie }, au: string): HistoireStation | null {
  const toutes = Object.values(passe.mesures).flat().sort((a, b) => a[0].localeCompare(b[0]));
  if (!toutes.length || !tx.size) return null;
  let [depuis, fin] = [toutes[0][0], ''];
  for (const [d, f] of toutes) {
    if (fin && age(fin, d) >= ARRET) depuis = d;
    if (!f) break;
    if (f > fin) fin = f;
  }
  const avant: [number, number] | null = depuis > toutes[0][0] ? [an(toutes[0][0]), an(toutes.filter(([d]) => d < depuis).map(([, f]) => f).sort().at(-1)!)] : null;
  const mesures = (Object.keys(NOMS_MESURES) as Mesure[]).flatMap((mesure) => {
    const periodes = (passe.mesures[mesure] ?? []).filter(([d]) => d >= depuis);
    return periodes.length ? [{ mesure, periodes }] : [];
  });
  const debut = an(depuis);
  const garder = (s: Serie): Serie => new Map([...s].filter(([a]) => a >= debut));
  [rr, tn, tx] = [garder(rr), garder(tn), garder(tx)];
  const annees = [...tx.keys()].sort((a, b) => a - b).flatMap((annee) => {
    let [n, s] = [0, 0];
    tx.get(annee)!.forEach((x, c) => {
      const m = tn.get(annee)?.[c];
      if (x == null || m == null) return;
      n++;
      s += (x + m) / 2;
    });
    return n >= COUVERTURE * 365 ? [{ annee, t: s / n / 10 }] : [];
  });
  const compter = (s: Serie, garder: (v: number) => boolean) => [...s.values()].reduce((n, l) => n + l.filter((v) => v != null && garder(v)).length, 0);
  return {
    id: f.id, nom: f.nom, dep: f.dep, alt: f.alt, depuis, fin: passe.fin, au, avant,
    // Avant la première mesure, un déplacement n'a rien changé.
    deplacements: passe.lieux.slice(1).filter(([d]) => d > depuis),
    mesures, annees,
    total: { jours: compter(tx, () => true), gel: compter(tn, (v) => v <= 0), chaud: compter(tx, (v) => v >= 300), tropicales: compter(tn, (v) => v >= 200), pluie: [...rr.values()].reduce((s, l) => s + l.reduce<number>((a, v) => a + (v ?? 0), 0), 0) / 10 },
    records: f.records, recordsDu: f.du, recordsAu: f.au,
  };
}

const an = (d: string) => Number(d.slice(0, 4));
/** Années entières entre deux dates. */
export const age = (d: string, f: string) => an(f) - an(d) - (f.slice(5) < d.slice(5) ? 1 : 0);
const metres = (mm: number) => (mm < 10_000 ? (mm / 1000).toFixed(1).replace('.', ',') : milliers(mm / 1000));
const distance = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m / 10) * 10} m`);

export const pastilleHistoire = (h: HistoireStation) => (h.fin ? `${an(h.depuis)}-${an(h.fin)}` : `DEPUIS ${an(h.depuis)}`);
export const titreHistoire = (h: HistoireStation) => typographieFr(`${villeDe(h)} : la météo\nmesurée ${h.fin ? `de ${an(h.depuis)} à ${an(h.fin)}` : `depuis ${an(h.depuis)}`}`);
export const sousTitreHistoire = (h: HistoireStation) => typographieFr(`Histoire de la station Météo-France ${deLieu(h.nom)}${h.dep === '75' ? '' : ` (${DEPARTEMENTS_FR[h.dep] ?? h.dep})`}`);
const jourMois = (d: string) => d.split('-').reverse().join('/');
export const sourceHistoire = (h: HistoireStation) =>
  typographieFr(`Source : Météo-France, fiche de la station et relevés jusqu’au ${jourMois(h.au)}. Records du ${jourMois(h.recordsDu)} au ${jourMois(h.recordsAu)}. Déplacement : 100 m ou plus, ou 10 m d’altitude.`);

export function casesHistoire(h: HistoireStation): CasesClimat {
  const n = h.deplacements.length;
  const depuis = `depuis ${an(h.depuis)}`;
  const r = h.records;
  return {
    annee: [
      { nom: 'Âge', valeur: `${age(h.depuis, h.fin || h.au)} ans`, detail: h.fin ? `fermée en ${an(h.fin)}` : 'toujours en service', ton: 'vent' },
      { nom: 'Altitude', valeur: `${milliers(h.alt)} m`, detail: 'au-dessus de la mer', ton: 'gel' },
      { nom: 'Déplacements', valeur: n ? String(n) : 'Aucun', detail: n ? `${n > 1 ? 'le dernier ' : ''}en ${an(h.deplacements[n - 1][0])}` : depuis, ton: 'soleil' },
      { nom: 'Jours mesurés', valeur: milliers(h.total.jours), detail: 'pour la température', ton: 'chaleur' },
    ],
    jours: [
      { nom: 'Eau tombée', valeur: `${metres(h.total.pluie)} m`, detail: 'de haut en tout', ton: 'pluie' },
      { nom: 'Jours de gel', valeur: milliers(h.total.gel), detail: 'en tout', ton: 'gel' },
      { nom: 'Jours à 30°C', valeur: milliers(h.total.chaud), detail: 'ou plus, en tout', ton: 'chaleur' },
      { nom: 'Nuits tropicales', valeur: milliers(h.total.tropicales), detail: 'en tout', ton: 'soleil' },
    ],
    records: [
      { nom: 'Record de chaleur', valeur: degres(r.chaud.v), detail: dateRecord(r.chaud.date), ton: 'chaleur' },
      { nom: 'Record de froid', valeur: degres(r.froid.v), detail: dateRecord(r.froid.date), ton: 'gel' },
      { nom: 'Pluie en un jour', valeur: `${Math.round(r.pluie.v)} mm`, detail: dateRecord(r.pluie.date), ton: 'pluie' },
      ...(r.rafale ? [{ nom: 'Rafale record', valeur: `${Math.round(r.rafale.v)} km/h`, detail: dateRecord(r.rafale.date), ton: 'vent' } satisfies CaseClimat] : []),
    ],
  };
}

/** Périodes en clair : « 1924-1942, puis depuis 1945 ». */
export const periodesTexte = (l: [string, string][]) => l.map(([d, f]) => (!f ? `depuis ${an(d)}` : an(d) === an(f) ? `${an(d)}` : `${an(d)}-${an(f)}`)).join(', puis ');
export const deplacementTexte = ([d, alt, m]: [string, number, number]) => typographieFr(`${dateRecord(d)} : ${m >= 100 ? `à ${distance(m)} de là, ` : ''}altitude ${milliers(alt)} m`);

/** Texte prêt à publier. */
export function texteHistoire(h: HistoireStation): string {
  const { total: t, records: r, deplacements: l } = h;
  const [premiere, ...autres] = [...h.mesures].sort((a, b) => a.periodes[0][0].localeCompare(b.periodes[0][0]));
  const compte = (n: number, un: string, des: string) => (n ? `${milliers(n)} ${n > 1 ? des : un}` : `aucun${un.startsWith('nuit') ? 'e' : ''} ${un}`);
  return typographieFr(
    [
      `${titreHistoire(h).replace('\n', ' ')}`,
      `La station Météo-France ${deLieu(h.nom)} (${milliers(h.alt)} m d’altitude) ${h.avant ? `a fait de premières mesures de ${h.avant[0]} à ${h.avant[1]}, puis a repris` : 'a commencé ses mesures'} le ${dateRecord(h.depuis)}${h.fin ? ` et a fermé le ${dateRecord(h.fin)}` : ''}. ${l.length ? `Elle a été déplacée ${l.length} fois, ${l.length > 1 ? 'la dernière fois ' : ''}en ${an(l[l.length - 1][0])}.` : 'Elle n’a jamais été déplacée.'}`,
      `Mesures : ${[premiere, ...autres].map((m) => `${NOMS_MESURES[m.mesure].toLowerCase()} (${periodesTexte(m.periodes)})`).join(' ; ')}.`,
      `En ${milliers(t.jours)} jours de température, elle a compté ${compte(t.gel, 'jour de gel', 'jours de gel')}, ${compte(t.chaud, 'jour à 30°C ou plus', 'jours à 30°C ou plus')} et ${compte(t.tropicales, 'nuit tropicale', 'nuits tropicales')}. Il y est tombé ${metres(t.pluie)} mètres d’eau.`,
      `Records : ${degres(r.chaud.v)} (${dateRecord(r.chaud.date)}), ${degres(r.froid.v)} (${dateRecord(r.froid.date)}), ${Math.round(r.pluie.v)} mm de pluie en un jour (${dateRecord(r.pluie.date)})${r.rafale ? `, rafale à ${Math.round(r.rafale.v)} km/h (${dateRecord(r.rafale.date)})` : ''}.`,
      'Source : Météo-France.',
    ].join('\n'),
  );
}
