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
import { villesCiel } from '@/lib/carte-meteo/ciel-gris';
import {
  ACTIVITES, activiteDeSaison, avisEnClair, bilanAbri, bilanActivite, carteAbri, carteActivite, lieuPossible, lieuxAbri, sourceAbri, sourceActivite, sousDehors, texteAbri, texteActivite, titreAbri, titreActivite, type Activite, type DehorsPrevu,
} from '@/lib/carte-meteo/dehors';
import { joursEnClair } from '@/lib/carte-meteo/soleil-week-end';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

interface Recu { prevu: DehorsPrevu; altitudes: ReadonlyMap<string, number> }
/** Un jour ne se charge qu'une fois par page ; relu au bout de dix minutes. */
const recus = new Map<string, { a: number; p: Promise<Recu> }>();
export function chargerDehors(jour: string): Promise<Recu> {
  const connu = recus.get(jour);
  if (connu && Date.now() - connu.a < 600_000) return connu.p;
  const p = Promise.all([lire<DehorsPrevu>(`/api/dehors/${jour ? `?jour=${jour}` : ''}`), chargerCommunes()]).then(([prevu, c]) => ({ prevu, altitudes: new Map(Object.entries(c).flatMap(([dep, l]) => l.map((v): [string, number] => [`${dep}|${v[0]}`, v[3]]))) }));
  recus.set(jour, { a: Date.now(), p });
  p.catch(() => recus.delete(jour));
  return p;
}
type Niveau = ReturnType<typeof useZoneAffiche>['niveau'];
export function activiteDeZone(r: Recu, dans: (dep: string) => boolean, a: Activite) {
  const points = r.prevu.points.filter((p) => dans(p.dep) && lieuPossible(p, a));
  const villes = villesCiel(points, VILLES_REPERES, r.altitudes);
  return { points, villes, bilan: bilanActivite(points, villes.slice(0, 20), a) };
}
export function abriDeZone(r: Recu, dans: (dep: string) => boolean, niveau: Niveau) {
  const points = r.prevu.points.filter((p) => dans(p.dep));
  // Altitude vraie de la commune : le modèle calcule trop haut ou trop bas dans les vallées étroites.
  const surs = points.flatMap((p) => {
    const altVille = r.altitudes.get(`${p.dep}|${p.nom}`);
    return altVille == null || Math.abs(altVille - p.alt) > 250 ? [] : [{ ...p, altVille }];
  });
  const lieux = lieuxAbri(surs, villesCiel(points, VILLES_REPERES, r.altitudes), niveau === 'france' ? 0.9 : niveau === 'region' ? 0.25 : 0.09, niveau === 'france' ? 8000 : niveau === 'region' ? 1500 : 400);
  // Les extrêmes cités sont toujours sur la carte (10 lieux au moins) : le plus calme et le plus venté sont en tête.
  return { points, lieux, bilan: bilanAbri(points, lieux.slice(0, 10)) };
}
interface Props { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }
function useDehors(zone: Props['zone']) {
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
    chargerDehors(jour).then((r) => actif && setRecu({ cle: jour, ...r }), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [jour]);
  const fond = useMemo(() => (contours.length && terres.anneaux.length ? { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } : null), [contours, terres, selection, boite]);
  const prevu = recu?.prevu;
  const reglages = prevu && <>
    <div role="group" aria-label="Jour" className="flex w-full flex-wrap gap-1.5">
      {prevu.jours.map((j) => <button key={j} type="button" className={boutonFiche(prevu.jour === j)} aria-pressed={prevu.jour === j} onClick={() => setJour(j)}>{joursEnClair([j])}</button>)}
    </div>
    <label className="text-sm font-medium">
      <span className="mb-1 block">Villes sur la carte</span>
      <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
        {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} villes</option>)}
      </select>
    </label>
  </>;
  return { recu, prevu, erreur, nbVilles, fond, selection, lieu, niveau, reglages, aJour: recu?.cle === jour };
}

/** « Activités dehors » : sept activités au choix, notées avec la température, la pluie, le vent et le ciel (JPG, MP4, GIF). */
export function Activites({ zone, logoId, miniature }: Props) {
  const { recu, prevu, erreur, nbVilles, fond, selection, lieu, niveau, reglages, aJour } = useDehors(zone);
  const [choisie, setChoisie] = useState<Activite | null>(null);
  const activite = choisie ?? activiteDeSaison(prevu?.jour ?? '');
  const donnees = useMemo(() => (recu ? activiteDeZone(recu, (d) => selection.has(d), activite) : null), [recu, selection, activite]);
  const bilan = donnees?.bilan;
  const dessiner = useMemo(() => (donnees?.bilan && fond ? dessinateurAnnees({ ...carteActivite(donnees.points, donnees.villes, donnees.bilan, activite, lieu), nbVilles, fond }) : null), [donnees, fond, nbVilles, activite, lieu]);
  const vide = donnees && !bilan ? (activite === 'plage' ? 'Pas de plage dans cette zone. Choisissez une zone au bord de la mer.' : 'Pas de prévision dans cette zone. Choisissez une zone plus grande.') : '';
  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner && aJour}
      titre={bilan ? titreActivite(bilan, activite, lieu) : ''}
      sous={prevu ? sousDehors(prevu, lieu) : ''}
      source={prevu ? sourceActivite(prevu) : ''}
      nom={prevu ? `${ACTIVITES[activite].nom} ${niveau === 'france' ? 'france' : lieu} ${prevu.jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={prevu && bilan ? texteActivite(prevu, bilan, activite, lieu, donnees.villes.slice(0, nbVilles)) : ''}
      reglages={reglages && <>
        <div role="group" aria-label="Activité" className="flex w-full flex-wrap gap-1.5">
          {(Object.keys(ACTIVITES) as Activite[]).map((a) => <button key={a} type="button" className={boutonFiche(activite === a)} aria-pressed={activite === a} onClick={() => setChoisie(a)}><span aria-hidden="true">{ACTIVITES[a].icone}</span> {ACTIVITES[a].nom}</button>)}
        </div>
        {reglages}
      </>}
    >
      {bilan && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville</th><th className="p-2">{ACTIVITES[activite].nom}</th><th className="p-2">Maxi</th><th className="p-2">Pluie</th><th className="p-2">Rafale</th></tr></thead>
            <tbody>
              {donnees.villes.slice(0, 40).map((v) => (
                <tr key={`${v.dep}${v.nom}`} className="border-t border-border">
                  <td className="p-2">{v.nom} ({v.dep})</td>
                  <td className="p-2 font-semibold">{avisEnClair(v, activite)}</td>
                  <td className="p-2">{`${Math.round(v.temps[0]) || 0}°C`.replace('-', '−')}</td>
                  <td className="p-2">{v.temps[1].toLocaleString('fr-FR')} mm</td>
                  <td className="p-2">{v.temps[2]} km/h</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Comment la note est calculée : pour chaque activité, le temps prévu entre 9 h et 19 h est comparé à des limites de température, de pluie, de vent, d’orage et, selon l’activité, de nuages ou d’humidité. C’est le point le plus gênant qui décide : une belle journée avec 70 km/h de rafales reste « à éviter » pour le vélo. Ce sont des repères de la carte, pas un avis officiel. La température
        est celle de l’air à l’ombre. La plage n’est notée que près des côtes, et sans les vagues ni la température de l’eau.
      </p>
    </AfficheFiche>
  );
}

/** « Où s'abriter du vent ? » : rafale la plus forte de la journée, du lieu le plus calme au plus venté (JPG, MP4, GIF). */
export function AbriVent({ zone, logoId, miniature }: Props) {
  const { recu, prevu, erreur, nbVilles, fond, selection, lieu, niveau, reglages, aJour } = useDehors(zone);
  const donnees = useMemo(() => (recu ? abriDeZone(recu, (d) => selection.has(d), niveau) : null), [recu, selection, niveau]);
  const bilan = donnees?.bilan;
  const dessiner = useMemo(() => (donnees?.bilan && fond ? dessinateurAnnees({ ...carteAbri(donnees.points, donnees.lieux, donnees.bilan, lieu), nbVilles, fond }) : null), [donnees, fond, nbVilles, lieu]);
  const vide = donnees && !bilan ? 'Pas de prévision dans cette zone. Choisissez une zone plus grande.' : '';
  const calmes = donnees ? donnees.lieux.slice(0, 40).sort((a, b) => a.temps[2] - b.temps[2]) : [];
  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner && aJour}
      titre={bilan ? titreAbri(bilan) : ''}
      sous={prevu ? sousDehors(prevu, lieu) : ''}
      source={prevu ? sourceAbri(prevu) : ''}
      nom={prevu ? `abri du vent ${niveau === 'france' ? 'france' : lieu} ${prevu.jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={prevu && bilan ? texteAbri(prevu, bilan, lieu, donnees.lieux.slice(0, nbVilles)) : ''}
      reglages={reglages}
    >
      {bilan && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Lieu, du plus calme au plus venté</th><th className="p-2">Rafale la plus forte</th><th className="p-2">Vers</th></tr></thead>
            <tbody>
              {calmes.map((v) => (
                <tr key={`${v.dep}${v.nom}`} className="border-t border-border">
                  <td className="p-2">{v.nom} ({v.dep})</td>
                  <td className="p-2 font-semibold">{v.temps[2]} km/h</td>
                  <td className="p-2">{v.temps[3]} h</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        La carte montre la rafale la plus forte prévue entre 9 h et 19 h. Elle compare un lieu abrité, un lieu venté et une grande ville, tour à tour. Dans les Pyrénées-Orientales, les 226 communes sont toutes calculées ; ailleurs, une commune tous les 10 km environ. Les petites communes ne sont pas écrites mais comptent dans le pourcentage. Une rue, une haie ou un vallon peut abriter
        davantage ; un col ou une crête, bien moins. Vérifié le 27 décembre 2026 sur 130 stations : 56 km/h prévus en moyenne pour 54 mesurés, mais un village isolé peut s’écarter de 20 à 30 km/h.
      </p>
    </AfficheFiche>
  );
}
