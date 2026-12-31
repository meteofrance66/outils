import type { Metadata } from 'next';
import Link from 'next/link';
import { decider } from '@/app/acces/actions';
import { messageMotDePasse, messageOuverture } from '@/lib/acces';
import { lienMotDePasse, listerComptes, type Compte, type EtatCompte, type Trace } from '@/lib/comptes';
import { lireConnexionsCommunes } from '@/lib/connexions-communes';
import { alertesParMail } from '@/lib/mail';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Comptes', robots: { index: false, follow: false } };

const GROUPES: { etat: EtatCompte; titre: string; vide: string }[] = [
  { etat: 'attente', titre: 'À valider', vide: 'Aucun compte en attente.' },
  { etat: 'accepte', titre: 'Comptes ouverts', vide: 'Aucun compte ouvert.' },
  { etat: 'refuse', titre: 'Accès refusés', vide: 'Aucun.' },
];
/** « Chrome · Windows » d'après le user-agent (le texte complet s'affiche au survol). */
function navigateurCourt(ua: string): string {
  if (!ua) return 'navigateur inconnu';
  const nav =
    /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\/|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /bot|crawl|spider|curl|python|wget/i.test(ua) ? 'robot' : 'autre navigateur';
  const sys =
    /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : null;
  return sys ? `${nav} · ${sys}` : nav;
}
/** Adresse IP, avec un lien pour voir le pays, la ville approximative et le fournisseur. */
function Ip({ ip }: { ip: string }) {
  if (!ip || ip === 'inconnue') return <>IP inconnue</>;
  return (
    <>
      IP{' '}
      <a href={`https://ipinfo.io/${encodeURIComponent(ip)}`} target="_blank" rel="noreferrer noopener" className="font-mono underline" title="Pays, ville approximative et fournisseur d’accès">
        {ip}
      </a>
    </>
  );
}
function LigneTrace({ t, extra }: { t: Trace; extra?: string }) {
  return (
    <li>
      {quand(t.quand)}
      {extra && <> · {extra}</>} · <Ip ip={t.ip} /> · <span title={t.ua}>{navigateurCourt(t.ua)}</span>
    </li>
  );
}
const quand = (d: string) => new Date(d).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'medium', timeStyle: 'short' });

export default async function AdminComptes({ searchParams }: { searchParams: Promise<{ fait?: string; pour?: string; prevenu?: string; lien?: string; erreur?: string }> }) {
  const { fait, pour, prevenu, lien, erreur } = await searchParams;
  const comptes = await listerComptes();
  const communes = await lireConnexionsCommunes();
  const concerne = comptes.find((c) => c.id === pour);
  const oublie = comptes.find((c) => c.id === lien && c.etat === 'accepte');
  const url = oublie ? await lienMotDePasse(oublie) : null;
  return (
    <>
      <p className="text-sm">
        <Link href="/admin/" className="underline">
          ← Administration
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-extrabold">Comptes</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Une personne inscrite n’entre sur le site qu’une fois acceptée. Retirer l’accès la déconnecte aussitôt. Le mot de passe commun reste valable à côté.
      </p>
      {!alertesParMail() && (
        <p role="alert" className="card mt-4 border-danger p-4">
          Les alertes par mail ne sont pas réglées sur le serveur : pense à ouvrir cette page pour voir les nouvelles inscriptions.
        </p>
      )}
      {erreur && (
        <p role="alert" className="card mt-4 border-danger p-4">
          Ce compte n’existe plus, ou l’action n’est pas autorisée.
        </p>
      )}
      {fait && (
        <p role="status" className="card mt-4 p-4 font-semibold">
          {fait === 'supprime' ? 'Compte supprimé.' : fait === 'refuse' ? `Accès refusé à ${concerne?.nom ?? 'cette personne'}.` : `Compte ouvert pour ${concerne?.nom ?? 'cette personne'}.`}{' '}
          {fait === 'accepte' &&
            (prevenu ? (
              'Un mail vient de lui être envoyé.'
            ) : concerne ? (
              <a className="underline" href={messageOuverture(concerne.nom, concerne.email)}>
                Préviens la personne par mail (message déjà rédigé)
              </a>
            ) : null)}
        </p>
      )}
      {oublie && url && (
        <div className="card mt-4 p-4">
          <p className="font-semibold">Nouveau mot de passe pour {oublie.nom} : lien à envoyer à {oublie.email} seulement, valable 2 jours.</p>
          <p className="mt-2 break-all text-sm">
            <code>{url}</code>
          </p>
          <a className="btn btn-primary mt-3 inline-block" href={messageMotDePasse(oublie.nom, oublie.email, url)}>
            L’envoyer par mail
          </a>
        </div>
      )}
      {GROUPES.map((g) => {
        const liste = comptes.filter((c) => c.etat === g.etat);
        return (
          <section key={g.etat} className="card mt-6 p-4">
            <h2 className="text-xl font-bold">
              {g.titre} ({liste.length})
            </h2>
            {liste.length === 0 ? (
              <p className="mt-2 text-muted">{g.vide}</p>
            ) : (
              <ul className="mt-3 space-y-4">
                {liste.map((c) => (
                  <Ligne key={c.id} c={c} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
      <section className="card mt-6 p-4">
        <h2 className="text-xl font-bold">Entrées avec le mot de passe commun ({communes.length})</h2>
        <p className="mt-1 text-sm text-muted">Les 50 dernières, la plus récente d’abord, avec l’identifiant saisi.</p>
        {communes.length === 0 ? (
          <p className="mt-2 text-muted">Aucune entrée notée pour l’instant.</p>
        ) : (
          <ul className="mt-3 space-y-1 text-sm">
            {communes.map((t, i) => (
              <LigneTrace key={i} t={t} extra={t.identifiant ? `« ${t.identifiant} »` : '(aucun identifiant)'} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Ligne({ c }: { c: Compte }) {
  const petit = 'rounded-lg border border-border px-3 py-1.5 text-sm font-semibold hover:bg-bg';
  return (
    <li className="border-t border-border pt-4 first:border-0 first:pt-0">
      <p className="font-semibold">
        {c.nom} — <a href={`mailto:${c.email}`} className="underline">{c.email}</a>
      </p>
      <p className="text-sm text-muted">
        Inscription : {quand(c.cree)}
        {c.inscription && (
          <>
            {' '}
            (<Ip ip={c.inscription.ip} /> · <span title={c.inscription.ua}>{navigateurCourt(c.inscription.ua)}</span>)
          </>
        )}
      </p>
      <p className="text-sm text-muted">
        {c.vu ? <>Dernière connexion : {quand(c.vu)}</> : 'Jamais connecté'}
        {c.traces?.[0] && (
          <>
            {' '}
            (<Ip ip={c.traces[0].ip} /> · <span title={c.traces[0].ua}>{navigateurCourt(c.traces[0].ua)}</span>)
          </>
        )}
        {c.connexions != null && <> · {c.connexions} connexion{c.connexions > 1 ? 's' : ''}</>}
        {c.traces && new Set(c.traces.map((t) => t.ip)).size > 1 && <> · {new Set(c.traces.map((t) => t.ip)).size} adresses IP différentes</>}
      </p>
      {c.echecs?.[0] && (
        <p className="text-sm text-danger">
          {c.echecs.length} essai{c.echecs.length > 1 ? 's' : ''} avec un mauvais mot de passe, le dernier le {quand(c.echecs[0].quand)} (<Ip ip={c.echecs[0].ip} />)
        </p>
      )}
      {c.message && <p className="mt-1 text-sm">{c.message}</p>}
      {((c.traces?.length ?? 0) > 1 || (c.echecs?.length ?? 0) > 0) && (
        <details className="mt-1 text-sm">
          <summary className="cursor-pointer text-muted">Historique</summary>
          {c.traces && c.traces.length > 0 && (
            <>
              <p className="mt-2 font-semibold">Dernières connexions</p>
              <ul className="mt-1 space-y-0.5">
                {c.traces.map((t, i) => (
                  <LigneTrace key={i} t={t} />
                ))}
              </ul>
            </>
          )}
          {c.echecs && c.echecs.length > 0 && (
            <>
              <p className="mt-2 font-semibold">Mauvais mots de passe</p>
              <ul className="mt-1 space-y-0.5">
                {c.echecs.map((t, i) => (
                  <LigneTrace key={i} t={t} />
                ))}
              </ul>
            </>
          )}
        </details>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {c.etat !== 'accepte' && <Decision id={c.id} decision="accepte" libelle="Accepter" style="btn btn-primary" />}
        {c.etat !== 'refuse' && <Decision id={c.id} decision="refuse" libelle={c.etat === 'accepte' ? 'Retirer l’accès' : 'Refuser'} style={petit} />}
        {c.etat === 'accepte' && (
          <Link href={`/admin/comptes/?lien=${c.id}`} prefetch={false} className={petit}>
            Mot de passe oublié
          </Link>
        )}
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">Supprimer…</summary>
          <div className="mt-2">
            <Decision id={c.id} decision="supprimer" libelle="Supprimer définitivement ce compte" style={`${petit} text-danger`} />
          </div>
        </details>
      </div>
    </li>
  );
}

/** Un formulaire par bouton : la valeur d'un bouton n'est pas toujours transmise à une action serveur. */
function Decision({ id, decision, libelle, style }: { id: string; decision: string; libelle: string; style: string }) {
  return (
    <form action={decider}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="decision" value={decision} />
      <button type="submit" className={style}>
        {libelle}
      </button>
    </form>
  );
}
