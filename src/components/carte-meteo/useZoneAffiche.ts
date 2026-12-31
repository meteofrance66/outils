import { useMemo } from 'react';
import { unirBoites, versMonde, type Boite } from '@/lib/carte-meteo/projection-france';
import { dansLaZone, nomDeLaZone, type NiveauZone } from '@/lib/carte-meteo/zone-de-travail';
import { BOITE_FRANCE, codesDeLaZone, useContours } from './CarteMeteo';
import type { useZone } from './ChoixZone';

export type { NiveauZone };
export { dansLaZone };

/**
 * Zone d'une affiche (France, région, grande zone ou département) : départements de la zone, boîte à montrer, nom, et test « ce point
 * (latitude, longitude) est-il dans la zone ? » d'après les contours des départements.
 */
export function useZoneAffiche(etat: ReturnType<typeof useZone>, contoursDep: ReturnType<typeof useContours>) {
  const { zone, niveau, region, departement } = etat;
  const codes = useMemo(() => codesDeLaZone(zone), [zone]);
  const selection = useMemo(() => new Set(codes), [codes]);
  const boite: Boite = useMemo(
    () => (niveau === 'france' ? BOITE_FRANCE : (unirBoites(contoursDep.filter((c) => selection.has(c.code)).map((c) => c.boite)) ?? BOITE_FRANCE)),
    [contoursDep, selection, niveau]
  );
  const nomZone = useMemo(() => nomDeLaZone(niveau, region, departement), [niveau, departement, region]);
  const dansZone = useMemo(() => {
    if (niveau === 'france') return () => true;
    if (typeof document === 'undefined' || contoursDep.length === 0) return null;
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return null;
    const chemins = contoursDep.filter((c) => selection.has(c.code)).map((c) => ({ boite: c.boite, chemin: new Path2D(c.d) }));
    return (lat: number, lon: number) => {
      const m = versMonde(lat, lon);
      return chemins.some((c) => m.x >= c.boite.minX && m.x <= c.boite.maxX && m.y >= c.boite.minY && m.y <= c.boite.maxY && ctx.isPointInPath(c.chemin, m.x, m.y));
    };
  }, [contoursDep, selection, niveau]);
  return { niveau: niveau as NiveauZone, selection, boite, nomZone, dansZone, lieu: dansLaZone(niveau as NiveauZone, nomZone) };
}
