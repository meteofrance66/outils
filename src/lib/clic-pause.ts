import type { MouseEvent } from 'react';

/** Signe bref au milieu de la vidéo : ⏸ ou ▶, selon ce que le clic vient de faire. Posé sur la page, jamais dans l'image exportée. */
function signaler(cible: Element, texte: string) {
  const r = cible.getBoundingClientRect();
  const haut = Math.max(r.top, 0);
  const bas = Math.min(r.bottom, window.innerHeight);
  const signe = document.createElement('div');
  signe.textContent = texte;
  signe.setAttribute('aria-hidden', 'true');
  signe.style.cssText = `position:fixed;left:${r.left + r.width / 2}px;top:${(haut + bas) / 2}px;width:88px;height:88px;margin:-44px 0 0 -44px;border-radius:50%;background:rgba(0,0,0,0.6);color:#fff;font:40px/88px sans-serif;text-align:center;pointer-events:none;z-index:9999`;
  document.body.appendChild(signe);
  setTimeout(() => signe.remove(), 700);
  signe.animate?.([{ opacity: 1, transform: 'scale(0.8)' }, { opacity: 1, transform: 'scale(1)', offset: 0.4 }, { opacity: 0, transform: 'scale(1.25)' }], { duration: 700, fill: 'forwards' });
}

/**
 * Clic sur une vidéo : pause, puis reprise au même endroit. À étaler sur l'élément qui montre la vidéo.
 * `actif` faux (création du fichier en cours, carte fixe) : le clic ne fait rien.
 */
export function clicPause(enLecture: boolean, basculer: () => void, actif = true) {
  if (!actif) return {};
  return {
    'data-clic-pause': '',
    title: enLecture ? 'Cliquez pour mettre en pause' : 'Cliquez pour lancer la lecture',
    onClick: (e: MouseEvent<HTMLElement>) => {
      signaler(e.currentTarget, enLecture ? '⏸\uFE0E' : '▶\uFE0E');
      basculer();
    },
  };
}
