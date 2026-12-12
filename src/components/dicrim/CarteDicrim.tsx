'use client';

import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { ajusterVue, unirBoites } from '@/lib/carte-meteo/projection-france';
import { MENTION_VUE_AGRANDIE, useZoomCarte } from '@/components/carte-communes/zoom';
import type { Contour } from '@/lib/records-temperature/contours';
import { cheminDe, type ContourCommune } from '@/lib/eau-qui-manque/geometrie';
import { CATEGORIES, MENTION_DICRIM, categorie, nombre, pourcent, type IdCategorie, type ResultatCommune, type Synthese } from '@/lib/dicrim/dicrim';

export const FOND = '#FFFFFF';
const ENCRE = '#111111';
const ROUGE = '#B51F38';
const SIGNATURE = '#e00020';
const POLICE = "'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif";
const HORS_ZONE = '#EFEDE8';
/** Communes d'une catégorie masquée par le filtre de statut. */
const MASQUEE = '#FAF9F6';
const TRAIT_INDISPONIBLE = '#8f8b84';

interface Props {
  largeur: number;
  hauteur: number;
  communes: ContourCommune[];
  resultats: Map<string, ResultatCommune>;
  zone: Set<string>;
  departements: Contour[];
  visibles: Set<IdCategorie>;
  titre: string;
  sousTitre: string;
  synthese: Synthese;
  mentions: string;
  vueDepartement: boolean;
  selection: string | null;
  onSelection: (code: string | null) => void;
}

function hachures(ctx: CanvasRenderingContext2D, fond: string, trait: string, pas: number, epaisseur: number) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.max(4, Math.round(pas));
  const g = c.getContext('2d')!;
  g.fillStyle = fond;
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = trait;
  g.lineWidth = epaisseur;
  g.beginPath();
  for (const o of [-c.width, 0, c.width]) {
    g.moveTo(o, c.height);
    g.lineTo(o + c.width, 0);
  }
  g.stroke();
  const motif = ctx.createPattern(c, 'repeat')!;
  motif.setTransform(ctx.getTransform().inverse());
  return motif;
}

/**
 * Visuel exportable de l'outil DICRIM, dessiné à la taille exacte du fichier : titre, chiffres clés, carte communale (canvas),
 * légende avec effectifs, mentions et signature. Styles en ligne pour l'export JPG.
 */
const CarteDicrim = forwardRef<HTMLDivElement, Props>(function CarteDicrim(p, ref) {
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
    const parCategorie = new Map<IdCategorie, Path2D>(CATEGORIES.map((c) => [c.id, new Path2D()]));
    const horsZone = new Path2D();
    const masquees = new Path2D();
    for (const c of p.communes) {
      const ch = cheminDe(c);
      const r = p.resultats.get(c.code);
      if (!p.zone.has(c.code) || !r) horsZone.addPath(ch);
      else if (!p.visibles.has(r.categorie)) masquees.addPath(ch);
      else parCategorie.get(r.categorie)!.addPath(ch);
    }
    const remplir = (ch: Path2D, couleur: string | CanvasPattern, liseré: string) => {
      ctx.fillStyle = couleur;
      ctx.fill(ch);
      // Liseré de la même teinte : supprime les fentes d'anticrénelage entre communes voisines.
      ctx.strokeStyle = liseré;
      ctx.lineWidth = 0.6 * px;
      ctx.stroke(ch);
    };
    remplir(horsZone, HORS_ZONE, HORS_ZONE);
    remplir(masquees, MASQUEE, MASQUEE);
    for (const c of CATEGORIES) {
      const ch = parCategorie.get(c.id)!;
      if (c.id === 'indisponible') remplir(ch, hachures(ctx, '#E4E1DB', TRAIT_INDISPONIBLE, 7 * u * R, 1.3 * u * R), '#E4E1DB');
      else remplir(ch, c.couleur, c.couleur);
    }
    // Limites communales très fines en vue département ; limites départementales fines, grises (lisibles sur l'ivoire et l'anthracite).
    if (p.vueDepartement) {
      const toutes = new Path2D();
      for (const c of p.communes) if (p.zone.has(c.code)) toutes.addPath(cheminDe(c));
      ctx.strokeStyle = 'rgba(90,85,75,0.35)';
      ctx.lineWidth = 0.45 * u * px;
      ctx.stroke(toutes);
    }
    ctx.strokeStyle = '#7d786d';
    ctx.lineJoin = 'round';
    ctx.lineWidth = (p.vueDepartement ? 1.6 : 0.75) * u * px;
    for (const d of p.departements) ctx.stroke(new Path2D(d.d));
  }, [dim, vueDessin, p.communes, p.zone, p.resultats, p.departements, p.visibles, p.vueDepartement, u]);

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

  const s = p.synthese;
  const pastille = (id: IdCategorie) => (
    <svg width={24 * ul} height={17 * ul} style={{ flexShrink: 0, border: '1px solid rgba(0,0,0,0.25)' }}>
      <defs>
        <pattern id="dicrim-leg-indisponible" patternUnits="userSpaceOnUse" width={6 * ul} height={6 * ul} patternTransform="rotate(45)">
          <rect width={6 * ul} height={6 * ul} fill="#E4E1DB" />
          <rect width={1.5 * ul} height={6 * ul} fill={TRAIT_INDISPONIBLE} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={id === 'indisponible' ? 'url(#dicrim-leg-indisponible)' : categorie(id).couleur} />
    </svg>
  );
  const presentes = CATEGORIES.filter((c) => s.parCategorie[c.id] > 0);
  const legende = (
    <div style={{ padding: `${10 * ul}px ${12 * ul}px`, background: 'rgba(255,255,255,0.94)', border: '1px solid #d9d5cc', borderRadius: 6 * ul, fontSize: 14 * ul, color: ENCRE, lineHeight: 1.2, maxWidth: haut ? undefined : 300 * ul }}>
      <div style={{ fontWeight: 800, fontSize: 14.5 * ul, marginBottom: 7 * ul }}>DICRIM dans la base GASPAR</div>
      <div style={{ display: 'grid', rowGap: 5 * ul, columnGap: 22 * ul, gridTemplateColumns: haut ? 'auto auto' : 'auto', gridAutoFlow: haut ? 'column' : 'row', gridTemplateRows: haut ? `repeat(${Math.ceil(presentes.length / 2)}, auto)` : undefined, justifyContent: 'start' }}>
        {presentes.map((c) => (
          <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8 * ul, opacity: p.visibles.has(c.id) ? 1 : 0.45 }}>
            {pastille(c.id)}
            <span>
              {c.court} <span style={{ color: '#6b665c', fontVariantNumeric: 'tabular-nums' }}>· {nombre(s.parCategorie[c.id])}</span>
              {!p.visibles.has(c.id) ? ' (masquée)' : ''}
            </span>
          </div>
        ))}
      </div>
    </div>
  );

  const chiffre = (valeur: string, texte: string, couleur = ENCRE) => (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 * ul, minWidth: 0 }}>
      <span style={{ fontSize: 36 * ul, fontWeight: 800, lineHeight: 1, color: couleur, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{valeur}</span>
      <span style={{ fontSize: 15 * ul, lineHeight: 1.2, maxWidth: (paysage ? 260 : 190) * ul }}>{texte}</span>
    </div>
  );
  // Trois chiffres côte à côte en portrait (une seule ligne), en colonne dans la marge du format paysage.
  const encadres = s.perimetre ? (
    <div style={{ display: 'grid', gridTemplateColumns: paysage ? '1fr' : 'repeat(3, auto)', justifyContent: 'start', columnGap: 26 * ul, rowGap: 12 * ul, color: ENCRE }}>
      {chiffre(pourcent(s.part('absente')), `sans information DICRIM renseignée (${nombre(s.parCategorie.absente)} sur ${nombre(s.perimetre)})`)}
      {chiffre(pourcent(s.part('date')), 'avec une année de publication renseignée')}
      {chiffre(pourcent(s.part('a_verifier'), s.part('a_verifier') < 0.1 ? 1 : 0), 'avec une date absente ou à vérifier', ROUGE)}
    </div>
  ) : null;

  const pied = (
    <div style={{ borderTop: `2px solid ${ENCRE}`, paddingTop: 9 * u, display: 'flex', gap: 18 * u, alignItems: 'flex-end', justifyContent: 'space-between' }}>
      <div style={{ fontSize: 11.6 * u, lineHeight: 1.35, color: '#3d3d3d' }}>
        <div style={{ fontWeight: 700, color: ENCRE, fontSize: 12.6 * u, marginBottom: 3 * u }}>{MENTION_DICRIM}</div>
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
      <div style={{ marginTop: 12 * u, width: 64 * u, height: 5 * u, background: ROUGE }} />
    </div>
  );

  const carte = (
    <div
      ref={setZoneCarte}
      {...zoom.propsZone}
      onClick={clic}
      style={{ position: 'relative', flex: 1, minHeight: 0, ...zoom.propsZone.style }}
    >
      <canvas ref={canvas} style={{ position: 'absolute', left: 0, top: 0, width: dim.l, height: dim.h, ...zoom.styleCanvas }} />
      {zoom.calques}
      {choisie && vue && (
        <svg className="cmap-sans-export" width={dim.l} height={dim.h} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <path
            d={choisie.anneaux.map((a) => `M${Array.from({ length: a.length / 2 }, (_, i) => `${a[2 * i]} ${a[2 * i + 1]}`).join('L')}Z`).join('')}
            transform={`translate(${vue.tx} ${vue.ty}) scale(${vue.echelle})`}
            fill="none"
            stroke={ROUGE}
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

export default CarteDicrim;
