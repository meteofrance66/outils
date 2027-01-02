'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useZone } from '@/components/carte-meteo/ChoixZone';
import { bouton } from '@/components/ui/styles';
import { heureLocale, type Vigilance } from '@/lib/carte-meteo/vigilance-officielle';
import { codesDeLaZone, nomDeLaZone } from '@/lib/carte-meteo/zone-de-travail';
import { COULEURS_VIGILANCE, NOMS_VIGILANCE, alertesDeZone, titreAlertes, type PhenomeneAlerte } from '@/lib/studio/alertes';
import { nomCarteStudio, versCarteStudio } from '@/lib/studio/catalogue';

/** Pastille de couleur de vigilance. */
function Pastille({ niveau }: { niveau: number }) {
  return (
    <span className="inline-block rounded px-1.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide" style={{ background: COULEURS_VIGILANCE[niveau], color: niveau === 2 ? '#1b1b1b' : '#fff' }}>
      {NOMS_VIGILANCE[niveau]}
    </span>
  );
}

/** « orange dans 57 départements, jaune dans 12 ». */
function etendue(p: PhenomeneAlerte): string {
  return [4, 3, 2]
    .map((n) => [n, p.deps.filter((d) => d.niveau === n)] as const)
    .filter(([, l]) => l.length)
    .map(([n, l]) => `${NOMS_VIGILANCE[n]} ${l.length === 1 ? `en ${l[0].nom}` : `dans ${l.length} départements`}`)
    .join(', ');
}

function Phenomene({ p, detail }: { p: PhenomeneAlerte; detail: boolean }) {
  return (
    <li className="rounded-xl border border-border border-l-4 bg-bg p-3" style={{ borderLeftColor: COULEURS_VIGILANCE[p.niveau] }}>
      <p className="flex flex-wrap items-center gap-2">
        <span aria-hidden="true" className="text-lg">{p.icone}</span>
        <strong className="text-base first-letter:uppercase">{p.nom}</strong>
        <Pastille niveau={p.niveau} />
        <span className="text-sm text-muted">{detail ? etendue(p) : p.quand}</span>
      </p>
      {detail && <p className="mt-1 text-sm">{p.quand}</p>}
      {detail && p.deps.length > 1 && (
        <details className="mt-1 text-sm">
          <summary className="cursor-pointer font-semibold text-brand">Voir les départements</summary>
          <ul className="mt-1 grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
            {p.deps.map((d) => (
              <li key={d.dep} className="flex items-baseline gap-1.5">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: COULEURS_VIGILANCE[d.niveau] }} aria-hidden="true" />
                <span>
                  {d.nom} ({d.dep})
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {p.cartes.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
          {p.cartes.map((c) => (
            <Link key={c} href={versCarteStudio(c)} className="text-sm font-semibold text-brand hover:underline">
              {nomCarteStudio(c)}
            </Link>
          ))}
        </div>
      )}
    </li>
  );
}

/**
 * Alertes en tête de la page des outils : la vigilance de Météo-France pour le territoire choisi, puis pour toute la France,
 * avec les outils d'alerte et les cartes du Studio qui en parlent.
 */
export default function AlertesDuJour() {
  const zone = useZone('studio-presse-zone');
  const [vigilance, setVigilance] = useState<Vigilance | null | undefined>(undefined);
  const [essai, setEssai] = useState(0);
  useEffect(() => {
    let fini = false;
    const lire = () =>
      // 20 secondes au plus ; à la relecture, une panne garde le bulletin déjà affiché.
      fetch('/api/vigilance/', { cache: 'no-store', signal: AbortSignal.timeout(20_000) })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { vigilance?: Vigilance } | null) => !fini && setVigilance((v) => d?.vigilance ?? v ?? null))
        .catch(() => !fini && setVigilance((v) => v ?? null));
    void lire();
    // Le bulletin change plusieurs fois par jour : relu toutes les 10 minutes.
    const id = setInterval(lire, 10 * 60_000);
    return () => {
      fini = true;
      clearInterval(id);
    };
  }, [essai]);

  const selection = useMemo(() => new Set(codesDeLaZone(zone.zone)), [zone.zone]);
  const france = useMemo(() => alertesDeZone(vigilance ?? null, () => true), [vigilance]);
  const ici = useMemo(() => (zone.niveau === 'france' ? france : alertesDeZone(vigilance ?? null, (d) => selection.has(d))), [vigilance, france, selection, zone.niveau]);
  const nomZone = nomDeLaZone(zone.niveau, zone.region, zone.departement);
  const max = Math.max(1, ...france.map((p) => p.niveau));
  const titre = titreAlertes(ici) ?? titreAlertes(france);

  if (vigilance === undefined)
    return (
      <section aria-label="Alertes" aria-busy="true" className="rounded-2xl border border-border bg-surface p-4 text-sm text-muted">
        Lecture de la vigilance de Météo-France…
      </section>
    );
  if (vigilance === null)
    return (
      <section aria-label="Alertes" className="rounded-2xl border border-border bg-surface p-4 text-sm">
        <strong>Alertes :</strong> le bulletin de vigilance de Météo-France ne répond pas pour l’instant.{' '}
        <button type="button" onClick={() => setEssai((n) => n + 1)} className={bouton.lien}>
          Réessayer
        </button>{' '}
        ·{' '}
        <a href="https://vigilance.meteofrance.fr/" target="_blank" rel="noopener noreferrer" className={bouton.lien}>
          Vigilance Météo-France
        </a>
      </section>
    );

  const m = heureLocale(Date.parse(vigilance.maj));
  const actions = (
    <div className="flex flex-wrap gap-2">
      <Link href="/outils/carte-meteo/carte-alerte/" className={bouton.principal}>
        🚨 Créer l’alerte pour les réseaux
      </Link>
      <Link href="/outils/carte-meteo-info/?cartes=alertes" className={bouton.secondaire}>
        ⚠️ Cartes Alertes
      </Link>
    </div>
  );

  if (max < 2)
    return (
      <section aria-label="Alertes" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4">
        <p className="text-sm">
          <Pastille niveau={1} /> <strong>Pas de vigilance jaune ou plus en France</strong> <span className="text-muted">· bulletin Météo-France du {m.jour}, {m.heure}</span>
        </p>
        {actions}
      </section>
    );

  return (
    <section aria-label="Alertes" className="rounded-2xl border-2 bg-surface p-4 sm:p-5" style={{ borderColor: COULEURS_VIGILANCE[max] }}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: COULEURS_VIGILANCE[max] === COULEURS_VIGILANCE[2] ? undefined : COULEURS_VIGILANCE[max] }}>
            ⚠️ Priorité : les alertes
          </p>
          <h2 className="mt-0.5 text-2xl font-extrabold first-letter:uppercase">{titre}</h2>
          <p className="text-sm text-muted">
            Vigilance officielle de Météo-France, bulletin du {m.jour}, {m.heure}
          </p>
        </div>
        {actions}
      </div>

      {zone.niveau !== 'france' && (
        <div className="mt-4">
          <h3 className="mb-2 font-bold">{nomZone}</h3>
          {ici.length === 0 ? (
            <p className="text-sm">
              <Pastille niveau={1} /> Pas de vigilance jaune ou plus.
            </p>
          ) : (
            <ul className="grid gap-2 lg:grid-cols-2">
              {ici.map((p) => (
                <Phenomene key={p.id} p={p} detail={ici.length > 0 && zone.niveau === 'region'} />
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-4">
        <h3 className="mb-2 font-bold">{zone.niveau === 'france' ? 'En France' : 'Ailleurs en France'}</h3>
        <ul className="grid gap-2 lg:grid-cols-2">
          {france.map((p) => (
            <Phenomene key={p.id} p={p} detail />
          ))}
        </ul>
      </div>
    </section>
  );
}
