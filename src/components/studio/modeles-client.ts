'use client';

import { useCallback, useEffect, useState } from 'react';
import { CLE_TERRITOIRE, EVT_TERRITOIRE, lireTerritoire, type MemoTerritoire } from '@/components/carte-meteo/ChoixZone';
import { CLE_DESTINATION, CLE_DESTINATION_MODELE, EVT_DESTINATION } from '@/lib/carte-meteo/formats-export';
import { REGIONS_FR } from '@/lib/carte-meteo/regions-fr';
import { destinationValide, logoValide, territoireValide, type Modele, type Production } from '@/lib/studio/modeles';

/** Logo commun aux outils qui le proposent simplement (Studio Presse, Actu, tableaux…) : gardé d'un outil à l'autre. */
const CLE_LOGO = 'mo:logo';
const EVT_LOGO = 'mo:logo';
const ADRESSE = '/api/studio/modeles/';

export function useLogoCommun(): [string, (id: string) => void] {
  const [logo, setLogo] = useState('aucun');
  useEffect(() => {
    try {
      const memo = logoValide(localStorage.getItem(CLE_LOGO));
      if (memo) setLogo(memo);
    } catch {}
    const suivre = (e: Event) => {
      const id = logoValide((e as CustomEvent<string>).detail);
      if (id) setLogo(id);
    };
    window.addEventListener(EVT_LOGO, suivre);
    return () => window.removeEventListener(EVT_LOGO, suivre);
  }, []);
  const changer = useCallback((id: string) => {
    setLogo(id);
    try {
      localStorage.setItem(CLE_LOGO, id);
    } catch {}
  }, []);
  return [logo, changer];
}

/** Réglages en cours dans ce navigateur : ce qu'un nouveau modèle enregistre. */
export function reglagesActuels(): Pick<Modele, 'territoire' | 'logo' | 'destination'> {
  let logo: string | null = null;
  let destination: Modele['destination'] = null;
  try {
    logo = logoValide(localStorage.getItem(CLE_LOGO));
    destination = destinationValide(localStorage.getItem(CLE_DESTINATION));
  } catch {}
  return { territoire: territoireValide(lireTerritoire()), logo, destination };
}

/** Applique un modèle : territoire, logo et format changent dans l'outil ouvert et dans ceux ouverts ensuite. */
export function appliquerModele(m: Pick<Modele, 'territoire' | 'logo' | 'destination'>) {
  try {
    if (m.territoire) {
      // Région et département déjà choisis gardés quand le modèle ne les fixe pas (France…).
      const avant = lireTerritoire();
      const t: MemoTerritoire = {
        niveau: m.territoire.niveau,
        region: m.territoire.region || avant?.region || REGIONS_FR[0],
        departement: m.territoire.departement || avant?.departement || '66',
      };
      localStorage.setItem(CLE_TERRITOIRE, JSON.stringify(t));
      window.dispatchEvent(new CustomEvent(EVT_TERRITOIRE, { detail: t }));
    }
    if (m.logo) {
      localStorage.setItem(CLE_LOGO, m.logo);
      window.dispatchEvent(new CustomEvent(EVT_LOGO, { detail: m.logo }));
    }
    if (m.destination) {
      localStorage.setItem(CLE_DESTINATION, m.destination);
      localStorage.setItem(CLE_DESTINATION_MODELE, '1');
      window.dispatchEvent(new CustomEvent(EVT_DESTINATION, { detail: m.destination }));
    }
  } catch {
    // Stockage indisponible : rien n'est appliqué.
  }
}

export interface EtatModeles {
  /** chargement, pret, refuse (pas de session), panne (serveur ou réseau). */
  etat: 'chargement' | 'pret' | 'refuse' | 'panne';
  /** Espace : celui du compte personnel, ou l'espace commun du mot de passe partagé. */
  espace: 'compte' | 'commun' | null;
  nom: string | null;
  modeles: Modele[];
  productions: Production[];
}

const EVT_MAJ = 'mo:modeles-maj';
let dernier: EtatModeles = { etat: 'chargement', espace: null, nom: null, modeles: [], productions: [] };
let enCours: Promise<void> | null = null;

function charger(): Promise<void> {
  enCours ??= fetch(ADRESSE, { cache: 'no-store', credentials: 'same-origin' })
    .then(async (r) => {
      if (r.status === 401) dernier = { ...dernier, etat: 'refuse' };
      else if (!r.ok) dernier = { ...dernier, etat: 'panne' };
      else {
        const d = (await r.json()) as Omit<EtatModeles, 'etat'>;
        dernier = { etat: 'pret', espace: d.espace, nom: d.nom, modeles: d.modeles ?? [], productions: d.productions ?? [] };
      }
    })
    .catch(() => {
      dernier = { ...dernier, etat: 'panne' };
    })
    .finally(() => {
      enCours = null;
      window.dispatchEvent(new Event(EVT_MAJ));
    });
  return enCours;
}

async function envoyer(corps: object): Promise<{ ok: boolean; erreur?: string; modele?: Modele }> {
  try {
    const r = await fetch(ADRESSE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), credentials: 'same-origin', keepalive: true });
    const d = (await r.json().catch(() => ({}))) as { erreur?: string; modele?: Modele };
    return r.ok ? { ok: true, modele: d.modele } : { ok: false, erreur: d.erreur ?? 'Enregistrement impossible pour le moment.' };
  } catch {
    return { ok: false, erreur: 'Pas de connexion au serveur.' };
  }
}

/** Modèles et productions de l'espace du visiteur, tenus à jour entre tous les blocs de la page. */
export function useModeles() {
  const [etat, setEtat] = useState<EtatModeles>(dernier);
  useEffect(() => {
    const relire = () => setEtat(dernier);
    window.addEventListener(EVT_MAJ, relire);
    void charger();
    return () => window.removeEventListener(EVT_MAJ, relire);
  }, []);
  const apres = async (p: Promise<{ ok: boolean; erreur?: string; modele?: Modele }>) => {
    const r = await p;
    await charger();
    return r;
  };
  return {
    ...etat,
    recharger: charger,
    enregistrer: (nom: string, reglages: Pick<Modele, 'territoire' | 'logo' | 'destination'>, id?: string) => apres(envoyer({ action: 'enregistrer', id, modele: { nom, ...reglages } })),
    supprimer: (id: string) => apres(envoyer({ action: 'supprimer', id })),
    viderHistorique: () => apres(envoyer({ action: 'vider-historique' })),
  };
}

/** Note un téléchargement dans l'historique des productions (sans bloquer ni signaler d'erreur : c'est un bonus). */
export function noterProduction(p: Omit<Production, 'quand'>) {
  void envoyer({ action: 'production', production: p }).then((r) => {
    if (r.ok && dernier.etat !== 'chargement') void charger();
  });
}
