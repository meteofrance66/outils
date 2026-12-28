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
  aideRegion = 'Une couleur par région : celle de son département le plus marquant (le plus venté, le plus arrosé, le plus froid…), dont la valeur est écrite sur la carte. Écarts, nuages et températures à une heure donnée : département du milieu.',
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
  /** Explication affichée sous le menu quand « Par région » est choisi. */
  aideRegion?: string;
}) {
  const choix = fin ? 'fin' : region ? 'regions' : 'departements';
  const aides = [
    ...(region !== undefined ? [{ id: 'regions', texte: aideRegion }] : []),
    { id: 'departements', texte: 'Une couleur par département.' },
    { id: 'fin', texte: 'Jusqu’à 9 zones par département, colorées selon la commune de référence. Limites régionales visibles ; les données manquantes peuvent réduire le nombre de zones.' },
  ];
  return (
    <label className={`block w-full max-w-[34rem] text-sm font-medium ${className}`}>
      <span className={classeLibelle}>{libelle}</span>
      <select
        value={choix}
        onChange={(e) => onChange(e.target.value === 'fin', e.target.value === 'regions')}
        className={`${selectBarre} ${grand ? 'p-3 text-xl' : 'p-1.5 text-sm'} w-full !border-orange-500 !bg-orange-500/15 font-semibold ring-2 ring-orange-500`}
      >
        {region !== undefined && <option value="regions">Par région</option>}
        <option value="departements">Par département</option>
        <option value="fin">Fin : jusqu’à 864 zones · régions</option>
      </select>
      {/* Les explications sont superposées au même endroit : la place est toujours celle de la plus longue, le menu ne bouge jamais. */}
      <span className={`mt-1 grid ${grand ? 'text-sm' : 'text-xs'} font-normal text-muted`}>
        {aides.map(({ id, texte }) => (
          <span key={id} aria-hidden={id !== choix} className={`[grid-area:1/1] ${id === choix ? '' : 'invisible'}`}>{texte}</span>
        ))}
      </span>
    </label>
  );
}
