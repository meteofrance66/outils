'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import { chargerCommunes } from './ChoixVilles';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurAnnees, type CarteAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import {
  bilanChaleur, bilanFissures, bilanPrevision, carteChaleur, carteFissures, cartePrevision, dedans, fissureEn, LOGEMENTS, maillesDeZone, NOMS_FISSURES, sourceChaleur, sourceFissures, sourcePrevision,
  sousChaleur, sousFissures, sousPrevision, texteChaleur, texteFissures, textePrevision, titreChaleur, titreFissures, titrePrevision, villesDeZone,
  type EtatLogements, type FichierChaleur, type FichierFissures, type FichierPrevision, type GrilleLogements, type Logement,
} from '@/lib/carte-meteo/logements';
import { joursEnClair } from '@/lib/carte-meteo/soleil-week-end';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

type Communes = Awaited<ReturnType<typeof chargerCommunes>>;
interface Fond { grille: GrilleLogements; communes: Communes }
type Reponse = EtatLogements & { fissures?: FichierFissures; chaleur?: FichierChaleur; prevision?: FichierPrevision | null };
/** Chaque réponse ne se charge qu'une fois par page ; relue au bout d'une demi-heure. */
const recus = new Map<string, { a: number; p: Promise<unknown> }>();
function garder<T>(cle: string, charger: () => Promise<T>): Promise<T> {
  const connu = recus.get(cle);
  if (connu && Date.now() - connu.a < 1_800_000) return connu.p as Promise<T>;
  const p = charger();
  recus.set(cle, { a: Date.now(), p });
  p.catch(() => recus.delete(cle));
  return p;
}
const chargerFond = () => garder('fond', () => Promise.all([lire<GrilleLogements>('/api/logements/?carte=grille'), chargerCommunes()]).then(([grille, communes]): Fond => ({ grille, communes })));
const chargerCarte = (requete: string) => garder(requete, () => lire<Reponse>(`/api/logements/?carte=${requete}`));
export type RecuLogements = Fond & { reponse: Reponse };
export const chargerLogements = (requete: string): Promise<RecuLogements> => Promise.all([chargerFond(), chargerCarte(requete)]).then(([f, reponse]) => ({ ...f, reponse }));
export function logementsDeZone(f: Fond, dans: (dep: string) => boolean) {
  const mailles = maillesDeZone(f.grille, dans);
  return { mailles, villes: villesDeZone(mailles, VILLES_REPERES, f.communes, dans) };
}

interface PropsCarte { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }
function useLogements(zone: PropsCarte['zone'], requete: string) {
  const [recu, setRecu] = useState<(RecuLogements & { requete: string }) | null>(null);
  const [erreur, setErreur] = useState('');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const z = useZoneAffiche(zone, contours);
  const { selection, boite } = z;
  useEffect(() => {
    let actif = true;
    setErreur('');
    chargerLogements(requete).then((r) => actif && setRecu({ requete, ...r }), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [requete]);
  const grille = recu?.grille;
  const communes = recu?.communes;
  const lieux = useMemo(() => (grille && communes ? logementsDeZone({ grille, communes }, (d) => selection.has(d)) : null), [grille, communes, selection]);
  const fond = useMemo(
    () => (contours.length && terres.anneaux.length ? { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } : null),
    [contours, terres, selection, boite],
  );
  return { ...z, recu, erreur, lieux, fond, aJour: recu?.requete === requete };
}
const useDessin = (carte: Omit<CarteAnnees, 'nbVilles' | 'fond'> | null, fond: CarteAnnees['fond'] | null, nbVilles: number) =>
  useMemo(() => (carte && fond ? dessinateurAnnees({ ...carte, nbVilles, fond }) : null), [carte, fond, nbVilles]);

function ChoixNombre({ n, choisir }: { n: number; choisir: (n: number) => void }) {
  return (
    <label className="text-sm font-medium">
      <span className="mb-1 block">Villes sur la carte</span>
      <select className={champFiche} value={n} onChange={(e) => choisir(Number(e.target.value))}>
        {[10, 15, 20, 30].map((k) => <option key={k} value={k}>{k} villes</option>)}
      </select>
    </label>
  );
}
function ChoixAnnee({ nom, valeur, de, a, choisir }: { nom: string; valeur: string; de: number; a: number; choisir: (v: string) => void }) {
  return (
    <label className="text-sm font-medium">
      <span className="mb-1 block">{nom}</span>
      <select className={champFiche} value={valeur} onChange={(e) => choisir(e.target.value)}>
        <option value="" disabled>Choisir</option>
        {Array.from({ length: a - de + 1 }, (_, k) => String(a - k)).map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
    </label>
  );
}
function Tableau({ tetes, lignes }: { tetes: string[]; lignes: (string | number)[][] }) {
  return (
    <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-surface text-left"><tr>{tetes.map((t) => <th key={t} className="p-2">{t}</th>)}</tr></thead>
        <tbody>
          {lignes.map((l) => <tr key={String(l[0])} className="border-t border-border">{l.map((c, i) => <td key={i} className={`p-2 ${i === 1 ? 'font-semibold' : ''}`}>{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

/** « Fissures des maisons » : sols argileux et sécheresse rare (JPG, MP4, GIF). */
export function Fissures({ zone, logoId, miniature }: PropsCarte) {
  const [quand, setQuand] = useState('recent');
  const [nb, setNb] = useState(15);
  const { recu, erreur, lieux, fond, aJour, lieu, niveau } = useLogements(zone, `fissures&quand=${quand}`);
  const f = recu?.reponse.fissures;
  const donnees = useMemo(() => {
    if (!recu || !f || !lieux) return null;
    const bilan = bilanFissures(recu.grille, f, lieux.mailles, lieux.villes);
    return bilan && { bilan, carte: carteFissures(recu.grille, f, lieux.mailles, lieux.villes, bilan, lieu) };
  }, [recu, f, lieux, lieu]);
  const dessiner = useDessin(donnees?.carte ?? null, fond, nb);
  const b = donnees?.bilan;
  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner && aJour}
      titre={b ? titreFissures(b, lieu) : ''}
      sous={b && f ? sousFissures(f, b, lieu) : ''}
      source={sourceFissures()}
      nom={f ? `fissures maisons ${niveau === 'france' ? 'france' : lieu} ${f.au}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (f && lieux && !b ? 'Pas de donnée dans cette zone. Choisissez une zone plus grande.' : '')}
      texte={b && f ? texteFissures(recu.grille, f, b, lieu, lieux!.villes.slice(0, nb)) : ''}
      reglages={recu && <>
        <div role="group" aria-label="Période" className="flex flex-wrap items-end gap-1.5">
          <button type="button" className={boutonFiche(quand === 'recent')} aria-pressed={quand === 'recent'} onClick={() => setQuand('recent')}>3 derniers mois</button>
          <button type="button" className={boutonFiche(quand === String(recu.reponse.ete))} aria-pressed={quand === String(recu.reponse.ete)} onClick={() => setQuand(String(recu.reponse.ete))}>Été {recu.reponse.ete}</button>
        </div>
        <ChoixAnnee nom="Un autre été" valeur={quand === 'recent' ? '' : quand} de={recu.reponse.premiere} a={recu.reponse.ete} choisir={setQuand} />
        <ChoixNombre n={nb} choisir={setNb} />
      </>}
    >
      {b && f && <Tableau tetes={['Ville', 'Risque estimé', 'Sol argileux autour', 'Eau dans le sol', 'Rang de sécheresse']} lignes={lieux!.villes.slice(0, 40).map((v) => [`${v.nom} (${v.dep})`, NOMS_FISSURES[fissureEn(recu.grille, f, v.i)], `${Math.min(100, recu.grille.forte[v.i] + recu.grille.moyenne[v.i])} %`, `${Math.max(0, Math.round(f.v[v.i] / 10))} %`, `${f.r[v.i] + 1}${f.r[v.i] ? 'e' : 'er'} sur ${f.n + 1}`])} />}
      <p className="max-w-3xl text-sm text-muted">
        Comment lire la carte : le risque monte quand deux choses se combinent, un sol argileux et une sécheresse rare. L’argile se rétracte en séchant, puis gonfle avec la pluie : le terrain bouge et les murs peuvent se fissurer. Un sol est
        compté comme argileux quand au moins 30 % du carré de 8 km est en exposition moyenne ou forte sur la carte officielle du BRGM, en vigueur depuis le 1er juillet 2026. La sécheresse est l’humidité du sol sur trois mois, comparée aux
        mêmes dates depuis 1959 : rare à partir d’une fois sur 5, très rare au-delà d’une fois sur 25. C’est une estimation calculée : elle ne dit pas qu’une maison est abîmée et ne vaut pas reconnaissance de catastrophe naturelle, décidée
        commune par commune. Pour un terrain précis, voir le site Géorisques.
      </p>
    </AfficheFiche>
  );
}

/** « Surchauffe des logements » : jours à plus de 26°C dedans, année par année, et prévision (JPG, MP4, GIF). */
export function Surchauffe({ zone, logoId, miniature }: PropsCarte) {
  // De juin à septembre, la prévision d'abord.
  const [quand, setQuand] = useState(() => ([5, 6, 7, 8].includes(new Date().getMonth()) ? 'prevision' : 'annee'));
  const [jour, setJour] = useState(0);
  const [logement, setLogement] = useState<Logement>('ordinaire');
  const [nb, setNb] = useState(15);
  const { recu, erreur, lieux, fond, aJour, lieu, niveau } = useLogements(zone, quand === 'prevision' ? 'prevision' : `chaleur&quand=${quand}`);
  const c = recu?.reponse.chaleur;
  const p = recu?.reponse.prevision;
  const k = p ? Math.min(jour, p.jours.length - 1) : 0;
  const donnees = useMemo(() => {
    if (!lieux) return null;
    const { mailles, villes } = lieux;
    if (c) {
      const b = bilanChaleur(c, logement, mailles, villes);
      return b && { titre: titreChaleur(c, b), sous: sousChaleur(c, b, logement, lieu), source: sourceChaleur(logement), carte: carteChaleur(c, logement, mailles, villes, b, lieu), texte: texteChaleur(c, b, logement, lieu, villes.slice(0, nb)), nom: String(c.annee) };
    }
    const b = p && bilanPrevision(p, k, logement, mailles, villes);
    return b ? { titre: titrePrevision(b, lieu), sous: sousPrevision(p, k, logement, lieu), source: sourcePrevision(p, logement), carte: cartePrevision(p, k, logement, mailles, villes, b, lieu), texte: textePrevision(p, k, logement, b, lieu, villes.slice(0, nb)), nom: p.jours[k] } : null;
  }, [lieux, c, p, k, logement, lieu, nb]);
  const dessiner = useDessin(donnees?.carte ?? null, fond, nb);
  const derniere = recu ? Number(recu.reponse.fin.slice(0, 4)) : 0;
  const annee = quand === 'annee' ? String(derniere) : quand;
  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner && aJour}
      titre={donnees?.titre ?? ''}
      sous={donnees?.sous ?? ''}
      source={donnees?.source ?? ''}
      nom={donnees ? `surchauffe logements ${niveau === 'france' ? 'france' : lieu} ${donnees.nom}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (recu && aJour && !c && !p ? 'Prévision momentanément indisponible. La carte par année reste disponible.' : lieux && (c || p) && !donnees ? 'Pas de donnée dans cette zone. Choisissez une zone plus grande.' : '')}
      texte={donnees?.texte ?? ''}
      reglages={recu && <>
        <div role="group" aria-label="Période" className="flex flex-wrap items-end gap-1.5">
          <button type="button" className={boutonFiche(annee === String(derniere))} aria-pressed={annee === String(derniere)} onClick={() => setQuand('annee')}>Année {derniere}</button>
          <button type="button" className={boutonFiche(quand === 'prevision')} aria-pressed={quand === 'prevision'} onClick={() => setQuand('prevision')}>Prochains jours</button>
        </div>
        <ChoixAnnee nom="Une autre année" valeur={quand === 'prevision' ? '' : annee} de={recu.reponse.premiere} a={derniere} choisir={setQuand} />
        <label className="text-sm font-medium">
          <span className="mb-1 block">Logement, sans climatisation</span>
          <select className={champFiche} value={logement} onChange={(e) => setLogement(e.target.value as Logement)}>
            {LOGEMENTS.map((l) => <option key={l.id} value={l.id}>{l.nom}</option>)}
          </select>
        </label>
        <ChoixNombre n={nb} choisir={setNb} />
        {p && (
          <div role="group" aria-label="Jour" className="flex w-full flex-wrap gap-1.5">
            {p.jours.map((j, i) => <button key={j} type="button" className={boutonFiche(i === k)} aria-pressed={i === k} onClick={() => setJour(i)}>{joursEnClair([j])}</button>)}
          </div>
        )}
      </>}
    >
      {c && lieux && <Tableau tetes={['Ville', 'Logement ordinaire', 'Sous un toit mal isolé', 'Année normale (ordinaire, toit)']} lignes={lieux.villes.slice(0, 40).map((v) => [`${v.nom} (${v.dep})`, `${c.b[v.i]} j`, `${c.a[v.i]} j`, `${Math.round(c.normale.b[v.i] / 10)} j, ${Math.round(c.normale.a[v.i] / 10)} j`])} />}
      {p && lieux && <Tableau tetes={['Ville', 'Logement ordinaire', 'Sous un toit mal isolé']} lignes={lieux.villes.slice(0, 40).map((v) => [`${v.nom} (${v.dep})`, ...(['ordinaire', 'toit'] as const).map((l) => { const t = dedans(p.m[k][v.i], l); return t < 26 ? 'pas de surchauffe' : `${t}°C`; })])} />}
      <p className="max-w-3xl text-sm text-muted">
        Comment c’est calculé : les murs gardent la chaleur plusieurs jours. On prend donc la moyenne de la température dehors, jour et nuit, sur les derniers jours (méthode de la norme européenne EN 16798-1), puis on ajoute la chaleur du soleil,
        des appareils et des habitants : 2°C dans un logement ordinaire, 4°C sous un toit mal isolé. Ces deux nombres sont des hypothèses. Un jour est compté quand le résultat atteint 26°C, seuil au-dessus duquel on dort mal. C’est une
        estimation, pas une mesure : un logement bien isolé, avec des volets, reste plus frais ; en centre-ville, la nuit est souvent plus chaude. La carte ne remplace pas la vigilance canicule de Météo-France. « Normale » : moyenne 1991-2020.
      </p>
    </AfficheFiche>
  );
}
