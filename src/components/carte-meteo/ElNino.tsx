'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche } from './AfficheFiche';
import { lire } from './ChoixStation';
import { sourceElNino, sourceEpisodes, sourceHivers, sousElNino, sousEpisodes, sousHivers, texteElNino, texteEpisodes, texteHivers, titreElNino, titreEpisodes, titreHivers, ZONES_HIVER, type DonneesElNino, type HiversElNino, type VueElNino, type ZoneHiver } from '@/lib/carte-meteo/el-nino';
import { dessinateurElNino } from '@/lib/carte-meteo/el-nino-dessin';

const VUES: [VueElNino, string][] = [
  ['carte', '🌊 Carte du Pacifique'],
  ['prevision', '🔭 État et prévision'],
  ['histoire', '📈 Depuis 1950'],
  ['hivers', '🏡 Et chez nous ?'],
  ['episodes', '📅 Épisodes marquants'],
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
  const parHiver = vue === 'hivers' || vue === 'episodes';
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
  const dessiner = useMemo(() => (d && (!parHiver || h) ? dessinateurElNino(d, vue, h) : null), [d, vue, h, parHiver]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={h ? (ep ? titreEpisodes(h) : titreHivers(h)) : d && !parHiver ? titreElNino(d, vue) : ''}
      sous={h ? (ep ? sousEpisodes(h) : sousHivers(h)) : d && !parHiver ? sousElNino(d, vue) : ''}
      source={h ? (ep ? sourceEpisodes(h) : sourceHivers(h)) : d && !parHiver ? sourceElNino(d, vue) : ''}
      nom={`el nino ${parHiver ? `${vue} ${ZONES_HIVER[zone].nom}` : vue}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (parHiver ? erreurHivers : '')}
      texte={h ? (ep ? texteEpisodes(h) : texteHivers(h)) : d ? texteElNino(d) : ''}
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
        </div>
      }
    >
      <p className="max-w-3xl text-sm text-muted">
        Données de la NOAA, relues toutes les six heures. Carte : écart à la normale de la température de la mer mesurée par satellite (Coral Reef Watch, un point tous les 0,5°). Zone Niño 3.4 : moyenne de la semaine au centre du Pacifique, là où se mesure El Niño. Indice RONI : écart de cette zone au reste des tropiques, en moyenne sur trois mois ; El Niño à partir de +0,5°C, très fort à partir de +2°C. Prévision : chances d’El Niño, d’un Pacifique neutre ou de La Niña, publiées chaque mois par la NOAA. « Et chez nous ? » : hivers des grands El Niño (pic d’au moins +2°C) d’après les relevés quotidiens de Météo-France (Perpignan, 5 villes d’Occitanie ou 12 grandes villes de France), comparés à la moyenne 1991-2020 des mêmes jours. « Épisodes marquants » : pour ces mêmes hivers, la plus forte vague de froid et de douceur (au moins trois jours à 2,5°C ou plus de la normale de chaque jour), la plus grosse pluie en trois jours et la plus longue suite de jours sans pluie (moins de 1 mm) ; les trois plus marquants sont gardés. Le premier chargement peut prendre quelques secondes.
        {d && !d.carte && ' Carte de la mer pas disponible pour le moment.'}
        {d && !d.probas.length && ' Prévision de la NOAA pas disponible pour le moment.'}
      </p>
    </AfficheFiche>
  );
}
