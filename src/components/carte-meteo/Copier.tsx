'use client';

import { useState } from 'react';

export const simple = 'inline-block rounded-lg border border-border bg-bg px-3 py-1.5 text-sm font-semibold hover:border-red-600';
export const rouge = 'inline-block rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700';

/** Bouton qui copie un texte et le confirme. */
export default function Copier({ texte, nom, fort }: { texte: string; nom: string; fort?: boolean }) {
  const [etat, setEtat] = useState('');
  return (
    <button
      type="button"
      className={fort ? rouge : simple}
      onClick={() => {
        navigator.clipboard.writeText(texte).then(() => setEtat('Copié ✓'), () => setEtat('Copie impossible')).then(() => setTimeout(() => setEtat(''), 2000));
      }}
    >
      <span aria-live="polite">{etat || nom}</span>
    </button>
  );
}
