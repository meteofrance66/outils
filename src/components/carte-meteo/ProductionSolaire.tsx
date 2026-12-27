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
import { bilanProduction, carteProduction, extremesDevant, pointsDuJour, PUISSANCES, sourceProduction, sousProduction, texteProduction, titreProduction, type FichierSolaire, type Puissance } from '@/lib/carte-meteo/production-solaire';
import { joursEnClair } from '@/lib/carte-meteo/soleil-week-end';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

interface Recu { fichier: FichierSolaire; altitudes: ReadonlyMap<string, number> }
/** Chargée une fois par page ; relue au bout de dix minutes. */
let recue: { a: number; p: Promise<Recu> } | null = null;
export function chargerProduction(): Promise<Recu> {
  if (recue && Date.now() - recue.a < 600_000) return recue.p;
  const p = Promise.all([lire<FichierSolaire>('/api/production-solaire/'), chargerCommunes()]).then(([fichier, c]) => ({ fichier, altitudes: new Map(Object.entries(c).flatMap(([dep, l]) => l.map((v): [string, number] => [`${dep}|${v[0]}`, v[3]]))) }));
  recue = { a: Date.now(), p };
  p.catch(() => (recue = null));
  return p;
}
export function productionDeZone(r: Recu, jour: string, dans: (dep: string) => boolean) {
  const points = pointsDuJour(r.fichier, jour, r.altitudes).filter((p) => dans(p.dep));
  const villes = villesCiel(points, VILLES_REPERES, r.altitudes);
  const bilan = bilanProduction(points, villes);
  return { points, villes: bilan ? extremesDevant(villes, bilan) : villes, bilan };
}
interface Props { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }

/** « Que vont produire les panneaux solaires ? » : production prévue d'une installation, ville par ville (JPG, MP4, GIF). */
export default function ProductionSolaire({ zone, logoId, miniature }: Props) {
  const [recu, setRecu] = useState<Recu | null>(null);
  const [erreur, setErreur] = useState('');
  const [choisi, setChoisi] = useState('');
  const [kwc, setKwc] = useState<Puissance>(3);
  const [nbVilles, setNbVilles] = useState(15);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    chargerProduction().then((r) => actif && setRecu(r), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);
  const jours = recu?.fichier.jours ?? [];
  const jour = jours.includes(choisi) ? choisi : (jours[0] ?? '');
  const donnees = useMemo(() => (recu ? productionDeZone(recu, jour, (d) => selection.has(d)) : null), [recu, jour, selection]);
  const fond = useMemo(() => (contours.length && terres.anneaux.length ? { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } : null), [contours, terres, selection, boite]);
  const bilan = donnees?.bilan;
  const dessiner = useMemo(() => (donnees?.bilan && fond ? dessinateurAnnees({ ...carteProduction(donnees.points, donnees.villes, donnees.bilan, kwc), nbVilles, fond }) : null), [donnees, fond, nbVilles, kwc]);
  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={bilan ? titreProduction(bilan, kwc) : ''}
      sous={recu ? sousProduction(jour, kwc, lieu) : ''}
      source={recu ? sourceProduction(recu.fichier) : ''}
      nom={recu ? `production solaire ${niveau === 'france' ? 'france' : lieu} ${jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (donnees && !bilan ? 'Pas de prévision dans cette zone. Choisissez une zone plus grande.' : '')}
      texte={bilan ? texteProduction(jour, bilan, kwc, lieu, donnees.villes.slice(0, nbVilles)) : ''}
      reglages={recu && <>
        <div role="group" aria-label="Jour" className="flex w-full flex-wrap gap-1.5">
          {jours.map((j) => <button key={j} type="button" className={boutonFiche(jour === j)} aria-pressed={jour === j} onClick={() => setChoisi(j)}>{joursEnClair([j])}</button>)}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Puissance des panneaux</span>
          <select className={champFiche} value={kwc} onChange={(e) => setKwc(Number(e.target.value) as Puissance)}>
            {PUISSANCES.map((n) => <option key={n} value={n}>{n} kWc (environ {n * 5} m²)</option>)}
          </select>
        </label>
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
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville</th><th className="p-2">Production, {kwc} kWc</th><th className="p-2">Énergie reçue au sol</th></tr></thead>
            <tbody>
              {donnees.villes.slice(0, 40).map((v) => (
                <tr key={`${v.dep}${v.nom}`} className="border-t border-border">
                  <td className="p-2">{v.nom} ({v.dep})</td>
                  <td className="p-2 font-semibold">{(v.kwh * kwc).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} kWh</td>
                  <td className="p-2">{v.sol.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} kWh/m²</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        L’énergie du soleil au sol est une prévision de Météo-France, heure par heure. Nous en déduisons l’électricité que donneraient des panneaux neufs, plein sud et inclinés à 30°, avec 14 % de pertes et l’effet de la température. C’est une estimation : l’ombre, la neige, la poussière, une autre pente ou une autre orientation changent le résultat. La carte ne tient pas compte de l’ombre des
        montagnes. Vérifié du 22 au 25 décembre 2026 sur 53 stations : 1,2 kWh/m² prévus par jour pour 1,1 mesuré, avec 0,2 à 0,3 d’écart moyen selon l’échéance.
      </p>
    </AfficheFiche>
  );
}
