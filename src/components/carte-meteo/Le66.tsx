'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { lire } from './ChoixStation';
import { classement, degres, ecrire66, fiche66, heure66, jour66, SUJETS_66, type IdSujet66, type Jour66, type Journee66, type Mesure66, type TypeEcart } from '@/lib/carte-meteo/le66';
import { dessinateur66, type Photo66 } from '@/lib/carte-meteo/le66-dessin';
import { PHOTOS_66 } from '@/lib/carte-meteo/le66-photos';

const CLE_PARTENAIRE = 'le66-partenaire';
const COLONNES: { mesure: Mesure66; nom: string }[] = [{ mesure: 'tx', nom: 'Maximale' }, { mesure: 'tn', nom: 'Minimale' }, { mesure: 'raf', nom: 'Rafale' }, { mesure: 'rr', nom: 'Pluie' }, { mesure: 'amplitude', nom: 'Amplitude' }];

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

  useEffect(() => {
    try { setPartenaire(localStorage.getItem(CLE_PARTENAIRE) ?? ''); } catch {}
  }, []);
  // Le réveil, le réchauffement et le refroidissement se comparent aux relevés du moment : journée en cours.
  const direct = sujet === 'reveil' || sujet === 'chauffe' || sujet === 'refroidit';
  const voulu: Jour66 = direct ? 'aujourdhui' : quand;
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

  const j = recu?.quand === voulu ? recu.j : null;
  const fiche = useMemo(() => (j ? fiche66(j, sujet, { n, ecart }) : null), [j, sujet, n, ecart]);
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
  const attente = avecPhoto && !fiche?.ecart && !!libre && !photo && !erreurPhoto;
  const dessiner = useMemo(() => (fiche && !attente ? dessinateur66(fiche, { photo, partenaire: partenaire.trim() }) : null), [fiche, attente, photo, partenaire]);
  const lignes = useMemo(() => {
    if (!j) return [];
    const ordre = classement(j.stations, tri).map((x) => x.s);
    return [...ordre, ...j.stations.filter((s) => !ordre.includes(s))];
  }, [j, tri]);
  const vide = j && !fiche ? (sujet === 'chauffe' ? 'Aucune station ne s’est réchauffée par rapport à hier à la même heure.' : sujet === 'refroidit' ? 'Aucune station ne s’est refroidie par rapport à hier à la même heure.' : 'Pas assez de relevés pour ce sujet en ce moment.') : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={fiche?.titre ?? ''}
      sous={fiche?.sous ?? ''}
      source={fiche ? `Source : Météo-France, ${fiche.mesurees ? `${fiche.mesurees} stations du 66` : 'stations du 66'}. ${fiche.provisoire ? 'Relevés provisoires, journée en cours.' : 'Relevés non encore validés, de 0 h à 24 h.'}` : ''}
      nom={j ? `le 66 ${sujet} ${j.jour}` : ''}
      logoId=""
      sansHabillage
      erreur={erreur || vide || erreurPhoto}
      texte={fiche ? (langue === 'fr' ? fiche.texte : fiche.texteCa) : ''}
      reglages={<>
        <div role="group" aria-label="Sujet" className="flex w-full flex-wrap gap-1.5">
          {SUJETS_66.map((s) => <button key={s.id} type="button" className={boutonFiche(sujet === s.id)} aria-pressed={sujet === s.id} onClick={() => setSujet(s.id)}>{s.nom}</button>)}
        </div>
        {direct ? <p className="w-full text-sm text-muted">Ce sujet utilise toujours les relevés de la journée en cours.</p> : (
          <div role="group" aria-label="Jour" className="flex flex-wrap gap-1.5">
            {([['hier', 'Hier (journée complète)'], ['aujourdhui', 'Aujourd’hui (provisoire)']] as const).map(([id, nom]) => <button key={id} type="button" className={boutonFiche(quand === id)} aria-pressed={quand === id} onClick={() => setQuand(id)}>{nom}</button>)}
          </div>
        )}
        {sujet === 'ecart' && (
          <div role="group" aria-label="Type d’écart" className="flex flex-wrap gap-1.5">
            {([['maxi', 'Entre les maximales'], ['mini', 'Entre les minimales'], ['instant', 'Au même moment']] as const).map(([id, nom]) => <button key={id} type="button" className={boutonFiche(ecart === id)} aria-pressed={ecart === id} onClick={() => setEcart(id)}>{nom}</button>)}
          </div>
        )}
        {SUJETS_66.find((s) => s.id === sujet)?.mesure && (
          <div role="group" aria-label="Classement" className="flex flex-wrap gap-1.5">
            {[3, 5, 10].map((x) => <button key={x} type="button" className={boutonFiche(n === x)} aria-pressed={n === x} onClick={() => setN(x)}>Top {x}</button>)}
          </div>
        )}
        <div role="group" aria-label="Langue du texte" className="flex flex-wrap gap-1.5">
          {([['fr', 'Texte en français'], ['ca', 'Text en català']] as const).map(([id, nom]) => <button key={id} type="button" className={boutonFiche(langue === id)} aria-pressed={langue === id} onClick={() => setLangue(id)}>{nom}</button>)}
        </div>
        {lieu && sujet !== 'ecart' && (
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
            L’heure affichée est la fin de l’heure pendant laquelle la valeur a été atteinte. Les stations n’ont pas toutes la même exposition au vent.
          </p>
        </section>
      )}
    </AfficheFiche>
  );
}
