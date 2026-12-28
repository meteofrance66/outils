'use client';

const selectBarre = 'rounded-lg border border-border bg-surface';

/**
 * Zonage de la France, identique sur toutes les pages qui le proposent : une teinte par département, ou la carte fine
 * (jusqu'à 864 zones, 9 par département). À n'afficher que pour la France entière.
 */
export default function SelecteurZonage({
  fin,
  onChange,
  region,
  libelle = region === undefined ? 'Zonage de la France (carte fine, 864 zones)' : 'Zonage de la France (région, département ou 864 zones)',
  className = '',
  classeLibelle = 'mb-1 block text-orange-500',
  grand = false,
}: {
  fin: boolean;
  onChange: (fin: boolean, region: boolean) => void;
  /** Une teinte par région ; non fourni : la page ne propose pas ce zonage. */
  region?: boolean;
  libelle?: string;
  className?: string;
  classeLibelle?: string;
  /** Titre et menu en gros caractères, bien visibles. */
  grand?: boolean;
}) {
  return (
    <label className={`text-sm font-medium ${className}`}>
      <span className={classeLibelle}>{libelle}</span>
      <select
        value={fin ? 'fin' : region ? 'regions' : 'departements'}
        onChange={(e) => onChange(e.target.value === 'fin', e.target.value === 'regions')}
        className={`${selectBarre} ${grand ? 'p-3 text-xl' : 'p-1.5 text-sm'} w-full !border-orange-500 !bg-orange-500/15 font-semibold ring-2 ring-orange-500`}
      >
        {region !== undefined && <option value="regions">Par région</option>}
        <option value="departements">Par département</option>
        <option value="fin">Fin : jusqu’à 864 zones · régions</option>
      </select>
      {region && !fin && <span className={`mt-1 block ${grand ? 'text-sm' : 'text-xs'} font-normal text-muted`}>Une couleur par région : celle de son département le plus marquant (le plus venté, le plus arrosé, le plus froid…), dont la valeur est écrite sur la carte. Écarts, nuages et températures à une heure donnée : département du milieu.</span>}
      {fin && <span className={`mt-1 block ${grand ? 'text-sm' : 'text-xs'} font-normal text-muted`}>Jusqu’à 9 zones par département, colorées selon la commune de référence. Limites régionales visibles ; les données manquantes peuvent réduire le nombre de zones.</span>}
    </label>
  );
}
