'use client';

import { useCallback, useEffect, useState } from 'react';
import { PAR_ADRESSE, adresseActuelle } from '@/lib/studio/catalogue';

/** Clés du navigateur : les mêmes qu'avant la refonte pour les favoris, afin de garder ceux déjà enregistrés. */
const CLE_FAVORIS = 'mo:favoris';
const CLE_FAVORIS_PROPOSES = 'mo:favoris-proposes-v1';
const CLE_RECENTS = 'mo:recents';
/** Favoris proposés d'office (une fois par navigateur). */
const FAVORIS_PAR_DEFAUT = ['/outils/carte-meteo/carte-au-choix/'];
const NB_RECENTS = 8;
/** Événement interne : les menus (latéral, tiroir, recherche) se tiennent à jour entre eux. */
const EVT = 'mo:memoire';

function lire(cle: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(cle) ?? 'null');
  } catch {
    return null;
  }
}
function ecrire(cle: string, valeur: unknown) {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
  } catch {
    // Stockage indisponible (navigation privée stricte) : la liste vaut pour la visite.
  }
  window.dispatchEvent(new Event(EVT));
}

function lireFavoris(): string[] {
  const memo = lire(CLE_FAVORIS);
  // Anciennes adresses du Studio Presse ramenées à /outils/, doublons retirés.
  let liste = Array.isArray(memo) ? [...new Set(memo.filter((h): h is string => typeof h === 'string').map(adresseActuelle))].filter((h) => PAR_ADRESSE.has(h)) : [];
  try {
    // Favoris proposés d'office, une seule fois par navigateur : retirés ensuite, ils ne reviennent pas.
    if (localStorage.getItem(CLE_FAVORIS_PROPOSES) == null) {
      liste = [...FAVORIS_PAR_DEFAUT.filter((h) => !liste.includes(h)), ...liste];
      localStorage.setItem(CLE_FAVORIS, JSON.stringify(liste));
      localStorage.setItem(CLE_FAVORIS_PROPOSES, '1');
    }
  } catch {}
  return liste;
}

export interface Recent {
  href: string;
  /** Heure de la dernière ouverture (ms). */
  quand: number;
}
function lireRecents(): Recent[] {
  const memo = lire(CLE_RECENTS);
  return Array.isArray(memo)
    ? memo
        .filter((r): r is Recent => !!r && typeof r.href === 'string' && typeof r.quand === 'number')
        .map((r) => ({ ...r, href: adresseActuelle(r.href) }))
        .filter((r, i, l) => PAR_ADRESSE.has(r.href) && l.findIndex((x) => x.href === r.href) === i)
        .slice(0, NB_RECENTS)
    : [];
}

/** Garde la trace d'un outil ouvert (en tête de liste). */
export function noterRecent(href: string) {
  if (!PAR_ADRESSE.has(href)) return;
  const suite = [{ href, quand: Date.now() }, ...lireRecents().filter((r) => r.href !== href)].slice(0, NB_RECENTS);
  ecrire(CLE_RECENTS, suite);
}

/** Favoris et outils récents, partagés par tous les menus de la page. */
export function useMemoire() {
  const [favoris, setFavoris] = useState<string[]>([]);
  const [recents, setRecents] = useState<Recent[]>([]);
  useEffect(() => {
    const relire = () => {
      setFavoris(lireFavoris());
      setRecents(lireRecents());
    };
    relire();
    window.addEventListener(EVT, relire);
    // Un autre onglet a changé la liste.
    window.addEventListener('storage', relire);
    return () => {
      window.removeEventListener(EVT, relire);
      window.removeEventListener('storage', relire);
    };
  }, []);
  const basculerFavori = useCallback((href: string) => {
    const liste = lireFavoris();
    ecrire(CLE_FAVORIS, liste.includes(href) ? liste.filter((h) => h !== href) : [...liste, href]);
  }, []);
  return { favoris, recents, basculerFavori };
}

/** Préférence d'affichage gardée dans le navigateur (menu replié, familles ouvertes). */
export function usePreference<T>(cle: string, defaut: T): [T, (v: T) => void] {
  const [valeur, setValeur] = useState<T>(defaut);
  useEffect(() => {
    const memo = lire(cle);
    if (memo !== null && typeof memo === typeof defaut) setValeur(memo as T);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);
  const changer = useCallback(
    (v: T) => {
      setValeur(v);
      try {
        localStorage.setItem(cle, JSON.stringify(v));
      } catch {}
    },
    [cle]
  );
  return [valeur, changer];
}
