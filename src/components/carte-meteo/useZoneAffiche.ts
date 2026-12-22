import { useMemo } from 'react';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { grandeZone } from '@/lib/carte-meteo/grandes-zones';
import { DANS_LE_MASSIF, NOM_ZONE_MEDITERRANEE } from '@/lib/carte-meteo/regions-fr';
import { unirBoites, versMonde, type Boite } from '@/lib/carte-meteo/projection-france';
import { surZone } from '@/lib/carte-meteo/texte-voix';
import { BOITE_FRANCE, codesDeLaZone, useContours } from './CarteMeteo';
import type { useZone } from './ChoixZone';

export type NiveauZone = 'france' | 'region' | 'departement';

/** « en Occitanie », « dans les Hauts-de-France », « sur les Pyrénées-Orientales », « en France »… */
export function dansLaZone(niveau: NiveauZone, nom: string): string {
  if (niveau === 'france') return 'en France';
  if (niveau === 'departement') return surZone(nom);
  if (nom === 'Hauts-de-France' || nom === 'Pays de la Loire') return `dans les ${nom}`;
  if (nom === 'Grand Est') return 'dans le Grand Est';
  if (DANS_LE_MASSIF[nom]) return DANS_LE_MASSIF[nom];
  if (nom === NOM_ZONE_MEDITERRANEE) return 'sur le pourtour méditerranéen';
  if (/^(Nord|Sud|Moitié|Quart)/i.test(nom)) return `sur le ${nom.toLowerCase()}`;
  return `en ${nom}`;
}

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
  const nomZone = useMemo(() => {
    if (niveau === 'france') return 'France';
    if (niveau === 'departement') return DEPARTEMENTS_FR[departement] ?? departement;
    return region.startsWith('gz:') ? (grandeZone(region.slice(3))?.nom ?? region) : region;
  }, [niveau, departement, region]);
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
