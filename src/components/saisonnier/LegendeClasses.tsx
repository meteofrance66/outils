import type { Variable } from '@/lib/saisonnier/couleurs';
import { CLASSES, libelleSeuil } from '@/lib/saisonnier/isolignes';

/** Légende des plages de couleurs des cartes saisonnières : une case par classe, les seuils (courbes) entre les cases. */
export default function LegendeClasses({ variable }: { variable: Variable }) {
  const { seuils, couleurs, titre } = CLASSES[variable];
  return (
    <div className="mx-auto mt-3 w-full max-w-3xl px-2 text-white">
      <p className="mb-1 text-center text-xs font-semibold">{titre}</p>
      <div className="relative pb-5">
        <div className="flex h-4 overflow-hidden rounded border border-white/50">
          {couleurs.map((c) => (
            <span key={c} className="flex-1" style={{ background: c }} />
          ))}
        </div>
        {seuils.map((s, i) => (
          <span key={s} className="absolute top-5 whitespace-nowrap text-[11px] font-semibold tabular-nums" style={{ left: `${((i + 1) / couleurs.length) * 100}%`, transform: 'translateX(-50%)' }}>
            {libelleSeuil(s, variable)}
          </span>
        ))}
      </div>
    </div>
  );
}
