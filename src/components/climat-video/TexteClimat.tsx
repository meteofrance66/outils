'use client';

import { useState } from 'react';
import { useTexteIA } from '@/components/carte-meteo/TexteIA';
import { carteClimat, texteClimat, type ResumeClimat } from '@/lib/climat-video/textes';

/**
 * Texte d'accompagnement des outils climatologiques, à copier pour la publication : « Générer le texte » (phrases écrites à partir des
 * chiffres de l'image, sans IA) et « Texte IA ». Le texte ne va pas sur l'image.
 */
export default function TexteClimat({ resume }: { resume: () => ResumeClimat | null }) {
  const [ouvert, setOuvert] = useState(false);
  const [format, setFormat] = useState<'court' | 'long'>('court');
  const [texte, setTexte] = useState('');
  const [copie, setCopie] = useState(false);
  const ia = useTexteIA(() => {
    const r = resume();
    return r && carteClimat(r);
  }, { x: 0, largeur: 1000 }, true);

  function rediger(f = format) {
    const r = resume();
    setTexte(r ? texteClimat(r, f) : '');
    setOuvert(true);
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => rediger()} className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium" title="Rédiger un texte à partir des chiffres de l’image (sans IA)">
          📝 Générer le texte
        </button>
        {ia.bouton}
      </div>
      {ouvert && (
        <div className="w-full rounded-lg border border-border bg-surface p-3">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-semibold">Texte</span>
            <select
              value={format}
              onChange={(e) => {
                const f = e.target.value as 'court' | 'long';
                setFormat(f);
                rediger(f);
              }}
              aria-label="Format du texte"
              className="rounded-md border border-border bg-surface p-1 text-sm"
            >
              <option value="court">Court (réseaux sociaux)</option>
              <option value="long">Long (article)</option>
            </select>
            <button
              type="button"
              disabled={!texte}
              onClick={() => {
                void navigator.clipboard?.writeText(texte).then(() => {
                  setCopie(true);
                  setTimeout(() => setCopie(false), 1500);
                });
              }}
              className="btn-ghost rounded-md px-2 py-1 text-xs"
            >
              {copie ? 'Copié ✓' : 'Copier'}
            </button>
            <button type="button" onClick={() => setOuvert(false)} className="ml-auto text-xs text-muted" aria-label="Fermer le texte">
              Fermer
            </button>
          </div>
          <textarea
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            rows={format === 'long' ? 12 : 7}
            placeholder="Pas encore de données."
            className="mt-2 w-full rounded-lg border border-border bg-surface p-2 text-sm"
          />
          <p className="text-xs text-muted">Texte écrit à partir des chiffres de l’image ; il reste modifiable.</p>
        </div>
      )}
      {ia.panneau}
    </div>
  );
}
