import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Icone from '@/components/studio/Icone';
import { FAMILLES, TOUTES_ENTREES, familleDe, sortieDe, type Entree, type FamilleId } from '@/lib/studio/catalogue';

/** Pastille de ce que l'outil exporte : image seule, ou image et vidéo. */
function Sortie({ e }: { e: Entree }) {
  const s = sortieDe(e);
  if (!s) return null;
  return s === 'video' ? (
    <span className="ml-auto shrink-0 whitespace-nowrap rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">🎬 Photo + vidéo</span>
  ) : (
    <span className="ml-auto shrink-0 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">📷 Photo</span>
  );
}

type Props = { params: Promise<{ famille: string }> };

export const generateStaticParams = () => FAMILLES.map((f) => ({ famille: f.id }));
const trouver = (id: string) => FAMILLES.find((f) => f.id === id);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const f = trouver((await params).famille);
  return f ? { title: `${f.titre} : tous les outils`, description: f.description, alternates: { canonical: `/outils/famille/${f.id}/` } } : {};
}

/** Tous les outils d'une famille du menu, y compris ceux qu'on ne trouve pas dans le menu latéral, rangés par rubrique. */
export default async function PageFamille({ params }: Props) {
  const f = trouver((await params).famille);
  if (!f) notFound();
  const entrees = TOUTES_ENTREES.filter((e) => e.famille === (f.id as FamilleId));
  const rubriques = [...new Set(entrees.map((e) => e.rubrique ?? ''))];
  return (
    <>
      <p className="flex items-center gap-2 text-sm font-semibold" style={{ color: familleDe(f.id).couleur }}>
        <Icone nom={f.icone} /> Famille d’outils
      </p>
      <h1 className="mt-1 text-3xl font-extrabold">{f.titre}</h1>
      <p className="mt-2 max-w-2xl text-muted">{f.description}</p>
      {rubriques.map((r) => (
        <section key={r} className="mt-8" aria-label={r || f.titre}>
          {r && <h2 className="mb-3 text-lg font-bold">{r}</h2>}
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {entrees
              .filter((e) => (e.rubrique ?? '') === r)
              .map((e) => {
                const classe = 'flex h-full items-center gap-3 rounded-xl border border-border border-l-4 bg-surface px-4 py-3 font-semibold leading-snug transition-shadow hover:shadow-md';
                return (
                  <li key={e.href}>
                    {e.externe ? (
                      <a href={e.href} target="_blank" rel="noopener noreferrer" className={classe} style={{ borderLeftColor: f.couleur }}>
                        {e.libelle} <span aria-hidden className="ml-auto text-xs opacity-60">↗</span>
                      </a>
                    ) : (
                      <Link href={e.href} prefetch={false} className={classe} style={{ borderLeftColor: f.couleur }}>
                        {e.logo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={e.logo} alt="" className="h-5 w-5 shrink-0 object-contain" />
                        ) : null}
                        {e.libelle}
                        <Sortie e={e} />
                      </Link>
                    )}
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </>
  );
}
