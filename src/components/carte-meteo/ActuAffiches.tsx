'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type ComponentProps } from 'react';
import { useLogoCommun } from '@/components/studio/modeles-client';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import type { GrandeurVeille, ModeTemperature } from '@/lib/carte-meteo/obs-temperature';
import type { TypeBilan } from '@/lib/carte-meteo/bilans-temperature';
import CarteObsTemperature from './CarteObsTemperature';
import QualiteAir from '@/components/pollution/QualiteAir';
import VideoMontagne from './VideoMontagne';
import type { GrandeurVideo } from '@/lib/carte-meteo/video-neige';
import CarteRadar from './CarteRadar';
import BilanDepartementFiche from './BilanDepartementFiche';
import FicheClimatVille from './FicheClimatVille';
import ManquePluieVille from './ManquePluieVille';
import ChoixZone, { useZone } from './ChoixZone';
import DeuxJours, { type DebutDeuxJours } from './DeuxJours';
import NuitsVille from './NuitsVille';
import Palmares from './Palmares';
import BullesAnnees from './BullesAnnees';
import HistoireStation from './HistoireStation';
import ChauffageVille from './ChauffageVille';
import EnergieSolaire from './EnergieSolaire';
import EvolutionSaisonsFiche from './EvolutionSaisonsFiche';
import NeigeFrance from '@/components/neige-france/NeigeFrance';
import NoelBlanc from '@/components/neige-france/NoelBlanc';
import TemperatureMondiale from '@/components/temperature-mondiale/TemperatureMondiale';
import TemperaturesCommune from '@/components/temperatures/TemperaturesCommune';
import VaguesTemperature from '@/components/vagues/VaguesTemperature';
import CarteCoefficients from '@/components/marees/CarteCoefficients';
import MeteoSemaine from './MeteoSemaine';

const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';

type Visuel =
  | { id: string; type: 'jour'; mode: ModeTemperature }
  | { id: string; type: 'jour-obs'; grandeur: 'pluie' | 'rafales'; animation?: boolean }
  | { id: string; type: 'hier'; carte: 'tx' | 'tn' | GrandeurVeille }
  | { id: string; type: 'bilan'; bilan: TypeBilan; mode: 'maxi' | 'mini' }
  | { id: string; type: 'pluie-totale' }
  | { id: string; type: 'pluie-normale' }
  | { id: string; type: 'sols' }
  | { id: string; type: 'jamais-vu' }
  | { id: string; type: 'bilan-passe' }
  | { id: string; type: 'fiche-climat' }
  | { id: string; type: 'pluie-manque' }
  | { id: string; type: 'nuits-ville' }
  | { id: string; type: 'bulles-annees' }
  | { id: string; type: 'histoire-station' }
  | { id: string; type: 'chauffage' }
  | { id: string; type: 'energie-solaire' }
  | { id: string; type: 'solaire-france' }
  | { id: string; type: 'evolution-saisons' }
  | { id: string; type: 'bilan-departement' }
  | { id: string; type: 'eau' }
  | { id: string; type: 'nappes' }
  | { id: string; type: 'jour-passe' }
  | { id: string; type: 'croise'; croise: 'temps' | 'sols' }
  | { id: string; type: 'jours-gel' }
  | { id: string; type: 'jours-chaud' }
  | { id: string; type: 'froid' }
  | { id: string; type: 'ecart' }
  | { id: string; type: 'variation' }
  | { id: string; type: 'sans-gel' }
  | { id: string; type: 'sans-pluie' }
  | { id: string; type: 'verglas' }
  | { id: string; type: 'soleil-week-end' }
  | { id: string; type: 'palmares' }
  | { id: string; type: 'deux-jours'; debut: DebutDeuxJours }
  | { id: string; type: 'radar' }
  | { id: string; type: 'semaine' }
  | { id: string; type: 'marees' }
  | { id: string; type: 'air' }
  | { id: string; type: 'neige-france' }
  | { id: string; type: 'noel-blanc' }
  | { id: string; type: 'vagues' }
  | { id: string; type: 'temperatures' }
  | { id: string; type: 'precipitations' }
  | { id: string; type: 'temperature-mondiale' }
  // dejaTombe : la vidéo ne montre que ce qui est déjà tombé (radar, pluviomètres, AROME, stations), sans le choix « Prévu ».
  | { id: string; type: 'video'; grandeur: GrandeurVideo; dejaTombe?: boolean };
type Ligne = { titre: string; icone: string; couleur: string; visuels: (Visuel & { icone: string; libelle: string })[] };

/**
 * Toutes les affiches, rangées par moment puis par thème : un menu déroulant par ligne. Le nom de chaque affiche se lit seul, menu refermé
 * (« Maxi du jour », « Pluie d’hier »), et chaque identifiant est unique : c'est lui que porte l'adresse (?carte=…).
 */
const LIGNES: Ligne[] = [
  {
    titre: 'Aujourd’hui',
    icone: '📍',
    couleur: '#f59e0b',
    visuels: [
      { id: 'tableau-j-1-j0', type: 'deux-jours', debut: -1, icone: '📋', libelle: 'Tableau J-1 et J0 : écart' },
      { id: 'direct', type: 'jour', mode: 'direct', icone: '🌡️', libelle: 'Température en direct' },
      { id: 'maxi', type: 'jour', mode: 'maxi', icone: '🔥', libelle: 'Maxi du jour' },
      { id: 'mini', type: 'jour', mode: 'mini', icone: '❄️', libelle: 'Mini du jour' },
      { id: 'variation', type: 'variation', icone: '↕️', libelle: 'Variation en 24, 48, 72 h' },
      { id: 'pluie-jour', type: 'jour-obs', grandeur: 'pluie', icone: '💧', libelle: 'Pluie depuis minuit' },
      { id: 'rafales-jour', type: 'jour-obs', grandeur: 'rafales', icone: '💨', libelle: 'Rafales depuis minuit' },
    ],
  },
  {
    titre: 'Hier',
    icone: '⏪',
    couleur: '#64748b',
    visuels: [
      { id: 'tableau-j-2-j-1', type: 'deux-jours', debut: -2, icone: '📋', libelle: 'Tableau J-2 et J-1 : écart' },
      { id: 'tx', type: 'hier', carte: 'tx', icone: '🔥', libelle: 'Maxi d’hier' },
      { id: 'tn', type: 'hier', carte: 'tn', icone: '❄️', libelle: 'Mini d’hier' },
      { id: 'pluie', type: 'hier', carte: 'pluie', icone: '💧', libelle: 'Pluie d’hier' },
      { id: 'rafales', type: 'hier', carte: 'rafales', icone: '💨', libelle: 'Rafales d’hier' },
      { id: 'soleil', type: 'hier', carte: 'soleil', icone: '☀️', libelle: 'Soleil d’hier' },
    ],
  },
  {
    titre: 'Pluie et sols',
    icone: '🌧️',
    couleur: '#1d4ed8',
    visuels: [
      { id: 'pluie-totale', type: 'pluie-totale', icone: '🌧️', libelle: 'Pluie totale sur une période' },
      { id: 'pluie-normale', type: 'pluie-normale', icone: '⚖️', libelle: 'Pluie par rapport à la normale' },
      { id: 'sols', type: 'sols', icone: '🌱', libelle: 'Sécheresse des sols' },
    ],
  },
  {
    titre: 'Mois',
    icone: '🗓️',
    couleur: '#b45309',
    visuels: [
      { id: 'maxi-mois', type: 'bilan', bilan: 'mois', mode: 'maxi', icone: '🔥', libelle: 'Maxi du mois' },
      { id: 'mini-mois', type: 'bilan', bilan: 'mois', mode: 'mini', icone: '❄️', libelle: 'Mini du mois' },
    ],
  },
  {
    titre: 'Climatologie',
    icone: '📚',
    couleur: '#7c3aed',
    visuels: [
      { id: 'palmares', type: 'palmares', icone: '🏆', libelle: 'Palmarès des températures d’un mois' },
      { id: 'jour-passe', type: 'jour-passe', icone: '🕰️', libelle: 'Carte d’un jour passé' },
      { id: 'bilan-passe', type: 'bilan-passe', icone: '📅', libelle: 'Bilan d’un mois ou d’une année depuis 1959' },
      { id: 'bilan-departement', type: 'bilan-departement', icone: '📋', libelle: 'Bilan d’un département depuis 1959' },
      { id: 'evolution-saisons', type: 'evolution-saisons', icone: '🍂', libelle: 'Évolution du climat par saison' },
      { id: 'solaire-france', type: 'solaire-france', icone: '🌞', libelle: 'Énergie solaire en France et records' },
      { id: 'energie-solaire', type: 'energie-solaire', icone: '🔆', libelle: 'Énergie solaire reçue dans une ville' },
      { id: 'chauffage', type: 'chauffage', icone: '🔥', libelle: 'Chauffage et climatisation d’une ville' },
      { id: 'histoire-station', type: 'histoire-station', icone: '📜', libelle: 'Histoire d’une station météo' },
      { id: 'bulles-annees', type: 'bulles-annees', icone: '🫧', libelle: 'Une bulle par année : température et pluie' },
      { id: 'nuits-ville', type: 'nuits-ville', icone: '🌙', libelle: 'Nuits tropicales d’une ville' },
      { id: 'pluie-manque', type: 'pluie-manque', icone: '📉', libelle: 'Manque de pluie : la courbe d’une ville' },
      { id: 'fiche-climat', type: 'fiche-climat', icone: '🏙️', libelle: 'Fiche climat d’une ville' },
      { id: 'jours-gel', type: 'jours-gel', icone: '🥶', libelle: 'Jours de gel et normale' },
      { id: 'jours-chaud', type: 'jours-chaud', icone: '🥵', libelle: 'Jours de chaleur (30°C ou plus)' },
      { id: 'froid', type: 'froid', icone: '🍑', libelle: 'Heures de froid des vergers' },
      { id: 'eau', type: 'eau', icone: '💧', libelle: 'Pluie moins évaporation' },
      { id: 'nappes', type: 'nappes', icone: '⛲', libelle: 'Niveau des nappes' },
      { id: 'croise-temps', type: 'croise', croise: 'temps', icone: '🔀', libelle: 'Température et pluie croisées' },
      { id: 'croise-sols', type: 'croise', croise: 'sols', icone: '🌊', libelle: 'Sols et pluie à venir' },
      { id: 'jamais-vu', type: 'jamais-vu', icone: '🏆', libelle: 'Du jamais vu depuis…' },
      { id: 'sans-pluie', type: 'sans-pluie', icone: '☂️', libelle: 'Depuis combien de jours il n’a pas plu' },
      { id: 'sans-gel', type: 'sans-gel', icone: '🧊', libelle: 'Depuis quand il n’a pas gelé' },
      { id: 'ecart', type: 'ecart', icone: '📊', libelle: 'Écart à la normale' },
      { id: 'record-maxi-mois', type: 'bilan', bilan: 'record-mois', mode: 'maxi', icone: '🔥', libelle: 'Maxi record du mois' },
      { id: 'record-mini-mois', type: 'bilan', bilan: 'record-mois', mode: 'mini', icone: '❄️', libelle: 'Mini record du mois' },
      { id: 'record-maxi-jour', type: 'bilan', bilan: 'record-jour', mode: 'maxi', icone: '🔥', libelle: 'Maxi record du jour' },
      { id: 'record-mini-jour', type: 'bilan', bilan: 'record-jour', mode: 'mini', icone: '❄️', libelle: 'Mini record du jour' },
    ],
  },
  {
    titre: 'Prévisions',
    icone: '🔮',
    couleur: '#6366f1',
    visuels: [
      { id: 'semaine', type: 'semaine', icone: '📆', libelle: 'Météo à plusieurs jours' },
      { id: 'tableau-j0-j1', type: 'deux-jours', debut: 0, icone: '📋', libelle: 'Tableau J0 et J+1 : écart' },
      { id: 'verglas', type: 'verglas', icone: '🧊', libelle: 'Verglas : les heures à risque' },
      { id: 'soleil-week-end', type: 'soleil-week-end', icone: '☀️', libelle: 'Soleil du week-end' },
    ],
  },
  {
    titre: 'Mer',
    icone: '🌊',
    couleur: '#0369a1',
    visuels: [{ id: 'marees', type: 'marees', icone: '🌊', libelle: 'Coefficients de marée' }],
  },
  {
    titre: 'Radar',
    icone: '📡',
    couleur: '#10b981',
    visuels: [{ id: 'radar', type: 'radar', icone: '📡', libelle: 'Pluie en direct' }],
  },
  {
    titre: 'Air',
    icone: '🍃',
    couleur: '#0ea5e9',
    visuels: [{ id: 'air', type: 'air', icone: '🍃', libelle: 'Qualité de l’air' }],
  },
  {
    titre: 'Vidéo / Carte fixe',
    icone: '🎬',
    couleur: '#ec4899',
    // France, Pyrénées, Alpes, Pyrénées-Orientales (seules ou avec l'Aude et l'Ariège), pourtour méditerranéen : la zone se choisit sous le menu.
    visuels: [
      { id: 'pluies-tombees', type: 'video', grandeur: 'pluie-obs', icone: '☔', libelle: 'Pluies tombées (hier…)' },
      { id: 'rafales-heures', type: 'jour-obs', grandeur: 'rafales', animation: true, icone: '🎬', libelle: 'Rafales relevées heure par heure' },
      { id: 'neige-tombee', type: 'video', grandeur: 'neige', dejaTombe: true, icone: '❄️', libelle: 'Neige tombée (hier…)' },
      { id: 'neige', type: 'video', grandeur: 'neige', icone: '❄️', libelle: 'Chutes de neige' },
      { id: 'pluie-neige', type: 'video', grandeur: 'pluie-neige', icone: '🌨️', libelle: 'Pluie / neige' },
      { id: 'precipitations', type: 'video', grandeur: 'total', icone: '💧', libelle: 'Total précipitations (mm)' },
      { id: 'orages', type: 'video', grandeur: 'orages', icone: '⛈️', libelle: 'Précipitations et orages' },
      { id: 'vague-froid', type: 'video', grandeur: 'froid', icone: '🥶', libelle: 'Vague de froid' },
      { id: 'rafales-video', type: 'video', grandeur: 'rafales', icone: '💨', libelle: 'Rafales (km/h)' },
    ],
  },
  {
    titre: 'Climat',
    icone: '🌍',
    couleur: '#2563eb',
    visuels: [
      { id: 'neige-france', type: 'neige-france', icone: '🏔️', libelle: 'La neige en France depuis 1958' },
      { id: 'noel-blanc', type: 'noel-blanc', icone: '🎄', libelle: 'Neige à Noël depuis 1958' },
      { id: 'vagues', type: 'vagues', icone: '🌡️', libelle: 'Vagues de chaleur et de froid depuis 1958' },
      { id: 'temperatures', type: 'temperatures', icone: '❄️', libelle: 'Gelées, nuits tropicales et canicules depuis 1959' },
      { id: 'pluies-secheresses', type: 'precipitations', icone: '🌧️', libelle: 'Pluies et sécheresses depuis 1959' },
      { id: 'temperature-mondiale', type: 'temperature-mondiale', icone: '🌍', libelle: 'Température mondiale depuis 1850' },
    ],
  },
];
const TOUS = LIGNES.flatMap((l) => l.visuels.map((v) => ({ ...v, ligne: l.titre })));

/** Affiches en tableau : la zone se choisit au-dessus. */
function AvecZone({ type, debut, logoId }: { type: 'palmares' | 'deux-jours'; debut?: DebutDeuxJours; logoId: string }) {
  const zone = useZone(`actu-${type}-zone`);
  return (
    <div className="grid gap-4">
      <ChoixZone etat={zone} />
      {type === 'palmares' ? <Palmares zone={zone} logoId={logoId} /> : <DeuxJours zone={zone} logoId={logoId} debutInitial={debut} />}
    </div>
  );
}

/** « /outils/actu/?carte=tableau-j-2-j-1 » ouvre directement cette affiche (menu du haut). */
function CarteDemandee({ choix, ouvrir }: { choix: string; ouvrir: (id: string) => void }) {
  const demandee = useSearchParams().get('carte');
  useEffect(() => {
    if (!demandee || demandee === choix) return;
    ouvrir(demandee);
    // Venu du menu : l'affiche est sous les menus déroulants.
    const attente = setTimeout(() => document.getElementById('affiche-choisie')?.scrollIntoView({ behavior: 'smooth' }), 300);
    return () => clearTimeout(attente);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demandee]);
  return null;
}

/**
 * Actu : les visuels prêts à publier sur les réseaux, tous dans un seul menu rangé par moment :
 * aujourd'hui (température en direct, maxi et mini du jour, pluie et rafales depuis minuit), hier (maxi, mini, pluie, rafales, soleil), la qualité de l'air, le radar de la pluie
 * (image fixe, vidéo MP4 et GIF animé), pour la France, une région ou un département, en 4:5, 16:9, 9:16 et presse imprimée.
 */
export default function ActuAffiches({ marees }: { marees: ComponentProps<typeof CarteCoefficients> }) {
  const [choix, setChoix] = useState('direct');
  const [logoId, setLogoId] = useLogoCommun();
  const visuel = TOUS.find((v) => v.id === choix) ?? TOUS[0];

  return (
    <div id="carte-observations" className="mx-auto max-w-5xl">
      <Suspense fallback={null}><CarteDemandee choix={choix} ouvrir={setChoix} /></Suspense>
      <div className="mb-4 rounded-xl border border-border bg-surface p-3">
        {/* Un menu déroulant par moment ou par thème, comme dans le Studio : le menu de l'affiche ouverte la garde écrite et ressort en couleur. */}
        <div role="group" aria-label="Affiche" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {LIGNES.map((l) => {
            const choisie = l.visuels.some((v) => v.id === visuel.id) ? visuel.id : '';
            return (
              <label key={l.titre} className="block">
                <span className="sr-only">{l.titre}</span>
                <select
                  value={choisie}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setChoix(e.target.value);
                    window.history.replaceState(null, '', `?carte=${e.target.value}`);
                  }}
                  className={`w-full rounded-lg border-2 px-3 py-2 text-sm font-semibold ${choisie ? '' : 'border-border bg-bg'}`}
                  style={choisie ? { borderColor: l.couleur, background: `color-mix(in srgb, ${l.couleur} 12%, transparent)` } : undefined}
                >
                  <option value="">{l.icone} {l.titre} ({l.visuels.length})</option>
                  {l.visuels.map((v) => (
                    <option key={v.id} value={v.id}>{v.icone} {v.libelle}</option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
        {/* La carte des marées a son propre choix de logo. */}
        {visuel.type !== 'marees' && (
        <label className="mt-3 flex w-fit items-center gap-2 text-sm font-medium">
          Logo
          <select value={logoId} onChange={(e) => setLogoId(e.target.value)} className={selectBarre}>
            {LOGOS_PRESETS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nom}
              </option>
            ))}
          </select>
        </label>
        )}
      </div>
      <div id="affiche-choisie" className="scroll-mt-28" />
      {visuel.type === 'air' ? (
        <>
          <p className="mb-3 max-w-3xl text-sm text-muted">
            Indice ATMO officiel de chaque commune, publié vers 11 h par les observatoires régionaux de la qualité de l&apos;air (AASQA) via Atmo
            France, pour hier, aujourd&apos;hui et demain ; ou prévision sur 4 jours d&apos;après Copernicus (CAMS, ensemble des modèles européens), plus
            la veille, classée avec les mêmes seuils, de « Bon » à « Extrêmement mauvais ».
          </p>
          <QualiteAir />
        </>
      ) : visuel.type === 'neige-france' ? (
        <NeigeFrance />
      ) : visuel.type === 'noel-blanc' ? (
        <NoelBlanc />
      ) : visuel.type === 'vagues' ? (
        <VaguesTemperature />
      ) : visuel.type === 'temperatures' ? (
        <TemperaturesCommune />
      ) : visuel.type === 'precipitations' ? (
        <TemperaturesCommune key="precipitations" outil="precipitations" />
      ) : visuel.type === 'temperature-mondiale' ? (
        <TemperatureMondiale />
      ) : visuel.type === 'video' ? (
        <VideoMontagne
          key={visuel.grandeur === 'pluie-obs' ? 'releves' : visuel.dejaTombe ? 'tombees' : 'previsions'}
          logoId={logoId}
          grandeur={visuel.grandeur}
          dejaTombe={visuel.dejaTombe}
        />
      ) : visuel.type === 'palmares' || visuel.type === 'deux-jours' ? (
        <AvecZone key={visuel.id} type={visuel.type} debut={visuel.type === 'deux-jours' ? visuel.debut : undefined} logoId={logoId} />
      ) : visuel.type === 'semaine' ? (
        <MeteoSemaine logoId={logoId} />
      ) : visuel.type === 'marees' ? (
        <CarteCoefficients {...marees} />
      ) : visuel.type === 'radar' ? (
        <CarteRadar logoId={logoId} nomFichier="radar-pluie" />
      ) : visuel.type === 'pluie-totale' ? (
        <CarteObsTemperature key={visuel.id} pluieTotale logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'pluie-normale' ? (
        <CarteObsTemperature key={visuel.id} pluieNormale logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'sols' ? (
        <CarteObsTemperature key={visuel.id} sols logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'bilan-passe' ? (
        <CarteObsTemperature key={visuel.id} jamais="moy" bilanPasse periodeJamais="mois-entier" logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'evolution-saisons' ? (
        <EvolutionSaisonsFiche key={visuel.id} logoId={logoId} />
      ) : visuel.type === 'energie-solaire' ? (
        <EnergieSolaire key={visuel.id} logoId={logoId} />
      ) : visuel.type === 'chauffage' ? (
        <ChauffageVille key={visuel.id} logoId={logoId} />
      ) : visuel.type === 'histoire-station' ? (
        <HistoireStation key={visuel.id} logoId={logoId} />
      ) : visuel.type === 'bulles-annees' ? (
        <BullesAnnees key={visuel.id} logoId={logoId} />
      ) : visuel.type === 'nuits-ville' ? (
        <NuitsVille key={visuel.id} logoId={logoId} />
      ) : visuel.type === 'pluie-manque' ? (
        <ManquePluieVille key={visuel.id} logoId={logoId} />
      ) : visuel.type === 'fiche-climat' ? (
        <FicheClimatVille logoId={logoId} />
      ) : visuel.type === 'bilan-departement' ? (
        <BilanDepartementFiche logoId={logoId} />
      ) : visuel.type === 'jours-gel' ? (
        <CarteObsTemperature key={visuel.id} jamais="gel" periodeJamais="saison-gel" logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'froid' ? (
        <CarteObsTemperature key={visuel.id} froid logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'jours-chaud' ? (
        <CarteObsTemperature key={visuel.id} jamais="chaud" periodeJamais="annee-chaud" logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'eau' ? (
        <CarteObsTemperature key={visuel.id} jamais="eau" periodeJamais="annee-auto" logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'croise' ? (
        <CarteObsTemperature key={visuel.id} croise={visuel.croise} logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'jour-passe' ? (
        <CarteObsTemperature key={visuel.id} jourPasse logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'solaire-france' ? (
        <CarteObsTemperature key={visuel.id} solaire logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'nappes' ? (
        <CarteObsTemperature key={visuel.id} nappes logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'jamais-vu' ? (
        <CarteObsTemperature key={visuel.id} jamais="pluie" logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'soleil-week-end' ? (
        <CarteObsTemperature key={visuel.id} soleilPrevu logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'verglas' ? (
        <CarteObsTemperature key={visuel.id} verglas logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'sans-pluie' ? (
        <CarteObsTemperature key={visuel.id} sansPluie logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'sans-gel' ? (
        <CarteObsTemperature key={visuel.id} sansGel logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'variation' ? (
        <CarteObsTemperature key={visuel.id} variation logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'ecart' ? (
        <CarteObsTemperature key={visuel.id} ecart="hier" logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'bilan' ? (
        <CarteObsTemperature key={visuel.id} bilan={{ type: visuel.bilan, mode: visuel.mode }} logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'jour-obs' ? (
        <CarteObsTemperature key={visuel.id} grandeurDuJour={visuel.grandeur} animation={visuel.animation} logoId={logoId} nomFichier="affiche" />
      ) : visuel.type === 'hier' ? (
        <CarteObsTemperature key={visuel.id} veille={visuel.carte} recordsCoches logoId={logoId} nomFichier="affiche" />
      ) : (
        <CarteObsTemperature key={visuel.id} carteDuJour={visuel.mode} recordsCoches logoId={logoId} nomFichier="affiche-temperatures" />
      )}
    </div>
  );
}
