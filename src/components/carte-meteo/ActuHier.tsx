'use client';

import { useMemo, useState } from 'react';
import { THEMES_BILAN } from '@/lib/carte-meteo/cartes-info';
import { pointsCompletes } from '@/lib/carte-meteo/stations-bilan';
import CarteInfo, { type PoliceValeurs } from './CarteInfo';
import ChoixZone, { useZone } from './ChoixZone';
import { useBilans } from './useBilans';

const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
/** Cartes de la veille (rubrique « Hier » des observations en direct). */
const THEMES_HIER = THEMES_BILAN.filter((t) => t.obs?.rubrique === 'Hier');
const ICONES: Record<string, string> = { 'obs-tx-hier': '🔥', 'obs-tn-hier': '❄️', 'obs-rr-hier': '💧', 'obs-raf-hier': '💨', 'obs-insol-hier': '☀️' };

/**
 * Actu, onglet « Hier » : les journées closes de la veille relevées par les stations Météo-France (maximales, minimales de la nuit,
 * pluie, rafales et ensoleillement), exportables comme les autres cartes. Mêmes données que la rubrique « Hier » des observations en direct.
 */
export default function ActuHier({ logoId }: { logoId: string }) {
  const { bilans, erreur, reessayer } = useBilans();
  const zone = useZone('zone-actu-hier');
  const [themeId, setThemeId] = useState(THEMES_HIER[0]?.id ?? '');
  const [taille, setTaille] = useState(150);
  const [policeV, setPoliceV] = useState<PoliceValeurs>('condensee');
  // Pluie et rafales d'hier : toutes les valeurs par défaut (une journée calme n'atteint pas les seuils de la page des observations).
  const [seuilMm, setSeuilMm] = useState(0);
  const [seuilRafales, setSeuilRafales] = useState(0);
  const [echelleTop, setEchelleTop] = useState(1);
  const [altTableau, setAltTableau] = useState(500);

  const points = useMemo(() => {
    const r: Record<string, ReturnType<typeof pointsCompletes>['points']> = {};
    if (bilans) for (const t of THEMES_HIER) r[t.id] = pointsCompletes(bilans, t, null).points;
    return r;
  }, [bilans]);
  const theme = THEMES_HIER.find((t) => t.id === themeId) ?? THEMES_HIER[0];
  const sousTitre = (id: string) => (bilans?.cartes[id]?.fenetre ?? '').replace(/\s*\(heure de Paris\)/, '').toUpperCase();
  const bouton = (actif: boolean) => `rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${actif ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-bg hover:border-[#e00020]'}`;

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border border-border bg-surface p-3">
        <ChoixZone etat={zone} />
        <label className="text-sm font-medium">
          <span className="mb-1 block">Grosseur des valeurs</span>
          <select value={taille} onChange={(e) => setTaille(Number(e.target.value))} className={selectBarre}>
            {[60, 80, 100, 125, 150, 190, 240, 300].map((n) => (
              <option key={n} value={n}>
                {n === 100 ? '100 % (normale)' : `${n} %`}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Police des valeurs</span>
          <select value={policeV} onChange={(e) => setPoliceV(e.target.value as PoliceValeurs)} className={selectBarre}>
            <option value="impact">Impact (très gras)</option>
            <option value="condensee">Condensée grasse</option>
            <option value="normale">Normale</option>
          </select>
        </label>
        {theme?.unite === 'mm' && (
          <label className="text-sm font-medium">
            <span className="mb-1 block">Pluie : afficher à partir de</span>
            <select value={seuilMm} onChange={(e) => setSeuilMm(Number(e.target.value))} className={selectBarre}>
              <option value={0}>Toutes les valeurs</option>
              {[1, 2, 5, 10, 20, 30, 50, 100].map((mm) => (
                <option key={mm} value={mm}>
                  {mm} mm et plus
                </option>
              ))}
            </select>
          </label>
        )}
        {theme?.unite === 'km/h' && (
          <label className="text-sm font-medium">
            <span className="mb-1 block">Rafales : afficher à partir de</span>
            <select value={seuilRafales} onChange={(e) => setSeuilRafales(Number(e.target.value))} className={selectBarre}>
              <option value={0}>Toutes les valeurs</option>
              {[40, 50, 60, 70, 80, 90, 100, 120, 150].map((v) => (
                <option key={v} value={v}>
                  {v} km/h et plus
                </option>
              ))}
            </select>
          </label>
        )}
        {theme?.unite === '°' && (
          <label className="text-sm font-medium">
            <span className="mb-1 block">Stations jusqu&apos;à</span>
            <select value={altTableau} onChange={(e) => setAltTableau(Number(e.target.value))} className={selectBarre}>
              {[500, 1000, 1500, 2000, 0].map((a) => (
                <option key={a} value={a}>
                  {a === 0 ? 'Toutes altitudes' : `${a.toLocaleString('fr-FR')} m d'altitude`}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-sm font-medium">
          <span className="mb-1 block">Tableau « Les plus fortes »</span>
          <select value={echelleTop} onChange={(e) => setEchelleTop(Number(e.target.value))} className={selectBarre}>
            <option value={0}>Aucun (masqué)</option>
            <option value={1}>Taille normale</option>
            <option value={2}>× 2</option>
            <option value={3}>× 3</option>
          </select>
        </label>
      </div>
      <div className="mb-3 flex flex-wrap justify-center gap-1.5" role="group" aria-label="Carte d'hier">
        {THEMES_HIER.map((t) => (
          <button key={t.id} type="button" aria-pressed={theme?.id === t.id} onClick={() => setThemeId(t.id)} className={bouton(theme?.id === t.id)}>
            <span aria-hidden="true" className="mr-1">{ICONES[t.id] ?? ''}</span>
            {t.court}
          </button>
        ))}
      </div>
      {erreur && (
        <p role="alert" className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3 text-danger">
          {erreur}
          <button type="button" onClick={reessayer} className="rounded-lg border border-border px-3 py-1 text-sm text-text">
            Réessayer
          </button>
        </p>
      )}
      {!bilans && !erreur && <p className="text-sm text-muted">Chargement des relevés d’hier…</p>}
      {bilans && theme && (
        <CarteInfo
          key={theme.id}
          theme={theme}
          listeReleves
          valeurMin={theme.unite === 'mm' ? seuilMm : theme.unite === 'km/h' ? seuilRafales : undefined}
          surAfficherTout={() => (theme.unite === 'mm' ? setSeuilMm(0) : setSeuilRafales(0))}
          policeValeurs={policeV}
          zone={zone.zone}
          carre
          points={points[theme.id] ?? []}
          plafondSurCarte
          sansDoublons={theme.unite === '°'}
          sousTitre={sousTitre(theme.id)}
          logoId={logoId}
          prefixeFichier={`actu-hier-${zone.nomFichier}`}
          contexte="Observations des stations Météo-France, journée de la veille"
          altitudeMaxTableau={theme.unite === '°' ? altTableau : undefined}
          echelleTop={echelleTop || 1}
          sansTableau={echelleTop === 0}
          topRouge
          titreDroite={echelleTop !== 0}
          echelleValeurs={taille / 100}
        />
      )}
    </div>
  );
}
