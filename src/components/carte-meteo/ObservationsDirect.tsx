'use client';

import { useEffect, useMemo, useState } from 'react';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { GROUPE_OBS, GROUPE_PLUIE_DIRECT, RUBRIQUES_OBS, THEMES_BILAN } from '@/lib/carte-meteo/cartes-info';
import { pointsCompletes } from '@/lib/carte-meteo/stations-bilan';
import CarteInfo, { type PoliceValeurs, type PointInfo } from './CarteInfo';
import CarteObsPictos from './CarteObsPictos';
import CarteObsTemperature from './CarteObsTemperature';
import CarteRadar from './CarteRadar';
import { SEUIL_RETARD_MIN, useBilans } from './useBilans';
import ChoixZone, { useZone } from './ChoixZone';
import ImportMeteoCiel, { useComplements } from './ImportMeteoCiel';

const THEMES_OBS = THEMES_BILAN.filter((t) => t.groupe === GROUPE_OBS);
/** Pluie en direct : relevés, cumuls moyens du mois et de l'année, records de 24 h du mois et absolus, battus ? */
const THEMES_PLUIE = THEMES_BILAN.filter((t) => t.groupe === GROUPE_PLUIE_DIRECT);
const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
/** Altitude maximale des stations du classement des températures (0 = toutes). */
const ALTITUDES_TABLEAU = [500, 1000, 1500, 2000, 0];
/** Couleur des boutons de chaque rubrique (bouton choisi : couleur du site). */
const COULEURS: Record<(typeof RUBRIQUES_OBS)[number], string> = {
  Température: 'bg-[#e67e22] text-white',
  'T°C minis / maxis': 'bg-[#e74c3c] text-white',
  Pluviométrie: 'bg-[#3b82f6] text-white',
  Vent: 'bg-[#0ea5a4] text-white',
  Autres: 'bg-[#6ee0d0] text-[#0b3b36]',
};
const ICONES_RUBRIQUES: Record<(typeof RUBRIQUES_OBS)[number], string> = {
  Température: '🌡️',
  'T°C minis / maxis': '❄️🔥',
  Pluviométrie: '🌧️',
  Vent: '💨',
  Autres: '🧭',
};
/** Icône d'un bouton de mesure, d'après la grandeur du classement (l'ordre compte : « raf » avant « rr », « dt » avant « t »). */
const ICONES_MESURES: [RegExp, string][] = [
  [/^raf/, '💨'],
  [/^rr/, '💧'],
  [/^tn/, '❄️'],
  [/^tx/, '🔥'],
  [/^dt/, '↕️'],
  [/^humidex/, '🥵'],
  [/^windchill/, '🥶'],
  [/^dp/, '📉'],
  [/^pmer/, '⏲️'],
  [/^u$/, '💦'],
  [/^insol/, '☀️'],
  [/^t$/, '🌡️'],
];
const icone = (classement: string) => ICONES_MESURES.find(([motif]) => motif.test(classement))?.[1] ?? '';

/**
 * Observations en direct (France) : une carte de toutes les stations Météo-France, avec ses boutons rangés par rubrique —
 * température et ressentis, maxi et mini sur 12 et 24 heures, pluie et rafales, pression, humidité et ensoleillement —
 * lue dans les bilans des cartes infos (/api/carte-meteo/bilans/). Plus bas, la pluie en direct : relevés, cumuls moyens et
 * records de pluie en 24 h de chaque station, et records battus ?
 */
export default function ObservationsDirect() {
  const { bilans, erreur, reessayer } = useBilans();
  // Âge des observations (minutes), recalculé chaque minute : une page restée ouverte passe en alerte rouge d'elle-même.
  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setMaintenant(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const retardMin = bilans?.majA ? Math.max(0, Math.round((maintenant - Date.parse(bilans.majA)) / 60_000)) : 0;
  /** Onglet « Pictos » du menu : la carte du temps relevé, à la place des cartes de valeurs. */
  const [pictos, setPictos] = useState(false);
  /** Onglet « Affiche » : l'affiche des températures observées (format 4:5 pour les réseaux sociaux). */
  const [affiche, setAffiche] = useState(false);
  /** Onglet « Radar » : la pluie du radar sur la France, une région ou un département (image et vidéo). */
  const [radar, setRadar] = useState(false);
  const [taille, setTaille] = useState(150);
  const [logoId, setLogoId] = useState('aucun');
  const [echelleTop, setEchelleTop] = useState(0);
  // Cartes de pluie : valeurs affichées à partir de ce cumul (mm) ; 0 = toutes.
  const [seuilMm, setSeuilMm] = useState(10);
  // Cartes de rafales : valeurs affichées à partir de cette vitesse (km/h) ; 0 = toutes.
  const [seuilRafales, setSeuilRafales] = useState(0);
  // Cartes des minimales : seulement les stations à 0° ou moins.
  const [geleesSeules, setGeleesSeules] = useState(false);
  // Nom de la ville sous chaque valeur, et flèche vers la station (décoché par défaut).
  const [reperes, setReperes] = useState(false);
  const [policeV, setPoliceV] = useState<PoliceValeurs>('condensee');
  const [tailleNoms, setTailleNoms] = useState(1.2);
  // Densité : part du nombre maximal de valeurs affichées ; valeurs en mer : autorisées ou ramenées sur la terre.
  const [densite, setDensite] = useState(1);
  const [valeursEnMer, setValeursEnMer] = useState(false);
  // Tableau des températures : sans les stations de montagne (Aiguille du Midi, La Meije…) qui écrasent le classement.
  const [altTableau, setAltTableau] = useState(500);
  const zone = useZone('zone-observations-en-direct');
  const [themeId, setThemeId] = useState(THEMES_OBS.find((t) => t.id === 'obs-rr48')?.id ?? THEMES_OBS[0]?.id ?? '');
  const [pluieId, setPluieId] = useState(THEMES_PLUIE[0]?.id ?? '');
  // Valeurs complémentaires Météo-Ciel (stations sans valeur dans les relevés Météo-France), importées une fois les relevés chargés.
  const { complements, etat: etatImport, importer } = useComplements(bilans);

  /** Points de chaque carte, complétés par Météo-Ciel ; les températures sont contrôlées par les stations voisines. */
  const pointsEtAjouts = useMemo(() => {
    const resultat: Record<string, PointInfo[]> = {};
    const nbAjoutes: Record<string, number> = {};
    let misesAJour = 0;
    if (!bilans) return { resultat, nbAjoutes, misesAJour };
    for (const t of [...THEMES_OBS, ...THEMES_PLUIE]) {
      const c = pointsCompletes(bilans, t, complements);
      resultat[t.id] = c.points;
      nbAjoutes[t.id] = c.ajoutees;
      misesAJour += c.misesAJour;
    }
    return { resultat, nbAjoutes, misesAJour };
  }, [bilans, complements]);
  const points = pointsEtAjouts.resultat;

  const theme = THEMES_OBS.find((t) => t.id === themeId) ?? THEMES_OBS[0];
  const pluie = THEMES_PLUIE.find((t) => t.id === pluieId) ?? THEMES_PLUIE[0];
  const carteMinimales = !!theme?.classement.startsWith('tn');
  const filtreGelees = carteMinimales && geleesSeules;
  const sousTitre = (id: string) => (bilans?.cartes[id]?.fenetre ?? '').replace(/\s*\(heure de Paris\)/, '').toUpperCase();

  return (
    <div>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 rounded-xl border border-border bg-surface p-4">
        {/* L'onglet Radar a son propre choix de zone. */}
        {!radar && <ChoixZone etat={zone} />}
        <label className="text-sm font-medium">
          <span className="mb-1 block">Grosseur de la police des valeurs</span>
          <select value={taille} onChange={(e) => setTaille(Number(e.target.value))} className={selectBarre} title="Petite : plus de stations sur la carte ; grande : plus lisible">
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
        <label className="text-sm font-medium">
          <span className="mb-1 block">Taille des noms de villes</span>
          <select value={tailleNoms} onChange={(e) => setTailleNoms(Number(e.target.value))} className={selectBarre}>
            <option value={0.8}>Très petits</option>
            <option value={1}>Petits</option>
            <option value={1.2}>Moyens</option>
            <option value={1.5}>Grands</option>
            <option value={1.8}>Très grands</option>
            <option value={2.2}>Énormes</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pb-1.5 text-sm font-medium">
          <input type="checkbox" checked={reperes} onChange={(e) => setReperes(e.target.checked)} />
          Flèches et noms des villes
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Densité des valeurs</span>
          <select value={densite} onChange={(e) => setDensite(Number(e.target.value))} className={selectBarre} title="Part des stations affichées : moins de valeurs = carte plus aérée">
            <option value={1}>Maximale (toutes)</option>
            <option value={0.7}>Élevée</option>
            <option value={0.45}>Moyenne</option>
            <option value={0.25}>Faible</option>
            <option value={0.12}>Très faible</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pb-1.5 text-sm font-medium">
          <input type="checkbox" checked={valeursEnMer} onChange={(e) => setValeursEnMer(e.target.checked)} />
          Autoriser les valeurs en mer
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Pluie : afficher à partir de</span>
          <select value={seuilMm} onChange={(e) => setSeuilMm(Number(e.target.value))} className={selectBarre} title="Cartes de pluie : seules les stations ayant relevé au moins ce cumul sont affichées">
            <option value={0}>Toutes les valeurs</option>
            {[1, 2, 5, 10, 20, 30, 50, 100].map((mm) => (
              <option key={mm} value={mm}>
                {mm} mm et plus
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Rafales : afficher à partir de</span>
          <select value={seuilRafales} onChange={(e) => setSeuilRafales(Number(e.target.value))} className={selectBarre} title="Cartes de rafales : seules les stations ayant relevé au moins cette vitesse sont affichées">
            <option value={0}>Toutes les valeurs</option>
            {[40, 50, 60, 70, 80, 90, 100, 120, 150].map((v) => (
              <option key={v} value={v}>
                {v} km/h et plus
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Tableau « Les plus fortes »</span>
          <select value={echelleTop} onChange={(e) => setEchelleTop(Number(e.target.value))} className={selectBarre}>
            <option value={0}>Aucun (masqué)</option>
            <option value={1}>Taille normale</option>
            <option value={2}>× 2</option>
            <option value={3}>× 3</option>
            <option value={4}>× 4</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Températures (carte et tableau) : stations jusqu&apos;à</span>
          <select value={altTableau} onChange={(e) => setAltTableau(Number(e.target.value))} className={selectBarre} title="Seules les stations situées jusqu'à cette altitude figurent sur la carte, dans le tableau et dans le texte. Une zone sans station aussi basse garde toutes les siennes.">
            {ALTITUDES_TABLEAU.map((a) => (
              <option key={a} value={a}>
                {a === 0 ? 'Toutes altitudes' : `${a.toLocaleString('fr-FR')} m d'altitude`}
              </option>
            ))}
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
        {bilans && (
          <ImportMeteoCiel
            complements={complements}
            etat={etatImport}
            importer={importer}
            ajoutees={Object.values(pointsEtAjouts.nbAjoutes).reduce((a, b) => a + b, 0)}
            misesAJour={pointsEtAjouts.misesAJour}
          />
        )}
        {bilans?.majA && (
          <>
            <p className={retardMin > SEUIL_RETARD_MIN ? 'text-sm font-bold text-danger' : 'text-sm text-muted'}>
              Observations Météo-France, mise à jour{' '}
              {new Date(bilans.majA).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })}.
            </p>
            {retardMin > SEUIL_RETARD_MIN && (
              <p role="alert" className="rounded-lg border-2 border-red-600 bg-red-600 px-4 py-3 text-base font-bold text-white">
                ⚠️ ALERTE : les observations datent de {retardMin >= 120 ? `${Math.floor(retardMin / 60)} h ${String(retardMin % 60).padStart(2, '0')}` : `${retardMin} min`} (plus de {SEUIL_RETARD_MIN} min). Les cartes ne sont plus à jour : ne les publiez pas avant le retour des relevés.
              </p>
            )}
          </>
        )}
      </div>

      {erreur && (
        <p role="alert" className="mt-4 flex items-center gap-3 rounded-lg border border-border bg-surface p-3 text-danger">
          {erreur}
          <button type="button" onClick={reessayer} className="rounded-lg border border-border px-3 py-1 text-sm text-text">
            Réessayer
          </button>
        </p>
      )}
      {!bilans && !erreur && <p className="mt-4 text-sm text-muted">Chargement des observations…</p>}

      {bilans && theme && (
        <div id="carte-observations" className="mx-auto mt-6 max-w-5xl">
          {/* Menu à deux niveaux : la rubrique (onglets), puis les mesures de cette rubrique. */}
          <div className="mb-4 rounded-xl border border-border bg-surface p-3">
            <div role="tablist" aria-label="Rubrique" className="grid grid-cols-2 gap-1.5 sm:grid-cols-8">
              {RUBRIQUES_OBS.map((rubrique) => {
                const active = !pictos && !affiche && !radar && theme.obs?.rubrique === rubrique;
                return (
                  <button
                    key={rubrique}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setPictos(false);
                      setAffiche(false);
                      setRadar(false);
                      setThemeId(THEMES_OBS.find((t) => t.obs?.rubrique === rubrique)?.id ?? themeId);
                    }}
                    className={`rounded-lg px-3 py-2.5 text-sm font-extrabold uppercase tracking-wide transition ${
                      active ? `${COULEURS[rubrique]} shadow` : 'bg-bg text-muted hover:text-text'
                    }`}
                  >
                    <span aria-hidden="true" className="mb-0.5 block text-2xl leading-none">{ICONES_RUBRIQUES[rubrique]}</span>
                    {rubrique}
                    <span className="ml-1.5 text-xs font-semibold opacity-70">{THEMES_OBS.filter((t) => t.obs?.rubrique === rubrique).length}</span>
                  </button>
                );
              })}
              <button
                type="button"
                role="tab"
                aria-selected={pictos}
                onClick={() => {
                  setPictos(true);
                  setAffiche(false);
                  setRadar(false);
                }}
                className={`rounded-lg px-3 py-2.5 text-sm font-extrabold uppercase tracking-wide transition ${pictos ? 'bg-[#38bdf8] text-[#06324a] shadow' : 'bg-bg text-muted hover:text-text'}`}
              >
                <span aria-hidden="true" className="mb-0.5 block text-2xl leading-none">🌤️</span>
                Pictos
                <span className="ml-1.5 text-xs font-semibold opacity-70">3</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={affiche}
                onClick={() => {
                  setAffiche(true);
                  setPictos(false);
                  setRadar(false);
                }}
                className={`rounded-lg px-3 py-2.5 text-sm font-extrabold uppercase tracking-wide transition ${affiche ? 'bg-[#fbbf24] text-[#3b2a00] shadow' : 'bg-bg text-muted hover:text-text'}`}
              >
                <span aria-hidden="true" className="mb-0.5 block text-2xl leading-none">📱</span>
                Affiche
                <span className="ml-1.5 text-xs font-semibold opacity-70">3</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={radar}
                onClick={() => {
                  setRadar(true);
                  setAffiche(false);
                  setPictos(false);
                }}
                className={`rounded-lg px-3 py-2.5 text-sm font-extrabold uppercase tracking-wide transition ${radar ? 'bg-[#34d399] text-[#053b2a] shadow' : 'bg-bg text-muted hover:text-text'}`}
              >
                <span aria-hidden="true" className="mb-0.5 block text-2xl leading-none">📡</span>
                Radar
                <span className="ml-1.5 text-xs font-semibold opacity-70">2</span>
              </button>
            </div>
            {!pictos && !affiche && !radar && (
              <div role="group" aria-label="Mesure" className="mt-3 flex flex-wrap justify-center gap-1.5">
                {THEMES_OBS.filter((t) => t.obs?.rubrique === theme.obs?.rubrique).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={theme.id === t.id}
                    onClick={() => setThemeId(t.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${
                      theme.id === t.id ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-bg hover:border-[#e00020]'
                    }`}
                  >
                    <span aria-hidden="true" className="mr-1">{icone(t.classement)}</span>
                    {t.court}
                  </button>
                ))}
              </div>
            )}
            {!pictos && !affiche && !radar && carteMinimales && (
              <label className="mx-auto mt-3 flex w-fit cursor-pointer items-center gap-2 rounded-full border-2 border-[#3b82f6] px-4 py-2 text-sm font-bold">
                <input type="checkbox" checked={geleesSeules} onChange={(e) => setGeleesSeules(e.target.checked)} />
                🧊 Gelées seulement (0° ou moins)
              </label>
            )}
          </div>
          {radar ? (
            <CarteRadar logoId={logoId} nomFichier="radar-pluie" />
          ) : affiche ? (
            <CarteObsTemperature logoId={logoId} nomFichier="affiche-temperatures" />
          ) : pictos ? (
            <CarteObsPictos zone={zone.zone} logoId={logoId} nomFichier={`observations-pictos-${zone.nomFichier}`} />
          ) : (
            <CarteInfo
              key={theme.id}
              theme={theme}
              listeReleves
              valeurMin={theme.unite === 'mm' ? seuilMm : theme.unite === 'km/h' ? seuilRafales : undefined}
              surAfficherTout={() => (theme.unite === 'mm' ? setSeuilMm(0) : setSeuilRafales(0))}
              reperes={reperes}
              policeValeurs={policeV}
              tailleNoms={tailleNoms}
              zone={zone.zone}
              carre
              points={points[theme.id] ?? []}
              valeurMax={filtreGelees ? 0 : undefined}
              plafondSurCarte
              sansDoublons={theme.unite === '°' && !theme.signe}
              sousTitre={filtreGelees ? `${sousTitre(theme.id)} · GELÉES (0° OU MOINS)` : sousTitre(theme.id)}
              logoId={logoId}
              prefixeFichier={`observations-en-direct-${zone.nomFichier}`}
              contexte="Observations des stations Météo-France"
              altitudeMaxTableau={theme.unite === '°' ? altTableau : undefined}
              echelleTop={echelleTop || 1}
              sansTableau={echelleTop === 0}
              topRouge
              titreDroite={echelleTop !== 0}
              echelleValeurs={taille / 100}
              partValeurs={densite}
              valeursEnMer={valeursEnMer}
            />
          )}
        </div>
      )}

      {bilans && pluie && (
        <section id="carte-pluie" className="mx-auto mt-12 max-w-5xl scroll-mt-4">
          <h2 className="mb-3 text-2xl font-extrabold">Pluie en direct (relevés et records)</h2>
          <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
            {THEMES_PLUIE.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={pluie.id === t.id}
                onClick={() => setPluieId(t.id)}
                className={`rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-wide shadow-sm ${
                  pluie.id === t.id
                    ? 'bg-primary text-white'
                    : t.pluie?.vue.startsWith('record') || t.pluie?.vue.startsWith('ecart')
                      ? 'bg-[#e74c3c] text-white hover:opacity-90'
                      : 'bg-[#6ee0d0] text-[#0b3b36] hover:opacity-90'
                }`}
              >
                <span aria-hidden="true" className="mr-1">{t.pluie?.vue === 'releve' ? '🌧️' : t.pluie?.vue.startsWith('normale') ? '📊' : t.pluie?.vue.startsWith('record') ? '🏆' : '🚨'}</span>
                {t.court}
              </button>
            ))}
          </div>
          <CarteInfo
            key={pluie.id}
            theme={pluie}
            listeReleves={pluie.pluie?.vue === 'releve'}
            valeurMin={pluie.unite === 'mm' ? seuilMm : undefined}
            surAfficherTout={() => setSeuilMm(0)}
            reperes={reperes}
            policeValeurs={policeV}
            tailleNoms={tailleNoms}
            zone={zone.zone}
            carre
            points={points[pluie.id] ?? []}
            sousTitre={sousTitre(pluie.id)}
            logoId={logoId}
            prefixeFichier={`pluie-en-direct-${zone.nomFichier}`}
            contexte="Pluie relevée par les stations Météo-France, normales 1991-2020 et records de chaque station (fiches climatologiques Météo-France)"
            echelleValeurs={taille / 100}
            partValeurs={densite}
            valeursEnMer={valeursEnMer}
            echelleTop={echelleTop || 1}
            sansTableau={echelleTop === 0}
            topRouge
            titreDroite={echelleTop !== 0}
          />
        </section>
      )}
    </div>
  );
}
