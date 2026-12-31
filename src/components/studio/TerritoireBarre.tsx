'use client';

import { useEffect, useRef, useState } from 'react';
import ChoixZone, { nomTerritoire, useZone } from '../carte-meteo/ChoixZone';
import Icone from './Icone';

/**
 * Territoire commun à tous les outils, dans la barre du haut. Le même sélecteur que dans les outils : le changer ici
 * change aussi celui de l'outil ouvert (et inversement), et il reste choisi d'une page à l'autre.
 */
export default function TerritoireBarre() {
  const etat = useZone('mo:territoire-barre');
  const [ouvert, setOuvert] = useState(false);
  const racine = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: PointerEvent) => racine.current && !racine.current.contains(e.target as Node) && setOuvert(false);
    const echap = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(false);
    document.addEventListener('pointerdown', dehors);
    document.addEventListener('keydown', echap);
    return () => {
      document.removeEventListener('pointerdown', dehors);
      document.removeEventListener('keydown', echap);
    };
  }, [ouvert]);
  const nom = nomTerritoire(etat);
  return (
    <div ref={racine} className="relative">
      <button
        type="button"
        onClick={() => setOuvert((o) => !o)}
        aria-expanded={ouvert}
        aria-haspopup="dialog"
        title="Territoire de tous les outils"
        className="flex h-10 max-w-[240px] items-center gap-2 rounded-lg border border-brand/60 bg-surface px-2.5 text-[14px] font-semibold hover:bg-bg"
      >
        <Icone nom="po" className="h-[18px] w-[18px] text-brand" />
        <span className="hidden truncate md:inline">{nom}</span>
        <span className="sr-only md:hidden">Territoire : {nom}</span>
      </button>
      {ouvert && (
        <div role="dialog" aria-label="Territoire" className="absolute right-0 top-full z-50 mt-2 w-[min(92vw,420px)] rounded-xl border border-border bg-surface p-4 shadow-xl">
          <p className="mb-2 text-sm font-bold">Territoire de tous les outils</p>
          <ChoixZone etat={etat} />
          <p className="mt-3 text-xs text-muted">Gardé d’un outil à l’autre. Chaque outil garde aussi son propre sélecteur.</p>
        </div>
      )}
    </div>
  );
}
