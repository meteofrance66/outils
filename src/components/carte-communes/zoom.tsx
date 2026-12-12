'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import type { Vue } from '@/lib/carte-meteo/projection-france';

/**
 * Zoom (k) et décalage (fx, fy, en fraction de la largeur et de la hauteur de la carte) appliqués à la vue de base de la zone. En
 * fractions, le cadrage survit à un changement de taille de la carte (barre de défilement, rotation d'écran, format d'export).
 */
type Cadrage = { k: number; fx: number; fy: number };
const NEUTRE: Cadrage = { k: 1, fx: 0, fy: 0 };
const ZOOM_MAX = 12;
const appliquer = (v: Vue, c: Cadrage, l: number, h: number): Vue => ({ ...v, echelle: v.echelle * c.k, tx: v.tx * c.k + c.fx * l, ty: v.ty * c.k + c.fy * h });
const surBouton = (e: { target: EventTarget }) => !!(e.target as Element).closest?.('button');

interface Options {
  /** Conteneur de la carte (celui qui reçoit les gestes et porte le canvas). */
  zoneCarte: HTMLDivElement | null;
  /** Taille logique de la carte. */
  dim: { l: number; h: number };
  /** Vue d'ensemble de la zone, sans zoom. */
  vueBase: Vue | null;
  /** Change quand la zone affichée change (France, région, département) : retour à la vue d'ensemble. Clé en valeurs, pas en objet. */
  cleZone: string;
  /** Contours simplifiés (vue France ou région) : invite à choisir un département quand on zoome fort. */
  contoursSimplifies: boolean;
  encre: string;
}

/**
 * Zoom et déplacement d'une carte communale dessinée sur canvas : Ctrl (⌘) + molette, double-clic (Maj : dézoom), boutons + / − /
 * retour, glisser, pincer. « cadrage » suit le geste en direct (le canvas déjà dessiné est agrandi en CSS) ; « dessine » est le
 * cadrage du dernier dessin net, refait peu après la fin du geste. L'export reprend la vue affichée (commandes hors export).
 */
export function useZoomCarte({ zoneCarte, dim, vueBase, cleZone, contoursSimplifies, encre }: Options) {
  const [cadrage, setCadrage] = useState<Cadrage>(NEUTRE);
  const [dessine, setDessine] = useState<Cadrage>(NEUTRE);
  const [aideZoom, setAideZoom] = useState(false);
  useEffect(() => {
    setCadrage(NEUTRE);
    setDessine(NEUTRE);
  }, [cleZone]);
  useEffect(() => {
    const t = setTimeout(() => setDessine(cadrage), 180);
    return () => clearTimeout(t);
  }, [cadrage]);

  const zoomer = (f: number, sx: number, sy: number) =>
    setCadrage((c) => {
      const k = Math.min(ZOOM_MAX, Math.max(1, c.k * f));
      if (k <= 1.001 || !dim.l) return NEUTRE;
      const r = k / c.k;
      const x = c.fx * dim.l;
      const y = c.fy * dim.h;
      return { k, fx: (sx - (sx - x) * r) / dim.l, fy: (sy - (sy - y) * r) / dim.h };
    });
  /** Position d'un événement en pixels logiques de la carte (l'aperçu est réduit en CSS). */
  const local = (e: { clientX: number; clientY: number }) => {
    const b = zoneCarte!.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * dim.l, y: ((e.clientY - b.top) / b.height) * dim.h };
  };

  const pointeurs = useRef(new Map<number, { x: number; y: number }>());
  const aBouge = useRef(false);
  function pointeurBas(e: PointerEvent) {
    if (surBouton(e) || !zoneCarte) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    pointeurs.current.set(e.pointerId, local(e));
    if (pointeurs.current.size === 1) aBouge.current = false;
  }
  function pointeurDeplace(e: PointerEvent) {
    const avant = pointeurs.current.get(e.pointerId);
    if (!avant) return;
    const ici = local(e);
    if (pointeurs.current.size === 1) {
      const dx = ici.x - avant.x;
      const dy = ici.y - avant.y;
      if (aBouge.current || Math.hypot(dx, dy) > 3) {
        aBouge.current = true;
        setCadrage((c) => (c.k > 1 && dim.l ? { ...c, fx: c.fx + dx / dim.l, fy: c.fy + dy / dim.h } : c));
      } else return; // petit tremblement : on garde le point de départ pour distinguer clic et glissement
    } else if (pointeurs.current.size === 2) {
      const autre = [...pointeurs.current].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(avant.x - autre.x, avant.y - autre.y);
      const d1 = Math.hypot(ici.x - autre.x, ici.y - autre.y);
      aBouge.current = true;
      if (d0 > 0) zoomer(d1 / d0, (ici.x + autre.x) / 2, (ici.y + autre.y) / 2);
    }
    pointeurs.current.set(e.pointerId, ici);
  }
  const pointeurHaut = (e: PointerEvent) => pointeurs.current.delete(e.pointerId);

  // L'écouteur de molette est posé une fois : il passe par cette référence pour toujours appeler la version à jour.
  const zoomerRef = useRef(zoomer);
  zoomerRef.current = zoomer;
  useEffect(() => {
    const el = zoneCarte;
    if (!el) return;
    let minuterie: ReturnType<typeof setTimeout> | undefined;
    const molette = (e: WheelEvent) => {
      // Molette seule : la page défile ; Ctrl (ou ⌘, ou pincement du pavé tactile) + molette : zoom.
      if (!e.ctrlKey && !e.metaKey) {
        setAideZoom(true);
        clearTimeout(minuterie);
        minuterie = setTimeout(() => setAideZoom(false), 1400);
        return;
      }
      e.preventDefault();
      const b = el.getBoundingClientRect();
      zoomerRef.current(Math.exp(-e.deltaY * 0.002), ((e.clientX - b.left) / b.width) * el.offsetWidth, ((e.clientY - b.top) / b.height) * el.offsetHeight);
    };
    el.addEventListener('wheel', molette, { passive: false });
    return () => {
      el.removeEventListener('wheel', molette);
      clearTimeout(minuterie);
    };
  }, [zoneCarte]);

  /** Vrai si le clic doit sélectionner une commune : ni bouton, ni second clic d'un double-clic, ni fin d'un glissement. */
  function clicDeSelection(e: MouseEvent) {
    if (e.detail > 1 || surBouton(e)) return false;
    if (aBouge.current) {
      aBouge.current = false;
      return false;
    }
    return true;
  }

  const zoome = cadrage.k > 1;
  const propsZone = {
    onPointerDown: pointeurBas,
    onPointerMove: pointeurDeplace,
    onPointerUp: pointeurHaut,
    onPointerCancel: pointeurHaut,
    onDoubleClick: (e: MouseEvent) => {
      if (surBouton(e) || !zoneCarte) return;
      const q = local(e);
      zoomer(e.shiftKey ? 1 / 2 : 2, q.x, q.y);
    },
    // Sans zoom, un doigt fait défiler la page ; zoomée, la carte se déplace au doigt.
    style: { overflow: 'hidden', touchAction: zoome ? 'none' : 'pan-y' } satisfies CSSProperties,
  };
  // Agrandissement CSS provisoire du dernier dessin, le temps qu'il soit refait au cadrage courant.
  const kr = cadrage.k / dessine.k;
  const styleCanvas: CSSProperties = {
    cursor: zoome ? 'grab' : 'pointer',
    transform: `translate(${(cadrage.fx - kr * dessine.fx) * dim.l}px, ${(cadrage.fy - kr * dessine.fy) * dim.h}px) scale(${kr})`,
    transformOrigin: '0 0',
  };

  // Commandes (hors export), à taille d'écran constante malgré la réduction de l'aperçu.
  const ea = zoneCarte && dim.l ? zoneCarte.getBoundingClientRect().width / dim.l || 1 : 1;
  const bouton = (libelle: string, titre: string, action: () => void) => (
    <button
      type="button"
      title={titre}
      aria-label={titre}
      onClick={(e) => {
        e.stopPropagation();
        action();
      }}
      style={{ width: 34 / ea, height: 34 / ea, fontSize: 20 / ea, lineHeight: 1, fontWeight: 700, background: 'rgba(255,255,255,0.95)', color: encre, border: `${1 / ea}px solid #b9b4aa`, borderRadius: 6 / ea, cursor: 'pointer', padding: 0 }}
    >
      {libelle}
    </button>
  );
  const bulle = (texte: string) => (
    <div className="cmap-sans-export" style={{ position: 'absolute', left: '50%', top: 8 / ea, transform: 'translateX(-50%)', background: 'rgba(17,17,17,0.82)', color: '#fff', fontSize: 13 / ea, padding: `${5 / ea}px ${10 / ea}px`, borderRadius: 6 / ea, pointerEvents: 'none', whiteSpace: 'nowrap', zIndex: 2 }}>
      {texte}
    </div>
  );
  const calques: ReactNode = (
    <>
      <div className="cmap-sans-export" style={{ position: 'absolute', top: 6 / ea, right: 6 / ea, display: 'flex', flexDirection: 'column', gap: 4 / ea, zIndex: 2 }}>
        {bouton('+', 'Zoomer', () => zoomer(1.6, dim.l / 2, dim.h / 2))}
        {bouton('−', 'Dézoomer', () => zoomer(1 / 1.6, dim.l / 2, dim.h / 2))}
        {zoome && bouton('⟲', 'Revenir à la vue de départ', () => setCadrage(NEUTRE))}
      </div>
      {aideZoom && bulle('Ctrl + molette (⌘ sur Mac) pour zoomer')}
      {!aideZoom && contoursSimplifies && cadrage.k >= 3 && bulle('Contours simplifiés : choisissez un département pour le détail')}
    </>
  );

  // Mémorisée : sert de dépendance à l'effet de dessin, qui ne doit pas tourner à chaque rendu.
  const vueDessin = useMemo(() => (vueBase ? appliquer(vueBase, dessine, dim.l, dim.h) : null), [vueBase, dessine, dim.l, dim.h]);
  return {
    /** Vue du dernier dessin net : à utiliser pour dessiner le canvas. */
    vueDessin,
    /** Vue affichée à l'instant : clics et calques SVG. */
    vue: vueBase ? appliquer(vueBase, cadrage, dim.l, dim.h) : null,
    /** Le visuel montre une partie de la zone (à signaler dans les mentions). */
    agrandie: dessine.k > 1,
    local,
    clicDeSelection,
    propsZone,
    styleCanvas,
    calques,
  };
}

export const MENTION_VUE_AGRANDIE = 'Vue agrandie : les effectifs portent sur toute la zone.';
