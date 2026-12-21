'use client';

import { useEffect, useMemo, useState } from 'react';
import { versMonde } from '@/lib/carte-meteo/projection-france';
import { normaliser } from './CarteMeteo';

/** Ville choisie pour les cartes de la page Actu. */
export interface VilleChoisie {
  nom: string;
  lat: number;
  lon: number;
  alt: number;
  dep: string;
}
const CLE = 'actu-villes';
const MAX = 12;
/** Villes proposées d'un clic. */
const NB_PROPOSEES = 18;

const lireTout = (): Record<string, VilleChoisie[]> => {
  try {
    const v = JSON.parse(localStorage.getItem(CLE) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, VilleChoisie[]>) : {};
  } catch {
    return {};
  }
};
const valide = (v: VilleChoisie) => !!v && typeof v.nom === 'string' && Number.isFinite(v.lat) && Number.isFinite(v.lon) && Number.isFinite(v.alt);
const memeVille = (a: VilleChoisie, b: VilleChoisie) => a.dep === b.dep && normaliser(a.nom) === normaliser(b.nom);

/**
 * Villes importantes choisies pour une zone (ses départements). Le choix est gardé dans le navigateur, par zone, et partagé par toutes les
 * cartes de la page : observations, radar, prévisions. Liste vide : choix automatique de chaque carte.
 */
export function useVillesChoisies(deps: string[]) {
  const cle = deps.length > 90 ? 'FR' : [...deps].sort().join('-');
  const [etat, setEtat] = useState<{ cle: string; villes: VilleChoisie[] }>({ cle: '', villes: [] });
  useEffect(() => {
    const liste = lireTout()[cle];
    setEtat({ cle, villes: Array.isArray(liste) ? liste.filter(valide).slice(0, MAX) : [] });
  }, [cle]);
  // Zone qui vient de changer : jamais les villes de la zone d'avant.
  const villes = useMemo(() => (etat.cle === cle ? etat.villes : []), [etat, cle]);
  const choisir = (liste: VilleChoisie[]) => {
    setEtat({ cle, villes: liste });
    try {
      const tout = lireTout();
      if (liste.length) tout[cle] = liste;
      else delete tout[cle];
      localStorage.setItem(CLE, JSON.stringify(tout));
    } catch {}
  };
  return { cle, deps, villes, choisir };
}

type Communes = Record<string, [string, number, number, number][]>;
let promesse: Promise<Communes> | null = null;
/** Toutes les communes de métropole, de la plus peuplée à la moins peuplée (scripts/generer-communes.mjs). Chargées à l'ouverture du choix. */
export const chargerCommunes = () =>
  (promesse ??= fetch('/geo/communes.json')
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<Communes>;
    })
    .catch((e) => {
      promesse = null;
      throw e;
    }));

/** Les plus grandes villes, assez loin les unes des autres pour couvrir la zone (pas seulement la banlieue de la plus grande). */
function proposer(liste: VilleChoisie[]): VilleChoisie[] {
  if (!liste.length) return [];
  const points = liste.map((v) => ({ v, ...versMonde(v.lat, v.lon) }));
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const p of points) [x0, x1, y0, y1] = [Math.min(x0, p.x), Math.max(x1, p.x), Math.min(y0, p.y), Math.max(y1, p.y)];
  const taille = Math.hypot(x1 - x0, y1 - y0);
  const gardees: typeof points = [];
  for (const p of points) {
    if (gardees.length >= NB_PROPOSEES) break;
    if (gardees.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > taille / 14)) gardees.push(p);
  }
  return gardees.map((p) => p.v);
}

/** Grandes villes proposées pour la France entière. */
const GRANDES = ['Paris', 'Marseille', 'Lyon', 'Toulouse', 'Nice', 'Nantes', 'Montpellier', 'Strasbourg', 'Bordeaux', 'Lille', 'Rennes', 'Reims', 'Dijon', 'Clermont-Ferrand', 'Brest', 'Limoges', 'Perpignan', 'Ajaccio', 'Caen', 'Tours', 'Metz', 'Grenoble'];

/**
 * Bloc « Villes importantes » : la liste choisie, une recherche parmi toutes les communes de la zone, et des propositions d'un clic.
 * `lieux` : sommets et stations de la zone, proposés en plus des communes (cartes de neige).
 */
export default function ChoixVilles({ etat, lieux = [], note }: { etat: ReturnType<typeof useVillesChoisies>; lieux?: VilleChoisie[]; note?: string }) {
  const { cle, deps, villes, choisir } = etat;
  const [ouvert, setOuvert] = useState(false);
  const [communes, setCommunes] = useState<Communes | null>(null);
  const [erreur, setErreur] = useState(false);
  const [recherche, setRecherche] = useState('');
  useEffect(() => {
    if (!ouvert || communes) return;
    let actif = true;
    setErreur(false);
    chargerCommunes()
      .then((c) => actif && setCommunes(c))
      .catch(() => actif && setErreur(true));
    return () => {
      actif = false;
    };
  }, [ouvert, communes]);
  useEffect(() => setRecherche(''), [cle]);

  const listes = useMemo(
    () => (communes ? deps.map((dep) => (communes[dep] ?? []).map(([nom, lat, lon, alt]) => ({ nom, lat, lon, alt, dep }))) : []),
    // `cle` résume les départements de la zone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [communes, cle]
  );
  const index = useMemo(() => listes.flatMap((l) => l.map((v, rang) => ({ v, rang, n: normaliser(v.nom) }))), [listes]);
  const proposees = useMemo(() => {
    if (cle === 'FR') return GRANDES.flatMap((nom) => listes.flatMap((l) => l.slice(0, 1)).find((v) => v.nom === nom) ?? []);
    return proposer(entrelacer(listes));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listes, cle]);
  const q = normaliser(recherche).replace(/^st(e?) /, 'saint$1 ');
  const trouvees = useMemo(() => {
    if (q.length < 2) return [];
    const note = (n: string) => (n === q ? 0 : n.startsWith(q) ? 1 : ` ${n}`.includes(` ${q}`) ? 2 : n.includes(q) ? 3 : 9);
    return [...lieux.map((v) => ({ v, rang: 0, n: normaliser(v.nom) })), ...index]
      .map((x) => ({ ...x, p: note(x.n) }))
      .filter((x) => x.p < 9)
      .sort((a, b) => a.p - b.p || a.rang - b.rang)
      .slice(0, 14)
      .map((x) => x.v);
  }, [q, index, lieux]);

  const plein = villes.length >= MAX;
  const est = (v: VilleChoisie) => villes.some((x) => memeVille(x, v));
  const basculer = (v: VilleChoisie) => {
    if (est(v)) choisir(villes.filter((x) => !memeVille(x, v)));
    else if (!plein) choisir([...villes, v]);
  };
  const jeton = (v: VilleChoisie) => (
    <button
      key={`${v.dep}-${v.nom}`}
      type="button"
      aria-pressed={est(v)}
      disabled={plein && !est(v)}
      onClick={() => basculer(v)}
      className={`rounded-full border px-3 py-1 text-[13px] font-semibold disabled:opacity-40 ${est(v) ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-bg hover:border-[#e00020]'}`}
    >
      {v.nom}
      {deps.length > 1 && v.dep ? ` (${v.dep})` : ''}
    </button>
  );

  return (
    <fieldset className="w-full" data-choix-villes>
      <legend className="mb-1 text-sm font-medium">Villes importantes</legend>
      <div className="flex flex-wrap items-center gap-1.5">
        {villes.length === 0 ? (
          <span className="text-sm text-muted">Choix automatique.</span>
        ) : (
          villes.map((v) => (
            <button key={`${v.dep}-${v.nom}`} type="button" onClick={() => basculer(v)} aria-label={`Retirer ${v.nom}`} className="rounded-full border border-[#e00020] bg-[#e00020] px-3 py-1 text-[13px] font-semibold text-white">
              {v.nom} ✕
            </button>
          ))
        )}
        <button type="button" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)} className="rounded-lg border border-border px-3 py-1 text-sm font-semibold">
          {ouvert ? 'Fermer' : villes.length ? 'Modifier' : 'Choisir les villes'}
        </button>
        {villes.length > 0 && (
          <button type="button" onClick={() => choisir([])} className="text-sm text-muted underline">
            Revenir au choix automatique
          </button>
        )}
      </div>
      {villes.length > 0 && note && <p className="mt-1.5 text-xs text-muted">{note}</p>}
      {ouvert && (
        <div className="mt-2 rounded-lg border border-border bg-bg p-2.5">
          <input
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              if (trouvees[0] && !est(trouvees[0])) {
                basculer(trouvees[0]);
                setRecherche('');
              }
            }}
            placeholder="Chercher une commune de la zone…"
            aria-label="Chercher une commune de la zone"
            className="mb-2 w-full max-w-sm rounded-lg border border-border bg-surface p-1.5 text-sm"
          />
          {erreur ? (
            <p className="text-sm text-danger">Liste des communes indisponible. Ferme puis rouvre ce bloc pour réessayer.</p>
          ) : !communes ? (
            <p className="text-sm text-muted">Chargement des communes…</p>
          ) : q.length >= 2 ? (
            <div className="flex flex-wrap gap-1.5">{trouvees.length ? trouvees.map(jeton) : <span className="text-sm text-muted">Aucune commune trouvée dans cette zone.</span>}</div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {proposees.filter((p) => !lieux.some((l) => `${normaliser(p.nom)} `.startsWith(`${normaliser(l.nom)} `))).map(jeton)}
              {lieux.map(jeton)}
            </div>
          )}
          <p className="mt-2 text-xs text-muted">
            {villes.length} sur {MAX} au plus. Ce choix sert à toutes les cartes de cette zone (observations, radar, prévisions) et reste en mémoire dans ce navigateur.
          </p>
        </div>
      )}
    </fieldset>
  );
}

/** Plusieurs départements : la première ville de chacun, puis la deuxième de chacun… */
function entrelacer(listes: VilleChoisie[][]): VilleChoisie[] {
  const sortie: VilleChoisie[] = [];
  const n = Math.max(0, ...listes.map((l) => l.length));
  for (let i = 0; i < n; i++) for (const l of listes) if (l[i]) sortie.push(l[i]);
  return sortie;
}
