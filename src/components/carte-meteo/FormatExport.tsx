'use client';

import { useState, type ReactNode } from 'react';
import { exporterAuFormat } from '@/lib/carte-meteo/ExportJpg';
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

interface Props {
  /** Format choisi : un des quatre formats communs, ou l'identifiant d'un format supplémentaire. */
  format: string;
  onFormat: (id: string) => void;
  /** Formats propres à l'outil, après les quatre formats communs. */
  supplementaires?: FormatSupplementaire[];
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
export function ChoixFormatExport({ format, onFormat, supplementaires, largeurCm, onLargeurCm, formats, note, compact = false, className = '' }: Props) {
  const liste = FORMATS_EXPORT.filter((f) => !formats || formats.includes(f.id));
  return (
    <div className={className}>
      <div className={`flex w-full gap-2 ${compact ? 'flex-col' : 'flex-wrap items-center'}`} role="group" aria-label="Format de l’image">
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

const CADRE_4X5 = { largeur: 720, hauteur: 900 };
const CADRE_9X16 = { largeur: 720, hauteur: 1280 };
const NOTE_CADRE = 'Si l’image n’a pas la proportion du format choisi, elle est centrée sur un fond uni, sans déformation ni découpe : toutes les données restent visibles.';

/**
 * Format d'export d'un outil : état, sélecteur prêt à poser dans la page et fonction d'export.
 * `defaut` : format préchoisi (celui que l'outil exportait avant, pour ne rien changer aux habitudes).
 */
export function useFormatExport(defaut: IdFormatExport = '16x9', options?: { formats?: IdFormatExport[]; note?: ReactNode | false; compact?: boolean }) {
  const [format, setFormat] = useState<IdFormatExport>(defaut);
  const [largeurCm, setLargeurCm] = useState(LARGEUR_IMPRESSION_DEFAUT_CM);
  const taille = tailleExport(format, largeurCm);

  const selecteur = (
    <ChoixFormatExport
      format={format}
      onFormat={(id) => setFormat(id as IdFormatExport)}
      largeurCm={largeurCm}
      onLargeurCm={setLargeurCm}
      formats={options?.formats}
      note={options?.note === false ? undefined : (options?.note ?? NOTE_CADRE)}
      compact={options?.compact}
      className={options?.compact ? '' : 'my-3 rounded-xl border border-border bg-surface p-3'}
    />
  );

  /** Exporte `noeud` (de taille logique largeur × hauteur) au format choisi. */
  const exporter = (noeud: HTMLElement, nomFichier: string, largeur: number, hauteur: number, fond?: string, id: IdFormatExport = format) =>
    exporterAuFormat(noeud, `${nomFichier}-${suffixeFichier(id, largeurCm)}`, largeur, hauteur, tailleExport(id, largeurCm), fond);

  // Cadre 1280 × 720 (graphiques et cartes dessinés dans le cadre commun) : 16:9 garde la taille habituelle (carré sur petit écran) ; les formats hauts
  // sont dessinés en 720 px de large, à leurs proportions.
  const cadre = format === '16x9' ? undefined : format === '9x16' ? CADRE_9X16 : CADRE_4X5;

  return { format, setFormat, largeurCm, setLargeurCm, taille, selecteur, exporter, cadre };
}
