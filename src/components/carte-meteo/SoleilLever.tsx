'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { chargerCommunes } from './ChoixVilles';
import type { useZone } from './ChoixZone';
import { villesDuTour, type Communes } from './TourMeteo';
import { dansLaZone, nomDeLaZone, type NiveauZone } from '@/lib/carte-meteo/zone-de-travail';
import { calculerSoleil, reference, sourceSoleil, sousSoleil, texteSoleil, titreSoleil, type VilleSoleil } from '@/lib/carte-meteo/soleil-lever';
import { dessinateurSoleil, DUREE_SOLEIL } from '@/lib/carte-meteo/soleil-lever-dessin';

/** France : les extrêmes du pays (l'ouest se couche tard, le nord a les jours les plus courts en hiver). */
const SOLEIL_FRANCE: VilleSoleil[] = [
  { nom: 'Paris', dep: '75', lat: 48.857, lon: 2.352 },
  { nom: 'Brest', dep: '29', lat: 48.39, lon: -4.486 },
  { nom: 'Lille', dep: '59', lat: 50.629, lon: 3.057 },
  { nom: 'Strasbourg', dep: '67', lat: 48.573, lon: 7.752 },
  { nom: 'Perpignan', dep: '66', lat: 42.699, lon: 2.895 },
  { nom: 'Nice', dep: '06', lat: 43.71, lon: 7.262 },
];

const jourParis = (decalage: number) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date(Date.now() + decalage * 86_400_000));

/** « Lever et coucher du soleil » : l'heure du lever et du coucher dans les villes de la zone, et le jour gagné depuis le solstice (JPG, MP4, GIF). */
export default function SoleilLever({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [communes, setCommunes] = useState<Communes | null>(null);
  const [jour, setJour] = useState(() => jourParis(0));
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    if (zone.zone === 'france') return;
    let actif = true;
    chargerCommunes().then(
      (c) => actif && setCommunes(c),
      () => actif && setErreur('Liste des communes indisponible.'),
    );
    return () => {
      actif = false;
    };
  }, [zone.zone]);
  const villes = useMemo(() => (zone.zone === 'france' ? SOLEIL_FRANCE : communes ? villesDuTour(zone.zone, communes, 5, 6, false) : []), [zone.zone, communes]);
  const lieu = dansLaZone(zone.niveau as NiveauZone, nomDeLaZone(zone.niveau as NiveauZone, zone.region, zone.departement));
  const bilan = useMemo(() => (villes.length && /^\d{4}-\d{2}-\d{2}$/.test(jour) ? calculerSoleil(villes, jour, lieu) : null), [villes, jour, lieu]);
  const ref = bilan ? reference(bilan, villes[0]?.nom) : null;
  const dessiner = useMemo(() => (bilan && ref ? dessinateurSoleil(bilan, ref) : null), [bilan, ref]);
  const choix: [string, string][] = [[jourParis(0), 'Aujourd’hui'], [jourParis(1), 'Demain'], [jourParis(7), 'Dans une semaine']];

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_SOLEIL}
      aJour={!!dessiner}
      titre={bilan && ref ? titreSoleil(bilan, ref) : 'Lever et coucher du soleil'}
      sous={bilan ? sousSoleil(bilan) : ''}
      source={sourceSoleil()}
      nom={bilan ? `soleil ${zone.nomFichier} ${bilan.jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={bilan && ref ? texteSoleil(bilan, ref) : ''}
      reglages={
        <div role="group" aria-label="Jour" className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="font-medium">Le jour :</span>
          {choix.map(([j, lib]) => (
            <button key={lib} type="button" className={boutonFiche(jour === j)} aria-pressed={jour === j} onClick={() => setJour(j)}>
              {lib}
            </button>
          ))}
          <input type="date" className={`${champFiche} w-40`} value={jour} onChange={(e) => e.target.value && setJour(e.target.value)} aria-label="Autre jour" />
        </div>
      }
    >
      <p className="max-w-3xl text-sm text-muted">
        L’heure du lever et du coucher du soleil, la durée du jour et ce qu’elle a gagné (ou perdu) depuis le dernier solstice, le matin et le soir : en janvier, les soirées rallongent alors que le soleil se lève encore un peu plus tard. Villes de la zone choisie en haut de la page, d’ouest en est. Calcul astronomique (Astronomy Engine), heure de Paris, horizon dégagé au niveau de la mer.
      </p>
    </AfficheFiche>
  );
}
