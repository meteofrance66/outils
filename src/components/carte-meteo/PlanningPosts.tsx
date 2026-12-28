'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { cleDuPost, joursDuPlanning, MOIS_PLANNING, type PostPrevu, type VuePlanning } from '@/lib/carte-meteo/planning-posts';
import { jourEnClair } from '@/lib/carte-meteo/studio-presse';
import Copier, { simple } from './Copier';

const CLE = 'mo:planning-publies';
const PAGES = [
  { id: '66', nom: 'Météo Pays Catalan', couleur: '#C8102E', rendezVous: '6h00 dicton, 21h00 bulletin du lendemain' },
  { id: 'france', nom: 'Franck Alertes-météo', couleur: '#1d4ed8', rendezVous: '8h30 dicton ou bonjour illustré' },
] as const;
const nomDuMois = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const capitale = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const aujourdhuiParis = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

function Post({ p, fait, basculer }: { p: PostPrevu; fait: boolean; basculer: () => void }) {
  const page = PAGES.find((x) => x.id === p.page)!;
  const image = p.lien?.endsWith('.png');
  return (
    <article className={`rounded-xl border border-l-4 border-border bg-bg p-3 ${fait ? 'opacity-60' : ''}`} style={{ borderLeftColor: page.couleur }}>
      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
        <span className="rounded px-1.5 py-0.5 text-white" style={{ background: page.couleur }}>{p.heure}</span>
        <span>{page.nom}</span>
        <span className="rounded bg-surface px-1.5 py-0.5">{p.genre}</span>
        {fait && <span className="rounded bg-green-700 px-1.5 py-0.5 text-white">✓ Publié</span>}
      </div>
      <h4 className="mt-1.5 font-bold leading-snug">{p.titre}</h4>
      <p className="mt-0.5 text-sm text-muted">Image : {p.outil}</p>
      {p.note && <p className="mt-2 rounded-lg border border-amber-500 px-2 py-1 text-sm">{p.note}</p>}
      {p.texte && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-semibold">Lire le texte</summary>
          <p className="mt-2 whitespace-pre-wrap rounded-lg border border-border bg-surface p-3">{p.texte}</p>
        </details>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {p.texte && <Copier fort texte={p.texte} nom="Copier le texte" />}
        {p.lien && (image ? <a href={p.lien} download className={simple}>🖼️ Télécharger l’image</a> : <Link href={p.lien} prefetch={false} target="_blank" className={simple}>🖼️ Ouvrir l’outil</Link>)}
        <button type="button" aria-pressed={fait} onClick={basculer} className={simple}>{fait ? 'Pas encore publié' : '✓ C’est publié'}</button>
      </div>
    </article>
  );
}

/** Le planning des deux pages Facebook : ce qui est prévu, jour par jour, avec les textes déjà écrits. */
export default function PlanningPosts({ alerte }: { alerte?: boolean }) {
  // Lue après l'affichage : la page est fabriquée à l'avance, un autre jour.
  const [jour, setJour] = useState('');
  const [vue, setVue] = useState<VuePlanning>('semaine');
  const [page, setPage] = useState<PostPrevu['page'] | null>(null);
  const [faits, setFaits] = useState<string[]>([]);
  useEffect(() => {
    setJour(aujourdhuiParis());
    const minuterie = setInterval(() => setJour(aujourdhuiParis()), 600_000);
    try { const m = JSON.parse(localStorage.getItem(CLE) ?? '[]') as unknown; if (Array.isArray(m)) setFaits(m as string[]); } catch {}
    return () => clearInterval(minuterie);
  }, []);
  const basculer = (cle: string) => setFaits((l) => {
    const suite = l.includes(cle) ? l.filter((x) => x !== cle) : [...l, cle];
    try { localStorage.setItem(CLE, JSON.stringify(suite)); } catch {}
    return suite;
  });
  const jours = useMemo(() => (jour ? joursDuPlanning(vue, jour).map((j) => ({ ...j, posts: j.posts.filter((p) => !page || p.page === page) })).filter((j) => j.posts.length) : []), [vue, jour, page]);
  const bouton = (actif: boolean) => `rounded-full border px-3 py-1.5 text-sm font-semibold ${actif ? 'border-red-600 bg-red-600 text-white' : 'border-border bg-bg hover:border-red-600'}`;

  return (
    <section id="planning" aria-label="Planning Facebook" className="scroll-mt-36 rounded-xl border border-border bg-surface p-4">
      <h2 className="text-2xl font-bold">📅 Le planning Facebook</h2>
      <p className="mt-1 text-sm text-muted">Les posts prévus à l’avance pour vos deux pages. {PAGES.map((p) => `${p.nom}, chaque jour : ${p.rendezVous}.`).join(' ')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {([['semaine', '7 prochains jours'], ...MOIS_PLANNING.map((m) => [m, capitale(nomDuMois(m))]), ['quiz', '🎯 Les quiz du mois'], ['reserve', 'En réserve']] as [VuePlanning, string][]).map(([id, nom]) => (
          <button key={id} type="button" aria-pressed={vue === id} onClick={() => setVue(id)} className={bouton(vue === id)}>{nom}</button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {[null, ...PAGES].map((x) => (
          <button key={x?.id ?? 'deux'} type="button" aria-pressed={page === (x?.id ?? null)} onClick={() => setPage(x?.id ?? null)} className={bouton(page === (x?.id ?? null))}>{x?.nom ?? 'Les deux pages'}</button>
        ))}
      </div>
      {alerte && <p role="status" className="mt-3 rounded-lg border-2 border-orange-500 p-3 text-sm font-semibold">Vigilance orange ou rouge dans le 66 : publiez l’affiche d’alerte, et laissez de côté les duels, les jeux et l’humour.</p>}
      {vue === 'reserve' && <p className="mt-3 text-sm">Des souvenirs de rechange, à sortir le jour de l’anniversaire si un post prévu tombe à l’eau.</p>}
      {vue === 'quiz' && <p className="mt-3 text-sm">Un quiz à la fin de chaque mois : les questions à 10h00, les réponses à 19h00. Elles sont tirées des relevés du mois. Fin décembre, c’est le grand quiz de l’année.</p>}
      {vue === '2027-02' && <p className="mt-3 text-sm">Pour février, seuls les souvenirs du 66 et le quiz sont prêts.</p>}
      {jours.map((j) => (
        <div key={j.date} className="mt-4">
          <h3 className="mb-2 font-extrabold">{capitale(jourEnClair(j.date))}{j.date === jour ? ', aujourd’hui' : ''}</h3>
          <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-2">
            {j.posts.map((p) => { const cle = cleDuPost(p); return <Post key={cle} p={p} fait={faits.includes(cle)} basculer={() => basculer(cle)} />; })}
          </div>
        </div>
      ))}
      {jour && !jours.length && <p className="mt-4 text-muted">Rien de prévu sur cette période.</p>}
    </section>
  );
}
