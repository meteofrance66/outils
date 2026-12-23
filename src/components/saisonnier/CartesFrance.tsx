'use client';

import { useState, type ComponentProps } from 'react';
import type { SaisonnierFrance } from '@/lib/saisonnier/france';
import NeufMoisFrance from './NeufMoisFrance';

type Props = Omit<ComponentProps<typeof NeufMoisFrance>, 'modele'>;

/** Cartes de France avec le choix du modèle : CFSv2 (NOAA) ou, s'il est disponible, GEOS-S2S-3 (NASA). */
export default function CartesFrance({ nasa, ...props }: Props & { nasa: { donnees: SaisonnierFrance; publication: string } | null }) {
  const [choix, setChoix] = useState<'cfsv2' | 'nasa'>('cfsv2');
  if (!nasa) return <NeufMoisFrance {...props} />;
  const bouton = (id: typeof choix, nom: string) => (
    <button type="button" aria-pressed={choix === id} onClick={() => setChoix(id)} className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${choix === id ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`}>
      {nom}
    </button>
  );
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Modèle</span>
        {bouton('cfsv2', 'CFSv2 (NOAA)')}
        {bouton('nasa', 'S2S-3 (NASA)')}
      </div>
      {choix === 'nasa' ? (
        <NeufMoisFrance key="nasa" {...props} donnees={nasa.donnees} modele={{ id: 'nasa', nom: 'NASA GEOS-S2S-3', run: nasa.publication, detail: 'normale 2001-2020 du modèle, mailles de 0,5° affichées tous les 1°, une publication par mois' }} />
      ) : (
        <NeufMoisFrance key="cfsv2" {...props} />
      )}
    </>
  );
}
