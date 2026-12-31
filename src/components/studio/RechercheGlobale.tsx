'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { familleDe, PAR_ADRESSE, type Entree } from '@/lib/studio/catalogue';
import { chercher } from '@/lib/studio/recherche';
import Icone from './Icone';
import { useMemoire } from './memoire';

/** Fenêtre de recherche (Ctrl K) : tous les outils, les cartes du Studio, les calculateurs et les sites liés. */
export default function RechercheGlobale({ entrees, fermer }: { entrees: Entree[]; fermer: () => void }) {
  const router = useRouter();
  const { favoris, recents } = useMemoire();
  const [q, setQ] = useState('');
  const [choix, setChoix] = useState(0);
  const champ = useRef<HTMLInputElement>(null);
  const liste = useRef<HTMLUListElement>(null);
  const parAdresse = useMemo(() => new Map(entrees.map((e) => [e.href, e])), [entrees]);

  // Sans texte : les outils récents puis les favoris.
  const resultats = useMemo(() => {
    if (q.trim()) return chercher(q, entrees, 30);
    const deja = new Set<string>();
    return [...recents.map((r) => r.href), ...favoris]
      .filter((h) => !deja.has(h) && deja.add(h))
      .map((h) => parAdresse.get(h) ?? PAR_ADRESSE.get(h))
      .filter((e): e is Entree => !!e)
      .slice(0, 10);
  }, [q, entrees, recents, favoris, parAdresse]);

  useEffect(() => setChoix(0), [q]);
  useEffect(() => {
    champ.current?.focus();
    const avant = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = avant;
    };
  }, []);
  useEffect(() => {
    liste.current?.querySelector(`[data-rang="${choix}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [choix]);

  const aller = (e: Entree) => {
    fermer();
    if (e.externe) window.open(e.href, '_blank', 'noopener');
    else router.push(e.href);
  };
  const touche = (ev: React.KeyboardEvent) => {
    if (ev.key === 'Escape') fermer();
    else if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      setChoix((c) => Math.min(c + 1, resultats.length - 1));
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      setChoix((c) => Math.max(c - 1, 0));
    } else if (ev.key === 'Enter' && resultats[choix]) {
      ev.preventDefault();
      aller(resultats[choix]);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/40 p-3 pt-[8vh] backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && fermer()}>
      <div role="dialog" aria-modal="true" aria-label="Rechercher un outil" className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl" onKeyDown={touche}>
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Icone nom="loupe" className="h-5 w-5 text-muted" />
          <input
            ref={champ}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rafales, marées, tramontane, records, état des routes, quiz…"
            aria-label="Rechercher un outil"
            aria-controls="resultats-recherche"
            aria-activedescendant={resultats[choix] ? `resultat-${choix}` : undefined}
            autoComplete="off"
            className="min-h-[56px] flex-1 bg-transparent text-[17px] outline-none"
          />
          <button type="button" onClick={fermer} className="rounded-md border border-border px-2 py-1 text-xs text-muted" aria-label="Fermer la recherche">
            Échap
          </button>
        </div>
        <p role="status" className="sr-only">
          {q ? `${resultats.length} résultat${resultats.length > 1 ? 's' : ''}` : ''}
        </p>
        <ul ref={liste} id="resultats-recherche" role="listbox" className="overflow-y-auto p-2">
          {!q && resultats.length > 0 && <li className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wider text-muted">Récents et favoris</li>}
          {q && resultats.length === 0 && <li className="p-4 text-muted">Aucun outil ne correspond à « {q} ».</li>}
          {!q && resultats.length === 0 && <li className="p-4 text-muted">Tapez le nom d’un outil, d’une mesure ou d’un phénomène.</li>}
          {resultats.map((e, i) => {
            const f = familleDe(e.famille);
            return (
              <li key={e.href} id={`resultat-${i}`} data-rang={i} role="option" aria-selected={i === choix}>
                <button
                  type="button"
                  onClick={() => aller(e)}
                  onMouseMove={() => setChoix(i)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left ${i === choix ? 'bg-bg' : ''}`}
                >
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: f.couleur }} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">{e.libelle}</span>
                    <span className="block text-xs text-muted">
                      {f.titre}
                      {e.rubrique ? ` · ${e.rubrique}` : ''}
                      {e.externe ? ' · autre site' : ''}
                    </span>
                  </span>
                  {i === choix && <span className="text-xs text-muted">Entrée ↵</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
