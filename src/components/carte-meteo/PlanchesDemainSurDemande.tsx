'use client';

import { useState } from 'react';
import PlanchesJours from './PlanchesJours';
import PlancheChamps from './PlancheChamps';
import { EmplacementSurDemande } from './SurDemande';
import type { DonneesPlancheDemain } from '@/lib/carte-meteo/planche-demain';

/** Une seule lecture pour les deux blocs (planche et cartes en couleurs) ; oubliée en cas d'échec pour pouvoir réessayer. */
let lecture: Promise<DonneesPlancheDemain> | null = null;
function chargerDonnees(): Promise<DonneesPlancheDemain> {
  lecture ??= fetch('/api/carte-meteo/planche-jours/')
    .then(async (r) => {
      const json = (await r.json().catch(() => null)) as (DonneesPlancheDemain & { erreur?: string }) | null;
      if (!r.ok || !json?.jours) throw new Error(json?.erreur ?? 'Prévisions du CEP momentanément indisponibles.');
      return json;
    })
    .catch((e: Error) => {
      lecture = null;
      throw e;
    });
  return lecture;
}

type Bloc = 'planche' | 'champs';

/**
 * Planche « une carte par jour » (avec son tableau) et cartes en couleurs de la France sur 2 ou 4 jours, modèle CEP : chacune n'est
 * chargée que lorsqu'on clique sur son emplacement (les prévisions des 96 départements sur 9 jours ralentissaient toute la page).
 */
export default function PlanchesDemainSurDemande({ aujourdhui }: { aujourdhui: string }) {
  const [ouverts, setOuverts] = useState<Record<Bloc, boolean>>({ planche: false, champs: false });
  const [donnees, setDonnees] = useState<DonneesPlancheDemain | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const ouvrir = (bloc: Bloc) => {
    setOuverts((o) => ({ ...o, [bloc]: true }));
    if (donnees) return;
    setEnCours(true);
    setErreur(null);
    chargerDonnees()
      .then(setDonnees)
      .catch((e: Error) => {
        setErreur(e.message);
        setOuverts({ planche: false, champs: false });
      })
      .finally(() => setEnCours(false));
  };
  const attente = (bloc: Bloc) => ouverts[bloc] && enCours;

  return (
    <>
      {ouverts.planche && donnees ? (
        <PlanchesJours
          aujourdhui={aujourdhui}
          modele={{ id: 'cep', libelle: 'CEP', fournisseur: 'ECMWF' }}
          jours={donnees.jours}
          fondCarteMeteo
          departInitial={1}
          durees={[2, 4]}
          periodeInitiale="apres-midi-mini-maxi"
          lienVers={{ ancre: 'planche-champs', texte: '🎨 Cartes en couleurs (maxi, mini, pluie, rafales) ↓' }}
        />
      ) : (
        <section id="planches-jours" className="scroll-mt-4">
          <h2 className="text-2xl font-extrabold">Une planche JPG : une carte par jour</h2>
          <p className="mt-1 max-w-3xl text-sm text-muted">
            Un seul JPG avec une carte de France par jour (2 ou 4 jours, modèle CEP), pour la France, une région ou un département, avec le tableau des valeurs (une ligne par région).
          </p>
          <EmplacementSurDemande libelle="Afficher la planche (une carte par jour) et son tableau" onClick={() => ouvrir('planche')} enCours={attente('planche')} erreur={erreur} />
        </section>
      )}
      <div className="mt-12">
        {ouverts.champs && donnees ? (
          <PlancheChamps aujourdhui={aujourdhui} jours={donnees.champs} />
        ) : (
          <section id="planche-champs" className="scroll-mt-20">
            <h2 className="text-2xl font-extrabold">France, régions, départements : cartes en couleurs sur 2 ou 4 jours</h2>
            <p className="mt-2 max-w-3xl text-muted">
              Une carte par jour, en couleurs, pour la France, une région ou un département : températures maxi ou mini, pluie, rafales, ou le résumé (modèles AROME, Harmonie ou CEP). Titre modifiable, export en JPG.
            </p>
            <EmplacementSurDemande libelle="Afficher les cartes en couleurs" onClick={() => ouvrir('champs')} enCours={attente('champs')} erreur={erreur} />
          </section>
        )}
      </div>
    </>
  );
}
