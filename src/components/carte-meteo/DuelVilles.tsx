'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { normaliser } from './CarteMeteo';
import { chargerCommunes } from './ChoixVilles';
import type { useZone } from './ChoixZone';
import { codesDeLaZone } from '@/lib/carte-meteo/zone-de-travail';
import { calculerDuel, sourceDuel, sousDuel, texteDuel, titreDuel, type DonneesDuel, type VilleDuel } from '@/lib/carte-meteo/duel-villes';
import { dessinateurDuel, dureeDuel } from '@/lib/carte-meteo/duel-villes-dessin';

type Commune = VilleDuel & { cle: string };
let liste: Promise<Commune[]> | null = null;
/** Toutes les communes de métropole, de la plus peuplée à la moins peuplée dans chaque département. */
const toutesLesCommunes = () =>
  (liste ??= chargerCommunes().then((c) => Object.entries(c).flatMap(([dep, l]) => l.map(([nom, lat, lon]) => ({ nom, dep, lat, lon, cle: normaliser(nom) })))));

/** Duel proposé pour la zone : Paris contre Marseille pour la France, sinon les deux plus grandes communes de la zone (de départements différents si possible). */
function duelDeLaZone(communes: Commune[], zone: string): [Commune, Commune] | null {
  const trouve = (nom: string) => communes.find((c) => c.nom === nom);
  if (zone === 'france' || zone.startsWith('gz:')) {
    const a = trouve('Paris');
    const b = trouve('Marseille');
    return a && b ? [a, b] : null;
  }
  const codes = codesDeLaZone(zone);
  const premieres = codes.map((dep) => communes.find((c) => c.dep === dep)).filter((c): c is Commune => !!c);
  if (premieres.length >= 2) return [premieres[0], premieres[1]];
  const l = communes.filter((c) => c.dep === codes[0]);
  return l.length >= 2 ? [l[0], l[1]] : null;
}

function ChampVille({ libelle, couleur, ville, communes, choisir }: { libelle: string; couleur: string; ville: VilleDuel | null; communes: Commune[]; choisir: (c: Commune) => void }) {
  const [texte, setTexte] = useState('');
  const q = normaliser(texte);
  const trouvees = useMemo(() => {
    if (q.length < 2) return [];
    const debut = communes.filter((c) => c.cle.startsWith(q));
    return (debut.length ? debut : communes.filter((c) => c.cle.includes(q))).slice(0, 8);
  }, [q, communes]);
  return (
    <div className="flex min-w-0 max-w-full flex-col gap-1 text-sm">
      <span className="font-medium">
        <span className="mr-1.5 inline-block h-3 w-3 rounded-full align-middle" style={{ background: couleur }} />
        {libelle} : <strong>{ville ? `${ville.nom} (${ville.dep})` : '…'}</strong>
      </span>
      <input type="search" className={`${champFiche} w-64 max-w-full`} placeholder="Chercher une commune" value={texte} onChange={(e) => setTexte(e.target.value)} aria-label={`${libelle} : chercher une commune`} />
      {trouvees.length > 0 && (
        <div className="flex max-w-full flex-wrap gap-1">
          {trouvees.map((c) => (
            <button
              key={`${c.dep}|${c.nom}`}
              type="button"
              className={boutonFiche(false)}
              onClick={() => {
                choisir(c);
                setTexte('');
              }}
            >
              {c.nom} ({c.dep})
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** « Duel météo » : deux villes face à face sur 3 jours de prévision, 5 manches et un score (JPG, MP4, GIF). */
export default function DuelVilles({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [communes, setCommunes] = useState<Commune[]>([]);
  const [choix, setChoix] = useState<{ zone: string; a: VilleDuel | null; b: VilleDuel | null }>({ zone: '', a: null, b: null });
  const [depart, setDepart] = useState(1);
  const [donnees, setDonnees] = useState<{ cle: string; d: DonneesDuel } | null>(null);
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    let actif = true;
    toutesLesCommunes().then(
      (c) => actif && setCommunes(c),
      () => actif && setErreur('Liste des communes indisponible.'),
    );
    return () => {
      actif = false;
    };
  }, []);
  // Nouvelle zone : le duel proposé pour elle.
  useEffect(() => {
    if (!communes.length || choix.zone === zone.zone) return;
    const p = duelDeLaZone(communes, zone.zone);
    setChoix({ zone: zone.zone, a: p?.[0] ?? null, b: p?.[1] ?? null });
  }, [communes, zone.zone, choix.zone]);
  const { a, b } = choix;
  const cle = a && b ? `a=${a.lat},${a.lon}&b=${b.lat},${b.lon}&depart=${depart}` : '';
  useEffect(() => {
    if (!cle || donnees?.cle === cle) return;
    let actif = true;
    setErreur('');
    fetch(`/api/duel-villes/?${cle}`)
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as { duel?: DonneesDuel; erreur?: string };
        if (!r.ok || !j.duel) throw new Error(j.erreur ?? 'Prévisions momentanément indisponibles.');
        if (actif) setDonnees({ cle, d: j.duel });
      })
      .catch((e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [cle, donnees]);
  const duel = useMemo(() => (a && b && donnees?.cle === cle ? calculerDuel(a, b, donnees.d) : null), [a, b, donnees, cle]);
  const dessiner = useMemo(() => (duel ? dessinateurDuel(duel) : null), [duel]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={duel ? dureeDuel(duel) : 9}
      aJour={!!dessiner}
      titre={duel ? titreDuel(duel) : 'Duel météo'}
      sous={duel ? sousDuel(duel) : ''}
      source={duel ? sourceDuel(duel) : ''}
      nom={duel ? `duel ${duel.a.nom} ${duel.b.nom} ${duel.jours[0]}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={duel ? texteDuel(duel) : ''}
      reglages={
        <div className="flex w-full flex-col gap-3">
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            <ChampVille libelle="Ville 1" couleur="#7cc4ee" ville={a} communes={communes} choisir={(c) => setChoix((x) => ({ ...x, a: c }))} />
            <ChampVille libelle="Ville 2" couleur="#ffad5a" ville={b} communes={communes} choisir={(c) => setChoix((x) => ({ ...x, b: c }))} />
          </div>
          <div role="group" aria-label="Jours du duel" className="flex flex-wrap items-center gap-1.5 text-sm">
            <span className="font-medium">Les 3 jours :</span>
            <button type="button" className={boutonFiche(depart === 0)} aria-pressed={depart === 0} onClick={() => setDepart(0)}>
              À partir d’aujourd’hui
            </button>
            <button type="button" className={boutonFiche(depart === 1)} aria-pressed={depart === 1} onClick={() => setDepart(1)}>
              À partir de demain
            </button>
            {a && b && (
              <button type="button" className={boutonFiche(false)} onClick={() => setChoix((x) => ({ ...x, a: x.b, b: x.a }))}>
                ⇄ Inverser
              </button>
            )}
          </div>
        </div>
      }
    >
      <p className="max-w-3xl text-sm text-muted">
        Deux communes au choix face à face sur 3 jours de prévision, en 5 manches : le plus doux (ou le plus frais en pleine chaleur), les nuits, le plus sec, le plus calme et le plus ensoleillé. Chaque manche se joue sur les valeurs affichées : deux valeurs écrites pareil font match nul. Le duel proposé suit le territoire choisi en haut de la page. Prévisions des modèles AROME et ARPEGE de Météo-France (Open-Meteo).
      </p>
    </AfficheFiche>
  );
}
