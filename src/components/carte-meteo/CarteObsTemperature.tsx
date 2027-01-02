'use client';

import { distanceAuTrait, segmentTouche, traitsGenes } from '@/lib/carte-meteo/traits';
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { ajusterVue, versEcran, versMonde, type Vue, type Zone } from '@/lib/carte-meteo/projection-france';
import { capturerCanevas, exporterEnJpg } from '@/lib/carte-meteo/ExportJpg';
import { dessinateurAffiche, etapesAffiche } from '@/lib/carte-meteo/affiche-animee';
import { aVitesse } from '@/lib/carte-meteo/vitesse-video';
import { DUREE_FIN, avecFin } from '@/lib/carte-meteo/ecran-fin';
import { avancementVideo, encoderAnime, type SortieVideo } from '@/lib/carte-meteo/video-gif';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import BoutonGif from './BoutonGif';
import ChoixVitesse, { useVitesse } from './ChoixVitesse';
import ChoixFin, { policesFin, useEcranFin } from './ChoixFin';
import { DPI_IMPRESSION } from '@/lib/carte-meteo/formats-export';
import { HABILLAGES, MISES, tailleSortie, type IdFormat, type IdHabillage, type Mise } from '@/lib/carte-meteo/affiche-style';
import { ChoixFormatExport } from './FormatExport';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { nomPropre, pointDuNom } from '@/lib/carte-meteo/noms-stations';
import { lireJson } from '@/lib/carte-meteo/lire-json';
import { distanceKm } from '@/lib/carte-meteo/radar';
import { masqueTerre } from '@/lib/carte-meteo/masque-terre';
import { calculerChamp, garderSommets, type ChampTemperature } from '@/lib/carte-meteo/degrade-temperature';
import { texteSurRvb } from '@/lib/carte-meteo/palette-affiche';
import { ajouterJours, bornesPluie, DUREES_PLUIE, seuilsPluie, formatMm, joursEntre, nbJours, periodePluie, propositionsPluie, type CumulPluie } from '@/lib/carte-meteo/pluie-totale';
import { INFOS_VEILLE, paletteSolaire, PALETTE_ECART, PALETTE_GEL, PALETTE_RAPPORT, PALETTE_SEC, PALETTE_SOLEIL_2J, PALETTE_VERGLAS, paletteJamais, PALETTES_SOLS, PALETTES_FROID, PALETTES_NAPPES, PALETTES_VEILLE, paletteCumul, PALETTE_TEMPERATURE, type PaletteAffiche } from '@/lib/carte-meteo/palettes-affiche';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { aLieu, compterMots, heureDe, heureParis, longueurTitreCorrecte, nombre, propositionsTitres, STYLES_TITRE, typographieFr, type Propositions, type StyleTitre } from '@/lib/carte-meteo/affiche-textes';
import { CATEGORIES, NOTE_OBJECTIF, contraste, noter, proportion, verifierDonnees, verifierTextes, type Verification } from '@/lib/carte-meteo/affiche-controle';
import type { GrandeurVeille, JourneeTemperature, ModeTemperature, ReleveTemperature, ReponseTemperature } from '@/lib/carte-meteo/obs-temperature';
import { MOIS_FR, legendeBilan, moisObserves, pastilleBilan, periodeEnLettres, propositionsBilan, type TypeBilan } from '@/lib/carte-meteo/bilans-temperature';
import { ecartMoyen as moyenneDesEcarts, ecartSigne, MESURES_ECART, mesuresEcart, pastilleEcart, periodeEcart, propositionsEcart, type MesureEcart } from '@/lib/carte-meteo/ecart-normale';
import { ecrireGel, jourLong, pastilleGel, propositionsGel } from '@/lib/carte-meteo/dernier-gel';
import { ecrireSec, pastilleSec, propositionsSec } from '@/lib/carte-meteo/sans-pluie';
import { boutonSoleil, joursEnClair, pastilleSoleil, propositionsSoleil } from '@/lib/carte-meteo/soleil-week-end';
import { altitudeVerglas, ecrireVerglas, nuitCourte, nuitEnClair, pastilleVerglas, propositionsVerglas, risqueVerglas } from '@/lib/carte-meteo/verglas';
import { DUREES_VARIATION, heuresVariation, pastilleVariation, periodeVariation, propositionsVariation } from '@/lib/carte-meteo/variation-24h';
import { bilanPluie, coinsMaille, ecartPluie, lieuxMailles, pourcentSigne, propositionsRapport, verifierRapport } from '@/lib/carte-meteo/pluie-normale';
import { bilanSols, dateSols, ecrireSols, humidite, jourSols, phraseRang, propositionsSols, resumeClassesSols, solsSecs, valeurSols, verifierSols, VUES_SOLS, type RapportSols, type VueSols } from '@/lib/carte-meteo/sols';
import { ALT_VERGERS, bilanFroid, bornesFroid, ecrireFroid, legendeFroid, pastilleFroid, PREMIER_HIVER, propositionsFroid, resumeFroid, saisonDe, stationsFroid, verifierFroid, VUES_FROID, type HeuresFroid, type StationFroid, type VueFroid } from '@/lib/carte-meteo/froid';
import { milliers } from '@/lib/carte-meteo/fiche-climat';
import { bilanCroise, casesCroise, coder, couleurCroise, decoder, DUREES_CROISE, ecrireCroise, etiquetteCroise, forceCroise, grilleCroise, joursPluie, legendeCroise, momentCroise, paletteCroise, pastilleCroise, positions, propositionsCroise, resumeCroise, valeursCroise, verifierCroise, type RapportCroise, type TypeCroise } from '@/lib/carte-meteo/croise';
import { datePasseeLongue, legendePasse, memeJour, MESURES_PASSE, pastillePasse, propositionsPasse, type JourPasse, type MesurePasse } from '@/lib/carte-meteo/jour-passe';
import { bilanSolaire, ecrireSolaire, legendeSolaire, pastilleSolaireFrance, propositionsSolaire, resumeSolaire, stationsSolaire, verifierSolaire, VUES_SOLAIRE, type StationSolaire, type VueSolaire } from '@/lib/carte-meteo/solaire-france';
import { PERIODES_SOLAIRE } from '@/lib/carte-meteo/energie-solaire';
import { bilanNappes, bornesDizaine, dizaineDemandee, ecrireNappe, legendeNappes, pastilleNappes, periodeNappes, PREMIERE_NAPPES, propositionsNappes, resumeNappes, stationsNappes, verifierNappes, VUES_NAPPES, type EtatNappes, type StationNappe, type VueNappes } from '@/lib/carte-meteo/nappes';
import { bilanJamais, bornesEntieres, bornesJamais, capitale as enCapitale, DEBUT_JAMAIS, decalerPeriode, ecrireJamais, estComptee, legendeJamais, MESURES_JAMAIS, motsJamais, pastilleJamais, periodeEnClair, PERIODES_ENTIERES, periodeEntiere, propositionsBilanPasse, propositionsJamais, propositionsEau, propositionsJours, resumeJamais, valeurJamais, verifierJamais, VUES_EAU, VUES_JOURS, VUES_JAMAIS, type MesureJamais, type RapportJamais, type VueJamais } from '@/lib/carte-meteo/jamais-vu';
import { ancienRecord, CHOIX_RECORDS, NB_RECORDS, propositionsRecords, RECORDS_EN_BULLE, RECORDS_NOMMES, recordsAMontrer, trierRecords, type ChoixRecords } from '@/lib/carte-meteo/records-carte';
import type { JourRecordsPresse, RecordPresse } from '@/lib/carte-meteo/studio-presse';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';
import { FICHIERS_CONTOURS, codesDeLaZone, normaliser, useContours } from './CarteMeteo';
import { TerresCote, useTerres } from './FondStyle';
import ChoixZone, { useZone } from './ChoixZone';
import { useZoneAffiche } from './useZoneAffiche';
import ChoixVilles, { chargerCommunes, useVillesChoisies } from './ChoixVilles';
import TexteSurCarte from './TexteSurCarte';
import PostesManquants, { usePostesManquants } from './PostesManquants';
import { statsDe, type CarteTexte, type RubriqueTexte } from '@/lib/carte-meteo/texte-ia';

/** Grandeurs qui ont une vidéo heure par heure (journée en cours ou veille). */
const GRANDEURS_HEURE: readonly string[] = ['rafales', 'pluie'];
/** Vidéo heure par heure : la valeur de chaque heure seule (les couleurs montent et redescendent), ou la plus forte depuis le début. */
type SorteHeures = 'chaque' | 'cumul';

/**
 * Image de l'heure `k` d'une réponse heure par heure : chaque station avec sa valeur de cette heure seule (« chaque », bornée à l'heure)
 * ou la plus forte depuis le début (« cumul », la journée s'arrêtant à la fin de l'heure).
 */
function imageHeure(json: ReponseTemperature, k: number, sorte: SorteHeures): ReponseTemperature {
  const heures = json.heures ?? [];
  const stations = json.stations.flatMap((st) => {
    const p = sorte === 'chaque' ? st.pas?.find((x) => x[0] === k) : st.pas?.filter((x) => x[0] <= k).pop();
    return p ? [{ ...st, v: p[1], h: p[2], pas: undefined }] : [];
  });
  if (sorte === 'chaque') return { ...json, stations, debut: k > 0 ? heures[k - 1] : json.debut, jusqua: heures[k], heures: undefined, heureSeule: true };
  // Veille : journée « en cours » jusqu'à la dernière image, pour que le sous-titre suive l'heure.
  return { ...json, stations, jusqua: heures[k], heures: undefined, complete: json.complete && k === heures.length - 1 };
}

/**
 * Heure montrée d'abord : la plus venteuse (le plus de stations à 80 km/h ou plus, puis la rafale la plus forte) parmi les stations
 * gardées (celles de la zone), ou la dernière en cumul.
 */
function heureForte(json: ReponseTemperature, sorte: SorteHeures, garder: (s: ReleveTemperature) => boolean = () => true): number {
  const n = json.heures?.length ?? 0;
  if (sorte === 'cumul' || n === 0) return Math.max(0, n - 1);
  const note = Array.from({ length: n }, () => [0, 0]);
  for (const st of json.stations) if (garder(st)) for (const [k, v] of st.pas ?? []) if (note[k]) note[k] = [note[k][0] + (v >= 80 ? 1 : 0), Math.max(note[k][1], v)];
  return note.reduce((m, x, k) => (x[0] > note[m][0] || (x[0] === note[m][0] && x[1] > note[m][1]) ? k : m), 0);
}

const POLICE = "Inter, 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";
const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';

const MODES: { id: ModeTemperature; libelle: string; legende: string }[] = [
  { id: 'direct', libelle: 'En direct', legende: 'TEMPÉRATURE INSTANTANÉE' },
  { id: 'maxi', libelle: 'Maximale du jour', legende: 'TEMPÉRATURE MAXIMALE' },
  { id: 'mini', libelle: 'Minimale du jour', legende: 'TEMPÉRATURE MINIMALE' },
];

/** Grandes villes : nom, latitude, longitude. Les premières sont étiquetées en priorité. */
const VILLES: [string, number, number][] = [
  ['Lille', 50.63, 3.07], ['Rennes', 48.11, -1.68], ['Nantes', 47.22, -1.55], ['Bordeaux', 44.84, -0.58], ['Toulouse', 43.6, 1.44],
  ['Nice', 43.7, 7.27], ['Rouen', 49.44, 1.1], ['Orléans', 47.9, 1.91], ['Dijon', 47.32, 5.04], ['Marseille', 43.3, 5.37],
  ['Montpellier', 43.61, 3.88], ['Clermont-Ferrand', 45.78, 3.08], ['Brest', 48.39, -4.49], ['Strasbourg', 48.57, 7.75], ['Lyon', 45.76, 4.84],
  ['Paris', 48.86, 2.35], ['Limoges', 45.83, 1.26], ['Poitiers', 46.58, 0.34], ['Reims', 49.26, 4.03], ['Metz', 49.12, 6.18], ['Perpignan', 42.7, 2.9],
];
/** Villes dont la station est mise en bulle (en plus des extrêmes), quand elle est assez loin des extrêmes ; motif du nom de leur station de référence. */
const PERPIGNAN = { nom: 'Perpignan', lat: 42.699, lon: 2.895, alt: 30, dep: '66' };
const VILLES_BULLE: [string, RegExp][] = [['Paris', /montsouris/i], ['Lyon', /bron/i]];

/** Nombres de villes proposés sur les affiches d'Actu. */
const NB_VILLES = [10, 15, 20, 30];
/** Ville affichée avec la valeur de sa station. */
interface VilleChiffree {
  nom: string;
  pos: Position;
  valeur: number;
  /** Températures relevées, à côté de l'écart à la normale. */
  releves?: string;
  /** Heures à risque (verglas). */
  moment?: string;
  id: string;
}

const dateCourte = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso)).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').toUpperCase();
/** « 14h », ou « 13h42 » pour une heure entamée (pastille d'une heure seule : « 14h–15h »). */
const heureCourte = (iso: string) => heureParis(iso).replace(/h00$/, 'h');
const jourCourt = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso)).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ');
/** Moment d'un extrême : l'heure exacte, ou l'heure complète qui le contient (« 0h–1h »). */
function momentExtreme(r: ReleveTemperature): string {
  if (r.moment) return r.moment;
  if (!r.h) return '';
  if (r.exacte) return heureParis(r.h);
  const fin = heureDe(r.h);
  const debut = heureDe(new Date(Date.parse(r.h) - 3600_000).toISOString());
  return `${debut}h–${fin === 0 ? 24 : fin}h`;
}

/** Point de la carte, en pixels de l'affiche. */
interface Position {
  x: number;
  y: number;
}
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
const seTouchent = (a: Rect, b: Rect, marge = 0) => a.x < b.x + b.w + marge && a.x + a.w + marge > b.x && a.y < b.y + b.h + marge && a.y + a.h + marge > b.y;

interface Bulle {
  id: string;
  releve: ReleveTemperature;
  pos: Position;
  role: 'froid' | 'chaud' | 'ville';
  /** Nom de la station, puis les lignes écrites dessous (station de mesure, moment de l'extrême ou relevés). */
  nom: string;
  sous: string[];
  /** Nom et ligne suivante sur une seule ligne, quand c'est court. */
  enLigne: boolean;
  /** Record cité dans le titre : le texte sous la pastille est écrit plus gros. */
  gros?: boolean;
  /** Largeur de la pastille et du texte sous la pastille. */
  w: number;
  lw: number;
}
/** Étoile à cinq branches, de rayon `r`. */
const etoile = (x: number, y: number, r: number) =>
  `M${Array.from({ length: 10 }, (_, i) => {
    const [a, d] = [(i * Math.PI) / 5 - Math.PI / 2, i % 2 ? r * 0.45 : r];
    return `${(x + d * Math.cos(a)).toFixed(1)},${(y + d * Math.sin(a)).toFixed(1)}`;
  }).join('L')}Z`;
const BULLE_H = 40;
/** Cartouche du nom : hauteur d'une ligne de texte, marge intérieure (haut + bas, gauche + droite). */
const LIGNE_H = 16.5;
const CARTOUCHE_H = 6;
const CARTOUCHE_L = 18;
/** Agrandissement du texte sous la bulle du record cité dans le titre. */
const GROS = 1.5;

const LARGEURS: Record<string, number> = { ',': 7, '−': 14, '.': 7, i: 7, l: 7, t: 10, r: 11, ' ': 7 };
const largeurValeur = (texte: string) => [...texte].reduce((s, c) => s + (LARGEURS[c] ?? 15), 0);

interface BulleChoisie extends Bulle {
  centre: Position;
  /** Pastille de valeur, nom de la station, et ensemble des deux (pour éviter les chevauchements). */
  bulle: Rect;
  etiquette: Rect;
  rect: Rect;
  /** Point de la pastille d'où part le trait vers la station. */
  ancre: Position;
}

/** Longueur (pixels) du trait qui passe sur le territoire : un trait qui traverse la France est moins lisible. */
function longueurSurTerre(surTerre: (x: number, y: number) => boolean, a: Position, b: Position): number {
  const longueur = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(2, Math.round(longueur / 8));
  let sur = 0;
  // Les 12 premiers pixels, du côté de la station, sont sur le territoire par nature.
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    if (longueur * (1 - f) < 12) continue;
    if (surTerre(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f)) sur++;
  }
  return (sur * longueur) / n;
}

/** Une passe de placement, bulle après bulle dans l'ordre donné : les bulles posées, le coût de l'ensemble et la première bulle gênée. */
function placerDansLOrdre(ordre: Bulle[], surTerre: ((x: number, y: number) => boolean) | null, centre: Position, cadre: Zone, carteLocale: boolean) {
  const placees: BulleChoisie[] = [];
  let cout = 0;
  let genee: Bulle | null = null;
  for (const b of ordre) {
    const hNom = (CARTOUCHE_H + LIGNE_H * (b.enLigne ? 1 : 1 + b.sous.length)) * (b.gros ? GROS : 1);
    const hEnsemble = BULLE_H + 3 + hNom;
    const dehors = Math.atan2(b.pos.y - centre.y, b.pos.x - centre.x);
    let choix: BulleChoisie | null = null;
    let meilleurScore = Infinity;
    let croisements = 0;
    let terreChoix = 0;
    let locale = carteLocale;
    for (;;) {
    // D'abord sans croiser de trait, quitte à recouvrir un peu le territoire ; un croisement seulement s'il n'y a aucune autre place.
    for (const croiser of [false, true]) {
    // D'abord sans toucher le territoire ; à défaut de place, une bulle peut en recouvrir un peu plutôt que d'être abandonnée.
    // Région, département : la bulle reste à côté de sa ville, même sur le territoire ; au bout d'un long trait, elle semblerait désigner un autre lieu.
    for (const tolerance of locale ? [1] : [0.025, 0.14, 1]) {
    if (choix) break;
    for (const rayon of [70, 90, 112, 136, 168, 205, 245, 290, 340]) {
      for (let i = 0; i < 32; i++) {
        const angle = (i * Math.PI * 2) / 32 - Math.PI;
        const cx = b.pos.x + rayon * Math.cos(angle);
        const cy = b.pos.y + rayon * Math.sin(angle);
        const haut = cy - hEnsemble / 2;
        const bulle = { x: cx - b.w / 2, y: haut, w: b.w, h: BULLE_H };
        // Le nom est centré sous la pastille ; le trait part du milieu : sous le nom si la station est dessous, du haut de la pastille si
        // elle est dessus, du côté sinon.
        const dessous = b.pos.y >= haut + hEnsemble + 2;
        const dessus = b.pos.y <= bulle.y - 2;
        const aGauche = b.pos.x < cx;
        const ancre = dessous ? { x: cx, y: haut + hEnsemble } : dessus ? { x: cx, y: bulle.y } : { x: aGauche ? bulle.x : bulle.x + b.w, y: bulle.y + BULLE_H / 2 };
        const alignements = [cx - b.lw / 2];
        alignements.forEach((xNom, rang) => {
          const etiquette = { x: xNom, y: haut + BULLE_H + 3, w: b.lw, h: hNom };
          const x1 = Math.min(bulle.x, etiquette.x);
          const x2 = Math.max(bulle.x + bulle.w, etiquette.x + etiquette.w);
          const rect = { x: x1, y: haut, w: x2 - x1, h: hEnsemble };
          if (rect.x < cadre.gauche + 8 || rect.x + rect.w > cadre.droite - 8 || rect.y < cadre.haut + 2 || rect.y + rect.h > cadre.bas - 2) return;
          // Bulles bien séparées : deux noms trop proches se liraient comme un seul.
          if (placees.some((o) => seTouchent(rect, o.rect, 16))) return;
          // Un trait ne traverse jamais une autre bulle (ni son nom), et une bulle ne cache la station d'aucune autre.
          if (placees.some((o) => segmentTouche(rect, o.ancre, o.pos) || segmentTouche(o.rect, ancre, b.pos))) return;
          if (ordre.some((o) => o !== b && o.pos.x > rect.x - 6 && o.pos.x < rect.x + rect.w + 6 && o.pos.y > rect.y - 6 && o.pos.y < rect.y + rect.h + 6)) return;
          // Carte locale : un nom posé contre le point d'une autre ville semblerait être le sien, et le point de la ville reste bien dégagé de sa bulle.
          if (locale && ordre.some((o) => o !== b && seTouchent(etiquette, { x: o.pos.x - 16, y: o.pos.y - 8, w: 32, h: 16 }))) return;
          if (locale && seTouchent(rect, { x: b.pos.x - 14, y: b.pos.y - 10, w: 28, h: 20 })) return;
          const genes = placees.filter((o) => traitsGenes(ancre, b.pos, o.ancre, o.pos)).length;
          if (genes && !croiser) return;
          // Part de la bulle sur le territoire (marge de 5 px) : un peu est toléré, pas davantage.
          let sur = 0;
          let total = 0;
          let ligneSurTerre = 0;
          if (surTerre) {
            for (let u = 0; u <= 8; u++)
              for (let v = 0; v <= 4; v++) {
                total++;
                if (surTerre(rect.x - 5 + ((rect.w + 10) * u) / 8, rect.y - 5 + ((rect.h + 10) * v) / 4)) sur++;
              }
            ligneSurTerre = longueurSurTerre(surTerre, ancre, b.pos);
          }
          const partTerre = total ? sur / total : 0;
          if (partTerre > tolerance) return;
          const ecart = Math.abs(Math.atan2(Math.sin(angle - dehors), Math.cos(angle - dehors)));
          const score = locale ? rayon * 1.6 + ecart * 10 + partTerre * 40 + rang * 6 + genes * 1000 : rayon * 0.7 + ecart * 38 + ligneSurTerre * 1.1 + rang * 6 + genes * 1000;
          if (score < meilleurScore) {
            meilleurScore = score;
            croisements = genes;
            terreChoix = partTerre;
            choix = { ...b, centre: { x: cx, y: cy }, bulle, etiquette, rect, ancre };
          }
        });
      }
    }
    }
    }
    // Carte de France : au bout d'un trait qui traverse le pays, une bulle semblerait désigner un autre lieu ; elle se pose alors près de sa ville.
    const pose = choix as BulleChoisie | null;
    if (locale || !surTerre || !pose || longueurSurTerre(surTerre, pose.ancre, b.pos) < 85) break;
    locale = true;
    choix = null;
    meilleurScore = Infinity;
    }
    if (choix) {
      placees.push(choix);
      cout += meilleurScore - croisements * 1000 + (locale ? 0 : terreChoix * 600) + croisements * 1e4;
    } else cout += 1e6;
    if (!choix || croisements) genee ??= b;
  }
  return { placees, cout, genee };
}

/**
 * Position de chaque bulle (pastille + nom) : près de sa station, du côté du large, sans toucher une autre bulle, le territoire ni un trait
 * trop long sur la terre, et sans que les traits se croisent. Si le premier ordre de placement laisse un croisement (ou écarte une bulle),
 * d'autres ordres sont essayés, la bulle gênée passant devant : le meilleur ensemble est gardé.
 */
function placerBulles(bulles: Bulle[], surTerre: ((x: number, y: number) => boolean) | null, centre: Position, cadre: Zone, locale = false): BulleChoisie[] {
  const eloignement = (b: Bulle) => Math.hypot(b.pos.x - centre.x, b.pos.y - centre.y);
  const departs = [bulles, [...bulles].sort((a, b) => eloignement(b) - eloignement(a)), [...bulles].reverse()];
  const essayes = new Set<string>();
  let meilleur: ReturnType<typeof placerDansLOrdre> | null = null;
  for (const depart of departs) {
    let ordre = depart;
    while (essayes.size < 14) {
      const cle = ordre.map((b) => b.id).join();
      if (essayes.has(cle)) break;
      essayes.add(cle);
      const essai = placerDansLOrdre(ordre, surTerre, centre, cadre, locale);
      if (!meilleur || essai.cout < meilleur.cout) meilleur = essai;
      const genee = essai.genee;
      if (!genee) break;
      ordre = [genee, ...ordre.filter((b) => b !== genee)];
    }
    if (!meilleur?.genee) break;
  }
  // Ordre d'origine conservé à l'affichage.
  return bulles.flatMap((b) => meilleur?.placees.find((p) => p.id === b.id) ?? []);
}

/** Valeur du champ interpolé en un point (coordonnées du monde), ou nul hors de la grille. */
function valeurChamp(champ: ChampTemperature, wx: number, wy: number): number | null {
  const { val, nx, ny, x0, y0, pas } = champ;
  const fm = (wy - y0) / pas + 1;
  const m0 = Math.floor(fm);
  const fk = (wx - x0) / pas + 1;
  const k0 = Math.floor(fk);
  if (m0 < 1 || m0 > ny - 3 || k0 < 1 || k0 > nx - 3) return null;
  const tx = fk - k0;
  const ty = fm - m0;
  const i = m0 * nx + k0;
  return (val[i] * (1 - tx) + val[i + 1] * tx) * (1 - ty) + (val[i + nx] * (1 - tx) + val[i + nx + 1] * tx) * ty;
}

/** Champ interpolé → image (PNG en data:) de la zone `rect` (pixels de l'affiche), un pixel de l'image valant 1/`echelle` pixel. */
function rasteriser(champ: ChampTemperature, vue: Vue, rect: Rect, echelle: number, table: Uint8Array, tableMin: number, tablePas: number): string | null {
  const w = Math.ceil(rect.w * echelle);
  const h = Math.ceil(rect.h * echelle);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(w, h);
  const { val, nx, ny, x0, y0, pas } = champ;
  for (let py = 0; py < h; py++) {
    const wy = (rect.y + (py + 0.5) / echelle - vue.ty) / vue.echelle;
    const fm = (wy - y0) / pas + 1;
    const m0 = Math.floor(fm);
    if (m0 < 1 || m0 > ny - 3) continue;
    const ty = fm - m0;
    for (let px = 0; px < w; px++) {
      const wx = (rect.x + (px + 0.5) / echelle - vue.tx) / vue.echelle;
      const fk = (wx - x0) / pas + 1;
      const k0 = Math.floor(fk);
      if (k0 < 1 || k0 > nx - 3) continue;
      const tx = fk - k0;
      const i = m0 * nx + k0;
      const t = (val[i] * (1 - tx) + val[i + 1] * tx) * (1 - ty) + (val[i + nx] * (1 - tx) + val[i + nx + 1] * tx) * ty;
      const idx = Math.max(0, Math.min(table.length / 3 - 1, Math.round((t - tableMin) / tablePas))) * 3;
      const o = (py * w + px) * 4;
      image.data[o] = table[idx];
      image.data[o + 1] = table[idx + 1];
      image.data[o + 2] = table[idx + 2];
      image.data[o + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

/** Deux mesures croisées : deux champs interpolés sur la même grille (positions de −1 à 1), une seule couleur. */
function rasteriserCroise(type: TypeCroise, a: ChampTemperature, b: ChampTemperature, vue: Vue, rect: Rect, echelle: number): string | null {
  const w = Math.ceil(rect.w * echelle);
  const h = Math.ceil(rect.h * echelle);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(w, h);
  const borner = (x: number) => Math.max(-1, Math.min(1, x));
  for (let py = 0; py < h; py++) {
    const wy = (rect.y + (py + 0.5) / echelle - vue.ty) / vue.echelle;
    for (let px = 0; px < w; px++) {
      const wx = (rect.x + (px + 0.5) / echelle - vue.tx) / vue.echelle;
      const u = valeurChamp(a, wx, wy);
      const v = u == null ? null : valeurChamp(b, wx, wy);
      if (u == null || v == null) continue;
      const o = (py * w + px) * 4;
      image.data.set(couleurCroise(type, borner(u), borner(v)), o);
      image.data[o + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

/** Valeurs de la grille SIM de Météo-France (carrés de 8 km) dessinées par l'affiche. */
interface GrilleSim {
  x: number[];
  y: number[];
  valeur: (maille: number) => number | null;
}

/** Mailles SIM colorées → image (PNG en data:) de la zone `rect` ; une bande autour des mailles du bord couvre la côte et les frontières. */
function dessinerMailles(m: GrilleSim, vue: Vue, rect: Rect, echelle: number, pal: PaletteAffiche): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(rect.w * echelle);
  canvas.height = Math.ceil(rect.h * echelle);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const connues = new Set(m.x.map((x, i) => `${x},${m.y[i]}`));
  const peindre = (i: number, r: number) => {
    const v = m.valeur(i);
    ctx.fillStyle = v == null ? '#cfcdc6' : `rgb(${pal.rvb(v).join(',')})`;
    ctx.strokeStyle = ctx.fillStyle;
    ctx.beginPath();
    for (const [lon, lat] of coinsMaille(m.x[i], m.y[i], r)) {
      const p = versEcran(versMonde(lat, lon), vue);
      ctx.lineTo((p.x - rect.x) * echelle, (p.y - rect.y) * echelle);
    }
    ctx.closePath();
    ctx.fill();
    // Bord repassé : pas de fil clair entre deux carrés voisins.
    ctx.stroke();
  };
  // Hors du cadre : rien à dessiner.
  const utiles = m.x.flatMap((x, i) => {
    const [lon, lat] = coinsMaille(x, m.y[i], 0)[0];
    const p = versEcran(versMonde(lat, lon), vue);
    const marge = 24 * vue.echelle;
    return p.x > rect.x - marge && p.x < rect.x + rect.w + marge && p.y > rect.y - marge && p.y < rect.y + rect.h + marge ? [i] : [];
  });
  const bord = utiles.filter((i) => [[80, 0], [-80, 0], [0, 80], [0, -80]].some(([u, v]) => !connues.has(`${m.x[i] + u},${m.y[i] + v}`)));
  for (const r of [200, 120]) for (const i of bord) peindre(i, r);
  for (const i of utiles) peindre(i, 40);
  return canvas.toDataURL('image/png');
}

function Flocon({ couleur, taille }: { couleur: string; taille: number }) {
  return (
    <svg viewBox="-10 -10 20 20" width={taille} height={taille} aria-hidden style={{ flex: 'none' }}>
      <g stroke={couleur} strokeWidth={1.9} strokeLinecap="round" fill="none">
        {[0, 60, 120].map((a) => (
          <g key={a} transform={`rotate(${a})`}>
            <path d="M0 -9 L0 9" />
            <path d="M-2.6 -6.6 L0 -4.4 L2.6 -6.6" />
            <path d="M-2.6 6.6 L0 4.4 L2.6 6.6" />
          </g>
        ))}
      </g>
    </svg>
  );
}

const hexVersRvb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
};

/** Mesures de la mise en page réelle (pixels de l'affiche), pour le contrôle qualité. */
interface Mesures {
  entete: Rect;
  pied: Rect;
  titreLignes: number;
  titreDeborde: boolean;
  sousDeborde: boolean;
  piedDeborde: boolean;
  logoHauteur: number;
}

const rectDe = (el: HTMLElement): Rect => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
/** « à 15h00 », ou « au lendemain 2h00 » une fois minuit passé (vidéo heure par heure de la veille). */
const jusquaVeille = (debut: string, jusqua: string) => {
  const jour = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  return `${jour(jusqua) === jour(debut) ? 'à' : 'au lendemain'} ${heureParis(jusqua)}`;
};

/**
 * Titre et sous-titre de l'affiche de la veille (pluie, rafales, soleil), d'après les relevés : la valeur la plus forte et sa station,
 * puis un chiffre de contexte. Le titre « observé » par défaut ; une même autre formulation pour les trois autres styles.
 */
function propositionsVeille(g: GrandeurVeille, stations: ReleveTemperature[], altMax: number, lieu: string, debut: string, jusqua: string, aujourdhui: boolean, avecDep: boolean, fmt: (v: number) => string, complete = true, heureSeule = false): Propositions | null {
  const base = stations.filter((s) => (s.alt ?? 0) <= altMax).sort((a, b) => b.v - a.v);
  if (base.length < 5) return null;
  const top = base[0];
  const dep = DEPARTEMENTS_FR[top.dep];
  // Le département seulement si le titre reste court (deux lignes) : « Aix en Provence (Bouches-du-Rhône) » le ferait passer à trois.
  const ou = aLieu(`${nomPropre(top.nom)}${avecDep && dep && nomPropre(top.nom).length + dep.length <= 24 ? ` (${dep})` : ''}`);
  const u = INFOS_VEILLE[g].unite;
  // Image d'une heure seule (vidéo « chaque heure ») : l'heure en tête du titre, le jour dans le sous-titre.
  const heure = `de ${heureParis(debut)} à ${heureParis(jusqua)}`;
  // Vidéo heure par heure de la veille : la journée s'arrête à l'heure de l'image.
  const periode = heureSeule ? jourCourt(debut) : aujourdhui ? `de 0h00 à ${heureParis(jusqua)}` : complete ? `du ${jourCourt(debut)}, ${heureParis(debut)}, au lendemain ${heureParis(debut)}` : `du ${jourCourt(debut)}, ${heureParis(debut)}, ${jusquaVeille(debut, jusqua)}`;
  /** « hier » ou « aujourd'hui » dans le titre (l'heure, pour une heure seule). */
  const quand = heureSeule ? heure : aujourdhui ? 'aujourd’hui' : 'hier';
  const n = (seuil: number) => base.filter((s) => s.v >= seuil).length;
  // Titre par défaut : ce qui est observé (et où, hors France entière), puis la valeur la plus forte et son lieu.
  const sujet = heureSeule
    ? `${g === 'pluie' ? 'Pluie' : 'Rafales'} ${heure}`
    : aujourdhui
    ? g === 'pluie'
      ? 'Pluie de la journée'
      : 'Rafales de la journée'
    : g === 'pluie'
      ? 'Pluie observée'
      : g === 'rafales'
        ? 'Rafales observées'
        : 'Ensoleillement observé';
  // Une heure seule : la zone passe dans le sous-titre, l'heure tient seule sur la première ligne.
  const entete = lieu === 'en France' || heureSeule ? sujet : `${sujet} ${lieu}`;
  const lieuTop = aLieu(`${nomPropre(top.nom)}${avecDep && dep ? ` (${dep})` : ''}`);
  const sec = g === 'pluie' && top.v < 1;
  const extreme = g === 'pluie' ? 'Le plus arrosé' : g === 'rafales' ? 'La plus forte' : 'Le plus ensoleillé';
  const titreObserve = `${entete}\n${sec ? `[Temps sec] : pas plus de ${fmt(top.v)} ${u}` : `${extreme} : [${fmt(top.v)} ${u}] ${lieuTop}`}`;
  let p: { titre: string; sous: string };
  if (g === 'pluie') {
    p =
      top.v < 1
        ? { titre: `${heureSeule ? `${heure.replace(/^d/, 'D')}` : aujourdhui ? 'Aujourd’hui' : 'Hier'}, [temps sec] ${lieu}`, sous: `Pas plus de ${fmt(top.v)} ${u} relevés ${heureSeule ? `${heure}, ${periode}` : periode}` }
        : { titre: `Jusqu’à [${fmt(top.v)} ${u}] de pluie ${quand} ${ou}`, sous: `${n(1)} station${n(1) > 1 ? 's' : ''} sur ${base.length} à 1 ${u} ou plus ${lieu}, ${periode}` };
  } else if (g === 'rafales') {
    const fortes = n(80);
    p = { titre: `Rafales jusqu’à [${fmt(top.v)} ${u}] ${quand} ${ou}`, sous: fortes ? `${fortes} station${fortes > 1 ? 's' : ''} à 80 ${u} ou plus ${lieu}, ${periode}` : heureSeule ? `Relevés de ${base.length} stations ${lieu}, ${periode}` : `Rafales maximales relevées ${lieu}, ${periode}` };
  } else {
    const moyenne = base.reduce((a, s) => a + s.v, 0) / base.length;
    p = { titre: `Jusqu’à [${fmt(top.v)} ${u}] de soleil hier ${ou}`, sous: `En moyenne ${fmt(moyenne)} ${u} ${lieu}, ${periode}` };
  }
  const observees = { titre: titreObserve, sous: sec ? `Relevés ${heureSeule ? `${heure}, ${periode}` : periode}` : p.sous };
  return { observees, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: `la grandeur observée, puis la valeur la plus forte ${heureSeule ? 'de l’heure' : aujourdhui ? 'de la journée' : 'de la veille'}` };
}

/** Dates de début et de fin d'une période (`unAn` : un an au plus) ; la carte n'est relue qu'une fois les deux dates choisies et validées. */
function ChoixDates({ cumul, choisir, unAn, hiver }: { cumul: CumulPluie | undefined; choisir: (du: string, au: string) => void; unAn?: boolean; /** Deux dates d'un même hiver, du 1er octobre au 31 mars. */ hiver?: boolean }) {
  const [connu, setConnu] = useState(cumul);
  const [du, setDu] = useState('');
  const [au, setAu] = useState('');
  useEffect(() => {
    if (!cumul) return;
    setConnu(cumul);
    setDu(cumul.du);
    setAu(cumul.au);
  }, [cumul]);
  const longue = !!unAn && !!du && !!au && joursEntre(du, au) > 365;
  const horsHiver = !!hiver && !!du && !!au && (saisonDe(du) !== saisonDe(au) || [du, au].some((d) => d.slice(5) > '03-31' && d.slice(5) < '10-01'));
  const pret = !!connu && !!du && !!au && du <= au && du >= connu.min && au <= connu.max && !longue && !horsHiver;
  return (
    <form
      className="flex flex-wrap items-end gap-2 text-sm font-medium"
      onSubmit={(e) => {
        e.preventDefault();
        if (pret) choisir(du, au);
      }}
    >
      <label>
        <span className="mb-1 block">Du</span>
        <input type="date" value={du} min={connu?.min} max={connu?.max} onChange={(e) => setDu(e.target.value)} className={selectBarre} />
      </label>
      <label>
        <span className="mb-1 block">Au (inclus)</span>
        <input type="date" value={au} min={connu?.min} max={connu?.max} onChange={(e) => setAu(e.target.value)} className={selectBarre} />
      </label>
      <button type="submit" disabled={!pret} className="rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold hover:border-brand disabled:opacity-50">
        Afficher ces dates
      </button>
      {longue && <span className="pb-1.5 text-xs font-normal text-muted">Un an au plus.</span>}
      {horsHiver && <span className="pb-1.5 text-xs font-normal text-muted">Un seul hiver, du 1er octobre au 31 mars.</span>}
    </form>
  );
}

/** Un mois, une saison ou une année en entier, depuis 1959 ; la carte n'est relue qu'une fois le choix validé. */
function ChoixPeriodeEntiere({ rapport, choisir }: { rapport: RapportJamais | undefined; choisir: (du: string, au: string) => void }) {
  const [max, setMax] = useState('');
  const [id, setId] = useState('');
  const [annee, setAnnee] = useState(0);
  useEffect(() => {
    if (!rapport) return;
    setMax(rapport.max);
    const p = periodeEntiere(rapport);
    // Autre période affichée : le dernier mois entier est proposé.
    const veille = ajouterJours(`${rapport.max.slice(0, 7)}-01`, -1);
    setId(p?.id ?? `${veille.slice(5, 7)}-${veille.slice(5, 7)}`);
    setAnnee(Number((p ? rapport.au : veille).slice(0, 4)));
  }, [rapport]);
  const { du, au } = id ? bornesEntieres(id, annee) : { du: '', au: '' };
  const pret = !!du && du <= max && du >= DEBUT_JAMAIS;
  return (
    <form
      className="flex flex-wrap items-end gap-2 text-sm font-medium"
      onSubmit={(e) => {
        e.preventDefault();
        if (pret) choisir(du, au < max ? au : max);
      }}
    >
      <label>
        <span className="mb-1 block">Mois, saison ou année</span>
        <select value={id} disabled={!max} onChange={(e) => setId(e.target.value)} className={selectBarre}>
          {PERIODES_ENTIERES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nom === 'année' ? 'Année entière' : enCapitale(p.nom)}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="sr-only">Année</span>
        <select value={annee} disabled={!max} onChange={(e) => setAnnee(Number(e.target.value))} className={selectBarre}>
          {Array.from({ length: max ? Number(max.slice(0, 4)) - 1958 : 0 }, (_, i) => Number(max.slice(0, 4)) - i).map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={!pret} className="rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold hover:border-brand disabled:opacity-50">
        Afficher
      </button>
    </form>
  );
}

/** Jour de la carte des sols : la carte n'est relue qu'une fois la date choisie et validée. */
function ChoixJour({ sols, choisir }: { sols: RapportSols | undefined; choisir: (jour: string) => void }) {
  const [connu, setConnu] = useState(sols);
  const [jour, setJour] = useState('');
  useEffect(() => {
    if (!sols) return;
    setConnu(sols);
    setJour(sols.jour);
  }, [sols]);
  const pret = !!connu && !!jour && jour >= connu.min && jour <= connu.max;
  return (
    <form
      className="flex flex-wrap items-end gap-2 text-sm font-medium"
      onSubmit={(e) => {
        e.preventDefault();
        if (pret) choisir(jour);
      }}
    >
      <label>
        <span className="mb-1 block">Jour, depuis 1959</span>
        <input type="date" value={jour} min={connu?.min} max={connu?.max} onChange={(e) => setJour(e.target.value)} className={selectBarre} />
      </label>
      <button type="submit" disabled={!pret} className="rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold hover:border-brand disabled:opacity-50">
        Afficher ce jour
      </button>
    </form>
  );
}
/** Heures de froid : période de l'hiver en cours ou d'un autre depuis 2010-2011, du 1er octobre au 31 mars. */
function ChoixFroid({ froid, choisir, bouton }: { froid: HeuresFroid | undefined; choisir: (periode: string) => void; bouton: (actif: boolean) => string }) {
  const [f, setF] = useState(froid);
  useEffect(() => {
    if (froid) setF(froid);
  }, [froid]);
  const periodes = f ? (['auto', 'octobre', 'dernier'] as const).map((id) => ({ id, ...bornesFroid(id, f.max) })) : [];
  const jour = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/^1 /, '1er ');
  return (
    <>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Période">
        {periodes.filter((b, i) => periodes.findIndex((x) => x.du === b.du && x.au === b.au) === i).map((b) => (
          <button key={b.id} type="button" aria-pressed={f!.du === b.du && f!.au === b.au} onClick={() => choisir(b.id)} className={bouton(f!.du === b.du && f!.au === b.au)}>
            {b.id === 'dernier' ? `Hiver ${b.du.slice(0, 4)}-${b.au.slice(0, 4)}` : `Depuis le ${jour(b.du)} ${b.du.slice(0, 4)}`}
          </button>
        ))}
        {([[-1, 'Un an plus tôt'], [1, 'Un an plus tard']] as const).map(([pas, texte]) => {
          const b = f && decalerPeriode(f, pas);
          return (
            <button key={pas} type="button" disabled={!b || saisonDe(b.du) < PREMIER_HIVER || b.au > f!.max} onClick={() => choisir(`${b!.du}_${b!.au}`)} className={`${bouton(false)} disabled:opacity-50`}>
              {texte}
            </button>
          );
        })}
      </div>
      <ChoixDates cumul={f} hiver choisir={(du, au) => choisir(`${du}_${au}`)} />
    </>
  );
}
/** Nappes : la dernière dizaine de jours connue, la même un mois ou un an plus tôt, ou celle qui contient une date depuis 1990. */
function ChoixNappes({ nappes, choisir, bouton }: { nappes: EtatNappes | undefined; choisir: (periode: string) => void; bouton: (actif: boolean) => string }) {
  const [e, setE] = useState(nappes);
  const [date, setDate] = useState('');
  useEffect(() => {
    if (!nappes) return;
    setE(nappes);
    setDate(nappes.du);
  }, [nappes]);
  if (!e) return null;
  const derniere: [number, number] = [Number(e.max.slice(0, 4)), (Number(e.max.slice(5, 7)) - 1) * 3 + (e.max.endsWith('-10') ? 0 : e.max.endsWith('-20') ? 1 : 2)];
  const raccourcis = (['auto', 'mois', 'an'] as const).map((id) => ({ id, au: bornesDizaine(...dizaineDemandee(id, derniere)).au }));
  const decaler = (pas: number) => bornesDizaine(e.annee + pas, e.k);
  return (
    <>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Période">
        {raccourcis.map((r) => (
          <button key={r.id} type="button" aria-pressed={e.au === r.au} onClick={() => choisir(r.id)} className={bouton(e.au === r.au)}>
            {{ auto: 'Derniers jours connus', mois: 'Un mois avant', an: 'Un an avant' }[r.id]}
          </button>
        ))}
        {([[-1, 'Année précédente'], [1, 'Année suivante']] as const).map(([pas, texte]) => {
          const b = decaler(pas);
          return (
            <button key={pas} type="button" disabled={b.du < `${PREMIERE_NAPPES}` || b.au > e.max} onClick={() => choisir(b.du)} className={`${bouton(false)} disabled:opacity-50`}>
              {texte}
            </button>
          );
        })}
      </div>
      <form
        className="flex flex-wrap items-end gap-2 text-sm"
        onSubmit={(x) => {
          x.preventDefault();
          if (date) choisir(date);
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Une autre date, depuis {PREMIERE_NAPPES}</span>
          <input type="date" value={date} min={e.min} max={e.max} onChange={(x) => setDate(x.target.value)} className="rounded-lg border border-border bg-surface px-2 py-1.5" />
        </label>
        <button type="submit" disabled={!date || date < e.min || date > e.max} className="rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold hover:border-brand disabled:opacity-50">
          Afficher ces jours
        </button>
      </form>
    </>
  );
}
/** Jours dont on parle encore ; valeurs vérifiées dans ces mêmes relevés le 25 décembre 2026. */
const JOURS_MARQUANTS: [jour: string, mesure: MesurePasse, nom: string][] = [
  ['2020-01-21', 'rr', '21 janvier 2020 : tempête Gloria, pluie en Roussillon'],
  ['2019-06-28', 'tx', '28 juin 2019 : 46°C dans l’Hérault'],
  ['2014-11-29', 'rr', '29 novembre 2014 : pluie en Roussillon et dans l’Aude'],
  ['2012-02-12', 'tn', '12 février 2012 : vague de froid'],
  ['2003-08-12', 'tx', '12 août 2003 : la canicule'],
  ['2002-09-08', 'rr', '8 septembre 2002 : inondations du Gard'],
  ['1999-11-12', 'rr', '12 novembre 1999 : inondations de l’Aude'],
  ['1987-01-12', 'tx', '12 janvier 1987 : gel toute la journée'],
  ['1986-10-13', 'rr', '13 octobre 1986 : pluie en Roussillon'],
  ['1985-01-09', 'tn', '9 janvier 1985 : le grand froid'],
  ['1968-01-13', 'tn', '13 janvier 1968 : −36,7°C à Mouthe'],
  ['1965-10-09', 'rr', '9 octobre 1965 : pluie à Perpignan'],
  ['1956-02-10', 'tn', '10 février 1956 : le grand froid'],
  ['1947-07-28', 'tx', '28 juillet 1947 : forte chaleur'],
  ['1940-10-17', 'rr', '17 octobre 1940 : l’aiguat, inondations du Roussillon'],
  ['1929-02-14', 'tn', '14 février 1929 : vague de froid'],
  ['1911-08-09', 'tx', '9 août 1911 : l’été brûlant'],
];

/** Choix de la carte d'un jour passé : la mesure, la date, le même jour des années d'avant, et quelques jours marquants. */
function ChoixJourPasse({ passe, mesure, choisirMesure, choisir, bouton }: { passe: JourPasse | undefined; mesure: MesurePasse; choisirMesure: (m: MesurePasse) => void; choisir: (jour: string) => void; bouton: (actif: boolean) => string }) {
  // Pendant le chargement, les derniers réglages restent affichés.
  const [p, setP] = useState(passe);
  const [date, setDate] = useState('');
  useEffect(() => {
    if (!passe) return;
    setP(passe);
    setDate(passe.jour);
  }, [passe]);
  const valide = !!p && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= p.min && date <= p.max;
  const pas = (jour: string, texte: string) => (
    <button key={texte} type="button" disabled={!p || jour < p.min || jour > p.max} onClick={() => choisir(jour)} className={`${bouton(false)} disabled:opacity-50`}>
      {texte}
    </button>
  );
  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mesure">
        {MESURES_PASSE.map((m) => (
          <button key={m.id} type="button" aria-pressed={mesure === m.id} onClick={() => choisirMesure(m.id)} className={bouton(mesure === m.id)}>
            {m.nom}
          </button>
        ))}
      </div>
      <form
        className="flex flex-wrap items-end gap-x-3 gap-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valide) choisir(date);
        }}
      >
        <label className="text-sm font-medium">
          <span className="mb-1 block">Jour{p ? ` (depuis ${p.min.slice(0, 4)})` : ''}</span>
          <input type="date" value={date} min={p?.min} max={p?.max} onChange={(e) => setDate(e.target.value)} className={selectBarre} />
        </label>
        <button type="submit" disabled={!valide || date === p?.jour} className={`${bouton(true)} disabled:opacity-50`}>
          Voir ce jour
        </button>
        <label className="max-w-full text-sm font-medium">
          <span className="mb-1 block">Jours marquants</span>
          <select
            value=""
            onChange={(e) => {
              const j = JOURS_MARQUANTS[Number(e.target.value)];
              choisirMesure(j[1]);
              choisir(j[0]);
            }}
            className={`${selectBarre} max-w-full`}
          >
            <option value="" disabled>
              Choisir…
            </option>
            {JOURS_MARQUANTS.map(([jour, , nom], i) => (
              <option key={`${jour}${nom}`} value={i}>
                {nom}
              </option>
            ))}
          </select>
        </label>
      </form>
      {p && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Le même jour, plus tôt">
          <span className="text-sm font-medium">Aujourd’hui, il y a :</span>
          {[1, 5, 10, 20, 30, 40, 50, 70, 100].map((n) => {
            const jour = memeJour(p.aujourdhui, n);
            return jour < p.min ? null : (
              <button key={n} type="button" aria-pressed={p.jour === jour} onClick={() => choisir(jour)} className={bouton(p.jour === jour)}>
                {n} an{n > 1 ? 's' : ''}
              </button>
            );
          })}
        </div>
      )}
      {p && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Avancer ou reculer">
          {pas(ajouterJours(p.jour, -1), '◀ Jour d’avant')}
          {pas(ajouterJours(p.jour, 1), 'Jour d’après ▶')}
          {pas(memeJour(p.jour, 1), 'Un an plus tôt')}
          {pas(memeJour(p.jour, -1), 'Un an plus tard')}
        </div>
      )}
    </div>
  );
}

/** Raccourcis de la carte des sols : le dernier jour connu, ou le même jour plus tôt (en jours). */
const JOURS_SOLS: [string, number][] = [['Dernier jour connu', 0], ['7 jours avant', 7], ['30 jours avant', 30], ['90 jours avant', 90], ['Il y a un an', 365]];

interface Props {
  logoId: string;
  /** Début du nom du fichier exporté. */
  nomFichier: string;
  /**
   * Affiche de la veille (onglet « Hier » d'Actu) : maximales (tx) ou minimales (tn) d'hier, ou pluie, rafales ou ensoleillement
   * de la dernière journée climatologique close. Sans choix de carte ni de jour.
   */
  veille?: 'tx' | 'tn' | GrandeurVeille;
  /** Carte du jour imposée par le menu d'Actu (en direct, maxi ou mini d'aujourd'hui) : sans boutons de carte ni de jour. */
  carteDuJour?: ModeTemperature;
  /** Pluie ou rafales de la journée en cours, depuis minuit (onglet « Aujourd'hui » d'Actu) : sans boutons de carte ni de jour. */
  grandeurDuJour?: 'pluie' | 'rafales';
  /**
   * Avec `grandeurDuJour` : l'affiche animée heure par heure (carte « Rafales heure par heure »). Elle se lit dans la page ; la journée
   * (aujourd'hui ou hier) et les couleurs (la valeur de chaque heure, ou la plus forte depuis le début) se choisissent au-dessus.
   */
  animation?: boolean;
  /** Maxi ou mini du mois, ou records de climatologie d'un mois ou d'un jour (Actu) : la période se choisit au-dessus de l'affiche. */
  bilan?: { type: TypeBilan; mode: 'maxi' | 'mini' };
  /** Pluie additionnée entre deux dates (Actu) : la période se choisit au-dessus de l'affiche. */
  pluieTotale?: boolean;
  /** Pluie totale : durée montrée d'abord (« 30j » sinon). */
  dureePluie?: string;
  /** Écart à la normale 1991-2020 (Actu) : la veille ou le mois en cours pour commencer, la période et la mesure se choisissent au-dessus. */
  ecart?: 'hier' | 'mois';
  /** Variation de la température sur 24 heures (Actu) : la dernière heure relevée comparée à la même heure la veille. */
  variation?: boolean;
  /** Nombre de jours depuis le dernier gel (Actu), station par station. */
  sansGel?: boolean;
  /** Nombre de jours depuis la dernière pluie (Actu), station par station. */
  sansPluie?: boolean;
  /** Heures à moins de 7,2°C depuis l'automne, pour les vergers (Actu), station par station : la période se choisit au-dessus de l'affiche. */
  froid?: boolean;
  /** Niveau des nappes (Actu), puits par puits : la date et la vue (niveau, évolution) se choisissent au-dessus de l'affiche. */
  nappes?: boolean;
  /** Énergie solaire reçue au sol (Actu) : la période et la vue (écart, énergie) se choisissent au-dessus de l'affiche ; une étoile par record. */
  solaire?: boolean;
  /** Carte d'un jour passé (Actu) : la date et la mesure (maximales, minimales, pluie, soleil) se choisissent au-dessus de l'affiche. */
  jourPasse?: boolean;
  /** Deux mesures croisées (Actu) : température et pluie depuis 1959, ou humidité des sols et pluie à venir. */
  croise?: TypeCroise;
  /** Risque de verglas de la nuit et heures à risque (Actu), d'après les prévisions de Météo-France : la nuit se choisit au-dessus de l'affiche. */
  verglas?: boolean;
  /** Durée de soleil prévue le week-end (Actu), d'après ARPEGE ou le CEP : samedi, dimanche ou les deux se choisissent au-dessus de l'affiche. */
  soleilPrevu?: boolean;
  /** Pluie par rapport à la normale 1991-2020, sur la grille SIM de 8 km (Actu) : la période se choisit au-dessus de l'affiche. */
  pluieNormale?: boolean;
  /** Humidité des sols, sur la même grille (Actu) : le jour et la vue (humidité, écart, rareté) se choisissent au-dessus de l'affiche. */
  sols?: boolean;
  /** Humidité des sols : vue ouverte d'abord (« classes » : plus sec ou plus humide que la normale, pour « Sols plus secs que la normale »). */
  vueSolsDepart?: VueSols;
  /** Du jamais vu depuis… (Actu) : la pluie ou la température d'une période, comparée aux mêmes dates depuis 1959, sur la même grille. */
  jamais?: MesureJamais;
  /** Du jamais vu depuis… : période ouverte d'abord (le mois par défaut, ou « annee-auto »). */
  periodeJamais?: string;
  /** Bilan d'un mois, d'une saison ou d'une année depuis 1959 (avec `jamais`) : température et pluie dans le titre, écart à la normale sur la carte. */
  bilanPasse?: boolean;
  /** Zone choisie ailleurs sur la page (Studio Presse) ; sinon l'affiche garde la sienne. */
  zoneCommune?: ReturnType<typeof useZone>;
  /** Sous-titre donné par la page : la phrase d'un sujet du Studio Presse (records comptés par la page, donc vérifiés). */
  sousSujet?: string;
  /** Maxi et mini : l'option « Seulement les records » est cochée d'office. */
  recordsCoches?: boolean;
  /** Affiche seule, sans réglages ni contrôle qualité : miniature de la vraie carte (Studio Presse). */
  miniature?: boolean;
}

/**
 * Affiche des températures observées pour les réseaux sociaux, la presse en ligne, les stories et la presse imprimée : la France colorée
 * par les relevés des stations Météo-France interpolés, des bulles aux stations les plus froides et les plus chaudes et aux grandes villes,
 * la légende, un titre en haut à surligner. Trois cartes : la température du moment, la plus haute ou la plus basse de la journée.
 * Un contrôle qualité note l'affiche sur 100 et bloque l'export en cas d'incohérence scientifique majeure.
 */
export default function CarteObsTemperature({ logoId, nomFichier, veille, carteDuJour, grandeurDuJour, animation = false, bilan, pluieTotale, dureePluie = '30j', ecart, variation, sansGel, sansPluie, froid, nappes, solaire, jourPasse, croise, verglas, soleilPrevu, pluieNormale, sols, vueSolsDepart, jamais, periodeJamais = 'auto', bilanPasse, sousSujet, recordsCoches, zoneCommune, miniature }: Props) {
  const [mesurePasse, setMesurePasse] = useState<MesurePasse>('tx');
  /** Pluie, rafales ou soleil de la veille, ou pluie et rafales du jour ; nul pour la température. */
  const grandeur: GrandeurVeille | null = veille && veille !== 'tx' && veille !== 'tn' ? veille : pluieTotale || (jourPasse && mesurePasse === 'rr') ? 'pluie' : jourPasse && mesurePasse === 'sol' ? 'soleil' : (grandeurDuJour ?? null);
  /** Carte imposée par le menu d'Actu : ni boutons de carte ni de jour. */
  const imposee = !!(veille || carteDuJour || grandeurDuJour || bilan || pluieTotale || ecart || variation || sansGel || sansPluie || froid || nappes || solaire || jourPasse || verglas || soleilPrevu || pluieNormale || sols || jamais || croise);
  /** Écart à une référence, humidité des sols, comparaison aux autres années : ni flocon, ni réglage propre aux températures. */
  /** Nombre de jours depuis le dernier gel ou la dernière pluie. */
  const duree = !!(sansGel || sansPluie);
  /** Jours de gel : des jours comptés sur la période, au lieu d'une pluie ou d'une température. */
  const joursComptes = estComptee(jamais);
  const chaleur = jamais === 'chaud';
  /** Pluie moins évaporation : une carte à part, en mm au-dessus ou au-dessous de zéro. */
  const eau = jamais === 'eau';
  const relatif = !!(croise || ecart || variation || duree || froid || nappes || solaire || verglas || soleilPrevu || pluieNormale || sols || jamais);
  const [vueSolaire, setVueSolaire] = useState<VueSolaire>('ecart');
  const [vueNappes, setVueNappes] = useState<VueNappes>('niveau');
  const [vueFroid, setVueFroid] = useState<VueFroid>('nombre');
  /** Carte sur la grille SIM (carrés de 8 km), sans stations. */
  const surGrille = !!(pluieNormale || sols || jamais || croise);
  const [vueSols, setVueSols] = useState<VueSols>(vueSolsDepart ?? 'humidite');
  // « Sécheresse des sols » et « Sols plus secs que la normale » sont la même affiche, ouverte sur deux vues : passer de l'une à l'autre change la vue.
  useEffect(() => setVueSols(vueSolsDepart ?? 'humidite'), [vueSolsDepart]);
  const [mesureJamais, setMesureJamais] = useState<MesureJamais>(jamais ?? 'pluie');
  const [vueJamais, setVueJamais] = useState<VueJamais>(joursComptes || eau ? 'nombre' : bilanPasse ? 'ecart' : 'depuis');
  /** Valeurs signées (« +12 »). */
  const signe = !!(ecart || variation || pluieNormale || (sols && vueSols === 'ecart') || (froid && vueFroid === 'ecart') || (nappes && vueNappes === 'mois') || (solaire && vueSolaire === 'ecart') || (jamais && vueJamais === 'ecart') || (eau && vueJamais === 'nombre'));
  /** Mois ou jour demandé ; vide : celui en cours. */
  const [periode, setPeriode] = useState(variation ? '24h' : croise === 'sols' ? '3' : solaire ? 'janv' : croise || froid || nappes || jourPasse ? 'auto' : jamais ? periodeJamais : pluieTotale ? dureePluie : pluieNormale ? (new Date().getDate() > 9 ? 'mois' : '30j') : ecart === 'mois' ? moisObserves(Date.now() - 86_400_000)[0].id : '');
  const [mesureEcart, setMesureEcart] = useState<MesureEcart>('moy');
  /** Écart à la normale : les températures relevées sont écrites à côté des écarts. */
  const [avecReleves, setAvecReleves] = useState(true);
  const infoVeille = grandeur ? INFOS_VEILLE[grandeur] : null;
  const unite = croise ? (croise === 'temps' ? '°C' : 'mm') : solaire ? (vueSolaire === 'ecart' ? '%' : 'kWh/m²') : nappes ? (vueNappes === 'mois' ? 'cm' : 'sur 100') : joursComptes ? 'jours' : eau ? 'mm' : jamais ? (mesureJamais !== 'pluie' ? '°C' : vueJamais === 'ecart' ? '%' : 'mm') : surGrille ? '%' : verglas ? 'sur 4' : soleilPrevu || froid ? 'h' : duree ? 'jours' : (infoVeille?.unite ?? '°C');
  /** Valeur affichée : une décimale (température, pluie, soleil), entière pour les rafales. */
  const fmt = (v: number) => (pluieTotale ? formatMm(v) : pluieNormale ? pourcentSigne(v) : ecart || variation ? ecartSigne(v) : infoVeille?.decimales === 0 ? String(Math.round(v)) : nombre(v));
  /** Valeur d'une bulle ou d'une ville, ce qui la suit (l'unité, ou « plus sec » après un rang) et ce qui la précède (« depuis » 2015). */
  const ecrire = (v: number, moment?: string): [string, string, string?] => (croise ? ecrireCroise(croise, v) : verglas ? ecrireVerglas(v, moment) : soleilPrevu ? [String(v), 'h'] : froid ? ecrireFroid(vueFroid, v) : solaire ? ecrireSolaire(vueSolaire, v) : nappes ? ecrireNappe(vueNappes, v) : releves?.sansPluie ? ecrireSec(v) : releves?.sansGel ? ecrireGel(v) : sols ? ecrireSols(vueSols, v, releves?.sols?.annees ?? 1) : releves?.jamais ? ecrireJamais(vueJamais, v, releves.jamais) : [fmt(v), unite]);
  const zonePropre = useZone(veille ? 'obs-affiche-veille-zone' : 'obs-affiche-zone');
  const zoneEtat = zoneCommune ?? zonePropre;
  // Villes importantes choisies pour la zone (vide : Paris et Lyon en bulle, noms automatiques).
  const choixVilles = useVillesChoisies(useMemo(() => codesDeLaZone(zoneEtat.zone), [zoneEtat.zone]));
  const choisiesZone = choixVilles.villes;
  const [formatId, setFormatId] = useState<IdFormat>('4x5');
  const [largeurCm, setLargeurCm] = useState(15);
  const [modeChoisi, setMode] = useState<ModeTemperature>(bilan ? bilan.mode : veille === 'tn' ? 'mini' : veille || grandeurDuJour || pluieTotale || (relatif && !variation && !duree && !froid && !nappes && !solaire) ? 'maxi' : carteDuJour ?? 'direct');
  const mode: ModeTemperature = jourPasse ? (mesurePasse === 'tn' ? 'mini' : 'maxi') : modeChoisi;
  const [jour, setJour] = useState<0 | -1>(veille || jourPasse || pluieTotale || (relatif && !variation && !duree && !froid && !nappes && !solaire) ? -1 : 0);
  /** Affiche animée : couleurs de chaque heure ou la plus forte depuis le début ; relevés heure par heure chargés ; heure montrée ; lecture. */
  const [sorteHeures, setSorteHeures] = useState<SorteHeures>('chaque');
  const [anim, setAnim] = useState<{ json: ReponseTemperature; sorte: SorteHeures } | null>(null);
  const [heureVue, setHeureVue] = useState(0);
  const [lecture, setLecture] = useState(false);
  /** L'heure a été choisie (curseur, lecture) : elle ne suit plus la zone. */
  const heureChoisie = useRef(false);
  /** Maximales : journée de 6 h UTC à 6 h UTC (journée climatologique de Météo-France, par défaut) ou de 0 h à 24 h. */
  const [journee, setJournee] = useState<JourneeTemperature>('6-6');
  const parametreJournee = !grandeur && !bilan && !relatif && !jourPasse && mode === 'maxi' && journee === '6-6' ? '&journee=6-6' : '';
  const urlDonnees = (j: 0 | -1) =>
    jourPasse ? `/api/carte-meteo/observations-temperature/?passe=${periode}&mesure=${mesurePasse}` : croise ? `/api/carte-meteo/observations-temperature/?croise=${croise}&periode=${periode}` : solaire ? `/api/carte-meteo/observations-temperature/?solaire=${periode}` : nappes ? `/api/carte-meteo/observations-temperature/?nappes=${periode}` : froid ? `/api/carte-meteo/observations-temperature/?froid=${periode}` : verglas ? `/api/carte-meteo/observations-temperature/?verglas=${periode || 'nuit'}` : soleilPrevu ? `/api/carte-meteo/observations-temperature/?soleil=${periode || 'week-end'}` : jamais ? `/api/carte-meteo/observations-temperature/?jamais=${mesureJamais}&periode=${periode}` : sols ? `/api/carte-meteo/observations-temperature/?sols=${periode || 'dernier'}` : pluieNormale ? `/api/carte-meteo/observations-temperature/?mode=pluie&normale=${periode}` : sansPluie ? '/api/carte-meteo/observations-temperature/?depuis=pluie' : sansGel ? '/api/carte-meteo/observations-temperature/?depuis=gel' : variation ? `/api/carte-meteo/observations-temperature/?variation=${periode}` : ecart ? `/api/carte-meteo/observations-temperature/?ecart=${mesureEcart}&periode=${periode}` : pluieTotale ? `/api/carte-meteo/observations-temperature/?mode=pluie&cumul=${periode}` : bilan ? `/api/carte-meteo/observations-temperature/?mode=${bilan.mode}&bilan=${bilan.type}${periode ? `&periode=${periode}` : ''}` : grandeur ? `/api/carte-meteo/observations-temperature/?mode=${grandeur}&jour=${j}` : `/api/carte-meteo/observations-temperature/?mode=${mode}&jour=${j}${parametreJournee}`;
  const [recus, setDonnees] = useState<ReponseTemperature | null>(null);
  /** Énergie solaire : années terminées proposées, gardées quand la période affichée n'en donne pas. */
  const [anneesSolaires, setAnneesSolaires] = useState<number[]>([]);
  useEffect(() => {
    const f = recus?.solaire;
    if (f?.annees.length) setAnneesSolaires(f.annees.filter((a) => a < Number(f.max.slice(0, 4)) || f.max.endsWith('-12-31')));
  }, [recus]);
  /** Heures de froid : l'écart aux dix hivers d'avant remplace le nombre d'heures. */
  const releves = useMemo(() => (recus?.froid && vueFroid === 'ecart' ? { ...recus, stations: stationsFroid(recus.stations, 'ecart') } : recus?.nappes && vueNappes === 'mois' ? { ...recus, stations: stationsNappes(recus.stations, 'mois') } : recus?.solaire && vueSolaire === 'kwh' ? { ...recus, stations: stationsSolaire(recus.stations, 'kwh') } : recus), [recus, vueFroid, vueNappes, vueSolaire]);
  const [sansSecondaires, setSansSecondaires] = useState(false);
  // Choix gardé d'un onglet à l'autre (chaque carte d'Actu a sa propre affiche) et d'une visite à l'autre.
  useEffect(() => {
    try {
      setSansSecondaires(localStorage.getItem('obs-affiche-sans-secondaires') === '1');
    } catch {}
  }, []);
  const choisirSansSecondaires = (oui: boolean) => {
    setSansSecondaires(oui);
    try {
      localStorage.setItem('obs-affiche-sans-secondaires', oui ? '1' : '0');
    } catch {}
  };
  /** Les relevés retenus. Stations secondaires écartées : ni bulle, ni couleur, ni titre. */
  const postes = usePostesManquants(jourPasse ? null : releves);
  /** Communes de la région ou du département, chargées seulement quand un nombre de villes est demandé, ou pour la carte de pluie sur la grille SIM. */
  const [communes, setCommunes] = useState<Awaited<ReturnType<typeof chargerCommunes>> | null>(null);
  /** Pluie par rapport à la normale, humidité des sols : la valeur de chaque maille. */
  const grilleSim = useMemo((): GrilleSim | null => {
    if (releves?.croise) {
      const r = releves.croise;
      const { x, y } = grilleCroise(r);
      return {
        x, y,
        valeur: (i) => {
          const v = valeursCroise(r, i);
          return v && coder(...v);
        },
      };
    }
    if (releves?.rapport) {
      const { x, y, pluie, normale } = releves.rapport.mailles;
      return { x, y, valeur: (i) => ecartPluie(pluie[i], normale[i]) };
    }
    if (releves?.jamais) {
      const { mailles, annees, mesure } = releves.jamais;
      return { x: mailles.x, y: mailles.y, valeur: (i) => valeurJamais(vueJamais, mailles, i, annees, mesure) };
    }
    if (!releves?.sols) return null;
    const { mailles, annees, periodeNormale } = releves.sols;
    return { x: mailles.x, y: mailles.y, valeur: (i) => valeurSols(vueSols, mailles, i, annees, periodeNormale?.annees) };
  }, [releves, vueSols, vueJamais]);
  /** Les villes de la zone, chacune avec la valeur de sa maille. */
  const lieuxSim = useMemo(() => {
    if (!grilleSim) return null;
    const deps = codesDeLaZone(zoneEtat.zone);
    const france = zoneEtat.niveau === 'france';
    const nb = zoneEtat.niveau === 'departement' ? 40 : 8;
    const lieux = lieuxMailles(grilleSim, [
      ...choisiesZone,
      ...VILLES_REPERES.filter((v) => france || deps.includes(v[3])).map(([nom, lat, lon, dep]) => ({ nom, lat, lon, alt: null, dep })),
      ...(france || !communes ? [] : deps.flatMap((dep) => (communes[dep] ?? []).slice(0, nb).map(([nom, lat, lon, alt]) => ({ nom, lat, lon, alt, dep })))),
    ], grilleSim.valeur);
    return croise ? lieux.map((l) => ({ ...l, moment: momentCroise(croise, l.v) })) : lieux;
  }, [grilleSim, zoneEtat.zone, zoneEtat.niveau, choisiesZone, communes, croise]);
  const donnees = useMemo(
    () => (releves && lieuxSim ? { ...releves, stations: lieuxSim } : releves && (sansSecondaires || postes.ajouts.length) ? { ...releves, stations: [...(sansSecondaires ? releves.stations.filter((s) => !s.secondaire) : releves.stations), ...postes.ajouts] } : releves),
    [releves, sansSecondaires, postes.ajouts, lieuxSim],
  );
  const [erreur, setErreur] = useState<string | null>(null);
  /** Maximales ou minimales du jour ou de la veille : option « Seulement les records », de chaleur ou de froid. */
  const familleRecords = mode === 'mini' ? 'cold' : 'heat';
  const recordsPossibles = (mode === 'maxi' || mode === 'mini') && !grandeur && !bilan && !relatif && !jourPasse && !miniature;
  const [seulsRecords, setSeulsRecords] = useState(!!recordsCoches);
  const [choixRecords, setChoixRecords] = useState<ChoixRecords>('tous');
  const [nbRecords, setNbRecords] = useState(10);
  const [joursRecords, setJoursRecords] = useState<JourRecordsPresse[] | null>(null);
  const [erreurRecords, setErreurRecords] = useState(false);
  const recordsDemandes = recordsPossibles && seulsRecords;
  const [essai, setEssai] = useState(0);
  const [nbExtremes, setNbExtremes] = useState(2);
  /** « Aucun extrême » n'a de sens qu'avec des villes choisies. */
  const extremesRetenus = nbExtremes || choisiesZone.length ? nbExtremes : 2;
  const [avecVilles, setAvecVilles] = useState(true);
  /** Affiches d'Actu : nombre de villes affichées avec leur valeur (0 : automatique, les noms seulement). Choix commun à ces affiches, gardé d'une visite à l'autre. */
  const [nbVilles, setNbVilles] = useState(surGrille || nappes || solaire ? 15 : 0);
  /** Pluie par rapport à la normale, sols : les carrés de 8 km des données, ou leur fondu. */
  const [fondu, setFondu] = useState(!!bilanPasse || joursComptes || eau || !!croise);
  useEffect(() => {
    if (!imposee || miniature) return;
    try {
      const n = Number(localStorage.getItem('pluie-totale-villes'));
      if (NB_VILLES.includes(n)) setNbVilles(n);
    } catch {}
  }, [imposee, miniature]);
  const choisirNbVilles = (n: number) => {
    setNbVilles(n);
    try {
      localStorage.setItem('pluie-totale-villes', String(n));
    } catch {}
  };
  // Pluie, rafales et soleil : les stations de montagne comptent (pas de biais d'altitude comme pour la température).
  const [sansMontagne, setSansMontagne] = useState(!grandeur && !surGrille && !soleilPrevu && !froid && !nappes && !solaire);
  const [surlignage, setSurlignage] = useState<'auto' | 'bleu' | 'jaune'>('auto');
  // Couleurs de l'affiche : journal par défaut.
  const [habillageId, setHabillageId] = useState<IdHabillage>('journal');
  const hab = HABILLAGES[habillageId];
  /** Texte d'une bulle : blanc sur teinte sombre, encre de l'habillage sur teinte claire. */
  const encreBulle = (rvb: [number, number, number]) =>
    // Deux mesures : noir franc, seul assez net sur les teintes moyennes.
    croise && contraste([0, 0, 0], rvb) > contraste([255, 255, 255], rvb)
      ? '#000000'
      : // Pluie, rafales, soleil : l'encre la plus contrastée (les orangés du milieu de ces palettes sont mal servis par le seuil de luminance).
    grandeur || relatif || recordsZone
      ? contraste([255, 255, 255], rvb) >= contraste(hexVersRvb(hab.encreSurClair), rvb)
        ? '#ffffff'
        : hab.encreSurClair
      : texteSurRvb(rvb) === '#ffffff'
        ? '#ffffff'
        : hab.encreSurClair;
  const [style, setStyle] = useState<'auto' | StyleTitre>('auto');
  // Textes modifiés à la main ; nuls = texte proposé d'après les relevés.
  const [titreSaisi, setTitreSaisi] = useState<string | null>(null);
  const [sousSaisi, setSousSaisi] = useState<string | null>(null);
  const [piedSaisi, setPiedSaisi] = useState<string | null>(null);
  const [largeurColonne, setLargeurColonne] = useState(800);
  const [enExport, setEnExport] = useState(false);
  /** Export en cours : le renouvellement automatique des relevés attend (la vidéo heure par heure remplace les données un moment). */
  const exportEnCours = useRef(false);
  exportEnCours.current = enExport;
  /** Animation en cours de création (MP4 ou GIF) et son avancement (0 à 1), null hors création. */
  const [creation, setCreation] = useState<{ sortie: SortieVideo; part: number } | null>(null);
  const [erreurExport, setErreurExport] = useState<string | null>(null);
  const [mesures, setMesures] = useState<Mesures | null>(null);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const colonneRef = useRef<HTMLDivElement>(null);
  const carteRef = useRef<HTMLDivElement>(null);
  const enteteRef = useRef<HTMLDivElement>(null);
  const piedRef = useRef<HTMLDivElement>(null);
  const titreRef = useRef<HTMLDivElement>(null);
  const sousRef = useRef<HTMLDivElement>(null);
  const sourceRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);
  const idClip = useId().replace(/:/g, '');
  const altMax = sansMontagne ? 1000 : 5000;
  const mise = MISES.find((m) => m.id === formatId)!;
  const { L, H } = mise;
  const facteur = Math.min(1.25, largeurColonne / L, 1250 / H);

  useEffect(() => {
    const colonne = colonneRef.current;
    if (!colonne) return;
    setLargeurColonne(colonne.clientWidth);
    const observateur = new ResizeObserver(() => setLargeurColonne(colonne.clientWidth));
    observateur.observe(colonne);
    return () => observateur.disconnect();
  }, []);

  // L'âge des relevés se recalcule chaque minute (contrôle qualité).
  useEffect(() => {
    const id = setInterval(() => setMaintenant(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const controleur = new AbortController();
    setErreur(null);
    setDonnees(null);
    setTitreSaisi(null);
    setSousSaisi(null);
    setLecture(false);
    setAnim(null);
    // Affiche animée : tous les relevés heure par heure, puis l'heure la plus venteuse à l'écran.
    fetch(animation ? `${urlDonnees(jour)}&heures=${sorteHeures === 'chaque' ? 'chaque' : '1'}` : urlDonnees(jour), { signal: controleur.signal })
      .then(async (r) => {
        const json = await lireJson<ReponseTemperature & { erreur?: string }>(r).catch(() => null);
        // Requête remplacée entre-temps (changement de carte) : sa réponse ne compte plus.
        if (controleur.signal.aborted) return;
        if (!r.ok || !json?.stations) throw new Error(json?.erreur ?? 'Observations momentanément indisponibles.');
        if (!animation) return setDonnees(json);
        if (!json.heures?.length) throw new Error('Relevés heure par heure indisponibles pour l’instant. Réessayez dans quelques minutes.');
        const k = heureForte(json, sorteHeures);
        heureChoisie.current = false;
        setAnim({ json, sorte: sorteHeures });
        setHeureVue(k);
        setDonnees(imageHeure(json, k, sorteHeures));
      })
      .catch((e: Error) => {
        if (e.name !== 'AbortError' && !controleur.signal.aborted) setErreur(e.message);
      });
    return () => controleur.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, jour, parametreJournee, essai, grandeur, periode, mesureEcart, mesureJamais, mesurePasse, sorteHeures]);

  // Le direct et la journée en cours se renouvellent tout seuls (l'affiche animée garde les relevés lus : « Relire les relevés »).
  useEffect(() => {
    if (jour === -1 || animation || (bilan && bilan.type !== 'mois')) return;
    const id = setInterval(() => {
      if (document.hidden || titreSaisi != null || sousSaisi != null || exportEnCours.current) return;
      fetch(urlDonnees(0))
        .then((r) => (r.ok ? lireJson<ReponseTemperature>(r) : null))
        .then((json) => json?.stations && setDonnees(json))
        .catch(() => {});
    }, 5 * 60_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, jour, parametreJournee, titreSaisi, sousSaisi, grandeur, periode]);

  /** Affiche animée : dernière heure lue, et l'heure `k` à l'écran (curseur, lecture). */
  const derniereHeure = Math.max(0, (anim?.json.heures?.length ?? 1) - 1);
  /** Début de la journée climatologique de la veille, heure de Paris (6 h UTC : 7h00 l'hiver, 8h00 l'été). */
  const heureSixUtc = heureParis(new Date(Math.floor(maintenant / 86_400_000) * 86_400_000 + 6 * 3600_000).toISOString());
  /** « vendredi 1er janvier, de 18h00 à 19h00 », ou « vendredi 1er janvier à 19h00 » (la plus forte depuis le début). */
  const momentAnime = !recus?.jusqua ? '' : recus.heureSeule ? `${jourCourt(recus.debut)}, de ${heureParis(recus.debut)} à ${heureParis(recus.jusqua)}` : `${jourCourt(recus.jusqua)} à ${heureParis(recus.jusqua)}`;
  const montrerHeure = (k: number) => {
    if (!anim) return;
    setHeureVue(k);
    setDonnees(imageHeure(anim.json, k, anim.sorte));
  };
  // Lecture dans la page : une heure toutes les 0,9 seconde, jusqu'à la dernière ; rien pendant un export.
  useEffect(() => {
    if (!lecture || !anim || enExport) return;
    if (heureVue >= derniereHeure) {
      setLecture(false);
      return;
    }
    const id = setTimeout(() => montrerHeure(heureVue + 1), 900);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lecture, heureVue, anim, enExport, derniereHeure]);

  const contoursDep = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { niveau, selection, boite, nomZone, dansZone, lieu } = useZoneAffiche(zoneEtat, contoursDep);
  const vue = useMemo(() => ajusterVue(boite, mise.france, niveau === 'france' ? 0.02 : 0.05), [boite, niveau, mise]);
  const transformation = `translate(${vue.tx} ${vue.ty}) scale(${vue.echelle})`;
  // Verglas : les routes de montagne comptent dans une région ou un département.
  useEffect(() => {
    if (verglas) setSansMontagne(niveau === 'france');
  }, [verglas, niveau]);
  /** Départements de la zone : le territoire coloré par les relevés (les autres restent en fond neutre). */
  const contoursZone = useMemo(() => (niveau === 'france' ? contoursDep : contoursDep.filter((c) => selection.has(c.code))), [contoursDep, selection, niveau]);
  // Textes proposés de nouveau quand la zone change.
  useEffect(() => {
    setTitreSaisi(null);
    setSousSaisi(null);
  }, [zoneEtat.zone, vueSols, vueJamais]);

  /** Une position de l'affiche est-elle sur le territoire (départements) ? */
  const surTerre = useMemo(() => masqueTerre(contoursZone.map((c) => c.d), vue, mise.L, mise.H), [contoursZone, vue, mise]);

  /** Stations de la zone (toutes celles du pays quand c'est la France entière). */
  const stationsZone = useMemo(() => (!donnees || !dansZone ? [] : surGrille ? donnees.stations : donnees.stations.filter((s) => dansZone(s.lat, s.lon))), [donnees, dansZone, surGrille]);
  // Affiche animée : l'heure la plus venteuse de la zone choisie, tant qu'aucune heure n'a été choisie à la main.
  useEffect(() => {
    if (!animation || !anim || !dansZone || heureChoisie.current) return;
    const k = heureForte(anim.json, anim.sorte, (s) => dansZone(s.lat, s.lon));
    if (k !== heureVue) montrerHeure(k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim, dansZone]);
  /** Pluie et normale de toute la zone (moyenne de ses mailles). */
  const bilanZone = useMemo(() => (donnees?.rapport ? bilanPluie(donnees.rapport.mailles, niveau === 'france' ? null : selection) : null), [donnees, niveau, selection]);
  /** Humidité des sols de toute la zone, et sa place parmi toutes les années. */
  const bilanSolsZone = useMemo(() => (donnees?.sols ? bilanSols(donnees.sols, niveau === 'france' ? null : selection) : null), [donnees, niveau, selection]);
  /** Valeur de toute la zone sur la période, et la dernière année comparable. */
  const bilanJamaisZone = useMemo(() => (donnees?.jamais ? bilanJamais(donnees.jamais, niveau === 'france' ? null : selection) : null), [donnees, niveau, selection]);
  /** Deux mesures croisées : la zone, et la part de chacun des quatre cas. */
  const bilanCroiseZone = useMemo(() => (donnees?.croise ? bilanCroise(donnees.croise, niveau === 'france' ? null : selection) : null), [donnees, niveau, selection]);
  /** Période choisie d'une carte depuis 1959. */
  const rapportPeriode: RapportJamais | undefined = releves?.jamais ?? (releves?.croise?.type === 'temps' ? releves.croise.t : undefined);
  /** Bilan depuis 1959 : l'autre mesure (la pluie, ou la température quand la carte montre la pluie), pour le titre. */
  const [autreMesure, setAutreMesure] = useState<RapportJamais | null>(null);
  const autreDemandee = bilanPasse && releves?.jamais ? `${releves.jamais.mesure === 'pluie' ? 'moy' : 'pluie'}&periode=${releves.jamais.du}_${releves.jamais.au}` : '';
  useEffect(() => {
    setAutreMesure(null);
    if (!autreDemandee) return;
    const controleur = new AbortController();
    fetch(`/api/carte-meteo/observations-temperature/?jamais=${autreDemandee}`, { signal: controleur.signal })
      .then((r) => (r.ok ? lireJson<ReponseTemperature>(r) : null))
      .then((j) => !controleur.signal.aborted && setAutreMesure(j?.jamais ?? null))
      .catch(() => {});
    return () => controleur.abort();
  }, [autreDemandee]);
  const autreBilan = useMemo(() => {
    const b = autreMesure && bilanJamais(autreMesure, niveau === 'france' ? null : selection);
    return b ? { r: autreMesure!, b } : null;
  }, [autreMesure, niveau, selection]);
  const pal = useMemo(
    () => (croise ? paletteCroise(donnees?.croise) : solaire ? paletteSolaire(vueSolaire, donnees?.stations.map((s) => s.v) ?? []) : nappes ? PALETTES_NAPPES[vueNappes] : froid ? PALETTES_FROID[vueFroid] : verglas ? PALETTE_VERGLAS : soleilPrevu ? (donnees?.soleil?.jours.length === 1 ? PALETTES_VEILLE.soleil : PALETTE_SOLEIL_2J) : jamais ? paletteJamais(mesureJamais, vueJamais) : sols ? PALETTES_SOLS[vueSols] : pluieTotale ? paletteCumul(seuilsPluie(stationsZone.filter((s) => (s.alt ?? 0) <= altMax).map((s) => s.v))) : pluieNormale ? PALETTE_RAPPORT : grandeur ? PALETTES_VEILLE[grandeur] : sansPluie ? PALETTE_SEC : sansGel ? PALETTE_GEL : ecart || variation ? PALETTE_ECART : PALETTE_TEMPERATURE),
    [croise, solaire, vueSolaire, nappes, vueNappes, froid, vueFroid, jamais, mesureJamais, vueJamais, sols, vueSols, pluieTotale, pluieNormale, stationsZone, altMax, grandeur, ecart, variation, sansGel, sansPluie, verglas, soleilPrevu, donnees],
  );

  /** Image du champ de températures : les relevés de toutes les stations, interpolés, colorés pixel par pixel. */
  const champ = useMemo(() => {
    if (!donnees || typeof document === 'undefined') return null;
    const marge = 0.03 * Math.max(boite.maxX - boite.minX, boite.maxY - boite.minY);
    const zone = { x0: boite.minX - marge, y0: boite.minY - marge, x1: boite.maxX + marge, y1: boite.maxY + marge };
    const a = versEcran({ x: zone.x0, y: zone.y0 }, vue);
    const b = versEcran({ x: zone.x1, y: zone.y1 }, vue);
    const rect = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    const mailles = grilleSim;
    if (mailles && !fondu) {
      const url = dessinerMailles(mailles, vue, rect, 2.5, pal);
      return url ? { url, rect, grille: null } : null;
    }
    if (mailles && donnees.croise) {
      const r = donnees.croise;
      const [us, ws]: { x: number; y: number; v: number }[][] = [[], []];
      mailles.x.forEach((x, i) => {
        const v = mailles.valeur(i);
        if (v == null) return;
        const [lon, lat] = coinsMaille(x, mailles.y[i], 0)[0];
        const [u, w] = positions(r, ...decoder(v));
        us.push({ ...versMonde(lat, lon), v: u });
        ws.push({ ...versMonde(lat, lon), v: w });
      });
      const [a2, b2] = [us, ws].map((l) => calculerChamp(l, zone, 3 / vue.echelle, 0.3, 6));
      const url = a2 && b2 && rasteriserCroise(r.type, a2, b2, vue, rect, 1.25);
      return url ? { url, rect, grille: null } : null;
    }
    const points = mailles
      ? mailles.x.flatMap((x, i) => {
          const v = mailles.valeur(i);
          const [lon, lat] = coinsMaille(x, mailles.y[i], 0)[0];
          return v == null ? [] : [{ ...versMonde(lat, lon), v }];
        })
      : donnees.stations.filter((s) => (s.alt ?? 0) <= altMax).map((s) => ({ ...versMonde(s.lat, s.lon), v: pal.convertir?.(s.v) ?? s.v }));
    const grille = calculerChamp(points, zone, 3 / vue.echelle, mailles ? 0.3 : verglas ? 0.15 : pluieTotale ? (niveau === 'france' ? 0.4 : 0.28) : soleilPrevu ? 0.28 : variation || duree || froid || nappes || solaire ? (niveau === 'france' ? 0.4 : 0.25) : undefined, mailles ? 6 : verglas ? 2 : pluieTotale || variation || duree || froid || nappes || solaire ? 14 : soleilPrevu ? 10 : undefined);
    if (!grille) return null;
    if (verglas) {
      const km = (versMonde(46.5, 1).x - versMonde(46.5, 0).x) / 76.6;
      // Points tous les 10 km environ : le halo n'atteint pas le voisin dans un département, un peu plus large sur la France pour rester visible.
      garderSommets(grille, points, (niveau === 'france' ? 5 : 3) * km, (niveau === 'france' ? 13 : 9) * km);
    }
    const url = rasteriser(grille, vue, rect, pluieTotale || mailles ? 2.5 : 1.25, pal.table(), pal.tableMin, pal.tablePas);
    return url ? { url, rect, grille } : null;
  }, [donnees, grilleSim, vue, altMax, boite, pal, pluieTotale, variation, duree, froid, nappes, solaire, verglas, soleilPrevu, niveau, fondu]);

  // Records de la journée : lus seulement quand l'option est cochée, puis à chaque nouveau relevé.
  const releveLe = recus?.jusqua;
  useEffect(() => {
    if (!recordsDemandes) return;
    let actif = true;
    setErreurRecords(false);
    fetch('/api/studio-presse/?records=1')
      .then((r) => (r.ok ? lireJson<{ records?: JourRecordsPresse[] }>(r) : null))
      .then((j) => {
        if (!actif) return;
        if (j?.records) setJoursRecords(j.records);
        else setErreurRecords(true);
      })
      .catch(() => actif && setErreurRecords(true));
    return () => {
      actif = false;
    };
  }, [recordsDemandes, releveLe]);
  /** Records de la zone le jour de la carte ; nul si l'option n'est pas cochée, ou si les records de ce jour ne sont pas connus. */
  const recordsLus = useMemo((): RecordPresse[] | null => {
    const j = recordsDemandes && donnees && dansZone ? joursRecords?.find((x) => x.date === donnees.jour) : null;
    return j ? trierRecords(j.records.filter((r) => dansZone!(r.lat, r.lon) && !(sansSecondaires && r.secondaire)), choixRecords, familleRecords) : null;
  }, [recordsDemandes, donnees, dansZone, joursRecords, choixRecords, familleRecords, sansSecondaires]);
  /** Aucun record battu : la carte habituelle reste affichée. */
  const recordsZone = recordsLus?.length ? recordsLus : null;
  const recordsMontres = useMemo(
    () => recordsZone && recordsAMontrer(recordsZone).map((r) => ({ r, releve: { id: `record-${r.nom}-${r.lat}`, nom: r.nom, dep: r.dep, lat: r.lat, lon: r.lon, alt: null, v: r.valeur, h: null, exacte: false, moment: ancienRecord(r) } as ReleveTemperature, ...versEcran(((p) => versMonde(p.lat, p.lon))(pointDuNom(r)), vue) })),
    [recordsZone, vue],
  );

  const stationsEcran = useMemo(() => stationsZone.map((s) => ({ s, ...versEcran(versMonde(s.lat, s.lon), vue) })), [stationsZone, vue]);

  /** Bulles : stations les plus froides et les plus chaudes (hors montagne), puis Paris et Lyon. */
  const bulles = useMemo(() => {
    if (!donnees) return [];
    const base = stationsEcran.filter((c) => (c.s.alt ?? 0) <= altMax);
    if (base.length < (surGrille || solaire ? 1 : 5)) return [];
    const choisies: Bulle[] = [];
    const loin = (c: { x: number; y: number }, ecart: number) => choisies.every((b) => Math.hypot(b.pos.x - c.x, b.pos.y - c.y) >= ecart);
    /** `ville` : ville choisie que représente cette station ; le nom de la station est écrit dessous s'il est différent. */
    const ajouter = (c: { s: ReleveTemperature; x: number; y: number }, role: Bulle['role'], choisie?: { nom: string; lat: number; lon: number }, gros = false) => {
      const ville = choisie?.nom;
      // Le point sur la ville nommée, pas sur l'aéroport où se trouve la station. Nappes et énergie solaire : sur la station, déjà marquée.
      const point = surGrille || nappes || solaire ? c.s : (choisie ?? pointDuNom(c.s));
      const station = typographieFr(nomPropre(c.s.nom));
      // « Argelès » pour Argelès-sur-Mer : la même ville, son nom complet suffit.
      const abrege = !!ville && `${normaliser(ville)} `.startsWith(`${normaliser(station)} `);
      const autreNom = !!ville && !abrege && !normaliser(station).includes(normaliser(ville));
      const nom = ville && (abrege || autreNom) ? typographieFr(ville) : station;
      const heure = verglas ? [risqueVerglas(c.s.v), c.s.v >= 1 ? altitudeVerglas(c.s.alt) : ''].filter(Boolean).join(', ') : soleilPrevu ? (c.s.moment ?? '') : ecart ? (avecReleves ? mesuresEcart(c.s.mesures) : '') : donnees.mode === 'direct' ? (c.s.moment ?? '') : momentExtreme(c.s);
      // La station de mesure sur sa propre ligne : une seule longue ligne éloignerait la bulle de sa ville.
      const sous = autreNom ? [`station : ${station}`, heure].filter(Boolean) : heure ? [heure] : [];
      const texteNom = sous.length ? `${nom} · ${sous[0]}` : nom;
      const enLigne = sous.length === 1 && !autreNom && texteNom.length <= 28;
      const [valeur, suite, avant = ''] = ecrire(c.s.v, c.s.moment);
      const w = 30 + largeurValeur(valeur) * 1.0 + 28 + (!grandeur && !relatif && c.s.v <= 0 ? 26 : 0) + (suite.length + avant.length - 2) * 8;
      choisies.push({ id: c.s.id, releve: c.s, pos: versEcran(versMonde(point.lat, point.lon), vue), role, nom, sous, enLigne, gros, w, lw: (enLigne || !sous.length ? texteNom.length : Math.max(nom.length, ...sous.map((l) => l.length))) * 6.7 * (gros ? GROS : 1) + 6 + CARTOUCHE_L });
    };
    if (recordsMontres) {
      // Beaucoup de records : moins de grandes bulles, pour laisser la place aux autres.
      const enBulle = nbRecords && nbRecords <= 10 ? RECORDS_EN_BULLE : 1;
      for (const c of recordsMontres) if (choisies.length < enBulle && loin(c, 90)) ajouter({ s: c.releve, x: c.x, y: c.y }, c.r.famille === 'cold' ? 'froid' : 'chaud', undefined, c === recordsMontres[0]);
      return choisies;
    }
    // Heures de froid : les extrêmes des vergers, pas ceux des sommets.
    const basses = froid ? base.filter((c) => (c.s.alt ?? 0) <= ALT_VERGERS) : base;
    const triables = basses.length >= 3 ? basses : base;
    const extremes = (ordre: (a: (typeof base)[number], b: (typeof base)[number]) => number, role: Bulle['role'], combien = extremesRetenus) => {
      let n = 0;
      const plusFort = verglas ? Math.max(...base.map((c) => c.s.v)) : 0;
      for (const c of [...triables].sort(ordre)) {
        if (n >= combien) break;
        if (grandeur && c.s.v <= 0) break;
        // Verglas : à côté d'un risque fort, un risque faible à l'autre bout du pays n'a pas de bulle.
        if (verglas && c.s.v < Math.max(1, plusFort - 1)) break;
        if (choisies.some((b) => b.id === c.s.id) || !loin(c, soleilPrevu ? 130 : 70)) continue;
        // France : la bulle de Perpignan prend déjà la place du littoral voisin (sinon un long trait traverse la carte), sauf pour la station du titre.
        if ((nappes || ((duree || verglas || soleilPrevu) && n > 0)) && niveau === 'france' && distanceKm(PERPIGNAN.lat, PERPIGNAN.lon, c.s.lat, c.s.lon) < 60) continue;
        ajouter(c, role);
        n++;
      }
    };
    // Pluie, rafales, soleil : les valeurs les plus fortes seulement.
    // Pluie totale, soleil du week-end : le lieu le moins arrosé ou ensoleillé, cité dans le titre, a aussi sa bulle.
    if (croise) {
      // Les villes les plus marquées du cas qui domine, puis celles des autres cas.
      const { croise: r } = donnees;
      if (r && bilanCroiseZone)
        for (const rang of [0, 1] as const) {
          let n = 0;
          for (const { c, f } of base.map((c) => ({ c, f: forceCroise(r, bilanCroiseZone.dominant, c.s.v, rang) })).sort((x, y) => y.f - x.f)) {
            if (n >= extremesRetenus || f <= 0) break;
            if (choisies.some((b) => b.id === c.s.id) || !loin(c, 70) || (niveau === 'france' && distanceKm(PERPIGNAN.lat, PERPIGNAN.lon, c.s.lat, c.s.lon) < 60)) continue;
            ajouter(c, rang ? 'froid' : 'chaud');
            n++;
          }
        }
    } else if ((pluieTotale || soleilPrevu) && extremesRetenus) {
      const tries = [...base].sort((a, b) => b.s.v - a.s.v);
      ajouter(tries[0], 'chaud');
      // Le même que dans le titre : le premier des ex æquo.
      if (tries[0].s.v >= 1) ajouter(soleilPrevu ? tries.find((c) => c.s.v === tries[tries.length - 1].s.v)! : tries[tries.length - 1], 'froid');
      extremes((a, b) => b.s.v - a.s.v, 'chaud', extremesRetenus * 2 - 2);
    } else if (grandeur || duree || verglas) extremes((a, b) => b.s.v - a.s.v, 'chaud', extremesRetenus * 2);
    else {
      // Les deux extrêmes du titre d'abord : une station voisine du plus froid ne doit pas faire disparaître le plus chaud.
      // Nappes : beaucoup d'ex æquo (jamais aussi bas), bien répartis plutôt que le premier venu.
      if (extremesRetenus && !nappes) {
        const tries = [...triables].sort((a, b) => a.s.v - b.s.v);
        ajouter(tries[0], 'froid');
        if (tries.length > 1) ajouter(tries[tries.length - 1], 'chaud');
      }
      extremes((a, b) => a.s.v - b.s.v, 'froid', nappes ? extremesRetenus : extremesRetenus - 1);
      extremes((a, b) => b.s.v - a.s.v, 'chaud', nappes ? extremesRetenus : extremesRetenus - 1);
    }
    // Villes choisies : le relevé de la station la plus proche (12 km et 300 m de dénivelé au plus), celle qui porte son nom d'abord.
    // Affiches d'Actu : Perpignan toujours en bulle quand il est dans la zone ; avec un nombre de villes, les villes choisies passent en étiquettes.
    const perpignan = imposee && (niveau === 'france' || selection.has('66')) ? [PERPIGNAN] : [];
    for (const v of imposee ? [...perpignan, ...(nbVilles ? [] : choisiesZone.filter((x) => normaliser(x.nom) !== 'perpignan'))] : choisiesZone) {
      const n = normaliser(v.nom);
      const voisines = base
        .map((c) => ({ c, km: distanceKm(v.lat, v.lon, c.s.lat, c.s.lon) }))
        .filter((x) => x.km <= 12 && Math.abs((x.c.s.alt ?? v.alt) - v.alt) <= 300)
        .sort((a, b) => a.km - b.km);
      const station = voisines.find((x) => ` ${normaliser(x.c.s.nom)} `.includes(` ${n} `))?.c ?? voisines[0]?.c;
      if (station && !choisies.some((b) => b.id === station.s.id)) ajouter(station, 'ville', v);
    }
    for (const [nomVille, motif] of choisiesZone.length || nbVilles ? [] : VILLES_BULLE) {
      const [, lat, lon] = VILLES.find((v) => v[0] === nomVille)!;
      const ville = versEcran(versMonde(lat, lon), vue);
      // La station de référence de la ville si elle est là, sinon la plus proche du centre.
      const voisines = base.filter((c) => Math.hypot(c.x - ville.x, c.y - ville.y) < 28);
      const proche = voisines.find((c) => motif.test(c.s.nom)) ?? voisines.sort((a, b) => Math.hypot(a.x - ville.x, a.y - ville.y) - Math.hypot(b.x - ville.x, b.y - ville.y))[0];
      if (proche && !choisies.some((b) => b.id === proche.s.id) && loin(proche, 60)) ajouter(proche, 'ville');
    }
    // Perpignan se place en premier, au plus près de la ville.
    if (imposee) choisies.sort((a, b) => Number(normaliser(b.nom) === 'perpignan') - Number(normaliser(a.nom) === 'perpignan'));
    return choisies;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordsMontres, nbRecords, donnees, stationsEcran, altMax, extremesRetenus, vue, grandeur, choisiesZone, nbVilles, niveau, selection, imposee, duree, vueFroid, vueNappes, vueSolaire, bilanCroiseZone, avecReleves]);

  const placees = useMemo(() => {
    const centre = versEcran({ x: (boite.minX + boite.maxX) / 2, y: (boite.minY + boite.maxY) / 2 }, vue);
    // Le centre de gravité de la France métropolitaine est plus au nord-ouest que le centre de sa boîte (Corse comprise).
    return placerBulles(bulles, surTerre, niveau === 'france' ? { x: centre.x - 18, y: centre.y - 24 } : centre, mise.cadre, niveau !== 'france');
  }, [bulles, surTerre, vue, mise, boite, niveau]);

  /** Villes à étiqueter : les grandes villes de France, ou celles de la région ou du département. */
  const villesDeLaZone: [string, number, number][] = useMemo(() => (choisiesZone.length ? choisiesZone.map((v) => [v.nom, v.lat, v.lon] as [string, number, number]) : niveau === 'france' ? VILLES : VILLES_REPERES.filter((v) => selection.has(v[3])).map((v) => [v[0], v[1], v[2]] as [string, number, number])), [niveau, selection, choisiesZone]);

  useEffect(() => {
    if ((!nbVilles && !surGrille) || niveau === 'france' || communes) return;
    let actif = true;
    chargerCommunes().then((c) => actif && setCommunes(c)).catch(() => {});
    return () => {
      actif = false;
    };
  }, [nbVilles, niveau, communes, surGrille]);

  /** Villes possibles avec leur valeur, par ordre d'importance : les villes choisies, les grandes villes, puis (région, département) les
   * communes qui ont leur propre station et les autres stations sous leur nom. Une station ne sert qu'une fois. */
  const villesChiffrees = useMemo((): VilleChiffree[] => {
    // Records : tous ceux qui n'ont pas trouvé place en bulle.
    if (recordsMontres) return recordsMontres.filter((c) => !placees.some((b) => b.id === c.releve.id)).map((c) => ({ nom: typographieFr(nomPropre(c.r.nom)), pos: { x: c.x, y: c.y }, valeur: c.r.valeur, id: c.releve.id }));
    if (!nbVilles) return [];
    const base = stationsZone.filter((s) => (s.alt ?? 0) <= altMax).map((s) => ({ s, n: ` ${normaliser(s.nom).replace(/\bst(e?)\b/g, 'saint$1')} ` }));
    type Candidate = { nom: string; lat: number; lon: number; alt: number | null; km: number; /** Seulement une station qui porte ce nom. */ exact?: boolean; /** Où poser le point, si ce n'est pas à cet endroit. */ point?: { lat: number; lon: number } };
    const candidates: Candidate[] = [
      ...choisiesZone.map((v) => ({ ...v, km: 12 })),
      ...VILLES_REPERES.filter((v) => niveau === 'france' || selection.has(v[3])).map(([nom, lat, lon]) => ({ nom, lat, lon, alt: null, km: 12 })),
      ...(niveau === 'france' || !communes ? [] : [...selection].flatMap((d) => (communes[d] ?? []).map(([nom, lat, lon, alt], rang) => ({ nom, lat, lon, alt, km: 12, exact: true, rang }))).sort((a, b) => a.rang - b.rang)),
    ];
    // Région ou département : les stations restantes complètent, sous leur propre nom.
    if (niveau !== 'france') candidates.push(...base.map(({ s }) => ({ nom: typographieFr(nomPropre(s.nom)), lat: s.lat, lon: s.lon, alt: s.alt, km: 1, point: pointDuNom(s) })));
    const pris = new Set<string>();
    const noms = new Set<string>();
    const villes = candidates.flatMap((v): VilleChiffree[] => {
      const n = normaliser(v.nom);
      if (noms.has(n)) return [];
      let mieux: { s: ReleveTemperature; note: number } | null = null;
      for (const { s, n: nomStation } of base) {
        if (Math.abs(s.lat - v.lat) > 0.12 || Math.abs(s.lon - v.lon) > 0.18) continue;
        const km = distanceKm(v.lat, v.lon, s.lat, s.lon);
        if (km > v.km || (v.alt != null && Math.abs((s.alt ?? v.alt) - v.alt) > 300)) continue;
        // La station qui porte le nom de la ville d'abord, puis la plus proche.
        const memeNom = nomStation.includes(` ${n} `);
        if (v.exact && !memeNom) continue;
        const note = km - (memeNom ? 100 : 0);
        if (!mieux || note < mieux.note) mieux = { s, note };
      }
      if (!mieux || pris.has(mieux.s.id)) return [];
      pris.add(mieux.s.id);
      noms.add(n);
      return [{ nom: v.nom, // Énergie solaire : au point de la station, déjà marqué sur la carte.
        pos: solaire ? versEcran(versMonde(mieux.s.lat, mieux.s.lon), vue) : versEcran(versMonde((v.point ?? v).lat, (v.point ?? v).lon), vue), valeur: mieux.s.v, releves: mesuresEcart(mieux.s.mesures, true), moment: mieux.s.moment, id: mieux.s.id }];
    });
    // Verglas : les villes où il y a un risque d'abord.
    return verglas ? villes.sort((a, b) => Number(b.valeur >= 1) - Number(a.valeur >= 1)) : villes;
  }, [recordsMontres, placees, nbVilles, stationsZone, altMax, choisiesZone, niveau, selection, communes, vue, verglas, solaire]);

  /** Stations de la zone qui mesurent le soleil, avec leur écart, quelle que soit la vue. */
  const solaireZone = useMemo((): StationSolaire[] => (recus?.solaire ? (recus.stations as StationSolaire[]).filter((s) => (niveau === 'france' || selection.has(s.dep)) && (s.alt ?? 0) <= altMax) : []), [recus, niveau, selection, altMax]);
  /** Couleur des étoiles : négatif quand les records sont surtout des manques de soleil. */
  const bilanEtoiles = solaireZone.reduce((t, x) => t + x.record, 0);
  /** Villes étiquetées (point + nom), loin des bulles et sans se chevaucher. */
  const etiquettes = useMemo(() => {
    if ((!avecVilles && !recordsMontres) || !surTerre) return [];
    const obstacles = placees.map((b) => b.rect);
    const points = placees.map((b) => b.pos);
    // Énergie solaire : un nom de ville ne cache pas l'étoile d'un record.
    const etoiles = solaireZone.filter((s) => s.record).map((s) => versEcran(versMonde(s.lat, s.lon), vue)).map((p) => ({ x: p.x - 7, y: p.y - 7, w: 14, h: 14 }));
    const traits = placees.map((b) => [b.ancre, b.pos] as [Position, Position]);
    const posees: { nom: string; pos: Position; rect: Rect; gauche: boolean; valeur?: string; largeurValeur?: number; /** Trait vers la station, quand le nom n'a pas de place à côté d'elle. */ trait?: Position; /** Valeur seule, sans le nom. */ seule?: boolean }[] = [];
    // Records : le nombre demandé, bulles comprises ; celui qui n'a pas de place laisse la sienne au suivant.
    const nbLieux = recordsMontres ? Math.max(0, (nbRecords || recordsMontres.length) - placees.length) : nbVilles;
    if (recordsMontres || nbVilles) {
      // Bien réparties d'abord, puis de plus en plus serrées jusqu'au nombre demandé. Une ville déjà en bulle compte.
      const dejaLa = placees.filter((b) => b.role === 'ville').length;
      const etendue = Math.hypot((boite.maxX - boite.minX) * vue.echelle, (boite.maxY - boite.minY) * vue.echelle);
      // Beaucoup de records : les plus marquants avec leur nom, sans cacher les autres stations, puis la valeur seule pour les suivants.
      const beaucoup = !!recordsMontres && nbLieux > 10;
      for (const serrage of recordsMontres ? [0, -1] : [1, 0.7, 0.45, 0.2, 0]) {
        const seule = serrage < 0;
        const ecart = Math.max(seule ? 5 : recordsMontres ? 3 : 14, (serrage * etendue) / (1.5 * Math.sqrt(nbLieux)));
        for (const v of villesChiffrees) {
          if (posees.length + dejaLa >= nbLieux || (beaucoup && !seule && posees.length >= RECORDS_NOMMES)) break;
          if (posees.some((p) => p.nom === v.nom) || placees.some((b) => b.id === v.id || normaliser(b.nom) === normaliser(v.nom))) continue;
          const { pos } = v;
          if ([...points, ...posees.map((p) => p.pos)].some((p) => Math.hypot(p.x - pos.x, p.y - pos.y) < ecart)) continue;
          const point = { x: pos.x - 5, y: pos.y - 5, w: 10, h: 10 };
          if ([...obstacles, ...posees.map((p) => p.rect)].some((o) => seTouchent(point, o, 1))) continue;
          // « 2015 » suffit sous le nom d'une ville : les bulles écrivent « depuis 2015 ».
          const [chiffre, suite] = ecrire(v.valeur, v.moment);
          const valeur = seule ? `${chiffre}°` : croise ? etiquetteCroise(croise, v.valeur) : verglas || (jamais && vueJamais === 'depuis') ? chiffre : `${chiffre} ${suite}`.trim() + (avecReleves && v.releves ? ` · ${v.releves}` : '');
          // « mm » est plus large que les chiffres.
          const largeurValeur = valeur.length * 7.6 + (valeur.endsWith('mm') ? 21 : valeur.endsWith('cm') ? 16 : 10);
          const w = seule ? largeurValeur - 1 : Math.max(v.nom.length * 7.5 + 4, largeurValeur + 1);
          const h = seule ? 18 : 35;
          const places = [
            { x: pos.x + 7, y: pos.y - h / 2 }, { x: pos.x - 7 - w, y: pos.y - h / 2 }, { x: pos.x - w / 2, y: pos.y + 6 }, { x: pos.x - w / 2, y: pos.y - 6 - h },
            { x: pos.x + 5, y: pos.y + 1 }, { x: pos.x + 5, y: pos.y - h - 1 }, { x: pos.x - 5 - w, y: pos.y + 1 }, { x: pos.x - 5 - w, y: pos.y - h - 1 },
          ];
          const proches = places.length;
          // Records serrés sur le littoral : plus loin, vers la mer ou l'étranger de préférence, au bout d'un petit trait.
          if (recordsMontres) for (const rayon of seule ? [24, 32, 42, 54, 68, 84, 102, 122, 145] : [45, 60, 78, 98, 120, 145]) for (let i = 0; i < 24; i++) places.push({ x: pos.x + rayon * 1.25 * Math.cos((i * Math.PI) / 12) - w / 2, y: pos.y + rayon * Math.sin((i * Math.PI) / 12) - h / 2 });
          for (const [i, place] of places.entries()) {
            const rect = { ...place, w, h };
            if (etoiles.some((o) => seTouchent(rect, o))) continue;
            if (recordsMontres && !seule && villesChiffrees.slice(0, beaucoup ? undefined : nbLieux).some((p) => p !== v && seTouchent(rect, { x: p.pos.x - 5, y: p.pos.y - 5, w: 10, h: 10 }, 1))) continue;
            const trait = i < proches ? undefined : { x: Math.max(rect.x + 6, Math.min(rect.x + w - 6, pos.x)), y: pos.y > rect.y + h ? rect.y + h : pos.y < rect.y ? rect.y : rect.y + h / 2 };
            if (trait && (obstacles.some((o) => segmentTouche(o, trait, pos)) || posees.some((p) => segmentTouche(p.rect, trait, pos)) || traits.some(([a, b]) => traitsGenes(trait, pos, a, b, 2)) || [...points, ...posees.map((p) => p.pos)].some((p) => distanceAuTrait(p, trait, pos) < 3))) continue;
            if (rect.x < mise.cadre.gauche + 6 || rect.x + w > mise.cadre.droite - 6 || rect.y < mise.cadre.haut || rect.y + h > mise.cadre.bas) continue;
            if ([...obstacles, ...posees.map((p) => p.rect)].some((o) => seTouchent(rect, o, 2)) || traits.some(([a, b]) => segmentTouche(rect, a, b))) continue;
            if ([...points, ...posees.map((p) => p.pos)].some((p) => seTouchent(rect, { x: p.x - 5, y: p.y - 5, w: 10, h: 10 }, 1))) continue;
            posees.push({ nom: v.nom, pos, rect, gauche: false, valeur, largeurValeur: seule ? w : largeurValeur, trait, seule });
            if (trait) traits.push([trait, pos]);
            break;
          }
        }
      }
      return posees;
    }
    const maxVilles = choisiesZone.length || (niveau === 'departement' ? 5 : 8);
    // Sur une carte locale, peu de villes : elles peuvent être plus près des stations en bulle.
    const ecartPoint = choisiesZone.length ? 12 : niveau === 'france' ? 46 : niveau === 'region' ? 36 : 26;
    for (const [nom, lat, lon] of villesDeLaZone) {
      if (posees.length >= maxVilles) break;
      const pos = versEcran(versMonde(lat, lon), vue);
      // Une station en bulle porte déjà ce nom : pas de second repère pour la même ville.
      if (placees.some((b) => normaliser(b.nom) === normaliser(nom))) continue;
      if (!surTerre(pos.x, pos.y) || points.some((p) => Math.hypot(p.x - pos.x, p.y - pos.y) < ecartPoint)) continue;
      const w = nom.length * 8.8 + 6;
      for (const gauche of [false, true]) {
        const rect = { x: gauche ? pos.x - 8 - w : pos.x + 8, y: pos.y - 10, w, h: 20 };
        if (rect.x < mise.cadre.gauche + 6 || rect.x + rect.w > mise.cadre.droite - 6 || rect.y < mise.cadre.haut || rect.y + rect.h > mise.cadre.bas) continue;
        if (obstacles.some((o) => seTouchent(rect, o, 3)) || posees.some((o) => seTouchent(rect, o.rect, 4)) || traits.some(([a, b]) => segmentTouche(rect, a, b))) continue;
        posees.push({ nom, pos, rect, gauche });
        break;
      }
    }
    return posees;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordsMontres, nbRecords, avecVilles, surTerre, placees, vue, mise, villesDeLaZone, niveau, choisiesZone, nbVilles, villesChiffrees, boite, solaireZone, avecReleves]);
  const lieuxAffiches = etiquettes.length + placees.length;

  /** Heures de froid des stations de la zone, quelle que soit la vue. */
  const froidZone = useMemo((): StationFroid[] => (recus?.froid ? recus.stations.filter((s) => (niveau === 'france' || selection.has(s.dep)) && !(sansSecondaires && s.secondaire) && (s.alt ?? 0) <= altMax) : []), [recus, niveau, selection, sansSecondaires, altMax]);
  /** Puits de la zone, avec leur niveau, quelle que soit la vue. */
  const nappesZone = useMemo((): StationNappe[] => (recus?.nappes ? recus.stations.filter((s) => (niveau === 'france' || selection.has(s.dep)) && (s.alt ?? 0) <= altMax) : []), [recus, niveau, selection, altMax]);
  /** Trois formulations du titre d'après les relevés, et celle retenue. */
  const propositions = useMemo(
    () =>
      !donnees
        ? null
        : recordsZone
          ? propositionsRecords(recordsZone, donnees.jour, lieuxAffiches, lieu ?? 'en France', niveau !== 'departement', !donnees.complete, familleRecords)
        : donnees.croise
          ? propositionsCroise(donnees.croise, bilanCroiseZone, lieu ?? 'en France', niveau !== 'departement')
        : donnees.cumul
          ? propositionsPluie(donnees.cumul, stationsZone, altMax, lieu ?? 'en France', niveau !== 'departement')
        : donnees.jamais
          ? bilanPasse
            ? propositionsBilanPasse(donnees.jamais, bilanJamaisZone, autreBilan, lieu ?? 'en France', niveau !== 'departement')
            : eau
            ? propositionsEau(donnees.jamais, bilanJamaisZone, lieu ?? 'en France', niveau !== 'departement')
            : joursComptes
            ? propositionsJours(donnees.jamais, bilanJamaisZone, lieu ?? 'en France', niveau !== 'departement')
            : propositionsJamais(donnees.jamais, vueJamais, bilanJamaisZone, lieu ?? 'en France', niveau !== 'departement')
        : donnees.sols
          ? propositionsSols(donnees.sols, vueSols, bilanSolsZone, stationsZone, lieu ?? 'en France', niveau !== 'departement')
        : donnees.rapport
          ? propositionsRapport(donnees.rapport, bilanZone, stationsZone, lieu ?? 'en France', niveau !== 'departement')
        : donnees.verglas
          ? propositionsVerglas(donnees.verglas, stationsZone, altMax, lieu ?? 'en France', niveau !== 'departement')
        : donnees.soleil
          ? propositionsSoleil(donnees.soleil, stationsZone, altMax, lieu ?? 'en France', niveau !== 'departement')
        : donnees.passe
          ? propositionsPasse(donnees.passe, stationsZone, altMax, lieu ?? 'en France', niveau !== 'departement')
        : donnees.solaire
          ? propositionsSolaire(donnees.solaire, vueSolaire, solaireZone, lieu ?? 'en France', niveau !== 'departement')
        : donnees.nappes
          ? propositionsNappes(donnees.nappes, vueNappes, nappesZone, lieu ?? 'en France', niveau !== 'departement')
        : donnees.froid
          ? propositionsFroid(donnees.froid, froidZone, lieu ?? 'en France', niveau !== 'departement')
        : donnees.sansPluie
          ? propositionsSec(donnees.sansPluie, stationsZone, altMax, lieu ?? 'en France', niveau !== 'departement')
        : donnees.sansGel
          ? propositionsGel(donnees.sansGel, stationsZone, altMax, lieu ?? 'en France', niveau !== 'departement')
        : donnees.variation
          ? propositionsVariation(donnees.variation, stationsZone, altMax, lieu ?? 'en France', niveau !== 'departement')
        : donnees.ecart
          ? propositionsEcart(donnees.ecart, stationsZone, altMax, lieu ?? 'en France', niveau !== 'departement')
        : donnees.bilan
          ? propositionsBilan(donnees.bilan, donnees.mode, stationsZone, altMax, lieu ?? 'en France', niveau !== 'departement')
        : grandeur
          ? propositionsVeille(grandeur, stationsZone, altMax, lieu ?? 'en France', donnees.debut, donnees.jusqua, jour === 0, niveau !== 'departement', fmt, donnees.complete, donnees.heureSeule)
          : propositionsTitres({ mode: donnees.mode, jour, stations: stationsZone, altMax, complete: donnees.complete, jusqua: donnees.jusqua, debut: donnees.debut, journee: donnees.journee, lieu, sansDepartement: niveau === 'departement' }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recordsZone, familleRecords, lieuxAffiches, donnees, jour, altMax, stationsZone, lieu, niveau, grandeur, bilanZone, bilanSolsZone, vueSols, bilanJamaisZone, vueJamais, autreBilan, froidZone, nappesZone, vueNappes, solaireZone, vueSolaire, bilanCroiseZone]
  );
  const styleEffectif: StyleTitre = style === 'auto' ? (propositions?.choix ?? 'presse') : style;
  const proposition = propositions?.[styleEffectif] ?? { titre: '', sous: '' };
  const titreBrut = titreSaisi ?? proposition.titre;
  // Affiche animée : le sous-titre suit l'heure, jamais la phrase d'un sujet du Studio.
  const sousBrut = sousSaisi ?? (animation ? null : sousSujet) ?? proposition.sous;

  const infoMode = MODES.find((m) => m.id === mode)!;
  /** Pluie totale : 15 repères, sur toute la largeur du pied. */
  const largeurLegende = pluieTotale ? mise.pied.w : mise.pied.legende;
  const legendeTitre = croise ? legendeCroise(donnees?.croise, croise)[0] : solaire ? legendeSolaire(vueSolaire)[0] : nappes ? legendeNappes(vueNappes)[0] : froid ? legendeFroid(vueFroid)[0] : donnees?.jamais ? legendeJamais(donnees.jamais, vueJamais)[0] : sols ? VUES_SOLS.find((v) => v.id === vueSols)!.legende : pluieNormale ? 'PLUIE : ÉCART À LA NORMALE' : verglas ? 'RISQUE DE VERGLAS' : soleilPrevu ? 'HEURES DE SOLEIL' : sansPluie ? 'JOURS SANS PLUIE' : sansGel ? 'JOURS SANS GEL' : variation ? `VARIATION EN ${periode.slice(0, -1)} HEURES` : ecart ? MESURES_ECART.find((m) => m.id === mesureEcart)!.legende : (infoVeille?.legende ?? infoMode.legende);
  const jusqua = donnees?.jusqua ?? '';
  const jourEntier = !!donnees && donnees.mode !== 'direct' && donnees.complete;
  const enCours = !!donnees && donnees.mode !== 'direct' && !donnees.complete && jour === 0;
  const pastille = !donnees ? ['', ''] : donnees.croise ? pastilleCroise(donnees.croise) : donnees.passe ? pastillePasse(donnees.passe) : donnees.solaire ? pastilleSolaireFrance(donnees.solaire) : donnees.nappes ? pastilleNappes(donnees.nappes) : donnees.froid ? pastilleFroid(donnees.froid) : donnees.cumul ? ['PLUIE TOTALE', `${nbJours(donnees.cumul)} JOUR${nbJours(donnees.cumul) > 1 ? 'S' : ''}`] : donnees.jamais ? (bilanPasse ? ['BILAN', pastilleJamais(donnees.jamais)[1]] : pastilleJamais(donnees.jamais)) : donnees.sols ? ['SOLS', dateSols(donnees.sols.jour)] : donnees.rapport ? ['PLUIE ET NORMALE', `${nbJours(donnees.rapport)} JOUR${nbJours(donnees.rapport) > 1 ? 'S' : ''}`] : donnees.verglas ? pastilleVerglas(donnees.verglas) : donnees.soleil ? pastilleSoleil(donnees.soleil) : donnees.sansPluie ? pastilleSec(donnees.sansPluie) : donnees.sansGel ? pastilleGel(donnees.sansGel) : donnees.variation ? pastilleVariation(donnees.variation) : donnees.ecart ? pastilleEcart(donnees.ecart) : donnees.bilan ? pastilleBilan(donnees.bilan) : donnees.heureSeule ? [dateCourte(donnees.debut), typographieFr(`${heureCourte(donnees.debut)}–${heureCourte(jusqua)}`)] : jourEntier ? [dateCourte(donnees.debut), 'JOURNÉE'] : [dateCourte(jusqua), typographieFr(heureParis(jusqua))];
  // Journée de 6 h UTC à 6 h UTC : on écrit les heures de Paris réelles (7 h en hiver, 8 h en été).
  const sixASix = !!donnees && donnees.journee === '6-6';
  const heureDebut = sixASix ? heureParis(donnees!.debut) : '0h00';
  // Affiches « Hier » (Actu) : pas de période sous le nom de la légende, déjà donnée sous le titre.
  const sousLegende = !donnees || veille
    ? ''
    : donnees.croise
    ? legendeCroise(donnees.croise, donnees.croise.type)[1]
    : donnees.passe
    ? legendePasse(donnees.passe)
    : donnees.solaire
    ? legendeSolaire(vueSolaire)[1]
    : donnees.nappes
    ? legendeNappes(vueNappes)[1]
    : donnees.froid
    ? legendeFroid(vueFroid)[1]
    : donnees.cumul
    ? `mm, ${periodePluie(donnees.cumul)}`
    : donnees.jamais
    ? legendeJamais(donnees.jamais, vueJamais)[1]
    : donnees.sols
    ? vueSols === 'humidite'
      ? '%, 0 : sol sec, 100 : réserve pleine'
      : vueSols === 'ecart'
        ? '%, normale 1991-2020'
        : vueSols === 'classes'
          ? `1/10 : 1 an sur 10, ${donnees.sols.periodeNormale?.debut ?? 1991}-${donnees.sols.periodeNormale?.fin ?? 2020}`
          : '1/10 : 1 an sur 10'
    : donnees.rapport
    ? '%, normale 1991-2020'
    : donnees.verglas
    ? 'estimation indicative'
    : donnees.soleil
    ? (donnees.soleil.jours.length > 1 ? 'samedi et dimanche additionnés' : 'dans la journée')
    : donnees.sansPluie
    ? 'depuis le dernier jour avec 1 mm ou plus'
    : donnees.sansGel
    ? 'depuis la dernière minimale de 0°C ou moins'
    : donnees.variation
    ? `°C, par rapport à ${heuresVariation(donnees.variation)} heures plus tôt`
    : donnees.ecart
    ? `°C, normale 1991-2020${avecReleves ? ` · relevé : ${donnees.ecart.mesure === 'moy' ? 'maxi / mini' : donnees.ecart.mesure}${donnees.ecart.type === 'mois' ? ' (moyenne)' : ''}` : ''}`
    : donnees.bilan
    ? legendeBilan(donnees.bilan)
    : grandeur
      ? donnees.heureSeule
        ? `${unite}, de ${heureParis(donnees.debut)} à ${heureParis(jusqua)}${jour === 0 ? ' · données provisoires' : ''}`
        : jour === 0
        ? `${unite}, de 0h00 à ${heureParis(jusqua)} · données provisoires`
        : donnees.complete
          ? `${unite}, du ${dateCourte(donnees.debut).toLowerCase()} ${heureParis(donnees.debut)} au lendemain`
          : `${unite}, du ${dateCourte(donnees.debut).toLowerCase()} ${heureParis(donnees.debut)} ${jusquaVeille(donnees.debut, jusqua)}`
      : mode === 'direct'
      ? `°C, relevé de ${heureParis(jusqua)}`
      : jourEntier || jour === -1
        ? sixASix
          ? `°C, du ${jourCourt(donnees.debut)} ${heureDebut} au lendemain ${heureDebut}`
          : `°C, journée du ${jourCourt(donnees.debut)}`
        : `°C, de ${heureDebut} à ${heureParis(jusqua)} · données provisoires`;
  /** Postes ajoutés visibles sur cette carte : la source les nomme. */
  const ajoutsZone = stationsZone.filter((s) => s.id.startsWith('mc-') && (s.alt ?? 0) <= altMax);
  const mentionAjouts = !ajoutsZone.length ? '' : `, station${ajoutsZone.length > 1 ? 's' : ''} amateur${ajoutsZone.length > 1 ? 's' : ''}${ajoutsZone.length <= 3 ? ` (${ajoutsZone.map((x) => typographieFr(nomPropre(x.nom))).join(', ')})` : ''}`;
  const piedAuto = croise === 'temps' ? 'Source : Météo-France, température et pluie analysées par carrés de 8 km (SIM), depuis 1959. Une couleur pour les deux écarts à la normale.' : croise ? `Source : Météo-France, humidité des sols${donnees?.croise?.type === 'sols' ? ` du ${jourCourt(`${donnees.croise.sols.jour}T12:00:00Z`)}` : ''} ; pluie prévue par ${donnees?.croise?.type === 'sols' ? `${donnees.croise.pluie.modele.replace(' 0,1°', '')}, ${jourCourt(donnees.croise.pluie.passage)}, ${heureParis(donnees.croise.pluie.passage)}` : 'ARPEGE'}. Indicatif : ce n’est pas la vigilance officielle.` : solaire ? `Source : Météo-France, rayonnement mesuré au sol par ${recus?.solaire ? recus.stations.length : '…'} stations. Moyenne 1991-2020 (15 ans au moins). Record : sur 20 ans au moins. Couleurs interpolées entre les stations.` : nappes ? `Source : ADES (BRGM et partenaires), via Hub’Eau : niveau mesuré dans ${recus?.nappes ? milliers(nappesZone.length) : '…'} puits${vueNappes === 'niveau' ? ', chacun comparé à lui-même aux mêmes dates des autres années' : ', chacun comparé à lui-même un mois plus tôt'}. Couleurs interpolées.` : froid ? `Source : Météo-France, températures mesurées heure par heure sous abri par ses stations. Moyenne des hivers précédents aux mêmes dates. Couleurs interpolées entre les stations${sansMontagne ? ' (stations de plus de 1000 m écartées)' : ''}.` : verglas ? `Source : prévisions de Météo-France (${donnees?.verglas?.modele ?? 'AROME'}), ${donnees?.verglas ? `${jourCourt(donnees.verglas.passage)}, ${heureParis(donnees.verglas.passage)}` : ''}. Couleurs interpolées${sansMontagne ? ', sous 1000 m d’altitude' : ''}. Indicatif : ce n’est pas la vigilance officielle.` : soleilPrevu ? `Source : ${donnees?.soleil?.source === 'Centre européen' ? 'prévisions du Centre européen (CEP)' : `prévisions de Météo-France (${donnees?.soleil?.modele ?? 'ARPEGE'})`}, ${donnees?.soleil ? `${jourCourt(donnees.soleil.passage)}, ${heureParis(donnees.soleil.passage)}` : ''}. Durée de soleil estimée d’après les nuages prévus. Couleurs interpolées${sansMontagne ? ', sous 1000 m d’altitude' : ''}.` : jamais ? `Source : Météo-France, ${chaleur ? 'jours de chaleur analysés' : joursComptes ? 'jours de gel analysés' : eau ? 'pluie, neige et évapotranspiration possible (ETP) analysées' : mesureJamais === 'pluie' ? 'pluie et neige analysées' : 'température analysée'} par carrés de 8 km (SIM), aux mêmes dates de chaque année depuis ${donnees?.jamais?.premiere ?? 1959}. Normale : moyenne 1991-2020. Villes : valeur de leur carré.` : sols ? `Source : Météo-France, indice d’humidité des sols (SWI) par carrés de 8 km (SIM). ${vueSols === 'rarete' ? `Comparaison à la même date de chaque année depuis ${donnees?.sols?.premiere ?? 1959}` : vueSols === 'classes' ? `Classes de Météo-France, d’après ${donnees?.sols?.periodeNormale?.debut ?? 1991}-${donnees?.sols?.periodeNormale?.fin ?? 2020}` : 'Normale : moyenne 1991-2020 de la même date'}. Villes : valeur de leur carré.` : pluieNormale ? 'Source : Météo-France, pluie et neige analysées par carrés de 8 km (SIM). Normale : moyenne 1991-2020 des mêmes dates du calendrier. Villes : valeur de leur carré.' : `Source : Météo-France${mentionAjouts || (jourPasse ? ', relevés quotidiens' : ', stations d’observation')}. Valeurs mesurées dans les bulles ; couleurs interpolées entre les stations${sansSecondaires ? ' principales' : ''}${sansMontagne ? ' (stations de plus de 1000 m écartées)' : ''}${recordsZone ? '. Records sur 30 ans au moins' : nbVilles && avecVilles ? '. Villes : station la plus proche (12 km au plus)' : ''}.`;
  const pied = piedSaisi ?? piedAuto;

  // Textes affichés : typographie française corrigée automatiquement (apostrophes, espaces insécables, signe moins), première lettre en capitale.
  const capitale = (s: string) => s.replace(/^(\[?)(\p{Ll})/u, (_, a: string, b: string) => a + b.toUpperCase());
  const titre = capitale(typographieFr(titreBrut).replace(/\.$/, ''));
  const final = useEcranFin(titre, logoId);
  const allure = useVitesse();
  const sousTitre = capitale(typographieFr(sousBrut));
  const piedAffiche = typographieFr(pied);
  const legendeAffichee = typographieFr(sousLegende);

  const couleurSurlignage = (() => {
    if (surlignage !== 'auto') return surlignage;
    if (verglas) return /\[aucun/i.test(titre) ? 'bleu' : 'jaune';
    if (soleilPrevu) return 'jaune';
    if (croise) return croise === 'sols' || (bilanCroiseZone?.dominant[1] ?? -1) < 0 ? 'jaune' : 'bleu';
    // Énergie solaire : bleu quand il en manque.
    if (solaire) return (bilanSolaire(solaireZone)?.ecart ?? 0) < 0 ? 'bleu' : 'jaune';
    // Nappes : jaune quand elles sont basses ou baissent.
    if (nappes) return /\][^\n]*(plus bas que|en baisse,)/.test(titre) ? 'jaune' : 'bleu';
    // Heures de froid : jaune quand il en manque.
    if (froid) return /\([−-]/.test(titre) ? 'jaune' : 'bleu';
    if (ecart || variation) return /\[[−-]/.test(titre) ? 'bleu' : 'jaune';
    // Pluie : jaune s'il en manque, bleu s'il y en a plus.
    if (pluieNormale) return /\[[−-]/.test(titre) ? 'jaune' : 'bleu';
    // Du jamais vu : jaune pour le manque de pluie et la chaleur, bleu pour la pluie et le froid.
    if (jamais) return (bilanJamaisZone?.sens === 'bas') === (mesureJamais === 'pluie' || eau || jamais === 'gel') ? 'jaune' : 'bleu';
    // Sols : jaune s'ils sont secs, bleu s'ils sont humides.
    if (sols) return solsSecs(vueSols, bilanSolsZone) ? 'jaune' : 'bleu';
    if (grandeur) return grandeur === 'pluie' ? 'bleu' : 'jaune';
    const contenu = titre.match(/\[([^\]]*)\]/)?.[1] ?? '';
    return /[−-]\d/.test(contenu) || /\bgel\b|sous\s+\[?0\b/i.test(titre) ? 'bleu' : 'jaune';
  })();

  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);
  const logoUrl = logo?.fichier || null;
  const T = mise.texte;

  // Mesures de la mise en page réelle pour le contrôle qualité.
  useEffect(() => {
    if (!donnees || !enteteRef.current || !piedRef.current || !titreRef.current) return;
    const m: Mesures = {
      entete: rectDe(enteteRef.current),
      pied: rectDe(piedRef.current),
      titreLignes: Math.round(titreRef.current.offsetHeight / T.interligne),
      titreDeborde: titreRef.current.scrollWidth > titreRef.current.clientWidth + 1,
      sousDeborde: !!sousRef.current && sousRef.current.scrollWidth > sousRef.current.clientWidth + 1,
      piedDeborde: !!sourceRef.current && sourceRef.current.scrollWidth > sourceRef.current.clientWidth + 1,
      logoHauteur: logoRef.current?.offsetHeight ?? 0,
    };
    setMesures((p) => (p && JSON.stringify(p) === JSON.stringify(m) ? p : m));
  }, [donnees, titre, sousTitre, piedAffiche, legendeAffichee, mise, logoUrl, T.interligne, placees]);

  /**
   * Contrôle des données et des textes de l'affiche de la veille (pluie, rafales, soleil) : mêmes catégories et mêmes points que pour
   * les températures (rigueur météorologique 30, qualité éditoriale 15), avec des vérifications propres à ces grandeurs.
   */
  const verifierVeille = (): Verification[] => {
    if (!donnees || !grandeur) return [];
    const base = stationsZone.filter((x) => (x.alt ?? 0) <= altMax);
    const plusFort = base.reduce((m, x) => Math.max(m, x.v), 0);
    const nMin = grandeur === 'soleil' ? 60 : 200;
    const titreSans = titreBrut.replace(/[[\]]/g, '');
    const valeurDansTitre = titreSans.includes(fmt(plusFort)) || (grandeur === 'pluie' && plusFort < 1);
    const saisi = titreSaisi != null || sousSaisi != null;
    const mots = compterMots(titreSans);
    const motsTitre = new Set(titreSans.toLowerCase().split(/[^\p{L}\d]+/u).filter((m) => m.length > 3));
    const motsSous = sousBrut.toLowerCase().split(/[^\p{L}\d]+/u).filter((m) => m.length > 3);
    const repetition = motsSous.length ? motsSous.filter((m) => motsTitre.has(m)).length / motsSous.length : 0;
    return [
      jour === 0
        ? { categorie: 'meteo', libelle: 'Relevés récents (journée en cours)', points: 5, obtenus: maintenant - Date.parse(donnees.jusqua) <= 2 * 3600_000 ? 5 : 0 }
        : { categorie: 'meteo', libelle: 'Journée close (relevés définitifs)', points: 5, obtenus: donnees.complete ? 5 : 0 },
      { categorie: 'meteo', libelle: 'Couverture des stations', points: 4, obtenus: donnees.stations.length >= nMin ? 4 : donnees.stations.length >= nMin / 4 ? 2 : 0, detail: `${donnees.stations.length} stations` },
      { categorie: 'meteo', libelle: 'Période d’observation', points: 3, obtenus: donnees.debut && donnees.jusqua ? 3 : 0 },
      {
        categorie: 'meteo',
        libelle: 'Titre cohérent avec les relevés',
        points: 10,
        obtenus: valeurDansTitre ? 10 : saisi ? 5 : 0,
        detail: valeurDansTitre ? undefined : `la valeur la plus forte (${fmt(plusFort)} ${unite}) n’est pas dans le titre`,
        bloque: valeurDansTitre || saisi ? undefined : `Le titre ne donne pas la valeur la plus forte (${fmt(plusFort)} ${unite})`,
      },
      { categorie: 'meteo', libelle: `Unité de mesure (${unite})`, points: 3, obtenus: 3 },
      { categorie: 'meteo', libelle: 'Valeurs plausibles', points: 3, obtenus: 3, detail: 'valeurs hors des records français écartées' },
      { categorie: 'meteo', libelle: 'Source citée', points: 2, obtenus: /météo-france/i.test(pied) ? 2 : 0 },
      { categorie: 'editorial', libelle: 'Titre court (5 à 12 mots, ou par ligne)', points: 3, obtenus: longueurTitreCorrecte(titreSans) ? 3 : 0, detail: `${mots} mots` },
      { categorie: 'editorial', libelle: 'Typographie française', points: 4, obtenus: 4 },
      { categorie: 'editorial', libelle: 'Pas de répétition entre titre et sous-titre', points: 3, obtenus: repetition <= 0.34 ? 3 : 0 },
      { categorie: 'editorial', libelle: 'Sous-titre informatif', points: 3, obtenus: sousBrut.trim().length >= 20 ? 3 : 0 },
      { categorie: 'editorial', libelle: 'Textes proposés d’après les relevés', points: 2, obtenus: saisi ? 0 : 2, detail: saisi ? 'texte saisi à la main : à relire' : undefined },
    ];
  };

  const records = !!donnees?.bilan && donnees.bilan.type !== 'mois';
  /** Contrôle qualité : vérifications automatiques, note sur 100, blocages. */
  const controle = useMemo(() => {
    if (!donnees) return null;
    const saisi = titreSaisi != null || sousSaisi != null;
    const v: Verification[] = donnees.croise ? verifierCroise({ rapport: donnees.croise, bilan: bilanCroiseZone, titre: titreBrut, sous: sousBrut, pied, saisi, maintenant }) : donnees.solaire ? verifierSolaire({ rapport: donnees.solaire, vue: vueSolaire, stations: solaireZone, total: recus?.stations.length ?? 0, titre: titreBrut, sous: sousBrut, pied, saisi, maintenant }) : donnees.nappes ? verifierNappes({ rapport: donnees.nappes, vue: vueNappes, stations: nappesZone, total: recus?.stations.length ?? 0, titre: titreBrut, sous: sousBrut, pied, saisi, maintenant }) : donnees.froid ? verifierFroid({ rapport: donnees.froid, stations: froidZone, total: recus?.stations.length ?? 0, titre: titreBrut, sous: sousBrut, pied, saisi, maintenant }) : donnees.jamais ? verifierJamais({ rapport: donnees.jamais, bilanPasse: bilanPasse || joursComptes || eau, bilan: bilanJamaisZone, titre: titreBrut, sous: sousBrut, pied, saisi, maintenant }) : donnees.sols ? verifierSols({ rapport: donnees.sols, vue: vueSols, bilan: bilanSolsZone, titre: titreBrut, sous: sousBrut, pied, saisi, maintenant }) : donnees.rapport ? verifierRapport({ rapport: donnees.rapport, bilan: bilanZone, titre: titreBrut, sous: sousBrut, pied, saisi, maintenant }) : grandeur ? verifierVeille() : [
      // Mois ou records : la période annoncée vient du serveur, seule la fraîcheur du mois en cours reste à contrôler.
      ...verifierDonnees({ mode: donnees.mode, jour, complete: donnees.complete, jusqua: donnees.jusqua, debut: donnees.bilan || donnees.ecart ? donnees.jusqua : donnees.debut, nStations: donnees.stations.length, maintenant, ecartees: donnees.ecartees, nbJours: donnees.soleil?.jours.length }),
      ...verifierTextes({ titre: titreBrut, sous: sousBrut, pied, legende: sousLegende, stations: stationsZone, altMax, mode: donnees.mode, jour, complete: donnees.complete, jusqua: donnees.jusqua, debut: donnees.debut, saisiAMain: saisi, admises: recordsZone ? recordsZone.map((r) => r.valeur) : donnees.ecart || donnees.variation ? [moyenneDesEcarts(stationsZone, altMax) ?? 0] : undefined })
        // Carte ou sujet de records : le mot est juste, les valeurs viennent des séries de Météo-France.
        .map((x) => ((records || (recordsZone && titreSaisi == null && sousSaisi == null) || (sousSujet && sousBrut === sousSujet && !/\brecords?\b/i.test(titreBrut))) && x.libelle.startsWith('Pas d’exagération') ? { ...x, obtenus: x.points, detail: undefined, bloque: undefined } : x)),
    ];
    // Cartographie.
    v.push(proportion('carto', 'Toutes les bulles prévues sont placées', 6, placees.length, bulles.length, placees.length < bulles.length ? `${bulles.length - placees.length} bulle(s) sans place libre` : undefined));
    const rects = [...placees.map((b) => b.rect), ...etiquettes.map((e) => e.rect)];
    let chevauchements = 0;
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) if (seTouchent(rects[i], rects[j])) chevauchements++;
    v.push({ categorie: 'carto', libelle: 'Aucun texte ne se chevauche', points: 5, obtenus: chevauchements === 0 ? 5 : 0, detail: chevauchements ? `${chevauchements} chevauchement(s)` : undefined });
    const ecarts: number[] = [];
    if (champ?.grille && !surGrille) {
      // Pluie, rafales, soleil : toutes les stations de la zone (les bulles sont des maxima isolés, que le fond lissé n'atteint pas).
      const controlees = grandeur || duree || froid || nappes || solaire || verglas || soleilPrevu ? stationsZone.filter((x) => (x.alt ?? 0) <= altMax) : placees.map((b) => b.releve);
      for (const r of controlees) {
        const w = versMonde(r.lat, r.lon);
        const x = valeurChamp(champ.grille, w.x, w.y);
        if (x != null) ecarts.push(Math.abs(x - (pal.convertir?.(r.v) ?? r.v)));
      }
    }
    const ecartMoyen = ecarts.length ? ecarts.reduce((a, b) => a + b, 0) / ecarts.length : 0;
    const ecartMax = ecarts.length ? Math.max(...ecarts) : 0;
    const virgule = (x: number) => x.toFixed(1).replace('.', ',');
    // Pluie, rafales, soleil : écart rapporté à la valeur la plus forte (2,5 % de celle-ci compte comme 1°C pour la température).
    const echelleEcart = solaire ? (vueSolaire === 'ecart' ? 1.2 : Math.max(1, ...stationsZone.map((s) => s.v)) / 50) : nappes ? (vueNappes === 'niveau' ? 10 : 0.4) : duree || verglas ? 0.25 : froid ? Math.max(25, ...stationsZone.map((s) => Math.abs(s.v) / 40)) : grandeur || soleilPrevu ? Math.max(1, ...placees.map((b) => b.releve.v)) / 40 : 1;
    v.push({ categorie: 'carto', libelle: 'Couleurs cohérentes avec les valeurs', points: 4, obtenus: ecartMoyen / echelleEcart <= 2.5 ? 4 : ecartMoyen / echelleEcart <= 4 ? 2 : 0, detail: surGrille ? 'chaque carré a la couleur de sa valeur' : duree || froid || nappes || solaire || verglas || soleilPrevu ? `fond lissé comparé à ${nappes ? 'tous les puits' : verglas || soleilPrevu ? 'toutes les communes' : 'toutes les stations'}` : `écart moyen de ${virgule(ecartMoyen)} ${unite} (maximal ${virgule(ecartMax)} ${unite}) entre le fond coloré, lissé, et ${grandeur ? 'les stations' : 'les stations en bulle'}` });
    // Villes choisies : celles en bulle comptent aussi.
    const villesAttendues = choisiesZone.length ? 0 : Math.min(niveau === 'france' ? 5 : niveau === 'region' ? 3 : 1, villesDeLaZone.length);
    v.push({ categorie: 'carto', libelle: 'Villes de référence', points: 3, obtenus: !avecVilles || recordsZone || villesAttendues === 0 ? 3 : etiquettes.length >= villesAttendues ? 3 : etiquettes.length >= Math.ceil(villesAttendues / 2) ? 1.5 : 0, detail: avecVilles ? `${etiquettes.length} ville(s) étiquetée(s)` : 'noms des villes désactivés' });
    v.push({ categorie: 'carto', libelle: 'Frontières départementales lisibles', points: 2, obtenus: contoursDep.length > 0 ? 2 : 0 });
    // Graphique.
    const cadre: Rect = { x: mise.cadre.gauche, y: mise.cadre.haut, w: mise.cadre.droite - mise.cadre.gauche, h: mise.cadre.bas - mise.cadre.haut };
    const mauvais: string[] = [];
    if (mesures) {
      if (seTouchent(mesures.entete, cadre)) mauvais.push('le texte du haut déborde sur la carte');
      if (seTouchent(mesures.pied, cadre)) mauvais.push('la légende ou la source déborde sur la carte');
      if (seTouchent(mesures.entete, mesures.pied)) mauvais.push('le texte du haut touche la légende');
    }
    v.push({ categorie: 'graphique', libelle: 'Hiérarchie : titre, carte, légende, source sans chevauchement', points: 8, obtenus: mauvais.length ? 0 : 8, detail: mauvais.join(' ; ') || undefined });
    let pire = 21;
    for (const b of placees) pire = Math.min(pire, contraste(hexVersRvb(encreBulle(pal.rvb(b.releve.v))), pal.rvb(b.releve.v)));
    pire = Math.min(pire, contraste(hexVersRvb(hab.surlignage.texte), hexVersRvb(hab.surlignage[couleurSurlignage === 'bleu' ? 'bleu' : 'jaune'])));
    // Textes sur le fond de carte et dans les encadrés.
    pire = Math.min(pire, contraste(hexVersRvb(hab.titre), hexVersRvb(hab.mer)), contraste(hexVersRvb(hab.secondaire), hexVersRvb(hab.mer)));
    v.push({ categorie: 'graphique', libelle: 'Contraste des textes', points: 4, obtenus: pire >= 4.5 ? 4 : pire >= 3 ? 2 : 0, detail: `contraste minimal ${pire.toFixed(1).replace('.', ',')}:1` });
    v.push({ categorie: 'graphique', libelle: 'Marque visible', points: 3, obtenus: mesures && mesures.logoHauteur >= 24 ? 3 : 0 });
    const coupe = !!mesures && (mesures.titreDeborde || mesures.sousDeborde || mesures.piedDeborde);
    v.push({ categorie: 'graphique', libelle: 'Aucun texte coupé', points: 5, obtenus: coupe ? 0 : 5, detail: coupe ? 'un texte dépasse de sa zone' : undefined });
    // Lisibilité sur smartphone : le petit côté de l'affiche affiché sur 390 px.
    const echelle = 390 / Math.min(L, H);
    v.push({ categorie: 'mobile', libelle: 'Titre lisible (≥ 16 px à l’écran)', points: 3, obtenus: T.titre * echelle >= 16 ? 3 : 0, detail: `${Math.round(T.titre * echelle)} px` });
    v.push({ categorie: 'mobile', libelle: 'Valeurs des bulles lisibles (≥ 11 px)', points: 3, obtenus: 26 * echelle >= 11 ? 3 : 0, detail: `${Math.round(26 * echelle)} px` });
    v.push({ categorie: 'mobile', libelle: 'Petits textes lisibles (≥ 6,5 px)', points: 2, obtenus: 13.5 * echelle >= 6.5 ? 2 : 0, detail: `${(13.5 * echelle).toFixed(1).replace('.', ',')} px` });
    v.push({ categorie: 'mobile', libelle: 'Informations secondaires limitées', points: 3, obtenus: placees.length + etiquettes.length <= 14 ? 3 : 0, detail: `${placees.length} bulle(s), ${etiquettes.length} ville(s)` });
    const mots = compterMots(titre);
    const lignes = mesures?.titreLignes ?? 2;
    // En-tête suivi des extrêmes : chaque ligne se lit d'un coup d'œil, c'est leur longueur qui compte.
    const structure = titre.includes('\n');
    const lisible3s = structure ? (longueurTitreCorrecte(titre) ? 4 : 2) : mots <= 12 && lignes <= 3 ? 4 : mots <= 12 || lignes <= 3 ? 2 : 0;
    v.push({ categorie: 'mobile', libelle: 'Titre compréhensible en 3 secondes (lignes courtes)', points: 4, obtenus: lisible3s, detail: `${mots} mots, ${lignes} ligne(s)` });
    return noter(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordsZone, donnees, jour, maintenant, titreBrut, sousBrut, sousSujet, pied, sousLegende, altMax, titreSaisi, sousSaisi, placees, bulles, etiquettes, champ, avecVilles, contoursDep.length, mise, mesures, couleurSurlignage, L, H, T.titre, titre, hab, stationsZone, niveau, villesDeLaZone, grandeur, pal, choisiesZone, bilanZone, bilanSolsZone, vueSols, bilanJamaisZone, froidZone, nappesZone, vueNappes, solaireZone, vueSolaire, bilanCroiseZone, avecReleves]);
  const bloque = (controle?.bloquants.length ?? 0) > 0;

  const nomExport = (m: Mise) => `${normaliser(nomFichier).replace(/ /g, '-')}-${croise ? (donnees?.croise?.type === 'sols' ? `sols-et-pluie-${donnees.croise.pluie.jours.length}-jours-${donnees.croise.pluie.jours[0]}` : `temperature-et-pluie-${rapportPeriode?.du ?? ''}-au-${rapportPeriode?.au ?? ''}`) : solaire ? `energie-solaire-${vueSolaire}-${donnees?.solaire?.du ?? ''}-au-${donnees?.solaire?.au ?? ''}` : nappes ? `nappes-${vueNappes}-${donnees?.nappes?.du ?? ''}-au-${donnees?.nappes?.au ?? ''}` : froid ? `heures-de-froid-${vueFroid}-${donnees?.froid?.du ?? ''}-au-${donnees?.froid?.au ?? ''}` : jamais ? joursComptes ? `jours-de-${chaleur ? 'chaleur' : 'gel'}-${vueJamais}` : eau ? `pluie-moins-evaporation-${vueJamais}` : `${bilanPasse ? 'bilan' : 'jamais-vu'}-${mesureJamais}-${vueJamais}` : sols ? `sols-${vueSols}` : pluieNormale ? 'pluie-normale' : verglas ? `verglas-nuit-${donnees?.jour ?? ''}` : soleilPrevu ? `soleil-${donnees?.soleil?.jours.join('-et-') ?? ''}` : sansPluie ? `sans-pluie-${donnees?.jour ?? ''}` : sansGel ? `sans-gel-${donnees?.jour ?? ''}` : variation ? `variation-${periode}-${(donnees?.jusqua ?? '').slice(0, 13)}` : ecart ? `ecart-normale-${mesureEcart}` : (grandeur ?? mode)}${parametreJournee ? '-6h-6h' : ''}${recordsZone ? '-records' : ''}${donnees?.passe ? `-${donnees.passe.jour}` : donnees?.cumul ? `-totale-${donnees.cumul.du}-au-${donnees.cumul.au}` : donnees?.sols ? `-${donnees.sols.jour}` : donnees?.jamais ?? donnees?.rapport ? `-${(donnees.jamais ?? donnees.rapport)!.du}-au-${(donnees.jamais ?? donnees.rapport)!.au}` : donnees?.ecart ? `-${donnees.ecart.type === 'mois' ? donnees.ecart.du.slice(0, 7) : donnees.ecart.au}` : mode === 'direct' || verglas || soleilPrevu || croise || nappes || solaire || froid ? '' : jour === 0 ? (bilan ? `-${donnees?.bilan ? `${donnees.bilan.type}-${donnees.bilan.periode}` : bilan.type}` : grandeur ? '-du-jour' : '') : '-hier'}-${m.id === 'print' ? 'imprime' : m.id}${niveau === 'france' ? '' : `-${zoneEtat.nomFichier}`}`;

  async function exporterUn(m: Mise) {
    if (!carteRef.current) return;
    const taille = tailleSortie(m, largeurCm);
    await exporterEnJpg(carteRef.current, nomExport(m), m.L, m.H, hab.mer, taille.ratio, taille.dpi);
  }

  async function exporter() {
    if (!carteRef.current || bloque) return;
    setErreurExport(null);
    setEnExport(true);
    try {
      await exporterUn(mise);
    } catch (e) {
      console.error("Export de l'affiche des températures", e);
      setErreurExport("L'export a échoué. Réessayez dans un instant.");
    } finally {
      setEnExport(false);
    }
  }

  /** L'affiche animée, en vidéo MP4 (taille du JPG, sans son) ou en GIF : quatre captures (fond, couleurs, villes, tout), puis l'animation dessinée à partir d'elles. */
  async function exporterAnime(sortie: SortieVideo) {
    const noeud = carteRef.current;
    if (!noeud || bloque) return;
    setErreurExport(null);
    setEnExport(true);
    const avancer = (part: number) => setCreation({ sortie, part });
    avancer(0);
    const ratio = sortie === 'gif' ? 960 / Math.max(mise.L, mise.H) : tailleSortie(mise, largeurCm).ratio;
    const capturer = async (masques: string[]) => {
      const caches = masques.flatMap((m) => [...noeud.querySelectorAll<HTMLElement | SVGElement>(`[data-anim="${m}"]`)]);
      const avant = caches.map((e) => e.style.visibility);
      caches.forEach((e) => (e.style.visibility = 'hidden'));
      try {
        return await capturerCanevas(noeud, mise.L, mise.H, ratio, hab.mer);
      } finally {
        caches.forEach((e, i) => (e.style.visibility = avant[i]));
      }
    };
    try {
      const complet = await capturer([]);
      avancer(0.05);
      const villes = await capturer(['bulle']);
      avancer(0.1);
      const couleurs = await capturer(['bulle', 'ville']);
      avancer(0.15);
      const fond = await capturer(['bulle', 'ville', 'couleurs']);
      avancer(0.2);
      const { duree, dessiner } = dessinateurAffiche({ fond, couleurs, villes, complet }, placees, ratio, etiquettes.length > 0);
      if (final.fin) await policesFin();
      const ralenti = aVitesse(duree, dessiner, allure.vitesse);
      const anime = avecFin(ralenti.duree, ralenti.dessiner, final.fin, mise.L, mise.H, ratio);
      const blob = await encoderAnime(sortie, anime.duree, complet.width, complet.height, anime.dessiner, { progres: (p) => avancer(0.2 + 0.8 * p) });
      telechargerBlob(blob, `${nomExport(mise)}.${sortie}`);
    } catch (e) {
      console.error("Animation de l'affiche", e);
      setErreurExport(`${sortie === 'gif' ? 'Le GIF n’a pas pu être créé' : 'La vidéo n’a pas pu être créée (Chrome ou Edge à jour nécessaire)'}. Réessayez dans un instant.`);
    } finally {
      setCreation(null);
      setEnExport(false);
    }
  }

  /** Rafales ou pluie, du jour (depuis minuit) ou de la veille (7h00 à 7h00) : une image par heure, fondues l'une dans l'autre (MP4 ou GIF). */
  const heureParHeure = !!grandeur && GRANDEURS_HEURE.includes(grandeur) && !bilan && !jourPasse && !pluieTotale && !pluieNormale;
  async function exporterHeures(sortie: SortieVideo) {
    const noeud = carteRef.current;
    if (!noeud || bloque || !recus) return;
    setErreurExport(null);
    setEnExport(true);
    const avancer = (part: number) => setCreation({ sortie, part });
    avancer(0);
    const ratio = sortie === 'gif' ? 960 / Math.max(mise.L, mise.H) : tailleSortie(mise, largeurCm).ratio;
    const origine = recus;
    const images: HTMLCanvasElement[] = [];
    setLecture(false);
    const sorte: SorteHeures = animation ? sorteHeures : 'cumul';
    const lireHeures = async () => {
      const r = await fetch(`${urlDonnees(jour)}&heures=${sorte === 'chaque' ? 'chaque' : '1'}`);
      const json = await lireJson<ReponseTemperature & { erreur?: string }>(r).catch(() => null);
      if (!r.ok || !json?.heures?.length) throw new Error(json?.erreur ?? 'Relevés heure par heure indisponibles.');
      return json;
    };
    try {
      // Affiche animée : les relevés déjà lus, pour que la vidéo soit exactement celle de la page.
      const json = animation && anim?.sorte === sorte ? anim.json : await lireHeures();
      const heures = json.heures ?? [];
      for (let k = 0; k < heures.length; k++) {
        flushSync(() => setDonnees(imageHeure(json, k, sorte)));
        await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
        images.push(await capturerCanevas(noeud, mise.L, mise.H, ratio, hab.mer));
        avancer((0.6 * (k + 1)) / heures.length);
      }
      flushSync(() => setDonnees(origine));
      if (final.fin) await policesFin();
      // Chaque heure tient un peu plus d'une demi-seconde (0,8 s quand les couleurs montent et redescendent) ; la dernière reste à l'écran.
      const PAS = sorte === 'chaque' ? 0.8 : 0.6;
      const FONDU = 0.25;
      const duree = images.length * PAS + 2.5;
      const dessiner = (ctx: CanvasRenderingContext2D, t: number) => {
        const i = Math.min(images.length - 1, Math.floor(t / PAS));
        ctx.globalAlpha = 1;
        ctx.drawImage(images[i], 0, 0);
        const f = (t - i * PAS - (PAS - FONDU)) / FONDU;
        if (i + 1 < images.length && f > 0) {
          ctx.globalAlpha = Math.min(1, f);
          ctx.drawImage(images[i + 1], 0, 0);
          ctx.globalAlpha = 1;
        }
      };
      const ralenti = aVitesse(duree, dessiner, allure.vitesse);
      const anime = avecFin(ralenti.duree, ralenti.dessiner, final.fin, mise.L, mise.H, ratio);
      const blob = await encoderAnime(sortie, anime.duree, images[0].width, images[0].height, anime.dessiner, { progres: (p) => avancer(0.6 + 0.4 * p) });
      telechargerBlob(blob, `${nomExport(mise)}-${sorte === 'chaque' ? 'chaque-heure' : 'heure-par-heure'}.${sortie}`);
    } catch (e) {
      console.error('Animation heure par heure', e);
      flushSync(() => setDonnees(origine));
      setErreurExport(e instanceof Error && /indisponibles/.test(e.message) ? e.message : `${sortie === 'gif' ? 'Le GIF n’a pas pu être créé' : 'La vidéo n’a pas pu être créée (Chrome ou Edge à jour nécessaire)'}. Réessayez dans un instant.`);
    } finally {
      setCreation(null);
      setEnExport(false);
    }
  }

  /** Les trois formats numériques, l'un après l'autre (le navigateur peut demander d'autoriser plusieurs téléchargements). */
  async function exporterTous() {
    if (bloque) return;
    setErreurExport(null);
    setEnExport(true);
    const initial = formatId;
    try {
      for (const m of MISES.filter((x) => x.id !== 'print')) {
        flushSync(() => setFormatId(m.id));
        await new Promise((r) => setTimeout(r, 900));
        await exporterUn(m);
        await new Promise((r) => setTimeout(r, 500));
      }
    } catch (e) {
      console.error("Export des trois formats de l'affiche", e);
      setErreurExport("L'export a échoué. Réessayez dans un instant.");
    } finally {
      flushSync(() => setFormatId(initial));
      setEnExport(false);
    }
  }

  /** Données du texte (« Générer le texte » et « Texte IA ») : les relevés de l'affiche, rien d'autre. */
  const donneesTexte = (): CarteTexte | null => {
    if (!donnees) return null;
    const lieux = stationsZone.filter((s) => (s.alt ?? 0) <= altMax).map((s) => ({ lieu: `${nomPropre(s.nom)}${verglas ? ` (${s.v < 1 ? 'aucun risque' : `${risqueVerglas(s.v)}, de ${s.moment}`})` : ''}`, departement: s.dep, valeur: Math.round(s.v * 10) / 10 }));
    if (recordsZone?.length) lieux.splice(0, lieux.length, ...recordsZone.map((r) => ({ lieu: `${nomPropre(r.nom)} (record ; ${ancienRecord(r)})`, departement: r.dep, valeur: r.valeur })));
    if (lieux.length === 0) return null;
    // Deux mesures : la première est classée, l'autre écrite avec le lieu.
    if (croise) lieux.splice(0, lieux.length, ...stationsZone.map((s) => ({ lieu: `${nomPropre(s.nom)} (${momentCroise(croise, s.v)})`, departement: s.dep, valeur: decoder(s.v)[croise === 'temps' ? 0 : 1] })));
    // Rareté, jamais vu : le texte cite l'humidité, la pluie ou la température des villes, plus claire qu'un rang ou une année.
    const relire = (mailles: { x: number[]; y: number[] }, valeur: (i: number) => number) =>
      lieux.splice(0, lieux.length, ...lieuxMailles(mailles, stationsZone.map((s) => ({ nom: s.nom, lat: s.lat, lon: s.lon, alt: s.alt, dep: s.dep })), valeur).map((s) => ({ lieu: nomPropre(s.nom), departement: s.dep, valeur: s.v })));
    if (donnees.sols && (vueSols === 'rarete' || vueSols === 'classes')) relire(donnees.sols.mailles, (i) => humidite(donnees.sols!.mailles.valeur[i]));
    if (donnees.jamais && vueJamais !== 'ecart') relire(donnees.jamais.mailles, (i) => Math.round(donnees.jamais!.mailles.valeur[i] / (mesureJamais === 'pluie' || eau || joursComptes ? 10 : 100)) / 10);
    const nom = croise === 'temps' ? 'Écart de température à la normale 1991-2020 ; entre parenthèses, l’écart de la pluie' : croise ? 'Pluie prévue ; entre parenthèses, l’humidité du sol (100 % : réserve en eau pleine)' : solaire ? (vueSolaire === 'ecart' ? 'Énergie solaire reçue au sol : écart à la moyenne 1991-2020' : 'Énergie solaire reçue au sol') : nappes ? (vueNappes === 'mois' ? 'Nappes d’eau souterraine : évolution du niveau en un mois' : 'Nappes d’eau souterraine : place du niveau parmi les autres années aux mêmes dates (0 : le plus bas, 50 : habituel, 100 : le plus haut)') : froid ? (vueFroid === 'ecart' ? 'Heures de froid (moins de 7,2°C) : écart aux 10 hivers précédents' : 'Heures de froid (moins de 7,2°C)') : joursComptes ? `Jours de ${chaleur ? 'chaleur' : 'gel'}${vueJamais === 'ecart' ? ' : écart à la normale 1991-2020' : ''}` : eau ? `Pluie moins évaporation possible${vueJamais === 'ecart' ? ' : écart à la normale 1991-2020' : ', négatif quand il manque de l’eau'}` : jamais && vueJamais === 'ecart' ? `Écart à la normale 1991-2020 (${{ pluie: 'pluie', moy: 'température', maxi: 'maxi moyenne', mini: 'mini moyenne', eau: '', gel: '', chaud: '' }[mesureJamais]})` : jamais ? { pluie: 'Pluie tombée', moy: 'Température moyenne', maxi: 'Maxi moyenne', mini: 'Mini moyenne', eau: '', gel: '', chaud: '' }[mesureJamais] : sols ? (vueSols === 'ecart' ? 'Humidité des sols : écart à la normale 1991-2020' : 'Humidité des sols') : pluieNormale ? 'Pluie : écart à la normale 1991-2020' : verglas ? 'Niveau de risque de verglas prévu, de 0 (aucun) à 4 (sévère)' : soleilPrevu ? 'Durée de soleil prévue' : sansPluie ? 'Jours depuis la dernière pluie' : sansGel ? 'Jours depuis le dernier gel' : variation ? 'Variation de la température en 24 heures' : ecart ? 'Écarts à la normale 1991-2020' : infoVeille?.nom ?? (mode === 'direct' ? 'Températures relevées' : mode === 'maxi' ? 'Températures maximales relevées' : 'Températures minimales relevées');
    const rubrique = (sens: RubriqueTexte['sens']): RubriqueTexte => ({
      nom: `${nom} (${sens === 'plus hautes' ? 'les plus élevées' : 'les plus basses'})`,
      unite,
      sens,
      ...(signe || croise === 'temps' ? { ecart: true } : {}),
      ...((surGrille && (!jamais || joursComptes || eau || (vueJamais === 'ecart' && mesureJamais === 'pluie'))) || duree || froid || nappes || solaire || verglas || soleilPrevu ? { decimales: croise === 'temps' ? 1 : 0 } : {}),
      classement: [...lieux].sort((a, b) => (sens === 'plus hautes' ? b.valeur - a.valeur : a.valeur - b.valeur)).slice(0, 8),
      // Grille SIM : la moyenne qui compte est celle de toute la zone (dans le titre), pas celle des villes.
      stats: surGrille || duree || froid || nappes || solaire || verglas || soleilPrevu ? undefined : statsDe(lieux.map((l) => l.valeur)),
    });
    return {
      type: donnees.croise && bilanCroiseZone ? `${donnees.croise.type === 'temps' ? 'Température et pluie croisées, chacune par rapport à sa normale' : 'Pluie prévue et humidité des sols croisées'} ; toute la zone : ${resumeCroise(donnees.croise, bilanCroiseZone)}` : donnees.solaire ? `Énergie du soleil reçue sur un sol plat ; toute la zone : ${bilanSolaire(solaireZone) ? resumeSolaire(donnees.solaire, bilanSolaire(solaireZone)!) : 'aucune station équipée'}` : donnees.nappes ? `Niveau de l’eau dans les puits de mesure des nappes ; toute la zone : ${bilanNappes(nappesZone) ? resumeNappes(bilanNappes(nappesZone)!) : 'pas de comparaison'}` : donnees.froid ? `Heures à moins de 7,2°C, dont les arbres fruitiers ont besoin en hiver ; toute la zone : ${froidZone.length && bilanFroid(froidZone) ? resumeFroid(bilanFroid(froidZone)!) : 'pas de comparaison'}` : donnees.jamais && bilanJamaisZone ? `Comparaison aux mêmes dates depuis ${donnees.jamais.premiere} ; toute la zone : ${resumeJamais(bilanJamaisZone, donnees.jamais)}${autreBilan ? ` ; ${autreBilan.r.mesure === 'pluie' ? 'pluie' : 'température'} : ${resumeJamais(autreBilan.b, autreBilan.r)}` : ''}` : donnees.sols && bilanSolsZone ? `Humidité des sols (0 % : sol sec, 100 % : réserve en eau pleine) ; toute la zone : ${bilanSolsZone.valeur} %, normale ${bilanSolsZone.normale} %${phraseRang(bilanSolsZone, donnees.sols) ? ` ; ${phraseRang(bilanSolsZone, donnees.sols)}` : ''}${vueSols === 'classes' && resumeClassesSols(bilanSolsZone) ? ` ; ${resumeClassesSols(bilanSolsZone)}` : ''}` : donnees.rapport && bilanZone ? `Pluie par rapport à la normale 1991-2020 des mêmes dates ; toute la zone : ${pourcentSigne(bilanZone.ecart ?? 0)} % (${formatMm(bilanZone.pluie)} mm tombés, ${formatMm(bilanZone.normale)} mm normalement)` : records ? `Records de climatologie des stations Météo-France : ${legendeTitre.toLowerCase()}` : `Observations des stations Météo-France : ${legendeTitre.toLowerCase()}`,
      // L'en-tête seul (« Températures observées ») : les extrêmes sont déjà dans les rubriques. Grille SIM : avec le chiffre de la zone.
      titre: (surGrille ? titre.split('\n').slice(0, 2).join('. ') : enTete).replace(/[[\]]/g, ''),
      periode: donnees.croise
        ? donnees.croise.type === 'temps' ? periodeEnClair(donnees.croise.t).toLowerCase() : `prévision ${joursPluie(donnees.croise.pluie.jours)}`
        : donnees.passe
        ? `${datePasseeLongue(donnees.passe.jour)} (journée climatologique Météo-France)`
        : donnees.solaire
        ? periodePluie(donnees.solaire)
        : donnees.nappes
        ? periodeNappes(donnees.nappes).toLowerCase()
        : donnees.froid
        ? periodePluie(donnees.froid)
        : donnees.cumul
        ? `pluie additionnée ${periodePluie(donnees.cumul)} (${nbJours(donnees.cumul)} jours)`
        : donnees.jamais
        ? periodeEnClair(donnees.jamais).toLowerCase()
        : donnees.sols
        ? jourSols(donnees.sols.jour)
        : donnees.rapport
        ? `${periodePluie(donnees.rapport)} (${nbJours(donnees.rapport)} jours)`
        : donnees.verglas
        ? nuitEnClair(donnees.verglas.soir).toLowerCase()
        : donnees.soleil
        ? joursEnClair(donnees.soleil.jours).toLowerCase()
        : donnees.sansPluie
        ? `au ${jourLong(donnees.sansPluie.jour)}`
        : donnees.sansGel
        ? `au ${jourLong(donnees.sansGel.jour)}`
        : donnees.variation
        ? periodeVariation(donnees.variation)
        : donnees.ecart
        ? `relevés ${periodeEcart(donnees.ecart)}`
        : donnees.bilan
        ? `${records ? 'records depuis le début des mesures, ' : ''}${periodeEnLettres(donnees.bilan)}${donnees.bilan.enCours ? ' (données provisoires)' : ''}`
        : grandeur
        ? donnees.heureSeule
          ? `${jourCourt(donnees.debut)}, de ${heureParis(donnees.debut)} à ${heureParis(jusqua)}${jour === 0 ? ' (données provisoires)' : ''}`
          : jour === 0
          ? `aujourd’hui de 0h00 à ${heureParis(jusqua)} (données provisoires)`
          : `journée climatologique Météo-France du ${jourCourt(donnees.debut)} ${heureParis(donnees.debut)} au lendemain ${heureParis(donnees.debut)}`
        : mode === 'direct'
          ? `relevé de ${heureParis(jusqua)}`
          : jourEntier || jour === -1
            ? sixASix
              ? `24 heures du ${jourCourt(donnees.debut)} ${heureDebut} au lendemain ${heureDebut} (journée climatologique Météo-France)`
              : `journée du ${jourCourt(donnees.debut)}`
            : `de ${heureDebut} à ${heureParis(jusqua)} (données provisoires)`,
      zone: nomZone || 'France',
      source: donnees.croise?.type === 'sols' ? `Météo-France (humidité des sols), pluie prévue par ${donnees.croise.pluie.modele} ; indicatif, ce n’est pas la vigilance officielle` : verglas ? 'Prévisions de Météo-France ; estimation indicative, ce n’est pas la vigilance officielle' : soleilPrevu ? `Prévisions ${donnees.soleil?.source === 'Centre européen' ? 'du Centre européen' : 'de Météo-France'} ; durée de soleil estimée d’après les nuages` : surGrille ? 'Météo-France, analyse SIM par carrés de 8 km' : `Stations Météo-France${sansSecondaires ? ' principales' : ''}${sansMontagne ? ' (stations de plus de 1000 m écartées)' : ''}${mentionAjouts}`,
      rubriques: grandeur || verglas || croise === 'sols' ? [rubrique('plus hautes')] : (croise ? (bilanCroiseZone?.a ?? 0) < 0 : jamais ? bilanJamaisZone?.sens === 'bas' : sols ? solsSecs(vueSols, bilanSolsZone) : pluieNormale ? (bilanZone?.ecart ?? 0) < 0 : ecart || variation ? (moyenneDesEcarts(stationsZone, altMax) ?? 0) < 0 : mode === 'mini') ? [rubrique('plus basses'), rubrique('plus hautes')] : [rubrique('plus hautes'), rubrique('plus basses')],
    };
  };

  const bouton = (actif: boolean) => `rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${actif ? 'border-brand bg-brand text-white' : 'border-border bg-bg hover:border-brand'}`;
  const champTexte = 'w-full rounded-lg border border-border bg-surface p-1.5 text-sm';

  const styleSurlignage: CSSProperties = {
    display: 'inline-block',
    padding: '0 14px',
    margin: '0 2px',
    borderRadius: 14,
    lineHeight: 1.12,
    whiteSpace: 'nowrap',
    background: hab.surlignage[couleurSurlignage === 'bleu' ? 'bleu' : 'jaune'],
    color: hab.surlignage.texte,
  };
  // Titre : sur une ligne, ou un en-tête (en capitales) suivi d'une ligne par extrême.
  const [enTete, ...lignesDetail] = titre.split('\n');
  const structure = lignesDetail.length > 0;
  const morceaux = (ligne: string) => ligne.split(/(\[[^\]]*\])/).filter((m) => m !== '');
  /** En-tête en capitales : le « h » des heures reste en minuscule (« 18h00 », « 18h–19h »), comme dans la pastille. */
  const heuresMinuscules = (texte: string) => texte.split(/(\dh(?=\d|\b))/).map((m, i) => (/^\dh$/.test(m) ? <span key={i}>{m[0]}<span style={{ textTransform: 'none' }}>h</span></span> : m));
  /** En-tête : sur une ligne tant que sa longueur le permet. */
  const tailleEnTete = Math.round(Math.max(30, Math.min(T.titre * 0.85, T.w / (enTete.length * 0.68))));
  /** Lignes suivantes, grille SIM : un peu plus petites quand cela suffit à les garder sur une ligne (noms de villes longs). */
  const tailleLigne = (ligne: string) => {
    const [normale, entiere] = [T.sous + 1, Math.floor(T.w / (ligne.replace(/[[\]]/g, '').length * 0.535))];
    return (surGrille || nappes || solaire) && entiere < normale && entiere >= normale * 0.8 ? entiere : normale;
  };
  /** Deux extrêmes de température : le froid en bleu, le doux en jaune ; pluie : le manque en jaune, le surplus en bleu (sauf couleur imposée). */
  const surlignageDetail = (i: number, texte: string): CSSProperties => ({
    padding: '0 8px',
    borderRadius: 8,
    fontWeight: 800,
    whiteSpace: 'nowrap',
    background: hab.surlignage[surlignage === 'auto' && croise === 'sols' ? (/mm/.test(texte) ? 'bleu' : 'jaune') : surlignage === 'auto' && (bilanPasse || (croise && /^\[?[+−-]/.test(texte))) ? (/^\[?[−-]/.test(texte) === /%/.test(texte) ? 'jaune' : 'bleu') : surlignage === 'auto' && pluieNormale ? (/^\[[−-]/.test(texte) ? 'jaune' : 'bleu') : surlignage === 'auto' && variation ? (/^\[?[−-]/.test(texte) ? 'bleu' : 'jaune') : surlignage === 'auto' && (duree || soleilPrevu || (verglas && couleurSurlignage === 'jaune')) ? (i === 0 ? 'jaune' : 'bleu') : surlignage === 'auto' && !grandeur && !relatif && lignesDetail.length === 2 ? (i === 0 ? 'bleu' : 'jaune') : couleurSurlignage],
    color: hab.surlignage.texte,
  });

  const visible = (a: { minX: number; minY: number; maxX: number; maxY: number }) =>
    a.maxX * vue.echelle + vue.tx >= -20 && a.minX * vue.echelle + vue.tx <= L + 20 && a.maxY * vue.echelle + vue.ty >= -20 && a.minY * vue.echelle + vue.ty <= H + 20;

  const tailleChoisie = tailleSortie(mise, largeurCm);

  return (
    <div className="min-w-0" ref={colonneRef}>
      {!miniature && (
      <div className="mb-3 flex flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border border-border bg-surface p-3">
        <ChoixFormatExport className="w-full" format={formatId} onFormat={(id) => setFormatId(id as IdFormat)} largeurCm={largeurCm} onLargeurCm={setLargeurCm} note={false} />
        <ChoixZone etat={zoneEtat} />
        <ChoixVilles
          etat={choixVilles}
          note={surGrille ? 'Chaque ville a la valeur de son carré de 8 km. Les extrêmes restent affichés (réglage « Extrêmes en bulle »).' : `En bulle : le relevé de la station la plus proche (12 km au plus) ; sans station proche, seul le nom de la ville est écrit. Les extrêmes restent affichés (réglage « Extrêmes en bulle »).${
            sansMontagne && choisiesZone.some((v) => v.alt > 900) ? ' Pour les villes de montagne, décoche « Sans stations au-dessus de 1000 m ».' : ''
          }`}
        />
        {!imposee && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Carte">
          {MODES.map((m) => (
            <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => { setMode(m.id); if (m.id === 'direct') setJour(0); }} className={bouton(mode === m.id)}>
              {m.libelle}
            </button>
          ))}
        </div>
        )}
        {mode !== 'direct' && !imposee && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Jour">
            {([[0, 'Aujourd’hui'], [-1, 'Hier']] as const).map(([j, libelle]) => (
              <button key={j} type="button" aria-pressed={jour === j} onClick={() => setJour(j)} className={bouton(jour === j)}>
                {libelle}
              </button>
            ))}
          </div>
        )}
        {animation && (
          <div className="flex w-full flex-wrap items-end gap-x-4 gap-y-2">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Journée">
              <span className="text-sm font-medium">Journée :</span>
              {([[0, 'Aujourd’hui, depuis minuit'], [-1, `Hier, de ${heureSixUtc} à ${heureSixUtc}`]] as const).map(([j, libelle]) => (
                <button key={j} type="button" aria-pressed={jour === j} onClick={() => setJour(j)} className={bouton(jour === j)}>
                  {libelle}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Couleurs">
              <span className="text-sm font-medium">Couleurs :</span>
              {([['chaque', grandeur === 'pluie' ? 'La pluie de chaque heure' : 'La rafale de chaque heure'], ['cumul', grandeur === 'pluie' ? 'Le cumul depuis le début' : 'La plus forte depuis le début']] as const).map(([id, libelle]) => (
                <button key={id} type="button" aria-pressed={sorteHeures === id} onClick={() => setSorteHeures(id)} className={bouton(sorteHeures === id)}>
                  {libelle}
                </button>
              ))}
            </div>
          </div>
        )}
        {variation && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Durée de la variation">
            {DUREES_VARIATION.map((d) => (
              <button key={d} type="button" aria-pressed={periode === `${d}h`} onClick={() => setPeriode(`${d}h`)} className={bouton(periode === `${d}h`)}>
                En {d} heures
              </button>
            ))}
          </div>
        )}
        {verglas && (releves?.verglas?.nuits.length ?? 0) > 1 && (
          <div className="flex w-full flex-wrap gap-1.5" role="group" aria-label="Nuit">
            {releves!.verglas!.nuits.map((n) => (
              <button key={n} type="button" aria-pressed={releves!.verglas!.soir === n} onClick={() => setPeriode(n)} className={bouton(releves!.verglas!.soir === n)}>
                {nuitCourte(n)}
              </button>
            ))}
          </div>
        )}
        {soleilPrevu && (releves?.soleil?.choix.length ?? 0) > 1 && (
          <div className="flex w-full flex-wrap gap-1.5" role="group" aria-label="Jours">
            {[releves!.soleil!.choix, ...releves!.soleil!.choix.map((j) => [j])].map((l) => {
              const actif = releves!.soleil!.jours.join() === l.join();
              return (
                <button key={l.join()} type="button" aria-pressed={actif} onClick={() => setPeriode(l.length > 1 ? '' : l[0])} className={bouton(actif)}>
                  {boutonSoleil(l)}
                </button>
              );
            })}
          </div>
        )}
        {sols && (
          <div className="flex w-full flex-wrap items-end gap-x-3 gap-y-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Vue de la carte">
              {VUES_SOLS.map((v) => (
                <button key={v.id} type="button" aria-pressed={vueSols === v.id} onClick={() => setVueSols(v.id)} className={bouton(vueSols === v.id)}>
                  {v.nom}
                </button>
              ))}
            </div>
            <label className="text-sm font-medium">
              <span className="mb-1 block">Aller à</span>
              <select value="" onChange={(e) => releves?.sols && setPeriode(Number(e.target.value) ? ajouterJours(releves.sols.max, -Number(e.target.value)) : '')} className={selectBarre}>
                <option value="" disabled>
                  Choisir…
                </option>
                {JOURS_SOLS.map(([nom, n]) => (
                  <option key={nom} value={n}>
                    {nom}
                  </option>
                ))}
              </select>
            </label>
            <ChoixJour sols={releves?.sols} choisir={setPeriode} />
          </div>
        )}
        {solaire && (
          <div className="flex w-full flex-wrap items-end gap-x-3 gap-y-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Vue de la carte">
              {VUES_SOLAIRE.map((v) => (
                <button key={v.id} type="button" aria-pressed={vueSolaire === v.id} onClick={() => setVueSolaire(v.id)} className={bouton(vueSolaire === v.id)}>
                  {v.nom}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Période">
              {PERIODES_SOLAIRE.map((p) => (
                <button key={p.id} type="button" aria-pressed={periode === p.id} onClick={() => setPeriode(p.id)} className={bouton(periode === p.id)}>
                  {p.id === 'janv' && recus?.solaire?.periode === 'janv' && periode === 'janv' && !recus.solaire.enCours ? `Année ${recus.solaire.annee}` : p.nom}
                </button>
              ))}
            </div>
            <label className="text-sm font-medium">
              <span className="mb-1 block">Une année passée</span>
              <select value={/^\d{4}$/.test(periode) ? periode : ''} onChange={(e) => setPeriode(e.target.value || 'janv')} className={selectBarre}>
                <option value="">Choisir…</option>
                {anneesSolaires.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </label>
          </div>
        )}
        {nappes && (
          <div className="flex w-full flex-wrap items-end gap-x-3 gap-y-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Vue de la carte">
              {VUES_NAPPES.map((v) => (
                <button key={v.id} type="button" aria-pressed={vueNappes === v.id} onClick={() => setVueNappes(v.id)} className={bouton(vueNappes === v.id)}>
                  {v.nom}
                </button>
              ))}
            </div>
            <ChoixNappes nappes={recus?.nappes} choisir={setPeriode} bouton={bouton} />
          </div>
        )}
        {jourPasse && (
          <ChoixJourPasse
            passe={recus?.passe}
            mesure={mesurePasse}
            choisirMesure={(m) => {
              setMesurePasse(m);
              setSansMontagne(m === 'tx' || m === 'tn');
            }}
            choisir={setPeriode}
            bouton={bouton}
          />
        )}
        {croise === 'sols' && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Durée de la prévision">
            {DUREES_CROISE.map((d) => (
              <button key={d.id} type="button" aria-pressed={periode === d.id} onClick={() => setPeriode(d.id)} className={bouton(periode === d.id)}>
                {d.nom}
              </button>
            ))}
          </div>
        )}
        {froid && (
          <div className="flex w-full flex-wrap items-end gap-x-3 gap-y-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Vue de la carte">
              {VUES_FROID.map((v) => (
                <button key={v.id} type="button" aria-pressed={vueFroid === v.id} onClick={() => setVueFroid(v.id)} className={bouton(vueFroid === v.id)}>
                  {v.nom}
                </button>
              ))}
            </div>
            <ChoixFroid froid={recus?.froid} choisir={setPeriode} bouton={bouton} />
          </div>
        )}
        {jamais && (
          <div className="flex w-full flex-wrap items-end gap-x-3 gap-y-2">
            {!joursComptes && !eau && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mesure">
              {MESURES_JAMAIS.map((m) => (
                <button key={m.id} type="button" aria-pressed={mesureJamais === m.id} onClick={() => setMesureJamais(m.id)} className={bouton(mesureJamais === m.id)}>
                  {m.nom}
                </button>
              ))}
            </div>
            )}
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Vue de la carte">
              {(joursComptes ? VUES_JOURS : eau ? VUES_EAU : bilanPasse ? [...VUES_JAMAIS].reverse() : VUES_JAMAIS).map((v) => (
                <button key={v.id} type="button" aria-pressed={vueJamais === v.id} onClick={() => setVueJamais(v.id)} className={bouton(vueJamais === v.id)}>
                  {v.nom}
                </button>
              ))}
            </div>
          </div>
        )}
        {(bilanPasse || joursComptes || eau || croise === 'temps') && (
          <div className="flex w-full flex-wrap items-end gap-x-3 gap-y-2">
            <ChoixPeriodeEntiere rapport={rapportPeriode} choisir={(du, au) => setPeriode(`${du}_${au}`)} />
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Période">
              {(eau ? ([['annee-auto', 'Année'], ['recharge', 'Automne et hiver'], ['pousse', 'Printemps et été'], ['mois-entier', 'Dernier mois entier'], ['30j', '30 derniers jours']] as [string, string][]) : [...(chaleur ? [['annee-chaud', 'Année'], ['ete', 'Été']] : joursComptes ? [['saison-gel', 'Saison froide']] : []), ['mois-entier', 'Dernier mois entier'], ...(chaleur ? [] : [['annee-auto', 'Année']])] as [string, string][]).map(([id, texte]) => {
                const r = rapportPeriode;
                const b = r && bornesJamais(id, r.min, r.max);
                const actif = !!r && b!.du === r.du && b!.au === r.au;
                return (
                  <button key={id} type="button" aria-pressed={actif} onClick={() => setPeriode(id)} className={bouton(actif)}>
                    {id === 'recharge' && b ? (b.au === r!.max ? `Depuis le 1er septembre ${b.du.slice(0, 4)}` : `Septembre ${b.du.slice(0, 4)} à mars ${b.au.slice(0, 4)}`) : id === 'pousse' && b ? (b.au === r!.max ? `Depuis le 1er avril ${b.du.slice(0, 4)}` : `Avril à août ${b.du.slice(0, 4)}`) : id === 'saison-gel' && b ? (b.au === r!.max ? `Depuis le 1er octobre ${b.du.slice(0, 4)}` : `Saison froide ${b.du.slice(0, 4)}-${b.au.slice(0, 4)}`) : id === 'ete' && b ? (b.au.endsWith('-08-31') ? `Été ${b.du.slice(0, 4)}` : `Depuis le 1er juin ${b.du.slice(0, 4)}`) : (id === 'annee-auto' || id === 'annee-chaud') && b ? (b.au === r!.max ? `Depuis le 1er janvier ${b.du.slice(0, 4)}` : `Année ${b.du.slice(0, 4)}`) : texte}
                  </button>
                );
              })}
              {([[-1, 'Un an plus tôt'], [1, 'Un an plus tard']] as const).map(([pas, texte]) => {
                const r = rapportPeriode;
                const b = r && decalerPeriode(r, pas);
                return (
                  <button key={pas} type="button" disabled={!b || b.du < DEBUT_JAMAIS || b.au > r!.max} onClick={() => setPeriode(`${b!.du}_${b!.au}`)} className={`${bouton(false)} disabled:opacity-50`}>
                    {texte}
                  </button>
                );
              })}
            </div>
            {(joursComptes || eau || croise) && <ChoixDates cumul={rapportPeriode} unAn choisir={(du, au) => setPeriode(`${du}_${au}`)} />}
          </div>
        )}
        {(pluieTotale || pluieNormale || (jamais && !bilanPasse && !joursComptes && !eau)) && (
          <div className="flex w-full flex-wrap items-end gap-x-3 gap-y-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Période">
              {DUREES_PLUIE.map((d) => {
                // Du jamais vu : la durée affichée, quel que soit le réglage qui y a mené.
                const r = releves?.jamais;
                const b = r && bornesPluie(d.id, r.min, r.max);
                const actif = jamais ? !!r && b!.du === r.du && b!.au === r.au : periode === d.id;
                return (
                  <button key={d.id} type="button" aria-pressed={actif} onClick={() => setPeriode(d.id)} className={bouton(actif)}>
                    {d.nom}
                  </button>
                );
              })}
            </div>
            {jamais && <ChoixPeriodeEntiere rapport={releves?.jamais} choisir={(du, au) => setPeriode(`${du}_${au}`)} />}
            <ChoixDates cumul={donnees?.jamais ?? donnees?.rapport ?? donnees?.cumul} unAn={!!jamais} choisir={(du, au) => setPeriode(`${du}_${au}`)} />
          </div>
        )}
        {bilan?.type === 'mois' && (
          <label className="text-sm font-medium">
            <span className="mb-1 block">Mois</span>
            <select value={periode} onChange={(e) => setPeriode(e.target.value)} className={selectBarre}>
              {moisObserves(maintenant).map((m, i) => (
                <option key={m.id} value={i === 0 ? '' : m.id}>
                  {m.nom}
                  {i === 0 ? ' (en cours)' : m.id === '2026-09' ? ' (depuis le 20)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        {bilan?.type === 'record-mois' && (
          <label className="text-sm font-medium">
            <span className="mb-1 block">Mois</span>
            <select value={periode || (donnees?.bilan?.periode ?? '')} onChange={(e) => setPeriode(e.target.value)} className={selectBarre}>
              {!periode && !donnees && <option value="">Mois en cours</option>}
              {MOIS_FR.map((m, i) => (
                <option key={m} value={String(i + 1).padStart(2, '0')}>
                  {m}
                </option>
              ))}
            </select>
          </label>
        )}
        {bilan?.type === 'record-jour' && (
          <label className="text-sm font-medium">
            <span className="mb-1 block">Jour (l’année ne compte pas)</span>
            <input type="date" value={`${new Date(maintenant).getFullYear()}-${periode || (donnees?.bilan?.periode ?? '01-01')}`} onChange={(e) => /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) && setPeriode(e.target.value.slice(5))} className={selectBarre} />
          </label>
        )}
        {ecart && (
          <>
            <label className="text-sm font-medium">
              <span className="mb-1 block">Période</span>
              <select value={periode} onChange={(e) => setPeriode(e.target.value)} className={selectBarre}>
                <option value="">Hier (dernière journée complète)</option>
                {moisObserves(maintenant).map((m, i) => (
                  <option key={m.id} value={m.id}>
                    {m.nom}
                    {i === 0 ? ' (en cours)' : m.id === '2026-09' ? ' (depuis le 20)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mesure">
              {MESURES_ECART.map((m) => (
                <button key={m.id} type="button" aria-pressed={mesureEcart === m.id} onClick={() => setMesureEcart(m.id)} className={bouton(mesureEcart === m.id)}>
                  {m.nom}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={avecReleves} onChange={(e) => setAvecReleves(e.target.checked)} />
              Écrire les températures relevées
            </label>
          </>
        )}
        {surGrille && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dessin de la carte">
            {([[false, 'Carrés de 8 km'], [true, 'Fondu']] as const).map(([f, libelle]) => (
              <button key={libelle} type="button" aria-pressed={fondu === f} onClick={() => setFondu(f)} className={bouton(fondu === f)}>
                {libelle}
              </button>
            ))}
          </div>
        )}
        {mode === 'maxi' && !grandeur && !bilan && !relatif && !jourPasse && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Journée des maximales">
            {([['6-6', '6 h → 6 h (Météo-France)'], ['0-24', '0 h → 24 h']] as const).map(([j, libelle]) => (
              <button key={j} type="button" aria-pressed={journee === j} title={j === '6-6' ? 'Journée climatologique de Météo-France : de 6 h UTC à 6 h UTC le lendemain (7 h à 7 h en hiver, 8 h à 8 h en été, heure de Paris)' : 'De minuit à minuit, heure de Paris'} onClick={() => setJournee(j)} className={bouton(journee === j)}>
                {libelle}
              </button>
            ))}
          </div>
        )}
        {recordsPossibles && (
          <div className={`flex w-full flex-wrap items-center gap-3 rounded-xl border-2 border-amber-500 px-4 py-3 text-sm font-medium ${seulsRecords ? 'bg-amber-100 text-amber-950' : 'bg-amber-50 text-amber-900'}`} role="group" aria-label="Records de la journée">
            <label className="flex cursor-pointer items-center gap-2.5 text-lg font-bold" title="N’affiche que les stations qui ont battu un record dans la journée">
              <input
                type="checkbox"
                className="h-6 w-6 shrink-0 accent-amber-600"
                checked={seulsRecords}
                onChange={(e) => {
                  setSeulsRecords(e.target.checked);
                  setTitreSaisi(null);
                  setSousSaisi(null);
                }}
              />
              🏆 Seulement les records {familleRecords === 'cold' ? 'de froid ' : ''}de la journée
            </label>
            {seulsRecords && (
              <>
                <select aria-label="Sorte de records" value={choixRecords} onChange={(e) => setChoixRecords(e.target.value as ChoixRecords)} className={selectBarre}>
                  {CHOIX_RECORDS.map(([id, nom]) => (
                    <option key={id} value={id}>
                      {nom}
                    </option>
                  ))}
                </select>
                <select aria-label="Nombre de records" value={nbRecords} onChange={(e) => setNbRecords(Number(e.target.value))} className={selectBarre}>
                  {NB_RECORDS.map((n) => (
                    <option key={n} value={n}>
                      {n ? `${n} records` : 'Le plus possible'}
                    </option>
                  ))}
                </select>
                <span role="status" className="text-sm font-semibold">
                  {recordsLus
                    ? !recordsZone
                      ? `Aucun record ${familleRecords === 'cold' ? 'de froid ' : ''}battu dans cette zone : carte habituelle.`
                      : `${lieuxAffiches} affiché${lieuxAffiches > 1 ? 's' : ''} sur ${recordsZone.length} battu${recordsZone.length > 1 ? 's' : ''}${lieuxAffiches < Math.min(nbRecords || Infinity, recordsZone.length) ? ' (plus de place pour les autres)' : ''}`
                    : erreurRecords || (joursRecords && donnees)
                      ? 'Records de ce jour indisponibles pour l’instant.'
                      : 'Lecture des records…'}
                </span>
              </>
            )}
          </div>
        )}
        {!recordsZone && <label className="text-sm font-medium">
          <span className="mb-1 block">Extrêmes en bulle</span>
          <select value={extremesRetenus} onChange={(e) => setNbExtremes(Number(e.target.value))} className={selectBarre}>
            {choisiesZone.length > 0 && <option value={0}>Aucun : seulement mes villes</option>}
            {[1, 2, 3].map((n) => (
              <option key={n} value={n}>
                {croise ? `${n} du cas principal + ${n} des autres cas` : releves?.jamais ? `${n} plus ${motsJamais(releves.jamais).bas[0]} + ${n} plus ${motsJamais(releves.jamais).haut[0]}` : sols ? `${n} plus sec${n > 1 ? 's' : ''} + ${n} plus humide${n > 1 ? 's' : ''}` : pluieNormale ? `${n} plus sec${n > 1 ? 's' : ''} + ${n} plus arrosé${n > 1 ? 's' : ''}` : pluieTotale ? `${n * 2} extrêmes, dont le moins arrosé` : grandeur ? `${n * 2} valeurs les plus fortes` : verglas ? `${n * 2} lieux les plus exposés` : soleilPrevu ? `${n * 2} lieux, dont le moins ensoleillé` : solaire || froid ? `${n} avec le moins + ${n} avec le plus` : duree ? `${n * 2} plus longues durées sans ${sansPluie ? 'pluie' : 'gel'}` : variation ? `${n} plus forte${n > 1 ? 's' : ''} baisse${n > 1 ? 's' : ''} + ${n} plus forte${n > 1 ? 's' : ''} hausse${n > 1 ? 's' : ''}` : `${n} plus froid${n > 1 ? 's' : ''} + ${n} plus chaud${n > 1 ? 's' : ''}`}
              </option>
            ))}
          </select>
        </label>}
        <label className="text-sm font-medium">
          <span className="mb-1 block">Style du titre</span>
          <select
            value={style}
            onChange={(e) => {
              setStyle(e.target.value as typeof style);
              setTitreSaisi(null);
              setSousSaisi(null);
            }}
            className={selectBarre}
          >
            <option value="auto">Automatique{propositions ? ` : ${STYLES_TITRE.find((s) => s.id === propositions.choix)?.libelle.split(' (')[0].toLowerCase()}` : ''}</option>
            {STYLES_TITRE.map((s) => (
              <option key={s.id} value={s.id}>
                {s.libelle}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Couleurs</span>
          <select value={habillageId} onChange={(e) => setHabillageId(e.target.value as IdHabillage)} className={selectBarre}>
            <option value="journal">Journal : ivoire et gris (par défaut)</option>
            <option value="chaud">Chaleureux : sable et brun</option>
            <option value="marine">Bleu nuit (ancien)</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Surlignage du titre</span>
          <select value={surlignage} onChange={(e) => setSurlignage(e.target.value as typeof surlignage)} className={selectBarre}>
            <option value="auto">Automatique</option>
            <option value="bleu">Bleu clair</option>
            <option value="jaune">Jaune</option>
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-3 pb-0.5">
          <label className="flex items-center gap-1.5 text-sm font-medium">
            <input type="checkbox" checked={avecVilles} onChange={(e) => setAvecVilles(e.target.checked)} />
            Noms des villes
          </label>
          {imposee && !recordsZone && (
            <label className="flex items-center gap-1.5 text-sm font-medium" title="Chaque ville avec sa valeur ; Perpignan est toujours affiché quand il est dans la zone">
              Villes avec leur valeur
              <select value={nbVilles} disabled={!avecVilles} onChange={(e) => choisirNbVilles(Number(e.target.value))} className={selectBarre}>
                <option value={0}>Automatique</option>
                {NB_VILLES.map((n) => (
                  <option key={n} value={n}>
                    {n} villes
                  </option>
                ))}
              </select>
              {nbVilles > 0 && avecVilles && donnees && lieuxAffiches < nbVilles && <span className="text-xs font-normal text-muted">{lieuxAffiches} lieux affichés : {surGrille || verglas || soleilPrevu ? '' : 'pas d’autre station ou '}plus de place</span>}
            </label>
          )}
          {!surGrille && (<>
          <label className="flex items-center gap-1.5 text-sm font-medium" title="Ignore les stations au-dessus de 1000 m : ni bulle, ni couleur">
            <input type="checkbox" checked={sansMontagne} onChange={(e) => setSansMontagne(e.target.checked)} />
            Sans {verglas || soleilPrevu ? 'communes' : 'stations'} au-dessus de 1000 m
          </label>
          {!verglas && !soleilPrevu && <label className="flex items-center gap-1.5 text-sm font-medium" title="Ne garde que les stations principales de Météo-France : les secondaires n’ont ni bulle, ni couleur">
            <input type="checkbox" checked={sansSecondaires} onChange={(e) => choisirSansSecondaires(e.target.checked)} />
            Sans stations secondaires
          </label>}
          </>)}
          <button type="button" onClick={exporter} disabled={enExport || !donnees || bloque} title={bloque ? 'Publication bloquée : voir le contrôle qualité' : undefined} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
            {enExport ? 'Export…' : `Exporter en JPG (${tailleChoisie.largeur} × ${tailleChoisie.hauteur})`}
          </button>
          {formatId !== 'print' && (
            <button type="button" onClick={exporterTous} disabled={enExport || !donnees || bloque} title={bloque ? 'Publication bloquée : voir le contrôle qualité' : 'Télécharge les formats 4:5, 16:9 et 9:16'} className="rounded-lg border border-red-600 px-3 py-1.5 text-sm font-semibold text-red-600 disabled:opacity-60">
              Exporter les 3 formats
            </button>
          )}
          {formatId !== 'print' && (
            <>
              <button type="button" onClick={() => exporterAnime('mp4')} disabled={enExport || !donnees || bloque} title="L’affiche qui se dessine peu à peu, en vidéo sans son" className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
                🎬 Vidéo MP4
              </button>
              <BoutonGif onClick={() => exporterAnime('gif')} disabled={enExport || !donnees || bloque} className="!px-3 !py-1.5" />
            </>
          )}
          {formatId !== 'print' && heureParHeure && (
            <>
              <button type="button" onClick={() => exporterHeures('mp4')} disabled={enExport || !donnees || bloque} title={jour === 0 ? 'La carte heure par heure depuis minuit, en vidéo sans son' : `La journée d’hier heure par heure, de ${heureSixUtc} à ${heureSixUtc}, en vidéo sans son`} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
                {animation ? '🎬 Animation (MP4)' : `⏱️ ${grandeur === 'rafales' ? 'Rafales' : 'Pluie'} heure par heure (MP4)`}
              </button>
              <button type="button" onClick={() => exporterHeures('gif')} disabled={enExport || !donnees || bloque} title={jour === 0 ? 'La carte heure par heure depuis minuit, en GIF animé' : `La journée d’hier heure par heure, de ${heureSixUtc} à ${heureSixUtc}, en GIF animé`} className="rounded-lg border border-red-600 px-3 py-1.5 text-sm font-semibold text-red-600 disabled:opacity-60">
                {animation ? '🎬 Animation (GIF)' : '⏱️ Heure par heure (GIF)'}
              </button>
            </>
          )}
          {creation && (
            <span className="text-sm font-medium" role="status">
              {avancementVideo(creation.sortie, creation.part)}
            </span>
          )}
        </div>
        {/* Un relevé amateur est une température, pas un écart : pas d'ajout sur cette carte. */}
        {!relatif && !jourPasse && <PostesManquants etat={postes} departements={niveau === 'france' ? null : selection} nomZone={nomZone || 'France'} unite={unite} />}
        {formatId !== 'print' && <ChoixVitesse etat={allure} duree={etapesAffiche(placees.length, etiquettes.length > 0).duree / allure.vitesse + (final.fin ? DUREE_FIN : 0)} />}
        {formatId !== 'print' && <ChoixFin etat={final} mise={mise} />}
        <div className="w-full">
          <TexteSurCarte cible={carteRef} donnees={donneesTexte} />
        </div>
        <div className="grid w-full gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">
            <span className="mb-1 block">
              Titre <span className="font-normal text-muted">(crochets : passage surligné ; Entrée : ligne suivante)</span>
            </span>
            <textarea rows={3} lang="fr" spellCheck value={titreSaisi ?? proposition.titre} onChange={(e) => setTitreSaisi(e.target.value)} className={champTexte} />
          </label>
          <div className="grid gap-3">
            <label className="text-sm font-medium">
              <span className="mb-1 block">Sous-titre</span>
              <input lang="fr" spellCheck value={sousBrut} onChange={(e) => setSousSaisi(e.target.value)} className={champTexte} />
            </label>
            <label className="text-sm font-medium">
              <span className="mb-1 block">Source et mentions techniques</span>
              <input lang="fr" spellCheck value={pied} onChange={(e) => setPiedSaisi(e.target.value)} className={champTexte} />
            </label>
          </div>
          {propositions && (
            <p className="text-xs text-muted sm:col-span-2">
              Titre {style === 'auto' ? 'choisi automatiquement' : 'demandé'} : {STYLES_TITRE.find((s) => s.id === styleEffectif)?.libelle.split(' (')[0].toLowerCase()}
              {style === 'auto' ? ` (${propositions.raison})` : ''}.
            </p>
          )}
          {(titreSaisi != null || sousSaisi != null || piedSaisi != null) && (
            <button type="button" onClick={() => { setTitreSaisi(null); setSousSaisi(null); setPiedSaisi(null); }} className="w-fit rounded-lg border border-border px-3 py-1 text-sm">
              Revenir au texte proposé
            </button>
          )}
        </div>
      </div>
      )}
      {erreurExport && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {erreurExport}
        </p>
      )}

      {animation && anim && !miniature && !erreur && donnees && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border-2 border-red-600/40 bg-surface p-3" role="group" aria-label="Lecture heure par heure">
          <button
            type="button"
            onClick={() => {
              heureChoisie.current = true;
              if (!lecture && heureVue >= derniereHeure) montrerHeure(0);
              setLecture(!lecture);
            }}
            disabled={enExport || derniereHeure === 0}
            className="rounded-lg bg-red-600 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {lecture ? '⏸ Pause' : heureVue >= derniereHeure && derniereHeure > 0 ? '▶ Rejouer l’animation' : '▶ Lire l’animation'}
          </button>
          <input
            type="range"
            min={0}
            max={derniereHeure}
            step={1}
            value={heureVue}
            onChange={(e) => {
              heureChoisie.current = true;
              setLecture(false);
              montrerHeure(Number(e.target.value));
            }}
            disabled={enExport || derniereHeure === 0}
            aria-label="Heure montrée"
            aria-valuetext={momentAnime}
            className="min-w-40 flex-1 accent-red-600"
          />
          <span className="text-sm font-semibold tabular-nums">
            {momentAnime} <span className="font-normal text-muted">({heureVue + 1}/{derniereHeure + 1})</span>
          </span>
          <button type="button" onClick={() => setEssai((n) => n + 1)} disabled={enExport || lecture} title="Relire les derniers relevés" className="rounded-lg border border-border px-2.5 py-1 text-sm disabled:opacity-60">
            ↻ Relire les relevés
          </button>
          <p className="w-full text-xs text-muted">
            {sorteHeures === 'chaque'
              ? `Chaque image : la ${grandeur === 'pluie' ? 'pluie tombée' : 'plus forte rafale relevée'} dans l’heure, station par station. Les couleurs montent et redescendent avec ${grandeur === 'pluie' ? 'la pluie' : 'le vent'}. Vidéo : boutons « Animation » plus haut.`
              : `Chaque image : ${grandeur === 'pluie' ? 'la pluie tombée' : 'la plus forte rafale relevée'} depuis le début de la journée. Vidéo : boutons « Animation » plus haut.`}
          </p>
        </div>
      )}
      {erreur ? (
        <p role="alert" className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4 text-danger">
          {erreur}
          <button type="button" onClick={() => setEssai((n) => n + 1)} className="rounded-lg border border-border px-3 py-1 text-sm text-text">
            Réessayer
          </button>
        </p>
      ) : !donnees ? (
        <p className="text-sm text-muted">Chargement des observations…</p>
      ) : !dansZone ? (
        <p className="text-sm text-muted">Chargement de la zone…</p>
      ) : surGrille && !stationsZone.length ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">{communes || niveau === 'france' ? sols ? 'Les sols sont toujours presque secs ici à cette date : l’écart à la normale n’a pas de sens. Choisissez la vue « Humidité » ou « Rareté et records ».' : 'La pluie normale de cette période est trop faible ici pour calculer un pourcentage. Choisissez une période plus longue.' : 'Chargement des communes…'}</p>
      ) : !surGrille && (donnees.stations.length < 5 || stationsZone.length < (solaire ? 1 : 5)) ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
          {donnees.stations.length < 5 ? 'Pas assez de relevés pour dessiner la carte.' : solaire ? 'Aucune station de cette zone ne mesure l’énergie du soleil. Choisissez une zone plus grande.' : `Seulement ${stationsZone.length} station${stationsZone.length > 1 ? 's' : ''} dans cette zone : il en faut au moins 5. Choisissez une zone plus grande.`}
        </p>
      ) : (
        <div style={{ width: L * facteur, height: H * facteur, margin: '0 auto' }}>
          <div ref={carteRef} style={{ width: L, height: H, transform: `scale(${facteur})`, transformOrigin: 'top left', position: 'relative', overflow: 'hidden', background: hab.mer, fontFamily: POLICE, color: hab.titre }}>
            <svg width={L} height={H} viewBox={`0 0 ${L} ${H}`} style={{ position: 'absolute', left: 0, top: 0 }}>
              <defs>
                <clipPath id={idClip}>
                  {contoursZone.map((c) => (
                    <path key={c.code} d={c.d} transform={transformation} />
                  ))}
                </clipPath>
              </defs>
              <rect width={L} height={H} fill={hab.mer} />
              <g transform={transformation}>
                <TerresCote terres={terres} visible={visible} departements={contoursDep} terre={hab.terres} frontiere={hab.frontieres} largeurFrontiere={hab.contourFrance ? 1.2 : 0.9} />
              </g>
              {/* Autour d'une région ou d'un département : le reste de la France, sans les relevés. */}
              {niveau !== 'france' && (
                <g transform={transformation}>
                  {contoursDep.map((c) => (
                    <path key={c.code} d={c.d} fill={hab.france} stroke={hab.frontieres} strokeWidth={0.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  ))}
                </g>
              )}
              {/* Contour de la zone : trait sous le champ coloré, dont seule la moitié extérieure reste visible (les limites entre départements sont recouvertes). */}
              {hab.contourFrance && (
                <g transform={transformation}>
                  {contoursZone.map((c) => (
                    <path key={c.code} d={c.d} fill="none" stroke={hab.contourFrance!} strokeWidth={3.2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  ))}
                </g>
              )}
              {champ && <image data-anim="couleurs" href={champ.url} x={champ.rect.x} y={champ.rect.y} width={champ.rect.w} height={champ.rect.h} preserveAspectRatio="none" clipPath={`url(#${idClip})`} />}
              <g transform={transformation}>
                {contoursDep.map((c) => (
                  <path key={c.code} d={c.d} fill="none" stroke={hab.departements.couleur} strokeOpacity={hab.departements.opacite} strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
                ))}
              </g>
              {/* Pluie totale : départements de la zone en traits fins, sombres et discrets. */}
              {(pluieTotale || surGrille) && (
                <g transform={transformation}>
                  {contoursZone.map((c) => (
                    <path key={c.code} d={c.d} fill="none" stroke="#101418" strokeOpacity={0.42} strokeWidth={0.7} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  ))}
                </g>
              )}
              {/* Nappes : chaque puits a sa couleur, le fond n'est qu'une moyenne des voisins. */}
              {nappes && stationsEcran.filter((c) => (c.s.alt ?? 0) <= altMax).map((c) => (
                <circle key={`n${c.s.id}`} data-anim="couleurs" cx={c.x} cy={c.y} r={niveau === 'france' ? 2.1 : niveau === 'region' ? 3.4 : 4.6} fill={`rgb(${pal.rvb(c.s.v).join(',')})`} stroke="#101418" strokeOpacity={0.55} strokeWidth={niveau === 'france' ? 0.4 : 0.8} />
              ))}
              {/* Traits reliant chaque bulle à sa station. */}
              {placees.map((b) => (
                <g key={`l${b.id}`} data-anim="bulle">
                  {/* Records : liseré blanc, pour que le trait se voie sur les couleurs les plus sombres. */}
                  {jamais && <line x1={b.ancre.x} y1={b.ancre.y} x2={b.pos.x} y2={b.pos.y} stroke="#ffffff" strokeWidth={3.4} strokeOpacity={0.85} />}
                  <line x1={b.ancre.x} y1={b.ancre.y} x2={b.pos.x} y2={b.pos.y} stroke={hab.trait.couleur} strokeWidth={1.3} strokeOpacity={hab.trait.opacite} />
                </g>
              ))}
              {placees.map((b) => (
                <circle key={`p${b.id}`} data-anim="bulle" cx={b.pos.x} cy={b.pos.y} r={4.6} fill={hab.point.fond} stroke={hab.point.bord} strokeWidth={1.6} />
              ))}
              {/* Énergie solaire : un point par station, une étoile par record. */}
              {solaire && solaireZone.map((s) => ({ s, ...versEcran(versMonde(s.lat, s.lon), vue) })).sort((a, b) => Math.abs(a.s.record) - Math.abs(b.s.record)).map(({ s, x, y }) => (
                s.record
                  ? <path key={`e${s.id}`} data-anim="couleurs" data-record={s.record} d={etoile(x, y, niveau === 'france' ? 8.5 : 11)} fill={s.record > 0 ? '#e00020' : '#1d4ed8'} stroke="#ffffff" strokeWidth={1.4} strokeLinejoin="round" paintOrder="stroke" />
                  : <circle key={`e${s.id}`} data-anim="couleurs" cx={x} cy={y} r={niveau === 'france' ? 3 : 4.2} fill="#ffffff" stroke="#101418" strokeWidth={1.3} />
              ))}
              {etiquettes.map((e) => (
                <g key={`${e.nom}-${e.pos.x}`} data-anim="ville">
                  {e.trait && <line x1={e.trait.x} y1={e.trait.y} x2={e.pos.x} y2={e.pos.y} stroke={hab.point.bord} strokeWidth={1.2} />}
                  {!solaire && <circle cx={e.pos.x} cy={e.pos.y} r={4.2} fill={hab.point.fond} stroke={hab.point.bord} strokeWidth={1.5} />}
                  {e.valeur ? (
                    <g textAnchor="middle" fontFamily={POLICE} fill="#101418">
                      {!e.seule && <text x={e.rect.x + e.rect.w / 2} y={e.rect.y + 12} fontSize={13} fontWeight={800} stroke="#ffffff" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">
                        {e.nom}
                      </text>}
                      <rect x={e.rect.x + e.rect.w / 2 - e.largeurValeur! / 2} y={e.rect.y + (e.seule ? 0 : 16)} width={e.largeurValeur} height={18} rx={9} fill="#ffffff" fillOpacity={0.94} stroke="#101418" strokeOpacity={0.22} strokeWidth={0.8} />
                      <text x={e.rect.x + e.rect.w / 2} y={e.rect.y + (e.seule ? 14 : 30)} fontSize={14.5} fontWeight={900}>
                        {e.valeur}
                      </text>
                    </g>
                  ) : (
                  <text
                    x={e.gauche ? e.pos.x - 9 : e.pos.x + 9}
                    y={e.pos.y + 5.5}
                    textAnchor={e.gauche ? 'end' : 'start'}
                    fontFamily={POLICE}
                    fontSize={16}
                    fontWeight={800}
                    fill={hab.ville.fond}
                    stroke={hab.ville.halo}
                    strokeWidth={3}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                  >
                    {e.nom}
                  </text>
                  )}
                </g>
              ))}
            </svg>

            {/* Haut : marque et date, titre, sous-titre. */}
            <div ref={enteteRef} style={{ position: 'absolute', left: T.x, top: T.y, width: T.w, display: 'flex', flexDirection: 'column' }}>
              <div style={{ height: 40, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
                <div ref={logoRef} style={{ height: 36, display: 'flex', alignItems: 'center', flex: 'none' }}>
                  {logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logoUrl} alt="" style={{ height: 36, width: 'auto', borderRadius: 6, background: logo?.fondBlanc !== false ? '#fff' : undefined, padding: logo?.fondBlanc !== false ? 2 : 0, boxSizing: 'border-box' }} />
                  ) : (
                    <span style={{ fontSize: T.w < 500 ? 21 : 24, fontWeight: 900, letterSpacing: '-0.02em', whiteSpace: 'nowrap', color: hab.signature }}>
                      <span style={{ color: '#e00020' }}>A</span>lertes-meteo.com
                    </span>
                  )}
                </div>
                <div style={{ height: 36, display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', borderRadius: 18, background: hab.date.fond, color: hab.date.texte, border: habillageId === 'marine' ? undefined : `1.5px solid ${hab.date.trait}`, boxSizing: 'border-box', fontSize: T.w < 500 ? 17 : 18, flex: 'none', fontWeight: 800, letterSpacing: '0.01em', whiteSpace: 'nowrap' }}>
                  <span>{pastille[0]}</span>
                  <span style={{ width: 1.5, height: 20, background: hab.date.trait }} />
                  <span>{pastille[1]}</span>
                </div>
              </div>
              <div ref={titreRef} style={{ marginTop: 18, fontWeight: 800, letterSpacing: '-0.015em', whiteSpace: 'pre-wrap' }}>
                <div style={structure ? { fontSize: tailleEnTete, lineHeight: 1.15, textTransform: 'uppercase' } : { fontSize: T.titre, lineHeight: `${T.interligne}px` }}>
                  {morceaux(enTete).map((m, i) => (m.startsWith('[') && m.endsWith(']') ? <span key={i} style={styleSurlignage}>{heuresMinuscules(m.slice(1, -1))}</span> : <span key={i}>{heuresMinuscules(m)}</span>))}
                </div>
                {lignesDetail.map((ligne, n) => (
                  <div key={n} style={{ marginTop: n === 0 ? 10 : 4, fontSize: tailleLigne(ligne), fontWeight: 700, lineHeight: 1.4, letterSpacing: 0 }}>
                    {morceaux(ligne).map((m, i) => (m.startsWith('[') && m.endsWith(']') ? <span key={i} style={surlignageDetail(n, m)}>{m.slice(1, -1)}</span> : <span key={i}>{m.startsWith('★') ? <><span style={{ color: bilanEtoiles < 0 ? '#1d4ed8' : '#e00020' }}>★</span>{m.slice(1)}</> : m}</span>))}
                  </div>
                ))}
              </div>
              <div ref={sousRef} style={{ marginTop: 8, fontSize: T.sous, fontWeight: 500, lineHeight: 1.3, color: hab.secondaire }}>
                {sousTitre}
              </div>
            </div>

            {/* Bulles de température. */}
            {placees.map((b) => {
              const rvb = pal.rvb(b.releve.v);
              const encre = encreBulle(rvb);
              const [valeur, suite, avant] = ecrire(b.releve.v, b.releve.moment);
              return (
                <div key={b.id} data-anim="bulle">
                  <div
                    style={{
                      position: 'absolute',
                      left: b.bulle.x,
                      top: b.bulle.y,
                      width: b.bulle.w,
                      height: BULLE_H,
                      boxSizing: 'border-box',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      borderRadius: BULLE_H / 2,
                      background: `rgb(${rvb.join(',')})`,
                      border: `2.5px solid ${hab.bordBulle}`,
                      boxShadow: hab.anneauBulle ? `0 0 0 1px ${hab.anneauBulle}` : undefined,
                      color: encre,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {!grandeur && !relatif && b.releve.v <= 0 && <Flocon couleur={encre} taille={16} />}
                    {avant && <span style={{ fontSize: 12, fontWeight: 700, marginTop: 5 }}>{avant}</span>}
                    <span style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1 }}>{valeur}</span>
                    {suite && <span style={{ fontSize: 12, fontWeight: 700, marginTop: 5, marginLeft: -2 }}>{suite}</span>}
                  </div>
                  <div
                    style={{
                      position: 'absolute',
                      left: b.etiquette.x,
                      width: b.etiquette.w,
                      top: b.etiquette.y,
                      height: b.etiquette.h,
                      display: 'flex',
                      justifyContent: 'center',
                      alignItems: 'flex-start',
                      fontSize: 13.5 * (b.gros ? GROS : 1),
                      lineHeight: `${LIGNE_H * (b.gros ? GROS : 1)}px`,
                      fontWeight: b.gros ? 800 : 700,
                      whiteSpace: 'nowrap',
                      textAlign: 'center',
                    }}
                  >
                    {/* Cartouche : le nom se lit sur toutes les couleurs, et le trait s'arrête à son bord. */}
                    <span style={{ padding: `${(CARTOUCHE_H / 2 - 1) * (b.gros ? GROS : 1)}px ${CARTOUCHE_L / 2 - 1}px`, borderRadius: 8, background: hab.puce.fond, border: `1px solid ${hab.puce.bord}`, color: hab.puce.texte, boxShadow: '0 1px 3px rgba(0,0,0,0.12)' }}>
                      {b.nom}
                      {b.sous.map((l, i) => {
                        const style = { fontWeight: b.gros || ecart ? 700 : 500, opacity: b.gros || ecart ? 1 : 0.85 };
                        return b.enLigne ? <span key={i} style={style}> · {l}</span> : <span key={i}><br /><span style={style}>{l}</span></span>;
                      })}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Pied : légende des températures, puis source. */}
            <div ref={piedRef} style={{ position: 'absolute', left: mise.pied.x, bottom: mise.pied.bas, width: mise.pied.w, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ width: largeurLegende }}>
                <div style={{ fontSize: 14, lineHeight: 1.25 }}>
                  <span style={{ fontWeight: 900, letterSpacing: '0.07em', fontSize: 15 }}>{legendeTitre}</span>
                  <span style={{ marginLeft: 10, fontWeight: 500, color: hab.secondaire }}>{legendeAffichee}</span>
                </div>
                <div style={{ marginTop: 7, height: pluieTotale ? 16 : 13, display: croise ? 'none' : undefined, borderRadius: pluieTotale ? 8 : 7, background: pal.degrade, boxShadow: `0 0 0 1px ${hab.contourLegende}` }} />
                {donnees?.croise && (
                  <div style={{ display: 'flex', gap: 4, height: 39, marginTop: 7 }}>
                    {casesCroise(donnees.croise).map((c) => (
                      <div key={c.lignes.join()} style={{ flex: '1 1 0', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', borderRadius: 8, background: `rgb(${c.rvb.join(',')})`, boxShadow: `0 0 0 1px ${hab.contourLegende}`, color: contraste([255, 255, 255], c.rvb) >= contraste([0, 0, 0], c.rvb) ? '#ffffff' : '#000000', fontSize: largeurLegende < 500 ? 11.5 : 14, fontWeight: 800, lineHeight: 1.2, whiteSpace: 'nowrap' }}>
                        <span>{c.lignes[0]}</span>
                        <span>{c.lignes[1]}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ position: 'relative', height: 21, marginTop: 5, display: croise ? 'none' : undefined }}>
                  {pal.reperes.filter((r, i) => pal.serres || i % 2 === 0 || largeurLegende >= (r.texte ? 500 : pluieTotale && r.t >= 1000 ? 601 : 0)).map((r) => (
                    <div key={r.pos} style={{ position: 'absolute', left: r.pos * largeurLegende - 30, top: 0, width: 60, textAlign: 'center', fontSize: pluieTotale ? (largeurLegende < 500 ? 11 : 13.5) : duree || verglas || nappes ? 13.5 : 15.5, fontWeight: 800, color: hab.reperes, lineHeight: '21px' }}>
                      {r.texte ?? (r.t < 0 ? `−${-r.t}` : signe && r.t > 0 ? `+${r.t}` : r.t)}
                    </div>
                  ))}
                </div>
              </div>
              <div ref={sourceRef} style={{ fontSize: 14, fontWeight: 500, lineHeight: 1.3, color: hab.source }}>
                {piedAffiche}
              </div>
            </div>
          </div>
        </div>
      )}

      {donnees && controle && !miniature && (
        <section className="mt-3 rounded-xl border border-border bg-surface p-3 text-sm" aria-label="Contrôle qualité">
          <div className="flex flex-wrap items-center gap-3">
            <strong>Contrôle qualité</strong>
            <span className="rounded-full px-3 py-0.5 font-bold text-white" style={{ background: bloque ? '#dc2626' : controle.note >= NOTE_OBJECTIF ? '#15803d' : '#b45309' }}>
              {controle.note} / 100
            </span>
            <span className="text-muted">
              {bloque ? 'publication bloquée' : controle.note >= NOTE_OBJECTIF ? `objectif de ${NOTE_OBJECTIF} atteint` : `sous l’objectif de ${NOTE_OBJECTIF}`}
            </span>
          </div>
          {bloque && (
            <ul className="mt-2 list-disc pl-5 font-semibold text-danger">
              {controle.bloquants.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
          <details className="mt-2">
            <summary className="cursor-pointer text-muted">Détail des vérifications</summary>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {CATEGORIES.map((c) => {
                const total = controle.parCategorie.find((p) => p.id === c.id)!;
                return (
                  <div key={c.id}>
                    <div className="font-semibold">
                      {c.libelle} : {Math.round(total.obtenus * 10) / 10} / {c.points}
                    </div>
                    <ul className="mt-1 space-y-0.5 text-[13px]">
                      {controle.verifications
                        .filter((v) => v.categorie === c.id)
                        .map((v) => (
                          <li key={v.libelle} className={v.obtenus >= v.points ? 'text-muted' : 'text-danger'}>
                            {v.obtenus >= v.points ? '✓' : v.obtenus > 0 ? '≈' : '✗'} {v.libelle} ({Math.round(v.obtenus * 10) / 10}/{v.points}){v.detail ? ` : ${v.detail}` : ''}
                          </li>
                        ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </details>
        </section>
      )}
      {donnees && !miniature && (
        <p className="mt-2 text-xs text-muted">
          Format {mise.id === 'print' ? `presse imprimée (${tailleChoisie.largeur} × ${tailleChoisie.hauteur} px à ${DPI_IMPRESSION} dpi, ${largeurCm} cm de large)` : `${mise.ratio} (${tailleChoisie.largeur} × ${tailleChoisie.hauteur} px à l’export)`}.{' '}
          {croise === 'temps' ? (
            <>
              Chaque carré de 8 km a une seule couleur pour deux mesures : la température moyenne et la pluie de la période, chacune comparée à sa normale 1991-2020 des mêmes dates. Plus la couleur est franche, plus les deux écarts sont grands ;
              entre deux cases de la légende, une seule des deux mesures s’écarte de la normale (orange : chaud ou doux, avec une pluie habituelle). Dans les pourcentages du territoire, un carré compte à partir de 0,5°C et de 10 % d’écart.
              « Du jamais vu depuis » cherche la dernière année où la zone a été au moins aussi extrême des deux côtés, aux mêmes dates. Données de l’analyse SIM de Météo-France, depuis 1959, mise à jour chaque nuit avec environ deux jours de retard.
              Gris : normale de pluie trop faible pour un pourcentage.{' '}
            </>
          ) : croise ? (
            <>
              Chaque carré de 8 km a une seule couleur pour deux mesures : l’eau que contient le sol (0 % : les plantes n’en trouvent plus ; 100 % : la réserve est pleine), et la pluie prévue, neige fondue comprise. Un sol plein ({'90 %'} ou plus) n’absorbe
              presque plus rien : la pluie ruisselle et rejoint vite les rivières. Un sol sec (50 % ou moins) en profite, sauf si l’averse est trop forte. L’humidité date d’environ deux jours : la pluie tombée depuis n’y est pas encore. La prévision est celle
              de Météo-France (ARPEGE) à 3 jours et du Centre européen à 7 jours. Un orage très local peut lui échapper. Cette carte est indicative : elle ne remplace ni la vigilance de Météo-France, ni Vigicrues.{' '}
            </>
          ) : verglas ? (
            <>
              Le risque est estimé heure par heure, de 18 h à midi, pour une commune par carré d’environ 10 km, d’après les prévisions de Météo-France ({donnees.verglas?.modele}) : température, humidité,
              pluie, neige, nuages, vent et brouillard. Faible : du givre peut se déposer. Modéré : chaussée mouillée qui gèle, ou brouillard givrant. Fort : beaucoup d’eau qui gèle, ou pluie sur un sol gelé.
              Sévère : pluie verglaçante qui dure. La température de la route n’est pas mesurée ici : elle est estimée, et les ponts, les sous-bois et les fonds de vallée gèlent souvent avant le reste. En montagne, l’altitude écrite est celle du point de calcul, souvent au-dessus du village. Le salage n’est pas
              pris en compte. Cette carte est indicative et ne remplace pas la vigilance officielle de Météo-France.{' '}
            </>
          ) : soleilPrevu ? (
            <>
              La durée de soleil est estimée pour une commune par carré d’environ 10 km, d’après les nuages prévus par {donnees.soleil?.source === 'Centre européen' ? 'le Centre européen (CEP)' : `Météo-France (${donnees.soleil?.modele})`} et la
              hauteur du soleil. Un voile de nuages élevés laisse passer une grande partie du soleil ; des nuages bas ou épais le cachent. L’ombre des montagnes, le brouillard de vallée et la brume ne sont pas
              comptés. Les prévisions vont de quatre jours (Météo-France) à quinze jours (Centre européen, quand le week-end est encore loin) : regardez de nouveau la carte à l’approche du week-end.{' '}
            </>
          ) : joursComptes ? (
            <>
              {chaleur ? 'Un jour de chaleur est un jour où la température, sous abri, a atteint 30°C ou plus.' : 'Un jour de gel est un jour où la température, sous abri, est descendue à 0°C ou moins.'} Chaque carré de 8 km compte ces jours sur la période, d’après l’analyse SIM de Météo-France (depuis 1959), mise à jour chaque nuit avec environ deux jours
              de retard. {chaleur ? 'L’analyse adoucit les pics de chaleur : les jours sont comptés dès 28,4°C, réglage calé sur les maximales des stations de plaine, de 1976 à 2026.' : 'L’analyse lisse un peu les petites gelées : elle est comptée dès 0,5°C, réglage calé sur les minimales de 258 stations.'} Une ville peut donc différer de quelques jours de sa station, surtout en vallée ou en montagne. La normale est la moyenne 1991-2020 des mêmes dates. La moyenne de la zone compte aussi la montagne.{' '}
            </>
          ) : eau ? (
            <>
              Chaque carré de 8 km compare la pluie (et la neige fondue) à l’évaporation possible, l’évapotranspiration potentielle (ETP) : l’eau que le soleil, le vent, la chaleur et les plantes prendraient si le sol n’en manquait
              jamais. Au-dessous de zéro, il est tombé moins d’eau que l’air ne pouvait en reprendre : les plantes ont puisé dans le sol, ou manqué d’eau. Au-dessus, le surplus remplit les sols, les rivières et les nappes. L’été, le bilan est
              négatif presque partout, chaque année : regardez aussi l’écart à la normale. Cette analyse donne environ 10 % d’évaporation en moins que les stations de Météo-France (594 comparaisons dans 8 départements) : l’eau manque donc sans doute un peu plus que la carte ne le dit. Données de l’analyse SIM de Météo-France, mise à jour chaque nuit avec environ deux jours de retard. La normale est la moyenne 1991-2020 des mêmes dates. La moyenne de la zone compte aussi la montagne, plus arrosée.{' '}
            </>
          ) : jamais ? (
            <>
              Chaque carré de 8 km compare {mesureJamais === 'pluie' ? 'la pluie (et la neige fondue) de la période' : 'la température moyenne de la période'} aux mêmes dates de chaque année depuis 1959, d’après l’analyse SIM de
              Météo-France, mise à jour chaque nuit avec environ deux jours de retard. « Depuis quand » donne la dernière année qui a fait au moins autant : sous la normale, au moins aussi {donnees.jamais ? motsJamais(donnees.jamais).bas[0] : 'sec'} ;
              au-dessus, au moins aussi {donnees.jamais ? motsJamais(donnees.jamais).haut[0] : 'arrosé'}. « Record » : aucune année plus tôt. « Écart à la normale » compare à la moyenne 1991-2020 des mêmes dates. « Place parmi les années » compte toutes les années, aussi les suivantes pour une période
              passée. Ces rangs viennent d’une analyse de tout le territoire : ils peuvent différer un peu des bilans officiels, faits avec quelques stations.{' '}
            </>
          ) : sols ? (
            <>
              Chaque carré de 8 km montre l’eau que le sol garde pour les plantes, d’après l’indice d’humidité des sols (SWI) de Météo-France, mis à jour chaque nuit avec environ deux jours de
              retard : 0 %, les plantes ne trouvent plus d’eau ; 100 %, la réserve est pleine ; au-delà, le sol est gorgé d’eau. « Rareté et records » compare le jour à la même date de chaque année
              depuis 1959 : « 1/10 » veut dire que le sol n’est aussi sec (ou aussi humide) qu’une année sur dix. « Plus sec ou plus humide que la normale » reprend
              les classes du bulletin de situation hydrologique de Météo-France, d’après la même date de 1991 à 2020 : un sol plus sec que la normale ne l’est
              qu’une année sur cinq au plus, inhabituellement sec une sur dix, exceptionnellement sec une sur vingt-cinq ; de même du côté humide. Le titre
              donne la part du territoire dans ces classes. Gris : sol toujours presque sec à cette date.{' '}
            </>
          ) : pluieNormale ? (
            <>
              Chaque carré de 8 km compare la pluie (et la neige fondue) tombée sur la période à la moyenne 1991-2020 des mêmes dates du calendrier, d’après l’analyse SIM de Météo-France,
              mise à jour chaque nuit avec environ deux jours de retard. Gris : normale trop faible (moins de 2 mm) pour un pourcentage. L’écart de la zone compte tous ses carrés.{' '}
            </>
          ) : solaire ? (
            <>
              L’énergie solaire est celle du rayonnement reçu par un mètre carré de sol plat, mesurée par un capteur ; un panneau en transforme environ un cinquième en électricité. Chaque point est une station équipée, comparée à elle-même aux
              mêmes dates des autres années. L’étoile rouge marque une station qui n’a jamais autant reçu (bleue : jamais aussi peu), en 20 ans de mesures au moins. Protection contre les faux records : les journées impossibles, les capteurs
              déréglés et les stations trop différentes de leurs voisines sont écartés, et une station à qui il manque plus de quatre jours n’a pas d’étoile. Un jour sans mesure est remplacé par la moyenne de sa date.{' '}
              {recus?.solaire && recus.ecartees.length > 0 && `Écartées de cette carte : ${recus.ecartees.map((x) => nomPropre(x.nom)).join(', ')}. `}
            </>
          ) : nappes ? (
            <>
              Une nappe est une réserve d’eau sous terre : elle alimente les puits, les sources et une grande partie de l’eau du robinet. Chaque point est un puits où le niveau de l’eau est mesuré chaque jour ; il est
              comparé à lui-même, aux mêmes dates des autres années (10 au moins, depuis 1970 au plus tôt). « Très bas » : parmi les 10 % d’années les plus basses ; « bas » : plus bas que trois années sur quatre ; « record » : jamais aussi
              bas, ou aussi haut, à ces dates depuis que ce puits est mesuré. Deux puits voisins peuvent se contredire, car ils n’atteignent pas toujours la même nappe : les couleurs du fond sont une moyenne, le point donne la mesure.
              Les pourcentages comptent les puits, plus nombreux dans certains départements. Données mises à jour chaque nuit ; elles arrivent avec une à deux semaines de retard et les plus récentes peuvent être corrigées.
              La situation officielle est publiée par le BRGM.{' '}
            </>
          ) : froid ? (
            <>
              Une heure de froid est une heure où la température mesurée sous abri est au-dessous de 7,2°C. Les arbres fruitiers en ont besoin l’hiver pour bien fleurir : d’après le Ctifl, de 350 à 900 heures pour un pêcher et de 900 à 1200 pour un cerisier, selon la variété. Chaque station de Météo-France est
              comptée heure par heure et comparée à elle-même, aux mêmes dates des 10 hivers précédents. La moyenne du titre et les extrêmes ne gardent que les stations de 500 m ou moins, là où sont la plupart des vergers. Mise à jour chaque nuit, avec un à deux jours de retard. Dans un verger, un fond de vallée
              reçoit souvent plus de froid que la station voisine.{' '}
            </>
          ) : (<>
          Les couleurs viennent des relevés des stations
          Météo-France{sansSecondaires ? ' (principales seulement)' : ''} interpolés ; les bulles marquent {pluieTotale ? 'les stations les plus arrosées et la moins arrosée' : grandeur ? 'les valeurs les plus fortes' : duree ? `les plus longues durées sans ${sansPluie ? 'pluie' : 'gel'}` : variation ? 'les plus fortes baisses et les plus fortes hausses' : ecart ? 'les plus forts écarts, en moins et en plus' : recordsZone ? 'les records de la journée' : 'les stations les plus froides et les plus chaudes'}
          {sansMontagne ? ' (stations de plus de 1000 m écartées, aussi du fond de couleurs)' : ''}.{' '}
          </>)}
          {jourPasse && 'Relevés quotidiens contrôlés de Météo-France, mis à jour chaque nuit avec un à deux jours de retard. La maximale et la pluie vont de 6 h à 6 h le lendemain, la minimale de 18 h la veille à 18 h (heure universelle) : une pluie tombée la nuit peut porter la date de la veille. Plus on remonte dans le temps, moins il y a de stations : les couleurs sont alors plus approximatives. Les mesures très anciennes ont été faites avec d’autres abris et d’autres thermomètres. '}
          {recordsZone && 'Records battus (et non égalés) dans la journée par des stations qui ont au moins 30 ans de mesures, montagne comprise : pour la date, la quinzaine, le mois, ou depuis l’ouverture de la station. « Avant » : l’ancien record. Les records du jour sont provisoires, et les capteurs en panne sont écartés. '}
          {recordsZone && familleRecords === 'cold' && 'La minimale d’un record compte de 18h UTC la veille à 18h UTC : elle peut être plus basse que celle de la carte, mesurée depuis minuit. '}
          {sansPluie && 'Un jour de pluie compte à partir de 1 mm, comme chez Météo-France : quelques gouttes ne remettent pas le compteur à zéro. La journée de pluie va de 6 h à 6 h le lendemain (heure universelle, 7 h en hiver) : une pluie tombée avant porte la date de la veille. Relevés quotidiens contrôlés de Météo-France, complétés par ceux des dernières heures. Les pluviomètres bouchés ou en panne sont écartés. '}
          {sansGel && 'Il a gelé quand la température minimale mesurée sous abri est descendue à 0°C ou moins ; au sol, une gelée blanche a pu se former plus récemment. Relevés quotidiens contrôlés de Météo-France, complétés par ceux des dernières heures. Les stations où il manque plus de trois jours froids sont écartées. '}
          {variation && 'Chaque station est comparée à elle-même : sa température à la dernière heure pleine reçue, moins celle de 24, 48 ou 72 heures plus tôt, à la même heure. '}
          {ecart && 'La normale est celle de Météo-France pour chaque station (1991-2020) : celle du mois pour un mois entier, ramenée à la date pour une journée ou un mois en cours. '}
          {mode !== 'direct' && !grandeur && !bilan && !relatif && !jourPasse && 'Pour les extrêmes, l’heure est celle de l’heure complète qui contient l’extrême, ou l’heure exacte si elle est récente. '}
          Par défaut, le titre annonce ce qui est observé, puis les extrêmes et leurs lieux ; les formulations presse, réseaux sociaux et institutionnel restent au choix, et tout se modifie.
        </p>
      )}
    </div>
  );
}
