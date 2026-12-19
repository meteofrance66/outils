'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { THEMES_CHAMPS, couleurChamp, jourLong, type ThemeChamp } from '@/lib/carte-meteo/planche-champs';
import { colonnesDuTheme, lignesChamps, type CelluleTableau, type ColonneTableau, type JourTableau, type OrdreTableau } from '@/lib/carte-meteo/tableau-champs';
import { useFormatExport } from './FormatExport';

const LARGEUR = 1280;
const MARGE = 24;
const COLONNE_NOM = 250;
const H_BANDEAU = 104;
const H_JOURS = 66;
const H_COLONNES = 38;
const H_LIGNE = 54;
const H_PIED = 66;
const POLICE = "Impact, 'Arial Narrow Bold', 'Arial Black', sans-serif";
const NOMBRES = [10, 15, 20, 30, 0] as const;
const TRAIT = '2px solid rgba(255,255,255,0.28)';

interface Props {
  jours: JourTableau[];
  theme: ThemeChamp;
  titre: [string, string];
  /** Modèle de chaque jour et son passage : « AROME · run 12z du 19/12 ». */
  modeles: string[];
  france: boolean;
  /** Carte d'un seul département : son code. */
  depSeul: string | null;
  aujourdhui: string;
  nomFichier: string;
}

/** Tableau des valeurs des cartes en couleurs : une ligne par ville ; par jour, le modèle et les grandeurs de la carte avec leur heure. Export en JPG. */
export default function TableauChamps({ jours, theme, titre, modeles, france, depSeul, aujourdhui, nomFichier }: Props) {
  const [ordre, setOrdre] = useState<OrdreTableau>('villes');
  const [nombre, setNombre] = useState<number>(15);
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

  const colonnes = colonnesDuTheme(theme);
  const lignes = useMemo(() => lignesChamps(jours, theme, ordre, nombre, france, depSeul), [jours, theme, ordre, nombre, france, depSeul]);
  const largeurJour = (LARGEUR - 2 * MARGE - COLONNE_NOM) / jours.length;
  const hauteur = H_BANDEAU + 16 + H_JOURS + H_COLONNES + lignes.length * H_LIGNE + H_PIED;
  const note = [
    colonnes.some((c) => c.id === 'pluie') ? `Pluie : cumul de la journée${jours[0]?.iso === aujourdhui ? ` (${jourLong(aujourdhui).toLowerCase()} : à partir de 5h)` : ''}` : '',
    colonnes.some((c) => c.heure) ? 'Sous la valeur : son heure (Paris), approchée pour le CEP' : '',
  ]
    .filter(Boolean)
    .join(' · ');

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

  const caseValeur = (c: CelluleTableau | null, col: ColonneTableau) => {
    if (!c) return <span style={{ opacity: 0.5, fontSize: 22 }}>–</span>;
    const [r, g, b] = couleurChamp(THEMES_CHAMPS[col.couleur], c.valeur);
    const clair = 0.299 * r + 0.587 * g + 0.114 * b > 140;
    return (
      <>
        <span style={{ fontFamily: POLICE, fontSize: 24, lineHeight: '28px', minWidth: 62, boxSizing: 'border-box', padding: '0 6px', borderRadius: 6, textAlign: 'center', background: `rgb(${r},${g},${b})`, color: clair ? '#101418' : '#ffffff' }}>
          {String(c.valeur).replace('-', '−')}
          {col.unite === '°C' ? '°' : ''}
        </span>
        {c.heure != null && <span style={{ fontSize: 14, lineHeight: '17px', color: '#cfe3fa' }}>{c.heure}h</span>}
      </>
    );
  };

  const choix = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
  return (
    <div className="mt-10">
      <h3 className="text-xl font-extrabold">Tableau des valeurs des cartes</h3>
      <div className="mt-2 flex flex-wrap items-end gap-x-5 gap-y-2">
        <label className="text-sm font-medium">
          <span className="mb-1 block">Ordre</span>
          <select value={ordre} onChange={(e) => setOrdre(e.target.value as OrdreTableau)} className={choix}>
            <option value="villes">Grandes villes d’abord</option>
            <option value="valeurs">{theme === 'tn' ? 'Les plus froides d’abord' : theme === 'resume' ? 'Les plus arrosées d’abord' : 'Valeurs les plus fortes d’abord'}</option>
            <option value="alphabetique">Alphabétique</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Lignes</span>
          <select value={nombre} onChange={(e) => setNombre(Number(e.target.value))} className={choix}>
            {NOMBRES.map((n) => (
              <option key={n} value={n}>
                {n || 'Toutes'}
              </option>
            ))}
          </select>
        </label>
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
          <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">Pas encore de valeurs pour ces jours.</p>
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
                  <div style={{ display: 'flex', height: H_COLONNES, background: '#071d35', fontSize: 14, fontWeight: 700, color: '#cfe3fa' }}>
                    <div style={{ width: COLONNE_NOM, padding: '0 14px', boxSizing: 'border-box' }}>{france ? 'Ville ou département' : 'Ville'}</div>
                    {jours.map((j) => (
                      <div key={j.iso} style={{ width: largeurJour, boxSizing: 'border-box', borderLeft: TRAIT, display: 'flex' }}>
                        {colonnes.map((c) => (
                          <div key={c.id} style={{ flex: 1, textAlign: 'center', whiteSpace: 'nowrap', lineHeight: '16px' }}>
                            {c.titre}
                            <br />
                            <span style={{ fontWeight: 400 }}>{c.unite}</span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                  {lignes.map((l, i) => (
                    <div key={l.code} data-ligne={l.nom} style={{ display: 'flex', height: H_LIGNE, background: i % 2 ? '#12395f' : '#1a4874' }}>
                      <div style={{ width: COLONNE_NOM, boxSizing: 'border-box', padding: '0 14px', display: 'flex', flexDirection: 'column', justifyContent: 'center', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                        <div style={{ fontSize: l.nom.length > 24 ? 14 : l.nom.length > 16 ? 17 : 21, fontWeight: 700, lineHeight: '26px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {l.nom}
                          {l.dep && <span style={{ marginLeft: 6, fontSize: 15, fontWeight: 400, color: '#cfe3fa' }}>({l.dep})</span>}
                        </div>
                        {l.detail && <div style={{ fontSize: 13, lineHeight: '16px', color: '#cfe3fa', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.detail}</div>}
                      </div>
                      {l.jours.map((cases, k) => (
                        <div key={k} style={{ width: largeurJour, boxSizing: 'border-box', borderLeft: TRAIT, display: 'flex' }}>
                          {cases.map((c, n) => (
                            <div key={n} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                              {caseValeur(c, colonnes[n])}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                <div style={{ height: H_PIED, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: `0 ${MARGE}px`, fontSize: 15, color: '#cfe3fa' }}>
                  <span>{note}</span>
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
