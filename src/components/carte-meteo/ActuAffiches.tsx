'use client';

import { useState } from 'react';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import CarteObsTemperature from './CarteObsTemperature';
import CarteRadar from './CarteRadar';
import ActuHier from './ActuHier';

const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';

type Onglet = 'affiche' | 'radar' | 'hier';

const ONGLETS: { id: Onglet; icone: string; titre: string; nombre: number; actif: string }[] = [
  { id: 'affiche', icone: '📱', titre: 'Affiche', nombre: 3, actif: 'bg-[#fbbf24] text-[#3b2a00] shadow' },
  { id: 'radar', icone: '📡', titre: 'Radar', nombre: 2, actif: 'bg-[#34d399] text-[#053b2a] shadow' },
  { id: 'hier', icone: '📅', titre: 'Hier', nombre: 5, actif: 'bg-[#64748b] text-white shadow' },
];

/**
 * Actu : les visuels prêts à publier sur les réseaux — l'affiche des températures observées (en direct, maximales ou minimales du jour)
 * et la pluie du radar (image fixe, vidéo MP4 et GIF animé), pour la France, une région ou un département, en 4:5, 16:9, 9:16 et presse imprimée.
 */
export default function ActuAffiches() {
  const [onglet, setOnglet] = useState<Onglet>('affiche');
  const [logoId, setLogoId] = useState('aucun');

  return (
    <div id="carte-observations" className="mx-auto max-w-5xl">
      <div className="mb-4 rounded-xl border border-border bg-surface p-3">
        <div role="tablist" aria-label="Visuel" className="grid grid-cols-3 gap-1.5">
          {ONGLETS.map((o) => (
            <button
              key={o.id}
              type="button"
              role="tab"
              aria-selected={onglet === o.id}
              onClick={() => setOnglet(o.id)}
              className={`rounded-lg px-3 py-2.5 text-sm font-extrabold uppercase tracking-wide transition ${onglet === o.id ? o.actif : 'bg-bg text-muted hover:text-text'}`}
            >
              <span aria-hidden="true" className="mb-0.5 block text-2xl leading-none">{o.icone}</span>
              {o.titre}
              <span className="ml-1.5 text-xs font-semibold opacity-70">{o.nombre}</span>
            </button>
          ))}
        </div>
        <label className="mt-3 block w-fit text-sm font-medium">
          <span className="mb-1 block">Logo</span>
          <select value={logoId} onChange={(e) => setLogoId(e.target.value)} className={selectBarre}>
            {LOGOS_PRESETS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nom}
              </option>
            ))}
          </select>
        </label>
      </div>
      {onglet === 'hier' ? <ActuHier logoId={logoId} /> : onglet === 'radar' ? <CarteRadar logoId={logoId} nomFichier="radar-pluie" /> : <CarteObsTemperature logoId={logoId} nomFichier="affiche-temperatures" />}
    </div>
  );
}
