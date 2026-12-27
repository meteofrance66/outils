'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import { useTerres } from './FondStyle';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { bilanStations, cadreStations, carteStations, CLASSES_HABITUDE, epaisseur, MASSIFS, posteNeige, rangHabitude, sourceStations, sousStations, stationsMuettes, texteStations, titreStations, type FichierStations, type ModeNeige } from '@/lib/carte-meteo/neige-stations';
import { versMonde } from '@/lib/carte-meteo/projection-france';

/** Chargée une fois par page ; relue au bout de dix minutes. */
let recue: { a: number; p: Promise<FichierStations> } | null = null;
export function chargerStations(): Promise<FichierStations> {
  if (recue && Date.now() - recue.a < 600_000) return recue.p;
  const p = lire<FichierStations>('/api/neige-stations/');
  recue = { a: Date.now(), p };
  p.catch(() => (recue = null));
  return p;
}
const signe = (n: number | null) => (n == null ? '–' : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} cm`);

/** « Combien de neige dans les stations de ski ? » : hauteur mesurée, comparée aux 15 derniers hivers (JPG, MP4, GIF). */
export default function NeigeStations({ logoId, miniature }: { logoId: string; miniature?: boolean }) {
  const [fichier, setFichier] = useState<FichierStations | null>(null);
  const [erreur, setErreur] = useState('');
  const [idMassif, setIdMassif] = useState<string>('pyrenees');
  const [mode, setMode] = useState<ModeNeige>('hauteur');
  const [nbVilles, setNbVilles] = useState(20);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  useEffect(() => {
    let actif = true;
    chargerStations().then((f) => actif && setFichier(f), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);
  const massif = MASSIFS.find((m) => m.id === idMassif) ?? MASSIFS[0];
  const postes = useMemo(() => (fichier?.postes ?? []).map(posteNeige).filter((p) => (massif.deps as readonly string[]).includes(p.dep)).sort((a, b) => b.cm - a.cm), [fichier, massif]);
  const bilan = useMemo(() => (fichier ? bilanStations(postes, fichier.jour) : null), [postes, fichier]);
  const fond = useMemo(() => {
    if (!contours.length || !terres.anneaux.length || !postes.length) return null;
    const [sud, nord, ouest, est] = cadreStations(postes);
    const [a, b] = [versMonde(nord, ouest), versMonde(sud, est)];
    return { france: contours, selection: new Set<string>(massif.deps), terres: terres.anneaux.map((x) => x.d), frontieres: terres.frontieres.map((x) => x.d), boite: { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y } };
  }, [contours, terres, postes, massif]);
  const dessiner = useMemo(() => (bilan && fond ? dessinateurAnnees({ ...carteStations(postes, bilan, mode), nbVilles, fond }) : null), [bilan, postes, fond, nbVilles, mode]);
  const muettes = fichier ? stationsMuettes(fichier, massif) : null;
  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={bilan ? titreStations(bilan, mode) : ''}
      sous={bilan ? sousStations(bilan, massif, mode) : ''}
      source={fichier ? sourceStations(fichier) : ''}
      nom={fichier ? `neige des stations ${massif.nom} ${fichier.jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (fichier && !bilan ? 'Aucun relevé récent dans ce massif.' : '')}
      texte={bilan ? texteStations(bilan, massif, postes) : ''}
      reglages={fichier && <>
        <div role="group" aria-label="Massif" className="flex w-full flex-wrap gap-1.5">
          {MASSIFS.map((m) => <button key={m.id} type="button" className={boutonFiche(massif.id === m.id)} aria-pressed={massif.id === m.id} onClick={() => setIdMassif(m.id)}>{m.nom}</button>)}
        </div>
        <div role="group" aria-label="Couleurs de la carte" className="flex w-full flex-wrap gap-1.5">
          {([['hauteur', 'Épaisseur de neige'], ['habitude', 'Plus ou moins que d’habitude ?']] as const).map(([id, nom]) => <button key={id} type="button" className={boutonFiche(mode === id)} aria-pressed={mode === id} onClick={() => setMode(id)}>{nom}</button>)}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Stations sur la carte</span>
          <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} stations</option>)}
          </select>
        </label>
      </>}
    >
      {bilan && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Station</th><th className="p-2">Neige au sol</th><th className="p-2">Fraîche en 24 h</th><th className="p-2">En une semaine</th><th className="p-2">Moyenne</th><th className="p-2">Il y a un an</th><th className="p-2">Par rapport à d’habitude</th><th className="p-2">Mesuré le</th></tr></thead>
            <tbody>
              {postes.map((p) => (
                <tr key={`${p.nom}${p.alt}`} className="border-t border-border">
                  <td className="p-2">{p.nom} ({p.dep}), {p.alt} m</td>
                  <td className="p-2 font-semibold">{epaisseur(p.cm)}</td>
                  <td className="p-2">{p.fraiche == null ? '–' : `${p.fraiche} cm`}</td>
                  <td className="p-2">{signe(p.semaine)}</td>
                  <td className="p-2">{p.moyenne == null ? '–' : `${p.moyenne} cm`}</td>
                  <td className="p-2">{p.avant == null ? '–' : `${p.avant} cm`}</td>
                  <td className="p-2">{CLASSES_HABITUDE[rangHabitude(p)].nom}</td>
                  <td className="p-2">{Number(p.jour.slice(8))}/{p.jour.slice(5, 7)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!!muettes?.attente.length && <p className="max-w-3xl text-sm">Pas de relevé récent, donc pas sur la carte : {muettes.attente.join(', ')}.</p>}
      {!!muettes?.ecartes.length && <p className="max-w-3xl text-sm">Relevé douteux ces derniers jours, donc retiré : {muettes.ecartes.join(', ')}.</p>}
      <p className="max-w-3xl text-sm text-muted">
        Cette carte suit les massifs, quelle que soit la zone choisie plus haut. Ce sont de vraies mesures, faites le matin par les observateurs des stations pour Météo-France et publiées le lendemain. La neige est mesurée en un seul point, à l’altitude indiquée : ce n’est pas le bulletin officiel de la station, et la neige de culture peut changer l’épaisseur sur les pistes. Une étiquette avec une date montre un relevé un peu plus ancien, de trois jours au plus.
        La moyenne porte sur les 15 derniers hivers, à trois jours près et au même endroit ; il faut au moins 10 hivers pour la donner. À 5 cm ou 15 % près, on dit « comme d’habitude ». Un relevé qui saute d’un coup de façon peu crédible est retiré.
      </p>
    </AfficheFiche>
  );
}
