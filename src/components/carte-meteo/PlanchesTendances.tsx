'use client';

import OptionsZonesFrance from './OptionsZonesFrance';
import { useMemo, useRef, useState } from 'react';
import { COORDS_DEPARTEMENTS } from '@/lib/carte-meteo/departements-coords';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { REGION_PAR_DEPARTEMENT } from '@/lib/carte-meteo/regions-fr';
import { NIVEAUX_DETAIL } from '@/lib/carte-meteo/niveaux-detail';
import { THEMES_PREVISION, type ThemePrevision } from '@/lib/carte-meteo/cartes-info';
import { DUREES_TENDANCES } from '@/lib/carte-meteo/previsions-modeles';
import type { PointTendance } from '@/lib/carte-meteo/sources';
import CarteInfo, { type PointInfo } from './CarteInfo';
import { MASQUES_FRANCE } from './CarteMeteo';
import { ChoixPicto, FenetrePicto } from './ChoixPicto';
import { estPictoImage } from '@/lib/carte-meteo/pictos';
import { ORDRE_STYLES_FOND, STYLES_FOND, estStyleFond, type StyleFond } from '@/lib/carte-meteo/styles-fond';

/** Les cartes de chaque planche : le thème (carte « sur la période » des cartes infos) et son titre pour N jours. */
const THEMES_TENDANCES = [
  { id: 'pluie', theme: 'pluie-periode', libelle: '🌧️ Pluie', titre: (n: number) => `CUMULS DE PLUIE SUR ${n} JOURS` },
  { id: 'rafales', theme: 'rafales-periode', libelle: '💨 Rafales', titre: (n: number) => `RAFALES MAXIMALES SUR ${n} JOURS` },
  { id: 'maxi', theme: 'tmax-periode', libelle: '🔥 Maxi', titre: (n: number) => `TEMPÉRATURES MAXIMALES SUR ${n} JOURS` },
  { id: 'mini', theme: 'tmin-periode', libelle: '🥶 Mini', titre: (n: number) => `TEMPÉRATURES MINIMALES SUR ${n} JOURS` },
  { id: 'neige', theme: 'neige-periode', libelle: '❄️ Neige', titre: (n: number) => `NEIGE FRAÎCHE SUR ${n} JOURS` },
] as const;

const jourCourt = (dateISO: string) =>
  new Date(`${dateISO}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' }).toUpperCase();

const ajouterJours = (dateISO: string, n: number) => new Date(Date.parse(`${dateISO}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const BANDEAUX = ['ÉPISODE MÉDITERRANÉEN', 'TEMPÊTE', 'NEIGE', 'ORAGES'] as const;

const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';

interface Props {
  /** Premier jour des périodes (aujourd'hui, heure de Paris). */
  aujourdhui: string;
  /** Libellé et fournisseur du modèle (CEP, GFS). */
  modele: { id: string; libelle: string; fournisseur: string };
  /** Valeurs de chaque département, par durée ; null si le modèle ne couvre pas la durée. */
  periodes: Record<number, PointTendance[] | null>;
  /** Pyrénées-Orientales en 10 zones, par durée (carte de pluie) ; null si indisponible. */
  zones66?: Record<number, PointTendance[] | null> | null;
  /** Départements découpés automatiquement en `nbZones` zones (tous les thèmes) ; null / 0 si non demandé. */
  zonesAuto?: Record<number, PointTendance[] | null> | null;
  nbZones?: number;
}

export default function PlanchesTendances({ aujourdhui, modele, periodes, zones66, zonesAuto, nbZones = 0 }: Props) {
  const [themeId, setThemeId] = useState<(typeof THEMES_TENDANCES)[number]['id']>('pluie');
  // Pictos du temps dominant : retirés d'office sur la carte Pluie (les valeurs restent lisibles), proposés sur les autres.
  const [sansPictos, setSansPictos] = useState<Record<string, boolean>>({ pluie: true });
  const avecPictos = !sansPictos[themeId];
  const setAvecPictos = (v: boolean) => setSansPictos((s) => ({ ...s, [themeId]: !v }));
  // Texte d'alerte en rouge sur la carte (« ÉPISODE MÉDITERRANÉEN »…) ; '' = aucun.
  const [bandeau, setBandeau] = useState('');
  const [styleFond, setStyleFond] = useState<StyleFond | null>(null);
  /** Carte Rafales : valeurs affichées à partir de ce seuil (km/h), 0 = toutes. */
  const [seuilRafales, setSeuilRafales] = useState(0);
  /** Carte Pluie : valeurs affichées à partir de ce seuil (mm), 0 = toutes ; 10 mm par défaut. */
  const [seuilPluie, setSeuilPluie] = useState(10);
  const [logoId, setLogoId] = useState('alertesmeteo');
  const [taille, setTaille] = useState(1);
  const [region, setRegion] = useState('');
  const [niveauDetail, setNiveauDetail] = useState<number>(4);
  // « Moyenne par région » : une valeur par région (moyenne de ses départements) au lieu d'une par département ; sur la France entière.
  const [moyenneRegions, setMoyenneRegions] = useState(false);
  // Carte de pluie : les Pyrénées-Orientales découpées en 10 zones (région '66' = ce découpage).
  const enZones66 = region === 'zones-66' && themeId === 'pluie' && !!zones66;
  const enZonesAuto = !enZones66 && !!zonesAuto && nbZones > 0;
  const regionCarte = region === 'zones-66' ? '' : region;
  const parRegion = moyenneRegions && !region;
  // Pictos changés à la main : « thème|durée|code » → picto ('' = retiré).
  const [surcharges, setSurcharges] = useState<Record<string, string>>({});
  const [choix, setChoix] = useState<{ duree: number; code: string } | null>(null);
  const [decalages, setDecalages] = useState<Record<string, [number, number]>>({});
  const [decalagesValeurs, setDecalagesValeurs] = useState<Record<string, [number, number]>>({});
  const [partout, setPartout] = useState(false);
  const ancre = useRef<HTMLElement | null>(null);

  const reglage = THEMES_TENDANCES.find((t) => t.id === themeId)!;
  const themeBase = THEMES_PREVISION.find((t) => t.id === reglage.theme) as ThemePrevision;

  const cartes = useMemo(
    () =>
      DUREES_TENDANCES.map((duree) => {
        const source = enZones66 ? zones66![duree] : enZonesAuto ? zonesAuto![duree] : periodes[duree];
        const points: PointInfo[] = [];
        const pictos: Record<string, string> = {};
        for (const p of source ?? []) {
          if (!enZones66 && MASQUES_FRANCE.has(p.code.split('-')[0])) continue;
          const coords = p.lat != null && p.lon != null ? { lat: p.lat, lon: p.lon } : COORDS_DEPARTEMENTS[p.code];
          const brute = themeBase.valeur(p);
          // Pluie au-delà de 20 mm et rafales : arrondies de 5 en 5 (mm, km/h).
          const v = brute == null ? brute : themeId === 'pluie' && brute > 20 ? Math.round(brute / 5) * 5 : themeId === 'rafales' ? Math.round(brute / 5) * 5 : brute;
          if (!coords || v == null || !Number.isFinite(v)) continue;
          if (themeId === 'rafales' && v < seuilRafales) continue;
          if (themeId === 'pluie' && v < seuilPluie) continue;
          points.push({ code: p.code, nom: p.nom, dep: enZones66 ? '66' : enZonesAuto ? p.code.split('-')[0] : p.code, lat: coords.lat, lon: coords.lon, valeur: v, direction: themeBase.direction?.(p) ?? null });
          if (p.pictoPeriode) pictos[p.code] = p.pictoPeriode;
        }
        for (const code of Object.keys(pictos)) {
          const o = surcharges[`${themeId}|${duree}|${code}`];
          if (o === '') delete pictos[code];
          else if (o) pictos[code] = o;
        }
        if (parRegion) {
          const regions = new Map<string, PointInfo[]>();
          for (const p of points) {
            const r = REGION_PAR_DEPARTEMENT[p.code];
            if (r) (regions.get(r) ?? regions.set(r, []).get(r)!).push(p);
          }
          const pointsRegions: PointInfo[] = [];
          const picsRegions: Record<string, string> = {};
          const valeursDepartements: Record<string, number> = {};
          for (const [nom, liste] of regions) {
            const moy = liste.reduce((a, p) => a + p.valeur, 0) / liste.length;
            const v = themeId === 'pluie' && moy > 20 ? Math.round(moy / 5) * 5 : themeId === 'rafales' ? Math.round(moy / 5) * 5 : Math.round(moy * 10) / 10;
            const code = `reg:${nom}`;
            pointsRegions.push({ code, nom, dep: liste[0].dep, lat: liste.reduce((a, p) => a + p.lat, 0) / liste.length, lon: liste.reduce((a, p) => a + p.lon, 0) / liste.length, valeur: v, direction: null });
            for (const p of liste) valeursDepartements[p.dep] = v;
            // Picto de la région : le temps dominant parmi ses départements.
            const decompte = new Map<string, number>();
            for (const p of liste) if (pictos[p.code]) decompte.set(pictos[p.code], (decompte.get(pictos[p.code]) ?? 0) + 1);
            const gagnant = [...decompte.entries()].sort((a, b) => b[1] - a[1])[0];
            if (gagnant) picsRegions[code] = gagnant[0];
          }
          return { duree, points: pointsRegions, pictos: picsRegions, valeursDepartements, theme: { ...themeBase, titre: reglage.titre(duree) } };
        }
        return { duree, points, pictos, valeursDepartements: undefined, theme: { ...themeBase, titre: reglage.titre(duree) } };
      }),
    [periodes, zones66, zonesAuto, enZones66, enZonesAuto, themeBase, reglage, themeId, surcharges, parRegion, seuilRafales, seuilPluie]
  );

  const appliquer = (picto: string) => {
    if (!choix) return;
    const actuel = cartes.find((c) => c.duree === choix.duree)?.pictos[choix.code];
    const suivants: Record<string, string> = {};
    for (const c of cartes) {
      for (const [code, id] of Object.entries(c.pictos)) {
        if ((c.duree === choix.duree && code === choix.code) || (partout && id === actuel)) suivants[`${themeId}|${c.duree}|${code}`] = picto;
      }
    }
    setSurcharges((s) => ({ ...s, ...suivants }));
    setChoix(null);
  };

  return (
    <>
      <div className="mt-6 flex flex-wrap items-end gap-x-6 gap-y-3 rounded-xl border border-border bg-surface p-4">
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Carte</legend>
          <div className="flex flex-wrap gap-2">
            {THEMES_TENDANCES.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={t.id === themeId}
                onClick={() => setThemeId(t.id)}
                className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${t.id === themeId ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`}
              >
                {t.libelle}
              </button>
            ))}
          </div>
        </fieldset>
        {themeId === 'rafales' && (
          <label className="text-sm font-medium">
            <span className="mb-1 block">Rafales à partir de (km/h)</span>
            <input type="number" min={0} max={200} step={5} value={seuilRafales} onChange={(e) => setSeuilRafales(Math.max(0, Number(e.target.value) || 0))} className={`${selectBarre} w-24`} />
          </label>
        )}
        {themeId === 'pluie' && (
          <label className="text-sm font-medium">
            <span className="mb-1 block">Pluie à partir de (mm)</span>
            <input type="number" min={0} max={500} step={5} value={seuilPluie} onChange={(e) => setSeuilPluie(Math.max(0, Number(e.target.value) || 0))} className={`${selectBarre} w-24`} />
          </label>
        )}
        <label className="text-sm font-medium">
          <span className="mb-1 block">Style de fond</span>
          <select value={styleFond ?? ''} onChange={(e) => setStyleFond(estStyleFond(e.target.value) ? e.target.value : null)} className={selectBarre}>
            <option value="">Aucun (fond habituel)</option>
            {ORDRE_STYLES_FOND.filter((s) => s !== 'parchemin').map((s) => (
              <option key={s} value={s}>
                {STYLES_FOND[s].libelle}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Texte d&apos;alerte en rouge</span>
          <select value={bandeau} onChange={(e) => setBandeau(e.target.value)} className={selectBarre}>
            <option value="">Aucun</option>
            {BANDEAUX.map((b) => (
              <option key={b} value={b}>
                {b.charAt(0) + b.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-1.5 text-sm font-medium">
          <input type="checkbox" checked={avecPictos} onChange={(e) => setAvecPictos(e.target.checked)} />
          Avec les pictos (temps dominant)
        </label>
        {avecPictos && (
          <p className="pb-1.5 text-sm text-muted">
            Cliquez sur un picto pour le changer ; glissez un picto ou une valeur pour le déplacer.{' '}
            {(Object.keys(surcharges).length > 0 || Object.keys(decalages).length > 0 || Object.keys(decalagesValeurs).length > 0) && (
              <button type="button" className="underline" onClick={() => { setSurcharges({}); setDecalages({}); setDecalagesValeurs({}); }}>
                Rétablir pictos et valeurs
              </button>
            )}
          </p>
        )}
        <label className="text-sm font-medium">
          <span className="mb-1 block">Zone</span>
          <select value={region} onChange={(e) => setRegion(e.target.value)} className={selectBarre}>
            <option value="">France</option>
            {themeId === 'pluie' && zones66 && <option value="zones-66">Pyrénées-Orientales (10 zones)</option>}
            <OptionsZonesFrance grandesZones="reg" />
          </select>
        </label>
        <label className="flex items-center gap-2 pb-1.5 text-sm font-medium" title="Une valeur par région : la moyenne de ses départements (carte de France entière)">
          <input type="checkbox" checked={moyenneRegions} disabled={!!region} onChange={(e) => setMoyenneRegions(e.target.checked)} />
          Moyenne par région
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Quantité d&apos;infos</span>
          <select value={niveauDetail} onChange={(e) => setNiveauDetail(Number(e.target.value))} className={selectBarre}>
            {NIVEAUX_DETAIL.map((n) => (
              <option key={n.id} value={n.id}>
                {n.libelle}
              </option>
            ))}
            <option value={0}>Aucune (pas de valeurs)</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Taille des valeurs</span>
          <select value={taille} onChange={(e) => setTaille(Number(e.target.value))} className={selectBarre}>
            <option value={0.8}>Petites (plus de départements)</option>
            <option value={1}>Normales</option>
            <option value={1.25}>Grandes</option>
            <option value={1.5}>Très grandes</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Logo</span>
          <select value={logoId} onChange={(e) => setLogoId(e.target.value)} className={selectBarre}>
            {LOGOS_PRESETS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nom}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-8 grid gap-8 xl:grid-cols-2">
        {cartes.map(({ duree, points, pictos, theme, valeursDepartements }) => {
          const fin = ajouterJours(aujourdhui, duree - 1);
          return (
            <section key={`${themeId}-${duree}-${parRegion}`} aria-label={`${duree} jours`} className="min-w-0">
              {points.length === 0 ? (
                <div className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
                  <p className="font-bold text-text">{reglage.titre(duree)}</p>
                  <p className="mt-1">
                    Le dernier passage {modele.libelle} ne couvre pas encore {duree} jours{modele.id === 'gfs' ? ' (essayez le CEP)' : ''}.
                  </p>
                </div>
              ) : (
                <CarteInfo
                  styleFond={styleFond}
                  sansBandes
                  theme={theme}
                  zone={enZones66 ? 'dep:66' : regionCarte ? `reg:${regionCarte}` : 'france'}
                  points={points}
                  valeursDepartements={valeursDepartements}
                  parRegion={parRegion}
                  zonesParDepartement={enZonesAuto ? nbZones : 1}
                  pictos={avecPictos ? pictos : undefined}
                  decalagesPictos={Object.fromEntries(Object.entries(decalages).filter(([k]) => k.startsWith(`${themeId}|${duree}|`)).map(([k, v]) => [k.split('|')[2], v]))}
                  onPictoMove={(code, dx, dy) => setDecalages((d) => ({ ...d, [`${themeId}|${duree}|${code}`]: [dx, dy] }))}
                  decalagesValeurs={Object.fromEntries(Object.entries(decalagesValeurs).filter(([k]) => k.startsWith(`${themeId}|${duree}|`)).map(([k, v]) => [k.split('|')[2], v]))}
                  onValeurMove={(code, dx, dy) => setDecalagesValeurs((d) => ({ ...d, [`${themeId}|${duree}|${code}`]: [dx, dy] }))}
                  onPictoClick={(code, el) => {
                    ancre.current = el;
                    setChoix({ duree, code });
                  }}
                  echelleValeurs={taille / Math.sqrt(NIVEAUX_DETAIL.find((n) => n.id === niveauDetail)?.part ?? 1)}
                  partValeurs={niveauDetail === 0 ? 0 : NIVEAUX_DETAIL.find((n) => n.id === niveauDetail)?.part}
                  sousTitre={`DU ${jourCourt(aujourdhui)} AU ${jourCourt(fin)} · ${modele.libelle}`}
                  bandeau={bandeau}
                  logoId={logoId}
                  prefixeFichier={`tendance-${aujourdhui}-${duree}-jours-${modele.id}`}
                  contexte={`Prévision du modèle ${modele.libelle} (${modele.fournisseur}), ${themeBase.court.toLowerCase()} sur ${duree} jours à partir d'aujourd'hui`}
                />
              )}
            </section>
          );
        })}
      </div>
      {choix && (
        <FenetrePicto ancre={ancre}>
          <ChoixPicto
            titre="Changer le picto"
            actuel={cartes.find((c) => c.duree === choix.duree)?.pictos[choix.code]}
            onFermer={() => setChoix(null)}
            onChoisir={(id) => estPictoImage(id) && appliquer(id)}
            entete={
              <div className="flex flex-col gap-1 text-xs">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={partout} onChange={(e) => setPartout(e.target.checked)} />
                  Remplacer ce picto sur toutes les cartes
                </label>
                <button type="button" className="self-start underline" onClick={() => appliquer('')}>
                  Retirer ce picto
                </button>
                <span className="text-muted">Les emojis ne s&apos;affichent pas sur ces cartes : choisissez un picto image.</span>
              </div>
            }
          />
        </FenetrePicto>
      )}
    </>
  );
}
