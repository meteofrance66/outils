'use client';

import { useEffect, useState } from 'react';
import { VITESSES } from '@/lib/carte-meteo/vitesse-video';

const CLE = 'studio-vitesse-video';

/** Vitesse des vidéos et des GIF, gardée d'une carte à l'autre. */
export function useVitesse() {
  const [vitesse, setVitesse] = useState(1);
  useEffect(() => {
    try {
      const v = Number(localStorage.getItem(CLE));
      if (VITESSES.some((x) => x.v === v)) setVitesse(v);
    } catch {}
  }, []);
  const choisir = (v: number) => {
    setVitesse(v);
    try {
      localStorage.setItem(CLE, String(v));
    } catch {}
  };
  return { vitesse, choisir };
}

/** Bloc « Vitesse » ; `duree` : durée de la vidéo obtenue (s), texte de fin compris ; absente quand la page l'affiche déjà ou ne la connaît pas. */
export default function ChoixVitesse({ etat, duree }: { etat: ReturnType<typeof useVitesse>; duree?: number }) {
  return (
    <div role="group" aria-label="Vitesse de la vidéo" className="flex w-full flex-wrap items-center gap-1.5">
      <span className="text-sm font-bold">⏱ Vitesse de la vidéo et du GIF</span>
      {VITESSES.map(({ nom, v }) => (
        <button key={v} type="button" aria-pressed={etat.vitesse === v} onClick={() => etat.choisir(v)} className={`rounded-full border px-3 py-1 text-sm font-semibold ${etat.vitesse === v ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-surface hover:border-[#e00020]'}`}>{nom}</button>
      ))}
      {duree !== undefined && <span role="status" className="text-sm text-muted">Durée : {Math.round(duree)} secondes</span>}
    </div>
  );
}
