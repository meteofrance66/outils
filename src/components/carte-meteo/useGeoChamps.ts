'use client';

import { useEffect, useMemo, useState } from 'react';
import { versMonde } from '@/lib/carte-meteo/projection-france';
import { SIGMA_FRANCE_KM, type GeoChamps } from '@/lib/carte-meteo/planche-champs';
import { BOITE_FRANCE, FICHIERS_CONTOURS, useContours } from './CarteMeteo';

/** Villes repères d'un département (point et nom sur la carte). */
export interface VilleRepere {
  nom: string;
  lat: number;
  lon: number;
}

/** Villes repères choisies à la main (carte des Pyrénées-Orientales). */
export const REPERES_66: VilleRepere[] = [
  { nom: 'Perpignan', lat: 42.699, lon: 2.895 },
  { nom: 'Prades', lat: 42.617, lon: 2.422 },
  { nom: 'Céret', lat: 42.486, lon: 2.748 },
  { nom: 'Font-Romeu-Odeillo-Via', lat: 42.505, lon: 2.039 },
  { nom: 'Argelès-sur-Mer', lat: 42.546, lon: 3.023 },
  { nom: 'Saint-Paul-de-Fenouillet', lat: 42.809, lon: 2.503 },
];

/** Rayon du lissage pour un département (km) : ses villes sont bien plus proches que les chefs-lieux. */
const SIGMA_DEPARTEMENT_KM = 9;

/** Rayon du lissage pour une région (km) : entre un département et la France. */
const SIGMA_REGION_KM = 18;

/**
 * Fond de carte des « cartes en couleurs » : la France (limites des départements), une région (limites de ses départements) ou un
 * département, avec leurs voisins en gris. `departement` absent : France ; un code : un département ; plusieurs codes : une région ;
 * `actif` faux : rien n'est chargé.
 */
export function useGeoChamps(departement: string | string[] | undefined, reperes: VilleRepere[] | undefined, actif = true): GeoChamps | null {
  const contoursBruts = useContours(actif ? FICHIERS_CONTOURS.departements : null);
  const codes = useMemo(() => (departement === undefined ? null : Array.isArray(departement) ? departement : [departement]), [departement]);
  const cleCodes = codes?.join(',') ?? '';
  // Département ou région : pays voisins (terres d'Europe, Natural Earth).
  const [europe, setEurope] = useState<number[][] | null>(null);
  useEffect(() => {
    if (!actif || !cleCodes) return;
    fetch('/geo/europe.json')
      .then((r) => (r.ok ? (r.json() as Promise<{ terres: number[][] }>) : Promise.reject()))
      .then((j) => setEurope(j.terres))
      .catch(() => setEurope([]));
  }, [actif, cleCodes]);
  const cleReperes = (reperes ?? []).map((v) => v.nom).join('|');
  return useMemo<GeoChamps | null>(() => {
    if (contoursBruts.length === 0) return null;
    if (!codes) {
      const departements = contoursBruts.map((c) => new Path2D(c.d));
      const terres = new Path2D();
      for (const d of departements) terres.addPath(d);
      return { departements, terres, boite: BOITE_FRANCE, sigmaKm: SIGMA_FRANCE_KM };
    }
    const choisis = contoursBruts.filter((x) => codes.includes(x.code));
    if (choisis.length === 0 || europe === null) return null;
    /** Terres des pays voisins (Natural Earth). */
    const terresEtrangeres = () => {
      const etranger = new Path2D();
      for (const anneau of europe) {
        for (let k = 0; k < anneau.length; k += 2) {
          const { x, y } = versMonde(anneau[k + 1], anneau[k]);
          if (k === 0) etranger.moveTo(x, y);
          else etranger.lineTo(x, y);
        }
        etranger.closePath();
      }
      return etranger;
    };
    if (choisis.length > 1) {
      const terres = new Path2D();
      for (const c of choisis) terres.addPath(new Path2D(c.d));
      const boite = {
        minX: Math.min(...choisis.map((c) => c.boite.minX)),
        minY: Math.min(...choisis.map((c) => c.boite.minY)),
        maxX: Math.max(...choisis.map((c) => c.boite.maxX)),
        maxY: Math.max(...choisis.map((c) => c.boite.maxY)),
      };
      const voisins = [terresEtrangeres(), ...contoursBruts.filter((x) => !codes.includes(x.code)).map((x) => new Path2D(x.d))];
      return { departements: choisis.map((c) => new Path2D(c.d)), terres, boite, voisins, sigmaKm: SIGMA_REGION_KM, villes: reperes };
    }
    const c = choisis[0];
    const voisins = [terresEtrangeres(), ...contoursBruts.filter((x) => x.code !== c.code).map((x) => new Path2D(x.d))];
    return { departements: [], terres: new Path2D(c.d), boite: c.boite, voisins, sigmaKm: SIGMA_DEPARTEMENT_KM, villes: reperes };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contoursBruts, cleCodes, europe, cleReperes]);
}
