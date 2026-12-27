'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { bilanEolien, carteEolien, lieuxDevant, lieuxEoliens, sourceEolien, sousEolien, texteEolien, titreEolien, type FichierEolien } from '@/lib/carte-meteo/production-eolienne';
import { joursEnClair } from '@/lib/carte-meteo/soleil-week-end';

/** Chargée une fois par page ; relue au bout de dix minutes. */
let recue: { a: number; p: Promise<FichierEolien> } | null = null;
export function chargerEolien(): Promise<FichierEolien> {
  if (recue && Date.now() - recue.a < 600_000) return recue.p;
  const p = lire<FichierEolien>('/api/production-eolienne/');
  recue = { a: Date.now(), p };
  p.catch(() => (recue = null));
  return p;
}
export function eolienDeZone(f: FichierEolien, k: number, dans: (dep: string) => boolean, niveau: string) {
  const parCommune = niveau === 'departement';
  const tous = lieuxEoliens(f.parcs.filter((p) => dans(p[1])), k, parCommune);
  const bilan = bilanEolien(tous, parCommune);
  return { lieux: bilan ? lieuxDevant(tous, bilan) : tous, bilan, parCommune };
}
interface Props { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }

/** « Que vont produire les éoliennes ? » : part de la puissance et énergie prévues, par département ou par commune (JPG, MP4, GIF). */
export default function ProductionEolienne({ zone, logoId, miniature }: Props) {
  const [fichier, setFichier] = useState<FichierEolien | null>(null);
  const [erreur, setErreur] = useState('');
  const [choisi, setChoisi] = useState('');
  const [nbVilles, setNbVilles] = useState(15);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    chargerEolien().then((f) => actif && setFichier(f), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);
  const jours = fichier?.jours ?? [];
  const k = Math.max(0, jours.indexOf(choisi));
  const jour = jours[k] ?? '';
  const donnees = useMemo(() => (fichier ? eolienDeZone(fichier, k, (d) => selection.has(d), niveau) : null), [fichier, k, selection, niveau]);
  const fond = useMemo(() => (contours.length && terres.anneaux.length ? { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } : null), [contours, terres, selection, boite]);
  const bilan = donnees?.bilan;
  const dessiner = useMemo(() => (fichier && donnees?.bilan && fond ? dessinateurAnnees({ ...carteEolien(fichier.fond.filter((p) => selection.has(p[0])), k, donnees.lieux, donnees.bilan), nbVilles, fond }) : null), [fichier, donnees, fond, nbVilles, k, selection]);
  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={bilan ? titreEolien(bilan) : ''}
      sous={fichier ? sousEolien(jour, lieu) : ''}
      source={fichier ? sourceEolien(fichier) : ''}
      nom={fichier ? `production eolienne ${niveau === 'france' ? 'france' : lieu} ${jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (donnees && !bilan ? 'Pas d’éoliennes dans cette zone. Choisissez une zone plus grande.' : '')}
      texte={bilan ? texteEolien(jour, bilan, lieu, donnees.lieux.slice(0, nbVilles), donnees.parCommune) : ''}
      reglages={fichier && <>
        <div role="group" aria-label="Jour" className="flex w-full flex-wrap gap-1.5">
          {jours.map((j) => <button key={j} type="button" className={boutonFiche(jour === j)} aria-pressed={jour === j} onClick={() => setChoisi(j)}>{joursEnClair([j])}</button>)}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">{donnees?.parCommune ? 'Communes' : 'Départements'} sur la carte</span>
          <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </>}
    >
      {bilan && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">{donnees.parCommune ? 'Commune' : 'Département'}</th><th className="p-2">Part de la puissance</th><th className="p-2">Production du jour</th><th className="p-2">Puissance installée</th></tr></thead>
            <tbody>
              {donnees.lieux.map((l) => (
                <tr key={`${l.dep}${l.nom}`} className="border-t border-border">
                  <td className="p-2">{l.nom} ({l.dep})</td>
                  <td className="p-2 font-semibold">{Math.round(l.part)} %</td>
                  <td className="p-2">{Math.round(l.gwh * 1000).toLocaleString('fr-FR')} MWh</td>
                  <td className="p-2">{Math.round(l.mw).toLocaleString('fr-FR')} MW</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        La couleur montre ce que donnerait une éolienne à cet endroit ; les étiquettes ne comptent que les parcs qui existent, sur terre et en mer. Le pourcentage est la part de leur puissance maximale fournie en moyenne sur 24 heures. C’est une estimation : elle ne connaît ni les pannes, ni les arrêts demandés (réseau, prix, oiseaux), ni l’arrêt de sécurité par vent très fort.
        Vérifié avec la production réelle de RTE du 14 au 26 décembre 2026, pour toute la France : 4 % d’écart le jour même, 7 % un jour avant, 10 % deux jours avant, 20 % trois jours avant. À l’échelle d’un seul département, l’écart peut être plus grand.
      </p>
    </AfficheFiche>
  );
}
