'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { GROUPES_DE_PAGES } from './NavPagesDeTravail';

const LIBELLES = new Map(GROUPES_DE_PAGES.flatMap((g) => g.pages.map((x) => [x.href, x.libelle] as const)));
const lien = (href: string) => ({ href, libelle: LIBELLES.get(href) ?? href });
const CLE_FAVORIS = 'mo:favoris';

interface Rubrique {
  titre: string;
  rouge?: boolean;
  /** Rubrique « Favoris » : ses liens sont ceux étoilés dans le menu de gauche. */
  favoris?: boolean;
  /** Rubrique sans sous-menu : le titre est un lien direct vers cette page. */
  href?: string;
  pages: { href: string; libelle: string }[];
}

/** Sites liés (menu « Liens » en haut à droite de l'en-tête). */
const LIENS_EXTERNES: { href: string; libelle: string }[] = [
  { href: 'https://vigilance-meteo.alertes-meteo.com/', libelle: '🚨 Vigilance météo' },
  { href: 'https://air-vigilance.alertes-meteo.com/', libelle: '🌫️ Air et vigilance pollution' },
  { href: 'https://carte-pollen.alertes-meteo.com/', libelle: '🌼 Carte des pollens' },
  { href: 'https://carte-crues.alertes-meteo.com/', libelle: '🌊 Carte des crues' },
  { href: 'https://secheresse.alertes-meteo.com/', libelle: '🏜️ Sécheresse' },
  { href: 'https://feux-de-foret.alertes-meteo.com/', libelle: '🔥 Feux de forêt' },
  { href: 'https://evenements-majeurs.alertes-meteo.com/', libelle: '⚡ Événements majeurs' },
  { href: 'https://changement-climatique.alertes-meteo.com/', libelle: '🌍 Changement climatique' },
  { href: 'https://outre-mers.alertes-meteo.com/', libelle: '🌴 Outre-mer' },
  { href: 'https://alertes-meteo.systeme.io/meteodujour', libelle: '✉️ Météo du jour par mail' },
  { href: 'https://dicton-du-jour.alertes-meteo.com/', libelle: '📜 Dicton du jour' },
];

/** Rubriques du menu du haut. */
const RUBRIQUES: Rubrique[] = [
  { titre: '★ Favoris', favoris: true, pages: [] },
  {
    titre: 'Cartes',
    pages: [
      '/outils/carte-meteo/carte-au-choix/',
      '/outils/carte-meteo/',
      '/outils/carte-meteo/16-jours/',
      '/outils/carte-meteo/tendances/',
      '/outils/carte-meteo/tendances-par-theme/',
      '/outils/carte-meteo-info/',
      '/outils/probabilite-neige/',
      '/outils/neige-3d/',
      '/outils/ombres-europe/',
      '/outils/coefficients-maree/',
      '/outils/previsions-saisonnieres/', '/outils/tendance-9-mois-france/',
    ].map(lien),
  },
  { titre: 'Cartes Alertes', rouge: true, href: '/outils/carte-meteo-info/?cartes=alertes', pages: [] },
  { titre: 'Alertes réseaux', rouge: true, href: '/outils/carte-meteo/carte-alerte/', pages: [] },
  { titre: 'Actu', rouge: true, href: '/outils/actu/', pages: [] },
  { titre: 'Studio Presse', rouge: true, href: '/outils/studio-presse/', pages: [] },
  { titre: 'Studio vidéo', rouge: true, href: '/outils/carte-meteo/studio-video/', pages: [] },
  {
    titre: 'PO',
    pages: [
      { href: '/outils/pyrenees-orientales/', libelle: 'Vue d’ensemble Pyrénées-Orientales' },
      lien('/outils/le-66-en-chiffres/'),
      ...['#carte', '#planche', '#infos'].map((a) => lien(`/outils/pyrenees-orientales/${a}`)),
      lien('/outils/carte-meteo/bilan-mois/'),
      lien('/outils/carte-meteo/video/'),
      lien('/outils/carte-meteo/video/?format=facebook&zone=66'),
      lien('/outils/carte-meteo/video/?zone=66&special=montagne'),
      lien('/outils/carte-meteo/video/?zone=66&special=ete'),
      lien('/outils/carte-meteo/video/?zone=66&abonne=1'),
      lien('/outils/carte-meteo/video/?zone=66&type=alerte'),
      lien('/outils/carte-meteo/video/?zone=66&type=tendance'),
      lien('/outils/carte-meteo/video/?zone=66&type=cartes'),
      lien('/outils/carte-meteo/carte-alerte/'),
    ],
  },
  {
    titre: 'Tableau',
    pages: [
      { href: '/outils/actu/?carte=tableau-j-2-j-1', libelle: '🌡️ Températures J-2 et J-1 (avant-hier et hier)' },
      { href: '/outils/actu/?carte=tableau-j-1-j0', libelle: '🌡️ Températures J-1 et J0 (hier et aujourd’hui)' },
      { href: '/outils/actu/?carte=tableau-j0-j1', libelle: '🌡️ Températures J0 et J+1 (aujourd’hui et le jour suivant)' },
      lien('/outils/releves-en-direct/'),
    ],
  },
  {
    titre: 'Animations',
    pages: ['/outils/carte-meteo/animations/', '/outils/animation-releves/', '/outils/pyrenees-orientales/#animation'].map(lien),
  },
  { titre: 'Europe', pages: ['/outils/carte-meteo-info/?cartes=europe', '/outils/carte-meteo-info/?cartes=france-isobares'].map(lien) },
  { titre: 'Obs', pages: ['/outils/observations-en-direct/', '/outils/temperatures-en-direct/'].map(lien) },
  {
    titre: 'Bilan',
    pages: [
      { href: '/outils/carte-meteo/bilan-france/', libelle: 'Bilan du mois : France (planche)' },
      { href: '/outils/carte-meteo-info/?cartes=bilan-mois', libelle: 'Bilan du mois : France (cartes)' },
      { href: '/outils/carte-meteo/bilan-mois/', libelle: 'Bilan du mois : Pyrénées-Orientales' },
      { href: '/outils/carte-meteo-info/?cartes=bilan', libelle: 'Bilans des stations (cartes)' },
      { href: '/classements/', libelle: 'Classements' },
    ],
  },
  {
    titre: 'Vidéo',
    pages: [
      '/outils/carte-meteo/video/',
      '/outils/carte-meteo/video/?format=facebook&zone=66',
      '/outils/carte-meteo/video/?format=facebook&zone=FR',
      '/outils/carte-meteo/video/?zone=66&special=montagne',
      '/outils/carte-meteo/video/?zone=66&special=ete',
      '/outils/carte-meteo/video/?zone=66&abonne=1',
      '/outils/carte-meteo/video/?zone=66&type=alerte',
      '/outils/carte-meteo/video/?zone=66&type=tendance',
      '/outils/carte-meteo/video/?zone=66&type=cartes',
      '/outils/carte-meteo/studio-video/',
      '/outils/carte-meteo/carte-alerte/',
    ].map(lien),
  },
  { titre: 'Tab Val', href: '/outils/tab-val/', pages: [] },
  {
    titre: 'Graph',
    pages: [
      { href: '/outils/graph/', libelle: '📈 Graph : températures et pluie' },
      { href: '/outils/graph/?graphique=annees-chaudes', libelle: '🔥 Les 10 années les plus chaudes' },
      { href: '/outils/graph/?graphique=annees-chaudes&forme=rayures', libelle: '🌈 Les années en rayures' },
    ],
  },
  { titre: 'Record', pages: ['/outils/records-temperature/', '/outils/nuits-tropicales/', '/outils/calendrier-inondations/', '/outils/neige-france/', '/outils/neige-noel/', '/outils/vagues-chaleur-froid/', '/outils/gelees-et-canicules/', '/outils/pluies-et-secheresses/', '/outils/climat-2100/', '/outils/temperature-mondiale/', '/outils/eau-qui-manque/', '/outils/dicrim/', '/outils/graph/'].map(lien) },
];

/** Menu horizontal en haut de toutes les pages : une entrée par rubrique, qui déroule ses pages (survol ou clic). « ALERTES » en rouge. */
export default function MenuHaut() {
  const chemin = usePathname();
  const [ouvert, setOuvert] = useState<string | null>(null);
  const racine = useRef<HTMLElement>(null);
  const [favoris, setFavoris] = useState<{ href: string; libelle: string }[]>([]);
  // Favoris étoilés dans le menu de gauche, relus à chaque ouverture de la rubrique.
  const lireFavoris = () => {
    try {
      const memo = JSON.parse(localStorage.getItem(CLE_FAVORIS) ?? '[]') as unknown;
      setFavoris(Array.isArray(memo) ? memo.filter((h): h is string => typeof h === 'string' && LIBELLES.has(h)).map(lien) : []);
    } catch {
      setFavoris([]);
    }
  };

  // Le menu se ferme au changement de page, au clic ailleurs et avec Échap.
  useEffect(() => setOuvert(null), [chemin]);
  useEffect(() => {
    const dehors = (e: PointerEvent) => {
      if (racine.current && !racine.current.contains(e.target as Node)) setOuvert(null);
    };
    const echap = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(null);
    document.addEventListener('pointerdown', dehors);
    document.addEventListener('keydown', echap);
    return () => {
      document.removeEventListener('pointerdown', dehors);
      document.removeEventListener('keydown', echap);
    };
  }, []);

  return (
    <nav ref={racine} aria-label="Rubriques" className="border-t border-border">
      <ul className="mx-auto flex max-w-[1700px] flex-wrap xl:max-w-none gap-0.5 px-4 text-[13px] font-semibold">
        {RUBRIQUES.map((g) => {
          const estOuvert = ouvert === g.titre;
          const pages = g.favoris ? favoris : g.pages;
          // Rubrique sans sous-menu (« Tab Val ») : un lien direct.
          if (g.href) {
            return (
              <li key={g.titre} className="relative">
                <Link href={g.href} prefetch={false} className={`flex items-center whitespace-nowrap rounded-md px-2.5 py-1.5 hover:bg-bg ${g.rouge ? 'font-extrabold uppercase text-red-600' : ''} ${chemin === g.href ? 'bg-bg' : ''}`}>
                  {g.titre}
                </Link>
              </li>
            );
          }
          return (
            <li key={g.titre} className="relative" onMouseEnter={() => { if (g.favoris) lireFavoris(); setOuvert(g.titre); }} onMouseLeave={() => setOuvert((o) => (o === g.titre ? null : o))}>
              <button
                type="button"
                aria-expanded={estOuvert}
                aria-haspopup="true"
                onClick={() => { if (g.favoris) lireFavoris(); setOuvert(estOuvert ? null : g.titre); }}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 hover:bg-bg ${g.rouge ? 'font-extrabold uppercase text-red-600' : ''} ${estOuvert ? 'bg-bg' : ''}`}
              >
                {g.titre}
                <span aria-hidden className="text-[10px] opacity-60">▾</span>
              </button>
              {estOuvert && (
                <ul className="absolute left-0 top-full z-50 min-w-[260px] rounded-lg border border-border bg-surface p-1 font-medium shadow-lg">
                  {g.favoris && pages.length === 0 && <li className="px-3 py-2 text-muted">Aucun favori : cliquez sur ☆ dans le menu de gauche.</li>}
                  {pages.map((x) => (
                    <li key={x.href}>
                      {x.href.startsWith('http') ? (
                        <a href={x.href} target="_blank" rel="noopener noreferrer" className="block rounded-md px-3 py-2 hover:bg-bg">
                          {x.libelle} <span aria-hidden className="text-xs opacity-60">↗</span>
                        </a>
                      ) : (
                        <Link href={x.href} prefetch={false} onClick={() => setOuvert(null)} className={`block rounded-md px-3 py-2 hover:bg-bg ${g.rouge ? 'text-red-600' : ''}`}>
                          {x.libelle}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Menu « Liens » en haut à droite de l'en-tête : les sites liés d'Alertes-Météo, déroulés au survol ou au clic. */
export function MenuLiens() {
  const [ouvert, setOuvert] = useState(false);
  const racine = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dehors = (e: PointerEvent) => racine.current && !racine.current.contains(e.target as Node) && setOuvert(false);
    const echap = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(false);
    document.addEventListener('pointerdown', dehors);
    document.addEventListener('keydown', echap);
    return () => {
      document.removeEventListener('pointerdown', dehors);
      document.removeEventListener('keydown', echap);
    };
  }, []);
  return (
    <div ref={racine} className="relative hidden md:block" onMouseEnter={() => setOuvert(true)} onMouseLeave={() => setOuvert(false)}>
      <button type="button" aria-expanded={ouvert} aria-haspopup="true" onClick={() => setOuvert((o) => !o)} className="flex items-center gap-1.5 hover:underline">
        Liens
        <span aria-hidden className="text-[10px] opacity-60">▾</span>
      </button>
      {ouvert && (
        <ul className="absolute right-0 top-full z-50 min-w-[260px] rounded-lg border border-border bg-surface p-1 font-medium shadow-lg">
          {LIENS_EXTERNES.map((x) => (
            <li key={x.href}>
              <a href={x.href} target="_blank" rel="noopener noreferrer" className="block rounded-md px-3 py-2 hover:bg-bg">
                {x.libelle} <span aria-hidden className="text-xs opacity-60">↗</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
