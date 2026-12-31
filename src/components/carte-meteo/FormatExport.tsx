'use client';

import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { cadrerAuFormat, capturerCanevas, exporterAuFormat, exporterEnJpg } from '@/lib/carte-meteo/ExportJpg';
import { tailleGif } from '@/lib/carte-meteo/video-gif';
import {
  CLE_DESTINATION,
  CLE_DESTINATION_MODELE,
  DESTINATIONS_EXPORT,
  EVT_DESTINATION,
  FORMATS_EXPORT,
  LARGEUR_IMPRESSION_DEFAUT_CM,
  LARGEUR_IMPRESSION_MAX_CM,
  LARGEUR_IMPRESSION_MIN_CM,
  libelleTaille,
  suffixeFichier,
  type FormatSupplementaire,
  type IdDestination,
  tailleExport,
  type IdFormatExport,
} from '@/lib/carte-meteo/formats-export';

/** Identifiant du format d'origine : l'image exportée telle qu'elle est affichée (comme avant les formats communs). */
export const FORMAT_ORIGINE = 'origine';

interface Props {
  /** Format choisi : un des quatre formats communs, ou l'identifiant d'un format supplémentaire. */
  format: string;
  onFormat: (id: string) => void;
  /** Formats propres à l'outil, après les quatre formats communs. */
  supplementaires?: FormatSupplementaire[];
  /** Propose en premier le format d'origine : l'image telle qu'elle est affichée, sans cadre ni marges. */
  origine?: boolean;
  largeurCm: number;
  onLargeurCm: (cm: number) => void;
  /** Formats proposés (tous par défaut). */
  formats?: IdFormatExport[];
  /** Ancien texte sous les vignettes : plus affiché (le choix tient sur une ligne). */
  note?: ReactNode;
  /** Ancienne présentation en colonne : sans effet, le choix tient sur une ligne qui passe à la suivante si la place manque. */
  compact?: boolean;
  className?: string;
}

/**
 * Choix du format d'export, commun à toutes les images, tableaux et graphiques, sur une ligne de petits boutons (détail en infobulle).
 * On choisit la destination (Presse, Site, Facebook, Instagram, TikTok, YouTube, Shorts, TV) ; elle donne l'un des quatre formats :
 * 4:5, 16:9, 9:16 ou presse imprimée (300 dpi à la largeur choisie).
 */
export function ChoixFormatExport({ format, onFormat, supplementaires, origine = false, largeurCm, onLargeurCm, formats, className = '' }: Props) {
  const liste = FORMATS_EXPORT.filter((f) => !formats || formats.includes(f.id));
  // Destination choisie (Facebook, TikTok…) : plusieurs partagent un format, elle dit laquelle est allumée. Gardée d'un outil à l'autre.
  const [destination, setDestination] = useState<IdDestination | null>(null);
  // Destination réglée par un modèle (Mes modèles) : son format est pris d'office, ici et dans les outils ouverts ensuite.
  const prendreFormat = useRef<(id: string) => void>(() => {});
  prendreFormat.current = (id) => {
    const d = DESTINATIONS_EXPORT.find((x) => x.id === id);
    if (!d) return;
    setDestination(d.id);
    if (liste.some((f) => f.id === d.format) && d.format !== format) onFormat(d.format);
  };
  useEffect(() => {
    try {
      const d = localStorage.getItem(CLE_DESTINATION);
      if (d && DESTINATIONS_EXPORT.some((x) => x.id === d)) {
        if (localStorage.getItem(CLE_DESTINATION_MODELE) === '1') prendreFormat.current(d);
        else setDestination(d as IdDestination);
      }
    } catch {}
    const suivre = (e: Event) => prendreFormat.current(String((e as CustomEvent<string>).detail));
    window.addEventListener(EVT_DESTINATION, suivre);
    return () => window.removeEventListener(EVT_DESTINATION, suivre);
  }, []);
  const destinations = DESTINATIONS_EXPORT.filter((d) => liste.some((f) => f.id === d.format));
  const allumee = destinations.find((d) => d.format === format && d.id === destination) ?? destinations.find((d) => d.format === format);
  const choisir = (d: (typeof DESTINATIONS_EXPORT)[number]) => {
    setDestination(d.id);
    try {
      localStorage.setItem(CLE_DESTINATION, d.id);
      // Choisie à la main : elle ne s'impose plus aux autres outils.
      localStorage.removeItem(CLE_DESTINATION_MODELE);
    } catch {}
    onFormat(d.format);
  };
  const vignette = (id: string) => {
    const f = FORMATS_EXPORT.find((x) => x.id === id);
    return f ? ([f.vignette[0] / 2, f.vignette[1] / 2] as const) : ([16, 12] as const);
  };
  const puce = (actif: boolean) => `flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${actif ? 'border-brand bg-brand-soft' : 'border-border bg-bg hover:border-brand'}`;
  const forme = (v: readonly [number, number]) => <span aria-hidden style={{ width: v[0], height: v[1] }} className="shrink-0 rounded-[2px] bg-[#1b2a4d] dark:bg-[#9fb0c3]" />;
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`} role="group" aria-label="Format de l’image">
      <span className="text-sm font-medium">Format</span>
      {origine && (
        <button type="button" title="Format d’origine : tel qu’affiché, sans marges" aria-pressed={format === FORMAT_ORIGINE} onClick={() => onFormat(FORMAT_ORIGINE)} className={puce(format === FORMAT_ORIGINE)}>
          {forme([16, 12])}
          Origine
        </button>
      )}
      {destinations.map((d) => {
        const f = liste.find((x) => x.id === d.format)!;
        return (
          <button
            key={d.id}
            type="button"
            title={`${d.libelle} · ${f.id === 'print' ? 'presse imprimée' : f.ratio} · ${libelleTaille(f.id, largeurCm)}`}
            aria-pressed={allumee?.id === d.id}
            onClick={() => choisir(d)}
            className={puce(allumee?.id === d.id)}
          >
            {forme(vignette(d.format))}
            {d.libelle}
            <span className="font-normal text-muted">{f.id === 'print' ? '' : f.ratio}</span>
          </button>
        );
      })}
      {(supplementaires ?? []).map((f) => (
        <button key={f.id} type="button" title={f.detail} aria-pressed={format === f.id} onClick={() => onFormat(f.id)} className={puce(format === f.id)}>
          {forme([f.vignette[0] / 2, f.vignette[1] / 2])}
          {f.titre}
        </button>
      ))}
      {format === 'print' && (
        <label className="flex items-center gap-1 text-xs font-medium">
          <input
            type="number"
            min={LARGEUR_IMPRESSION_MIN_CM}
            max={LARGEUR_IMPRESSION_MAX_CM}
            step={0.5}
            value={largeurCm}
            onChange={(e) => onLargeurCm(Number(e.target.value) || LARGEUR_IMPRESSION_DEFAUT_CM)}
            className="w-16 rounded-md border border-border bg-surface p-1 text-xs"
            aria-label="Largeur d’impression (cm)"
          />
          cm
        </label>
      )}
    </div>
  );
}

/** Échelle appliquée par l'aperçu du format à la carte qu'il contient : les déplacements à la souris (picto, texte) la divisent. */
export const EchelleApercu = createContext(1);

/** Couleur de fond d'un élément, ou celle du premier élément opaque qu'il contient ; `defaut` sinon. */
function fondDuContenu(el: Element | null, defaut: string): string {
  for (let n = el, i = 0; n && i < 5; n = n.firstElementChild, i++) {
    const c = getComputedStyle(n).backgroundColor;
    const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(c);
    if (m && (m[4] === undefined || Number(m[4]) > 0.98)) return `rgb(${m[1]}, ${m[2]}, ${m[3]})`;
  }
  return defaut;
}

/**
 * Aperçu du format d'export : la carte (ou le tableau) est mise dans un cadre de la proportion choisie, à l'échelle où elle sera exportée,
 * centrée sur un fond uni, sans déformation. Même règle que l'export : sans marge si la proportion est déjà celle du cadre, sinon 4 % de marge.
 */
export function ApercuFormat({ format, children }: { format: string; children: ReactNode }) {
  const f = FORMATS_EXPORT.find((x) => x.id === format);
  const cadre = useRef<HTMLDivElement>(null);
  const interieur = useRef<HTMLDivElement>(null);
  const [mesure, setMesure] = useState({ echelle: 1, largeur: 0 });
  const [fond, setFond] = useState('#0b2a4a');
  const rapport = f ? f.largeur / f.hauteur : 1;

  useEffect(() => {
    const c = cadre.current;
    const i = interieur.current;
    if (!c || !i || !f) return;
    const mesurer = () => {
      // Largeur de la carte : celle de la colonne où elle était affichée avant l'aperçu.
      const colonne = c.parentElement?.clientWidth ?? c.clientWidth;
      const fw = c.clientWidth;
      const fh = c.clientHeight;
      const cw = Math.max(i.scrollWidth, colonne);
      const ch = i.offsetHeight;
      if (!fw || !fh || !cw || !ch) return;
      const memeProportion = Math.abs(cw / ch - fw / fh) < 0.02;
      const marge = memeProportion ? 0 : Math.min(fw, fh) * 0.04;
      const echelle = Math.min((fw - 2 * marge) / cw, (fh - 2 * marge) / ch);
      setMesure((a) => (Math.abs(a.echelle - echelle) < 0.001 && a.largeur === colonne ? a : { echelle, largeur: colonne }));
      setFond(fondDuContenu(i.firstElementChild, '#0b2a4a'));
    };
    mesurer();
    const obs = new ResizeObserver(mesurer);
    obs.observe(c);
    obs.observe(i);
    if (c.parentElement) obs.observe(c.parentElement);
    return () => obs.disconnect();
  }, [f, format]);

  if (!f) return <>{children}</>;
  return (
    <div
      ref={cadre}
      style={{ position: 'relative', width: '100%', maxWidth: `min(100%, calc(88vh * ${rapport}))`, aspectRatio: `${f.largeur} / ${f.id === 'print' ? f.largeur * 1.25 : f.hauteur}`, margin: '0 auto', overflow: 'hidden', borderRadius: 8, background: fond }}
    >
      <div ref={interieur} data-echelle-apercu={mesure.echelle} style={{ position: 'absolute', left: '50%', top: '50%', width: mesure.largeur || '100%', transform: `translate(-50%, -50%) scale(${mesure.echelle})`, transformOrigin: 'center' }}>
        <EchelleApercu.Provider value={mesure.echelle}>{children}</EchelleApercu.Provider>
      </div>
    </div>
  );
}

const CADRE_4X5 = { largeur: 720, hauteur: 900 };
const CADRE_9X16 = { largeur: 720, hauteur: 1280 };

/**
 * Format d'export d'un outil : état, sélecteur prêt à poser dans la page et fonction d'export.
 * `defaut` : format préchoisi. Avec `'origine'`, le sélecteur propose en premier le format d'origine (l'image telle qu'avant les formats
 * communs) ; c'est le choix par défaut des outils dont l'image n'est pas redessinée pour chaque format.
 */
export function useFormatExport(defaut: IdFormatExport | typeof FORMAT_ORIGINE = '16x9', options?: { formats?: IdFormatExport[]; note?: ReactNode | false; compact?: boolean }) {
  const avecOrigine = defaut === FORMAT_ORIGINE;
  const [choix, setChoix] = useState<IdFormatExport | typeof FORMAT_ORIGINE>(defaut);
  const [largeurCm, setLargeurCm] = useState(LARGEUR_IMPRESSION_DEFAUT_CM);
  const origine = choix === FORMAT_ORIGINE;
  // Format numérique de référence (le format d'origine n'en a pas : les outils redessinés n'utilisent jamais l'origine).
  const format: IdFormatExport = origine ? '16x9' : choix;
  const taille = tailleExport(format, largeurCm);

  const selecteur = (
    <ChoixFormatExport
      format={choix}
      onFormat={(id) => setChoix(id as IdFormatExport | typeof FORMAT_ORIGINE)}
      origine={avecOrigine}
      largeurCm={largeurCm}
      onLargeurCm={setLargeurCm}
      formats={options?.formats}
      className={options?.compact ? '' : 'my-2'}
    />
  );

  /** Exporte `noeud` (de taille logique largeur × hauteur) au format choisi. */
  const exporter = (noeud: HTMLElement, nomFichier: string, largeur: number, hauteur: number, fond?: string, id?: IdFormatExport) => {
    if (origine && !id) return exporterEnJpg(noeud, nomFichier, largeur, hauteur, fond);
    const f = id ?? format;
    return exporterAuFormat(noeud, `${nomFichier}-${suffixeFichier(f, largeurCm)}`, largeur, hauteur, tailleExport(f, largeurCm), fond);
  };

  /** Image de `noeud` pour un GIF (960 px au plus), au format choisi ; la presse imprimée n'anime rien : le GIF y prend le format 4:5. */
  const capturerGif = (noeud: HTMLElement, largeur: number, hauteur: number, fond = '#0b2a4a') => {
    if (origine) return capturerCanevas(noeud, largeur, hauteur, Math.min(1.5, 960 / Math.max(largeur, hauteur)), fond);
    const t = tailleExport(format === 'print' ? '4x5' : format, largeurCm);
    return cadrerAuFormat(noeud, largeur, hauteur, tailleGif(t.largeur, t.hauteur), fond);
  };

  // Cadre 1280 × 720 (graphiques et cartes dessinés dans le cadre commun) : 16:9 garde la taille habituelle (carré sur petit écran) ; les formats hauts
  // sont dessinés en 720 px de large, à leurs proportions.
  const cadre = format === '16x9' ? undefined : format === '9x16' ? CADRE_9X16 : CADRE_4X5;

  /** Aperçu : met la carte (ou le tableau) dans un cadre de la proportion choisie, comme elle sera exportée ; sans cadre pour le format d'origine. */
  const apercu = (contenu: ReactNode) => (origine ? contenu : <ApercuFormat format={format}>{contenu}</ApercuFormat>);

  /** Format 16:9 choisi : les cartes plus étroites (France en 4:3) s'élargissent à 1280 × 720 pour remplir tout le cadre. */
  const en16x9 = choix === '16x9';

  return { format, en16x9, setFormat: (id: IdFormatExport) => setChoix(id), largeurCm, setLargeurCm, taille, selecteur, exporter, capturerGif, cadre, apercu };
}
