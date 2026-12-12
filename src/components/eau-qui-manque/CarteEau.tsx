'use client';

import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { ajusterVue, unirBoites } from '@/lib/carte-meteo/projection-france';
import { MENTION_VUE_AGRANDIE, useZoomCarte } from '@/components/carte-communes/zoom';
import type { Contour } from '@/lib/records-temperature/contours';
import { cheminDe, type ContourCommune } from '@/lib/eau-qui-manque/geometrie';
import { COULEURS, COULEUR_ABSENT, RATTACHEMENT_PARTIEL, classeDe, libellesClasses, nombre, pourcent, type ResultatCommune, type Synthese } from '@/lib/eau-qui-manque/restrictions';

export const FOND = '#FFFDF8';
export const ENCRE = '#3b2a1f';
const ROUGE = '#e00020';
const POLICE = "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
const HORS_ZONE = '#ebe8e2';

interface Props {
  largeur: number;
  hauteur: number;
  communes: ContourCommune[];
  resultats: Map<string, ResultatCommune>;
  /** Communes colorées ; les autres sont en gris (contexte). */
  zone: Set<string>;
  departements: Contour[];
  /** Départements dont la limite est tracée en blanc (tous en France). */
  bornes: number[];
  echelleAdaptee: boolean;
  titre: string;
  sousTitre: string;
  titreLegende: string;
  synthese: Synthese;
  mentions: string;
  signalerPartiel: boolean;
  /** Vue d'une seule commune ou d'un département : cadrage resserré. */
  vueDepartement: boolean;
  selection: string | null;
  onSelection: (code: string | null) => void;
}

/** Motif de hachures (données absentes ou incomplètes), en pixels d'écran. */
function hachures(ctx: CanvasRenderingContext2D, fond: string | null, trait: string, pas: number, epaisseur: number) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.max(4, Math.round(pas));
  const g = c.getContext('2d')!;
  if (fond) {
    g.fillStyle = fond;
    g.fillRect(0, 0, c.width, c.height);
  }
  g.strokeStyle = trait;
  g.lineWidth = epaisseur;
  g.beginPath();
  for (const o of [-c.width, 0, c.width]) {
    g.moveTo(o, c.height);
    g.lineTo(o + c.width, 0);
  }
  g.stroke();
  const motif = ctx.createPattern(c, 'repeat')!;
  // Le motif suit la transformation courante (coordonnées monde) : on l'annule pour garder des hachures en pixels du canvas.
  motif.setTransform(ctx.getTransform().inverse());
  return motif;
}

/**
 * Visuel exportable de « L'eau qui manque », dessiné à la taille exacte du fichier : titre, encadrés, carte communale (canvas haute
 * résolution), légende, mentions et signature. Styles en ligne pour l'export JPG.
 */
const CarteEau = forwardRef<HTMLDivElement, Props>(function CarteEau(p, ref) {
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
  // Légende posée dans le coin vide en bas à gauche de la France (4:5 et origine) ; ailleurs, sous la carte ou dans la colonne.
  const enFrance = p.zone.size > 20000;
  const legendeSurCarte = enFrance && !paysage && !haut;
  const vueBase = useMemo(() => (boite && dim.l ? ajusterVue(boite, { gauche: 0, haut: 0, droite: dim.l, bas: dim.h }, p.vueDepartement ? 0.04 : 0.01) : null), [boite, dim, p.vueDepartement]);
  const zoom = useZoomCarte({ zoneCarte, dim, vueBase, cleZone: boite ? `${JSON.stringify(boite)}|${p.vueDepartement}` : '', contoursSimplifies: !p.vueDepartement, encre: ENCRE });
  const { vueDessin } = zoom;

  // Dessin de la carte. Résolution du canvas : 2 pixels par pixel logique, pour l'impression et l'export agrandi.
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
    const px = 1 / vue.echelle; // un pixel logique en coordonnées monde
    // Remplissage par classe (un chemin par couleur), puis données absentes et incomplètes.
    const parClasse = COULEURS.map(() => new Path2D());
    const absent = new Path2D();
    const incomplet = new Path2D();
    const partiel = new Path2D();
    const horsZone = new Path2D();
    for (const c of p.communes) {
      const ch = cheminDe(c);
      if (!p.zone.has(c.code)) {
        horsZone.addPath(ch);
        continue;
      }
      const r = p.resultats.get(c.code);
      if (!r || r.jours === null) {
        absent.addPath(ch);
        continue;
      }
      parClasse[classeDe(r.jours, p.bornes)].addPath(ch);
      if (r.documentes < r.periode) incomplet.addPath(ch);
      if (p.signalerPartiel && r.drapeaux & RATTACHEMENT_PARTIEL && r.jours > 0) partiel.addPath(ch);
    }
    ctx.fillStyle = HORS_ZONE;
    ctx.fill(horsZone);
    parClasse.forEach((ch, k) => {
      ctx.fillStyle = COULEURS[k];
      ctx.fill(ch);
      // Liseré de la même couleur : supprime les fentes d'anticrénelage entre communes voisines.
      ctx.strokeStyle = COULEURS[k];
      ctx.lineWidth = 0.6 * px;
      ctx.stroke(ch);
    });
    ctx.fillStyle = hachures(ctx, COULEUR_ABSENT, '#8f8b84', 7 * u * R, 1.4 * u * R);
    ctx.fill(absent);
    if (p.signalerPartiel) {
      ctx.fillStyle = hachures(ctx, null, 'rgba(255,255,255,0.55)', 6 * u * R, 1.1 * u * R);
      ctx.fill(partiel);
    }
    ctx.fillStyle = hachures(ctx, null, 'rgba(60,60,60,0.55)', 5 * u * R, 1 * u * R);
    ctx.fill(incomplet);
    // Limites départementales fines et blanches.
    ctx.strokeStyle = '#ffffff';
    ctx.lineJoin = 'round';
    ctx.lineWidth = (p.vueDepartement ? 2 : 1.15) * u * px;
    for (const d of p.departements) ctx.stroke(new Path2D(d.d));
    // Communes en vue département : limites très fines.
    if (p.vueDepartement) {
      const toutes = new Path2D();
      for (const c of p.communes) if (p.zone.has(c.code)) toutes.addPath(cheminDe(c));
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 0.5 * u * px;
      ctx.stroke(toutes);
    }
  }, [dim, vueDessin, p.communes, p.zone, p.resultats, p.bornes, p.departements, p.signalerPartiel, p.vueDepartement, u]);

  // Sélection : contour noir hors export (calque SVG au-dessus du canvas).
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

  const libelles = libellesClasses(p.bornes);
  const pastille = (fond: string, motif?: 'absent' | 'incomplet' | 'partiel') => (
    <svg width={24 * ul} height={17 * ul} style={{ flexShrink: 0, border: '1px solid rgba(0,0,0,0.18)' }}>
      <defs>
        <pattern id={`eau-leg-${motif}`} patternUnits="userSpaceOnUse" width={6 * ul} height={6 * ul} patternTransform="rotate(45)">
          <rect width={6 * ul} height={6 * ul} fill={motif === 'absent' ? COULEUR_ABSENT : motif === 'partiel' ? COULEURS[4] : COULEURS[2]} />
          <rect width={1.6 * ul} height={6 * ul} fill={motif === 'absent' ? '#8f8b84' : motif === 'partiel' ? 'rgba(255,255,255,0.7)' : 'rgba(60,60,60,0.6)'} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={motif ? `url(#eau-leg-${motif})` : fond} />
    </svg>
  );
  const resultatsZone = [...p.resultats.values()].filter((r) => p.zone.has(r.code));
  const avecIncomplet = resultatsZone.some((r) => r.jours !== null && r.documentes < r.periode);
  const avecAbsent = resultatsZone.some((r) => r.jours === null);
  const legende = (
    <div style={{ padding: `${10 * ul}px ${12 * ul}px`, background: 'rgba(255,253,248,0.94)', border: '1px solid #e1d8c8', borderRadius: 8 * ul, fontSize: 14.5 * ul, color: ENCRE, lineHeight: 1.2, maxWidth: haut ? undefined : 270 * ul }}>
      <div style={{ fontWeight: 800, fontSize: 15 * ul, marginBottom: 6 * ul }}>{p.titreLegende}</div>
      {p.echelleAdaptee && <div style={{ fontSize: 12.5 * ul, marginBottom: 6 * ul, color: '#8a3b00', fontWeight: 700 }}>Échelle adaptée à la période : non comparable aux cartes pluriannuelles</div>}
      <div style={{ display: 'grid', rowGap: 3 * ul, columnGap: 24 * ul, gridTemplateColumns: haut ? 'auto auto' : 'auto', gridAutoFlow: haut ? 'column' : 'row', gridTemplateRows: haut ? `repeat(${Math.ceil((libelles.length + (avecAbsent ? 1 : 0) + (avecIncomplet ? 1 : 0) + (p.signalerPartiel ? 1 : 0)) / 2)}, auto)` : undefined, justifyContent: 'start' }}>
        {libelles.map((l, k) => (
          <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8 * ul }}>
            {pastille(COULEURS[k])}
            <span>{l}</span>
          </div>
        ))}
        {avecAbsent && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 * ul }}>
            {pastille('', 'absent')}
            <span>données absentes</span>
          </div>
        )}
        {avecIncomplet && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 * ul }}>
            {pastille('', 'incomplet')}
            <span>période documentée en partie</span>
          </div>
        )}
        {p.signalerPartiel && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 * ul }}>
            {pastille('', 'partiel')}
            <span>restriction pouvant ne toucher qu’une partie de la commune</span>
          </div>
        )}
      </div>
    </div>
  );

  const s = p.synthese;
  const chiffre = (valeur: string, texte: string) => (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 * ul }}>
      <span style={{ fontSize: 34 * ul, fontWeight: 900, lineHeight: 1, color: COULEURS[5], fontFamily: "Georgia, 'Times New Roman', serif", whiteSpace: 'nowrap' }}>{valeur}</span>
      <span style={{ fontSize: 16 * ul }}>{texte}</span>
    </div>
  );
  const encadres = (
    <div style={{ display: 'flex', flexDirection: paysage ? 'column' : 'row', flexWrap: 'wrap', columnGap: 30 * ul, rowGap: 8 * ul, color: ENCRE }}>
      {s.medianeCommunes !== null && chiffre(nombre(s.medianeCommunes), 'jours : médiane communale')}
      {chiffre(pourcent(s.partCommunes), 'des communes touchées')}
      {chiffre(pourcent(s.couverture), 'des jours documentés')}
    </div>
  );

  const pied = (
    <div style={{ borderTop: `2px solid ${ENCRE}`, paddingTop: 9 * u, display: 'flex', gap: 18 * u, alignItems: 'flex-end', justifyContent: 'space-between' }}>
      <div style={{ fontSize: 12.3 * u, lineHeight: 1.35, color: '#3d3d3d' }}>
        {p.mentions}
        {zoom.agrandie ? ` ${MENTION_VUE_AGRANDIE}` : ''}
      </div>
      <span style={{ fontSize: 22 * u, fontWeight: 900, whiteSpace: 'nowrap', color: '#111' }}>
        Alertes<span style={{ color: ROUGE }}>-meteo</span>.com
      </span>
    </div>
  );

  const titre = (
    <div>
      <div style={{ fontSize: (paysage ? 50 : 62) * u, fontWeight: 400, lineHeight: 1.02, letterSpacing: '0.01em', textTransform: 'uppercase', color: ENCRE, fontFamily: "'Segoe UI', system-ui, sans-serif" }}>{p.titre}</div>
      {p.sousTitre ? <div style={{ marginTop: 10 * u, fontSize: (paysage ? 20 : 22) * u, lineHeight: 1.3, color: '#2b2b2b' }}>{p.sousTitre}</div> : null}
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
            stroke="#000"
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

export default CarteEau;
