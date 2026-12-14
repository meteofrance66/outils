'use client';

import { useState } from 'react';
import type { GrandeurVeille } from '@/lib/carte-meteo/obs-temperature';
import CarteObsTemperature from './CarteObsTemperature';

type CarteHier = 'tx' | 'tn' | GrandeurVeille;
const CARTES: { id: CarteHier; icone: string; libelle: string }[] = [
  { id: 'tx', icone: '🔥', libelle: 'Maxi d’hier' },
  { id: 'tn', icone: '❄️', libelle: 'Mini d’hier' },
  { id: 'pluie', icone: '💧', libelle: 'Pluie d’hier' },
  { id: 'rafales', icone: '💨', libelle: 'Rafales d’hier' },
  { id: 'soleil', icone: '☀️', libelle: 'Soleil d’hier' },
];

/**
 * Actu, onglet « Hier » : les affiches de la veille, au style de l'affiche des températures (fond coloré par les relevés, bulles,
 * titre surligné, contrôle qualité) : maximales et minimales d'hier, pluie, rafales et ensoleillement de la journée climatologique close.
 */
export default function ActuHier({ logoId }: { logoId: string }) {
  const [carte, setCarte] = useState<CarteHier>('tx');
  const bouton = (actif: boolean) => `rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${actif ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-bg hover:border-[#e00020]'}`;
  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap justify-center gap-1.5" role="group" aria-label="Carte d'hier">
        {CARTES.map((c) => (
          <button key={c.id} type="button" aria-pressed={carte === c.id} onClick={() => setCarte(c.id)} className={bouton(carte === c.id)}>
            <span aria-hidden="true" className="mr-1">{c.icone}</span>
            {c.libelle}
          </button>
        ))}
      </div>
      <CarteObsTemperature key={carte} veille={carte} logoId={logoId} nomFichier="affiche" />
    </div>
  );
}
