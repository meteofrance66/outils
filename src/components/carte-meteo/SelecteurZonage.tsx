'use client';

const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';

/**
 * Zonage de la France, identique sur toutes les pages qui le proposent : une teinte par département, ou la carte fine
 * (jusqu'à 864 zones, 9 par département). À n'afficher que pour la France entière.
 */
export default function SelecteurZonage({
  fin,
  onChange,
  libelle = 'Zonage de la France (carte fine, 864 zones)',
  className = '',
  classeLibelle = 'mb-1 block text-orange-500',
}: {
  fin: boolean;
  onChange: (fin: boolean) => void;
  libelle?: string;
  className?: string;
  classeLibelle?: string;
}) {
  return (
    <label className={`text-sm font-medium ${className}`}>
      <span className={classeLibelle}>{libelle}</span>
      <select
        value={fin ? 'fin' : 'departements'}
        onChange={(e) => onChange(e.target.value === 'fin')}
        className={`${selectBarre} w-full !border-orange-500 !bg-orange-500/15 font-semibold ring-2 ring-orange-500`}
      >
        <option value="departements">Par département</option>
        <option value="fin">Fin : jusqu’à 864 zones · régions</option>
      </select>
      {fin && <span className="mt-1 block text-xs font-normal text-muted">Jusqu’à 9 zones par département, colorées selon la commune de référence. Limites régionales visibles ; les données manquantes peuvent réduire le nombre de zones.</span>}
    </label>
  );
}
