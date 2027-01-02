'use client';

import Link from 'next/link';
import { bouton } from '@/components/ui/styles';
import EspaceProduction from '@/components/ui/EspaceProduction';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { useLogoCommun } from '@/components/studio/modeles-client';
import { BlocModeles } from '@/components/studio/MesModeles';
import { heureParis } from '@/lib/carte-meteo/affiche-textes';
import { lireJson } from '@/lib/carte-meteo/lire-json';
import { sujetSoleil } from '@/lib/carte-meteo/soleil-week-end';
import { sujetFroid } from '@/lib/carte-meteo/froid';
import { sujetSolaire, type StationSolaire } from '@/lib/carte-meteo/solaire-france';
import { bilanCroise, sujetCroise, type RapportCroise } from '@/lib/carte-meteo/croise';
import { sujetNappes } from '@/lib/carte-meteo/nappes';
import type { ReponseTemperature } from '@/lib/carte-meteo/obs-temperature';
import { sujetVerglas } from '@/lib/carte-meteo/verglas';
import { bilanJamais, sujetJamais, type RapportJamais } from '@/lib/carte-meteo/jamais-vu';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { chiffresDuJour, histoireDuJour, mareesDeZone, jourEnClair, sujetsAVenir, sujetsPresse, type Chiffre, type DonneesPresse, type IdCarte, type JourRecordsPresse, type Sujet } from '@/lib/carte-meteo/studio-presse';
import { THEMES_DES_CARTES, THEMES_PRESSE, themesDuChiffre, themesDuSujet, type ThemePresse } from '@/lib/carte-meteo/themes-presse';
import CarteObsTemperature from './CarteObsTemperature';
import { codesDeLaZone, FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import BilanDepartementFiche from './BilanDepartementFiche';
import FicheClimatVille from './FicheClimatVille';
import ManquePluieVille from './ManquePluieVille';
import NuitsVille from './NuitsVille';
import BullesAnnees from './BullesAnnees';
import HistoireStation from './HistoireStation';
import ChauffageVille from './ChauffageVille';
import EnergieSolaire from './EnergieSolaire';
import InversionFiche from './InversionFiche';
import PremieresGelees, { chargerGelees, geleesDeZone } from './PremieresGelees';
import { sujetGelees } from '@/lib/carte-meteo/premieres-gelees';
import BoutonsJours from '../BoutonsJours';
import DeuxJours from './DeuxJours';
import Palmares from './Palmares';
import DerniereNeige, { chargerNeige, neigeDeZone } from './DerniereNeige';
import { sujetNeige } from '@/lib/carte-meteo/derniere-neige';
import DureeSaisons, { chargerDuree, dureeDeZone } from './DureeSaisons';
import { sujetDuree } from '@/lib/carte-meteo/duree-saisons';
import { sujetsTableaux } from '@/lib/carte-meteo/sujets-tableaux';
import MoisAnnee, { chargerMois } from './MoisAnnee';
import { sujetMois, type FichierMois } from '@/lib/carte-meteo/mois-annee';
import BilanAnnee, { anneeDeZone, chargerAnnee } from './BilanAnnee';
import { saisonBilan, sujetAnnee } from '@/lib/carte-meteo/bilan-annee';
import Aquaplanage, { chargerEau, eauDeZone } from './Aquaplanage';
import { sujetEau } from '@/lib/carte-meteo/aquaplanage';
import Reveillon, { chargerReveillon, reveillonDeZone } from './Reveillon';
import { sujetSoir } from '@/lib/carte-meteo/reveillon';
import { chargerLogements, Fissures, logementsDeZone, Surchauffe, type RecuLogements } from './Logements';
import { bilanFissures, bilanPrevision, sujetChaleur, sujetFissures } from '@/lib/carte-meteo/logements';
import GeleeBlanche, { chargerGivre, givreDeZone } from './GeleeBlanche';
import { sujetGivre } from '@/lib/carte-meteo/gelee-blanche';
import { AltitudeZero, chargerNuit, chargerZero, ConfortNuit, nuitDeZone, zeroDeZone } from './ZeroEtNuit';
import { sujetZero } from '@/lib/carte-meteo/altitude-zero';
import { sujetNuit } from '@/lib/carte-meteo/confort-nuit';
import PluieNeige, { chargerLimite, limiteDeZone } from './PluieNeige';
import { sujetLimite } from '@/lib/carte-meteo/pluie-neige';
import MeteoRoutes, { chargerRoutes, routesDeZone } from './MeteoRoutes';
import { grandsJours } from '@/lib/carte-meteo/vacances';
import { sujetRoutes, sujetVacances } from '@/lib/carte-meteo/meteo-routes';
import Brouillard, { brouillardDeZone, chargerBrouillard } from './Brouillard';
import { sujetBrouillard } from '@/lib/carte-meteo/brouillard';
import { AbriVent, Activites, abriDeZone, activiteDeZone, chargerDehors } from './Dehors';
import { activiteDeSaison, sujetAbri, sujetActivite } from '@/lib/carte-meteo/dehors';
import TemperatureMer, { chargerMer, merDeZone } from './TemperatureMer';
import { sujetMer } from '@/lib/carte-meteo/temperature-mer';
import ProductionSolaire, { chargerProduction, productionDeZone } from './ProductionSolaire';
import { sujetProduction } from '@/lib/carte-meteo/production-solaire';
import ProductionEolienne, { chargerEolien, eolienDeZone } from './ProductionEolienne';
import { sujetEolien } from '@/lib/carte-meteo/production-eolienne';
import VaguesPrevues, { chargerVagues } from './VaguesPrevues';
import VaguesFrance from './VaguesFrance';
import Population2070 from './Population2070';
import IndicateurThermique from './IndicateurThermique';
import TempeteEurope from './TempeteEurope';
import PassePrevision from './PassePrevision';
import VentLittoral from './VentLittoral';
import VraiFaux from './VraiFaux';
import PleineLune from './PleineLune';
import DuelVilles from './DuelVilles';
import TourMeteo from './TourMeteo';
import NaoZonal from './NaoZonal';
import RegimesTemps from './RegimesTemps';
import FroidNuits from './FroidNuits';
import SoleilCarte from './SoleilCarte';
import RecordsDepartements from './RecordsDepartements';
import AnneeDepartements from './AnneeDepartements';
import VigilancesRouges from './VigilancesRouges';
import LoiMontagne from './LoiMontagne';
import SoleilLever from './SoleilLever';
import { pointsVagues, sujetVagues } from '@/lib/carte-meteo/vagues-prevues';
import NeigeStations, { chargerStations } from './NeigeStations';
import { sujetStations } from '@/lib/carte-meteo/neige-stations';
import { salut, texteAccueil, troisSujets } from '@/lib/carte-meteo/accueil-presse';
import VentRoutes, { chargerVentRoutes, ventDeZone } from './VentRoutes';
import { sujetVentRoutes } from '@/lib/carte-meteo/vent-routes';
import Tempetes, { chargerTempetes, tempetesDeZone } from './Tempetes';
import { sujetTempetes } from '@/lib/carte-meteo/tempetes';
import RisqueTempete, { chargerRisque } from './RisqueTempete';
import { risqueDeZone, sujetRisque } from '@/lib/carte-meteo/risque-tempete';
import Premier40, { charger40, zone40 } from './Premier40';
import { sujet40 } from '@/lib/carte-meteo/premier-40';
import NoelBlanc, { chargerNoel, noelDeZone } from './NoelBlanc';
import NouvelAn, { chargerNouvelAn } from './NouvelAn';
import JoursSansDegel from './JoursSansDegel';
import GeleesEvolution from './GeleesEvolution';
import PluiesExtremesEvolution from './PluiesExtremesEvolution';
import AmplitudeContraste from './AmplitudeContraste';
import QuizMeteo from './QuizMeteo';
import NeigeSemaine, { chargerNeigeSemaine, neigeSemaineDeZone } from './NeigeSemaine';
import BulletinNeige from './BulletinNeige';
import ElNino from './ElNino';
import Retrospective, { demanderEpisode } from './Retrospective';
import { anniversairesRetro, ZONES_RETRO } from '@/lib/carte-meteo/retro';
import { periodeEnClair, sujetsAnniversaires } from '@/lib/carte-meteo/sujets-anniversaires';
import { sujetNeigeSemaine } from '@/lib/carte-meteo/neige-semaine';
import { sujetNoel } from '@/lib/carte-meteo/noel-blanc';
import { bilanNouvelAn, jourNouvelAn, sujetNouvelAn } from '@/lib/carte-meteo/nouvel-an';
import CielGris, { chargerCiel, pressionMoyenne } from './CielGris';
import { bilanCiel, sujetCiel } from '@/lib/carte-meteo/ciel-gris';
import EvolutionSaisonsFiche from './EvolutionSaisonsFiche';
import ChoixZone, { useZone } from './ChoixZone';
import { useZoneAffiche } from './useZoneAffiche';

/** Les affiches d'Actu, avec les mêmes réglages. */
const CARTES: Record<IdCarte, { nom: string; props: Partial<ComponentProps<typeof CarteObsTemperature>> }> = {
  palmares: { nom: 'Palmarès : les températures les plus élevées du mois', props: {} },
  'palmares-froid': { nom: 'Palmarès : les températures les plus basses du mois', props: {} },
  'tableau-j2-j1': { nom: 'Tableau des températures J-2 et J-1 (avant-hier et hier)', props: {} },
  'tableau-j1-j0': { nom: 'Tableau des températures J-1 et J0 (hier et aujourd’hui)', props: {} },
  'deux-jours': { nom: 'Tableau des températures J0 et J+1 (aujourd’hui et le jour suivant)', props: {} },
  'bilan-annee': { nom: 'Le bilan de l’année', props: {} },
  'mois-annee': { nom: 'L’année mois par mois', props: {} },
  'gris-anticyclone': { nom: 'Pourquoi fait-il gris sous un anticyclone ?', props: {} },
  'ciel-gris': { nom: 'Carte météo : gris ou soleil ?', props: {} },
  'premieres-gelees': { nom: 'Première gelée de l’hiver', props: {} },
  'derniere-neige': { nom: 'La dernière neige au sol', props: {} },
  'duree-saisons': { nom: 'La durée des étés et des hivers', props: {} },
  'meteo-routes': { nom: 'Météo des routes : verglas, neige, brouillard, vent, pluie', props: {} },
  brouillard: { nom: 'Brouillard : où verra-t-on mal ?', props: {} },
  activites: { nom: 'Activités dehors : randonnée, vélo, terrasse, linge…', props: {} },
  'abri-vent': { nom: 'Où s’abriter du vent ?', props: {} },
  'temperature-mer': { nom: 'Température de la mer', props: {} },
  vagues: { nom: 'Hauteur des vagues', props: {} },
  'vagues-france': { nom: 'Vagues autour de la France (animation)', props: {} },
  'population-2070': { nom: 'Population en 2070 par département (Insee)', props: {} },
  'tempete-europe': { nom: 'Pluie, neige, isobares et vent sur 48 h (animation)', props: {} },
  'vent-littoral': { nom: 'Vent sur le littoral : rafales, force et vagues sur 3 jours (animation)', props: {} },
  'indicateur-thermique': { nom: 'Indicateur thermique national sur 10 jours', props: {} },
  'neige-stations': { nom: 'Neige dans les stations de ski', props: {} },
  'production-solaire': { nom: 'Production solaire prévue', props: {} },
  'production-eolienne': { nom: 'Production éolienne prévue', props: {} },
  aquaplanage: { nom: 'Aquaplanage : où lever le pied ?', props: {} },
  reveillon: { nom: 'Quel temps pour le réveillon ?', props: {} },
  'gelee-blanche': { nom: 'Gelée blanche : faut-il gratter ?', props: {} },
  'pluie-neige': { nom: 'Limite pluie-neige', props: {} },
  'altitude-zero': { nom: 'À quelle altitude gèle-t-il ?', props: {} },
  'confort-nuit': { nom: 'Dormir fenêtre ouverte ? Le confort de la nuit', props: {} },
  fissures: { nom: 'Fissures des maisons : sols argileux et sécheresse', props: {} },
  surchauffe: { nom: 'Surchauffe des logements', props: {} },
  'vacances-routes': { nom: 'Départs et retours de vacances : la météo des routes', props: {} },
  'vent-routes': { nom: 'Vent de travers sur les autoroutes', props: {} },
  'risque-tempete': { nom: 'Risque de tempête sur 3, 5, 7 et 10 jours', props: {} },
  tempetes: { nom: 'Les tempêtes depuis 1950', props: {} },
  'premier-40': { nom: 'Le premier 40°C', props: {} },
  'noel-blanc': { nom: 'Le dernier Noël blanc', props: {} },
  'nouvel-an': { nom: 'Le Nouvel An le plus perturbé', props: {} },
  'jours-sans-degel': { nom: 'Les jours sans dégel, hier et aujourd’hui', props: {} },
  'gelees-evolution': { nom: 'Premières et dernières gelées : 1961-1990 contre 1996-2025', props: {} },
  'pluies-extremes': { nom: 'Pluies extrêmes : plus fréquentes qu’avant ?', props: {} },
  amplitude: { nom: 'Amplitude thermique d’hier (maxi moins mini)', props: {} },
  contraste: { nom: 'Contrastes de température d’hier : le plus chaud, le plus froid', props: {} },
  quiz: { nom: 'Quiz météo : questions puis réponses', props: {} },
  'vrai-faux': { nom: 'Vrai ou faux ? Le climat en une affirmation (vidéo avec la réponse)', props: {} },
  'pleine-lune': { nom: 'Pleine Lune : son nom, l’heure de son lever et le ciel prévu', props: {} },
  'duel-villes': { nom: 'Duel de deux villes : qui aura le meilleur temps ?', props: {} },
  'tour-meteo': { nom: 'Tour météo : le temps ville par ville sur la carte', props: {} },
  'nao-zonal': { nom: 'Indice NAO et flux d’ouest sur un même graphique', props: {} },
  'regimes-temps': { nom: 'Régimes de temps sur l’Europe (15 jours, ensemble ECMWF)', props: {} },
  'froid-nuits': { nom: 'Le froid qui arrive : les 7 prochaines nuits commune par commune', props: {} },
  'soleil-carte': { nom: 'Le soleil sur la carte : lever le plus tardif, jour le plus court, changement d’heure', props: {} },
  'records-departements': { nom: 'Records absolus par département : froid et chaleur', props: {} },
  'vigilances-rouges': { nom: 'Vigilances rouges par département depuis 2001', props: {} },
  'annee-departements': { nom: 'Maxi et mini de l’année par département', props: {} },
  'loi-montagne': { nom: 'Pneus hiver ou chaînes obligatoires : les communes (loi montagne)', props: {} },
  'soleil-lever': { nom: 'Lever et coucher du soleil : le jour gagné depuis le solstice', props: {} },
  'neige-semaine': { nom: 'Probabilité qu’il neige cette semaine', props: {} },
  'bulletin-neige': { nom: 'Bulletin « Neige possible »', props: {} },
  'el-nino': { nom: 'El Niño dans le Pacifique', props: {} },
  retro: { nom: 'Rétrospective : un épisode du passé', props: {} },
  'passe-prevision': { nom: 'Le passé face à la prévision : est-ce possible ces prochains jours ?', props: {} },
  direct: { nom: 'Températures en direct', props: { carteDuJour: 'direct' } },
  maxi: { nom: 'Maxi du jour', props: { carteDuJour: 'maxi' } },
  mini: { nom: 'Mini du jour', props: { carteDuJour: 'mini' } },
  variation: { nom: 'Variation en 24, 48 ou 72 heures', props: { variation: true } },
  'pluie-jour': { nom: 'Pluie depuis minuit', props: { grandeurDuJour: 'pluie' } },
  'rafales-jour': { nom: 'Rafales depuis minuit', props: { grandeurDuJour: 'rafales' } },
  'rafales-heures': { nom: 'Rafales heure par heure : l’affiche animée', props: { grandeurDuJour: 'rafales', animation: true } },
  tx: { nom: 'Maxi d’hier', props: { veille: 'tx' } },
  tn: { nom: 'Mini d’hier', props: { veille: 'tn' } },
  pluie: { nom: 'Pluie d’hier', props: { veille: 'pluie' } },
  rafales: { nom: 'Rafales d’hier', props: { veille: 'rafales' } },
  soleil: { nom: 'Soleil d’hier', props: { veille: 'soleil' } },
  'pluie-totale': { nom: 'Pluie totale en 30 jours', props: { pluieTotale: true } },
  'pluie-365': { nom: 'Pluie totale en 365 jours', props: { pluieTotale: true, dureePluie: '365j' } },
  'pluie-normale': { nom: 'Pluie par rapport à la normale', props: { pluieNormale: true } },
  sols: { nom: 'Sécheresse des sols', props: { sols: true } },
  'sols-normale': { nom: 'Sols plus secs que la normale : la part du territoire', props: { sols: true, vueSolsDepart: 'classes' } },
  verglas: { nom: 'Verglas : les heures à risque', props: { verglas: true } },
  'soleil-week-end': { nom: 'Soleil du week-end', props: { soleilPrevu: true } },
  'sans-pluie': { nom: 'Depuis combien de jours il n’a pas plu', props: { sansPluie: true } },
  'sans-gel': { nom: 'Depuis quand il n’a pas gelé', props: { sansGel: true } },
  'jour-passe': { nom: 'Carte d’un jour passé', props: { jourPasse: true } },
  'bilan-passe': { nom: 'Bilan d’un mois ou d’une année depuis 1959', props: { jamais: 'moy', bilanPasse: true, periodeJamais: 'mois-entier' } },
  'jours-gel': { nom: 'Jours de gel et normale', props: { jamais: 'gel', periodeJamais: 'saison-gel' } },
  'jours-chaud': { nom: 'Jours de chaleur (30°C ou plus) et normale', props: { jamais: 'chaud', periodeJamais: 'annee-chaud' } },
  eau: { nom: 'Pluie moins évaporation', props: { jamais: 'eau', periodeJamais: 'annee-auto' } },
  nappes: { nom: 'Niveau des nappes', props: { nappes: true } },
  'croise-temps': { nom: 'Température et pluie croisées', props: { croise: 'temps' } },
  'croise-sols': { nom: 'Sols et pluie à venir', props: { croise: 'sols' } },
  froid: { nom: 'Heures de froid des vergers', props: { froid: true } },
  'bilan-departement': { nom: 'Bilan d’un département depuis 1959', props: {} },
  'evolution-saisons': { nom: 'Évolution du climat par saison', props: {} },
  'solaire-france': { nom: 'Énergie solaire en France et records', props: { solaire: true } },
  'energie-solaire': { nom: 'Énergie solaire reçue dans une ville', props: {} },
  chauffage: { nom: 'Chauffage et climatisation d’une ville', props: {} },
  'histoire-station': { nom: 'Histoire d’une station météo', props: {} },
  'bulles-annees': { nom: 'Une bulle par année : température et pluie', props: {} },
  'nuits-ville': { nom: 'Nuits tropicales d’une ville', props: {} },
  'pluie-manque': { nom: 'Manque de pluie : la courbe d’une ville', props: {} },
  'fiche-climat': { nom: 'Fiche climat d’une ville', props: {} },
  'jamais-pluie': { nom: 'Pluie du mois : du jamais vu depuis…', props: { jamais: 'pluie' } },
  'jamais-temperature': { nom: 'Température du mois : du jamais vu depuis…', props: { jamais: 'moy' } },
  'jamais-pluie-annee': { nom: 'Pluie de l’année : du jamais vu depuis…', props: { jamais: 'pluie', periodeJamais: 'annee-auto' } },
  'jamais-temperature-annee': { nom: 'Température de l’année : du jamais vu depuis…', props: { jamais: 'moy', periodeJamais: 'annee-auto' } },
  ecart: { nom: 'Écart à la normale, hier', props: { ecart: 'hier' } },
  'ecart-mois': { nom: 'Écart à la normale du mois', props: { ecart: 'mois' } },
  'record-maxi-jour': { nom: 'Maxi record du jour', props: { bilan: { type: 'record-jour', mode: 'maxi' } } },
  'record-mini-jour': { nom: 'Mini record du jour', props: { bilan: { type: 'record-jour', mode: 'mini' } } },
};
const NB_UNE = 6;
const boutonCarte = bouton.principal;
const boutonSimple = bouton.secondaire;

/** « /outils/?carte=meteo-routes » ouvre directement cette carte, aussi depuis le menu quand la page est déjà ouverte. */
function CarteDemandee({ demander }: { demander: (c: IdCarte) => void }) {
  const params = useSearchParams();
  const c = params.get('carte');
  // « &episode=po-froid-2010 » : la Rétrospective s'ouvre sur cet épisode (anniversaire choisi sur le tableau de bord).
  const episode = params.get('episode');
  useEffect(() => {
    if (c === 'retro' && episode) demanderEpisode(episode);
    if (c && Object.hasOwn(CARTES, c)) demander(c as IdCarte);
  }, [c, episode, demander]);
  return null;
}

/** L'affiche d'une carte ; la fiche climat, seule à ne pas être une carte, montre la ville principale de la zone. */
function Affiche({ carte, zone, logoId, miniature, sousSujet, recordsCoches }: { sousSujet?: string; recordsCoches?: boolean; carte: IdCarte; zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const departements = useMemo(() => (zone.niveau === 'france' ? null : new Set(codesDeLaZone(zone.zone))), [zone.niveau, zone.zone]);
  if (carte === 'bilan-departement') return <BilanDepartementFiche departements={departements} logoId={logoId} miniature={miniature} />;
  if (carte === 'evolution-saisons') return <EvolutionSaisonsFiche departements={departements} logoId={logoId} miniature={miniature} />;
  if (carte === 'gris-anticyclone') return <InversionFiche logoId={logoId} miniature={miniature} />;
  if (carte === 'premieres-gelees') return <PremieresGelees zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'palmares' || carte === 'palmares-froid') return <Palmares zone={zone} logoId={logoId} miniature={miniature} sensDepart={carte === 'palmares' ? 'x' : 'n'} />;
  if (carte === 'deux-jours' || carte === 'tableau-j1-j0' || carte === 'tableau-j2-j1') return <DeuxJours key={carte} zone={zone} logoId={logoId} miniature={miniature} debutInitial={carte === 'deux-jours' ? 0 : carte === 'tableau-j1-j0' ? -1 : -2} />;
  if (carte === 'derniere-neige') return <DerniereNeige zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'duree-saisons') return <DureeSaisons zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'mois-annee') return <MoisAnnee zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'bilan-annee') return <BilanAnnee zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'aquaplanage') return <Aquaplanage zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'reveillon') return <Reveillon zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'gelee-blanche') return <GeleeBlanche zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'altitude-zero') return <AltitudeZero zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'confort-nuit') return <ConfortNuit zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'fissures') return <Fissures zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'surchauffe') return <Surchauffe zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'pluie-neige') return <PluieNeige zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'vacances-routes') return <MeteoRoutes zone={zone} logoId={logoId} miniature={miniature} vacances />;
  if (carte === 'meteo-routes') return <MeteoRoutes zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'brouillard') return <Brouillard zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'activites') return <Activites zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'abri-vent') return <AbriVent zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'neige-stations') return <NeigeStations logoId={logoId} miniature={miniature} />;
  if (carte === 'vagues') return <VaguesPrevues logoId={logoId} miniature={miniature} />;
  if (carte === 'vagues-france') return <VaguesFrance logoId={logoId} miniature={miniature} />;
  if (carte === 'tempete-europe') return <TempeteEurope logoId={logoId} miniature={miniature} />;
  if (carte === 'vent-littoral') return <VentLittoral logoId={logoId} miniature={miniature} />;
  if (carte === 'indicateur-thermique') return <IndicateurThermique logoId={logoId} miniature={miniature} />;
  if (carte === 'population-2070') return <Population2070 zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'temperature-mer') return <TemperatureMer zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'production-solaire') return <ProductionSolaire zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'production-eolienne') return <ProductionEolienne zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'vent-routes') return <VentRoutes zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'risque-tempete') return <RisqueTempete zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'tempetes') return <Tempetes zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'premier-40') return <Premier40 zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'noel-blanc') return <NoelBlanc zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'nouvel-an') return <NouvelAn logoId={logoId} miniature={miniature} />;
  if (carte === 'jours-sans-degel') return <JoursSansDegel zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'gelees-evolution') return <GeleesEvolution zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'pluies-extremes') return <PluiesExtremesEvolution zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'quiz') return <QuizMeteo zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'vrai-faux') return <VraiFaux zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'pleine-lune') return <PleineLune zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'duel-villes') return <DuelVilles zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'tour-meteo') return <TourMeteo zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'nao-zonal') return <NaoZonal logoId={logoId} miniature={miniature} />;
  if (carte === 'regimes-temps') return <RegimesTemps logoId={logoId} miniature={miniature} />;
  if (carte === 'froid-nuits') return <FroidNuits zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'soleil-carte') return <SoleilCarte logoId={logoId} miniature={miniature} />;
  if (carte === 'records-departements') return <RecordsDepartements zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'vigilances-rouges') return <VigilancesRouges zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'annee-departements') return <AnneeDepartements zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'loi-montagne') return <LoiMontagne zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'soleil-lever') return <SoleilLever zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'amplitude' || carte === 'contraste') return <AmplitudeContraste key={carte} sorte={carte} zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'neige-semaine') return <NeigeSemaine zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'bulletin-neige') return <BulletinNeige logoId={logoId} miniature={miniature} />;
  if (carte === 'el-nino') return <ElNino logoId={logoId} miniature={miniature} />;
  if (carte === 'retro') return <Retrospective logoId={logoId} miniature={miniature} />;
  if (carte === 'passe-prevision') return <PassePrevision logoId={logoId} miniature={miniature} />;
  if (carte === 'ciel-gris') return <CielGris zone={zone} logoId={logoId} miniature={miniature} />;
  if (carte === 'energie-solaire') return <EnergieSolaire departements={departements} logoId={logoId} miniature={miniature} />;
  if (carte === 'chauffage') return <ChauffageVille departements={departements} logoId={logoId} miniature={miniature} />;
  if (carte === 'histoire-station') return <HistoireStation departements={departements} logoId={logoId} miniature={miniature} />;
  if (carte === 'bulles-annees') return <BullesAnnees departements={departements} logoId={logoId} miniature={miniature} />;
  if (carte === 'nuits-ville') return <NuitsVille departements={departements} logoId={logoId} miniature={miniature} />;
  if (carte === 'pluie-manque') return <ManquePluieVille departements={departements} logoId={logoId} miniature={miniature} />;
  if (carte === 'fiche-climat') return <FicheClimatVille departements={departements} logoId={logoId} miniature={miniature} />;
  const affiche = <CarteObsTemperature {...CARTES[carte].props} zoneCommune={zone} miniature={miniature} sousSujet={sousSujet} recordsCoches={recordsCoches} logoId={logoId} nomFichier="affiche" />;
  // Rafales et pluie relevées : l'affiche animée heure par heure est une autre carte, l'animation station par station une autre page.
  const anime = carte === 'rafales-jour' || carte === 'rafales' || carte === 'rafales-heures' ? 'raf' : carte === 'pluie-jour' || carte === 'pluie' ? 'rr' : null;
  if (!anime || miniature) return affiche;
  return (
    <>
      <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {anime === 'raf' && carte !== 'rafales-heures' && (
          <Link href="/outils/?carte=rafales-heures" className="font-semibold text-brand underline">
            🎬 L’affiche animée : les rafales heure par heure
          </Link>
        )}
        <span>
          <Link href={`/outils/animation-releves/?parametre=${anime}`} className="font-semibold text-brand underline">
            {anime === 'raf' ? '💨 L’animation des rafales station par station' : '🌧️ Voir l’animation de la pluie heure par heure'}
          </Link>{' '}
          <span className="text-muted">(sur 6 à 48 heures, en GIF ou MP4)</span>
        </span>
      </p>
      {affiche}
    </>
  );
}

/** Miniature de la vraie affiche, dessinée seulement quand elle arrive à l'écran. */
function Miniature({ carte, zone, logoId, ouvrir }: { carte: IdCarte; zone: ReturnType<typeof useZone>; logoId: string; ouvrir: (c: IdCarte) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [vue, setVue] = useState(false);
  useEffect(() => {
    if (!ref.current || vue) return;
    const o = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setVue(true), { rootMargin: '200px' });
    o.observe(ref.current);
    return () => o.disconnect();
  }, [vue]);
  return (
    <div ref={ref} className="relative aspect-[4/5] w-full overflow-hidden rounded-lg border border-border bg-bg">
      <div aria-hidden="true">{vue && <Affiche carte={carte} zone={zone} logoId={logoId} miniature />}</div>
      <button type="button" onClick={() => ouvrir(carte)} aria-label={`Ouvrir la carte : ${CARTES[carte].nom}`} title="Ouvrir la carte" className="absolute inset-0 cursor-zoom-in rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand" />
    </div>
  );
}

function CopierTexte({ texte, nom = 'Copier le texte' }: { texte: string; nom?: string }) {
  const [etat, setEtat] = useState('');
  return (
    <button
      type="button"
      className={boutonSimple}
      onClick={() => {
        navigator.clipboard
          .writeText(texte)
          .then(() => setEtat('Copié ✓'), () => setEtat('Copie impossible'))
          .then(() => setTimeout(() => setEtat(''), 2000));
      }}
    >
      <span aria-live="polite">{etat || nom}</span>
    </button>
  );
}

function CarteSujet({ sujet, rang, children, ouvrir }: { sujet: Sujet; rang?: number; children?: React.ReactNode; ouvrir: (c: IdCarte) => void }) {
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3">
      {children}
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide">
          {rang && <span className="grid h-6 w-6 place-items-center rounded-full text-white" style={{ background: sujet.couleur }}>{rang}</span>}
          <span className="rounded px-1.5 py-0.5 text-white" style={{ background: sujet.couleur }}>{sujet.rubrique}</span>
        </div>
        <h3 className="text-lg font-bold leading-snug">{sujet.titre}</h3>
        <p className="text-sm text-muted">{sujet.texte}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {sujet.carte && (
          <button type="button" onClick={() => ouvrir(sujet.carte!)} className={boutonCarte}>
            Ouvrir la carte
          </button>
        )}
        <CopierTexte texte={`${sujet.titre}\n${sujet.texte}`} />
        {sujet.lien && (
          <Link href={sujet.lien.href} className={boutonSimple}>
            {sujet.lien.nom}
          </Link>
        )}
      </div>
    </li>
  );
}

/** « Bonjour, voici vos sujets météo du jour » : les trois meilleurs sujets, en tête de page. */
function Accueil({ sujets, jour, lieu, nomZone, ouvrir }: { sujets: Sujet[]; jour: string; lieu: string; nomZone: string; ouvrir: (c: IdCarte) => void }) {
  const heure = Number(new Date().toLocaleString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }));
  const trois = troisSujets(sujets);
  return (
    <section aria-label="Vos sujets du jour" className="rounded-xl border-2 border-brand bg-surface p-4">
      <h2 className="text-2xl font-extrabold">{salut(heure)}, voici vos sujets météo du jour</h2>
      <p className="mt-0.5 text-sm font-semibold text-muted">{jourEnClair(jour).replace(/^./, (c) => c.toUpperCase())} · {nomZone}</p>
      {trois.length === 0 && <p className="mt-3 text-muted">Temps calme : aucun sujet marquant dans cette zone pour l’instant.</p>}
      <ol className="mt-3 grid gap-3 lg:grid-cols-3">
        {trois.map((s, i) => (
          <li key={s.id} className="flex flex-col gap-2 rounded-lg border border-border border-l-4 bg-bg p-3" style={{ borderLeftColor: s.couleur }}>
            <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide">
              <span className="grid h-6 w-6 place-items-center rounded-full text-white" style={{ background: s.couleur }}>{i + 1}</span>
              {s.rubrique}
            </p>
            <h3 className="flex-1 text-lg font-bold leading-snug">{s.titre}</h3>
            {s.carte && <button type="button" onClick={() => {
              if (s.id.startsWith('anniv-')) demanderEpisode(s.id.slice(6));
              ouvrir(s.carte!);
            }} className={`${boutonCarte} self-start`}>Ouvrir la carte</button>}
          </li>
        ))}
      </ol>
      {trois.length > 0 && <div className="mt-3"><CopierTexte nom={trois.length > 1 ? `Copier les ${trois.length} sujets` : 'Copier le sujet'} texte={texteAccueil(jourEnClair(jour), lieu, trois)} /></div>}
    </section>
  );
}

function Chiffres({ titre, liste, ouvrir }: { titre: string; liste: Chiffre[]; ouvrir: (c: IdCarte) => void }) {
  if (!liste.length) return null;
  return (
    <div>
      <h3 className="mb-2 font-bold">{titre}</h3>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {liste.map((c) => {
          const contenu = (
            <>
              <span className="block text-xs font-semibold text-muted"><span aria-hidden="true">{c.icone}</span> {c.nom}</span>
              <span className="mt-1 block whitespace-nowrap text-2xl font-extrabold tabular-nums">{c.valeur}</span>
              <span className="block text-xs text-muted">{c.detail}</span>
            </>
          );
          return (
            <li key={c.id}>
              {c.carte ? (
                <button type="button" title="Ouvrir la carte" onClick={() => ouvrir(c.carte!)} className="h-full w-full rounded-xl border border-border bg-surface p-3 text-left hover:border-brand">
                  {contenu}
                </button>
              ) : (
                <div className="h-full rounded-xl border border-border bg-surface p-3">{contenu}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Studio Presse : tableau de bord des sujets météo du jour pour la zone choisie. Sujets détectés et classés, chiffres d'aujourd'hui et de
 * la veille, ce jour dans l'histoire, sujets à venir, miniatures des vraies affiches d'Actu ; un clic ouvre l'affiche complète sur place.
 */
export default function StudioPresse() {
  const zone = useZone('studio-presse-zone');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const { niveau, selection, dansZone, lieu, nomZone } = useZoneAffiche(zone, contours);
  const [donnees, setDonnees] = useState<DonneesPresse | null>(null);
  const [jamais, setJamais] = useState<RapportJamais[]>([]);
  const [erreur, setErreur] = useState('');
  const [essai, setEssai] = useState(0);
  const [logoId, setLogoId] = useLogoCommun();
  const [ouverte, setOuverte] = useState<IdCarte | null>(null);
  const [tous, setTous] = useState(false);
  /** Thème choisi : seuls ses sujets, ses chiffres et ses cartes sont montrés. */
  const [theme, setTheme] = useState<ThemePresse | null>(null);
  /** Sujet de records dont la phrase est écrite sur l'affiche ouverte. */
  const [surAffiche, setSurAffiche] = useState<string | null>(null);
  const refCarte = useRef<HTMLElement>(null);

  useEffect(() => {
    let actif = true;
    let reprise: ReturnType<typeof setTimeout> | undefined;
    /** Un échec passager est rejoué deux fois, après 4 puis 12 secondes, avant d'afficher l'erreur. */
    const lire = (echecs = 0): Promise<void> =>
      fetch('/api/studio-presse/')
        .then(async (r) => {
          const j = (await r.json().catch(() => null)) as (DonneesPresse & { erreur?: string }) | null;
          if (!r.ok || !j?.stations) throw new Error(j?.erreur ?? 'Données momentanément indisponibles.');
          if (actif) {
            setDonnees(j);
            setErreur('');
          }
        })
        .catch((e: Error) => {
          if (!actif) return;
          if (echecs < 2) reprise = setTimeout(() => void lire(echecs + 1), echecs ? 12_000 : 4_000);
          else setErreur(e.message);
        });
    void lire();
    const id = setInterval(() => !document.hidden && lire(), 10 * 60_000);
    return () => {
      actif = false;
      clearTimeout(reprise);
      clearInterval(id);
    };
  }, [essai]);

  // Pluie et température du mois et de l'année face à toutes les années depuis 1959 : mêmes adresses que les cartes, gardées par le navigateur.
  useEffect(() => {
    let actif = true;
    const lire = (mesure: 'pluie' | 'moy' | 'gel' | 'chaud' | 'eau', periode: string) =>
      fetch(`/api/carte-meteo/observations-temperature/?jamais=${mesure}&periode=${periode}`)
        .then((r) => (r.ok ? lireJson<{ jamais?: RapportJamais }>(r) : null))
        .then((j) => (j?.jamais ? [j.jamais] : []))
        .catch(() => []);
    Promise.all([lire('pluie', 'auto'), lire('moy', 'auto'), lire('pluie', 'annee-auto'), lire('moy', 'annee-auto'), lire('gel', 'saison-gel'), lire('chaud', 'annee-chaud'), lire('eau', 'annee-auto')]).then((l) => actif && setJamais(l.flat()));
    return () => {
      actif = false;
    };
  }, [essai]);

  // Heures de froid des vergers depuis l'automne.
  const [froid, setFroid] = useState<ReponseTemperature | null>(null);
  useEffect(() => {
    let actif = true;
    fetch('/api/carte-meteo/observations-temperature/?froid=auto')
      .then((r) => (r.ok ? lireJson<ReponseTemperature>(r) : null))
      .then((j) => actif && setFroid(j))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [essai]);

  // Neige mesurée les 25 décembre, premières gelées et premiers 40°C.
  const [gelees, setGelees] = useState<Awaited<ReturnType<typeof chargerGelees>> | null>(null);
  const [neige, setNeige] = useState<Awaited<ReturnType<typeof chargerNeige>> | null>(null);
  const [duree, setDuree] = useState<Awaited<ReturnType<typeof chargerDuree>> | null>(null);
  const [annee, setAnnee] = useState<Awaited<ReturnType<typeof chargerAnnee>> | null>(null);
  const [douze, setDouze] = useState<{ deps: string; f: FichierMois } | null>(null);
  const depsMois = niveau === 'france' ? '' : [...selection].sort().join(',');
  useEffect(() => {
    if (!saisonBilan(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }))) return;
    let actif = true;
    chargerMois(depsMois, true).then((f) => actif && setDouze({ deps: depsMois, f })).catch(() => {});
    return () => {
      actif = false;
    };
  }, [depsMois]);
  const [eau, setEau] = useState<Awaited<ReturnType<typeof chargerEau>> | null>(null);
  const [soiree, setSoiree] = useState<Awaited<ReturnType<typeof chargerReveillon>> | null>(null);
  const [zero, setZero] = useState<Awaited<ReturnType<typeof chargerZero>> | null>(null);
  const [nuit, setNuit] = useState<Awaited<ReturnType<typeof chargerNuit>> | null>(null);
  const [solsArgile, setSolsArgile] = useState<RecuLogements | null>(null);
  const [surchauffe, setSurchauffe] = useState<RecuLogements | null>(null);
  const [givre, setGivre] = useState<Awaited<ReturnType<typeof chargerGivre>> | null>(null);
  const [limite, setLimite] = useState<Awaited<ReturnType<typeof chargerLimite>> | null>(null);
  const [ventRoutes, setVentRoutes] = useState<Awaited<ReturnType<typeof chargerVentRoutes>> | null>(null);
  const [vacances, setVacances] = useState<Awaited<ReturnType<typeof chargerRoutes>> | null>(null);
  const [routes, setRoutes] = useState<Awaited<ReturnType<typeof chargerRoutes>> | null>(null);
  const [brume, setBrume] = useState<Awaited<ReturnType<typeof chargerBrouillard>> | null>(null);
  const [dehors, setDehors] = useState<Awaited<ReturnType<typeof chargerDehors>> | null>(null);
  const [mer, setMer] = useState<Awaited<ReturnType<typeof chargerMer>> | null>(null);
  const [stationsSki, setStationsSki] = useState<Awaited<ReturnType<typeof chargerStations>> | null>(null);
  const [vagues, setVagues] = useState<Awaited<ReturnType<typeof chargerVagues>> | null>(null);
  const [panneaux, setPanneaux] = useState<Awaited<ReturnType<typeof chargerProduction>> | null>(null);
  const [eoliennes, setEoliennes] = useState<Awaited<ReturnType<typeof chargerEolien>> | null>(null);
  const [tempetes, setTempetes] = useState<Awaited<ReturnType<typeof chargerTempetes>> | null>(null);
  const [risque, setRisque] = useState<Awaited<ReturnType<typeof chargerRisque>> | null>(null);
  const [quarante, setQuarante] = useState<Awaited<ReturnType<typeof charger40>> | null>(null);
  const [noel, setNoel] = useState<Awaited<ReturnType<typeof chargerNoel>> | null>(null);
  const [nouvelAn, setNouvelAn] = useState<Awaited<ReturnType<typeof chargerNouvelAn>> | null>(null);
  const [neigeProbable, setNeigeProbable] = useState<Awaited<ReturnType<typeof chargerNeigeSemaine>> | null>(null);
  useEffect(() => {
    let actif = true;
    chargerNoel().then((f) => actif && setNoel(f)).catch(() => {});
    if (jourNouvelAn(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }))) chargerNouvelAn().then((f) => actif && setNouvelAn(f)).catch(() => {});
    chargerNeigeSemaine().then((f) => actif && setNeigeProbable(f)).catch(() => {});
    chargerGelees().then((r) => actif && setGelees(r)).catch(() => {});
    chargerNeige().then((f) => actif && setNeige(f)).catch(() => {});
    chargerDuree().then((f) => actif && setDuree(f)).catch(() => {});
    if (saisonBilan(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }))) chargerAnnee().then((f) => actif && setAnnee(f)).catch(() => {});
    chargerEau('').then((f) => actif && setEau(f)).catch(() => {});
    chargerReveillon('').then((f) => actif && setSoiree(f)).catch(() => {});
    chargerLogements('fissures&quand=recent').then((f) => actif && setSolsArgile(f)).catch(() => {});
    // La surchauffe n'est un sujet que de mai à octobre.
    if ([4, 5, 6, 7, 8, 9].includes(new Date().getMonth())) chargerLogements('prevision').then((f) => actif && setSurchauffe(f)).catch(() => {});
    chargerZero().then((f) => actif && setZero(f)).catch(() => {});
    // Les nuits trop chaudes ne sont un sujet que de mai à octobre.
    if ([4, 5, 6, 7, 8, 9].includes(new Date().getMonth())) chargerNuit().then((f) => actif && setNuit(f)).catch(() => {});
    chargerGivre('').then((f) => actif && setGivre(f)).catch(() => {});
    chargerLimite('').then((f) => actif && setLimite(f)).catch(() => {});
    chargerVentRoutes('').then((f) => actif && setVentRoutes(f)).catch(() => {});
    if (grandsJours(new Date().toISOString().slice(0, 10)).length) chargerRoutes('', 'journee', true).then((f) => actif && setVacances(f)).catch(() => {});
    chargerRoutes('').then((f) => actif && setRoutes(f)).catch(() => {});
    chargerBrouillard('').then((f) => actif && setBrume(f)).catch(() => {});
    chargerDehors('').then((f) => actif && setDehors(f)).catch(() => {});
    chargerMer().then((f) => actif && setMer(f)).catch(() => {});
    chargerStations().then((f) => actif && setStationsSki(f)).catch(() => {});
    chargerVagues().then((f) => actif && setVagues(f)).catch(() => {});
    chargerProduction().then((f) => actif && setPanneaux(f)).catch(() => {});
    chargerEolien().then((f) => actif && setEoliennes(f)).catch(() => {});
    chargerTempetes().then((f) => actif && setTempetes(f)).catch(() => {});
    chargerRisque().then((f) => actif && setRisque(f)).catch(() => {});
    charger40().then((f) => actif && setQuarante(f)).catch(() => {});
    return () => {
      actif = false;
    };
  }, [essai]);
  // Ciel prévu du jour : du gris sous l'anticyclone ?
  const [ciel, setCiel] = useState<Awaited<ReturnType<typeof chargerCiel>> | null>(null);
  useEffect(() => {
    let actif = true;
    chargerCiel('').then((r) => actif && setCiel(r)).catch(() => {});
    return () => {
      actif = false;
    };
  }, [essai]);

  // Énergie solaire reçue depuis le 1er janvier.
  const [solaire, setSolaire] = useState<ReponseTemperature | null>(null);
  useEffect(() => {
    let actif = true;
    fetch('/api/carte-meteo/observations-temperature/?solaire=janv')
      .then((r) => (r.ok ? lireJson<ReponseTemperature>(r) : null))
      .then((j) => actif && setSolaire(j))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [essai]);

  // Pluie prévue sur l'état des sols.
  const [solsPluie, setSolsPluie] = useState<ReponseTemperature | null>(null);
  useEffect(() => {
    let actif = true;
    fetch('/api/carte-meteo/observations-temperature/?croise=sols&periode=3')
      .then((r) => (r.ok ? lireJson<ReponseTemperature>(r) : null))
      .then((j) => actif && setSolsPluie(j))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [essai]);

  // Niveau des nappes.
  const [nappes, setNappes] = useState<ReponseTemperature | null>(null);
  useEffect(() => {
    let actif = true;
    fetch('/api/carte-meteo/observations-temperature/?nappes=auto')
      .then((r) => (r.ok ? lireJson<ReponseTemperature>(r) : null))
      .then((j) => actif && setNappes(j))
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [essai]);

  const ouvrir = (c: IdCarte) => {
    setOuverte(c);
    setSurAffiche(null);
    // Après l'affichage de la section.
    setTimeout(() => refCarte.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  // « ?carte=tx » : la carte demandée s'ouvre dès l'arrivée des relevés.
  const [demandee, setDemandee] = useState<IdCarte | null>(null);
  useEffect(() => {
    if (!demandee || !donnees || !dansZone) return;
    ouvrir(demandee);
    setDemandee(null);
  }, [demandee, donnees, dansZone]);

  const vue = useMemo(() => {
    if (!donnees || !dansZone) return null;
    const avecDep = niveau !== 'departement';
    const stations = donnees.stations.filter((s) => dansZone(s.lat, s.lon));
    const filtrer = (j: JourRecordsPresse[]) => j.map((x) => ({ ...x, records: x.records.filter((r) => dansZone(r.lat, r.lon)) }));
    const records = filtrer(donnees.records);
    // Température et pluie du mois, déjà lues pour « Du jamais vu » : mêmes dates seulement.
    const mois = (m: string) => jamais.find((r) => r.mesure === m);
    const [tMois, pMois] = [mois('moy'), mois('pluie')];
    const croises: RapportCroise[] = [
      ...(tMois && pMois && tMois.du === pMois.du && tMois.au === pMois.au ? [{ type: 'temps' as const, t: tMois, p: pMois }] : []),
      ...(solsPluie?.croise ? [solsPluie.croise] : []),
    ];
    const sujetsLogements = [solsArgile, surchauffe].flatMap((r) => {
      if (!r) return [];
      const { mailles, villes } = logementsDeZone(r, (d) => niveau === 'france' || selection.has(d));
      const { fissures: f, prevision: p } = r.reponse;
      return f ? sujetFissures(bilanFissures(r.grille, f, mailles, villes), lieu) : p ? sujetChaleur(p, 0, bilanPrevision(p, 0, 'ordinaire', mailles, villes), lieu) : [];
    });
    const pointsCiel = ciel?.ciel.points.filter((p) => niveau === 'france' || selection.has(p.dep));
    return {
      n: stations.length,
      sujets: [...sujetsLogements, ...(neigeProbable ? sujetNeigeSemaine(neigeSemaineDeZone(neigeProbable, dansZone, niveau === 'departement'), lieu, new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })) : []), ...(zero ? sujetZero(zero.prevue.jour, zeroDeZone(zero, (d) => selection.has(d)).bilan, lieu) : []), ...(nuit ? sujetNuit(nuit.prevue.jour, nuitDeZone(nuit, (d) => selection.has(d)).bilan, lieu) : []), ...(vacances ? sujetVacances(vacances.prevues, routesDeZone(vacances, (d) => selection.has(d), niveau === 'france').bilan, lieu) : []), ...sujetsPresse(donnees, stations, records, lieu, avecDep), ...sujetsAnniversaires(donnees.jour), ...(donnees.verglas ? sujetVerglas(donnees.verglas, donnees.verglas.points.filter((p) => dansZone(p.lat, p.lon)), lieu, avecDep, niveau === 'france' ? 1000 : 5000) : []), ...(donnees.soleil ? sujetSoleil(donnees.soleil, donnees.soleil.points.filter((p) => dansZone(p.lat, p.lon)), lieu, avecDep, donnees.jour) : []), ...(froid?.froid ? sujetFroid(froid.froid, froid.stations.filter((p) => dansZone(p.lat, p.lon)), lieu, avecDep) : []), ...(solaire?.solaire ? sujetSolaire(solaire.solaire, (solaire.stations as StationSolaire[]).filter((p) => niveau === 'france' || selection.has(p.dep)), lieu, avecDep) : []), ...(pointsCiel && ciel ? sujetCiel(ciel.ciel.jour, bilanCiel(pointsCiel, pressionMoyenne(ciel.grille, pointsCiel)), lieu) : []), ...(gelees ? sujetGelees(geleesDeZone(gelees, (d) => niveau === 'france' || selection.has(d)).bilan, lieu) : []), ...(neige ? sujetNeige(donnees.jour, neigeDeZone(neige, (d) => niveau === 'france' || selection.has(d)).bilan, lieu) : []), ...sujetsTableaux(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), lieu), ...(duree ? sujetDuree(donnees.jour, dureeDeZone(duree, (d) => niveau === 'france' || selection.has(d)).bilan, lieu) : []), ...sujetMois(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), douze?.deps === depsMois ? douze.f : null, lieu), ...(annee ? sujetAnnee(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), anneeDeZone(annee, niveau === 'france' ? null : selection).bilan, lieu) : []), ...(eau ? sujetEau(eau.prevue.jour, eauDeZone(eau, (d) => niveau === 'france' || selection.has(d), niveau === 'france').bilan, lieu) : []), ...(soiree ? sujetSoir(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), soiree.prevue, reveillonDeZone(soiree, (d) => niveau === 'france' || selection.has(d)).bilan, lieu) : []), ...(givre ? sujetGivre(givre.prevue.jour, givreDeZone(givre, (d) => niveau === 'france' || selection.has(d)).bilan, lieu) : []), ...(limite ? sujetLimite(limite.prevue.jour, limiteDeZone(limite, (d) => niveau === 'france' || selection.has(d), niveau === 'france', lieu).bilan, lieu) : []), ...(ventRoutes ? sujetVentRoutes(ventRoutes.vent.jour, ventDeZone(ventRoutes, (d) => niveau === 'france' || selection.has(d), niveau === 'france').bilan, lieu) : []), ...(routes ? sujetRoutes(routes.prevues.jour, routesDeZone(routes, (d) => niveau === 'france' || selection.has(d), niveau === 'france').bilan, lieu) : []), ...(brume ? sujetBrouillard(brume.prevu, brouillardDeZone(brume, (d) => niveau === 'france' || selection.has(d), niveau).bilan, lieu) : []), ...(dehors ? [...sujetAbri(dehors.prevu.jour, abriDeZone(dehors, (d) => niveau === 'france' || selection.has(d), niveau).bilan, lieu), ...sujetActivite(dehors.prevu.jour, activiteDeZone(dehors, (d) => niveau === 'france' || selection.has(d), activiteDeSaison(dehors.prevu.jour)).bilan, activiteDeSaison(dehors.prevu.jour), lieu)] : []), ...(mer ? sujetMer(mer, merDeZone(mer, (d) => niveau === 'france' || selection.has(d), niveau).bilan, lieu) : []), ...sujetStations(donnees.jour, stationsSki, (d) => selection.has(d)), ...(vagues ? sujetVagues(vagues.jours[0], pointsVagues(vagues, 0, ['66', '11', '34', '30'].filter((d) => niveau === 'france' || selection.has(d))), lieu) : []), ...(panneaux ? sujetProduction(panneaux.fichier.jours[0], productionDeZone(panneaux, panneaux.fichier.jours[0], (d) => niveau === 'france' || selection.has(d)).bilan, lieu) : []), ...(eoliennes ? sujetEolien(eoliennes.jours[0], eolienDeZone(eoliennes, 0, (d) => niveau === 'france' || selection.has(d), niveau).bilan, lieu, niveau === 'departement') : []), ...(risque ? sujetRisque(risqueDeZone(risque.fichier, risque.gps, 5, 100, niveau === 'france' ? null : selection, dansZone)?.bilan ?? null, lieu) : []), ...(tempetes ? sujetTempetes(donnees.jour, tempetesDeZone(tempetes, (d) => niveau === 'france' || selection.has(d)).bilan, lieu) : []), ...(quarante ? sujet40(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), zone40(quarante, (d) => niveau === 'france' || selection.has(d)).bilan, lieu) : []), ...(nouvelAn ? sujetNouvelAn(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), bilanNouvelAn(nouvelAn.fichier, nouvelAn.prevision)) : []), ...(noel ? sujetNoel(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), noelDeZone(noel, (d) => niveau === 'france' || selection.has(d)).bilan, lieu) : []), ...(nappes?.nappes ? sujetNappes(nappes.nappes, nappes.stations.filter((p) => niveau === 'france' || selection.has(p.dep)), lieu, avecDep) : []), ...croises.flatMap((r) => sujetCroise(r, bilanCroise(r, niveau === 'france' ? null : selection), lieu, avecDep)), ...jamais.flatMap((r) => sujetJamais(r, bilanJamais(r, niveau === 'france' ? null : selection), lieu, avecDep) ?? [])].sort((a, b) => b.note - a.note),
      chiffres: chiffresDuJour({ ...donnees, records }, stations, avecDep),
      histoire: histoireDuJour(stations, avecDep),
      aVenir: sujetsAVenir(filtrer(donnees.menaces), mareesDeZone(donnees.marees, (d) => niveau === 'france' || selection.has(d)), avecDep),
    };
  }, [donnees, jamais, froid, solaire, ciel, noel, nouvelAn, neigeProbable, quarante, gelees, neige, duree, tempetes, risque, ventRoutes, routes, vacances, brume, dehors, mer, vagues, stationsSki, panneaux, eoliennes, limite, zero, nuit, solsArgile, surchauffe, givre, soiree, eau, annee, douze, depsMois, nappes, solsPluie, dansZone, selection, lieu, niveau]);
  /** Une miniature par carte : un sujet dont la carte est déjà montrée plus haut garde seulement son bouton. */
  const dejaMontrees = new Set<IdCarte>();
  const duTheme = (t: readonly ThemePresse[]) => !theme || t.includes(theme);
  const sujetsDuTheme = vue ? vue.sujets.filter((s) => duTheme(themesDuSujet(s))) : [];
  const visibles = tous || theme ? sujetsDuTheme : sujetsDuTheme.slice(0, NB_UNE);
  const chiffres = vue && { aujourdhui: vue.chiffres.aujourdhui.filter((c) => duTheme(themesDuChiffre(c))), hier: vue.chiffres.hier.filter((c) => duTheme(themesDuChiffre(c))) };
  const aVenir = vue ? vue.aVenir.filter((s) => duTheme(themesDuSujet(s))) : [];
  const anniversaires = donnees ? anniversairesRetro(donnees.jour) : [];
  const nomTheme = THEMES_PRESSE.find(([t]) => t === theme)?.[2];
  /** Nombre de sujets du moment par thème, sur les boutons. */
  const nbSujets = (t: ThemePresse) => (vue ? [...vue.sujets, ...vue.aVenir].filter((s) => themesDuSujet(s).includes(t)).length : 0);
  /** Les sujets que raconte la carte ouverte : leur texte est montré avec elle. */
  const sujetsOuverts = vue && ouverte ? vue.sujets.filter((s) => s.carte === ouverte) : [];
  const autres = (Object.keys(CARTES) as IdCarte[]).filter((c) => duTheme(THEMES_DES_CARTES[c]) && !visibles.some((s) => s.carte === c));

  return (
    <div className="grid gap-8">
      <Suspense fallback={null}><CarteDemandee demander={setDemandee} /></Suspense>
      {vue && donnees && <Accueil sujets={vue.sujets} jour={donnees.jour} lieu={lieu.replace(/^sur (?=l)/, 'dans ')} nomZone={nomZone} ouvrir={ouvrir} />}
      <BoutonsJours ouvrir={ouvrir} />
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 rounded-xl border border-border bg-surface p-3">
        <ChoixZone etat={zone} />
        <label className="text-sm font-medium">
          <span className="mb-1 block">Logo des cartes</span>
          <select value={logoId} onChange={(e) => setLogoId(e.target.value)} className="rounded-lg border border-border bg-surface p-1.5 text-sm">
            {LOGOS_PRESETS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nom}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => setEssai((n) => n + 1)} className={boutonSimple}>
          Actualiser
        </button>
        {donnees && <p className="pb-1.5 text-sm text-muted">Relevés de {heureParis(donnees.jusqua)}, {jourEnClair(donnees.jour)}. Mise à jour automatique toutes les 10 minutes.</p>}
        <label className="flex w-full flex-wrap items-center gap-2 border-t border-border pt-3 text-sm font-bold">
          Afficher par thème
          <select
            value={theme ?? ''}
            onChange={(e) => {
              const nouveau = (e.target.value || null) as typeof theme;
              setTheme(nouveau);
              // Une carte ouverte hors du thème choisi se ferme : elle ferait croire qu'elle en fait partie.
              if (nouveau && ouverte && !THEMES_DES_CARTES[ouverte].includes(nouveau)) setOuverte(null);
            }}
            className="min-w-56 rounded-lg border border-border bg-bg px-3 py-1.5 text-sm font-semibold"
          >
            <option value="">Tous les thèmes</option>
            {THEMES_PRESSE.map((t) => {
              const n = nbSujets(t[0]);
              return <option key={t[0]} value={t[0]}>{t[1]} {t[2]}{n > 0 ? ` (${n} sujet${n > 1 ? 's' : ''})` : ''}</option>;
            })}
          </select>
        </label>
      </div>

      {erreur && <p role="alert" className="rounded-lg border border-border bg-surface p-4 text-danger">{erreur}</p>}
      {!vue ? (
        !erreur && <p className="text-muted">Recherche des sujets du jour…</p>
      ) : (
        <>
          {autres.length > 0 && <section aria-label="Autres cartes">
            <h2 className="mb-3 text-2xl font-bold">{nomTheme ? `Les autres cartes : ${nomTheme}` : 'Les autres cartes'}</h2>
            {/* Pas d'aperçu ici : l'affiche n'est préparée et montrée que si on clique sur sa carte. */}
            <p className="mb-3 text-sm text-muted">Choisissez une carte dans le menu de son thème pour l’afficher.</p>
            {/* Un menu déroulant par thème ; une carte de plusieurs thèmes est dans chacun. */}
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {THEMES_PRESSE.filter(([t]) => !theme || t === theme).map(([t, icone, nom]) => {
                const cartes = autres.filter((c) => THEMES_DES_CARTES[c].includes(t));
                if (cartes.length === 0) return null;
                const choisie = ouverte && cartes.includes(ouverte) ? ouverte : '';
                return (
                  <label key={t} className="block">
                    <span className="sr-only">{nom}</span>
                    <select
                      value={choisie}
                      onChange={(e) => e.target.value && ouvrir(e.target.value as IdCarte)}
                      className={`w-full rounded-lg border px-3 py-2 text-sm font-semibold hover:border-brand ${choisie ? 'border-brand bg-brand-soft' : 'border-border bg-surface'}`}
                    >
                      <option value="">{icone} {nom} ({cartes.length})</option>
                      {cartes.map((c) => (
                        <option key={c} value={c}>{CARTES[c].nom}</option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </div>
          </section>}

          {ouverte && (
            <section ref={refCarte} aria-label="Carte ouverte" className="min-w-0 scroll-mt-36">
              <EspaceProduction
                titre={CARTES[ouverte].nom}
                actions={<button type="button" onClick={() => setOuverte(null)} className={boutonSimple}>Fermer la carte</button>}
                titreGauche="Cartes"
                gauche={
                  <nav aria-label="Changer de carte" className="grid gap-3 text-sm">
                    {vue.sujets.some((s) => s.carte) && (
                      <div>
                        <p className="mb-1 font-bold">Sujets du jour</p>
                        <ul className="grid gap-0.5">
                          {[...new Map(vue.sujets.filter((s) => s.carte).map((s) => [s.carte!, s])).values()].slice(0, 12).map((s) => (
                            <li key={s.carte}>
                              <button type="button" onClick={() => ouvrir(s.carte!)} aria-current={ouverte === s.carte} className={`flex w-full items-start gap-2 rounded-md px-2 py-1 text-left hover:bg-bg ${ouverte === s.carte ? 'bg-brand-soft font-semibold' : ''}`}>
                                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: s.couleur }} aria-hidden="true" />
                                <span className="leading-snug">{CARTES[s.carte!].nom}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div>
                      <p className="mb-1 font-bold">{nomTheme ? `Cartes : ${nomTheme}` : 'Toutes les cartes'}</p>
                      <ul className="grid gap-0.5">
                        {(Object.keys(CARTES) as IdCarte[]).filter((c) => duTheme(THEMES_DES_CARTES[c])).map((c) => (
                          <li key={c}>
                            <button type="button" onClick={() => ouvrir(c)} aria-current={ouverte === c} className={`w-full rounded-md px-2 py-1 text-left leading-snug hover:bg-bg ${ouverte === c ? 'bg-brand-soft font-semibold' : ''}`}>
                              {CARTES[c].nom}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </nav>
                }
                droite={
                  <div className="grid gap-3 text-sm">
                    <p><span className="font-semibold">Territoire :</span> {nomZone} <span className="text-muted">(à changer en haut de page)</span></p>
                    <label className="font-medium">
                      <span className="mb-1 block">Logo de la carte</span>
                      <select value={logoId} onChange={(e) => setLogoId(e.target.value)} className="w-full rounded-lg border border-border bg-surface p-1.5 text-sm">
                        {LOGOS_PRESETS.map((l) => <option key={l.id} value={l.id}>{l.nom}</option>)}
                      </select>
                    </label>
                    {sujetsOuverts.length > 0 ? (
                      <ul className="grid gap-3">
                        {sujetsOuverts.map((s) => (
                          <li key={s.id} className="rounded-lg border border-border border-l-4 bg-bg p-3" style={{ borderLeftColor: s.couleur }}>
                            <h3 className="font-bold leading-snug">{s.titre}</h3>
                            <p className="mt-1 text-muted">{s.texte}</p>
                            <div className="mt-2 flex flex-wrap gap-2">
                              {s.id.startsWith('records-battus') && (
                                <button type="button" aria-pressed={surAffiche === s.id} onClick={() => setSurAffiche((v) => (v === s.id ? null : s.id))} className={surAffiche === s.id ? boutonSimple : boutonCarte}>
                                  {surAffiche === s.id ? 'Retirer de l’affiche' : 'Écrire cette phrase sur l’affiche'}
                                </button>
                              )}
                              <CopierTexte texte={`${s.titre}\n${s.texte}`} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-muted">Pas de sujet du jour sur cette carte dans cette zone : le texte est à écrire.</p>
                    )}
                    <CopierTexte nom="Copier le lien de cette carte" texte={`${location.origin}/outils/?carte=${ouverte}`} />
                    <div className="border-t border-border pt-3">
                      <h3 className="mb-2 font-bold">Mes modèles</h3>
                      <BlocModeles />
                    </div>
                  </div>
                }
              >
                <Affiche key={ouverte} carte={ouverte} zone={zone} logoId={logoId} sousSujet={sujetsOuverts.find((s) => s.id === surAffiche)?.titre} recordsCoches={sujetsOuverts.some((s) => s.id.startsWith('records-battus'))} />
              </EspaceProduction>
            </section>
          )}

          <section aria-label="À la une">
            <h2 className="mb-3 text-2xl font-bold">{nomTheme ?? 'À la une'} : {nomZone}</h2>
            {visibles.length === 0 && <p className="text-muted">{theme ? 'Pas de sujet du jour sur ce thème dans cette zone. Les cartes du thème sont plus bas.' : 'Aucun sujet marquant dans cette zone pour l’instant.'}</p>}
            <ol className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visibles.map((s, i) => {
                const montrer = s.carte && !dejaMontrees.has(s.carte);
                if (s.carte) dejaMontrees.add(s.carte);
                return (
                  <CarteSujet key={s.id} sujet={s} rang={i + 1} ouvrir={ouvrir}>
                    {montrer && <Miniature carte={s.carte!} zone={zone} logoId={logoId} ouvrir={ouvrir} />}
                  </CarteSujet>
                );
              })}
            </ol>
            {!theme && vue.sujets.length > NB_UNE && (
              <button type="button" onClick={() => setTous((v) => !v)} className={`mt-4 ${boutonSimple}`}>
                {tous ? 'Voir moins de sujets' : `Voir les ${vue.sujets.length} sujets`}
              </button>
            )}
          </section>

          {chiffres!.aujourdhui.length + chiffres!.hier.length > 0 && <section aria-label="Chiffres du jour" className="grid gap-4">
            <h2 className="text-2xl font-bold">Les chiffres du jour</h2>
            <Chiffres titre="Aujourd’hui (provisoire)" liste={chiffres!.aujourdhui} ouvrir={ouvrir} />
            <Chiffres titre={`Dernière journée complète : ${jourEnClair(donnees!.hier)}`} liste={chiffres!.hier} ouvrir={ouvrir} />
          </section>}

          {anniversaires.length > 0 && (!theme || theme === 'histoire' || theme === 'climat') && (
            <section aria-label="Anniversaires météo" className="rounded-xl border border-border bg-surface p-4">
              <h2 className="text-2xl font-bold">Anniversaires météo</h2>
              <p className="mt-1 text-sm text-muted">Les épisodes célèbres de la Rétrospective dont l’anniversaire tombe cette semaine : de quoi préparer un « Il y a… ».</p>
              <ul className="mt-3 grid gap-2">
                {anniversaires.map(({ e, ans, dans, enCours }) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${dans === 0 ? 'bg-brand text-white' : enCours ? 'bg-amber-100 text-amber-900' : 'bg-bg text-muted'}`}>
                      {dans === 0 ? 'Aujourd’hui' : enCours ? 'En cours ce jour-là' : dans === 1 ? 'Demain' : `Dans ${dans} jours`}
                    </span>
                    <span>
                      <strong>Il y a {ans} ans :</strong> {e.nom} ({periodeEnClair(e.du, e.au)}, {ZONES_RETRO.find((z) => z[0] === e.zone)?.[1] ?? e.zone})
                    </span>
                    <button type="button" className={boutonSimple} onClick={() => {
                      demanderEpisode(e.id);
                      ouvrir('retro');
                    }}>
                      Ouvrir la rétrospective
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {vue.histoire && (!theme || theme === 'records' || theme === 'temperatures') && (
            <section aria-label="Ce jour dans l’histoire" className="rounded-xl border border-border bg-surface p-4">
              <h2 className="text-2xl font-bold">Ce jour dans l’histoire</h2>
              <p className="mt-2">Un {jourEnClair(donnees!.jour).split(' ').slice(1).join(' ')}, les records de la zone :</p>
              <ul className="mt-1 list-disc pl-5">
                <li><strong>Le plus chaud :</strong> {vue.histoire.haut}</li>
                <li><strong>Le plus froid :</strong> {vue.histoire.bas}</li>
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => ouvrir('record-maxi-jour')} className={boutonSimple}>Carte des maxi records</button>
                <button type="button" onClick={() => ouvrir('record-mini-jour')} className={boutonSimple}>Carte des mini records</button>
                <button type="button" onClick={() => ouvrir('jour-passe')} className={boutonSimple}>Ce jour-là, il y a 10 ans</button>
              </div>
            </section>
          )}

          {(!theme || aVenir.length > 0) && <section aria-label="Prochains sujets">
            <h2 className="mb-3 text-2xl font-bold">Prochains sujets à anticiper</h2>
            {aVenir.length ? (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {aVenir.map((s) => (
                  <CarteSujet key={s.id} sujet={s} ouvrir={ouvrir} />
                ))}
              </ul>
            ) : (
              <p className="text-muted">Aucun record prévu ni grande marée dans les prochaines semaines.</p>
            )}
          </section>}

          <p className="max-w-3xl text-sm text-muted">
            {vue.n} stations Météo-France dans la zone. Les températures écartent les stations au-dessus de 1000 m, comme les cartes. Les records comptent les stations qui ont au moins 30 ans de températures ; ceux du
            jour sont provisoires, ceux à venir sont des prévisions de nos modèles. La normale (1991-2020) est ramenée à la date.
          </p>
        </>
      )}
    </div>
  );
}
