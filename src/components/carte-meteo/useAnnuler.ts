import { useEffect, useId, useRef, useState, type RefObject } from 'react';

const MAX_ETAPES = 60;
/** Dernière carte touchée : quand la page en montre plusieurs, Ctrl+Z n'agit que sur celle-là. */
let derniereCarte = '';

/**
 * « Annuler » et « Rétablir » des retouches d'une carte. `etat` réunit les retouches ; un geste (un glissé, une saisie dans une case, un clic)
 * fait une seule étape. L'historique repart de zéro quand `base` change (nouvelles prévisions chargées), et rien n'est noté avant le
 * premier geste : les réglages retrouvés à l'ouverture ne s'annulent pas.
 */
export function useAnnuler<T extends Record<string, unknown>>(etat: T, base: readonly unknown[], remettre: (e: T) => void, racine: RefObject<HTMLElement | null>, actif: boolean) {
  const id = useId();
  const passe = useRef<T[]>([]);
  const futur = useRef<T[]>([]);
  const vu = useRef({ etat, base });
  const geste = useRef(0);
  const gesteNote = useRef(0);
  const saut = useRef(false);
  const [, rafraichir] = useState(0);

  useEffect(() => {
    const avant = vu.current;
    const change = Object.keys(etat).some((k) => etat[k] !== avant.etat[k]);
    const recharge = base.some((b, i) => b !== avant.base[i]);
    if (!change && !recharge) return;
    vu.current = { etat, base };
    if (recharge || geste.current === 0) {
      passe.current = [];
      futur.current = [];
    } else if (saut.current) saut.current = false;
    else {
      if (geste.current !== gesteNote.current || !passe.current.length) passe.current = [...passe.current, avant.etat].slice(-MAX_ETAPES);
      gesteNote.current = geste.current;
      futur.current = [];
    }
    rafraichir((n) => n + 1);
  });

  function aller(sens: 'annuler' | 'retablir') {
    const [de, vers] = sens === 'annuler' ? [passe, futur] : [futur, passe];
    const cible = de.current.at(-1);
    if (!cible) return;
    de.current = de.current.slice(0, -1);
    vers.current = [...vers.current, vu.current.etat];
    saut.current = true;
    gesteNote.current = -1;
    remettre(cible);
  }
  const allerRef = useRef(aller);
  allerRef.current = aller;

  useEffect(() => {
    const nouveau = (e: Event) => {
      geste.current++;
      if (racine.current?.contains(e.target as Node)) derniereCarte = id;
    };
    const clavier = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') geste.current++;
      const touche = e.key.toLowerCase();
      if (!actif || !(e.ctrlKey || e.metaKey) || e.altKey || (touche !== 'z' && touche !== 'y') || derniereCarte !== id) return;
      // Dans une case de texte, Ctrl+Z corrige la frappe, comme partout.
      const c = e.target as HTMLElement;
      if (c.isContentEditable || c.tagName === 'TEXTAREA' || (c.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'button', 'color'].includes((c as HTMLInputElement).type))) return;
      e.preventDefault();
      allerRef.current(touche === 'y' || e.shiftKey ? 'retablir' : 'annuler');
    };
    window.addEventListener('pointerdown', nouveau, true);
    window.addEventListener('focusin', nouveau, true);
    window.addEventListener('keydown', clavier, true);
    return () => {
      window.removeEventListener('pointerdown', nouveau, true);
      window.removeEventListener('focusin', nouveau, true);
      window.removeEventListener('keydown', clavier, true);
    };
  }, [id, actif, racine]);

  return { annuler: () => aller('annuler'), retablir: () => aller('retablir'), nbAnnuler: passe.current.length, nbRetablir: futur.current.length };
}
