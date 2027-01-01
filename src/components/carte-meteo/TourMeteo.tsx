'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { chargerCommunes } from './ChoixVilles';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { codesDeLaZone } from '@/lib/carte-meteo/zone-de-travail';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';
import { calculerTour, distanceKm, ordreDuTour, sourceTour, sousTour, texteTour, titreTour, TOUR_DE_FRANCE, villesEspacees, type DonneesTour, type VilleTour } from '@/lib/carte-meteo/tour-meteo';
import { dessinateurTour, dureeTour } from '@/lib/carte-meteo/tour-meteo-dessin';

export type Communes = Awaited<ReturnType<typeof chargerCommunes>>;

/** Les villes du tour : les capitales régionales pour la France ; six communes bien réparties pour un département ; sinon une grande ville par département. */
export function villesDuTour(zone: string, communes: Communes, nDep = 6, nZone = 12, ordonner = true): VilleTour[] {
  const ordre = ordonner ? ordreDuTour : (l: VilleTour[]) => l;
  if (zone === 'france') return TOUR_DE_FRANCE;
  const codes = codesDeLaZone(zone);
  const commune = (dep: string, c: [string, number, number, ...unknown[]]): VilleTour => ({ nom: c[0], dep, lat: c[1], lon: c[2] });
  if (codes.length === 1) {
    const dep = codes[0];
    const liste = communes[dep] ?? [];
    const l = villesEspacees(liste.map((c) => commune(dep, c)), nDep, 12);
    // En montagne, la commune la plus haute parmi les cent plus peuplées remplace la dernière : le contraste de la vallée à la station.
    const haute = liste.slice(0, 100).reduce<(typeof liste)[number] | null>((m, c) => ((c[3] ?? 0) > (m?.[3] ?? 0) ? c : m), null);
    if (haute && (haute[3] ?? 0) >= 800 && l.length >= 4 && !l.some((v) => v.nom === haute[0])) {
      const h = commune(dep, haute);
      l.splice(l.length - 1, 1);
      if (!l.some((v) => distanceKm(v, h) < 8)) l.push(h);
    }
    return ordre(l);
  }
  const rang = (v: VilleTour) => {
    const i = VILLES_REPERES.findIndex((r) => r[0] === v.nom && r[3] === v.dep);
    return i < 0 ? VILLES_REPERES.length : i;
  };
  const une = codes.flatMap((dep): VilleTour[] => {
    const r = VILLES_REPERES.find((v) => v[3] === dep);
    if (r) return [{ nom: r[0], dep, lat: r[1], lon: r[2] }];
    const c = communes[dep]?.[0];
    return c ? [commune(dep, c)] : [];
  });
  return ordre(villesEspacees(une.sort((a, b) => rang(a) - rang(b)), nZone, 35));
}

/** « Tour météo » : une ville après l'autre sur la carte de la zone, son temps, sa maxi et sa mini (JPG, MP4, GIF). */
export default function TourMeteo({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [communes, setCommunes] = useState<Communes | null>(null);
  // L'après-midi, c'est demain qui intéresse.
  const [jour, setJour] = useState(() => (new Date().getHours() >= 15 ? 1 : 0));
  const [donnees, setDonnees] = useState<{ cle: string; d: DonneesTour } | null>(null);
  const [erreur, setErreur] = useState('');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    chargerCommunes().then(
      (c) => actif && setCommunes(c),
      () => actif && setErreur('Liste des communes indisponible.'),
    );
    return () => {
      actif = false;
    };
  }, []);
  const villes = useMemo(() => (communes ? villesDuTour(zone.zone, communes) : []), [communes, zone.zone]);
  const cle = villes.length >= 2 ? `p=${villes.map((v) => `${v.lat},${v.lon}`).join('|')}&jour=${jour}` : '';
  useEffect(() => {
    if (!cle || donnees?.cle === cle) return;
    let actif = true;
    setErreur('');
    fetch(`/api/tour-meteo/?${cle}`)
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as { tour?: DonneesTour; erreur?: string };
        if (!r.ok || !j.tour) throw new Error(j.erreur ?? 'Prévisions momentanément indisponibles.');
        if (actif) setDonnees({ cle, d: j.tour });
      })
      .catch((e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [cle, donnees]);
  const tour = useMemo(() => (donnees?.cle === cle ? calculerTour(villes, donnees.d, lieu, niveau === 'france') : null), [donnees, cle, villes, lieu, niveau]);
  const dessiner = useMemo(() => {
    if (!tour || !contours.length || !terres.anneaux.length) return null;
    return dessinateurTour(tour, { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite });
  }, [tour, contours, terres, selection, boite]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={tour ? dureeTour(tour) : 12}
      aJour={!!dessiner}
      titre={tour ? titreTour(tour) : 'Le tour de France de la météo'}
      sous={tour ? sousTour(tour) : ''}
      source={tour ? sourceTour(tour) : ''}
      nom={tour ? `tour meteo ${zone.nomFichier} ${tour.jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={tour ? texteTour(tour) : ''}
      reglages={
        <div role="group" aria-label="Jour du tour" className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="font-medium">Le jour :</span>
          <button type="button" className={boutonFiche(jour === 0)} aria-pressed={jour === 0} onClick={() => setJour(0)}>
            Aujourd’hui
          </button>
          <button type="button" className={boutonFiche(jour === 1)} aria-pressed={jour === 1} onClick={() => setJour(1)}>
            Demain
          </button>
        </div>
      }
    >
      <p className="max-w-3xl text-sm text-muted">
        Le temps du jour ville par ville, sur la carte de la zone choisie en haut de la page : les 13 capitales régionales pour la France, une grande ville par département pour une région, six communes bien réparties pour un département. La vidéo passe d’une ville à l’autre (temps dominant, maxi, mini), puis donne la plus douce et la plus froide. Prévisions des modèles AROME et ARPEGE de Météo-France (Open-Meteo).
      </p>
    </AfficheFiche>
  );
}
