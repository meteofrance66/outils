import { typographieFr } from './affiche-textes';
import type { CasesClimat } from './fiche-climat';
import { bilanGelees, dateGelee, type FichierGelees } from './gelees-evolution';
import { nomPropre } from './noms-stations';
import type { ReponseTemperature } from './obs-temperature';
import { VILLES_REPERES } from './villes-coords';

/**
 * Studio Presse, thème Quiz : « Quiz météo », quatre questions à trois choix tirées des données, pour la zone choisie.
 *   1. chaleur  quelle ville a eu la maxi la plus haute hier ;
 *   2. froid    la mini la plus basse relevée hier dans la zone (trois nombres) ;
 *   3. pluie    quelle ville a reçu le plus de pluie hier (sans pluie : quelle ville a eu le plus grand écart entre mini et maxi) ;
 *   4. climat   la première gelée arrive-t-elle plus tôt ou plus tard qu'en 1961-1990 (réanalyse SIM2).
 * Les choix sont tirés au sort une fois pour toutes pour un jour et une zone : la question et la réponse montrent les mêmes.
 */
export type MomentQuiz = 'question' | 'reponse';
export interface QuestionQuiz { sujet: string; q: string; choix: [string, string, string]; bonne: 0 | 1 | 2; detail: string }
export interface QuizMeteo { jour: string; questions: QuestionQuiz[] }

function tirage(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return (h ^ (h >>> 13)) >>> 0;
}
const virgule = (v: number) => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',').replace('-', '−');
const degres = (v: number) => `${virgule(v)}°C`;
export const jourQuiz = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/ 1 /, ' 1er ');

interface Lieu { nom: string; v: number }
/** Le premier et deux suivants (parmi les cinq d'après), dans un ordre tiré au sort ; nul sans gagnant unique. */
function troisLieux(l: Lieu[], cle: string): { choix: [string, string, string]; bonne: 0 | 1 | 2 } | null {
  if (l.length < 3 || l[0].v === l[1].v) return null;
  const autres = l.slice(1, 6);
  const [a] = autres.splice(tirage(`${cle}a`) % autres.length, 1);
  const b = autres[tirage(`${cle}b`) % autres.length];
  const bonne = (tirage(`${cle}c`) % 3) as 0 | 1 | 2;
  const s = [a.nom, b.nom];
  s.splice(bonne, 0, l[0].nom);
  return { choix: s as [string, string, string], bonne };
}

interface Station { id: string; nom: string; dep: string; lat: number; lon: number; alt: number; v: number }
const stationsDe = (r: ReponseTemperature, dans: (d: string) => boolean): Station[] =>
  r.stations.filter((s) => dans(s.dep)).map((s) => ({ id: s.id, nom: nomPropre(s.nom), dep: s.dep, lat: s.lat, lon: s.lon, alt: s.alt ?? 0, v: s.v }));

/** Villes de la zone (station la plus proche à moins de 20 km, sous 700 m) ; s'il y en a moins de quatre, les stations sous 700 m. */
function villes(st: Station[]): Station[] {
  const d = (s: Station, lat: number, lon: number) => Math.hypot((s.lat - lat) * 111, (s.lon - lon) * 77);
  const prises = new Set<string>();
  const l = VILLES_REPERES.flatMap(([nom, lat, lon, dep]) => {
    const s = st.filter((x) => x.dep === dep && x.alt < 700 && !prises.has(x.id)).reduce<Station | null>((m, x) => (!m || d(x, lat, lon) < d(m, lat, lon) ? x : m), null);
    if (!s || d(s, lat, lon) > 20) return [];
    prises.add(s.id);
    return [{ ...s, nom }];
  });
  return l.length >= 4 ? l : st.filter((s) => s.alt < 700);
}
const parValeur = (l: Station[]) => [...l].sort((a, b) => b.v - a.v).map((s) => ({ nom: s.nom, v: s.v }));

export function quizMeteo(maxi: ReponseTemperature, mini: ReponseTemperature, pluie: ReponseTemperature | null, gelees: FichierGelees | null, dans: (d: string) => boolean, lieu: string, cle: string): QuizMeteo | null {
  const jour = maxi.jour;
  const k = `${jour}|${cle}`;
  const hier = jourQuiz(jour);
  const questions: QuestionQuiz[] = [];
  const tx = stationsDe(maxi, dans);
  const tn = stationsDe(mini, dans);
  // 1. Chaleur
  const vx = villes(tx);
  const q1 = troisLieux(parValeur(vx), `${k}|tx`);
  if (q1) {
    const v = parValeur(vx)[0];
    questions.push({ sujet: 'Chaleur', q: `${hier.charAt(0).toUpperCase()}${hier.slice(1)}, quelle ville a eu la maxi la plus haute ?`, ...q1, detail: `${v.nom}, avec ${degres(v.v)}.` });
  }
  // 2. Froid : trois valeurs écartées de 3°C.
  if (tn.length >= 3) {
    const m = tn.reduce((a, b) => (b.v < a.v ? b : a));
    const bonne = tirage(`${k}|tn`) % 3;
    const choix = [0, 1, 2].map((i) => degres(m.v + (i - bonne) * 3)) as [string, string, string];
    questions.push({ sujet: 'Froid', q: `Quelle a été la température la plus basse relevée ${lieu} ${hier} ?`, choix, bonne: bonne as 0 | 1 | 2, detail: `${degres(m.v)} à ${m.nom}${m.alt >= 700 ? ` (${m.alt.toLocaleString('fr-FR')} m)` : ''}.` });
  }
  // 3. Pluie, ou à défaut amplitude
  const pl = pluie ? villes(stationsDe(pluie, dans)) : [];
  const q3 = pl.length && parValeur(pl)[0].v >= 1 ? troisLieux(parValeur(pl), `${k}|rr`) : null;
  if (q3) {
    const v = parValeur(pl)[0];
    questions.push({ sujet: 'Pluie', q: `${hier.charAt(0).toUpperCase()}${hier.slice(1)}, quelle ville a reçu le plus de pluie ?`, ...q3, detail: `${v.nom}, avec ${virgule(v.v)} mm.` });
  } else {
    const n = new Map(tn.map((s) => [s.id, s.v]));
    const amp = vx.flatMap((s) => (n.has(s.id) ? [{ ...s, v: s.v - n.get(s.id)! }] : []));
    const q = troisLieux(parValeur(amp), `${k}|amp`);
    if (q) {
      const v = parValeur(amp)[0];
      questions.push({ sujet: 'Écart', q: `${hier.charAt(0).toUpperCase()}${hier.slice(1)}, quelle ville a eu le plus grand écart entre la mini et la maxi ?`, ...q, detail: `${v.nom}, avec ${virgule(v.v)}°C d’écart.` });
    }
  }
  // 4. Climat : la première gelée
  const g = gelees ? bilanGelees(gelees, 'premier', dans) : null;
  if (g) {
    const reponses = ['Plus tôt', 'À la même date', 'Plus tard'] as const;
    const bonne = (g.decalage <= -2 ? 0 : g.decalage >= 2 ? 2 : 1) as 0 | 1 | 2;
    questions.push({
      sujet: 'Climat',
      q: `${lieu.charAt(0).toUpperCase()}${lieu.slice(1)}, la première gelée de l’automne arrive-t-elle plus tôt ou plus tard qu’en 1961-1990 ?`,
      choix: [...reponses],
      bonne,
      detail: `Vers le ${dateGelee(g.moyenneApres)} en 1996-2025, contre le ${dateGelee(g.moyenneAvant)} en 1961-1990 (${g.decalage > 0 ? '+' : ''}${g.decalage} jours).`,
    });
  }
  return questions.length >= 3 ? { jour, questions } : null;
}

const LETTRES = ['A', 'B', 'C'] as const;
export const titreQuiz = (m: MomentQuiz) => typographieFr(m === 'question' ? 'Quiz météo :\nà vous de jouer !' : 'Quiz météo :\nles réponses');
export const sousQuiz = (q: QuizMeteo, m: MomentQuiz, lieu: string) =>
  typographieFr(m === 'question' ? `${q.questions.length} questions sur le temps ${lieu}. Réponses en commentaire !` : `Les réponses du quiz sur le temps ${lieu}, ${jourQuiz(q.jour)}.`);
export const sourceQuiz = (q: QuizMeteo) =>
  typographieFr(`Source : Météo-France, relevés des stations (${jourQuiz(q.jour)}, de 0h00 à 24h00, heure de Paris) et réanalyse SIM2 (1961-1990 et 1996-2025).`);

export function casesQuiz(q: QuizMeteo, m: MomentQuiz): CasesClimat {
  const tons = { Chaleur: 'chaleur', Froid: 'gel', Pluie: 'pluie', Écart: 'temperature', Climat: 'soleil' } as const;
  return {
    annee: q.questions.slice(0, 4).map((x, i) => ({
      nom: `Question ${i + 1}`,
      valeur: m === 'question' ? x.sujet : `${LETTRES[x.bonne]} : ${x.choix[x.bonne]}`,
      detail: m === 'question' ? 'A, B ou C ?' : x.sujet,
      ton: tons[x.sujet as keyof typeof tons] ?? 'temperature',
    })),
    jours: [],
    records: [],
  };
}

export function texteQuiz(q: QuizMeteo, m: MomentQuiz, lieu: string): string {
  return typographieFr([
    titreQuiz(m).replace('\n', ' '),
    '',
    ...q.questions.flatMap((x, i) => [
      `${i + 1}. ${x.q}`,
      ...x.choix.map((c, j) => `${LETTRES[j]}. ${c}${m === 'reponse' && j === x.bonne ? ' ✅' : ''}`),
      ...(m === 'reponse' ? [x.detail] : []),
      '',
    ]),
    m === 'question' ? 'Donnez vos réponses en commentaire (par exemple : 1A, 2C, 3B, 4A) ! Les réponses arrivent bientôt.' : 'Combien de bonnes réponses avez-vous eues ?',
    '',
    sourceQuiz(q),
  ].join('\n'));
}
