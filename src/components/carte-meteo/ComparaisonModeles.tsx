'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ajusterVue, unirBoites, versEcran, versMonde } from '@/lib/carte-meteo/projection-france';
import { palierDe, texteInfo, type ThemeInfo } from '@/lib/carte-meteo/cartes-info';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { BOITE_FRANCE, FICHIERS_CONTOURS, codesDeLaZone, useContours } from './CarteMeteo';
import type { PointInfo } from './CarteInfo';
import { useFormatExport } from './FormatExport';

export interface ModeleCompare {
  id: string;
  libelle: string;
  points: PointInfo[];
  /** Fin réelle des données quand le modèle ne couvre pas toute la période (« jeudi 17 à 13h »). */
  finCourte: string | null;
}

const L = 1280;
const H = 720;
const ENTETE = 84;
const PIED = 30;
const ECART = 10;

/** Les lieux communs à tous les modèles, du plus marquant au moins marquant selon leur moyenne. */
function lieuxCommuns(modeles: ModeleCompare[], ordre: 'asc' | 'desc'): { p: PointInfo; moyenne: number }[] {
  const tables = modeles.map((m) => new Map(m.points.map((p) => [p.code, p.valeur])));
  return (modeles[0]?.points ?? [])
    .filter((p) => tables.every((t) => t.has(p.code)))
    .map((p) => ({ p, moyenne: tables.reduce((s, t) => s + t.get(p.code)!, 0) / tables.length }))
    .sort((a, b) => (ordre === 'desc' ? b.moyenne - a.moyenne : a.moyenne - b.moyenne));
}

interface Props {
  theme: ThemeInfo;
  titre: string;
  sousTitre: string;
  zone: string;
  modeles: ModeleCompare[];
  logoId: string;
  nomFichier: string;
}

/** Comparaison de plusieurs modèles sur une seule image : une petite carte par modèle, mêmes couleurs et mêmes lieux partout, et le tableau des écarts. */
export default function ComparaisonModeles({ theme, titre, sousTitre, zone, modeles, logoId, nomFichier }: Props) {
  const colonneRef = useRef<HTMLDivElement>(null);
  const carteRef = useRef<HTMLDivElement>(null);
  const [facteur, setFacteur] = useState(1);
  const [enExport, setEnExport] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const formatExport = useFormatExport('origine');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const enFrance = zone === 'france';
  const enDepartement = zone.startsWith('dep:');

  useEffect(() => {
    const c = colonneRef.current;
    if (!c) return;
    const o = new ResizeObserver(() => setFacteur(Math.min(1, c.clientWidth / L)));
    o.observe(c);
    return () => o.disconnect();
  }, []);

  const n = modeles.length;
  const lignes = n <= 2 ? 1 : 2;
  const largeurCase = (L - 4 * ECART) / 3;
  const hauteurCase = (H - ENTETE - PIED - ECART * (lignes - 1)) / lignes;
  const hauteurCarte = hauteurCase - 30;

  const selection = useMemo(() => new Set(codesDeLaZone(zone)), [zone]);
  const zones = useMemo(() => contours.filter((c) => selection.has(c.code)), [contours, selection]);
  const vue = useMemo(
    () => ajusterVue(unirBoites(zones.map((c) => c.boite)) ?? BOITE_FRANCE, { gauche: 4, haut: 4, droite: largeurCase - 4, bas: hauteurCarte - 4 }, enFrance ? 0.01 : 0.04),
    [zones, largeurCase, hauteurCarte, enFrance]
  );

  // Un modèle qui s'arrête avant la fin n'entre pas dans le choix des lieux : son cumul porte sur moins d'heures.
  const classement = useMemo(() => {
    const complets = modeles.filter((m) => !m.finCourte);
    return lieuxCommuns(complets.length ? complets : modeles, theme.ordre);
  }, [modeles, theme.ordre]);
  // Les mêmes lieux sur toutes les cartes, assez éloignés les uns des autres pour rester lisibles.
  const lieux = useMemo(() => {
    const retenus: { p: PointInfo; x: number; y: number; demi: number; nomX: number }[] = [];
    for (const { p } of classement) {
      const brut = versEcran(versMonde(p.lat, p.lon), vue);
      // Demi-largeur de la pastille, ou du nom écrit dessous : deux noms ne se touchent pas et aucun ne sort de la case.
      const demi = enFrance ? 20 : Math.max(24, p.nom.length * 3.5 + 4);
      const x = Math.max(20, Math.min(largeurCase - 20, brut.x));
      // La pastille reste sur la ville ; seul le nom se décale près du bord.
      const nomX = Math.max(demi, Math.min(largeurCase - demi, x));
      const y = Math.max(16, Math.min(hauteurCarte - 28, brut.y));
      if (retenus.some((r) => Math.abs(r.nomX - nomX) < r.demi + demi && Math.abs(r.y - y) < (enFrance ? 24 : 38))) continue;
      retenus.push({ p, x, y, demi, nomX });
      if (retenus.length >= (enFrance ? 18 : 9)) break;
    }
    return retenus;
  }, [classement, vue, largeurCase, hauteurCarte, enFrance]);

  const unite = theme.unite === '°' ? '°C' : theme.unite;
  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);
  const presents = useMemo(() => {
    const vus = new Set(modeles.flatMap((m) => m.points.map((p) => palierDe(theme.paliers, p.valeur))));
    return theme.paliers.filter((p) => vus.has(p));
  }, [modeles, theme]);
  const large = n === 4 || n === 1;
  const tableau = classement.slice(0, n === 2 ? 12 : large ? 6 : 5);
  const tables = useMemo(() => new Map(modeles.map((m) => [m.id, new Map(m.points.map((p) => [p.code, p.valeur]))])), [modeles]);

  async function exporter() {
    if (!carteRef.current) return;
    setErreur(null);
    setEnExport(true);
    try {
      await formatExport.exporter(carteRef.current, nomFichier, L, H);
    } catch (e) {
      console.error('Export de la comparaison', e);
      setErreur("L'export a échoué. Réessayez dans un instant.");
    } finally {
      setEnExport(false);
    }
  }

  return (
    <div ref={colonneRef} className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-base font-bold">{n} modèles côte à côte</p>
        <button type="button" onClick={exporter} disabled={enExport || zones.length === 0} className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium disabled:opacity-60">
          {enExport ? 'Export…' : 'Exporter en JPG'}
        </button>
      </div>
      {formatExport.selecteur}
      {erreur && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {erreur}
        </p>
      )}
      {formatExport.apercu(
        <div className="cmap-cadre" style={{ height: H * facteur, width: L * facteur, margin: '0 auto' }}>
          <div ref={carteRef} className="cmap-rendu" data-dossier="comparaison" style={{ width: L, height: H, transform: `scale(${facteur})`, color: '#ffffff' }}>
            <div style={{ position: 'absolute', left: 20, top: 10, right: logo?.fichier ? 230 : 20 }}>
              <div style={{ fontFamily: "Impact, 'Arial Narrow', sans-serif", fontSize: 34, lineHeight: 1.1, whiteSpace: 'nowrap' }}>{titre}</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: '#ffd21a', whiteSpace: 'nowrap' }}>{sousTitre}</div>
            </div>
            {logo?.fichier && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo.fichier} alt="Logo" style={{ position: 'absolute', right: 16, top: 8, height: 66, maxWidth: 210, objectFit: 'contain', borderRadius: 6, ...(logo.fondBlanc === false ? {} : { background: '#ffffff', padding: 4 }) }} />
            )}
            {modeles.map((m, i) => {
              const parDep = new Map<string, number>();
              for (const p of m.points) {
                const v = parDep.get(p.dep);
                if (v == null || (theme.ordre === 'desc' ? p.valeur > v : p.valeur < v)) parDep.set(p.dep, p.valeur);
              }
              return (
                <div key={m.id} style={{ position: 'absolute', left: ECART + (i % 3) * (largeurCase + ECART), top: ENTETE + Math.floor(i / 3) * (hauteurCase + ECART), width: largeurCase, height: hauteurCase, background: '#dfe9f2', borderRadius: 8, overflow: 'hidden' }}>
                  <div style={{ height: 30, background: '#e00020', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 10px', whiteSpace: 'nowrap' }}>
                    <strong style={{ fontSize: 17 }}>{m.libelle}</strong>
                    {m.finCourte && <span style={{ fontSize: 12.5, fontWeight: 700 }}>jusqu’à {m.finCourte}</span>}
                  </div>
                  <div style={{ position: 'relative', width: largeurCase, height: hauteurCarte }}>
                    <svg width={largeurCase} height={hauteurCarte} viewBox={`0 0 ${largeurCase} ${hauteurCarte}`} style={{ position: 'absolute', inset: 0 }}>
                      <g transform={`translate(${vue.tx} ${vue.ty}) scale(${vue.echelle})`}>
                        {zones.map((c) => {
                          const v = parDep.get(c.code);
                          return (
                            <path
                              key={c.code}
                              d={c.d}
                              fill={enDepartement || v == null ? '#f6f3ea' : palierDe(theme.paliers, v).fond}
                              stroke={enDepartement ? '#475569' : '#ffffff'}
                              strokeWidth={(enDepartement ? 1.6 : 0.9) / vue.echelle}
                              strokeLinejoin="round"
                            />
                          );
                        })}
                      </g>
                      {enDepartement &&
                        m.points.map((p) => {
                          const { x, y } = versEcran(versMonde(p.lat, p.lon), vue);
                          return <circle key={p.code} cx={x} cy={y} r={4.5} fill={palierDe(theme.paliers, p.valeur).fond} stroke="#334155" strokeWidth={0.8} />;
                        })}
                    </svg>
                    {lieux.map(({ p, x, y, nomX }) => {
                      const v = tables.get(m.id)?.get(p.code);
                      if (v == null) return null;
                      const palier = palierDe(theme.paliers, v);
                      return (
                        <div key={p.code} style={{ position: 'absolute', left: x, top: y, transform: 'translate(-50%, -11px)', textAlign: 'center', whiteSpace: 'nowrap', lineHeight: 1 }}>
                          <span style={{ display: 'inline-block', background: palier.fond, color: palier.texte, border: '1.5px solid #ffffff', borderRadius: 11, padding: '2px 7px', fontSize: enFrance ? 13 : 15, fontWeight: 800 }}>{texteInfo(theme, v)}</span>
                          {!enFrance && <div style={{ marginTop: 2, position: 'relative', left: nomX - x, fontSize: 11.5, fontWeight: 700, color: '#0f172a', textShadow: '0 0 3px #fff, 0 0 3px #fff, 0 0 3px #fff' }}>{p.nom}</div>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {/* Place restante : les mêmes lieux d'un modèle à l'autre, et la légende. */}
            <div style={{ position: 'absolute', left: ECART + (n % 3) * (largeurCase + ECART), top: ENTETE + Math.floor(n / 3) * (hauteurCase + ECART), right: ECART, height: hauteurCase, background: '#ffffff', color: '#0f172a', borderRadius: 8, padding: '10px 12px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              <div style={{ fontWeight: 800, fontSize: 17, marginBottom: 2 }}>Les mêmes lieux, modèle par modèle ({unite})</div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: n === 5 ? 14 : 16, tableLayout: 'fixed' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #0b2a4a' }}>
                    <th style={{ width: n === 5 ? '38%' : '34%' }} />
                    {modeles.map((m) => (
                      <th key={m.id} style={{ fontSize: n === 5 ? 10 : 13, lineHeight: 1.1, padding: '2px 1px', verticalAlign: 'bottom' }}>
                        {m.libelle.split(' ')[0]}
                        {m.finCourte ? '*' : ''}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tableau.map(({ p }) => (
                    <tr key={p.code} style={{ borderBottom: '1px solid #cbd5e1' }}>
                      <td style={{ fontWeight: 700, fontSize: n === 5 ? 12.5 : undefined, padding: '4px 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.nom}</td>
                      {modeles.map((m) => {
                        const v = tables.get(m.id)?.get(p.code);
                        return (
                          <td key={m.id} style={{ textAlign: 'center', fontWeight: 800 }}>
                            {v == null ? '–' : texteInfo(theme, v)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {modeles.some((m) => m.finCourte) && <div style={{ marginTop: 4, fontSize: 11.5 }}>* période incomplète pour ce modèle</div>}
              <div style={{ marginTop: 'auto', display: 'flex', flexWrap: 'wrap', gap: '3px 9px', fontSize: 11.5 }}>
                {presents.map((p) => (
                  <span key={p.libelle} style={{ display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}>
                    <i style={{ width: 13, height: 11, background: p.fond, border: '1px solid #64748b' }} />
                    {p.libelle}
                  </span>
                ))}
              </div>
            </div>
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 6, textAlign: 'center', fontSize: 14, fontWeight: 700 }}>www.alertes-meteo.com</div>
          </div>
        </div>
      )}
    </div>
  );
}
