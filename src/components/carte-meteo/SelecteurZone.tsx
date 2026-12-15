'use client';

import { useId, useState } from 'react';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { CODES_DEPARTEMENTS } from '@/lib/carte-meteo/previsions-modeles';
import { REGIONS_FR } from '@/lib/carte-meteo/regions-fr';
import OptionsZonesFrance from './OptionsZonesFrance';

const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';

/**
 * Choix de la zone, identique sur toutes les pages : France, Région / zone (grandes zones, régions, anciennes régions, pourtour
 * méditerranéen avec la Corse) ou Département. La valeur garde le format de la page qui l'utilise :
 * - `valeurFrance` : valeur de la France entière (« france » par défaut, « FR » ou « » selon la page) ;
 * - `prefixeRegion` : début de la valeur d'une région (« reg: » ou rien) ;
 * - `prefixeDep` : début de la valeur d'un département (« dep: » par défaut, ou rien : le code seul) ;
 * - `supplements` : choix propres à la page, ajoutés en tête de la liste des régions / zones.
 */
export default function SelecteurZone({
  valeur,
  onChange,
  valeurFrance = 'france',
  prefixeRegion = 'reg:',
  prefixeDep = 'dep:',
  supplements = [],
  libelle = 'Zone',
  sansFrance = false,
  sansDepartement = false,
  className = '',
}: {
  valeur: string;
  onChange: (valeur: string) => void;
  valeurFrance?: string;
  prefixeRegion?: '' | 'reg:';
  prefixeDep?: '' | 'dep:';
  supplements?: { valeur: string; libelle: string }[];
  libelle?: string;
  /** Pas de choix « France » (page qui n'a pas de carte de toute la France). */
  sansFrance?: boolean;
  /** Pas de choix « Département » (page qui ne traite que des régions). */
  sansDepartement?: boolean;
  className?: string;
}) {
  const nom = useId();
  const enDepartement = prefixeDep ? valeur.startsWith(prefixeDep) : CODES_DEPARTEMENTS.includes(valeur);
  const niveau = valeur === valeurFrance ? 'france' : enDepartement ? 'departement' : 'region';
  // Dernières régions et départements choisis : on les retrouve en revenant sur le même bouton.
  const [derniereRegion, setDerniereRegion] = useState(niveau === 'region' ? valeur : `${prefixeRegion}${REGIONS_FR[0]}`);
  const [dernierDep, setDernierDep] = useState(niveau === 'departement' ? valeur : `${prefixeDep}66`);
  const choisir = (n: 'france' | 'region' | 'departement') => onChange(n === 'france' ? valeurFrance : n === 'region' ? derniereRegion : dernierDep);

  return (
    <fieldset className={`text-sm font-medium ${className}`}>
      <legend className="mb-1 block">{libelle}</legend>
      <div className="flex flex-wrap items-center gap-3">
        {(
          [
            ...(sansFrance ? [] : ([['france', 'France']] as const)),
            ['region', 'Région / zone'],
            ...(sansDepartement ? [] : ([['departement', 'Département']] as const)),
          ] as const
        ).map(([v, l]) => (
          <label key={v} className="font-normal">
            <input type="radio" name={nom} checked={niveau === v} onChange={() => choisir(v)} className="mr-1.5" />
            {l}
          </label>
        ))}
        {niveau === 'region' && (
          <select
            value={valeur}
            onChange={(e) => {
              setDerniereRegion(e.target.value);
              onChange(e.target.value);
            }}
            className={selectBarre}
            aria-label="Région ou zone"
          >
            {supplements.map((s) => (
              <option key={s.valeur} value={s.valeur}>
                {s.libelle}
              </option>
            ))}
            <OptionsZonesFrance grandesZones="reg" prefixe={prefixeRegion} />
          </select>
        )}
        {niveau === 'departement' && (
          <select
            value={valeur}
            onChange={(e) => {
              setDernierDep(e.target.value);
              onChange(e.target.value);
            }}
            className={selectBarre}
            aria-label="Département"
          >
            {CODES_DEPARTEMENTS.map((code) => (
              <option key={code} value={`${prefixeDep}${code}`}>
                {code} — {DEPARTEMENTS_FR[code]}
              </option>
            ))}
          </select>
        )}
      </div>
    </fieldset>
  );
}
