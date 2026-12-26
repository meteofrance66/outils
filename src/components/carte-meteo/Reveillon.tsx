'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import { chargerCommunes } from './ChoixVilles';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { aLeurAltitude, bilanSoir, carteSoir, CIELS_SOIR, degresSoir, estNoel, ressentie, sourceSoir, sousSoir, texteSoir, titreSoir, villesCitees, type SoireePrevue } from '@/lib/carte-meteo/reveillon';
import { villesCiel } from '@/lib/carte-meteo/ciel-gris';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

interface Recu { prevue: SoireePrevue; altitudes: ReadonlyMap<string, number> }
/** Un jour ne se charge qu'une fois par page ; relu au bout de dix minutes. */
const recus = new Map<string, { a: number; p: Promise<Recu> }>();
export function chargerReveillon(jour: string): Promise<Recu> {
  const connu = recus.get(jour);
  if (connu && Date.now() - connu.a < 600_000) return connu.p;
  const p = Promise.all([lire<SoireePrevue>(`/api/reveillon/${jour ? `?jour=${jour}` : ''}`), chargerCommunes()]).then(([prevue, c]) => ({ prevue, altitudes: new Map(Object.entries(c).flatMap(([dep, l]) => l.map((v): [string, number] => [`${dep}|${v[0]}`, v[3]]))) }));
  recus.set(jour, { a: Date.now(), p });
  p.catch(() => recus.delete(jour));
  return p;
}
export function reveillonDeZone(r: Recu, dans: (dep: string) => boolean) {
  const points = r.prevue.points.filter((p) => dans(p.dep));
  const villes = villesCiel(aLeurAltitude(points, r.altitudes), VILLES_REPERES, r.altitudes).slice(0, 60);
  const bilan = bilanSoir(points, villes);
  return { points, villes: villesCitees(villes, bilan), bilan };
}

/** « Quel temps pour le réveillon ? » : ciel, température à minuit et vent des soirées du 24 et du 31 décembre (JPG, MP4, GIF). */
export default function Reveillon({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [jour, setJour] = useState('');
  const [recu, setRecu] = useState<(Recu & { cle: string }) | null>(null);
  const [erreur, setErreur] = useState('');
  const [nbVilles, setNbVilles] = useState(15);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    setErreur('');
    chargerReveillon(jour).then((r) => actif && setRecu({ cle: jour, ...r }), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [jour]);

  const donnees = useMemo(() => {
    if (!recu) return null;
    return reveillonDeZone(recu, (d) => selection.has(d));
  }, [recu, selection]);
  const bilan = donnees?.bilan;
  const jourCarte = recu?.prevue.jour ?? '';
  const dessiner = useMemo(() => {
    if (!donnees?.bilan || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carteSoir(jourCarte, donnees.points, donnees.villes, donnees.bilan, lieu), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [donnees, jourCarte, contours, terres, selection, boite, nbVilles, lieu]);
  const prevue = recu?.prevue;
  const vide = donnees && !bilan ? 'Pas de prévision dans cette zone. Choisissez une zone plus grande.' : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner && recu?.cle === jour}
      titre={bilan ? titreSoir(jourCarte, bilan, lieu) : ''}
      sous={prevue ? sousSoir(jourCarte, lieu) : ''}
      source={prevue ? sourceSoir(prevue) : ''}
      nom={prevue ? `reveillon ${niveau === 'france' ? 'france' : lieu} ${prevue.jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={prevue && bilan ? texteSoir(prevue, bilan, lieu, donnees.villes.slice(0, nbVilles)) : ''}
      reglages={prevue && <>
        {prevue.jours.length > 1 && <div role="group" aria-label="Soirée" className="flex w-full flex-wrap gap-1.5">
          {prevue.jours.map((j) => <button key={j} type="button" className={boutonFiche(prevue.jour === j)} aria-pressed={prevue.jour === j} onClick={() => setJour(j)}>{estNoel(j) ? 'Réveillon de Noël' : 'Réveillon du Nouvel An'}</button>)}
        </div>}
        <label className="text-sm font-medium">
          <span className="mb-1 block">Villes sur la carte</span>
          <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} villes</option>)}
          </select>
        </label>
      </>}
    >
      {bilan && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville</th><th className="p-2">Ciel</th><th className="p-2">À minuit</th><th className="p-2">Ressenti avec le vent</th><th className="p-2">Rafale</th></tr></thead>
            <tbody>
              {donnees.villes.slice(0, 40).map((v) => (
                <tr key={`${v.dep}${v.nom}`} className="border-t border-border">
                  <td className="p-2">{v.nom} ({v.dep})</td>
                  <td className="p-2 font-semibold">{CIELS_SOIR[v.ciel].nom}</td>
                  <td className="p-2">{degresSoir(v.minuit)}</td>
                  <td className="p-2">{degresSoir(ressentie(v.minuit, v.vent))}</td>
                  <td className="p-2">{v.rafale} km/h</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Le ciel est celui de la soirée, de 19 h à 1 h : « pluie » ou « neige » dès qu’il en tombe un demi-millimètre. La température est celle de minuit, ramenée à l’altitude de la commune, la rafale la plus forte de la soirée. Jusqu’à quatre jours avant, la
        carte suit le Centre européen (CEP) : c’est une tendance, qui peut changer. Ensuite elle passe toute seule à ARPEGE puis à AROME, les modèles de Météo-France, plus précis.
      </p>
    </AfficheFiche>
  );
}
