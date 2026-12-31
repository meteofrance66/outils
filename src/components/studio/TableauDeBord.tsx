'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useZone } from '@/components/carte-meteo/ChoixZone';
import Icone from '@/components/studio/Icone';
import { ApercuModeles } from '@/components/studio/MesModeles';
import { useMemoire } from '@/components/studio/memoire';
import { Chargement, Copier, MessageErreur } from '@/components/ui/Etats';
import { bloc, bouton } from '@/components/ui/styles';
import { heureParis } from '@/lib/carte-meteo/affiche-textes';
import { salut, texteAccueil, troisSujets } from '@/lib/carte-meteo/accueil-presse';
import { anniversairesRetro } from '@/lib/carte-meteo/retro';
import { sujetsAnniversaires } from '@/lib/carte-meteo/sujets-anniversaires';
import { sujetSoleil } from '@/lib/carte-meteo/soleil-week-end';
import { chiffresDuJour, histoireDuJour, mareesDeZone, jourEnClair, sujetsAVenir, sujetsPresse, type Chiffre, type DonneesPresse, type IdCarte, type Sujet } from '@/lib/carte-meteo/studio-presse';
import { sujetsTableaux } from '@/lib/carte-meteo/sujets-tableaux';
import { sujetVerglas } from '@/lib/carte-meteo/verglas';
import { codesDeLaZone, dansLaZone, nomDeLaZone } from '@/lib/carte-meteo/zone-de-travail';
import { CATALOGUE, FAMILLES, PAR_ADRESSE, TABLEAUX_JOURS, familleDe } from '@/lib/studio/catalogue';
import { ideesCreations, type VeilleThemes } from '@/lib/studio/idees-creations';

/**
 * Tableau de bord du Studio (/outils/) : les sujets du jour du territoire choisi, les chiffres, ce qui arrive, ce jour dans l'histoire,
 * puis les outils récents et les familles. Une seule source de données (celle du Studio Presse) ; chaque bloc disparaît si elle manque.
 * Le Studio Presse complet garde tous les autres sujets (neige, routes, mer, énergie…), plus lourds à charger.
 */

const STUDIO = '/outils/studio-presse/';
const versCarte = (c: IdCarte, episode?: string) => `${STUDIO}?carte=${c}${episode ? `&episode=${encodeURIComponent(episode)}` : ''}`;
const boutonPlein = bouton.principal;
const boutonSimple = bouton.secondaire;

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

const episodeDe = (s: Sujet) => (s.id.startsWith('anniv-') ? s.id.slice(6) : undefined);

function SujetUne({ s, rang }: { s: Sujet; rang: number }) {
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border border-l-4 bg-bg p-4" style={{ borderLeftColor: s.couleur }}>
      <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide">
        <span className="grid h-6 w-6 place-items-center rounded-full text-white" style={{ background: s.couleur }}>{rang}</span>
        {s.rubrique}
      </p>
      <h3 className="text-lg font-bold leading-snug">{s.titre}</h3>
      <p className="flex-1 text-sm text-muted">{s.texte}</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {s.carte && <Link href={versCarte(s.carte, episodeDe(s))} className={boutonPlein}>Créer la carte</Link>}
        <Copier texte={`${s.titre}\n${s.texte}`} />
        {s.lien && <Link href={s.lien.href} className={boutonSimple}>{s.lien.nom}</Link>}
      </div>
    </li>
  );
}

function SujetLigne({ s }: { s: Sujet }) {
  return (
    <li className="flex items-start gap-3 border-t border-border py-2.5 first:border-t-0 first:pt-0">
      <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.couleur }} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">{s.rubrique}</p>
        <p className="font-semibold leading-snug">{s.titre}</p>
      </div>
      {s.carte ? (
        <Link href={versCarte(s.carte, episodeDe(s))} className="shrink-0 text-sm font-semibold text-brand hover:underline">Carte</Link>
      ) : s.lien ? (
        <Link href={s.lien.href} className="shrink-0 text-sm font-semibold text-brand hover:underline">Voir</Link>
      ) : null}
    </li>
  );
}

function Chiffres({ liste }: { liste: Chiffre[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      {liste.map((c) => {
        const contenu = (
          <>
            <span className="block text-xs font-semibold text-muted"><span aria-hidden="true">{c.icone}</span> {c.nom}</span>
            <span className="mt-1 block whitespace-nowrap text-2xl font-extrabold tabular-nums">{c.valeur}</span>
            <span className="block text-xs text-muted">{c.detail}</span>
          </>
        );
        return (
          <li key={c.id}>
            {c.carte ? (
              <Link href={versCarte(c.carte)} title="Créer la carte" className="block h-full rounded-xl border border-border bg-bg p-3 hover:border-brand">{contenu}</Link>
            ) : (
              <div className="h-full rounded-xl border border-border bg-bg p-3">{contenu}</div>
            )}
          </li>
        );
      })}
    </ul>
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

/** Nom d'une carte du Studio, tel que dans le catalogue. */
const nomCarte = (c: IdCarte) => PAR_ADRESSE.get(versCarte(c))?.libelle.replace(/^\P{L}+/u, '') ?? TABLEAUX_JOURS.find((t) => t.studio === c)?.court ?? c;

/** Idées de créations : les thèmes dont parlent les autres sites météo (veille, nombres d'articles seulement) et les cartes qui y répondent. */
function IdeesCreations({ sujets }: { sujets: Sujet[] }) {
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
  const idees = useMemo(() => ideesCreations(veille ?? null, sujets).slice(0, 5), [veille, sujets]);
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
                <Link key={c} href={versCarte(c)} className="text-sm font-semibold text-brand hover:underline">
                  {nomCarte(c)}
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

export default function TableauDeBord() {
  const zone = useZone('tableau-de-bord-zone');
  const { niveau, region, departement } = zone;
  const nomZone = nomDeLaZone(niveau, region, departement);
  const lieu = dansLaZone(niveau, nomZone);
  const selection = useMemo(() => new Set(codesDeLaZone(zone.zone)), [zone.zone]);
  const { favoris, recents } = useMemoire();

  const [donnees, setDonnees] = useState<DonneesPresse | null>(null);
  const [erreur, setErreur] = useState('');
  const [essai, setEssai] = useState(0);
  const [maintenant, setMaintenant] = useState(0);

  useEffect(() => {
    let actif = true;
    let reprise: ReturnType<typeof setTimeout> | undefined;
    // Même source que le Studio Presse, avec les mêmes reprises : deux essais de plus avant d'afficher l'erreur.
    const lire = (echecs = 0): Promise<void> =>
      fetch('/api/studio-presse/')
        .then(async (r) => {
          const j = (await r.json().catch(() => null)) as (DonneesPresse & { erreur?: string }) | null;
          if (!r.ok || !j?.stations) throw new Error(j?.erreur ?? 'Données momentanément indisponibles.');
          if (actif) {
            setDonnees(j);
            setErreur('');
          }
        })
        .catch((e: Error) => {
          if (!actif) return;
          if (echecs < 2) reprise = setTimeout(() => void lire(echecs + 1), echecs ? 12_000 : 4_000);
          else setErreur(e.message);
        });
    void lire();
    const id = setInterval(() => !document.hidden && lire(), 10 * 60_000);
    return () => {
      actif = false;
      clearTimeout(reprise);
      clearInterval(id);
    };
  }, [essai]);

  useEffect(() => {
    setMaintenant(Date.now());
    const id = setInterval(() => setMaintenant(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const vue = useMemo(() => {
    if (!donnees) return null;
    const avecDep = niveau !== 'departement';
    const dans = (dep: string) => niveau === 'france' || selection.has(dep);
    const stations = donnees.stations.filter((s) => dans(s.dep));
    const filtrer = (j: DonneesPresse['records']) => j.map((x) => ({ ...x, records: x.records.filter((r) => dans(r.dep)) }));
    const records = filtrer(donnees.records);
    const sujets = [
      ...sujetsPresse(donnees, stations, records, lieu, avecDep),
      ...sujetsAnniversaires(donnees.jour),
      ...(donnees.verglas ? sujetVerglas(donnees.verglas, donnees.verglas.points.filter((p) => dans(p.dep)), lieu, avecDep, niveau === 'france' ? 1000 : 5000) : []),
      ...(donnees.soleil ? sujetSoleil(donnees.soleil, donnees.soleil.points.filter((p) => dans(p.dep)), lieu, avecDep, donnees.jour) : []),
      ...sujetsTableaux(donnees.jour, lieu),
    ].sort((a, b) => b.note - a.note);
    const une = troisSujets(sujets);
    return {
      une,
      autres: sujets.filter((s) => !une.includes(s)).slice(0, 6),
      chiffres: chiffresDuJour({ ...donnees, records }, stations, avecDep),
      aVenir: sujetsAVenir(filtrer(donnees.menaces), mareesDeZone(donnees.marees, dans), avecDep).sort((a, b) => b.note - a.note).slice(0, 5),
      histoire: histoireDuJour(stations, avecDep),
      anniversaires: anniversairesRetro(donnees.jour).slice(0, 4),
    };
  }, [donnees, selection, niveau, lieu]);

  const heure = maintenant ? Number(new Date(maintenant).toLocaleString('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' })) : 12;
  const jour = donnees?.jour ?? (maintenant ? new Date(maintenant).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }) : null);
  const accesRapides = CATALOGUE.filter((e) => e.rubrique === 'Accès rapides');
  const reprendre = recents.filter((r) => r.href !== '/outils/').slice(0, 6);

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{salut(heure)}, voici vos sujets météo du jour</h1>
          <p className="mt-1 text-sm font-semibold text-muted">
            {jour ? jourEnClair(jour).replace(/^./, (c) => c.toUpperCase()) : '\u00a0'} · {nomZone}
            {donnees && <> · relevés de {heureParis(donnees.jusqua)}</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setEssai((n) => n + 1)} className={boutonSimple}>Actualiser</button>
          <Link href={STUDIO} className={boutonPlein}>Ouvrir le Studio Presse</Link>
        </div>
      </header>

      {erreur && (
        <MessageErreur reessayer={() => setEssai((n) => n + 1)}>
          Les sujets du jour ne sont pas disponibles pour l’instant ({erreur}). Les outils restent accessibles ci-dessous.
        </MessageErreur>
      )}

      {!erreur && (
        <Bloc
          titre={`À la une : ${nomZone}`}
          action={vue && vue.une.length > 0 && jour && <Copier nom={vue.une.length > 1 ? `Copier les ${vue.une.length} sujets` : 'Copier le sujet'} texte={texteAccueil(jourEnClair(jour), lieu.replace(/^sur (?=l)/, 'dans '), vue.une)} />}
          className="border-2 border-brand"
        >
          {!vue ? <Chargement libelle="Recherche des sujets du jour" /> : vue.une.length === 0 ? (
            <p className="text-muted">Temps calme : aucun sujet marquant dans cette zone pour l’instant.</p>
          ) : (
            <ol className="grid gap-3 lg:grid-cols-3">{vue.une.map((s, i) => <SujetUne key={s.id} s={s} rang={i + 1} />)}</ol>
          )}
          <p className="mt-3 text-xs text-muted">Le territoire se change en haut de page ; il vaut pour tous les outils.</p>
        </Bloc>
      )}

      {vue && vue.chiffres.aujourdhui.length > 0 && (
        <Bloc titre="Les chiffres du jour" action={<span className="text-xs font-semibold text-muted">aujourd’hui, provisoire</span>}>
          <Chiffres liste={vue.chiffres.aujourdhui} />
          {vue.chiffres.hier.length > 0 && donnees && (
            <>
              <h3 className="mb-2 mt-4 text-sm font-bold">Dernière journée complète : {jourEnClair(donnees.hier)}</h3>
              <Chiffres liste={vue.chiffres.hier} />
            </>
          )}
        </Bloc>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {vue && vue.autres.length > 0 && (
          <Bloc titre="Autres sujets du jour" action={<Link href={STUDIO} className="text-sm font-semibold text-brand hover:underline">Tous les sujets</Link>}>
            <ul>{vue.autres.map((s) => <SujetLigne key={s.id} s={s} />)}</ul>
          </Bloc>
        )}
        <Bloc titre="Idées de créations : ce dont parlent les autres">
          <IdeesCreations sujets={vue ? [...vue.une, ...vue.autres] : []} />
        </Bloc>
        {vue && vue.aVenir.length > 0 && (
          <Bloc titre="À surveiller">
            <ul>{vue.aVenir.map((s) => <SujetLigne key={s.id} s={s} />)}</ul>
          </Bloc>
        )}
        {vue && (vue.histoire || vue.anniversaires.length > 0) && (
          <Bloc titre="Ce jour dans l’histoire">
            {vue.histoire && (
              <ul className="grid gap-1.5 text-sm">
                <li><span aria-hidden="true">🔥</span> Record de chaleur du jour : {vue.histoire.haut}</li>
                <li><span aria-hidden="true">❄️</span> Record de froid du jour : {vue.histoire.bas}</li>
              </ul>
            )}
            {vue.anniversaires.length > 0 && (
              <ul className={vue.histoire ? 'mt-3 border-t border-border pt-3' : ''}>
                {vue.anniversaires.map(({ e, ans, dans, enCours }) => (
                  <li key={e.id} className="flex items-baseline gap-3 py-1">
                    <span className="w-24 shrink-0 text-xs font-bold uppercase text-muted">
                      {dans === 0 ? 'Aujourd’hui' : enCours ? 'En cours' : dans === 1 ? 'Demain' : `Dans ${dans} jours`}
                    </span>
                    <Link href={versCarte('retro', e.id)} className="font-semibold hover:text-brand hover:underline">Il y a {ans} ans : {e.nom}</Link>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={versCarte('record-maxi-jour')} className={boutonSimple}>Carte des maxi records</Link>
              <Link href={versCarte('record-mini-jour')} className={boutonSimple}>Carte des mini records</Link>
            </div>
          </Bloc>
        )}
        <Bloc titre="Reprendre">
          {reprendre.length === 0 && favoris.length === 0 ? (
            <p className="text-sm text-muted">Les outils que vous ouvrez apparaîtront ici, avec vos favoris (étoile dans le menu).</p>
          ) : (
            <ul className="grid gap-1">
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
