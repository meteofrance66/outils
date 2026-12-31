'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { REGIONS_FR, estRegionConnue } from '@/lib/carte-meteo/regions-fr';
import { grandeZone } from '@/lib/carte-meteo/grandes-zones';
import OptionsZonesFrance from './OptionsZonesFrance';
import { CODES_DEPARTEMENTS } from '@/lib/carte-meteo/previsions-modeles';

type Niveau = 'france' | 'region' | 'departement';
const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';

/** Mémoire commune du territoire : choisi dans un outil, il est repris par les autres (et par la barre du haut). */
export const CLE_TERRITOIRE = 'mo:territoire';
/** Événement envoyé quand le territoire commun change : les sélecteurs ouverts sur la page suivent. */
export const EVT_TERRITOIRE = 'mo:territoire';
export interface MemoTerritoire {
  niveau: Niveau;
  region: string;
  departement: string;
}

/** Territoire mémorisé, vérifié (région, grande zone ou département connus) ; null si rien d'utilisable. */
export function lireTerritoire(cle = CLE_TERRITOIRE): Partial<MemoTerritoire> | null {
  try {
    const memo = JSON.parse(localStorage.getItem(cle) ?? 'null') as Partial<MemoTerritoire> | null;
    if (!memo || !['france', 'region', 'departement'].includes(memo.niveau ?? '')) return null;
    return {
      niveau: memo.niveau,
      region: memo.region && (estRegionConnue(memo.region) || (memo.region.startsWith('gz:') && grandeZone(memo.region.slice(3)))) ? memo.region : undefined,
      departement: memo.departement && CODES_DEPARTEMENTS.includes(memo.departement) ? memo.departement : undefined,
    };
  } catch {
    // Stockage indisponible (navigation privée…).
    return null;
  }
}

/** Nom court du territoire, pour la barre du haut. */
export function nomTerritoire(t: MemoTerritoire): string {
  if (t.niveau === 'france') return 'France';
  if (t.niveau === 'region') return t.region.startsWith('gz:') ? grandeZone(t.region.slice(3))?.nom ?? t.region : t.region;
  return DEPARTEMENTS_FR[t.departement] ?? t.departement;
}

/**
 * Zone des cartes de stations (« france », « reg:<région> » ou « dep:<code> ») : en région ou en département, toutes les
 * stations trouvent leur place (sur la carte de France, un petit département comme les Pyrénées-Orientales n'en garde
 * que deux ou trois). Le choix est mémorisé dans le navigateur : dans la mémoire commune à tous les outils
 * (`mo:territoire`), et dans celle de l'outil (`cle`), lue seulement tant que la mémoire commune est vide.
 */
export function useZone(cle: string, departementImpose?: string) {
  const [niveau, setNiveau] = useState<Niveau>(departementImpose ? 'departement' : 'france');
  const [region, setRegion] = useState(REGIONS_FR[0]);
  const [departement, setDepartement] = useState(departementImpose ?? '66');
  // Rien n'est écrit avant la lecture de la mémoire : sinon la valeur par défaut (France) écraserait le choix
  // enregistré, et un deuxième sélecteur de la même page la lirait. Sans mémoire du tout, la valeur par défaut
  // n'est pas écrite non plus : elle effacerait l'ancien choix d'un autre outil, pas encore repris en commun.
  const [lu, setLu] = useState(false);
  const sansMemo = useRef(false);

  useEffect(() => {
    if (departementImpose) return;
    const appliquer = (memo: Partial<MemoTerritoire> | null) => {
      if (memo?.niveau) setNiveau(memo.niveau);
      if (memo?.region) setRegion(memo.region);
      if (memo?.departement) setDepartement(memo.departement);
    };
    const memo = lireTerritoire() ?? lireTerritoire(cle);
    sansMemo.current = !memo;
    appliquer(memo);
    setLu(true);
    const suivre = (e: Event) => appliquer((e as CustomEvent<MemoTerritoire>).detail);
    window.addEventListener(EVT_TERRITOIRE, suivre);
    return () => window.removeEventListener(EVT_TERRITOIRE, suivre);
  }, [cle, departementImpose]);
  useEffect(() => {
    if (departementImpose || !lu) return;
    if (sansMemo.current) {
      sansMemo.current = false;
      return;
    }
    const memo: MemoTerritoire = { niveau, region, departement };
    const texte = JSON.stringify(memo);
    try {
      localStorage.setItem(cle, texte);
      if (localStorage.getItem(CLE_TERRITOIRE) === texte) return;
      localStorage.setItem(CLE_TERRITOIRE, texte);
    } catch {
      // Sans stockage, le choix vaut pour la visite.
    }
    window.dispatchEvent(new CustomEvent(EVT_TERRITOIRE, { detail: memo }));
  }, [cle, niveau, region, departement, departementImpose, lu]);

  // Région, ou grande zone (« gz:moitie-nord », « gz:quart-se »… : Nord, Sud, NO, NE, SO, SE).
  const zone = niveau === 'france' ? 'france' : niveau === 'region' ? (region.startsWith('gz:') ? region : `reg:${region}`) : `dep:${departement}`;
  /** Morceau du nom des fichiers exportés : « france », « pyrenees-orientales »… */
  const nomFichier = (niveau === 'france' ? 'france' : niveau === 'region' ? (region.startsWith('gz:') ? grandeZone(region.slice(3))?.nom ?? region : region) : DEPARTEMENTS_FR[departement] ?? departement)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return { zone, nomFichier, niveau, setNiveau, region, setRegion, departement, setDepartement };
}

/** Choix de la zone : France, une région ou un département. */
export default function ChoixZone({ etat }: { etat: ReturnType<typeof useZone> }) {
  const nom = useId();
  const { niveau, setNiveau, region, setRegion, departement, setDepartement } = etat;
  return (
    <fieldset className="text-sm font-medium">
      <legend className="mb-1 block">Zone</legend>
      <div className="flex flex-wrap items-center gap-3">
        {(
          [
            ['france', 'France'],
            ['region', 'Région / zone'],
            ['departement', 'Département'],
          ] as const
        ).map(([valeur, libelle]) => (
          <label key={valeur} className="font-normal">
            <input type="radio" name={nom} checked={niveau === valeur} onChange={() => setNiveau(valeur)} className="mr-1.5" />
            {libelle}
          </label>
        ))}
        {niveau === 'region' && (
          <select value={region} onChange={(e) => setRegion(e.target.value)} className={selectBarre} aria-label="Région">
            <OptionsZonesFrance />
          </select>
        )}
        {niveau === 'departement' && (
          <select value={departement} onChange={(e) => setDepartement(e.target.value)} className={selectBarre} aria-label="Département">
            {CODES_DEPARTEMENTS.map((code) => (
              <option key={code} value={code}>
                {code} — {DEPARTEMENTS_FR[code]}
              </option>
            ))}
          </select>
        )}
      </div>
    </fieldset>
  );
}
