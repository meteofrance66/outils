'use client';

import { useSyncExternalStore } from 'react';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { grandeZone } from '@/lib/carte-meteo/grandes-zones';

/** Choix « nom de la zone sur la carte » : un seul réglage pour toutes les cartes, gardé dans le navigateur. */
const CLE = 'cartes-nom-zone';
const abonnes = new Set<() => void>();
let choix: boolean | null = null;

function lire() {
  if (choix === null) {
    try {
      choix = localStorage.getItem(CLE) !== 'non';
    } catch {
      choix = true;
    }
  }
  return choix;
}

function regler(valeur: boolean) {
  choix = valeur;
  try {
    localStorage.setItem(CLE, valeur ? 'oui' : 'non');
  } catch {
    /* stockage refusé : le choix vaut jusqu'au rechargement */
  }
  abonnes.forEach((f) => f());
}

const abonner = (f: () => void) => {
  abonnes.add(f);
  return () => {
    abonnes.delete(f);
  };
};

/** Région ou département : « NOM · » à mettre en tête du sous-titre, et la case qui permet de ne pas l'afficher. */
export function useNomZone(zone: string) {
  const affiche = useSyncExternalStore(abonner, lire, () => true);
  const code = zone.slice(zone.indexOf(':') + 1);
  const nom = zone === 'france' ? '' : zone.startsWith('dep:') ? DEPARTEMENTS_FR[code] : zone.startsWith('gz:') ? grandeZone(code)?.nom ?? code : code;
  return {
    prefixe: nom && affiche ? `${nom.toUpperCase()} · ` : '',
    caseNom: nom ? (
      <label className="flex items-center gap-1.5 text-sm font-medium">
        <input type="checkbox" checked={affiche} onChange={(e) => regler(e.target.checked)} />
        Nom sur la carte
      </label>
    ) : null,
  };
}
