'use client';

import { useEffect, useRef, useState } from 'react';
import { attendreGif, envoyerGif } from '@/lib/carte-meteo/lien-gif';

/** « GIF animé », à côté du bouton de la vidéo MP4 : la même animation, en boucle et sans son. « Lien du GIF » le met en ligne et donne son adresse. */
export default function BoutonGif({ onClick, disabled, className = '' }: { onClick: () => void; disabled?: boolean; className?: string }) {
  const [envoi, setEnvoi] = useState('');
  const [lien, setLien] = useState('');
  const [erreur, setErreur] = useState('');
  const [copie, setCopie] = useState('');
  const present = useRef(true);
  useEffect(() => {
    present.current = true;
    return () => {
      present.current = false;
      attendreGif(null);
    };
  }, []);

  const copier = (adresse: string) => navigator.clipboard.writeText(adresse).then(() => setCopie('Copié ✓'), () => setCopie('')).then(() => setTimeout(() => setCopie(''), 2500));
  const creer = (avecLien: boolean) => {
    setErreur('');
    setLien('');
    attendreGif(avecLien ? async (blob, nom) => {
      try {
        setEnvoi('Mise en ligne du GIF… 0 %');
        const adresse = await envoyerGif(blob, nom, (p) => present.current && setEnvoi(`Mise en ligne du GIF… ${Math.round(p * 100)} %`));
        if (!present.current) return;
        setLien(adresse);
        // Refusé par certains navigateurs après une longue attente : le bouton « Copier le lien » reste là.
        copier(adresse);
      } catch (e) {
        if (present.current) setErreur(e instanceof Error ? e.message : 'Le lien n’a pas pu être créé.');
      } finally {
        if (present.current) setEnvoi('');
      }
    } : null);
    onClick();
  };
  const style = `rounded-lg border border-[#e00020] px-4 py-2 text-sm font-semibold text-[#e00020] disabled:opacity-60 ${className}`;
  return (
    <>
      <button type="button" onClick={() => creer(false)} disabled={disabled || !!envoi} title="La même animation en GIF : en boucle, sans son, grand côté de 960 px au plus (15 Mo environ au plus)" className={style}>
        🖼 GIF animé
      </button>
      <button type="button" onClick={() => creer(true)} disabled={disabled || !!envoi} title="Crée le GIF, le met en ligne et donne son adresse à copier. Toute personne qui a le lien peut voir le GIF." className={style}>
        🔗 Lien du GIF
      </button>
      {envoi && <span role="status" className="text-sm font-medium">{envoi}</span>}
      {erreur && <span role="alert" className="text-sm text-danger">{erreur}</span>}
      {lien && (
        <div role="status" className="flex w-full min-w-0 basis-full flex-wrap items-center gap-2 rounded-xl border-2 border-[#e00020] bg-surface p-3">
          <label className="flex min-w-0 flex-1 basis-72 items-center gap-2 text-sm font-semibold">
            <span className="shrink-0">🔗 Lien du GIF</span>
            <input readOnly value={lien} onFocus={(e) => e.target.select()} className="w-full min-w-0 rounded-lg border border-border bg-bg p-2 text-sm font-normal" />
          </label>
          <button type="button" onClick={() => copier(lien)} className="rounded-lg bg-[#e00020] px-4 py-2 text-sm font-semibold text-white">{copie || 'Copier le lien'}</button>
          <a href={lien} target="_blank" rel="noreferrer" className="rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:border-[#e00020]">Ouvrir</a>
        </div>
      )}
    </>
  );
}
