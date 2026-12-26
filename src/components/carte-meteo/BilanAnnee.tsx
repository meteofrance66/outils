'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { bilanAnnee, carresAnnee, carteAnnee, ecrireExtreme, sourceAnnee, sousAnnee, stationAnnee, texteAnnee, titreAnnee, VUES_ANNEE, type FichierAnnee, type VueAnnee } from '@/lib/carte-meteo/bilan-annee';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import type { RapportJamais } from '@/lib/carte-meteo/jamais-vu';
import { lireJson } from '@/lib/carte-meteo/lire-json';
import { villesDesReperes } from '@/lib/carte-meteo/premier-40';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

interface Recu { fichier: FichierAnnee; temperature: RapportJamais; pluie: RapportJamais }
async function rapport(mesure: 'moy' | 'pluie', annee: number): Promise<RapportJamais> {
  // Même adresse que les cartes « du jamais vu » : gardée par le navigateur.
  for (const periode of ['annee-auto', `${annee}-01-01_${annee}-12-31`]) {
    const r = await fetch(`/api/carte-meteo/observations-temperature/?jamais=${mesure}&periode=${periode}`);
    const j = r.ok ? (await lireJson<{ jamais?: RapportJamais }>(r)).jamais : null;
    if (j?.du === `${annee}-01-01`) return j;
  }
  throw new Error('Bilan de l’année momentanément indisponible.');
}
let promesse: Promise<Recu> | null = null;
let lueA = 0;
/** Gardé un quart d'heure : la page peut rester ouverte toute la journée. */
export function chargerAnnee(): Promise<Recu> {
  if (!promesse || Date.now() - lueA > 15 * 60_000) {
    lueA = Date.now();
    promesse = lire<FichierAnnee>('/api/bilan-annee/')
      .then(async (fichier) => {
        const [temperature, pluie] = await Promise.all([rapport('moy', fichier.annee), rapport('pluie', fichier.annee)]);
        return { fichier, temperature, pluie };
      })
      .catch((e) => {
        promesse = null;
        throw e;
      });
  }
  return promesse;
}
/** `departements` nul : toute la France. */
export function anneeDeZone(r: Recu, departements: Set<string> | null) {
  const stations = r.fichier.stations.map(stationAnnee).filter((s) => !departements || departements.has(s.dep));
  const villes = villesDesReperes(stations.filter((s) => s.tx && s.tn && s.pj), VILLES_REPERES, (a, b) => Number(a.alt >= 700) - Number(b.alt >= 700) || b.etes - a.etes);
  return { stations, villes, bilan: bilanAnnee(r.fichier, stations, villes, r.temperature, r.pluie, departements) };
}

/** « Le bilan de l'année » : température, pluie et records de l'année (JPG, MP4, GIF). */
export default function BilanAnnee({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [recu, setRecu] = useState<Recu | null>(null);
  const [erreur, setErreur] = useState('');
  const [vue, setVue] = useState<VueAnnee>('temperature');
  const [nbVilles, setNbVilles] = useState(15);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    chargerAnnee().then((r) => actif && setRecu(r), () => actif && setErreur('Bilan de l’année momentanément indisponible.'));
    return () => {
      actif = false;
    };
  }, []);

  const donnees = useMemo(() => (recu ? anneeDeZone(recu, niveau === 'france' ? null : selection) : null), [recu, selection, niveau]);
  const bilan = donnees?.bilan;
  const dessiner = useMemo(() => {
    if (!recu || !donnees?.bilan || !contours.length || !terres.anneaux.length) return null;
    const carres = vue === 'temperature' || vue === 'pluie' ? carresAnnee(recu[vue], (d) => niveau === 'france' || selection.has(d)) : [];
    return dessinateurAnnees({ ...carteAnnee(donnees.bilan, vue, donnees.stations, donnees.villes, carres), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [recu, donnees, contours, terres, selection, boite, nbVilles, vue, niveau]);
  const vide = donnees && !bilan ? 'Pas assez de stations dans cette zone. Choisissez une zone plus grande.' : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={bilan ? titreAnnee(bilan, vue, lieu) : ''}
      sous={bilan ? sousAnnee(bilan, vue) : ''}
      source={bilan ? sourceAnnee(bilan) : ''}
      nom={bilan ? `bilan ${bilan.annee} ${niveau === 'france' ? 'france' : lieu} ${vue}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={bilan ? texteAnnee(bilan, lieu) : ''}
      reglages={
        <>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Carte</span>
          <select className={champFiche} value={vue} onChange={(e) => setVue(e.target.value as VueAnnee)}>
            {VUES_ANNEE.map((v) => <option key={v.id} value={v.id}>{v.nom}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Villes sur la carte</span>
          <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} villes</option>)}
          </select>
        </label>
        </>
      }
    >
      {bilan && (
        <div className="max-h-96 max-w-4xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville</th><th className="p-2">Maxi</th><th className="p-2">Mini</th><th className="p-2">Pluie en un jour</th><th className="p-2">Rafale</th><th className="p-2">Pluie de l’année</th><th className="p-2">Jours de gel</th><th className="p-2">Jours à 30°C</th></tr></thead>
            <tbody>
              {donnees.villes.slice(0, 60).map((v) => (
                <tr key={v.id} className="border-t border-border">
                  <td className="p-2 font-semibold">{v.nom} ({v.dep}){v.alt >= 700 ? `, ${v.alt} m` : ''}</td>
                  {(['tx', 'tn', 'pj', 'raf'] as const).map((t) => <td key={t} className="p-2">{ecrireExtreme(t, v[t])}</td>)}
                  <td className="p-2">{v.pluie == null ? '–' : `${v.pluie} mm`}</td>
                  <td className="p-2">{v.gel ?? '–'}</td>
                  <td className="p-2">{v.chaud ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Comment lire la carte : les couleurs donnent l’écart avec une année normale (moyenne 1991-2020), carré de 8 km par carré de 8 km. Les étiquettes « maxi », « mini », « en un jour » et « rafale » sont les records de l’année dans la zone. Le rang compare l’année à toutes celles depuis 1959, aux mêmes dates tant qu’elle n’est
        pas finie : il peut encore changer. Protection contre les faux records : une valeur jugée douteuse par Météo-France est écartée, et une station voisine doit confirmer les autres ; un orage très local peut donc manquer. Le froid et le vent sont donnés sous 500 m quand c’est possible, ceux des sommets sont dans le texte. Mise à
        jour chaque matin ; en janvier et février, la carte montre l’année qui vient de finir.
      </p>
    </AfficheFiche>
  );
}
