import Link from 'next/link';
import { TABLEAUX_JOURS } from '@/lib/studio/catalogue';

/** Accès direct aux tableaux des températures de deux journées (J-2, J-1, J0, J+1), en haut des pages de relevés. */
export default function BoutonsJours({ ouvrir }: { /** Studio Presse : le tableau s'ouvre sur place. */ ouvrir?: (carte: 'tableau-j2-j1' | 'tableau-j1-j0' | 'deux-jours') => void }) {
  const style = 'rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700';
  return (
    <div className={`${ouvrir ? "" : "mt-4 "}rounded-xl border-2 border-red-600 bg-surface p-3`}>
      <p className="mb-2 font-extrabold">🌡️ Tableaux des températures J-2, J-1, J0 et J+1, avec l’écart</p>
      <div className="flex flex-wrap gap-2">
        {TABLEAUX_JOURS.map((t) =>
          ouvrir ? (
            <button key={t.href} type="button" onClick={() => ouvrir(t.studio)} className={style}>{t.court}</button>
          ) : (
            <Link key={t.href} href={t.href} prefetch={false} className={style}>{t.court}</Link>
          ),
        )}
      </div>
    </div>
  );
}
