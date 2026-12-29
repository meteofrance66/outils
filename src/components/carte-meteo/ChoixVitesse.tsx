'use client';

import { useEffect, useState } from 'react';
import { PAS_VITESSE, VITESSE_MAX, VITESSE_MIN, vitesseValide } from '@/lib/carte-meteo/vitesse-video';

const CLE = 'studio-vitesse-video';

/** Vitesse des vidéos et des GIF, gardée d'une carte à l'autre. */
export function useVitesse() {
  const [vitesse, setVitesse] = useState(1);
  useEffect(() => {
    try {
      const v = Number(localStorage.getItem(CLE));
      if (localStorage.getItem(CLE) && vitesseValide(v)) setVitesse(v);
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

/** Curseur « Vitesse » de 10 à 100 % (la plus rapide) ; `duree` : durée de la vidéo obtenue (s), texte de fin compris ; absente quand la page l'affiche déjà ou ne la connaît pas. */
export default function ChoixVitesse({ etat, duree }: { etat: ReturnType<typeof useVitesse>; duree?: number }) {
  const pourcent = Math.round(etat.vitesse * 100);
  return (
    <div className="flex w-full flex-wrap items-center gap-3">
      <label htmlFor="vitesse-video" className="text-sm font-bold">⏱ Vitesse de la vidéo et du GIF</label>
      <input
        id="vitesse-video"
        type="range"
        min={VITESSE_MIN * 100}
        max={VITESSE_MAX * 100}
        step={PAS_VITESSE * 100}
        value={pourcent}
        onChange={(e) => etat.choisir(Number(e.target.value) / 100)}
        aria-valuetext={`${pourcent} %`}
        className="w-48 accent-[#e00020]"
      />
      <span className="w-12 text-sm font-semibold tabular-nums">{pourcent}{'\u00a0'}%</span>
      {duree !== undefined && <span role="status" className="text-sm text-muted">Durée : {Math.round(duree)} secondes</span>}
    </div>
  );
}
