'use client';

import { useState } from 'react';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import type { GrandeurVeille, ModeTemperature } from '@/lib/carte-meteo/obs-temperature';
import CarteObsTemperature from './CarteObsTemperature';
import AnimationNeigePyrenees from './AnimationNeigePyrenees';
import CarteRadar from './CarteRadar';
import MeteoSemaine from './MeteoSemaine';

const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';

type Visuel =
  | { id: string; type: 'jour'; mode: ModeTemperature }
  | { id: string; type: 'hier'; carte: 'tx' | 'tn' | GrandeurVeille }
  | { id: string; type: 'radar' }
  | { id: string; type: 'semaine' }
  | { id: string; type: 'neige-pyrenees' };
type Ligne = { titre: string; couleur: string; visuels: (Visuel & { icone: string; libelle: string })[] };

/** Toutes les affiches, rangées par moment : un clic = une affiche. */
const LIGNES: Ligne[] = [
  {
    titre: 'Aujourd’hui',
    couleur: '#f59e0b',
    visuels: [
      { id: 'direct', type: 'jour', mode: 'direct', icone: '🌡️', libelle: 'En direct' },
      { id: 'maxi', type: 'jour', mode: 'maxi', icone: '🔥', libelle: 'Maxi' },
      { id: 'mini', type: 'jour', mode: 'mini', icone: '❄️', libelle: 'Mini' },
    ],
  },
  {
    titre: 'Hier',
    couleur: '#64748b',
    visuels: [
      { id: 'tx', type: 'hier', carte: 'tx', icone: '🔥', libelle: 'Maxi' },
      { id: 'tn', type: 'hier', carte: 'tn', icone: '❄️', libelle: 'Mini' },
      { id: 'pluie', type: 'hier', carte: 'pluie', icone: '💧', libelle: 'Pluie' },
      { id: 'rafales', type: 'hier', carte: 'rafales', icone: '💨', libelle: 'Rafales' },
      { id: 'soleil', type: 'hier', carte: 'soleil', icone: '☀️', libelle: 'Soleil' },
    ],
  },
  {
    titre: 'Prévisions',
    couleur: '#6366f1',
    visuels: [{ id: 'semaine', type: 'semaine', icone: '📆', libelle: 'Météo de la semaine (7 jours)' }],
  },
  {
    titre: 'Radar',
    couleur: '#10b981',
    visuels: [{ id: 'radar', type: 'radar', icone: '📡', libelle: 'Pluie en direct' }],
  },
  {
    titre: 'Vidéo',
    couleur: '#ec4899',
    visuels: [{ id: 'neige-pyrenees', type: 'neige-pyrenees', icone: '🎬', libelle: 'Chutes de neige sur les Pyrénées' }],
  },
];
const TOUS = LIGNES.flatMap((l) => l.visuels.map((v) => ({ ...v, ligne: l.titre })));

/**
 * Actu : les visuels prêts à publier sur les réseaux, tous dans un seul menu rangé par moment :
 * aujourd'hui (température en direct, maxi et mini du jour), hier (maxi, mini, pluie, rafales, soleil) et le radar de la pluie
 * (image fixe, vidéo MP4 et GIF animé), pour la France, une région ou un département, en 4:5, 16:9, 9:16 et presse imprimée.
 */
export default function ActuAffiches({ aujourdhui }: { aujourdhui: string }) {
  const [choix, setChoix] = useState('direct');
  const [logoId, setLogoId] = useState('aucun');
  const visuel = TOUS.find((v) => v.id === choix) ?? TOUS[0];

  return (
    <div id="carte-observations" className="mx-auto max-w-5xl">
      <div className="mb-4 rounded-xl border border-border bg-surface p-3">
        <div role="group" aria-label="Affiche" className="grid gap-2">
          {LIGNES.map((l) => (
            <div key={l.titre} className="flex flex-wrap items-center gap-1.5">
              <span className="w-28 shrink-0 text-xs font-extrabold uppercase tracking-wide" style={{ color: l.couleur }}>
                {l.titre}
              </span>
              {l.visuels.map((v) => {
                const actif = v.id === visuel.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={actif}
                    aria-label={`${v.libelle} ${l.titre === 'Radar' || l.titre === 'Prévisions' || l.titre === 'Vidéo' ? '' : l.titre === 'Hier' ? 'd’hier' : 'd’aujourd’hui'}`.trim()}
                    onClick={() => setChoix(v.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${actif ? 'text-white shadow' : 'border-border bg-bg hover:text-text'}`}
                    style={actif ? { background: l.couleur, borderColor: l.couleur } : undefined}
                  >
                    <span aria-hidden="true" className="mr-1">{v.icone}</span>
                    {v.libelle}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <label className="mt-3 flex w-fit items-center gap-2 text-sm font-medium">
          Logo
          <select value={logoId} onChange={(e) => setLogoId(e.target.value)} className={selectBarre}>
            {LOGOS_PRESETS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nom}
              </option>
            ))}
          </select>
        </label>
      </div>
      {visuel.type === 'neige-pyrenees' ? (
        <AnimationNeigePyrenees aujourdhui={aujourdhui} />
      ) : visuel.type === 'semaine' ? (
        <MeteoSemaine logoId={logoId} />
      ) : visuel.type === 'radar' ? (
        <CarteRadar logoId={logoId} nomFichier="radar-pluie" />
      ) : visuel.type === 'hier' ? (
        <CarteObsTemperature key={visuel.id} veille={visuel.carte} logoId={logoId} nomFichier="affiche" />
      ) : (
        <CarteObsTemperature key={visuel.id} carteDuJour={visuel.mode} logoId={logoId} nomFichier="affiche-temperatures" />
      )}
    </div>
  );
}
