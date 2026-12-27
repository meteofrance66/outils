'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import { chargerCommunes } from './ChoixVilles';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { bilanBrouillard, boutonMoment, lieuxBrouillard, carteBrouillard, ecrireVisibilite, heuresBrouillard, nomBrouillard, sourceBrouillard, sousBrouillard, texteBrouillard, titreBrouillard, type BrouillardPrevu } from '@/lib/carte-meteo/brouillard';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { villesCiel } from '@/lib/carte-meteo/ciel-gris';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

interface Recu { prevu: BrouillardPrevu; altitudes: ReadonlyMap<string, number> }
/** Un moment ne se charge qu'une fois par page ; relu au bout de dix minutes. */
const recus = new Map<string, { a: number; p: Promise<Recu> }>();
export function chargerBrouillard(quand: string): Promise<Recu> {
  const connu = recus.get(quand);
  if (connu && Date.now() - connu.a < 600_000) return connu.p;
  const p = Promise.all([lire<BrouillardPrevu>(`/api/brouillard/${quand ? `?quand=${quand}` : ''}`), chargerCommunes()]).then(([prevu, c]) => ({ prevu, altitudes: new Map(Object.entries(c).flatMap(([dep, l]) => l.map((v): [string, number] => [`${dep}|${v[0]}`, v[3]]))) }));
  recus.set(quand, { a: Date.now(), p });
  p.catch(() => recus.delete(quand));
  return p;
}
export function brouillardDeZone(r: Recu, dans: (dep: string) => boolean, niveau: ReturnType<typeof useZoneAffiche>['niveau']) {
  const points = r.prevu.points.filter((p) => dans(p.dep));
  // Altitude vraie de la commune : le modèle calcule trop haut ou trop bas dans les vallées étroites.
  const surs = points.flatMap((p) => {
    const altVille = r.altitudes.get(`${p.dep}|${p.nom}`);
    return altVille == null || Math.abs(altVille - p.alt) > 250 ? [] : [{ ...p, altVille }];
  });
  const villes = lieuxBrouillard(surs, villesCiel(points, VILLES_REPERES, r.altitudes), niveau === 'france' ? 0.9 : niveau === 'region' ? 0.25 : 0.09, niveau === 'france' ? 8000 : niveau === 'region' ? 1500 : 400);
  return { points, villes, bilan: bilanBrouillard(points, villes.slice(0, 20)) };
}

/** « Brouillard : où verra-t-on mal ? » : visibilité la plus faible du matin ou de la soirée (JPG, MP4, GIF). */
export default function Brouillard({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [quand, setQuand] = useState('');
  const [recu, setRecu] = useState<(Recu & { cle: string }) | null>(null);
  const [erreur, setErreur] = useState('');
  const [nbVilles, setNbVilles] = useState(15);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    setErreur('');
    chargerBrouillard(quand).then((r) => actif && setRecu({ cle: quand, ...r }), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [quand]);

  const donnees = useMemo(() => (recu ? brouillardDeZone(recu, (d) => selection.has(d), niveau) : null), [recu, selection, niveau]);
  const bilan = donnees?.bilan;
  const dessiner = useMemo(() => {
    if (!donnees?.bilan || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carteBrouillard(donnees.points, donnees.villes, donnees.bilan, lieu), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [donnees, contours, terres, selection, boite, nbVilles, lieu]);
  const prevu = recu?.prevu;
  const vide = donnees && !bilan ? 'Pas de prévision dans cette zone. Choisissez une zone plus grande.' : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner && recu?.cle === quand}
      titre={bilan ? titreBrouillard(bilan, lieu) : ''}
      sous={prevu ? sousBrouillard(prevu, lieu) : ''}
      source={prevu ? sourceBrouillard(prevu) : ''}
      nom={prevu ? `brouillard ${niveau === 'france' ? 'france' : lieu} ${prevu.cle}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={prevu && bilan ? texteBrouillard(prevu, bilan, lieu, donnees.villes.slice(0, 40)) : ''}
      reglages={prevu && <>
        <div role="group" aria-label="Moment" className="flex w-full flex-wrap gap-1.5">
          {prevu.choix.map((c) => <button key={c.cle} type="button" className={boutonFiche(prevu.cle === c.cle)} aria-pressed={prevu.cle === c.cle} onClick={() => setQuand(c.cle)}>{boutonMoment(c)}</button>)}
        </div>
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
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville</th><th className="p-2">Prévision</th><th className="p-2">Visibilité la plus faible</th><th className="p-2">Heures de brouillard</th></tr></thead>
            <tbody>
              {donnees.villes.slice(0, 40).map((v) => (
                <tr key={`${v.dep}${v.nom}`} className="border-t border-border">
                  <td className="p-2">{v.nom} ({v.dep})</td>
                  <td className="p-2 font-semibold">{nomBrouillard(v)}</td>
                  <td className="p-2">{ecrireVisibilite(v.metres)}</td>
                  <td className="p-2">{heuresBrouillard(v) || '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        On parle de brouillard quand on voit à moins d’un kilomètre, et de brouillard épais à moins de 200 m. La carte montre le pire moment de la matinée (4 h à 11 h) ou de la soirée (17 h à 23 h). La visibilité vient du modèle européen HARMONIE, de l’institut météo des Pays-Bas : les fichiers de prévision de Météo-France que nous recevons ne la donnent pas.
        C’est l’une des prévisions les plus difficiles : le brouillard peut toucher un vallon et épargner le village voisin. En montagne, il s’agit souvent de nuages accrochés au relief.
      </p>
    </AfficheFiche>
  );
}
