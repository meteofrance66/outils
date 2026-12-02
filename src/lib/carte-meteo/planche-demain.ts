import { COORDS_DEPARTEMENTS } from './departements-coords';
import type { PointChampJour } from './planche-champs';
import { ajouterJours } from './previsions-modeles';
import { versPointJour, type PointJour } from './planches-jours';
import { chargerPrevisionsCarteJours } from './sources';

/** Jours chargés pour la planche de la page carte météo : aujourd'hui à J+8 (premier jour au choix jusqu'à J4, puis 4 jours ; week-end compris). */
export const JOURS_PLANCHE_DEMAIN = 9;

/** Données de la planche « une carte par jour » et des cartes en couleurs de la France (modèle CEP). */
export interface DonneesPlancheDemain {
  jours: Record<string, PointJour[] | null>;
  champs: Record<string, PointChampJour[] | null>;
}

/**
 * Prévisions CEP des 96 départements, d'aujourd'hui à J+8 : points de la planche (un picto par jour) et valeurs des cartes en
 * couleurs (maxi, mini, pluie, rafales à la position de la commune qui donne les valeurs). Lecture longue au premier appel.
 */
export async function chargerPlancheDemain(aujourdhui: string): Promise<DonneesPlancheDemain> {
  const dates = Array.from({ length: JOURS_PLANCHE_DEMAIN }, (_, k) => ajouterJours(aujourdhui, k));
  const brut = await chargerPrevisionsCarteJours('cep', dates, false);
  const jours = Object.fromEntries(dates.map((d) => [d, brut[d] ? brut[d]!.map(versPointJour).filter((x): x is PointJour => x != null) : null]));
  const champs = Object.fromEntries(
    dates.map((d) => [
      d,
      brut[d]
        ? brut[d]!.flatMap((p) => {
            const lat = p.lat ?? COORDS_DEPARTEMENTS[p.code]?.lat;
            const lon = p.lon ?? COORDS_DEPARTEMENTS[p.code]?.lon;
            return lat == null || lon == null ? [] : [{ code: p.code, nom: p.ville ?? p.nom, lat, lon, tx: p.maxi, tn: p.mini, tap: p.tempApresMidi, pluie: p.pluieJournee, pluie5: p.pluieDes5h, rafale: p.rafaleJournee }];
          })
        : null,
    ])
  );
  return { jours, champs };
}
