'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { TOUTES_ENTREES, cheminDe, type Entree } from '@/lib/studio/catalogue';
import { entreeActive } from '@/lib/studio/page-active';
import ThemeToggle from '../ThemeToggle';
import { lireTerritoire, nomTerritoire, type MemoTerritoire } from '../carte-meteo/ChoixZone';
import Icone from './Icone';
import { noterRecent, usePreference } from './memoire';
import { noterProduction } from './modeles-client';
import MenuStudio from './MenuStudio';
import RechercheGlobale from './RechercheGlobale';
import TerritoireBarre from './TerritoireBarre';

/** Logo et nom du site, en haut du menu latéral et du tiroir. */
function Logo({ nom, court = false }: { nom: string; court?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5 text-[15px] font-extrabold">
      <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand text-sm text-white">☁</span>
      {!court && <span className="truncate">{nom}</span>}
    </Link>
  );
}

/** Suit l'ancre visible des pages à sections (Pyrénées-Orientales) : défilement et clics. */
function useAncre(chemin: string) {
  const [ancre, setAncre] = useState('');
  useEffect(() => {
    const ids = TOUTES_ENTREES.filter((e) => e.href.includes('#') && cheminDe(e.href) === cheminDe(chemin)).map((e) => e.href.split('#')[1]);
    setAncre(window.location.hash.slice(1));
    if (ids.length === 0) return;
    const visibles = new Set<string>();
    const obs = new IntersectionObserver(
      (vus) => {
        for (const v of vus) (v.isIntersecting ? visibles.add(v.target.id) : visibles.delete(v.target.id));
        setAncre(ids.find((id) => visibles.has(id)) ?? '');
      },
      { rootMargin: '-15% 0px -65% 0px' }
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) obs.observe(el);
    }
    return () => obs.disconnect();
  }, [chemin]);
  return ancre;
}

/** Lit l'adresse (paramètres compris) : à part, car useSearchParams demande une limite Suspense. */
function SuiviAdresse({ signaler }: { signaler: (recherche: string) => void }) {
  const params = useSearchParams();
  const texte = params.toString();
  useEffect(() => signaler(texte), [texte, signaler]);
  return null;
}

/**
 * Coquille de toutes les pages du site : menu des outils à gauche (repliable en icônes), tiroir sur téléphone et tablette,
 * barre du haut avec la recherche (Ctrl K), le compte et le mode sombre.
 */
export default function CoquilleStudio({ nomSite, calculateurs, pied, children }: { nomSite: string; calculateurs: Entree[]; pied: React.ReactNode; children: React.ReactNode }) {
  const chemin = usePathname() ?? '/';
  const [recherche, setRecherche] = useState('');
  const ancre = useAncre(chemin);
  const [replie, setReplie] = usePreference('mo:menu-replie', false);
  const [tiroir, setTiroir] = useState(false);
  const [chercher, setChercher] = useState(false);
  const entrees = useMemo(() => [...TOUTES_ENTREES, ...calculateurs], [calculateurs]);
  const actif = entreeActive(TOUTES_ENTREES, chemin, recherche, ancre);

  // Outils récents : l'entrée du catalogue ouverte (sans l'ancre, qui ne change pas d'outil).
  useEffect(() => {
    const ouverte = entreeActive(TOUTES_ENTREES.filter((e) => !e.href.includes('#')), chemin, recherche, '');
    if (ouverte && ouverte !== '/outils/') noterRecent(ouverte);
  }, [chemin, recherche]);
  useEffect(() => setTiroir(false), [chemin, recherche]);

  // Historique des productions : chaque image, vidéo ou fichier téléchargé depuis un outil (lien « download » d'un fichier fabriqué
  // dans la page) est noté sur le serveur, avec l'outil et le territoire du moment.
  const outilOuvert = useRef({ href: chemin, titre: '' });
  outilOuvert.current = { href: actif ?? chemin, titre: entrees.find((e) => e.href === actif)?.libelle ?? '' };
  useEffect(() => {
    const clic = (e: MouseEvent) => {
      const lien = e.target instanceof Element ? e.target.closest('a[download]') : null;
      if (!(lien instanceof HTMLAnchorElement) || !/^(blob|data):/.test(lien.href)) return;
      const t = lireTerritoire();
      const { href, titre } = outilOuvert.current;
      noterProduction({
        outil: href,
        titre: titre.replace(/^\P{L}+/u, '') || document.title.split(' | ')[0],
        fichier: lien.download || 'fichier',
        territoire: t?.niveau ? nomTerritoire({ region: '', departement: '', ...t } as MemoTerritoire) : '',
      });
    };
    document.addEventListener('click', clic, true);
    return () => document.removeEventListener('click', clic, true);
  }, []);
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      const saisie = e.target instanceof HTMLElement && (e.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName));
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !saisie)) {
        e.preventDefault();
        setChercher(true);
      }
      if (e.key === 'Escape') setTiroir(false);
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, []);

  const boutonIcone = 'grid h-10 w-10 place-items-center rounded-lg border border-border bg-surface hover:bg-bg';
  return (
    <div className={`lg:grid lg:items-start ${replie ? 'lg:grid-cols-[68px_minmax(0,1fr)]' : 'lg:grid-cols-[272px_minmax(0,1fr)]'}`}>
      <Suspense fallback={null}>
        <SuiviAdresse signaler={setRecherche} />
      </Suspense>
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:z-[70] focus:bg-surface focus:p-3">
        Aller au contenu
      </a>

      {/* Menu latéral des grands écrans */}
      <aside className="sticky top-0 hidden h-screen flex-col overflow-y-auto overscroll-contain border-r border-border bg-surface lg:flex">
        <div className={`sticky top-0 z-10 flex h-14 items-center border-b border-border bg-surface ${replie ? 'justify-center' : 'px-4'}`}>
          <Logo nom={nomSite} court={replie} />
        </div>
        <div className={replie ? '' : 'px-2'}>
          <MenuStudio actif={actif} replie={replie} />
        </div>
      </aside>

      {/* Tiroir du téléphone et de la tablette */}
      {tiroir && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Fermer le menu" onClick={() => setTiroir(false)} className="absolute inset-0 bg-black/40" />
          <div role="dialog" aria-modal="true" aria-label="Menu des outils" className="absolute inset-y-0 left-0 flex w-[88vw] max-w-[340px] flex-col bg-surface shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-border px-4">
              <Logo nom={nomSite} />
              <button type="button" onClick={() => setTiroir(false)} className={boutonIcone} aria-label="Fermer le menu">
                <Icone nom="fermer" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-2">
              <MenuStudio actif={actif} naviguer={() => setTiroir(false)} />
            </div>
          </div>
        </div>
      )}

      <div className="min-w-0">
        <header className="sticky top-0 z-40 border-b border-border bg-surface/90 backdrop-blur">
          <div className="flex h-14 items-center gap-2 px-3 sm:px-4">
            <button type="button" onClick={() => setTiroir(true)} className={`${boutonIcone} lg:hidden`} aria-label="Ouvrir le menu des outils" aria-expanded={tiroir}>
              <Icone nom="menu" />
            </button>
            <button type="button" onClick={() => setReplie(!replie)} className={`${boutonIcone} hidden lg:grid`} aria-label={replie ? 'Déplier le menu' : 'Replier le menu'} title={replie ? 'Déplier le menu' : 'Replier le menu'}>
              <Icone nom="panneau" />
            </button>
            <span className="hidden sm:inline lg:hidden">
              <Logo nom={nomSite} court />
            </span>
            <button
              type="button"
              onClick={() => setChercher(true)}
              className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-bg px-3 text-left text-[14px] text-muted hover:border-muted sm:max-w-xl"
              aria-label="Rechercher un outil (Ctrl K)"
            >
              <Icone nom="loupe" />
              <span className="truncate">Rechercher : rafales, marées, records…</span>
              <kbd className="ml-auto hidden rounded border border-border px-1.5 text-[11px] sm:inline">Ctrl K</kbd>
            </button>
            <span className="ml-auto" />
            <TerritoireBarre />
            <Link href="/acces/compte/" prefetch={false} className={boutonIcone} aria-label="Mon compte" title="Mon compte">
              <Icone nom="compte" />
            </Link>
            <ThemeToggle />
          </div>
        </header>
        <main id="contenu" className="min-w-0 px-4 py-5 lg:px-6">
          {children}
        </main>
        {pied}
      </div>

      {chercher && <RechercheGlobale entrees={entrees} fermer={() => setChercher(false)} />}
    </div>
  );
}
