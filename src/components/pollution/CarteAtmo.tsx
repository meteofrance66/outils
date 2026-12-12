'use client';

import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { ajusterVue, unirBoites } from '@/lib/carte-meteo/projection-france';
import { MENTION_VUE_AGRANDIE, useZoomCarte } from '@/components/carte-communes/zoom';
import type { Contour } from '@/lib/records-temperature/contours';
import { cheminDe, type ContourCommune } from '@/lib/eau-qui-manque/geometrie';
import { CLASSES_ATMO, EVENEMENT, MENTION_ATMO, SANS_DONNEE, classe, indiceDe, type Indices } from '@/lib/pollution/atmo-commun';

export const FOND = '#FFFFFF';
const ENCRE = '#111111';
const ACCENT = '#B51F38';
const SIGNATURE = '#e00020';
const POLICE = "'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif";
const HORS_ZONE = '#EFEDE8';

/** Effectifs de communes par code d'indice (0 à 7) dans la zone. */
export type Effectifs = Record<number, number>;

interface Props {
  largeur: number;
  hauteur: number;
  communes: ContourCommune[];
  indices: Record<string, Indices>;
  zone: Set<string>;
  departements: Contour[];
  effectifs: Effectifs;
  titre: string;
  sousTitre: string;
  mentions: string;
  /** Mention de la source (en gras dans le pied) : Atmo France par défaut. */
  mention?: string;
  titreLegende?: string;
  vueDepartement: boolean;
  selection: string | null;
  onSelection: (code: string | null) => void;
}

const nombre = (n: number) => n.toLocaleString('fr-FR');
export const pourcent = (part: number) => `${(Math.round(part * 1000) / 10).toLocaleString('fr-FR')} %`;

/** Visuel exportable de la qualité de l'air (indice ATMO par commune), dessiné à la taille exacte du fichier. */
const CarteAtmo = forwardRef<HTMLDivElement, Props>(function CarteAtmo(p, ref) {
  const { largeur: W, hauteur: H } = p;
  const paysage = W > H * 1.2;
  const haut = H > W * 1.5;
  const u = Math.min(W, H) / 1080;
  const ul = haut ? u * 1.3 : u;
  const [zoneCarte, setZoneCarte] = useState<HTMLDivElement | null>(null);
  const [dim, setDim] = useState({ l: 0, h: 0 });
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!zoneCarte) return;
    const mesurer = () => setDim((a) => (a.l === zoneCarte.offsetWidth && a.h === zoneCarte.offsetHeight ? a : { l: zoneCarte.offsetWidth, h: zoneCarte.offsetHeight }));
    mesurer();
    const o = new ResizeObserver(mesurer);
    o.observe(zoneCarte);
    return () => o.disconnect();
  }, [zoneCarte]);

  const boite = useMemo(() => unirBoites(p.communes.filter((c) => p.zone.has(c.code)).map((c) => c.boite)), [p.communes, p.zone]);
  const enFrance = p.zone.size > 20000;
  const legendeSurCarte = enFrance && !paysage && !haut;
  const vueBase = useMemo(() => (boite && dim.l ? ajusterVue(boite, { gauche: 0, haut: 0, droite: dim.l, bas: dim.h }, p.vueDepartement ? 0.04 : 0.01) : null), [boite, dim, p.vueDepartement]);
  const zoom = useZoomCarte({ zoneCarte, dim, vueBase, cleZone: boite ? `${JSON.stringify(boite)}|${p.vueDepartement}` : '', contoursSimplifies: !p.vueDepartement, encre: ENCRE });
  const { vueDessin } = zoom;

  useEffect(() => {
    const cv = canvas.current;
    const vue = vueDessin;
    if (!cv || !vue) return;
    const R = 2;
    cv.width = Math.round(dim.l * R);
    cv.height = Math.round(dim.h * R);
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(vue.echelle * R, 0, 0, vue.echelle * R, vue.tx * R, vue.ty * R);
    const px = 1 / vue.echelle;
    const parCouleur = new Map<string, Path2D>();
    const horsZone = new Path2D();
    for (const c of p.communes) {
      const ch = cheminDe(c);
      if (!p.zone.has(c.code)) {
        horsZone.addPath(ch);
        continue;
      }
      const couleur = classe(indiceDe(p.indices, c.code)?.[0] ?? 0).couleur;
      (parCouleur.get(couleur) ?? parCouleur.set(couleur, new Path2D()).get(couleur)!).addPath(ch);
    }
    const remplir = (ch: Path2D, couleur: string) => {
      ctx.fillStyle = couleur;
      ctx.fill(ch);
      // Liseré de la même teinte : supprime les fentes d'anticrénelage entre communes voisines.
      ctx.strokeStyle = couleur;
      ctx.lineWidth = 0.6 * px;
      ctx.stroke(ch);
    };
    remplir(horsZone, HORS_ZONE);
    for (const [couleur, ch] of parCouleur) remplir(ch, couleur);
    if (p.vueDepartement) {
      const toutes = new Path2D();
      for (const c of p.communes) if (p.zone.has(c.code)) toutes.addPath(cheminDe(c));
      ctx.strokeStyle = 'rgba(60,60,60,0.3)';
      ctx.lineWidth = 0.45 * u * px;
      ctx.stroke(toutes);
    }
    ctx.strokeStyle = '#5f5b53';
    ctx.lineJoin = 'round';
    ctx.lineWidth = (p.vueDepartement ? 1.6 : 0.75) * u * px;
    for (const d of p.departements) ctx.stroke(new Path2D(d.d));
  }, [dim, vueDessin, p.communes, p.zone, p.indices, p.departements, p.vueDepartement, u]);

  const choisie = p.selection ? p.communes.find((c) => c.code === p.selection) : null;
  const vue = zoom.vue;

  function clic(e: React.MouseEvent<Element>) {
    const cv = canvas.current;
    const v = vue;
    if (!cv || !v || !zoom.clicDeSelection(e)) return;
    const { x: sx, y: sy } = zoom.local(e);
    const wx = (sx - v.tx) / v.echelle;
    const wy = (sy - v.ty) / v.echelle;
    const ctx = cv.getContext('2d')!;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    let trouve: string | null = null;
    for (const c of p.communes) {
      if (!p.zone.has(c.code) || wx < c.boite.minX || wx > c.boite.maxX || wy < c.boite.minY || wy > c.boite.maxY) continue;
      if (ctx.isPointInPath(cheminDe(c), wx, wy, 'evenodd')) {
        trouve = c.code;
        break;
      }
    }
    ctx.restore();
    p.onSelection(trouve && trouve !== p.selection ? trouve : null);
  }

  const total = Object.values(p.effectifs).reduce((s, n) => s + n, 0);
  const lignesLegende = [
    ...CLASSES_ATMO.map((c) => ({ cle: c.code, libelle: c.libelle, couleur: c.couleur, n: p.effectifs[c.code] ?? 0, toujours: true })),
    { cle: 7, libelle: EVENEMENT.libelle, couleur: EVENEMENT.couleur, n: p.effectifs[7] ?? 0, toujours: false },
    { cle: 0, libelle: SANS_DONNEE.libelle, couleur: SANS_DONNEE.couleur, n: p.effectifs[0] ?? 0, toujours: false },
  ].filter((l) => l.toujours || l.n > 0);
  const legende = (
    <div style={{ padding: `${10 * ul}px ${12 * ul}px`, background: 'rgba(255,255,255,0.94)', border: '1px solid #d9d5cc', borderRadius: 6 * ul, fontSize: 14 * ul, color: ENCRE, lineHeight: 1.2, maxWidth: haut ? undefined : 300 * ul }}>
      <div style={{ fontWeight: 800, fontSize: 14.5 * ul, marginBottom: 7 * ul }}>{p.titreLegende ?? 'Indice ATMO · communes'}</div>
      <div style={{ display: 'grid', rowGap: 5 * ul, columnGap: 22 * ul, gridTemplateColumns: haut ? 'auto auto' : 'auto', gridAutoFlow: haut ? 'column' : 'row', gridTemplateRows: haut ? `repeat(${Math.ceil(lignesLegende.length / 2)}, auto)` : undefined, justifyContent: 'start' }}>
        {lignesLegende.map((l) => (
          <div key={l.cle} style={{ display: 'flex', alignItems: 'center', gap: 8 * ul }}>
            <span style={{ width: 24 * ul, height: 17 * ul, flexShrink: 0, background: l.couleur, border: '1px solid rgba(0,0,0,0.25)' }} />
            <span>
              {l.libelle} <span style={{ color: '#6b665c', fontVariantNumeric: 'tabular-nums' }}>· {nombre(l.n)}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );

  const avecDonnee = total - (p.effectifs[0] ?? 0);
  const part = (codes: number[]) => (avecDonnee ? codes.reduce((s, c) => s + (p.effectifs[c] ?? 0), 0) / avecDonnee : 0);
  const chiffre = (valeur: string, texte: string, couleur = ENCRE) => (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 * ul, minWidth: 0 }}>
      <span style={{ fontSize: 36 * ul, fontWeight: 800, lineHeight: 1, color: couleur, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{valeur}</span>
      <span style={{ fontSize: 15 * ul, lineHeight: 1.2, maxWidth: (paysage ? 260 : 190) * ul }}>{texte}</span>
    </div>
  );
  const encadres = avecDonnee ? (
    <div style={{ display: 'grid', gridTemplateColumns: paysage ? '1fr' : 'repeat(3, auto)', justifyContent: 'start', columnGap: 26 * ul, rowGap: 12 * ul, color: ENCRE }}>
      {chiffre(pourcent(part([1, 2])), 'des communes en qualité bonne ou moyenne')}
      {chiffre(pourcent(part([3])), 'en qualité dégradée')}
      {chiffre(pourcent(part([4, 5, 6])), 'en qualité mauvaise ou pire', ACCENT)}
    </div>
  ) : null;

  const pied = (
    <div style={{ borderTop: `2px solid ${ENCRE}`, paddingTop: 9 * u, display: 'flex', gap: 18 * u, alignItems: 'flex-end', justifyContent: 'space-between' }}>
      <div style={{ fontSize: 11.6 * u, lineHeight: 1.35, color: '#3d3d3d' }}>
        <div style={{ fontWeight: 700, color: ENCRE, fontSize: 12.6 * u, marginBottom: 3 * u }}>{p.mention ?? MENTION_ATMO}</div>
        {p.mentions}
        {zoom.agrandie ? ` ${MENTION_VUE_AGRANDIE}` : ''}
      </div>
      <span style={{ fontSize: 22 * u, fontWeight: 900, whiteSpace: 'nowrap', color: '#111' }}>
        Alertes<span style={{ color: SIGNATURE }}>-meteo</span>.com
      </span>
    </div>
  );

  const titre = (
    <div>
      <div style={{ fontSize: (paysage ? 44 : 48) * u, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-0.01em', color: ENCRE }}>{p.titre}</div>
      {p.sousTitre ? <div style={{ marginTop: 10 * u, fontSize: (paysage ? 19 : 21) * u, lineHeight: 1.3, color: '#2b2b2b' }}>{p.sousTitre}</div> : null}
      <div style={{ marginTop: 12 * u, width: 64 * u, height: 5 * u, background: ACCENT }} />
    </div>
  );

  const carte = (
    <div ref={setZoneCarte} {...zoom.propsZone} onClick={clic} style={{ position: 'relative', flex: 1, minHeight: 0, ...zoom.propsZone.style }}>
      <canvas ref={canvas} style={{ position: 'absolute', left: 0, top: 0, width: dim.l, height: dim.h, ...zoom.styleCanvas }} />
      {zoom.calques}
      {choisie && vue && (
        <svg className="cmap-sans-export" width={dim.l} height={dim.h} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <path
            d={choisie.anneaux.map((a) => `M${Array.from({ length: a.length / 2 }, (_, i) => `${a[2 * i]} ${a[2 * i + 1]}`).join('L')}Z`).join('')}
            transform={`translate(${vue.tx} ${vue.ty}) scale(${vue.echelle})`}
            fill="none"
            stroke={ENCRE}
            strokeWidth={2.5 / vue.echelle}
          />
        </svg>
      )}
      {legendeSurCarte && <div style={{ position: 'absolute', left: 0, bottom: 0 }}>{legende}</div>}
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
            <div style={{ width: W * 0.33, display: 'flex', flexDirection: 'column', gap: 22 * u }}>
              {titre}
              {encadres}
              <div style={{ marginTop: 'auto' }}>{legende}</div>
            </div>
            {carte}
          </div>
          {pied}
        </>
      ) : (
        <>
          {titre}
          {encadres}
          {carte}
          {!legendeSurCarte && legende}
          {pied}
        </>
      )}
    </div>
  );
});

export default CarteAtmo;
