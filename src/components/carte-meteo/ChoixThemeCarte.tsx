'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { CATEGORIES_THEMES, THEMES } from '@/lib/carte-meteo/themes-carte';

import { infoThemeDuJour } from '@/lib/carte-meteo/info-theme-jour';

interface Props {
  valeur: string | null;
  onChange: (id: string | null) => void;
  className?: string;
  id?: string;
}

/** Menu des 150 thèmes de carte, rangés par catégorie ; « Aucun » rend la carte habituelle. */
export default function ChoixThemeCarte({ valeur, onChange, className, id }: Props) {
  return (
    <select id={id} value={valeur ?? ''} onChange={(e) => onChange(e.target.value || null)} className={className} aria-label="Thème de la carte">
      <option value="">Aucun (carte habituelle)</option>
      {CATEGORIES_THEMES.map((categorie) => (
        <optgroup key={categorie} label={categorie}>
          {THEMES.filter((t) => t.categorie === categorie).map((t) => (
            <option key={t.id} value={t.id}>
              {t.libelle}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

// Thème choisi en haut de la page (à côté du titre) : toutes les cartes de la page qui le suivent (`themeEnHaut`) le prennent.
let themePage: string | null = null;
const abonnes = new Set<() => void>();
const abonner = (f: () => void) => {
  abonnes.add(f);
  return () => {
    abonnes.delete(f);
  };
};
export function choisirThemePage(id: string | null) {
  themePage = id;
  abonnes.forEach((f) => f());
}
export const useThemePage = () => useSyncExternalStore(abonner, () => themePage, () => null);

/** Menu du thème placé à côté du titre de la page : il règle toutes les cartes de la page. */
export function ChoixThemePage({ aujourdhui }: { aujourdhui: string }) {
  const [dateParis, setDateParis] = useState(aujourdhui);
  useEffect(() => {
    const actualiser = () => setDateParis(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()));
    actualiser();
    const id = setInterval(actualiser, 60_000);
    return () => clearInterval(id);
  }, []);
  const theme = useThemePage();
  return (
    <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
      <span>🎨 Thème</span>
      <span className="text-xs font-normal text-muted">{infoThemeDuJour(dateParis)}</span>
      <ChoixThemeCarte valeur={theme} onChange={choisirThemePage} className="max-w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm font-normal" />
    </label>
  );
}
