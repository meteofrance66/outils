'use client';

import { useEffect, useState } from 'react';
import CarteMeteo from './CarteMeteo';
import CartesInfo from './CartesInfo';
import DossierCartes from './DossierCartes';

type Vue = 'infos' | 'pictos' | 'dossier';

const VUES: { id: Vue; libelle: string; aide: string }[] = [
  { id: 'infos', libelle: '🔎 Une carte par thème', aide: 'Valeurs sur la carte : températures, pluie, rafales, neige, orages, bilans…' },
  { id: 'pictos', libelle: '🌦️ Carte avec pictos', aide: 'Pictos, températures et rafales, avec tous les réglages de la page Pyrénées-Orientales' },
  { id: 'dossier', libelle: '🗂️ Dossier complet', aide: 'Jet stream, isobares, pluie, rafales, comparaison des modèles et ce qu’il faut retenir' },
];

/** « Une carte au choix » : cartes de valeurs par thème (recherche), carte avec pictos et tous ses réglages, ou dossier complet d'une date et d'une période. */
export default function CarteAuChoix({ aujourdhui }: { aujourdhui: string }) {
  const [vue, setVue] = useState<Vue>('infos');
  // Le type de carte choisi est retrouvé en revenant sur la page, même après avoir fermé l'onglet.
  useEffect(() => {
    // « ?vue=dossier » (liens des dossiers en haut du Studio) : cette vue, quelle que soit celle gardée.
    const demandee = new URLSearchParams(window.location.search).get('vue');
    if (demandee === 'infos' || demandee === 'pictos' || demandee === 'dossier') return setVue(demandee);
    try {
      const v = localStorage.getItem('carte-au-choix-vue') ?? sessionStorage.getItem('carte-au-choix-vue');
      if (v === 'infos' || v === 'pictos' || v === 'dossier') setVue(v);
    } catch {
      // stockage bloqué : vue par défaut
    }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem('carte-au-choix-vue', vue);
    } catch {
      // stockage bloqué
    }
  }, [vue]);
  return (
    <div>
      <div role="group" aria-label="Type de carte" className="mb-3 flex flex-wrap gap-2 lg:flex-nowrap">
        {VUES.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={vue === v.id}
            onClick={() => setVue(v.id)}
            className={`min-w-56 flex-1 rounded-2xl border-2 px-4 py-2 text-left transition-colors ${vue === v.id ? 'border-primary bg-primary text-white' : 'border-primary/30 bg-primary/5 hover:bg-primary/10'}`}
          >
            <span className="flex flex-wrap items-baseline gap-x-3">
              <strong className="whitespace-nowrap text-lg leading-snug">{v.libelle}</strong>
              <span className={`text-xs ${vue === v.id ? 'text-white/85' : 'text-muted'}`}>{v.aide}</span>
            </span>
          </button>
        ))}
      </div>
      {vue === 'infos' && <CartesInfo aujourdhui={aujourdhui} uneCarte />}
      {vue === 'pictos' && <CarteMeteo aujourdhui={aujourdhui} initial={null} />}
      {vue === 'dossier' && <DossierCartes aujourdhui={aujourdhui} />}
    </div>
  );
}
