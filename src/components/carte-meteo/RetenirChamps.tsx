'use client';

import { useEffect, useMemo, useState } from 'react';
import { COORDS_DEPARTEMENTS } from '@/lib/carte-meteo/departements-coords';
import { jourEcrit, periodeEcrite, pointsARetenir, situationEurope, situationJet, type PointTexte } from '@/lib/carte-meteo/dossier-cartes';
import type { GrilleEurope } from '@/lib/carte-meteo/isobares';
import type { ThemeChamp } from '@/lib/carte-meteo/planche-champs';
import { classementPeriode, joursDisponibles, type IdColonne, type JourTableau } from '@/lib/carte-meteo/tableau-champs';
import type { CarteTexte, RubriqueTexte } from '@/lib/carte-meteo/texte-ia';
import PlancheRetenir from './PlancheRetenir';

interface Grilles {
  date: string;
  isobares: GrilleEurope | null;
  jet: GrilleEurope | null;
}

async function lire<T>(url: string, signal: AbortSignal): Promise<T | null> {
  const r = await fetch(url, { signal });
  return r.ok ? ((await r.json().catch(() => null)) as T | null) : null;
}

/** Pression et jet stream du CEP vers 12 h UTC le jour `date` ; null pendant la lecture. Une grille qui manque est laissée vide. */
function useGrillesEurope(date: string): Grilles | null {
  const [grilles, setGrilles] = useState<Grilles | null>(null);
  useEffect(() => {
    const controleur = new AbortController();
    const { signal } = controleur;
    const charger = async (): Promise<Grilles> => {
      const liste = await lire<{ echeances?: { h: number; valide: string; jet?: boolean }[] }>('/api/carte-meteo/europe/?modele=cep', signal);
      const duJour = (liste?.echeances ?? []).filter((e) => e.valide.startsWith(date));
      const e = duJour.find((x) => x.valide.startsWith(`${date}T12`)) ?? duJour.find((x) => x.valide > `${date}T12`) ?? duJour[duJour.length - 1];
      if (!e) return { date, isobares: null, jet: null };
      const grille = (parametres: string) => lire<GrilleEurope>(`/api/carte-meteo/europe/?modele=cep&h=${e.h}${parametres}`, signal).catch(() => null);
      const [isobares, jet] = await Promise.all([grille('&complet=1&fronts=1'), e.jet ? grille('&jet=1') : null]);
      return { date, isobares: isobares?.p ? isobares : null, jet: jet?.jet ? jet : null };
    };
    charger()
      .catch((): Grilles => ({ date, isobares: null, jet: null }))
      .then((g) => {
        if (!signal.aborted) setGrilles(g);
      });
    return () => controleur.abort();
  }, [date]);
  return grilles?.date === date ? grilles : null;
}

interface Props {
  jours: JourTableau[];
  pret: boolean;
  theme: ThemeChamp;
  /** Départements de la zone ; null : la France. */
  codes: string[] | null;
  nomZone: string;
  source: string;
  nomFichier: string;
}

/** « Ce qu'il faut retenir » des cartes en couleurs : situation en Europe, jet stream, pluie et vent de la période, d'après les mêmes valeurs que les cartes. */
export default function RetenirChamps({ jours, pret, theme, codes, nomZone, source, nomFichier }: Props) {
  const date = jours[0].iso;
  const grilles = useGrillesEurope(date);
  const centre = useMemo(() => {
    const l = (codes ?? Object.keys(COORDS_DEPARTEMENTS)).map((c) => COORDS_DEPARTEMENTS[c]).filter(Boolean);
    return { lat: l.reduce((s, c) => s + c.lat, 0) / l.length, lon: l.reduce((s, c) => s + c.lon, 0) / l.length };
  }, [codes]);
  const europe = useMemo(() => (grilles?.isobares ? situationEurope(grilles.isobares, centre) : null), [grilles, centre]);
  const jet = useMemo(() => (grilles?.jet ? situationJet(grilles.jet, centre) : null), [grilles, centre]);

  const couverts = pret ? joursDisponibles(jours) : [];
  const classer = (id: IdColonne) => classementPeriode(couverts, id, codes === null);
  const pluie = classer('pluie');
  const vent = classer('rafale');
  const tmax = theme === 'tx' ? classer('tx') : [];
  const tmin = theme === 'tn' ? classer('tn') : [];
  const fin = couverts.length ? couverts[couverts.length - 1].iso : jours[jours.length - 1].iso;
  const complet = pret && !!grilles;
  const points = complet ? pointsARetenir({ date, debut: date, fin, modelePrincipal: '', europe, jet, pluie, vent, tmax, tmin, finModele: null, comparaisons: [] }) : [];
  const sourceComplete = `${source}${europe && jet ? ' ; pression et jet stream : CEP' : europe ? ' ; pression : CEP' : jet ? ' ; jet stream : CEP' : ''}`;

  /** Données du texte suivi (IA) : seulement des valeurs lues sur les cartes. */
  const donneesIA = (): CarteTexte | null => {
    const rubrique = (nom: string, unite: string, l: PointTexte[], sens: RubriqueTexte['sens'] = 'plus hautes'): RubriqueTexte[] =>
      l.length ? [{ nom, unite, sens, classement: l.slice(0, 6).map((p) => ({ ...p, lieu: p.lieu.slice(0, 60) })) }] : [];
    const rubriques = [
      ...rubrique('Cumuls de pluie sur la période', 'mm', pluie),
      ...rubrique('Rafales maximales sur la période', 'km/h', vent),
      ...rubrique('Températures maximales sur la période', '°C', tmax),
      ...rubrique('Températures minimales sur la période', '°C', tmin, 'plus basses'),
      ...rubrique('Pression au niveau de la mer', 'hPa', [
        ...(europe?.pression != null ? [{ lieu: `sur la zone ${nomZone}`, valeur: europe.pression }] : []),
        ...(europe?.anticyclone ? [{ lieu: `anticyclone ${europe.anticyclone.lieu}`, valeur: europe.anticyclone.hpa }] : []),
        ...(europe?.depression ? [{ lieu: `dépression ${europe.depression.lieu}`, valeur: europe.depression.hpa }] : []),
      ]),
      ...rubrique('Jet stream (vent à 300 hPa, vers 9 000 m)', 'km/h', jet ? [{ lieu: `pointe ${jet.lieu}`, valeur: jet.max }, ...(jet.zone != null ? [{ lieu: 'au-dessus de la zone', valeur: jet.zone }] : [])] : []),
    ];
    if (!complet || rubriques.length === 0) return null;
    return {
      type: 'Prévision : synthèse de plusieurs cartes (pression, jet stream, pluie, vent)',
      titre: 'Ce qu’il faut retenir',
      periode: `${periodeEcrite(date, fin)} ; pression et jet stream : ${jourEcrit(date)}`,
      zone: nomZone,
      source: sourceComplete,
      rubriques,
    };
  };

  return (
    <div className="mt-10">
      <h3 className="mb-2 text-xl font-extrabold">Ce qu’il faut retenir</h3>
      <PlancheRetenir cle={[theme, nomZone, date, fin, source].join('|')} points={points} sousTitre={`${nomZone} · ${periodeEcrite(date, fin)}`} source={sourceComplete} logoId="aucun" nomFichier={nomFichier} donneesIA={donneesIA} />
    </div>
  );
}
