'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import Icone from '@/components/studio/Icone';
import { ApercuModeles } from '@/components/studio/MesModeles';
import { useMemoire } from '@/components/studio/memoire';
import { Chargement } from '@/components/ui/Etats';
import { bloc } from '@/components/ui/styles';
import { CATALOGUE, FAMILLES, PAR_ADRESSE, familleDe, nomCarteStudio, versCarteStudio } from '@/lib/studio/catalogue';
import { ideesCreations, type VeilleThemes } from '@/lib/studio/idees-creations';

/**
 * Bas de la page des outils (/outils/), sous les alertes et le Studio Presse : idées de créations d'après la veille, outils
 * récents et favoris, modèles, accès rapides et familles.
 */

function Bloc({ titre, action, children, className = '' }: { titre: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section aria-label={titre} className={`${bloc} ${className}`}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-extrabold">{titre}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** « il y a 5 min », « il y a 3 h », « hier », « il y a 4 jours ». */
function depuis(quand: number, maintenant: number): string {
  const min = Math.round((maintenant - quand) / 60_000);
  if (min < 1) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const j = Math.round(h / 24);
  return j === 1 ? 'hier' : `il y a ${j} jours`;
}

/** Idées de créations : les thèmes dont parlent les autres sites météo (veille, nombres d'articles seulement) et les cartes qui y répondent. */
function IdeesCreations() {
  const [veille, setVeille] = useState<VeilleThemes | null | undefined>(undefined);
  useEffect(() => {
    let fini = false;
    fetch('/api/idees-posts/?veille=1')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { veille?: VeilleThemes | null } | null) => !fini && setVeille(d?.veille ?? null))
      .catch(() => !fini && setVeille(null));
    return () => {
      fini = true;
    };
  }, []);
  const idees = useMemo(() => ideesCreations(veille ?? null).slice(0, 5), [veille]);
  if (veille === undefined) return <Chargement lignes={2} hauteur="h-10" libelle="Lecture de la veille" />;
  if (!veille) return <p className="text-sm text-muted">La veille des autres sites ne répond pas pour l’instant.</p>;
  if (idees.length === 0) return <p className="text-sm text-muted">Les autres sites météo ne parlent d’aucun thème en particulier depuis un jour et demi.</p>;
  return (
    <>
      <ul className="grid gap-2">
        {idees.map((i) => (
          <li key={i.theme} className="border-b border-border pb-2 last:border-0">
            <p className="text-sm">
              <span aria-hidden="true">{i.icone}</span> <strong>{i.nom}</strong>
              <span className="text-muted">
                {' '}
                · {i.articles} article{i.articles > 1 ? 's' : ''}
                {i.po > 0 && <>, dont {i.po} sur les Pyrénées-Orientales</>}
              </span>
            </p>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {i.cartes.map((c) => (
                <Link key={c} href={versCarteStudio(c)} className="text-sm font-semibold text-brand hover:underline">
                  {nomCarteStudio(c)}
                </Link>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">
        D’après les {veille.articles} articles récents de {veille.sites} sites et pages suivis, comptés par thème (sans leurs titres).{' '}
        <Link href="/outils/studio-reseaux-sociaux/" className="font-semibold text-brand hover:underline">Idées de posts</Link>
      </p>
    </>
  );
}

export default function SuiteAccueil() {
  const { favoris, recents } = useMemoire();
  const [maintenant, setMaintenant] = useState(0);
  useEffect(() => {
    setMaintenant(Date.now());
    const id = setInterval(() => setMaintenant(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const accesRapides = CATALOGUE.filter((e) => e.rubrique === 'Accès rapides');
  const reprendre = recents.filter((r) => r.href !== '/outils/').slice(0, 6);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-3">
        <Bloc titre="Idées de créations : ce dont parlent les autres">
          <IdeesCreations />
        </Bloc>
        <Bloc titre="Reprendre">
          {reprendre.length === 0 && favoris.length === 0 ? (
            <p className="text-sm text-muted">Les outils que vous ouvrez apparaîtront ici, avec vos favoris (étoile dans le menu).</p>
          ) : (
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-1">
              {reprendre.map((r) => {
                const e = PAR_ADRESSE.get(r.href)!;
                return (
                  <li key={`r:${r.href}`}>
                    <Link href={e.href} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-bg">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: familleDe(e.famille).couleur }} aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate font-semibold">{e.libelle}</span>
                      {maintenant > 0 && <span className="shrink-0 text-xs text-muted">{depuis(r.quand, maintenant)}</span>}
                    </Link>
                  </li>
                );
              })}
              {favoris.filter((h) => !reprendre.some((r) => r.href === h) && PAR_ADRESSE.has(h)).slice(0, 6).map((h) => {
                const e = PAR_ADRESSE.get(h)!;
                return (
                  <li key={`f:${h}`}>
                    <Link href={e.href} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-bg">
                      <span className="text-amber-500"><Icone nom="etoile" className="h-3.5 w-3.5" /></span>
                      <span className="min-w-0 flex-1 truncate font-semibold">{e.libelle}</span>
                      <span className="shrink-0 text-xs text-muted">favori</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Bloc>
        <Bloc titre="Mes modèles et productions" action={<Link href="/outils/mes-modeles/" className="text-sm font-semibold text-brand hover:underline">Tout voir</Link>}>
          <ApercuModeles />
        </Bloc>

      </div>

      <Bloc titre="Accès rapides">
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {accesRapides.map((e) => (
            <li key={e.href}>
              <Link href={e.href} className="flex h-full items-center rounded-xl border border-border bg-bg px-3 py-2.5 text-sm font-semibold leading-snug hover:border-brand">{e.libelle}</Link>
            </li>
          ))}
        </ul>
      </Bloc>

      <Bloc titre="Tous les outils, par famille" action={<Link href="/outils/tous/" className="text-sm font-semibold text-brand hover:underline">Liste complète</Link>}>
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {FAMILLES.filter((f) => f.id !== 'accueil').map((f) => {
            const n = CATALOGUE.filter((e) => e.famille === f.id).length;
            return (
              <li key={f.id}>
                <Link href={`/outils/famille/${f.id}/`} className="flex h-full items-start gap-3 rounded-xl border border-border border-l-4 bg-bg p-3 hover:shadow-md" style={{ borderLeftColor: f.couleur }}>
                  <span className="mt-0.5" style={{ color: f.couleur }}><Icone nom={f.icone} /></span>
                  <span className="min-w-0">
                    <span className="block font-bold leading-snug">{f.titre}{n > 0 && <span className="ml-1.5 text-xs font-semibold text-muted">{n}</span>}</span>
                    <span className="mt-0.5 block text-xs text-muted">{f.description}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Bloc>
    </div>
  );
}
