'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { heureParis } from '@/lib/carte-meteo/affiche-textes';
import { dessinateurIdee } from '@/lib/carte-meteo/affiche-tableau';
import { programme, type Idee, type Publie, type ZoneIdee } from '@/lib/carte-meteo/idees-posts';
import type { ReponseIdees } from '@/lib/carte-meteo/idees-posts-serveur';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { jourEnClair } from '@/lib/carte-meteo/studio-presse';
import AfficheFiche, { champFiche } from './AfficheFiche';
import { lire } from './ChoixStation';
import Vigilance66 from './Vigilance66';

const ZONES: { id: ZoneIdee; nom: string; court: string; couleur: string }[] = [
  { id: '66', nom: '🟥🟨 Pyrénées-Orientales', court: '66', couleur: '#C8102E' },
  { id: 'france', nom: '🇫🇷 France', court: 'France', couleur: '#1d4ed8' },
  { id: 'monde', nom: '🌍 International', court: 'Monde', couleur: '#0f766e' },
];
const LOGO: Record<ZoneIdee, string> = { '66': 'aucun', france: 'aucun', monde: 'aucun' };
const zoneDe = (z: ZoneIdee) => ZONES.find((x) => x.id === z)!;
const CLE = 'mo:posts-publies';
const MOMENTS = { matin: '🌅 Matin', midi: '☀️ Midi', soir: '🌙 Soir' };
const simple = 'inline-block rounded-lg border border-border bg-bg px-3 py-1.5 text-sm font-semibold hover:border-red-600';
const rouge = 'inline-block rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700';

function Copier({ texte, nom, fort }: { texte: string; nom: string; fort?: boolean }) {
  const [etat, setEtat] = useState('');
  return (
    <button
      type="button"
      className={fort ? rouge : simple}
      onClick={() => {
        navigator.clipboard.writeText(texte).then(() => setEtat('Copié ✓'), () => setEtat('Copie impossible')).then(() => setTimeout(() => setEtat(''), 2000));
      }}
    >
      <span aria-live="polite">{etat || nom}</span>
    </button>
  );
}

/** Visuel simple, aux couleurs d'Alertes-Météo : JPG, vidéo MP4 ou GIF. */
function Visuel({ idee, jour }: { idee: Idee; jour: string }) {
  const [logoId, setLogoId] = useState(LOGO[idee.zone]);
  const dessiner = useMemo(() => dessinateurIdee(idee.lignes ?? [], idee.appel ?? '', zoneDe(idee.zone).couleur, idee.zone === '66' ? 'Pyrénées-Orientales' : idee.zone === 'france' ? 'France' : 'Monde'), [idee]);
  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour
      titre={idee.titre}
      sous={idee.sous ?? ''}
      source={idee.format === 'Question' && !idee.lignes ? '' : `Source : ${idee.source}. Le ${jourEnClair(jour)}.`}
      nom={`post ${idee.zone} ${idee.id.split('|')[1]}`}
      logoId={logoId}
      erreur=""
      texte={idee.texte}
      reglages={
        <label className="text-sm font-medium">
          <span className="mb-1 block">Logo</span>
          <select className={champFiche} value={logoId} onChange={(e) => setLogoId(e.target.value)}>
            {LOGOS_PRESETS.map((l) => <option key={l.id} value={l.id}>{l.nom}</option>)}
          </select>
        </label>
      }
    />
  );
}

function Carte({ idee, jour, publie, basculer }: { idee: Idee; jour: string; publie: boolean; basculer: () => void }) {
  const [visuel, setVisuel] = useState(false);
  const z = zoneDe(idee.zone);
  const externe = idee.lien?.href.startsWith('http');
  return (
    <article id={idee.id} className={`scroll-mt-36 rounded-xl border border-border border-l-4 bg-surface p-4 ${publie ? 'opacity-60' : ''}`} style={{ borderLeftColor: idee.format === 'Alerte' ? '#f97316' : z.couleur }}>
      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
        <span className="rounded px-1.5 py-0.5 text-white" style={{ background: z.couleur }}>{z.court}</span>
        <span className="rounded bg-bg px-1.5 py-0.5">{idee.format}</span>
        <span className="rounded bg-bg px-1.5 py-0.5">{idee.format === 'Alerte' ? '⏰ Tout de suite' : MOMENTS[idee.moment]}</span>
        {!!idee.articles && <span className="rounded bg-bg px-1.5 py-0.5" title="Articles récents des sites météo suivis">📰 On en parle : {idee.articles} article{idee.articles > 1 ? 's' : ''}</span>}
        {publie && <span className="rounded bg-green-700 px-1.5 py-0.5 text-white">✓ Publié</span>}
      </div>
      <h3 className="mt-2 text-lg font-bold leading-snug">{idee.titre}</h3>
      <p className="mt-1 text-sm text-muted">💡 {idee.pourquoi}</p>
      <p className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-bg p-3 text-sm">{idee.texte}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Copier fort texte={idee.texte} nom="Copier le texte" />
        <Copier texte={idee.court} nom="Version courte (X)" />
        {idee.texteCa && <Copier texte={idee.texteCa} nom="En catalan" />}
        {idee.id.endsWith('|alerte-66') && <a href="#vigilance-66" className={simple}>🖼️ Affiche d’alerte</a>}
        {idee.lien && (externe ? <a href={idee.lien.href} target="_blank" rel="noopener noreferrer" className={simple}>{idee.lien.nom} ↗</a> : <Link href={idee.lien.href} prefetch={false} target="_blank" className={simple}>🖼️ {idee.lien.nom}</Link>)}
        {(idee.lignes?.length || idee.appel) && idee.format !== 'Alerte' ? <button type="button" aria-expanded={visuel} onClick={() => setVisuel((v) => !v)} className={simple}>{visuel ? 'Fermer le visuel' : '🎨 Visuel rapide'}</button> : null}
        <button type="button" aria-pressed={publie} onClick={basculer} className={simple}>{publie ? 'Pas encore publié' : '✓ C’est publié'}</button>
      </div>
      <p className="mt-2 text-xs text-muted">Source : {idee.source}</p>
      {visuel && <div className="mt-4"><Visuel idee={idee} jour={jour} /></div>}
    </article>
  );
}

/** « Studio réseaux sociaux » : le programme du jour, puis toutes les idées, avec leur texte prêt à copier. */
export default function StudioReseaux() {
  const [recu, setRecu] = useState<ReponseIdees | null>(null);
  const [erreur, setErreur] = useState('');
  const [zone, setZone] = useState<ZoneIdee | null>(null);
  const [publies, setPublies] = useState<Publie[]>([]);
  const [masquer, setMasquer] = useState(false);
  const liste = useRef<HTMLElement>(null);

  useEffect(() => {
    try { const m = JSON.parse(localStorage.getItem(CLE) ?? '[]') as unknown; if (Array.isArray(m)) setPublies(m as Publie[]); } catch {}
  }, []);
  useEffect(() => {
    let actif = true;
    const charger = () => lire<ReponseIdees>('/api/idees-posts/').then((r) => { if (actif) { setRecu(r); setErreur(''); } }, (e: Error) => actif && setErreur(e.message));
    charger();
    const minuterie = setInterval(charger, 600_000);
    return () => { actif = false; clearInterval(minuterie); };
  }, []);
  const basculer = (i: Idee) => setPublies((l) => {
    const suite = l.some((p) => p.id === i.id) ? l.filter((p) => p.id !== i.id) : [{ id: i.id, zone: i.zone, format: i.format, titre: i.titre }, ...l].slice(0, 120);
    try { localStorage.setItem(CLE, JSON.stringify(suite)); } catch {}
    return suite;
  });

  const jour = recu?.jour ?? '';
  const faits = useMemo(() => new Set(publies.map((p) => p.id)), [publies]);
  const prog = useMemo(() => (recu ? programme(recu.idees, publies, recu.jour) : []), [recu, publies]);
  const visibles = recu?.idees.filter((i) => (!zone || i.zone === zone) && !(masquer && faits.has(i.id))) ?? [];
  const anciens = publies.filter((p) => p.id.slice(0, 10) !== jour).slice(0, 10);
  const aller = (i: Idee) => {
    setZone(null);
    setTimeout(() => document.getElementById(i.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  if (!recu) return erreur ? <p role="alert" className="rounded-lg border border-border bg-surface p-4 text-danger">{erreur}</p> : <p className="text-muted">Recherche des idées du jour…</p>;
  return (
    <div className="grid grid-cols-1 gap-8">
      <Vigilance66 v={recu.vigilance} />
      <section aria-label="Programme du jour" className="rounded-xl border-2 border-red-600 bg-surface p-4">
        <h2 className="text-2xl font-bold">🗓️ Le programme du {jourEnClair(jour)}</h2>
        <p className="mt-1 text-sm text-muted">Trois posts suffisent : un pour le 66, un pour la France, un pour le monde. Cliquez pour voir le texte.</p>
        <ol className="mt-3 grid gap-3 lg:grid-cols-3">
          {prog.map(({ zone: z, heure, idee }) => (
            <li key={z}>
              <button type="button" disabled={!idee} onClick={() => idee && aller(idee)} className="flex h-full w-full flex-col gap-1.5 rounded-xl border border-border bg-bg p-3 text-left hover:border-red-600">
                <span className="flex flex-wrap items-center gap-2 text-sm font-extrabold">
                  <span className="rounded px-1.5 py-0.5 text-white" style={{ background: zoneDe(z).couleur }}>{heure}</span>{zoneDe(z).nom}
                </span>
                <span className="font-bold leading-snug">{idee?.titre ?? 'Pas d’idée pour le moment.'}</span>
                {idee && <span className="text-sm text-muted">{idee.format}</span>}
              </button>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-muted">Après la publication, cliquez sur « C’est publié » : l’idée suivante prend la place, et le même format revient moins souvent les deux jours d’après.</p>
      </section>

      <section ref={liste} aria-label="Toutes les idées">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-2xl font-bold">Toutes les idées</h2>
          {[null, ...ZONES].map((x) => {
            const actif = zone === (x?.id ?? null);
            const n = recu.idees.filter((i) => !x || i.zone === x.id).length;
            return (
              <button key={x?.id ?? 'toutes'} type="button" aria-pressed={actif} onClick={() => setZone(x?.id ?? null)} className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${actif ? 'border-red-600 bg-red-600 text-white' : 'border-border bg-surface hover:border-red-600'}`}>
                {x?.nom ?? 'Toutes'} <span className="text-xs opacity-80">{n}</span>
              </button>
            );
          })}
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={masquer} onChange={(e) => setMasquer(e.target.checked)} />Masquer ce qui est publié</label>
        </div>
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
          {visibles.map((i) => <Carte key={i.id} idee={i} jour={jour} publie={faits.has(i.id)} basculer={() => basculer(i)} />)}
        </div>
      </section>

      {anciens.length > 0 && (
        <section aria-label="Derniers posts publiés">
          <h2 className="mb-2 text-xl font-bold">Vos derniers posts</h2>
          <ul className="grid gap-1 text-sm">{anciens.map((p) => <li key={p.id}><b>{jourEnClair(p.id.slice(0, 10))}</b>, {zoneDe(p.zone).court}, {p.format} : {p.titre}</li>)}</ul>
        </section>
      )}

      <section aria-label="Conseils" className="max-w-3xl text-sm text-muted">
        <h2 className="mb-1 text-lg font-bold text-text">Ce qui marche</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Le nom de la commune d’abord, le chiffre ensuite : c’est la commune qui fait partager.</li>
          <li>Une seule question par post, et une réponse aux premiers commentaires.</li>
          <li>Les alertes seulement à partir de l’orange, sans humour. Pas de duel ni de jeu ce jour-là dans le 66.</li>
          <li>Un record ou une valeur du jour reste « provisoire » tant que Météo-France ne l’a pas contrôlé.</li>
        </ul>
        <p className="mt-3">
          Idées calculées à {heureParis(recu.maj)} avec les relevés de Météo-France, la vigilance officielle et les aérodromes du monde.
          {recu.veille && ` Veille : ${recu.veille.articles} articles récents sur ${recu.veille.sites} sites.`}
          {recu.absentes.length > 0 && ` Momentanément absents : ${recu.absentes.join(', ')}.`}
        </p>
      </section>
    </div>
  );
}
