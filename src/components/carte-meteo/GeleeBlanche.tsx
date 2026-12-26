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
import { joursEnClair } from '@/lib/carte-meteo/soleil-week-end';
import { bilanGivre, carteGivre, nomGivre, sourceGivre, sousGivre, texteGivre, titreGivre, type GivrePrevu } from '@/lib/carte-meteo/gelee-blanche';
import { villesCiel } from '@/lib/carte-meteo/ciel-gris';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

interface Recu { prevue: GivrePrevu; altitudes: ReadonlyMap<string, number> }
/** Un jour ne se charge qu'une fois par page ; relu au bout de dix minutes. */
const recus = new Map<string, { a: number; p: Promise<Recu> }>();
export function chargerGivre(jour: string): Promise<Recu> {
  const connu = recus.get(jour);
  if (connu && Date.now() - connu.a < 600_000) return connu.p;
  const p = Promise.all([lire<GivrePrevu>(`/api/gelee-blanche/${jour ? `?jour=${jour}` : ''}`), chargerCommunes()]).then(([prevue, c]) => ({ prevue, altitudes: new Map(Object.entries(c).flatMap(([dep, l]) => l.map((v): [string, number] => [`${dep}|${v[0]}`, v[3]]))) }));
  recus.set(jour, { a: Date.now(), p });
  p.catch(() => recus.delete(jour));
  return p;
}
export function givreDeZone(r: Recu, dans: (dep: string) => boolean) {
  const points = r.prevue.points.filter((p) => dans(p.dep));
  const villes = villesCiel(points, VILLES_REPERES, r.altitudes);
  return { points, villes, bilan: bilanGivre(points, villes.slice(0, 20)) };
}

/** « Gelée blanche : faudra-t-il gratter ? » : givre du matin sur les pare-brise (JPG, MP4, GIF). */
export default function GeleeBlanche({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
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
    chargerGivre(jour).then((r) => actif && setRecu({ cle: jour, ...r }), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [jour]);

  const donnees = useMemo(() => {
    if (!recu) return null;
    return givreDeZone(recu, (d) => selection.has(d));
  }, [recu, selection]);
  const bilan = donnees?.bilan;
  const dessiner = useMemo(() => {
    if (!donnees?.bilan || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carteGivre(donnees.points, donnees.villes, donnees.bilan, lieu), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [donnees, contours, terres, selection, boite, nbVilles, lieu]);
  const prevue = recu?.prevue;
  const vide = donnees && !bilan ? 'Pas de prévision dans cette zone. Choisissez une zone plus grande.' : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner && recu?.cle === jour}
      titre={bilan ? titreGivre(bilan, lieu) : ''}
      sous={prevue ? sousGivre(prevue, lieu) : ''}
      source={prevue ? sourceGivre(prevue) : ''}
      nom={prevue ? `gelee blanche ${niveau === 'france' ? 'france' : lieu} ${prevue.jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={prevue && bilan ? texteGivre(prevue, bilan, lieu, donnees.villes.slice(0, nbVilles)) : ''}
      reglages={prevue && <>
        <div role="group" aria-label="Matin" className="flex w-full flex-wrap gap-1.5">
          {prevue.jours.map((j) => <button key={j} type="button" className={boutonFiche(prevue.jour === j)} aria-pressed={prevue.jour === j} onClick={() => setJour(j)}>{joursEnClair([j])}</button>)}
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
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville</th><th className="p-2">Pare-brise</th><th className="p-2">Mini de la nuit</th></tr></thead>
            <tbody>
              {donnees.villes.slice(0, 40).map((v) => (
                <tr key={`${v.dep}${v.nom}`} className="border-t border-border">
                  <td className="p-2">{v.nom} ({v.dep})</td>
                  <td className="p-2 font-semibold">{nomGivre(v)}</td>
                  <td className="p-2">{v.cielSeul ? '–' : `${Math.round(v.mini) || 0}°C`.replace('-', '−')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Pourquoi le pare-brise givre même quand le thermomètre affiche 1°C : la nuit, par ciel clair et sans vent, la vitre perd sa chaleur vers le ciel et devient jusqu’à 4°C plus froide que l’air (écart vérifié avec les mesures de Météo-France au ras du sol). Si elle passe sous 0°C et que l’air est assez humide, l’humidité
        s’y dépose en givre. Les nuages, le vent ou un air sec l’empêchent. Au-dessus de 2°C au plus froid de la nuit, les stations de Météo-France n’en notent presque jamais : la carte n’en met pas. La carte vaut pour une voiture garée dehors, entre 6 h et 9 h ; sous un arbre, un abri ou contre un mur, il y a souvent moins de givre. La température écrite est celle de l’air, la plus basse de la nuit. La pluie qui gèle et la
        neige ne sont pas comptées ici : voir la carte du verglas.
      </p>
    </AfficheFiche>
  );
}
