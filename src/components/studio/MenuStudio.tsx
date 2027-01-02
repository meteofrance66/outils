'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CATALOGUE, FAMILLES, PAR_ADRESSE, SITES, type Entree, type Famille, type FamilleId } from '@/lib/studio/catalogue';
import Icone from './Icone';
import { useMemoire, usePreference } from './memoire';

const ENTREES_PAR_FAMILLE = new Map<FamilleId, Entree[]>(FAMILLES.map((f) => [f.id, [...CATALOGUE, ...SITES].filter((e) => e.famille === f.id)]));
const SECTIONS: { id: Famille['section']; titre?: string }[] = [{ id: 'haut' }, { id: 'donnees', titre: 'Données' }, { id: 'production', titre: 'Production' }, { id: 'bas', titre: 'Autres outils' }];

/**
 * Variante cachée d'une page du menu (« Animation des rafales » : « Animation des relevés » réglée sur les rafales) : c'est la page du
 * menu qui s'allume, sans seconde ligne pour la même page. Une carte cachée du Studio (« /outils/?carte=… ») reste montrée à sa place.
 */
function pageDuMenu(href: string | null): string | null {
  const e = href ? PAR_ADRESSE.get(href) : undefined;
  if (!href || !e || e.menu !== false || !href.includes('?')) return href;
  const base = PAR_ADRESSE.get(href.split('?')[0]);
  return base && base.menu !== false && base.famille === e.famille ? base.href : href;
}

/** Rubriques ouvertes par défaut, avant tout choix de l'utilisateur. */
const OUVERTES_PAR_DEFAUT: FamilleId[] = ['accueil'];

/**
 * Menu des outils par familles (menu latéral des grands écrans et tiroir du téléphone).
 * Replié : une icône par famille, qui mène à la page de la famille.
 */
export default function MenuStudio({ actif: page, replie = false, naviguer }: { actif: string | null; replie?: boolean; naviguer?: () => void }) {
  const actif = pageDuMenu(page);
  const { favoris, recents, basculerFavori } = useMemoire();
  const [ouvertes, setOuvertes] = usePreference<string[]>('mo:menu-familles', OUVERTES_PAR_DEFAUT);
  const familleActive = actif ? PAR_ADRESSE.get(actif)?.famille : undefined;
  // La famille de la page ouverte est dépliée d'office, mais on peut la replier (jusqu'au changement de page).
  const [fermee, setFermee] = useState<{ page: string | null; id: FamilleId } | null>(null);
  const estOuverte = (id: FamilleId) => ouvertes.includes(id) || (id === familleActive && !(fermee?.id === id && fermee.page === actif));
  const basculer = (id: FamilleId) => {
    if (estOuverte(id)) {
      setOuvertes(ouvertes.filter((x) => x !== id));
      if (id === familleActive) setFermee({ page: actif, id });
    } else {
      setOuvertes([...ouvertes, id]);
      if (fermee?.id === id) setFermee(null);
    }
  };

  const ligne = (e: Entree, cle = e.href) => {
    const estActif = actif === e.href;
    const fav = favoris.includes(e.href);
    const classe = `flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-[14px] leading-snug ${
      estActif ? 'bg-brand-soft font-semibold text-brand' : e.rouge ? 'text-brand hover:bg-bg' : 'hover:bg-bg'
    }`;
    const contenu = (
      <>
        {e.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={e.logo} alt="" className="h-4 w-4 shrink-0 object-contain" />
        ) : null}
        {/* Une seule ligne : l'intitulé court du menu, le libellé complet en bulle d'aide. */}
        <span className="min-w-0 truncate" title={e.libelle}>
          {e.court ?? e.libelle}
        </span>
        {e.externe && <span aria-hidden className="text-xs opacity-60">↗</span>}
      </>
    );
    return (
      <li key={cle} className="group/ligne flex items-center">
        {e.externe ? (
          <a href={e.href} target="_blank" rel="noopener noreferrer" className={classe}>
            {contenu}
          </a>
        ) : (
          <Link href={e.href} prefetch={false} aria-current={estActif ? 'page' : undefined} onClick={naviguer} className={classe}>
            {contenu}
          </Link>
        )}
        {!e.externe && (
          <button
            type="button"
            onClick={() => basculerFavori(e.href)}
            aria-pressed={fav}
            aria-label={fav ? `Retirer « ${e.libelle} » des favoris` : `Ajouter « ${e.libelle} » aux favoris`}
            title={fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            className={`shrink-0 rounded p-1 ${fav ? 'text-amber-500' : 'text-muted opacity-0 focus:opacity-100 group-hover/ligne:opacity-60 hover:!opacity-100'}`}
          >
            <Icone nom="etoile" className={`h-4 w-4 ${fav ? 'fill-current' : ''}`} />
          </button>
        )}
      </li>
    );
  };

  const titreSection = (texte: string) => <p className="mx-2 mb-1 mt-4 text-[11px] font-bold uppercase tracking-wider text-muted">{texte}</p>;

  if (replie) {
    return (
      <nav aria-label="Familles d’outils" className="flex flex-col items-center gap-1 py-2">
        {FAMILLES.map((f) => (
          <Link
            key={f.id}
            href={`/outils/famille/${f.id}/`}
            prefetch={false}
            title={f.titre}
            aria-label={f.titre}
            className={`relative grid h-10 w-10 place-items-center rounded-lg ${familleActive === f.id ? 'bg-brand-soft text-brand' : 'text-text hover:bg-bg'}`}
          >
            <Icone nom={f.icone} className="h-5 w-5" />
            <span aria-hidden className="absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full" style={{ background: f.couleur }} />
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <nav aria-label="Outils" className="flex flex-col pb-6">
      {favoris.length > 0 && (
        <>
          {titreSection('Favoris')}
          <ul className="flex flex-col">{favoris.map((h) => ligne(PAR_ADRESSE.get(h)!, `fav:${h}`))}</ul>
        </>
      )}
      {recents.length > 0 && (
        <details className="group mt-1">
          <summary className="mx-2 mt-3 flex cursor-pointer list-none items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted [&::-webkit-details-marker]:hidden">
            <Icone nom="fleche" className="h-3 w-3 transition-transform group-open:rotate-90" />
            Récemment ouverts
          </summary>
          <ul className="mt-1 flex flex-col">{recents.slice(0, 6).map((r) => ligne(PAR_ADRESSE.get(r.href)!, `rec:${r.href}`))}</ul>
        </details>
      )}
      {SECTIONS.map((s) => (
        <div key={s.id}>
          {s.titre && titreSection(s.titre)}
          {FAMILLES.filter((f) => f.section === s.id).map((f) => {
            const entrees = ENTREES_PAR_FAMILLE.get(f.id)!;
            const auMenu = entrees.filter((e) => e.menu !== false || e.href === actif);
            const caches = entrees.length - auMenu.length;
            const ouverte = estOuverte(f.id);
            const rubriques = [...new Set(auMenu.map((e) => e.rubrique ?? ''))];
            return (
              <div key={f.id} className="mt-0.5">
                <button
                  type="button"
                  onClick={() => basculer(f.id)}
                  aria-expanded={ouverte}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[14.5px] font-semibold ${familleActive === f.id ? 'text-brand' : ''} hover:bg-bg`}
                >
                  <Icone nom={f.icone} />
                  <span className="flex-1">{f.titre}</span>
                  <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: f.couleur }} />
                  <Icone nom="fleche" className={`h-3.5 w-3.5 text-muted transition-transform ${ouverte ? 'rotate-90' : ''}`} />
                </button>
                {ouverte && (
                  <div className="mb-2 ml-[17px] border-l border-border pl-2">
                    {rubriques.map((r) => (
                      <div key={r}>
                        {r && <p className="mt-2 px-2 text-[11.5px] font-semibold text-muted">{r}</p>}
                        <ul className="flex flex-col">{auMenu.filter((e) => (e.rubrique ?? '') === r).map((e) => ligne(e))}</ul>
                      </div>
                    ))}
                    {caches > 0 && (
                      <Link href={`/outils/famille/${f.id}/`} prefetch={false} onClick={naviguer} className="mt-1 flex items-center gap-1 rounded-md px-2 py-1.5 text-[13px] font-semibold text-primary hover:bg-bg">
                        Tout voir : {entrees.length} outils
                        <Icone nom="fleche" className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
