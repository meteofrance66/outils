'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { chargerCommunes } from './ChoixVilles';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import type { Communes } from './TourMeteo';
import { codesDeLaZone } from '@/lib/carte-meteo/zone-de-travail';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';
import { distanceKm, villesEspacees } from '@/lib/carte-meteo/tour-meteo';
import { casesFroid, sourceFroid, sousFroid, texteFroid, titreFroid, type DonneesFroid, type PointFroid } from '@/lib/carte-meteo/froid-nuits';
import { dessinateurFroid, dureeFroid } from '@/lib/carte-meteo/froid-nuits-dessin';

const MAX_POINTS = 150;

/** Les communes de la carte et, parmi elles, celles dont on écrit le nom (les repères). */
export function communesDuFroid(zone: string, communes: Communes): { points: PointFroid[]; reperes: number[] } {
  const codes = codesDeLaZone(zone);
  const point = (dep: string, c: Communes[string][number]): PointFroid => ({ nom: c[0], dep, lat: c[1], lon: c[2], alt: Math.round(c[3] ?? 0) });
  /** La plus haute des cent plus peuplées, si elle passe 800 m. */
  const haute = (dep: string) => {
    const h = (communes[dep] ?? []).slice(0, 100).reduce<Communes[string][number] | null>((m, c) => ((c[3] ?? 0) > (m?.[3] ?? 0) ? c : m), null);
    return h && (h[3] ?? 0) >= 800 ? point(dep, h) : null;
  };
  const ajouterHaute = (l: PointFroid[], h: PointFroid | null) => {
    if (h && !l.some((p) => p.nom === h.nom || distanceKm(p, h) < 4)) l.push(h);
  };
  if (codes.length === 1) {
    const dep = codes[0];
    const liste = (communes[dep] ?? []).map((c) => point(dep, c));
    const l = villesEspacees(liste.map((p) => ({ ...p })), 40, 5) as PointFroid[];
    // Les deux plus hautes des deux cents plus peuplées : la montagne a sa place sur la carte.
    const hautes = liste.slice(0, 200).filter((p) => p.alt >= 800).sort((a, b) => b.alt - a.alt);
    for (const h of hautes.slice(0, 2)) ajouterHaute(l, h);
    return { points: l, reperes: villesEspacees(l.slice(0, 20), 5, 10).map((v) => l.indexOf(v as PointFroid)) };
  }
  const parDep = Math.max(1, Math.min(zone === 'france' ? 1 : 5, Math.floor(MAX_POINTS / codes.length) - 1));
  const l: PointFroid[] = [];
  for (const dep of codes) {
    const liste = (communes[dep] ?? []).map((c) => point(dep, c));
    if (!liste.length) continue;
    const choisies = parDep === 1 ? [liste[0]] : (villesEspacees(liste, parDep, 15) as PointFroid[]);
    l.push(...choisies);
    if (l.length < MAX_POINTS) ajouterHaute(l, haute(dep));
  }
  const points = l.slice(0, MAX_POINTS);
  // Repères : les plus grandes villes de la zone, bien espacées.
  const rang = (p: PointFroid) => {
    const i = VILLES_REPERES.findIndex((r) => r[0] === p.nom && r[3] === p.dep);
    return i < 0 ? VILLES_REPERES.length : i;
  };
  const candidates = points.filter((p) => rang(p) < VILLES_REPERES.length).sort((a, b) => rang(a) - rang(b));
  const reperes = villesEspacees(candidates, zone === 'france' ? 9 : 7, zone === 'france' ? 160 : 50).map((v) => points.indexOf(v as PointFroid));
  return { points, reperes };
}

/** « Le froid qui arrive » : la mini des 7 prochaines nuits commune par commune, et la zone face à sa normale (JPG, MP4, GIF). */
export default function FroidNuits({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [communes, setCommunes] = useState<Communes | null>(null);
  const [donnees, setDonnees] = useState<{ cle: string; d: DonneesFroid } | null>(null);
  const [erreur, setErreur] = useState('');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu } = useZoneAffiche(zone, contours);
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
  const choix = useMemo(() => (communes ? communesDuFroid(zone.zone, communes) : null), [communes, zone.zone]);
  const cle = choix && choix.points.length >= 2 ? `p=${choix.points.map((p) => `${p.lat},${p.lon},${p.alt}`).join('|')}&z=${encodeURIComponent(zone.zone)}` : '';
  useEffect(() => {
    if (!cle || donnees?.cle === cle) return;
    let actif = true;
    setErreur('');
    fetch(`/api/froid-nuits/?${cle}`)
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as { froid?: DonneesFroid; erreur?: string };
        if (!r.ok || !j.froid) throw new Error(j.erreur ?? 'Prévisions momentanément indisponibles.');
        if (actif) setDonnees({ cle, d: j.froid });
      })
      .catch((e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [cle, donnees]);
  const d = donnees?.cle === cle ? donnees.d : null;
  const dessiner = useMemo(() => {
    if (!d || !choix || !contours.length || !terres.anneaux.length) return null;
    return dessinateurFroid(choix.points, d, choix.reperes, { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite });
  }, [d, choix, contours, terres, selection, boite]);
  const cases = useMemo(() => (d && choix ? casesFroid(choix.points, d) : null), [d, choix]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={d ? dureeFroid(d) : 12}
      aJour={!!dessiner}
      titre={d && choix ? titreFroid(choix.points, d) : 'Le froid des prochaines nuits'}
      sous={d ? sousFroid(lieu, d) : ''}
      source={d ? sourceFroid(d) : ''}
      nom={d ? `froid nuits ${zone.nomFichier} ${d.nuits[0]?.jour ?? ''}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={d && choix ? texteFroid(choix.points, d, lieu) : ''}
      reglages={null}
    >
      <p className="max-w-3xl text-sm text-muted">
        La température minimale prévue des 7 prochaines nuits (de 18h00 à 9h00), commune par commune sur la zone choisie en haut de la page : une commune par département pour la France (et une en montagne), cinq par département pour une région, une quarantaine pour un département. En bas, la moyenne des communes de plaine (sous 400 m) face à la normale des stations de Météo-France. Les modèles suivent l’échéance : AROME et Harmonie, puis Harmonie, puis ARPEGE et ECMWF, puis ECMWF (Open-Meteo).
        {cases && cases.annee.length === 0 && ' Prévision incomplète.'}
      </p>
    </AfficheFiche>
  );
}
