'use client';

import { COULEURS_CLIMAT, NOMS_COULEURS, type ConfigClimat, type CouleursClimat, type Evenement } from '@/lib/climat-video/config';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';

/** Réglages de l'habillage d'une vidéo climatologique verticale : textes, durée, couleurs, tailles, animations, événements. */
export default function ReglagesClimat({ config, onChange, onReset, titreAuto, sousTitreAuto, evenements, texteEvenement, vitesses, jours, nomsCouleurs = NOMS_COULEURS, noteEpisodes = 'Jour le plus enneigé des dix hivers les plus marquants de la période, d’après les données. Sans nom, la vidéo affiche la date.' }: {
  config: ConfigClimat;
  onChange: (c: Partial<ConfigClimat>) => void;
  onReset: () => void;
  titreAuto: string;
  sousTitreAuto: string;
  evenements: Evenement[];
  texteEvenement: (e: Evenement) => string;
  vitesses: { jours: number; nom: string }[];
  /** Nombre de jours de la période, pour passer d'une vitesse à une durée. */
  jours: number;
  /** Couleurs réglables, avec leur nom pour ce sujet. */
  nomsCouleurs?: Partial<Record<keyof CouleursClimat, string>>;
  noteEpisodes?: string;
}) {
  const c = config;
  const champ = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
  const defilement = Math.max(1, c.duree - c.fin - 1.4);
  const curseur = (nom: string, k: 'tailleCarte' | 'taillePolices' | 'hauteurGraphe', min: number, max: number) => (
    <label className="flex items-center gap-2">
      {nom}
      <input type="range" min={min} max={max} step={0.05} value={c[k]} onChange={(e) => onChange({ [k]: Number(e.target.value) })} />
      <span className="w-12 tabular-nums">{Math.round(c[k] * 100)} %</span>
    </label>
  );
  const coche = (nom: string, k: 'animTitre' | 'animFin' | 'curseur' | 'evenements' | 'ralentir') => (
    <label className="flex items-center gap-1.5">
      <input type="checkbox" checked={c[k]} onChange={(e) => onChange({ [k]: e.target.checked })} />
      {nom}
    </label>
  );
  return (
    <div className="grid gap-3 text-sm">
      <div className="grid gap-2 md:grid-cols-2">
        <label className="grid gap-1">
          <span className="font-medium">Titre <span className="font-normal text-muted">([mot] en jaune, {'{mot}'} en bleu)</span></span>
          <textarea rows={2} value={c.titre ?? titreAuto} onChange={(e) => onChange({ titre: e.target.value })} className={champ} />
        </label>
        <label className="grid gap-1">
          <span className="font-medium">Question de fin</span>
          <textarea rows={2} value={c.question} onChange={(e) => onChange({ question: e.target.value })} className={champ} />
        </label>
        <label className="grid gap-1">
          <span className="font-medium">Sous-titre</span>
          <input value={c.sousTitre ?? sousTitreAuto} onChange={(e) => onChange({ sousTitre: e.target.value })} className={champ} />
        </label>
        <div className="flex flex-wrap gap-2">
          <label className="grid flex-1 gap-1">
            <span className="font-medium">Adresse du site</span>
            <input value={c.adresse} onChange={(e) => onChange({ adresse: e.target.value })} className={champ} />
          </label>
          <label className="grid flex-1 gap-1">
            <span className="font-medium">Logo</span>
            <select value={c.logoId} onChange={(e) => onChange({ logoId: e.target.value })} className={champ}>
              {LOGOS_PRESETS.map((l) => <option key={l.id} value={l.id}>{l.nom}</option>)}
            </select>
          </label>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2">
          Durée totale
          <input type="number" min={15} max={300} value={c.duree} onChange={(e) => onChange({ duree: Math.max(0, Number(e.target.value)) })} onBlur={() => onChange({ duree: Math.max(15, Math.min(300, c.duree)) })} className={`${champ} w-20`} /> s
        </label>
        {vitesses.length > 0 && <label className="flex items-center gap-2">
          ou vitesse
          <select value="" onChange={(e) => e.target.value && onChange({ duree: Math.max(15, Math.min(300, Math.round(jours / Number(e.target.value) + c.fin + 1.4))) })} className={champ}>
            <option value="">{(jours / defilement / 365.25).toFixed(1).replace('.', ',')} an par seconde</option>
            {vitesses.map((v) => <option key={v.jours} value={v.jours}>{v.nom}</option>)}
          </select>
        </label>}
        <label className="flex items-center gap-2">
          Séquence de fin
          <select value={c.fin} onChange={(e) => onChange({ fin: Number(e.target.value) })} className={champ}>
            {[3, 4, 4.5, 5, 6, 8].map((v) => <option key={v} value={v}>{String(v).replace('.', ',')} s</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2">
          Images par seconde
          <select value={c.fps} onChange={(e) => onChange({ fps: Number(e.target.value) as 30 | 60 })} className={champ}>
            <option value={30}>30</option>
            <option value={60}>60 (deux fois plus long à créer)</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-medium">Animations</span>
        {coche('Titre mot par mot', 'animTitre')}
        {coche('Fin animée', 'animFin')}
        {coche('Curseur lumineux', 'curseur')}
        {coche('Épisodes remarquables', 'evenements')}
        {coche('Ralentir sur les épisodes', 'ralentir')}
      </div>
      <details>
        <summary className="cursor-pointer font-medium">Couleurs, tailles et position</summary>
        <div className="mt-2 grid gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {(Object.keys(nomsCouleurs) as (keyof CouleursClimat)[]).map((k) => (
              <label key={k} className="flex items-center gap-1.5">
                <input type="color" value={c.couleurs[k]} onChange={(e) => onChange({ couleurs: { ...c.couleurs, [k]: e.target.value } })} className="h-7 w-9 rounded border border-border" />
                {nomsCouleurs[k]}
              </label>
            ))}
            <button type="button" onClick={() => onChange({ couleurs: COULEURS_CLIMAT })} className="text-muted underline">Couleurs d’origine</button>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {curseur('Carte', 'tailleCarte', 0.8, 1.15)}
            {curseur('Textes', 'taillePolices', 0.85, 1.1)}
            {curseur('Graphique', 'hauteurGraphe', 0.75, 1.5)}
            <label className="flex items-center gap-2">
              Chiffres
              <select value={c.indicateurs} onChange={(e) => onChange({ indicateurs: e.target.value as 'haut' | 'bas' })} className={champ}>
                <option value="haut">au-dessus de la carte</option>
                <option value="bas">sous la carte</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              Dessin des mailles
              <select value={c.contours} onChange={(e) => onChange({ contours: e.target.value as 'mailles' | 'doux' })} className={champ}>
                <option value="mailles">brut, carrés de 8 km</option>
                <option value="doux">contours adoucis</option>
              </select>
            </label>
          </div>
        </div>
      </details>
      {c.evenements && (
        <details>
          <summary className="cursor-pointer font-medium">Épisodes remarquables ({evenements.filter((e) => e.actif).length} affichés)</summary>
          <p className="mt-1 text-xs text-muted">{noteEpisodes}</p>
          <ul className="mt-2 grid gap-1.5">
            {evenements.map((e) => (
              <li key={e.date} className="flex flex-wrap items-center gap-2">
                <label className="flex w-80 items-center gap-1.5">
                  <input type="checkbox" checked={e.actif} onChange={(x) => onChange({ choixEvenements: { ...c.choixEvenements, [e.date]: { ...c.choixEvenements[e.date], actif: x.target.checked } } })} />
                  {new Date(`${e.date}T12:00:00Z`).toLocaleDateString('fr-FR')} · {texteEvenement(e)}
                </label>
                <input value={e.nom} placeholder="Nom à afficher (facultatif)" aria-label={`Nom de l’épisode du ${e.date}`} onChange={(x) => onChange({ choixEvenements: { ...c.choixEvenements, [e.date]: { ...c.choixEvenements[e.date], nom: x.target.value } } })} className={`${champ} w-60`} />
              </li>
            ))}
          </ul>
        </details>
      )}
      <div>
        <button type="button" onClick={onReset} className="text-xs text-muted underline">Remettre tous les réglages d’origine</button>
      </div>
    </div>
  );
}
