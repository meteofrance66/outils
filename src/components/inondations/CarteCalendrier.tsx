'use client';

import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { ajusterVue, unirBoites, versEcran } from '@/lib/carte-meteo/projection-france';
import type { Contour } from '@/lib/records-temperature/contours';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import {
  COULEUR_AUCUN,
  COULEUR_INSUFFISANT,
  COULEURS_MOIS,
  MOIS,
  MOIS_COURTS,
  SAISONS,
  SEUIL_EPISODES,
  etiquetteMois,
  pourcent,
  type StatDepartement,
  type Synthese,
} from '@/lib/inondations/calendrier';

export const FOND = '#F5F3EE';
export const ENCRE = '#202020';
const ROUGE = '#e00020';
const POLICE = "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
const LIMITE = '#ffffff';

export interface Options {
  mois: boolean;
  numeros: boolean;
  noms: boolean;
}

interface Props {
  largeur: number;
  hauteur: number;
  stats: StatDepartement[];
  synthese: Synthese;
  contours: Contour[];
  /** Départements de la zone affichée (couleurs et étiquettes) ; les autres sont en gris clair. */
  codesZone: string[];
  /** Vue d'un département : histogramme à la place des encadrés. */
  departement: string | null;
  options: Options;
  titre: string;
  sousTitre: string;
  mentions: string;
  selection: string | null;
  onSelection: (code: string | null) => void;
}

/** Centres déjà calculés : le tracé d'un département ne change pas, et le relire à chaque réglage ralentissait toute la page. */
const centres = new Map<string, { x: number; y: number } | null>();

/** Centre d'étiquette d'un contour : centre de gravité de son plus grand anneau (les îles et enclaves ne le déplacent pas). */
function centreContour(d: string): { x: number; y: number } | null {
  if (centres.has(d)) return centres.get(d)!;
  const c = calculerCentre(d);
  centres.set(d, c);
  return c;
}

function calculerCentre(d: string): { x: number; y: number } | null {
  let meilleur: { aire: number; x: number; y: number } | null = null;
  for (const anneau of d.split('Z')) {
    const pts = [...anneau.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    if (pts.length < 3) continue;
    let a = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      const f = x0 * y1 - x1 * y0;
      a += f;
      cx += (x0 + x1) * f;
      cy += (y0 + y1) * f;
    }
    if (Math.abs(a) < 1e-9) continue;
    if (!meilleur || Math.abs(a) > meilleur.aire) meilleur = { aire: Math.abs(a), x: cx / (3 * a), y: cy / (3 * a) };
  }
  return meilleur;
}

/** Remplissage d'un département : couleur du mois, rayures (égalité ou données insuffisantes) ou gris (aucun épisode). */
const remplissage = (s: StatDepartement | undefined) =>
  !s || s.statut === 'aucun' ? COULEUR_AUCUN : s.statut === 'insuffisant' ? 'url(#cal-insuffisant)' : s.statut === 'egalite' ? `url(#cal-eg-${s.dominants.join('-')})` : COULEURS_MOIS[s.dominants[0]].fond;

/** Couleur de l'étiquette sur le département. */
const encreSur = (s: StatDepartement | undefined) => (s && s.statut === 'ok' ? COULEURS_MOIS[s.dominants[0]].texte : ENCRE);

const departementsTexte = (n: number) => `${n} département${n > 1 ? 's' : ''}`;

/**
 * Visuel exportable du calendrier des inondations, dessiné à la taille exacte du fichier (`largeur` × `hauteur`) : fond ivoire, titre,
 * carte, légende, encadrés (ou histogramme pour un département), mentions et signature. Styles en ligne pour l'export JPG.
 */
const CarteCalendrier = forwardRef<HTMLDivElement, Props>(function CarteCalendrier(p, ref) {
  const { largeur: W, hauteur: H } = p;
  const paysage = W > H * 1.2;
  const haut = H > W * 1.5;
  const enFrance = p.codesZone.length > 20;
  // Portrait : encadrés en bandeau entre le sous-titre et la carte (jamais sur la carte) ; légende posée dans le coin vide en bas à
  // gauche de la France en 4:5, sous la carte ailleurs. Paysage : colonne de gauche.
  const surCarte = !paysage && !haut && enFrance && !p.departement;
  const u = Math.min(W, H) / 1080;
  // Zone de la carte : un nouvel élément à chaque changement de mise en page (paysage / portrait), d'où la référence par état.
  const [zoneCarte, setZoneCarte] = useState<HTMLDivElement | null>(null);
  const [dim, setDim] = useState({ l: 0, h: 0 });
  useEffect(() => {
    const el = zoneCarte;
    if (!el) return;
    const mesurer = () => setDim((a) => (a.l === el.offsetWidth && a.h === el.offsetHeight ? a : { l: el.offsetWidth, h: el.offsetHeight }));
    mesurer();
    const o = new ResizeObserver(mesurer);
    o.observe(el);
    return () => o.disconnect();
  }, [zoneCarte]);

  const parCode = useMemo(() => new Map(p.stats.map((s) => [s.code, s])), [p.stats]);
  const dansZone = useMemo(() => new Set(p.codesZone), [p.codesZone]);
  const boite = useMemo(() => unirBoites(p.contours.filter((c) => dansZone.has(c.code)).map((c) => c.boite)), [p.contours, dansZone]);
  const vue = useMemo(() => (boite && dim.l ? ajusterVue(boite, { gauche: 0, haut: 0, droite: dim.l, bas: dim.h }, enFrance ? 0.01 : 0.06) : null), [boite, dim, enFrance]);
  const boiteFrance = useMemo(() => unirBoites(p.contours.map((c) => c.boite)), [p.contours]);
  const vueFrance = useMemo(() => (boiteFrance && dim.l ? ajusterVue(boiteFrance, { gauche: 0, haut: 0, droite: dim.l, bas: dim.h }, 0.01) : null), [boiteFrance, dim]);
  const zoom = vue && vueFrance ? Math.max(1, Math.min(2.4, Math.sqrt(vue.echelle / vueFrance.echelle))) : 1;

  // Étiquettes : mois, numéro, nom ; réduites pour tenir dans le département, omises si elles deviendraient illisibles.
  const etiquettes = useMemo(() => {
    if (!vue) return [];
    const base = 12.5 * u * zoom * (paysage ? 1.05 : 1);
    return p.contours.flatMap((c) => {
      if (!dansZone.has(c.code)) return [];
      const s = parCode.get(c.code);
      const lignes: { t: string; g: number; k: number }[] = [];
      if (p.options.mois && s) lignes.push({ t: etiquetteMois(s), g: 800, k: 1 });
      if (p.options.numeros) lignes.push({ t: c.code, g: 700, k: 0.85 });
      if (p.options.noms) lignes.push({ t: DEPARTEMENTS_FR[c.code] ?? c.nom, g: 600, k: 0.72 });
      if (!lignes.length) return [];
      const centre = centreContour(c.d);
      if (!centre) return [];
      const e = versEcran(centre, vue);
      const largeurDep = (c.boite.maxX - c.boite.minX) * vue.echelle;
      const hauteurDep = (c.boite.maxY - c.boite.minY) * vue.echelle;
      const plusLongue = Math.max(...lignes.map((l) => l.t.length * 0.6 * l.k));
      const taille = Math.min(base, (largeurDep * 0.92) / plusLongue, (hauteurDep * 0.8) / lignes.reduce((t, l) => t + l.k * 1.1, 0));
      return [{ code: c.code, omise: taille < 6.5 * u, x: e.x, y: e.y, taille, lignes, s }];
    });
  }, [vue, p.contours, dansZone, parCode, p.options, u, zoom, paysage]);
  const omises = etiquettes.filter((e) => e.omise).map((e) => e.code);

  const egalites = useMemo(() => [...new Set(p.stats.filter((s) => s.statut === 'egalite').map((s) => s.dominants.join('-')))], [p.stats]);
  const presents = useMemo(() => {
    const zone = p.stats.filter((s) => dansZone.has(s.code));
    return { egalite: zone.some((s) => s.statut === 'egalite'), insuffisant: zone.some((s) => s.statut === 'insuffisant'), aucun: zone.some((s) => s.statut === 'aucun') };
  }, [p.stats, dansZone]);

  const choisi = p.departement ? parCode.get(p.departement) ?? null : null;

  // ——— Morceaux du visuel ———
  const titre = (
    <div>
      <div style={{ fontSize: (paysage ? 46 : 58) * u, fontWeight: 900, lineHeight: 1.02, letterSpacing: '0.01em', textTransform: 'uppercase', color: ENCRE }}>{p.titre}</div>
      {p.sousTitre ? <div style={{ marginTop: 10 * u, fontSize: (paysage ? 21 : 23) * u, lineHeight: 1.3, color: '#3a3a3a' }}>{p.sousTitre}</div> : null}
    </div>
  );

  // Format haut (9:16) : la France laisse de la place au-dessus et au-dessous ; légende et encadrés plus grands, lisibles sur téléphone.
  const ul = haut ? u * 1.35 : u;
  const pastille = (fond: string, motif?: string) => (
    <svg width={22 * ul} height={16 * ul} style={{ flexShrink: 0, borderRadius: 3 * ul, border: `1px solid rgba(0,0,0,0.15)` }}>
      {motif ? <rect width="100%" height="100%" fill={motif} /> : <rect width="100%" height="100%" fill={fond} />}
    </svg>
  );
  const legende = (
    <div style={{ padding: `${12 * ul}px ${14 * ul}px`, borderRadius: 10 * ul, background: 'rgba(245,243,238,0.94)', border: '1px solid #d9d4c8', fontSize: 15.5 * ul, color: ENCRE, lineHeight: 1.25 }}>
      <div style={{ fontWeight: 800, fontSize: 17 * ul, marginBottom: 8 * ul }}>Mois le plus fréquent</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'auto auto', justifyContent: 'start', columnGap: 26 * ul, rowGap: 5 * ul }}>
        {[0, 6, 1, 7, 2, 8, 3, 9, 4, 10, 5, 11].map((m) => (
          <div key={m} style={{ display: 'flex', alignItems: 'center', gap: 7 * ul }}>
            {pastille(COULEURS_MOIS[m].fond)}
            <span>{MOIS[m].charAt(0).toUpperCase() + MOIS[m].slice(1)}</span>
          </div>
        ))}
      </div>
      {(presents.egalite || presents.insuffisant || presents.aucun) && (
        <div style={{ marginTop: 8 * ul, display: 'grid', rowGap: 5 * ul }}>
          {presents.egalite && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 * ul }}>
              {pastille('', `url(#cal-eg-${egalites[0]})`)}
              <span>Égalité entre mois (rayures)</span>
            </div>
          )}
          {presents.insuffisant && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 * ul }}>
              {pastille('', 'url(#cal-insuffisant)')}
              <span>Moins de {SEUIL_EPISODES} épisodes</span>
            </div>
          )}
          {presents.aucun && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 * ul }}>
              {pastille(COULEUR_AUCUN)}
              <span>Aucun épisode</span>
            </div>
          )}
        </div>
      )}
    </div>
  );

  // Encadrés : les trois mois qui dominent le plus de départements, puis les saisons et les égalités.
  // Les trois premiers mois, et ceux à égalité avec le troisième (au plus cinq).
  const classes = p.synthese.parMois.map((n, m) => ({ n, m })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  const tops = classes.filter((x, i) => i < 3 || x.n === classes[2]?.n).slice(0, 5);
  const enLigne = !paysage;
  const encadres = (
    <div style={{ display: 'grid', rowGap: 6 * ul, fontSize: 19 * ul, color: ENCRE }}>
      <div style={{ display: 'flex', flexDirection: enLigne ? 'row' : 'column', flexWrap: 'wrap', columnGap: 30 * ul, rowGap: 6 * ul }}>
        {tops.map((t) => (
          <div key={t.m} style={{ display: 'flex', alignItems: 'baseline', gap: 9 * ul }}>
            <span style={{ fontSize: (enLigne ? 40 : 44) * ul, fontWeight: 900, lineHeight: 1, color: t.m === 5 || t.m === 4 ? '#8a7300' : COULEURS_MOIS[t.m].fond, fontFamily: "Georgia, 'Times New Roman', serif", minWidth: enLigne ? 0 : 50 * ul, textAlign: 'right' }}>{t.n}</span>
            <span>
              {t.n > 1 ? 'départements' : 'département'} : {MOIS[t.m]}
            </span>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 15 * ul, color: '#4a4a4a', marginTop: 2 * ul }}>
        {SAISONS.map((s) => `${s.libelle.split(' (')[0]} ${p.synthese.parSaison[s.id]}`).join(' · ')}
        {p.synthese.egalites ? ` · égalités ${p.synthese.egalites}` : ''}
        {p.synthese.insuffisants ? ` · moins de ${SEUIL_EPISODES} épisodes ${p.synthese.insuffisants}` : ''}
      </div>
    </div>
  );

  const histogramme = choisi ? <Histogramme s={choisi} u={u} largeur={paysage ? W * 0.34 : W - 64 * u} hauteur={paysage ? 420 : haut ? 300 : 150} /> : null;
  const panneau = p.departement ? histogramme : encadres;

  const signature = (
    <span style={{ fontSize: 22 * u, fontWeight: 900, whiteSpace: 'nowrap', color: ENCRE }}>
      Alertes<span style={{ color: ROUGE }}>-meteo</span>.com
    </span>
  );
  const pied = (
    <div style={{ borderTop: `2px solid ${ENCRE}`, paddingTop: 10 * u, display: 'flex', gap: 18 * u, alignItems: 'flex-end', justifyContent: 'space-between' }}>
      <div style={{ fontSize: 12.5 * u, lineHeight: 1.35, color: '#333' }}>
        {p.mentions}
        {omises.length ? ` Étiquettes omises faute de place : ${omises.join(', ')}.` : ''}
      </div>
      {signature}
    </div>
  );

  const carte = (
    <div ref={setZoneCarte} style={{ position: 'relative', flex: 1, minHeight: 0 }}>
      {vue && (
        <svg width={dim.l} height={dim.h} style={{ position: 'absolute', inset: 0 }} onClick={() => p.onSelection(null)}>
          <defs>
            {egalites.map((cle) => {
              const ms = cle.split('-').map(Number).slice(0, 3);
              const pas = 7 * u;
              return (
                <pattern key={cle} id={`cal-eg-${cle}`} patternUnits="userSpaceOnUse" width={pas * ms.length} height={pas * ms.length} patternTransform={`scale(${1 / vue.echelle}) rotate(45)`}>
                  {ms.map((m, i) => (
                    <rect key={m} x={i * pas} y={0} width={pas} height={pas * ms.length} fill={COULEURS_MOIS[m].fond} />
                  ))}
                </pattern>
              );
            })}
            <pattern id="cal-insuffisant" patternUnits="userSpaceOnUse" width={8 * u} height={8 * u} patternTransform={`scale(${1 / vue.echelle}) rotate(45)`}>
              <rect width={8 * u} height={8 * u} fill={COULEUR_INSUFFISANT} />
              <rect width={2 * u} height={8 * u} fill="#a9a395" />
            </pattern>
          </defs>
          {/* Motifs (rayures) : leur échelle compense celle de la carte, pour garder la même largeur de rayure à tous les zooms. */}
          <g transform={`translate(${vue.tx} ${vue.ty}) scale(${vue.echelle})`}>
            {p.contours.map((c) => {
              const dedans = dansZone.has(c.code);
              const s = parCode.get(c.code);
              return (
                <path
                  key={c.code}
                  d={c.d}
                  fill={dedans ? remplissage(s) : '#e4e0d7'}
                  stroke={dedans ? LIMITE : '#cfc9bc'}
                  strokeWidth={(dedans ? 1.1 : 0.7) / vue.echelle}
                  strokeLinejoin="round"
                  style={{ cursor: dedans ? 'pointer' : 'default' }}
                  onClick={(e) => {
                    if (!dedans) return;
                    e.stopPropagation();
                    p.onSelection(c.code === p.selection ? null : c.code);
                  }}
                >
                  <title className="cmap-sans-export">
                    {`${DEPARTEMENTS_FR[c.code] ?? c.nom} (${c.code})${s ? ` : ${s.total} épisode${s.total > 1 ? 's' : ''}${s.dominants.length ? `, ${s.dominants.map((m) => MOIS[m]).join(' = ')} (${s.maximum})` : ''}` : ''}`}
                  </title>
                </path>
              );
            })}
          </g>
          {p.selection && dansZone.has(p.selection) && p.selection !== p.departement && (
            <path
              className="cmap-sans-export"
              d={p.contours.find((c) => c.code === p.selection)?.d}
              transform={`translate(${vue.tx} ${vue.ty}) scale(${vue.echelle})`}
              fill="none"
              stroke={ENCRE}
              strokeWidth={3 / vue.echelle}
              pointerEvents="none"
            />
          )}
          {etiquettes
            .filter((e) => !e.omise)
            .map((e) => {
              const hTotale = e.lignes.reduce((t, l) => t + l.k * e.taille * 1.1, 0);
              let y = e.y - hTotale / 2;
              const halo = e.s?.statut !== 'ok';
              return (
                <g key={`t:${e.code}`} pointerEvents="none" fontFamily={POLICE} textAnchor="middle">
                  {e.lignes.map((l, i) => {
                    const t = l.k * e.taille;
                    y += t * 1.1;
                    return (
                      <text key={i} x={e.x} y={y - t * 0.22} fontSize={t} fontWeight={l.g} fill={encreSur(e.s)} stroke={halo ? '#ffffff' : 'none'} strokeWidth={halo ? t * 0.28 : 0} paintOrder="stroke" strokeLinejoin="round">
                        {l.t}
                      </text>
                    );
                  })}
                </g>
              );
            })}
        </svg>
      )}
      {surCarte && <div style={{ position: 'absolute', left: 0, bottom: 0 }}>{legende}</div>}
    </div>
  );

  const pad = 32 * u;
  return (
    <div
      ref={ref}
      role="img"
      aria-label={`${p.titre}. ${p.sousTitre}`}
      style={{ position: 'relative', width: W, height: H, overflow: 'hidden', background: FOND, color: ENCRE, fontFamily: POLICE, padding: pad, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 * u }}
    >
      {paysage ? (
        <>
          <div style={{ display: 'flex', flex: 1, minHeight: 0, gap: 28 * u }}>
            <div style={{ width: W * 0.34, display: 'flex', flexDirection: 'column', gap: 22 * u }}>
              {titre}
              {panneau}
              {!p.departement && <div style={{ marginTop: 'auto' }}>{legende}</div>}
            </div>
            {carte}
          </div>
          {pied}
        </>
      ) : (
        <>
          {titre}
          {!p.departement && encadres}
          {carte}
          {p.departement ? (
            histogramme
          ) : (
            !surCarte && legende
          )}
          {pied}
        </>
      )}
    </div>
  );
});

export default CarteCalendrier;

/** Histogramme des 12 mois d'un département (dans le visuel et sous la carte) : effectifs, pourcentages, total. */
export function Histogramme({ s, u, largeur, hauteur = 150 }: { s: StatDepartement; u: number; largeur: number; hauteur?: number }) {
  const h = hauteur * u;
  const pas = largeur / 12;
  const max = Math.max(1, ...s.mois);
  return (
    <div style={{ color: ENCRE }}>
      <div style={{ fontSize: 17 * u, fontWeight: 800, marginBottom: 4 * u }}>
        {DEPARTEMENTS_FR[s.code] ?? s.code} ({s.code}) : {s.total} épisode{s.total > 1 ? 's' : ''}
        {s.statut === 'insuffisant' ? ` (moins de ${SEUIL_EPISODES} : pas de mois dominant)` : ''}
      </div>
      {(s.statut === 'ok' || s.statut === 'egalite') && (
        <div style={{ fontSize: 15 * u, marginBottom: 6 * u, color: '#333' }}>
          {s.statut === 'egalite' ? 'Égalité : ' : 'Mois le plus fréquent : '}
          {s.dominants.map((m) => MOIS[m]).join(' = ')}, {s.maximum} épisode{s.maximum > 1 ? 's' : ''}
          {s.statut === 'egalite' ? ' chacun' : ''} ({pourcent(s.part)} du total)
        </div>
      )}
      <svg width={largeur} height={h + 52 * u} style={{ display: 'block' }}>
        {s.mois.map((n, m) => {
          const bh = (n / max) * h;
          const dominant = s.dominants.includes(m) && s.statut !== 'insuffisant';
          return (
            <g key={m}>
              <rect x={m * pas + pas * 0.12} y={h - bh + 18 * u} width={pas * 0.76} height={Math.max(bh, n ? 1 : 0)} fill={COULEURS_MOIS[m].fond} stroke={dominant ? ENCRE : 'none'} strokeWidth={dominant ? 2 * u : 0} />
              <text x={m * pas + pas / 2} y={h - bh + 14 * u} textAnchor="middle" fontSize={12.5 * u} fontWeight={dominant ? 800 : 600} fill={ENCRE}>
                {n}
              </text>
              <text x={m * pas + pas / 2} y={h + 34 * u} textAnchor="middle" fontSize={12.5 * u} fill={ENCRE}>
                {MOIS_COURTS[m]}
              </text>
              <text x={m * pas + pas / 2} y={h + 50 * u} textAnchor="middle" fontSize={12 * u} fill="#555">
                {s.total ? pourcent(n / s.total) : ''}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
