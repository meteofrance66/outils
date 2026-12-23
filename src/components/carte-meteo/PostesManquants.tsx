'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ReponsePostes, ReponseValeursPostes } from '@/app/api/carte-meteo/postes-manquants/route';
import type { PosteManquant, ValeurPoste } from '@/lib/carte-meteo/postes-meteociel';
import type { ReleveTemperature, ReponseTemperature } from '@/lib/carte-meteo/obs-temperature';
import { retirerAberrantes } from '@/lib/carte-meteo/valeurs-aberrantes';
import { normaliser } from './CarteMeteo';

const CLE = 'actu-postes-ajoutes';
const MAX = 20;
/** Même nom, même département : le poste est déjà sur la carte (« ST PAUL » et « Saint-Paul »). */
const cleNom = (p: { nom: string; dep: string }) => `${normaliser(p.nom).replace(/\bsaint(e?)\b/g, 'st$1')}|${p.dep}`;

/** Grandeur à lire sur Météo-Ciel pour cette affiche ; nulle si le poste ne peut pas la donner sur la même période. */
function grandeurDe(r: ReponseTemperature | null): 'rafales' | 'pluie' | 'direct' | 'maxi' | null {
  if (!r || r.cumul) return null;
  if (r.grandeur) return r.grandeur === 'soleil' ? null : r.grandeur;
  if (r.mode === 'direct') return 'direct';
  return r.mode === 'maxi' && r.journee === '6-6' ? 'maxi' : null;
}

/**
 * Postes absents des relevés Météo-France (Cerbère…), ajoutés à l'affiche d'après Météo-Ciel. Le choix est gardé d'une carte et d'une
 * visite à l'autre. `ajouts` : les postes choisis qui ont une valeur sur la période de l'affiche.
 */
export function usePostesManquants(releves: ReponseTemperature | null) {
  const [choisis, setChoisis] = useState<PosteManquant[]>([]);
  const [valeurs, setValeurs] = useState<{ cle: string; liste: ValeurPoste[] } | null>(null);
  const [attente, setAttente] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    try {
      const lus = JSON.parse(localStorage.getItem(CLE) ?? '[]') as PosteManquant[];
      if (Array.isArray(lus)) setChoisis(lus.filter((p) => p && typeof p.code === 'string' && Number.isFinite(p.lat) && Number.isFinite(p.lon)).slice(0, MAX));
    } catch {}
  }, []);
  const choisir = (l: PosteManquant[]) => {
    setChoisis(l);
    try {
      localStorage.setItem(CLE, JSON.stringify(l));
    } catch {}
  };

  const grandeur = grandeurDe(releves);
  const codes = choisis.map((p) => p.code).join(',');
  // En direct, l'affiche n'a pas de début : les deux dernières heures.
  const fin = releves?.jusqua ?? '';
  const debut = !releves ? '' : grandeur === 'direct' ? new Date(Date.parse(fin) - 2 * 3600_000).toISOString() : releves.debut;
  const cle = grandeur && codes ? `codes=${codes}&grandeur=${grandeur}&debut=${encodeURIComponent(debut)}&fin=${encodeURIComponent(fin)}` : '';

  useEffect(() => {
    setErreur(null);
    if (!cle) {
      setAttente(false);
      return;
    }
    const controleur = new AbortController();
    setAttente(true);
    fetch(`/api/carte-meteo/postes-manquants/?${cle}`, { signal: controleur.signal })
      .then(async (r) => {
        const json = (await r.json().catch(() => null)) as (ReponseValeursPostes & { erreur?: string }) | null;
        if (!r.ok || !json?.valeurs) throw new Error(json?.erreur ?? 'Météo-Ciel momentanément indisponible.');
        setValeurs({ cle, liste: json.valeurs });
        setAttente(false);
      })
      .catch((e: Error) => {
        if (controleur.signal.aborted) return;
        setErreur(e.message);
        setAttente(false);
      });
    return () => controleur.abort();
  }, [cle]);

  /** Valeurs de la période affichée ; celles d'une autre carte ne servent jamais. */
  const aJour = valeurs && valeurs.cle === cle ? valeurs.liste : null;
  const presents = useMemo(() => new Set(releves?.stations.map((s) => cleNom(s)) ?? []), [releves]);
  const ajouts = useMemo<ReleveTemperature[]>(
    () => {
      const lus = (aJour ?? []).flatMap((x): ReleveTemperature[] => {
        const p = choisis.find((c) => c.code === x.code);
        if (!p || x.v == null || presents.has(cleNom(p))) return [];
        return [{ id: `mc-${p.code}`, nom: p.nom, dep: p.dep, lat: p.lat, lon: p.lon, alt: x.alt, v: x.v, h: x.h, exacte: false }];
      });
      // Températures : une valeur très éloignée de celles des stations voisines n'entre pas sur la carte.
      if (!lus.length || !releves || releves.grandeur) return lus;
      const gardees = new Set(retirerAberrantes([...releves.stations, ...lus]).gardees.map((s) => s.id));
      return lus.filter((s) => gardees.has(s.id));
    },
    [aJour, choisis, presents, releves],
  );
  return { choisis, choisir, ajouts, valeurs: aJour, attente, erreur, grandeur, presents };
}

interface Props {
  etat: ReturnType<typeof usePostesManquants>;
  /** Départements de la zone affichée ; nul pour la France entière. */
  departements: Set<string> | null;
  nomZone: string;
  unite: string;
}

/** Panneau « Ajouter les postes manquants » : postes de la zone absents des relevés Météo-France, à cocher. */
export default function PostesManquants({ etat, departements, nomZone, unite }: Props) {
  const { choisis, choisir, valeurs, attente, erreur, grandeur, presents, ajouts } = etat;
  const [ouvert, setOuvert] = useState(false);
  const [postes, setPostes] = useState<PosteManquant[] | null>(null);
  const [echec, setEchec] = useState<string | null>(null);
  const [recherche, setRecherche] = useState('');

  const charger = () => {
    setEchec(null);
    fetch('/api/carte-meteo/postes-manquants/')
      .then(async (r) => {
        const json = (await r.json().catch(() => null)) as (ReponsePostes & { erreur?: string }) | null;
        if (!r.ok || !json?.postes) throw new Error(json?.erreur ?? 'Météo-Ciel momentanément indisponible.');
        setPostes(json.postes);
      })
      .catch((e: Error) => setEchec(e.message));
  };
  const basculer = () => {
    if (!ouvert && !postes) charger();
    setOuvert((o) => !o);
  };

  const mesure = (p: PosteManquant) => (grandeur === 'pluie' ? p.pluie24 : p.rafale24);
  const visibles = useMemo(() => {
    const q = normaliser(recherche);
    return (postes ?? [])
      .filter((p) => (q ? normaliser(`${p.nom} ${p.dep}`).includes(q) : !departements || departements.has(p.dep)) && !presents.has(cleNom(p)))
      .sort((a, b) => (mesure(b) ?? -1) - (mesure(a) ?? -1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postes, recherche, departements, presents, grandeur]);

  const estChoisi = (p: PosteManquant) => choisis.some((c) => c.code === p.code);
  const complet = choisis.length >= MAX;
  const restants = visibles.filter((p) => !estChoisi(p));
  const valeurDe = (code: string) => {
    if (!grandeur) return 'non disponible sur cette carte';
    if (attente || !valeurs) return attente ? 'lecture…' : '';
    const v = valeurs.find((x) => x.code === code)?.v;
    return v == null ? 'pas de valeur' : `${v.toString().replace('.', ',')}${unite.startsWith('°') ? '' : ' '}${unite}`;
  };
  const champ = 'rounded-lg border border-border bg-surface p-1.5 text-sm';

  return (
    <div className="w-full text-sm">
      <button type="button" onClick={basculer} aria-expanded={ouvert} className="rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold">
        📍 Ajouter les postes manquants{choisis.length ? ` (${choisis.length})` : ''}
      </button>
      {choisis.length > 0 && !ouvert && (
        <span className="ml-2 text-muted" aria-live="polite">
          {attente ? 'Lecture de Météo-Ciel…' : grandeur ? `${ajouts.length} poste${ajouts.length > 1 ? 's' : ''} ajouté${ajouts.length > 1 ? 's' : ''} à la carte` : 'Pas de valeur des postes ajoutés pour cette carte.'}
        </span>
      )}
      {erreur && <span className="ml-2 text-danger" role="alert">{erreur}</span>}
      {ouvert && (
        <div className="mt-2 grid gap-2 rounded-lg border border-border p-3">
          <p className="text-muted">
            Postes de Météo-Ciel absents de nos relevés Météo-France, dont beaucoup sont amateurs et non contrôlés : vérifiez la valeur avant de publier. Le point est placé sur la commune. Votre choix est gardé.
          </p>
          {choisis.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {choisis.map((p) => (
                <button key={p.code} type="button" onClick={() => choisir(choisis.filter((c) => c.code !== p.code))} title="Retirer ce poste" className="rounded-full border border-[#e00020] bg-[#e00020] px-3 py-1 text-[13px] font-semibold text-white">
                  {p.nom} ({p.dep}) · {valeurDe(p.code)} ✕
                </button>
              ))}
              <button type="button" onClick={() => choisir([])} className="text-[13px] underline">
                Tout retirer
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un poste (toute la France)" aria-label="Chercher un poste" className={`${champ} w-64`} />
            {restants.length > 0 && choisis.length + restants.length <= MAX && (
              <button type="button" onClick={() => choisir([...choisis, ...restants])} className="rounded-lg border border-border px-3 py-1.5 font-semibold">
                Tout ajouter ({restants.length})
              </button>
            )}
            {complet && <span className="text-muted">{MAX} postes au plus : retirez-en un pour en ajouter un autre.</span>}
          </div>
          {echec ? (
            <p className="text-danger" role="alert">
              {echec}{' '}
              <button type="button" onClick={charger} className="underline">Réessayer</button>
            </p>
          ) : !postes ? (
            <p className="text-muted">Chargement de la liste…</p>
          ) : !visibles.length ? (
            <p className="text-muted">{recherche ? 'Aucun poste de ce nom.' : `Aucun poste manquant : ${nomZone}.`}</p>
          ) : (
            <ul className="grid max-h-64 gap-x-4 gap-y-1 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {visibles.map((p) => (
                <li key={p.code}>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={estChoisi(p)} disabled={!estChoisi(p) && complet} onChange={(e) => choisir(e.target.checked ? [...choisis, p] : choisis.filter((c) => c.code !== p.code))} />
                    <span>
                      {p.nom} ({p.dep})
                      {(grandeur === 'rafales' || grandeur === 'pluie') && mesure(p) != null && <span className="text-muted"> · {mesure(p)!.toString().replace('.', ',')} {grandeur === 'pluie' ? 'mm' : 'km/h'} sur 24 h</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
