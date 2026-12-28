'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Vigilance66 } from '@/lib/carte-meteo/vigilance-officielle';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { lire } from './ChoixStation';
import { classement, degres, ecrire66, fiche66, heure66, jour66, SUITE_66, SUJETS_66, type IdSujet66, type Jour66, type Journee66, type Mesure66, type Station66, type TypeEcart } from '@/lib/carte-meteo/le66';
import { CATEGORIES, classesAltitude, EPREUVES_DUEL, ficheBilan, ficheChampionnat, ficheDuel, ficheRecords, ficheVent, lireSeuils, nomAltitude, periode, preparerHisto, SEUILS_ALTITUDE, type Categorie, type Histo66, type Histo66Brut, type IdPeriode, type MesureDuel } from '@/lib/carte-meteo/le66-suite';
import { ficheQuiz, type MomentQuiz, type QuestionPerso } from '@/lib/carte-meteo/le66-quiz';
import { dessinateur66, type Photo66 } from '@/lib/carte-meteo/le66-dessin';
import { PHOTOS_66 } from '@/lib/carte-meteo/le66-photos';

const CLE_PARTENAIRE = 'le66-partenaire';
const CLE_QUIZ = 'le66-quiz-perso';
const SANS_QUESTION: QuestionPerso = { q: '', choix: ['', '', ''], bonne: 0, detail: '' };
const COLONNES: { mesure: Mesure66; nom: string }[] = [{ mesure: 'tx', nom: 'Maximale' }, { mesure: 'tn', nom: 'Minimale' }, { mesure: 'raf', nom: 'Rafale' }, { mesure: 'rr', nom: 'Pluie' }, { mesure: 'amplitude', nom: 'Amplitude' }];

const HAUTE = 'Haute montagne';
/** Périodes proposées par sujet ; la première est celle par défaut. */
const PERIODES: Partial<Record<IdSujet66, IdPeriode[]>> = {
  tramontane: ['7j', '1j', '30j', 'mois', 'moispasse', 'annee', 'anneepassee'],
  championnat: ['mois', 'semaine', 'moispasse', 'annee', 'anneepassee'],
  records: ['7j', '1j', '30j'],
  quiz: ['mois', 'moispasse', 'annee', 'anneepassee'],
  bilan: ['semaine', '7j', 'mois', 'moispasse', 'annee', 'anneepassee'],
};

/** « Le 66 en chiffres » : classements et extrêmes du jour dans les Pyrénées-Orientales, en visuels sang et or (JPG, MP4, GIF) avec leur texte. */
export default function Le66() {
  const [quand, setQuand] = useState<Jour66>('hier');
  const [sujet, setSujet] = useState<IdSujet66>('extremes');
  const [n, setN] = useState(5);
  const [ecart, setEcart] = useState<TypeEcart>('maxi');
  const [langue, setLangue] = useState<'fr' | 'ca'>('fr');
  const [partenaire, setPartenaire] = useState('');
  const [tri, setTri] = useState<Mesure66>('tx');
  const [recu, setRecu] = useState<{ quand: Jour66; j: Journee66 } | null>(null);
  const [erreur, setErreur] = useState('');
  const [avecPhoto, setAvecPhoto] = useState(true);
  /** Photo choisie à la main, pour la commune en vedette du moment. */
  const [perso, setPerso] = useState<{ lieu: string; photo: Photo66 } | null>(null);
  const [fournie, setFournie] = useState<{ lieu: string; photo: Photo66 } | null>(null);
  const [erreurPhoto, setErreurPhoto] = useState('');
  const [histo, setHisto] = useState<Histo66 | null>(null);
  const [erreurHisto, setErreurHisto] = useState('');
  const [periodes, setPeriodes] = useState<Partial<Record<IdSujet66, IdPeriode>>>({});
  /** Stations retenues : toutes, sans la haute montagne, un secteur ou une tranche d'altitude. */
  const [filtre, setFiltre] = useState('');
  const [altitudes, setAltitudes] = useState(SEUILS_ALTITUDE.join(', '));
  const [groupes, setGroupes] = useState<'stations' | 'secteurs' | 'altitudes'>('stations');
  const [categorie, setCategorie] = useState<Categorie>('chaleur');
  const [vueVent, setVueVent] = useState<'classement' | 'heures'>('classement');
  const [stationVent, setStationVent] = useState('');
  const [duel, setDuel] = useState<{ a: string; b: string; mesure: MesureDuel; moment: 'matin' | 'soir' }>({ a: '66136001', b: '66049001', mesure: 'tx', moment: 'soir' });
  const [remarquables, setRemarquables] = useState(true);
  const [momentQuiz, setMomentQuiz] = useState<MomentQuiz>('question');
  /** Questions sur un évènement marquant, gardées dans ce navigateur : une par mois ou par année, pour ne pas revenir dans le quiz suivant. */
  const [mesQuestions, setMesQuestions] = useState<Record<string, QuestionPerso>>({});

  // « ?sujet=duel&a=…&b=…&mesure=tx&moment=matin » ou « ?sujet=bilan&periode=semaine » : lien d'une idée de post.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const id = q.get('sujet') as IdSujet66 | null;
    if (!id || ![...SUJETS_66, ...SUITE_66].some((s) => s.id === id)) return;
    setSujet(id);
    const p = q.get('periode') as IdPeriode | null;
    if (p && PERIODES[id]?.includes(p)) setPeriodes((x) => ({ ...x, [id]: p }));
    if (q.get('moment') === 'reponse') setMomentQuiz('reponse');
    const [a, b, mesure] = [q.get('a'), q.get('b'), q.get('mesure')];
    if (id === 'duel' && a && b && (mesure === 'tx' || mesure === 'tn' || mesure === 'raf')) setDuel({ a, b, mesure, moment: q.get('moment') === 'soir' ? 'soir' : 'matin' });
  }, []);
  useEffect(() => {
    try { setPartenaire(localStorage.getItem(CLE_PARTENAIRE) ?? ''); } catch {}
    try { const x: unknown = JSON.parse(localStorage.getItem(CLE_QUIZ) ?? '{}'); if (x && typeof x === 'object') setMesQuestions(Object.fromEntries(Object.entries(x as Record<string, QuestionPerso>).filter(([, q]) => Array.isArray(q?.choix) && q.choix.length === 3))); } catch {}
  }, []);
  // Le réveil, le réchauffement et le refroidissement se comparent aux relevés du moment : journée en cours.
  const direct = sujet === 'reveil' || sujet === 'chauffe' || sujet === 'refroidit';
  const voulu: Jour66 = direct || (sujet === 'duel' && duel.moment === 'matin') ? 'aujourdhui' : quand;
  const surPeriode = PERIODES[sujet];
  useEffect(() => {
    let actif = true;
    const charger = () => {
      setErreur('');
      lire<Journee66>(`/api/le-66/?jour=${voulu}`).then((j) => actif && setRecu({ quand: voulu, j }), (e: Error) => actif && setErreur(e.message));
    };
    charger();
    const minuterie = setInterval(charger, 600_000);
    return () => { actif = false; clearInterval(minuterie); };
  }, [voulu]);

  const duelMatin = sujet === 'duel' && duel.moment === 'matin';
  const besoinHisto = !!surPeriode || duelMatin;
  useEffect(() => {
    if (!besoinHisto || histo) return;
    let actif = true;
    setErreurHisto('');
    lire<Histo66Brut>('/api/le-66/historique/').then((b) => actif && setHisto(preparerHisto(b)), (e: Error) => actif && setErreurHisto(e.message));
    return () => { actif = false; };
  }, [besoinHisto, histo]);

  // Pas de jeu pendant une vigilance orange ou rouge. Non définie : pas encore lue ; nulle : bulletin illisible.
  const [vigilance, setVigilance] = useState<Vigilance66 | null>();
  const jeu = duelMatin || (sujet === 'quiz' && momentQuiz === 'question');
  useEffect(() => {
    if (!jeu) return;
    let actif = true;
    lire<{ vigilance: Vigilance66 | null }>('/api/idees-posts/').then((r) => actif && setVigilance(r.vigilance ?? null), () => actif && setVigilance(null));
    return () => { actif = false; };
  }, [jeu]);

  const j = recu?.quand === voulu ? recu.j : null;
  const seuils = useMemo(() => lireSeuils(altitudes), [altitudes]);
  const [garder, nomFiltre] = useMemo((): [(s: { secteur: string; alt: number | null }) => boolean, string] => {
    const [genre, valeur] = [filtre.slice(0, 2), filtre.slice(2)];
    if (genre === 'h:') return [(s) => s.secteur !== HAUTE, 'sans la haute montagne'];
    if (genre === 's:') return [(s) => s.secteur === valeur, valeur];
    if (genre === 'a:' && classesAltitude(seuils).includes(valeur)) return [(s) => s.alt != null && nomAltitude(s.alt, seuils) === valeur, valeur];
    return [() => true, ''];
  }, [filtre, seuils]);
  const secteurs = useMemo(() => [...new Set((j ?? recu?.j)?.stations.map((s) => s.secteur).filter(Boolean) ?? histo?.stations.map((s) => s.secteur) ?? [])].sort((a, b) => a.localeCompare(b, 'fr')), [j, recu, histo]);
  const choixPeriodes = useMemo(() => {
    const l = (surPeriode ?? []).filter((id) => sujet !== 'tramontane' || vueVent === 'classement' || id === '1j' || id === '7j');
    return histo ? l.flatMap((id) => periode(histo, id) ?? []) : [];
  }, [histo, surPeriode, sujet, vueVent]);
  const per = choixPeriodes.find((p) => p.id === periodes[sujet]) ?? choixPeriodes[0] ?? null;
  const cleQuestion = histo && per ? histo.dates[per.i0].slice(0, per.id.startsWith('annee') ? 4 : 7) : '';
  const question = mesQuestions[cleQuestion] ?? SANS_QUESTION;
  const noterQuestion = (x: QuestionPerso) => {
    const { [cleQuestion]: _, ...reste } = mesQuestions;
    const suite = x === SANS_QUESTION ? reste : { ...reste, [cleQuestion]: x };
    setMesQuestions(suite);
    try { localStorage.setItem(CLE_QUIZ, JSON.stringify(suite)); } catch {}
  };
  const avecFiltre = sujet !== 'duel' && sujet !== 'quiz';
  const aMesure = SUJETS_66.find((s) => s.id === sujet)?.mesure;
  const fiche = useMemo(() => {
    if (surPeriode) {
      if (!histo || !per) return null;
      if (sujet === 'quiz') return ficheQuiz(histo, per, momentQuiz, question);
      const l = histo.stations.filter(garder);
      const f = sujet === 'tramontane' ? ficheVent(histo, l, per, { n, vue: vueVent, station: stationVent }) : sujet === 'championnat' ? ficheChampionnat(l, per, categorie, n) : sujet === 'records' ? ficheRecords(histo, l, per, n, remarquables) : ficheBilan(histo, l, per);
      return f && nomFiltre ? { ...f, sous: `${f.sous} · ${nomFiltre}`, titre: f.titre.replace(/ dans le 66$/, '') } : f;
    }
    if (!j) return null;
    if (sujet === 'duel') return ficheDuel(j, duel.a, duel.b, duel.mesure, duel.moment, histo);
    const de = (s: Station66) => (groupes === 'secteurs' ? s.secteur : s.alt != null ? nomAltitude(s.alt, seuils) : '');
    return fiche66({ ...j, stations: j.stations.filter(garder), contraste: nomFiltre ? null : j.contraste }, sujet, { n, ecart, zone: nomFiltre || undefined, groupes: aMesure && groupes !== 'stations' ? { nom: groupes === 'secteurs' ? 'par secteur' : 'par altitude', de } : undefined });
  }, [surPeriode, histo, per, garder, nomFiltre, sujet, n, vueVent, stationVent, categorie, remarquables, momentQuiz, question, j, duel, groupes, seuils, ecart, aMesure]);
  const lieu = fiche?.vedette?.nom ?? '';
  const libre = PHOTOS_66[lieu];
  useEffect(() => {
    setErreurPhoto('');
    if (!libre) return setFournie(null);
    const im = new Image();
    im.onload = () => setFournie({ lieu, photo: { image: im, credit: libre.credit } });
    im.onerror = () => { setFournie(null); setErreurPhoto('La photo n’a pas pu être chargée : le visuel utilise le paysage dessiné.'); };
    im.src = libre.fichier;
    return () => { im.onload = im.onerror = null; };
  }, [libre, lieu]);
  const photo = !avecPhoto || fiche?.ecart ? null : perso?.lieu === lieu ? perso.photo : fournie?.lieu === lieu ? fournie.photo : null;
  const attente = (duelMatin && !histo && !erreurHisto) || avecPhoto && !fiche?.ecart && !!libre && !photo && !erreurPhoto;
  const dessiner = useMemo(() => (fiche && !attente ? dessinateur66(fiche, { photo, partenaire: partenaire.trim() }) : null), [fiche, attente, photo, partenaire]);
  const lignes = useMemo(() => {
    if (!j) return [];
    const ordre = classement(j.stations, tri).map((x) => x.s);
    return [...ordre, ...j.stations.filter((s) => !ordre.includes(s))];
  }, [j, tri]);
  const videPeriode = histo && surPeriode && !fiche ? (sujet === 'records' ? 'Aucun record battu ni approché sur cette période, pour ces stations.' : sujet === 'championnat' ? 'Aucun point à distribuer sur cette période, pour ces stations.' : 'Pas assez de mesures sur cette période, pour ces stations.') : '';
  const vide = surPeriode ? videPeriode : j && !fiche ? sujet === 'duel' ? 'Choisissez deux stations différentes. Une station sans relevé ce jour-là ne peut pas jouer.' : (sujet === 'chauffe' ? 'Aucune station ne s’est réchauffée par rapport à hier à la même heure.' : sujet === 'refroidit' ? 'Aucune station ne s’est refroidie par rapport à hier à la même heure.' : 'Pas assez de relevés pour ce sujet en ce moment.') : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={fiche?.titre ?? ''}
      sous={fiche?.sous ?? ''}
      source={fiche ? `Source : Météo-France, ${fiche.mesurees ? `${fiche.mesurees} stations du 66` : 'stations du 66'}. ${surPeriode ? `${fiche.provisoire ? 'Valeurs « à vérifier » pas encore contrôlées. ' : ''}Relevés quotidiens jusqu’au ${jour66(histo!.fin)}.` : fiche.provisoire ? 'Relevés provisoires, journée en cours.' : duelMatin ? (fiche.duel?.bande ? `Relevés quotidiens jusqu’au ${jour66(histo!.fin)}.` : '') : 'Relevés non encore validés, de 0 h à 24 h.'}` : ''}
      nom={surPeriode ? `le 66 ${sujet} ${sujet === 'quiz' ? `${momentQuiz} ` : ''}${histo?.fin ?? ''}` : j ? `le 66 ${sujet} ${j.jour}` : ''}
      logoId=""
      sansHabillage
      erreur={(surPeriode ? erreurHisto : erreur) || vide || erreurPhoto}
      texte={fiche ? (langue === 'fr' ? fiche.texte : fiche.texteCa) : ''}
      reglages={<>
        <div role="group" aria-label="Sujet" className="flex w-full flex-wrap gap-1.5">
          {SUJETS_66.map((s) => <button key={s.id} type="button" className={boutonFiche(sujet === s.id)} aria-pressed={sujet === s.id} onClick={() => setSujet(s.id)}>{s.nom}</button>)}
          {SUITE_66.map((s) => <button key={s.id} type="button" className={boutonFiche(sujet === s.id)} aria-pressed={sujet === s.id} onClick={() => setSujet(s.id)}>{s.nom}</button>)}
        </div>
        {surPeriode && !histo && !erreurHisto && <p className="w-full text-sm text-muted">Chargement de l’historique des stations…</p>}
        {sujet === 'tramontane' && (
          <div role="group" aria-label="Présentation" className="flex flex-wrap gap-1.5">
            {([['classement', 'Classement'], ['heures', 'Heure par heure']] as const).map(([id, nom]) => <button key={id} type="button" className={boutonFiche(vueVent === id)} aria-pressed={vueVent === id} onClick={() => setVueVent(id)}>{nom}</button>)}
          </div>
        )}
        {sujet === 'tramontane' && vueVent === 'heures' && histo && (
          <label className="flex items-center gap-2 text-sm font-medium">Station
            <select className={champFiche} value={stationVent} onChange={(e) => setStationVent(e.target.value)}>
              <option value="">La plus ventée</option>
              {histo.stations.filter((s) => s.h?.some(Boolean) && garder(s)).map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
            </select>
          </label>
        )}
        {sujet === 'championnat' && (
          <div role="group" aria-label="Épreuve" className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => <button key={c.id} type="button" className={boutonFiche(categorie === c.id)} aria-pressed={categorie === c.id} onClick={() => setCategorie(c.id)}>{c.nom}</button>)}
          </div>
        )}
        {choixPeriodes.length > 0 && (
          <div role="group" aria-label="Période" className="flex flex-wrap gap-1.5">
            {choixPeriodes.map((p) => <button key={p.id} type="button" className={boutonFiche(per?.id === p.id)} aria-pressed={per?.id === p.id} onClick={() => setPeriodes((x) => ({ ...x, [sujet]: p.id }))}>{p.nom}</button>)}
          </div>
        )}
        {sujet === 'records' && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={remarquables} onChange={(e) => setRemarquables(e.target.checked)} />Montrer aussi les valeurs remarquables (2e et 3e du mois)</label>
        )}
        {sujet === 'quiz' && <>
          <div role="group" aria-label="Moment du quiz" className="flex flex-wrap gap-1.5">
            {([['question', 'Les questions'], ['reponse', 'Les réponses']] as const).map(([id, nom]) => <button key={id} type="button" className={boutonFiche(momentQuiz === id)} aria-pressed={momentQuiz === id} onClick={() => setMomentQuiz(id)}>{nom}</button>)}
          </div>
          <details data-quiz className="w-full rounded-lg border border-border bg-bg p-3 text-sm">
            <summary className="cursor-pointer font-semibold">✍️ Ajouter votre question sur un évènement marquant (elle remplace la quatrième)</summary>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <label className="font-medium sm:col-span-3">Question<input className={`${champFiche} mt-1 w-full`} maxLength={70} value={question.q} placeholder="Quel jour a-t-il neigé sur la plage ?" onChange={(e) => noterQuestion({ ...question, q: e.target.value })} /></label>
              {([0, 1, 2] as const).map((i) => <label key={i} className="font-medium">Réponse {'ABC'[i]}<input className={`${champFiche} mt-1 w-full`} maxLength={28} value={question.choix[i]} onChange={(e) => noterQuestion({ ...question, choix: question.choix.map((x, k) => (k === i ? e.target.value : x)) as QuestionPerso['choix'] })} /></label>)}
              <label className="font-medium">Bonne réponse<select className={`${champFiche} mt-1 w-full`} value={question.bonne} onChange={(e) => noterQuestion({ ...question, bonne: Number(e.target.value) as QuestionPerso['bonne'] })}>{[0, 1, 2].map((i) => <option key={i} value={i}>{'ABC'[i]}</option>)}</select></label>
              <label className="font-medium sm:col-span-2">Explication, montrée avec la réponse<input className={`${champFiche} mt-1 w-full`} maxLength={80} value={question.detail} onChange={(e) => noterQuestion({ ...question, detail: e.target.value })} /></label>
            </div>
            <button type="button" className={`${boutonFiche(false)} mt-3`} onClick={() => noterQuestion(SANS_QUESTION)}>Effacer ma question</button>
          </details>
          {jeu && (vigilance === null || (vigilance && vigilance.niveau >= 3)) && <p role="alert" className="w-full rounded-lg border-2 border-orange-500 bg-surface p-3 text-sm"><b>{vigilance ? `Le 66 est en vigilance ${vigilance.niveau === 4 ? 'rouge' : 'orange'}.` : 'Vigilance illisible.'}</b> {vigilance ? 'Ce n’est pas le moment d’un jeu.' : 'Vérifiez vigilance.meteofrance.fr avant de publier un jeu.'}</p>}
          <p className="w-full text-sm text-muted">Exportez les questions et les réponses le même jour : elles viennent des mêmes relevés, donc elles correspondent.</p>
        </>}
        {sujet === 'duel' && j && <>
          {duelMatin && vigilance === null && <p role="alert" className="w-full rounded-lg border-2 border-orange-500 bg-surface p-3 text-sm"><b>Vigilance illisible :</b> vérifiez <a href="https://vigilance.meteofrance.fr/" target="_blank" rel="noopener noreferrer" className="underline">vigilance.meteofrance.fr</a> avant de publier un duel.</p>}
          {duelMatin && vigilance && vigilance.niveau >= 3 && <p role="alert" className="w-full rounded-lg border-2 border-orange-500 bg-surface p-3 text-sm"><b>Le 66 est en vigilance {vigilance.niveau === 4 ? 'rouge' : 'orange'}.</b> Ce n’est pas le moment d’un jeu : l’affiche d’alerte est dans le Studio réseaux sociaux.</p>}
          <div role="group" aria-label="Moment" className="flex flex-wrap gap-1.5">
            {([['matin', 'Matin : les pronostics'], ['soir', 'Soir : le résultat']] as const).map(([id, nom]) => <button key={id} type="button" className={boutonFiche(duel.moment === id)} aria-pressed={duel.moment === id} onClick={() => setDuel((d) => ({ ...d, moment: id }))}>{nom}</button>)}
          </div>
          {(['a', 'b'] as const).map((c) => (
            <label key={c} className="flex items-center gap-2 text-sm font-medium">{c === 'a' ? 'Commune 1' : 'Commune 2'}
              <select className={champFiche} value={duel[c]} onChange={(e) => setDuel((d) => ({ ...d, [c]: e.target.value }))}>
                {!j.stations.some((s) => s.id === duel[c]) && <option value={duel[c]}>À choisir</option>}
                {[...j.stations].sort((x, y) => x.nom.localeCompare(y.nom, 'fr')).map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
              </select>
            </label>
          ))}
          <div role="group" aria-label="Épreuve du duel" className="flex flex-wrap gap-1.5">
            {EPREUVES_DUEL.map((e) => <button key={e.id} type="button" className={boutonFiche(duel.mesure === e.id)} aria-pressed={duel.mesure === e.id} onClick={() => setDuel((d) => ({ ...d, mesure: e.id }))}>{e.nom}</button>)}
          </div>
        </>}
        {surPeriode || duelMatin ? null : direct ? <p className="w-full text-sm text-muted">Ce sujet utilise toujours les relevés de la journée en cours.</p> : (
          <div role="group" aria-label="Jour" className="flex flex-wrap gap-1.5">
            {([['hier', 'Hier (journée complète)'], ['aujourdhui', 'Aujourd’hui (provisoire)']] as const).map(([id, nom]) => <button key={id} type="button" className={boutonFiche(quand === id)} aria-pressed={quand === id} onClick={() => setQuand(id)}>{nom}</button>)}
          </div>
        )}
        {sujet === 'ecart' && (
          <div role="group" aria-label="Type d’écart" className="flex flex-wrap gap-1.5">
            {([['maxi', 'Entre les maximales'], ['mini', 'Entre les minimales'], ['instant', 'Au même moment']] as const).map(([id, nom]) => <button key={id} type="button" className={boutonFiche(ecart === id)} aria-pressed={ecart === id} onClick={() => setEcart(id)}>{nom}</button>)}
          </div>
        )}
        {aMesure && (
          <div role="group" aria-label="Qui classer" className="flex flex-wrap gap-1.5">
            {([['stations', 'Par commune'], ['secteurs', 'Par secteur'], ['altitudes', 'Par altitude']] as const).map(([id, nom]) => <button key={id} type="button" className={boutonFiche(groupes === id)} aria-pressed={groupes === id} onClick={() => setGroupes(id)}>{nom}</button>)}
          </div>
        )}
        {avecFiltre && (
          <label className="flex items-center gap-2 text-sm font-medium">Stations
            <select className={champFiche} value={nomFiltre ? filtre : ''} onChange={(e) => setFiltre(e.target.value)}>
              <option value="">Tout le 66</option>
              <option value="h:">Sans la haute montagne</option>
              <optgroup label="Un secteur">{secteurs.map((s) => <option key={s} value={`s:${s}`}>{s}</option>)}</optgroup>
              <optgroup label="Une altitude">{classesAltitude(seuils).map((s) => <option key={s} value={`a:${s}`}>{s}</option>)}</optgroup>
            </select>
          </label>
        )}
        {avecFiltre && (groupes === 'altitudes' || filtre.startsWith('a:')) && (
          <label className="flex items-center gap-2 text-sm font-medium">Limites d’altitude (m)
            <input className={`${champFiche} w-44`} value={altitudes} onChange={(e) => setAltitudes(e.target.value)} />
          </label>
        )}
        {(aMesure || sujet === 'championnat' || sujet === 'records' || (sujet === 'tramontane' && vueVent === 'classement')) && (
          <div role="group" aria-label="Classement" className="flex flex-wrap gap-1.5">
            {[3, 5, 10].map((x) => <button key={x} type="button" className={boutonFiche(n === x)} aria-pressed={n === x} onClick={() => setN(x)}>Top {x}</button>)}
          </div>
        )}
        <div role="group" aria-label="Langue du texte" className="flex flex-wrap gap-1.5">
          {([['fr', 'Texte en français'], ['ca', 'Text en català']] as const).map(([id, nom]) => <button key={id} type="button" className={boutonFiche(langue === id)} aria-pressed={langue === id} onClick={() => setLangue(id)}>{nom}</button>)}
        </div>
        {lieu && sujet !== 'ecart' && sujet !== 'duel' && (
          <div className="flex w-full flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">📷 Photo de {lieu}</span>
            <button type="button" className={boutonFiche(avecPhoto && !!photo)} aria-pressed={avecPhoto && !!photo} disabled={!libre && perso?.lieu !== lieu} onClick={() => setAvecPhoto(true)}>Avec photo</button>
            <button type="button" className={boutonFiche(!avecPhoto || !photo)} aria-pressed={!avecPhoto || !photo} onClick={() => setAvecPhoto(false)}>Paysage dessiné</button>
            <label className="cursor-pointer rounded-lg border border-border px-3 py-1.5 font-semibold focus-within:outline-2">
              Choisir ma photo
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                createImageBitmap(f).then((image) => { setPerso({ lieu, photo: { image, credit: '' } }); setAvecPhoto(true); setErreurPhoto(''); }, () => setErreurPhoto('Cette photo ne peut pas être lue. Essayez un fichier JPG ou PNG.'));
              }} />
            </label>
          </div>
        )}
        <label className="w-full text-sm font-medium sm:w-80">
          <span className="mb-1 block">Partenaire du classement (facultatif)</span>
          <input className={`${champFiche} w-full`} value={partenaire} maxLength={40} placeholder="Nom de l’entreprise" onChange={(e) => { setPartenaire(e.target.value); try { localStorage.setItem(CLE_PARTENAIRE, e.target.value); } catch {} }} />
        </label>
      </>}
    >
      {j && (
        <section>
          <h2 className="mb-2 text-lg font-bold">Toutes les stations du 66, {jour66(j.jour)}{j.complete ? '' : ` (relevé de ${heure66(j.jusqua)}, provisoire)`}</h2>
          <div className="max-h-[32rem] max-w-4xl overflow-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Station</th><th className="p-2">Altitude</th>{COLONNES.map((c) => <th key={c.mesure} className="p-2" aria-sort={tri === c.mesure ? (c.mesure === 'tn' ? 'ascending' : 'descending') : undefined}><button type="button" className="font-bold underline-offset-2 hover:underline" onClick={() => setTri(c.mesure)}>{c.nom}{tri === c.mesure ? ' ▾' : ''}</button></th>)}</tr></thead>
              <tbody>
                {lignes.map((s) => (
                  <tr key={s.id} className="border-t border-border">
                    <td className="p-2 font-semibold">{s.nom}<span className="block text-xs font-normal text-muted">{s.secteur}</span></td>
                    <td className="p-2 tabular-nums">{s.alt != null ? `${s.alt.toLocaleString('fr-FR')} m` : '–'}</td>
                    <td className="p-2 tabular-nums">{s.tx != null ? <>{degres(s.tx)} <span className="text-xs text-muted">{heure66(s.txH)}</span></> : '–'}</td>
                    <td className="p-2 tabular-nums">{s.tn != null ? <>{degres(s.tn)} <span className="text-xs text-muted">{heure66(s.tnH)}</span></> : '–'}</td>
                    <td className="p-2 tabular-nums">{s.raf != null ? <>{ecrire66('raf', s.raf)} <span className="text-xs text-muted">{heure66(s.rafH)}</span></> : '–'}</td>
                    <td className="p-2 tabular-nums">{s.rr != null ? ecrire66('rr', s.rr) : '–'}</td>
                    <td className="p-2 tabular-nums">{s.tx != null && s.tn != null ? degres(s.tx - s.tn) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 max-w-4xl text-sm text-muted">
            Un tiret veut dire « pas mesuré », jamais zéro : toutes les stations n’ont pas d’anémomètre. Une station à qui il manque trop d’heures n’est pas classée, et un capteur manifestement en panne est écarté.
            {j.officielles ? 'Les rafales sont celles du fichier officiel de Météo-France. ' : 'Les rafales du jour, en direct, sont un peu plus faibles (environ un dixième) que la valeur officielle publiée le lendemain. '}
            L’heure affichée est la fin de l’heure pendant laquelle la valeur a été atteinte. Les stations n’ont pas toutes la même exposition au vent.
          </p>
        </section>
      )}
      <section className="mt-6 max-w-4xl text-sm text-muted">
        <h2 className="mb-1 text-base font-bold text-foreground">Comment c’est calculé</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Par secteur ou par altitude : chaque groupe est représenté par sa meilleure station du jour.</li>
          <li>Championnat : 1 point à chaque première place du jour, partagée en cas d’égalité. Un jour où trop de stations manquent n’est pas compté.</li>
          <li>Records : « Confirmé » quand Météo-France a contrôlé la valeur, « À vérifier » quand elle est trop récente ou suspecte, « Remarquable » quand elle entre dans les trois plus fortes du mois. Seules les stations qui ont au moins dix ans de mesures comptent, et les relevés comparés commencent en 1950 au plus tôt.</li>
          <li>Heures au-dessus d’un seuil : nombre d’heures pendant lesquelles au moins une rafale a atteint ce seuil.</li>
          <li>L’anémomètre du Cap Béar ne publie plus rien depuis septembre 2025 : la station ne peut pas être classée pour le vent.</li>
          <li>L’historique est mis à jour chaque matin, vers 8 h 30.</li>
        </ul>
      </section>
    </AfficheFiche>
  );
}
