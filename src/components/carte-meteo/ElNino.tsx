'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche } from './AfficheFiche';
import { lire } from './ChoixStation';
import { sourceElNino, sourceEpisodes, sourceHivers, sousElNino, sousEpisodes, sousHivers, texteElNino, texteEpisodes, texteHivers, titreElNino, titreEpisodes, titreHivers, ZONES_HIVER, type DonneesElNino, type HiversElNino, type VueElNino, type ZoneHiver } from '@/lib/carte-meteo/el-nino';
import { dessinateurElNino } from '@/lib/carte-meteo/el-nino-dessin';
import { bilanEpoque, choixEpoque, sourceEpoque, sousEpoque, texteEpoque, titreEpoque, type CarteEpoque } from '@/lib/carte-meteo/el-nino-epoque';
import { BOITE_FRANCE, FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { useTerres } from './FondStyle';

const VUES: [VueElNino, string][] = [
  ['carte', '🌊 Carte du Pacifique'],
  ['prevision', '🔭 État et prévision'],
  ['histoire', '📈 Depuis 1950'],
  ['hivers', '🏡 Et chez nous ?'],
  ['episodes', '📅 Épisodes marquants'],
  ['cartes', '🗺️ Cartes de l’époque'],
];
const ZONES: [ZoneHiver, string][] = [
  ['po', 'Pyrénées-Orientales (Perpignan)'],
  ['occitanie', 'Occitanie'],
  ['france', 'France'],
];

/** Affiche El Niño : carte de la mer dans le Pacifique, prévision de la NOAA ou indice depuis 1950 (JPG, MP4, GIF). */
export default function ElNino({ logoId, miniature, vueInitiale = 'carte', zoneInitiale = 'po' }: { logoId: string; miniature?: boolean; vueInitiale?: VueElNino; zoneInitiale?: ZoneHiver }) {
  const [d, setD] = useState<DonneesElNino | null>(null);
  const [erreur, setErreur] = useState('');
  const [vue, setVue] = useState<VueElNino>(vueInitiale);
  useEffect(() => {
    let actif = true;
    lire<DonneesElNino>('/api/el-nino/').then(
      (x) => actif && setD(x),
      (e: Error) => actif && setErreur(e.message || 'Données El Niño momentanément indisponibles.')
    );
    return () => {
      actif = false;
    };
  }, []);
  const [zone, setZone] = useState<ZoneHiver>(zoneInitiale);
  const [hivers, setHivers] = useState<Partial<Record<ZoneHiver, HiversElNino>>>({});
  const [erreurHivers, setErreurHivers] = useState('');
  const parHiver = vue === 'hivers' || vue === 'episodes' || vue === 'cartes';
  useEffect(() => {
    if (!parHiver || hivers[zone]) return;
    let actif = true;
    setErreurHivers('');
    lire<HiversElNino>(`/api/el-nino/hivers/?zone=${zone}`).then(
      (h) => actif && setHivers((x) => ({ ...x, [zone]: h })),
      (e: Error) => actif && setErreurHivers(e.message || 'Relevés des hivers momentanément indisponibles.')
    );
    return () => {
      actif = false;
    };
  }, [parHiver, zone, hivers]);
  const h = parHiver ? (hivers[zone] ?? null) : null;
  const ep = vue === 'episodes';
  // Cartes de l'époque : un hiver, puis la pluie ou la neige de tout l'hiver ou d'un épisode marquant.
  const enCartes = vue === 'cartes';
  const [anneeEpoque, setAnneeEpoque] = useState<number | null>(null);
  const [cleEpoque, setCleEpoque] = useState('');
  const ligne = h ? (h.lignes.find((l) => l.annee === anneeEpoque) ?? [...h.lignes].filter((l) => !l.enCours).sort((a, b) => b.pic - a.pic)[0] ?? h.lignes[0] ?? null) : null;
  const choix = useMemo(() => (h && ligne ? choixEpoque(ligne, zone !== 'po', h.finEnCours) : []), [h, ligne, zone]);
  const ch = choix.find((c) => c.cle === cleEpoque) ?? choix[0] ?? null;
  const [cartes, setCartes] = useState<Record<string, CarteEpoque>>({});
  const [erreurCarte, setErreurCarte] = useState('');
  const cleCarte = ch ? `${ch.type}|${ch.du}|${ch.au}` : '';
  useEffect(() => {
    if (!enCartes || !ch || cartes[cleCarte]) return;
    let actif = true;
    setErreurCarte('');
    lire<CarteEpoque>(`/api/el-nino/epoque/?type=${ch.type}&du=${ch.du}&au=${ch.au}`).then(
      (c) => actif && setCartes((x) => ({ ...x, [cleCarte]: c })),
      (e: Error) => actif && setErreurCarte(e.message || 'Cartes de l’époque momentanément indisponibles.')
    );
    return () => {
      actif = false;
    };
  }, [enCartes, ch, cleCarte, cartes]);
  const contours = useContours(enCartes ? FICHIERS_CONTOURS.departements : null);
  const terres = useTerres(enCartes);
  const carteEp = enCartes ? (cartes[cleCarte] ?? null) : null;
  const epoque = useMemo(
    () => (enCartes && ch && carteEp && contours.length && terres.anneaux.length ? { choix: ch, carte: carteEp, zone, ligne, fond: { france: contours, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite: BOITE_FRANCE } } : null),
    [enCartes, ch, carteEp, contours, terres, zone, ligne]
  );
  const bilanEp = useMemo(() => (epoque ? bilanEpoque(epoque.carte, epoque.choix, zone) : null), [epoque, zone]);
  const dessiner = useMemo(() => (d && (!parHiver || h) && (!enCartes || epoque) ? dessinateurElNino(d, vue, h, epoque) : null), [d, vue, h, parHiver, enCartes, epoque]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={enCartes ? (ch ? titreEpoque(ch, zone) : '') : h ? (ep ? titreEpisodes(h) : titreHivers(h)) : d && !parHiver ? titreElNino(d, vue) : ''}
      sous={enCartes ? (ch ? sousEpoque(ch, ligne, bilanEp) : '') : h ? (ep ? sousEpisodes(h) : sousHivers(h)) : d && !parHiver ? sousElNino(d, vue) : ''}
      source={enCartes ? (ch ? sourceEpoque(ch) : '') : h ? (ep ? sourceEpisodes(h) : sourceHivers(h)) : d && !parHiver ? sourceElNino(d, vue) : ''}
      nom={`el nino ${enCartes && ch ? `carte ${ch.cle} ${ZONES_HIVER[zone].nom}` : parHiver ? `${vue} ${ZONES_HIVER[zone].nom}` : vue}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (parHiver ? erreurHivers : '') || (enCartes ? erreurCarte : '')}
      texte={enCartes ? (ch ? texteEpoque(ch, ligne, bilanEp, zone) : '') : h ? (ep ? texteEpisodes(h) : texteHivers(h)) : d ? texteElNino(d) : ''}
      reglages={
        <div role="group" aria-label="Vue" className="flex w-full flex-wrap gap-1.5">
          {VUES.map(([v, nom]) => (
            <button key={v} type="button" className={boutonFiche(vue === v)} aria-pressed={vue === v} onClick={() => setVue(v)}>
              {nom}
            </button>
          ))}
          {parHiver && (
            <div role="group" aria-label="Zone" className="flex w-full flex-wrap gap-1.5">
              {ZONES.map(([z, nom]) => (
                <button key={z} type="button" className={boutonFiche(zone === z)} aria-pressed={zone === z} onClick={() => setZone(z)}>
                  {nom}
                </button>
              ))}
            </div>
          )}
          {enCartes && h && (
            <div role="group" aria-label="Hiver" className="flex w-full flex-wrap gap-1.5">
              {h.lignes.map((l) => (
                <button key={l.annee} type="button" className={boutonFiche(ligne?.annee === l.annee)} aria-pressed={ligne?.annee === l.annee} onClick={() => setAnneeEpoque(l.annee)}>
                  {l.annee - 1}-{l.annee}
                </button>
              ))}
            </div>
          )}
          {enCartes && choix.length > 0 && (
            <div role="group" aria-label="Carte" className="flex w-full flex-wrap gap-1.5">
              {choix.map((c) => (
                <button key={c.cle} type="button" className={boutonFiche(ch?.cle === c.cle)} aria-pressed={ch?.cle === c.cle} onClick={() => setCleEpoque(c.cle)}>
                  {c.bouton}
                </button>
              ))}
            </div>
          )}
        </div>
      }
    >
      <p className="max-w-3xl text-sm text-muted">
        Données de la NOAA, relues toutes les six heures. Carte : écart à la normale de la température de la mer mesurée par satellite (Coral Reef Watch, un point tous les 0,5°). Zone Niño 3.4 : moyenne de la semaine au centre du Pacifique, là où se mesure El Niño. Indice RONI : écart de cette zone au reste des tropiques, en moyenne sur trois mois ; El Niño à partir de +0,5°C, très fort à partir de +2°C. Prévision : chances d’El Niño, d’un Pacifique neutre ou de La Niña, publiées chaque mois par la NOAA. « Et chez nous ? » : hivers des grands El Niño (pic d’au moins +2°C) d’après les relevés quotidiens de Météo-France (Perpignan, 5 villes d’Occitanie ou 12 grandes villes de France), comparés à la moyenne 1991-2020 des mêmes jours. « Épisodes marquants » : pour ces mêmes hivers, la plus forte vague de froid et de douceur (au moins trois jours à 2,5°C ou plus de la normale de chaque jour), la plus grosse pluie en trois jours et la plus longue suite de jours sans pluie (moins de 1 mm) ; les trois plus marquants sont gardés. « Cartes de l’époque » : pluie et neige au sol de chaque carré de 8 km d’après la réanalyse SIM2 de Météo-France (valeurs de chaque jour depuis 1959), pour tout l’hiver (pluie en % de la normale 1991-2020) ou pour une grosse pluie ou une vague de froid de la vue « Épisodes marquants ». Le premier chargement peut prendre quelques secondes.
        {d && !d.carte && ' Carte de la mer pas disponible pour le moment.'}
        {d && !d.probas.length && ' Prévision de la NOAA pas disponible pour le moment.'}
      </p>
    </AfficheFiche>
  );
}
