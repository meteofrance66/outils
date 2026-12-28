'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import { chargerCommunes } from './ChoixVilles';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { bilanZero, carteZero, gelAuSommet, lieuxZero, sourceZero, sousZero, texteZero, titreZero, type ZeroPrevu } from '@/lib/carte-meteo/altitude-zero';
import { dessinateurAnnees, type CarteAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { villesCiel } from '@/lib/carte-meteo/ciel-gris';
import { arrondiNuit, bilanNuit, carteNuit, CLASSES_NUIT, classeNuit, conseilNuit, nuitEnClair, sourceNuit, sousNuit, texteNuit, titreNuit, type NuitPrevue } from '@/lib/carte-meteo/confort-nuit';
import { joursEnClair } from '@/lib/carte-meteo/soleil-week-end';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

type Api = 'altitude-zero' | 'confort-nuit';
interface Recu<P> { prevue: P; altitudes: ReadonlyMap<string, number> }
/** Un jour ne se charge qu'une fois par page ; relu au bout de dix minutes. */
const recus = new Map<string, { a: number; p: Promise<unknown> }>();
function charger<P>(api: Api, jour: string): Promise<Recu<P>> {
  const cle = `${api}|${jour}`;
  const connu = recus.get(cle);
  if (connu && Date.now() - connu.a < 600_000) return connu.p as Promise<Recu<P>>;
  const p = Promise.all([lire<P>(`/api/${api}/${jour ? `?jour=${jour}` : ''}`), chargerCommunes()]).then(([prevue, c]): Recu<P> => ({ prevue, altitudes: new Map(Object.entries(c).flatMap(([dep, l]) => l.map((v): [string, number] => [`${dep}|${v[0]}`, v[3]]))) }));
  recus.set(cle, { a: Date.now(), p });
  p.catch(() => recus.delete(cle));
  return p;
}
export const chargerZero = () => charger<ZeroPrevu>('altitude-zero', '');
export const chargerNuit = () => charger<NuitPrevue>('confort-nuit', '');
export function zeroDeZone(r: Recu<ZeroPrevu>, dans: (dep: string) => boolean) {
  const points = r.prevue.points.filter((p) => dans(p.dep));
  const lieux = lieuxZero(points, villesCiel(points, VILLES_REPERES, r.altitudes), dans);
  return { points, lieux, bilan: bilanZero(points, lieux) };
}
export function nuitDeZone(r: Recu<NuitPrevue>, dans: (dep: string) => boolean) {
  const points = r.prevue.points.filter((p) => dans(p.dep));
  const villes = villesCiel(points, VILLES_REPERES, r.altitudes).filter((v) => !v.cielSeul);
  return { points, villes, bilan: bilanNuit(points, villes.slice(0, 20)) };
}

interface PropsCarte { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }
function usePrevision<P>(api: Api, zone: PropsCarte['zone']) {
  const [jour, setJour] = useState('');
  const [nb, setNb] = useState(15);
  const [recu, setRecu] = useState<(Recu<P> & { cle: string }) | null>(null);
  const [erreur, setErreur] = useState('');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const z = useZoneAffiche(zone, contours);
  const { selection, boite } = z;
  useEffect(() => {
    let actif = true;
    setErreur('');
    charger<P>(api, jour).then((r) => actif && setRecu({ cle: jour, ...r }), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [api, jour]);
  const fond = useMemo(
    () => (contours.length && terres.anneaux.length ? { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } : null),
    [contours, terres, selection, boite],
  );
  return { ...z, setJour, nb, setNb, recu, erreur, fond, aJour: recu?.cle === jour };
}
const useDessin = (carte: Omit<CarteAnnees, 'nbVilles' | 'fond'> | null, fond: CarteAnnees['fond'] | null, nbVilles: number) =>
  useMemo(() => (carte && fond ? dessinateurAnnees({ ...carte, nbVilles, fond }) : null), [carte, fond, nbVilles]);

function Reglages({ jours, jour, nom, choisir, nb, setNb, lieux }: { jours: string[]; jour: string; nom: (j: string) => string; choisir: (j: string) => void; nb: number; setNb: (n: number) => void; lieux: string }) {
  return (
    <>
      <div role="group" aria-label="Jour" className="flex w-full flex-wrap gap-1.5">
        {jours.map((j) => <button key={j} type="button" className={boutonFiche(jour === j)} aria-pressed={jour === j} onClick={() => choisir(j)}>{nom(j)}</button>)}
      </div>
      <label className="text-sm font-medium">
        <span className="mb-1 block">{lieux} sur la carte</span>
        <select className={champFiche} value={nb} onChange={(e) => setNb(Number(e.target.value))}>
          {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} {lieux.toLowerCase()}</option>)}
        </select>
      </label>
    </>
  );
}
function Tableau({ tetes, lignes }: { tetes: string[]; lignes: ReactNode[][] }) {
  return (
    <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-surface text-left"><tr>{tetes.map((t) => <th key={t} className="p-2">{t}</th>)}</tr></thead>
        <tbody>{lignes.map((l) => <tr key={String(l[0])} className="border-t border-border">{l.map((c, i) => <td key={i} className={`p-2 ${i === 1 ? 'font-semibold' : ''}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
const VIDE = 'Pas de prévision dans cette zone. Choisissez une zone plus grande.';

/** « À quelle altitude gèle-t-il ? » : altitude du 0°C et gel aux sommets (JPG, MP4, GIF). */
export function AltitudeZero({ zone, logoId, miniature }: PropsCarte) {
  const { selection, lieu, niveau, setJour, nb, setNb, recu, erreur, fond, aJour } = usePrevision<ZeroPrevu>('altitude-zero', zone);
  const d = useMemo(() => {
    const x = recu && zeroDeZone(recu, (dep) => selection.has(dep));
    return x && { ...x, carte: x.bilan && carteZero(x.points, x.lieux, x.bilan) };
  }, [recu, selection]);
  const dessiner = useDessin(d?.carte ?? null, fond, nb);
  const z = recu?.prevue;
  const b = d?.bilan;
  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner && aJour}
      titre={b ? titreZero(b) : ''}
      sous={z ? sousZero(z, lieu) : ''}
      source={z ? sourceZero(z) : ''}
      nom={z ? `altitude du 0 degre ${niveau === 'france' ? 'france' : lieu} ${z.jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (d && !b ? VIDE : '')}
      texte={z && b ? texteZero(z, b, lieu, d.lieux.slice(0, nb)) : ''}
      reglages={z && <Reglages jours={z.jours} jour={z.jour} nom={(j) => joursEnClair([j])} choisir={setJour} nb={nb} setNb={setNb} lieux="Lieux" />}
    >
      {b && <Tableau tetes={['Lieu', '0°C à 13 h', 'Dans la journée', 'Au sommet']} lignes={d.lieux.slice(0, 40).map((l) => [l.sommet == null ? l.nom : `${l.nom}, ${l.sommet} m`, `${Math.round(l.midi / 100) * 100} m`, `${Math.round(l.min / 100) * 100} à ${Math.round(l.max / 100) * 100} m`, gelAuSommet(l) || '–'])} />}
      <p className="max-w-3xl text-sm text-muted">
        Comment lire la carte : plus on monte, plus l’air est froid. Le chiffre est l’altitude où la température de l’air passe sous 0°C, à 13 h. Au-dessus, il gèle ; un sommet plus haut que ce chiffre est donc dans le gel. Le chiffre est arrondi à la centaine et peut varier de 200 m. Attention : la nuit, par temps calme, l’air froid
        s’accumule dans les vallées et les plaines. Il peut alors geler au sol même si le 0°C est affiché à 2000 m. Pour savoir où la neige tombe, voir la carte « Limite pluie-neige » : la neige descend environ 300 m plus bas que le 0°C.
      </p>
    </AfficheFiche>
  );
}

/** « Dormir fenêtre ouverte ? » : température de la nuit et confort du sommeil (JPG, MP4, GIF). */
export function ConfortNuit({ zone, logoId, miniature }: PropsCarte) {
  const { selection, lieu, niveau, setJour, nb, setNb, recu, erreur, fond, aJour } = usePrevision<NuitPrevue>('confort-nuit', zone);
  const d = useMemo(() => {
    const x = recu && nuitDeZone(recu, (dep) => selection.has(dep));
    return x && { ...x, carte: x.bilan && carteNuit(x.points, x.villes, x.bilan, lieu) };
  }, [recu, selection, lieu]);
  const dessiner = useDessin(d?.carte ?? null, fond, nb);
  const n = recu?.prevue;
  const b = d?.bilan;
  const degres = (t: number) => `${arrondiNuit(t)}°C`.replace('-', '−');
  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner && aJour}
      titre={b ? titreNuit(b, lieu) : ''}
      sous={n ? sousNuit(n, lieu) : ''}
      source={n ? sourceNuit(n) : ''}
      nom={n ? `confort de la nuit ${niveau === 'france' ? 'france' : lieu} ${n.jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (d && !b ? VIDE : '')}
      texte={n && b ? texteNuit(n, b, lieu, d.villes.slice(0, nb)) : ''}
      reglages={n && <Reglages jours={n.jours} jour={n.jour} nom={nuitEnClair} choisir={setJour} nb={nb} setNb={setNb} lieux="Villes" />}
    >
      {b && <Tableau tetes={['Ville', 'Au plus frais', 'Vers 23 h', 'Nuit', 'Pour dormir']} lignes={d.villes.slice(0, 40).map((v) => [`${v.nom} (${v.dep})`, degres(v.mini), degres(v.coucher), CLASSES_NUIT[classeNuit(v.mini)].mot, conseilNuit(v)])} />}
      <p className="max-w-3xl text-sm text-muted">
        Comment lire la carte : la couleur donne la température dehors au moment le plus frais, entre 22 h et 8 h. À partir de 20°C, on parle de « nuit tropicale » : le corps récupère mal, et le logement ne se rafraîchit presque plus. Les autres limites (0, 10, 16 et 24°C) sont des repères de la carte. « Air lourd » veut dire que l’air est très humide
        (point de rosée de 18°C ou plus en moyenne) : la chaleur est alors plus pénible. En centre-ville, les murs et le bitume rendent la chaleur la nuit : il peut y faire quelques degrés de plus. La carte ne remplace pas la vigilance canicule de Météo-France.
      </p>
    </AfficheFiche>
  );
}
