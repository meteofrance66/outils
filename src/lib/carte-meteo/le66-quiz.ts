/**
 * « Le 66 en chiffres », sujet Quiz : quatre questions à trois choix tirées des relevés du mois ou de l'année. La question et la réponse
 * donnent toujours les mêmes choix, dans le même ordre, tant que l'historique s'arrête au même jour.
 */
import { degres, ecrire66, type Fiche66 } from './le66';
import { assez, BASE, moisCa, mot, pics, type Histo66, type Periode, type StationH } from './le66-suite';

export interface QuestionQuiz { q: string; ca: string; choix: [string, string, string]; choixCa: [string, string, string]; bonne: 0 | 1 | 2; /** Ce que l'on dit avec la réponse. */ detail: string }
export type MomentQuiz = 'question' | 'reponse';
/** Question écrite à la main (un évènement marquant) ; elle prend la quatrième place. */
export interface QuestionPerso { q: string; choix: [string, string, string]; bonne: 0 | 1 | 2; detail: string }
export const persoComplete = (p: QuestionPerso | null): p is QuestionPerso => !!p && [p.q, ...p.choix].every((s) => s.trim());

const PERPIGNAN = '66136001';
const LETTRES = ['A', 'B', 'C'] as const;
/** Tirage fixe : le même texte donne toujours le même nombre. */
function tirage(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return (h ^ (h >>> 13)) >>> 0;
}
const pluriel = (n: number, un: string, des: string) => `${n} ${n > 1 ? des : un}`;

/** Trois nombres rangés, dont le bon ; l'écart est assez grand pour qu'un seul soit juste. */
function troisNombres(vrai: number, pas: number, cle: string, minimum = -Infinity): { l: [number, number, number]; bonne: 0 | 1 | 2 } {
  let bonne = tirage(cle) % 3;
  while (bonne > 0 && vrai - bonne * pas < minimum) bonne--;
  return { l: [0, 1, 2].map((i) => vrai + (i - bonne) * pas) as [number, number, number], bonne: bonne as 0 | 1 | 2 };
}
/** Le bon choix, et deux des suivants, dans un ordre tiré au sort ; nul s'il n'y a pas un seul gagnant. */
function troisLieux<T>(l: { x: T; v: number }[], cle: string): { l: [T, T, T]; bonne: 0 | 1 | 2 } | null {
  if (l.length < 3 || l[0].v === l[1].v) return null;
  const autres = l.slice(1, 6);
  const [a] = autres.splice(tirage(`${cle}a`) % autres.length, 1);
  const b = autres[tirage(`${cle}b`) % autres.length];
  const bonne = tirage(`${cle}c`) % 3;
  const s = [a.x, b.x];
  s.splice(bonne, 0, l[0].x);
  return { l: s as [T, T, T], bonne: bonne as 0 | 1 | 2 };
}

export function questionsQuiz(h: Histo66, p: Periode): QuestionQuiz[] {
  const an = p.id === 'annee' || p.id === 'anneepassee';
  const cle = `${h.dates[p.i0]}|${h.dates[p.i1]}`;
  const le = (i: number) => `le ${mot(h.dates[i], { day: 'numeric', month: 'long' })}`;
  const noms = (l: [StationH, StationH, StationH]) => ({ choix: l.map((s) => s.nom) as QuestionQuiz['choix'], choixCa: l.map((s) => s.ca) as QuestionQuiz['choix'] });
  const memes = (choix: QuestionQuiz['choix']) => ({ choix, choixCa: choix });
  const perpignan = h.stations.find((s) => s.id === PERPIGNAN);
  const compte = (c: 'tx' | 'rr', seuil: number) => {
    if (!perpignan || !assez(perpignan, c, p)) return null;
    let n = 0;
    for (let i = p.i0; i <= p.i1; i++) if ((perpignan[c][i] ?? -99) >= seuil) n++;
    return n;
  };

  const chaud = (): QuestionQuiz | null => {
    const l = pics(h.stations.filter((s) => s.secteur !== 'Haute montagne'), 'tx', p, -1);
    const t = troisLieux(l.map((x) => ({ x: x.s, v: x.v })), `${cle}chaud`);
    return t && { q: 'Où a-t-il fait le plus chaud ?', ca: 'On ha fet més calor?', ...noms(t.l), bonne: t.bonne, detail: `${degres(l[0].v)} ${le(l[0].i)}` };
  };
  const froid = (): QuestionQuiz | null => {
    const [x] = pics(h.stations, 'tn', p, 1);
    if (!x) return null;
    const t = troisNombres(Math.round(x.v) || 0, 4, `${cle}froid`);
    return { q: 'Jusqu’où la température est-elle descendue ?', ca: 'Fins on ha baixat la temperatura?', ...memes(t.l.map((v) => degres(v)) as QuestionQuiz['choix']), bonne: t.bonne, detail: `${degres(x.v)}, ${x.s.nom}, ${le(x.i)}` };
  };
  const vent = (): QuestionQuiz | null => {
    const [x] = pics(h.stations, 'raf', p, -1);
    if (!x) return null;
    const t = troisNombres(Math.round(x.v), 24, `${cle}vent`, 20);
    return { q: 'La plus forte rafale de vent ?', ca: 'La ratxa de vent més forta?', ...memes(t.l.map((v) => ecrire66('raf', v)) as QuestionQuiz['choix']), bonne: t.bonne, detail: `${x.s.nom}, ${le(x.i)}` };
  };
  const pluie = (): QuestionQuiz | null => {
    const l = h.stations.filter((s) => assez(s, 'rr', p)).map((s) => { let v = 0; for (let i = p.i0; i <= p.i1; i++) v += s.rr[i] ?? 0; return { x: s, v: Math.round(v * 10) / 10 }; }).sort((a, b) => b.v - a.v);
    const t = l.length && l[0].v >= 5 ? troisLieux(l, `${cle}pluie`) : null;
    return t && { q: 'Où est-il tombé le plus de pluie ?', ca: 'On ha plogut més?', ...noms(t.l), bonne: t.bonne, detail: `${ecrire66('rr', l[0].v)} au total` };
  };
  const joursPluie = (): QuestionQuiz | null => {
    const n = compte('rr', 1);
    if (n == null) return null;
    const t = troisNombres(n, an ? 15 : 3, `${cle}jours`, 0);
    return { q: 'Combien de jours de pluie à Perpignan ?', ca: 'Quants dies de pluja a Perpinyà?', choix: t.l.map((v) => pluriel(v, 'jour', 'jours')) as QuestionQuiz['choix'], choixCa: t.l.map((v) => pluriel(v, 'dia', 'dies')) as QuestionQuiz['choix'], bonne: t.bonne, detail: 'avec au moins 1 mm' };
  };
  const jours30 = (): QuestionQuiz | null => {
    const n = compte('tx', 30);
    if (!n) return null;
    const t = troisNombres(n, 14, `${cle}30`, 1);
    return { q: 'Combien de jours à 30°C ou plus à Perpignan ?', ca: 'Quants dies a 30°C o més a Perpinyà?', choix: t.l.map((v) => pluriel(v, 'jour', 'jours')) as QuestionQuiz['choix'], choixCa: t.l.map((v) => pluriel(v, 'dia', 'dies')) as QuestionQuiz['choix'], bonne: t.bonne, detail: `Maximum : ${degres(pics([perpignan!], 'tx', p, -1)[0].v)}` };
  };
  const moisArrose = (): QuestionQuiz | null => {
    if (!perpignan || !assez(perpignan, 'rr', p)) return null;
    const m = new Map<string, number>();
    for (let i = p.i0; i <= p.i1; i++) m.set(h.dates[i].slice(0, 7), (m.get(h.dates[i].slice(0, 7)) ?? 0) + (perpignan.rr[i] ?? 0));
    const l = [...m].map(([x, v]) => ({ x: `${x}-01`, v: Math.round(v * 10) / 10 })).sort((a, b) => b.v - a.v);
    const t = troisLieux(l, `${cle}mois`);
    return t && { q: 'Quel mois a été le plus arrosé à Perpignan ?', ca: 'Quin mes ha plogut més a Perpinyà?', choix: t.l.map((d) => mot(d, { month: 'long' }).replace(/^./, (c) => c.toUpperCase())) as QuestionQuiz['choix'], choixCa: t.l.map((d) => moisCa(d).replace(/^(de |d’)/, '')) as QuestionQuiz['choix'], bonne: t.bonne, detail: `${ecrire66('rr', l[0].v)} dans le mois` };
  };
  return (an ? [chaud, moisArrose, vent, jours30, froid, pluie] : [chaud, froid, vent, pluie, joursPluie]).flatMap((f) => f() ?? []).slice(0, 4);
}

export function ficheQuiz(h: Histo66, p: Periode, moment: MomentQuiz, perso: QuestionPerso | null = null): Fiche66 | null {
  const auto = questionsQuiz(h, p);
  const questions = persoComplete(perso) ? [...auto.slice(0, 3), { q: perso.q.trim(), ca: perso.q.trim(), choix: perso.choix, choixCa: perso.choix, bonne: perso.bonne, detail: perso.detail.trim() }] : auto;
  if (questions.length < 3) return null;
  const an = p.id === 'annee' || p.id === 'anneepassee';
  const debut = h.dates[p.i0];
  const nomMois = mot(debut, { month: 'long' });
  const quoi = an ? debut.slice(0, 4) : nomMois;
  const revele = moment === 'reponse';
  const titre = revele ? `Quiz du 66 : les réponses ${an ? `pour ${quoi}` : /^[ao]/.test(quoi) ? `d’${quoi}` : `de ${quoi}`}` : an ? `Le grand quiz du 66 : que s’est-il passé en ${quoi} ?` : `Le quiz du 66 : avez-vous suivi la météo ${/^[ao]/.test(quoi) ? `d’${quoi}` : `de ${quoi}`} ?`;
  const titreCa = `${an ? 'El gran quiz' : 'El quiz'} del 66: ${revele ? 'les respostes' : an ? `què ha passat el ${quoi}?` : `heu seguit el temps ${moisCa(debut)}?`}`;
  const chiffre = (i: number) => `${i + 1}️⃣`;
  const bloc = (ca: boolean) => questions.flatMap((x, i) => {
    const c = ca ? x.choixCa : x.choix;
    return revele ? [`${chiffre(i)} ${ca ? x.ca : x.q}`, `✅ ${LETTRES[x.bonne]}. ${c[x.bonne]}${x.detail && !ca ? ` (${x.detail})` : ''}`, ''] : [`${chiffre(i)} ${ca ? x.ca : x.q}`, ...c.map((s, k) => `${LETTRES[k]}. ${s}`), ''];
  });
  const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const TAGS = '#MétéoPaysCatalan #PyrénéesOrientales #Quiz';
  return {
    ...BASE, sujet: 'quiz', titre, vedette: null, mesurees: h.stations.length,
    sous: `${maj(p.texte)} · ${revele ? 'combien de bonnes réponses ?' : 'répondez en commentaire'}`,
    quiz: { questions: questions.map((x) => ({ q: x.q, choix: x.choix, bonne: x.bonne, detail: x.detail })), revele },
    texte: [`🎯 ${titre}`, `📅 ${maj(p.texte)}`, '', ...bloc(false), revele ? `Vous avez combien de bonnes réponses sur ${questions.length} ? 👇` : `Vos réponses en commentaire (le numéro et la lettre), sans tricher ! 👇\nLes solutions arrivent ce soir !`, '', TAGS].join('\n'),
    texteCa: [`🎯 ${titreCa}`, `📅 ${maj(p.texteCa)}`, '', ...bloc(true), revele ? `Quantes n’heu encertat de ${questions.length}? 👇` : 'Les vostres respostes als comentaris 👇\nLes solucions, aquest vespre!', '', TAGS].join('\n'),
  };
}
