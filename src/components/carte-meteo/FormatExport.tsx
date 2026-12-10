'use client';

import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { exporterAuFormat, exporterEnJpg } from '@/lib/carte-meteo/ExportJpg';
import {
  FORMATS_EXPORT,
  LARGEUR_IMPRESSION_DEFAUT_CM,
  LARGEUR_IMPRESSION_MAX_CM,
  LARGEUR_IMPRESSION_MIN_CM,
  libelleTaille,
  suffixeFichier,
  type FormatSupplementaire,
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
  /** Remarque affichée sous les vignettes. */
  note?: ReactNode;
  /** Colonne étroite : une vignette par ligne. */
  compact?: boolean;
  className?: string;
}

/**
 * Choix du format d'export, commun à toutes les images, tableaux et graphiques : 4:5 (Facebook / Instagram), 16:9 (presse en ligne),
 * 9:16 (stories / TikTok) et presse imprimée (300 dpi à la largeur choisie).
 */
export function ChoixFormatExport({ format, onFormat, supplementaires, origine = false, largeurCm, onLargeurCm, formats, note, compact = false, className = '' }: Props) {
  const liste = FORMATS_EXPORT.filter((f) => !formats || formats.includes(f.id));
  return (
    <div className={className}>
      <div className={`flex w-full gap-2 ${compact ? 'flex-col' : 'flex-wrap items-center'}`} role="group" aria-label="Format de l’image">
        {origine && (
          <button
            type="button"
            aria-pressed={format === FORMAT_ORIGINE}
            onClick={() => onFormat(FORMAT_ORIGINE)}
            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left ${compact ? 'w-full' : ''} ${format === FORMAT_ORIGINE ? 'border-[#e00020] bg-[#e00020]/10' : 'border-border bg-bg hover:border-[#e00020]'}`}
          >
            <span aria-hidden style={{ width: 34, height: 26 }} className="shrink-0 rounded-[3px] bg-[#1b2a4d]" />
            <span className="text-[13px] leading-tight">
              <b>Format d’origine</b>
              <br />
              <span className="text-muted">Tel qu’affiché, sans marges</span>
            </span>
          </button>
        )}
        {liste.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={format === f.id}
            onClick={() => onFormat(f.id)}
            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left ${compact ? 'w-full' : ''} ${format === f.id ? 'border-[#e00020] bg-[#e00020]/10' : 'border-border bg-bg hover:border-[#e00020]'}`}
          >
            <span aria-hidden style={{ width: f.vignette[0], height: f.vignette[1] }} className="shrink-0 rounded-[3px] bg-[#1b2a4d]" />
            <span className="text-[13px] leading-tight">
              <b>{f.id === 'print' ? f.usage : f.ratio}</b>
              {f.id !== 'print' && ` · ${f.usage}`}
              <br />
              <span className="text-muted">{libelleTaille(f.id, largeurCm)}</span>
            </span>
          </button>
        ))}
        {supplementaires?.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={format === f.id}
            onClick={() => onFormat(f.id)}
            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left ${compact ? 'w-full' : ''} ${format === f.id ? 'border-[#e00020] bg-[#e00020]/10' : 'border-border bg-bg hover:border-[#e00020]'}`}
          >
            <span aria-hidden style={{ width: f.vignette[0], height: f.vignette[1] }} className="shrink-0 rounded-[3px] bg-[#1b2a4d]" />
            <span className="text-[13px] leading-tight">
              <b>{f.titre}</b>
              <br />
              <span className="text-muted">{f.detail}</span>
            </span>
          </button>
        ))}
        {format === 'print' && (
          <label className="flex items-center gap-2 text-sm font-medium">
            Largeur d’impression
            <input
              type="number"
              min={LARGEUR_IMPRESSION_MIN_CM}
              max={LARGEUR_IMPRESSION_MAX_CM}
              step={0.5}
              value={largeurCm}
              onChange={(e) => onLargeurCm(Number(e.target.value) || LARGEUR_IMPRESSION_DEFAUT_CM)}
              className="w-20 rounded-lg border border-border bg-surface p-1.5 text-sm"
            />
            cm
          </label>
        )}
      </div>
      {note ? <p className="mt-1.5 text-xs text-muted">{note}</p> : null}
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
const NOTE_CADRE = 'Si l’image n’a pas la proportion du format choisi, elle est centrée sur un fond uni, sans déformation ni découpe : toutes les données restent visibles.';
const NOTE_ORIGINE = 'Format d’origine : l’image est exportée telle qu’elle est affichée, sans cadre ni marges. Les autres formats la centrent sur un fond uni, sans déformation.';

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
      note={options?.note === false ? undefined : (options?.note ?? (origine ? NOTE_ORIGINE : NOTE_CADRE))}
      compact={options?.compact}
      className={options?.compact ? '' : 'my-3 rounded-xl border border-border bg-surface p-3'}
    />
  );

  /** Exporte `noeud` (de taille logique largeur × hauteur) au format choisi. */
  const exporter = (noeud: HTMLElement, nomFichier: string, largeur: number, hauteur: number, fond?: string, id?: IdFormatExport) => {
    if (origine && !id) return exporterEnJpg(noeud, nomFichier, largeur, hauteur, fond);
    const f = id ?? format;
    return exporterAuFormat(noeud, `${nomFichier}-${suffixeFichier(f, largeurCm)}`, largeur, hauteur, tailleExport(f, largeurCm), fond);
  };

  // Cadre 1280 × 720 (graphiques et cartes dessinés dans le cadre commun) : 16:9 garde la taille habituelle (carré sur petit écran) ; les formats hauts
  // sont dessinés en 720 px de large, à leurs proportions.
  const cadre = format === '16x9' ? undefined : format === '9x16' ? CADRE_9X16 : CADRE_4X5;

  /** Aperçu : met la carte (ou le tableau) dans un cadre de la proportion choisie, comme elle sera exportée ; sans cadre pour le format d'origine. */
  const apercu = (contenu: ReactNode) => (origine ? contenu : <ApercuFormat format={format}>{contenu}</ApercuFormat>);

  /** Format 16:9 choisi : les cartes plus étroites (France en 4:3) s'élargissent à 1280 × 720 pour remplir tout le cadre. */
  const en16x9 = choix === '16x9';

  return { format, en16x9, setFormat: (id: IdFormatExport) => setChoix(id), largeurCm, setLargeurCm, taille, selecteur, exporter, cadre, apercu };
}
