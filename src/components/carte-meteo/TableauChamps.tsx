'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { THEMES_CHAMPS, couleurChamp, jourLong, type EcritCarte, type ThemeChamp } from '@/lib/carte-meteo/planche-champs';
import type { JourTableau } from '@/lib/carte-meteo/tableau-champs';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { useFormatExport } from './FormatExport';

const LARGEUR = 1280;
const MARGE = 24;
const COLONNE_NOM = 190;
const H_BANDEAU = 104;
const H_JOURS = 66;
const H_ECRIT = 50;
const H_PIED = 66;
const POLICE = "Impact, 'Arial Narrow Bold', 'Arial Black', sans-serif";
const TRAIT = '2px solid rgba(255,255,255,0.28)';

type Genre = EcritCarte['genre'];
const ORDRE: Genre[] = ['temperature', 'bande', 'rafale', 'gel', 'neige'];

interface Props {
  jours: JourTableau[];
  /** Ce qui est écrit sur chaque carte, un tableau par jour (rempli au dessin de la planche). */
  ecrits: EcritCarte[][];
  theme: ThemeChamp;
  titre: [string, string];
  /** Modèle de chaque jour et son passage : « AROME · run 12z du 19/12 ». */
  modeles: string[];
  france: boolean;
  nomFichier: string;
}

/** Tableau des valeurs écrites sur les cartes en couleurs : une ligne par sorte de valeur, une colonne par jour, avec l'endroit de la carte. Export en JPG. */
export default function TableauChamps({ jours, ecrits, theme, titre, modeles, france, nomFichier }: Props) {
  const [facteur, setFacteur] = useState(1);
  const [enExport, setEnExport] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const colonneRef = useRef<HTMLDivElement>(null);
  const tableauRef = useRef<HTMLDivElement>(null);
  const formatExport = useFormatExport('origine');

  useEffect(() => {
    const c = colonneRef.current;
    if (!c) return;
    const o = new ResizeObserver(() => setFacteur(Math.min(1, c.clientWidth / LARGEUR)));
    o.observe(c);
    return () => o.disconnect();
  }, []);

  // Nom d'un lieu : le département pour la France, sinon la ville (ou commune) du point.
  const noms = useMemo(() => {
    const m = new Map<string, string>();
    for (const j of jours) for (const p of j.points ?? []) if (!m.has(p.code)) m.set(p.code, france ? `${DEPARTEMENTS_FR[p.code] ?? p.code} (${p.code})` : (p.nom ?? p.code));
    return m;
  }, [jours, france]);
  const nomLieu = (code: string) => noms.get(code) ?? code;

  const libelles: Record<Genre, string> = {
    temperature: 'T° après-midi',
    bande: theme === 'resume' ? 'Pluie' : (THEMES_CHAMPS[theme].court ?? THEMES_CHAMPS[theme].titre),
    rafale: 'Rafales',
    gel: 'Gel le matin',
    neige: 'Neige en montagne',
  };
  const lignes = ORDRE.map((genre) => ({
    genre,
    cases: jours.map((_, k) => (ecrits[k] ?? []).filter((e) => e.genre === genre).sort((a, b) => b.rang - a.rang)),
  })).filter((l) => l.cases.some((c) => c.length > 0));
  const hLigne = (l: (typeof lignes)[number]) => Math.max(1, ...l.cases.map((c) => c.length)) * H_ECRIT + 14;
  const largeurJour = (LARGEUR - 2 * MARGE - COLONNE_NOM) / Math.max(1, jours.length);
  const hauteur = H_BANDEAU + 16 + H_JOURS + lignes.reduce((t, l) => t + hLigne(l), 0) + H_PIED;

  async function exporter() {
    if (!tableauRef.current) return;
    setEnExport(true);
    setErreur(null);
    try {
      await formatExport.exporter(tableauRef.current, nomFichier, LARGEUR, hauteur, '#0b2a4a');
    } catch (e) {
      console.error('Export du tableau des valeurs', e);
      setErreur("L'export a échoué. Réessayez dans un instant.");
    } finally {
      setEnExport(false);
    }
  }

  const fleche = (sens: EcritCarte['sens']) =>
    sens ? <span style={{ color: sens === 'haut' ? '#ff6b57' : sens === 'bas' ? '#5aa2ff' : '#b8c0cc', marginRight: 6 }}>{sens === 'haut' ? '↑' : sens === 'bas' ? '↓' : '→'}</span> : null;

  const caseEcrit = (e: EcritCarte, i: number) => {
    const valeur = Number.parseInt(e.texte, 10);
    const bord = e.genre === 'rafale' && Number.isFinite(valeur) ? (() => { const [r, g, b] = couleurChamp(THEMES_CHAMPS.rafales, valeur); return `rgb(${r},${g},${b})`; })() : e.genre === 'gel' ? '#2f7fe6' : 'rgba(255,255,255,0.55)';
    const fond = e.genre === 'gel' ? 'rgba(190,232,255,0.96)' : 'rgba(28,24,30,0.9)';
    const lieux = e.lieux.length > 3 ? `${e.lieux.slice(0, 3).map(nomLieu).join(', ')} et ${e.lieux.length - 3} autres` : e.lieux.map(nomLieu).join(', ');
    return (
      <div key={i} style={{ height: H_ECRIT, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontSize: 19, fontWeight: 700, lineHeight: '26px', padding: '0 10px', borderRadius: 13, border: `2.5px solid ${bord}`, background: fond, color: e.genre === 'gel' ? '#0a3a78' : '#ffffff', whiteSpace: 'nowrap' }}>
          {fleche(e.sens)}
          {e.texte}
        </span>
        {lieux && <span style={{ fontSize: 13, lineHeight: '17px', color: '#cfe3fa', maxWidth: largeurJour - 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{lieux}</span>}
      </div>
    );
  };

  const choix = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
  return (
    <div className="mt-10">
      <h3 className="text-xl font-extrabold">Tableau des valeurs des cartes</h3>
      <div className="mt-2 flex flex-wrap items-end gap-x-5 gap-y-2">
        <button type="button" onClick={exporter} disabled={enExport || lignes.length === 0} className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
          {enExport ? 'Export…' : 'Exporter le tableau en JPG'}
        </button>
      </div>
      {formatExport.selecteur}
      {erreur && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {erreur}
        </p>
      )}
      <div ref={colonneRef} className="mt-3 min-w-0">
        {lignes.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">Pas encore de valeurs écrites sur ces cartes.</p>
        ) : (
          formatExport.apercu(
            <div style={{ height: hauteur * facteur, width: LARGEUR * facteur, margin: '0 auto' }}>
              <div
                ref={tableauRef}
                data-tableau="champs"
                style={{ width: LARGEUR, height: hauteur, transform: `scale(${facteur})`, transformOrigin: 'top left', background: '#0b2a4a', color: '#ffffff', fontFamily: 'Arial, Helvetica, sans-serif', overflow: 'hidden' }}
              >
                <div style={{ height: H_BANDEAU, boxSizing: 'border-box', background: '#e00020', padding: '12px 30px', fontFamily: POLICE, textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                  <div style={{ fontSize: 42, lineHeight: '48px' }}>{titre[0] || 'France : les valeurs'}</div>
                  <div style={{ fontSize: 24, lineHeight: '30px' }}>{titre[1]}</div>
                </div>
                <div style={{ padding: `16px ${MARGE}px 0` }}>
                  <div style={{ display: 'flex', height: H_JOURS, background: '#071d35' }}>
                    <div style={{ width: COLONNE_NOM }} />
                    {jours.map((j, k) => (
                      <div key={j.iso} style={{ width: largeurJour, boxSizing: 'border-box', borderLeft: TRAIT, textAlign: 'center', paddingTop: 8, whiteSpace: 'nowrap', overflow: 'hidden' }}>
                        <div style={{ fontFamily: POLICE, fontSize: 23, lineHeight: '28px' }}>{jourLong(j.iso)}</div>
                        <div style={{ fontSize: 15, lineHeight: '20px', color: '#ffd21a', fontWeight: 700 }}>{modeles[k]}</div>
                      </div>
                    ))}
                  </div>
                  {lignes.map((l, i) => (
                    <div key={l.genre} style={{ display: 'flex', height: hLigne(l), background: i % 2 ? '#12395f' : '#1a4874' }}>
                      <div style={{ width: COLONNE_NOM, boxSizing: 'border-box', padding: '0 14px', display: 'flex', alignItems: 'center', fontSize: 20, fontWeight: 700, lineHeight: '24px' }}>{libelles[l.genre]}</div>
                      {l.cases.map((c, k) => (
                        <div key={k} style={{ width: largeurJour, boxSizing: 'border-box', borderLeft: TRAIT, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '7px 4px' }}>
                          {c.length ? c.map(caseEcrit) : <span style={{ opacity: 0.5, fontSize: 22, textAlign: 'center' }}>–</span>}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                <div style={{ height: H_PIED, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: `0 ${MARGE}px`, fontSize: 15, color: '#cfe3fa' }}>
                  <span>Valeurs écrites sur les cartes ; sous chacune, {france ? 'le département' : 'le lieu'} où elle est posée.</span>
                  <strong style={{ color: '#ffffff', fontSize: 17 }}>www.alertes-meteo.com</strong>
                </div>
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
