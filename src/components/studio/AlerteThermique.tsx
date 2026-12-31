'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { bouton } from '@/components/ui/styles';
import { chargerIndicateur } from '@/components/carte-meteo/IndicateurThermique';
import { bilanIndicateur, degres, ecartSigne, jourEtiquette, type Indicateur } from '@/lib/carte-meteo/indicateur-thermique';
import { versCarteStudio } from '@/lib/studio/catalogue';

/** Sous les alertes : l'indicateur thermique national, seulement quand la température s'écarte nettement de la normale. */
export default function AlerteThermique() {
  const [i, setI] = useState<Indicateur | null>(null);
  useEffect(() => {
    let actif = true;
    chargerIndicateur().then((d) => actif && setI(d), () => {});
    return () => {
      actif = false;
    };
  }, []);
  const b = useMemo(() => (i ? bilanIndicateur(i) : null), [i]);
  if (!i || !b?.fort) return null;
  const froid = -b.froid.ecart >= b.doux.ecart;
  const couleur = froid ? '#2b6fd6' : '#d6312b';
  const bas = Math.min(...i.jours.flatMap((j) => [j.tm, j.normale]));
  const haut = Math.max(...i.jours.flatMap((j) => [j.tm, j.normale]));
  const Y = (v: number) => 46 - ((v - bas) / Math.max(1, haut - bas)) * 40;
  const X = (k: number) => 6 + (k * 188) / Math.max(1, i.jours.length - 1);
  return (
    <section aria-label="Indicateur thermique national" className="flex flex-wrap items-center gap-4 rounded-2xl border-2 bg-surface p-4" style={{ borderColor: couleur }}>
      <svg viewBox="0 0 200 52" className="h-14 w-full shrink-0 sm:w-52" aria-hidden="true">
        <polyline points={i.jours.map((j, k) => `${X(k)},${Y(j.normale)}`).join(' ')} fill="none" stroke="currentColor" strokeOpacity="0.5" strokeDasharray="4 3" strokeWidth="1.5" />
        <polyline points={i.jours.map((j, k) => `${X(k)},${Y(j.tm)}`).join(' ')} fill="none" stroke={couleur} strokeWidth="2.5" strokeLinejoin="round" />
        {i.jours.map((j, k) => <circle key={j.d} cx={X(k)} cy={Y(j.tm)} r="2.6" fill={j.tm >= j.normale ? '#d6312b' : '#2b6fd6'} />)}
      </svg>
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: couleur }}>
          🌡️ Indicateur thermique national
        </p>
        <h2 className="text-xl font-extrabold">{b.titre}</h2>
        <p className="text-sm text-muted">
          Moyenne sur 10 jours {degres(b.moyenne)} (normale {degres(b.normale)}) · le plus froid {jourEtiquette(b.froid.d)} ({ecartSigne(b.froid.ecart)}) · le plus doux {jourEtiquette(b.doux.d)} ({ecartSigne(b.doux.ecart)})
        </p>
      </div>
      <Link href={versCarteStudio('indicateur-thermique')} className={bouton.principal}>
        Créer l’affiche
      </Link>
    </section>
  );
}
