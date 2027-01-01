'use client';

import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import { nomTerritoire, type MemoTerritoire } from '@/components/carte-meteo/ChoixZone';
import { DESTINATIONS_EXPORT } from '@/lib/carte-meteo/formats-export';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { NOM_MAX, resumeModele, type Modele, type Production, type TerritoireModele } from '@/lib/studio/modeles';
import { Chargement, MessageErreur } from '@/components/ui/Etats';
import { bouton, champ } from '@/components/ui/styles';
import { appliquerModele, reglagesActuels, useModeles } from './modeles-client';

const nomDe = (t: TerritoireModele) => nomTerritoire(t as MemoTerritoire);
export const resume = (m: Pick<Modele, 'territoire' | 'logo' | 'destination'>) => resumeModele(m, nomDe);

/** « 31 déc. à 17h42 », ou « aujourd'hui à 17h42 ». */
export function quandEnClair(iso: string): string {
  const d = new Date(iso);
  const heure = `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
  const jour = d.toDateString() === new Date().toDateString() ? 'aujourd’hui' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ');
  return `${jour} à ${heure}`;
}

/** Où sont rangés les modèles, en une phrase. */
function Espace({ espace, nom }: { espace: 'compte' | 'commun' | null; nom: string | null }) {
  if (espace === 'compte') return <p className="text-xs text-muted">Rangés sur le serveur, dans votre compte{nom ? ` (${nom})` : ''} : vous les retrouvez sur tous vos appareils.</p>;
  return <p className="text-xs text-muted">Rangés sur le serveur, partagés par tous ceux qui entrent avec le mot de passe commun.</p>;
}

/** États communs : chargement, pas de session, panne. Rend null quand les modèles sont prêts. */
function EtatServeur({ etat, recharger }: { etat: ReturnType<typeof useModeles>['etat']; recharger: () => void }) {
  if (etat === 'chargement') return <Chargement lignes={2} hauteur="h-10" libelle="Chargement des modèles…" />;
  if (etat === 'refuse')
    return (
      <p className="text-sm text-muted">
        <Link href="/acces/" className={bouton.lien}>
          Connectez-vous
        </Link>{' '}
        pour retrouver vos modèles.
      </p>
    );
  if (etat === 'panne') return <MessageErreur reessayer={recharger}>Les modèles ne répondent pas pour le moment.</MessageErreur>;
  return null;
}

/** Formulaire d'un modèle : nom, et réglages pris dans l'outil (modifiables). */
function FormulaireModele({ modele, fin }: { modele?: Modele; fin: () => void }) {
  const ids = useId();
  const { enregistrer } = useModeles();
  const actuels = reglagesActuels();
  const [nom, setNom] = useState(modele?.nom ?? '');
  const [territoire, setTerritoire] = useState(!!(modele ? modele.territoire : actuels.territoire));
  const [logo, setLogo] = useState(modele?.logo ?? actuels.logo ?? '');
  const [destination, setDestination] = useState<string>(modele?.destination ?? actuels.destination ?? '');
  const [message, setMessage] = useState('');
  const [envoi, setEnvoi] = useState(false);
  // Le territoire enregistré est celui choisi maintenant (barre du haut) ; à la modification, l'ancien tant qu'on ne le remplace pas.
  const [prendreActuel, setPrendreActuel] = useState(!modele?.territoire);
  const t = prendreActuel ? actuels.territoire : modele?.territoire ?? null;
  const valider = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnvoi(true);
    const r = await enregistrer(nom, { territoire: territoire ? t : null, logo: logo || null, destination: (destination || null) as Modele['destination'] }, modele?.id);
    setEnvoi(false);
    if (r.ok) fin();
    else setMessage(r.erreur ?? '');
  };
  return (
    <form onSubmit={valider} className="space-y-2.5 rounded-xl border border-border bg-bg p-3 text-sm">
      <label className="block">
        <span className="mb-1 block font-medium">Nom du modèle</span>
        <input value={nom} onChange={(e) => setNom(e.target.value)} maxLength={NOM_MAX} required placeholder="L’Indépendant, Facebook 66…" className={`${champ} w-full`} autoFocus />
      </label>
      <div>
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={territoire} onChange={(e) => setTerritoire(e.target.checked)} className="mt-0.5" disabled={!t && !actuels.territoire} />
          <span>
            Territoire : <strong>{t ? nomDe(t) : 'aucun choisi'}</strong>
            {modele?.territoire && actuels.territoire && !prendreActuel && nomDe(actuels.territoire) !== nomDe(modele.territoire) && (
              <button type="button" onClick={() => setPrendreActuel(true)} className={`${bouton.lien} ml-2`}>
                Prendre {nomDe(actuels.territoire)}
              </button>
            )}
          </span>
        </label>
        <p className="ml-6 text-xs text-muted">Le territoire se choisit avec le bouton du haut de la page.</p>
      </div>
      <label className="flex flex-wrap items-center gap-2">
        <span id={`${ids}-l`} className="font-medium">
          Logo
        </span>
        <select aria-labelledby={`${ids}-l`} value={logo} onChange={(e) => setLogo(e.target.value)} className={champ}>
          <option value="">Ne pas changer</option>
          {LOGOS_PRESETS.map((l) => (
            <option key={l.id} value={l.id}>
              {l.nom}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-wrap items-center gap-2">
        <span id={`${ids}-d`} className="font-medium">
          Format
        </span>
        <select aria-labelledby={`${ids}-d`} value={destination} onChange={(e) => setDestination(e.target.value)} className={champ}>
          <option value="">Ne pas changer</option>
          {DESTINATIONS_EXPORT.map((d) => (
            <option key={d.id} value={d.id}>
              {d.libelle}
            </option>
          ))}
        </select>
      </label>
      {message && <p className="text-sm font-semibold text-brand">{message}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={envoi || !nom.trim()} className={bouton.principal}>
          {envoi ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <button type="button" onClick={fin} className={bouton.secondaire}>
          Annuler
        </button>
      </div>
    </form>
  );
}

/** Message bref après une action (« Modèle appliqué »), effacé au bout de quelques secondes. */
function useAvis(): [string, (t: string) => void] {
  const [avis, setAvis] = useState('');
  useEffect(() => {
    if (!avis) return;
    const t = setTimeout(() => setAvis(''), 4000);
    return () => clearTimeout(t);
  }, [avis]);
  return [avis, setAvis];
}

/** Bloc court des modèles, pour un panneau d'outil (Studio Presse) : appliquer d'un clic, enregistrer les réglages du moment. */
export function BlocModeles() {
  const { etat, espace, nom, modeles, recharger } = useModeles();
  const [creer, setCreer] = useState(false);
  const [avis, setAvis] = useAvis();
  return (
    <div className="space-y-2">
      <EtatServeur etat={etat} recharger={recharger} />
      {etat === 'pret' && (
        <>
          {modeles.length === 0 && !creer && <p className="text-sm text-muted">Aucun modèle pour l’instant. Réglez territoire, logo et format, puis enregistrez-les sous un nom.</p>}
          <ul className="space-y-1.5">
            {modeles.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => {
                    appliquerModele(m);
                    setAvis(`« ${m.nom} » appliqué`);
                  }}
                  className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-left hover:border-brand"
                >
                  <span className="block text-sm font-semibold">{m.nom}</span>
                  <span className="block text-xs text-muted">{resume(m)}</span>
                </button>
              </li>
            ))}
          </ul>
          <p aria-live="polite" className="min-h-[1.25rem] text-sm font-semibold text-brand">
            {avis}
          </p>
          {creer ? (
            <FormulaireModele fin={() => setCreer(false)} />
          ) : (
            <button type="button" onClick={() => setCreer(true)} className={bouton.secondaire}>
              Enregistrer ces réglages
            </button>
          )}
          <Espace espace={espace} nom={nom} />
          <Link href="/outils/mes-modeles/" className={`${bouton.lien} block`}>
            Gérer les modèles et voir l’historique
          </Link>
        </>
      )}
    </div>
  );
}

/** Ligne de l'historique : outil, fichier, territoire, heure. */
export function LigneProduction({ p }: { p: Production }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 border-b border-border py-2 last:border-0">
      <Link href={p.outil} className="font-semibold hover:text-brand">
        {p.titre}
      </Link>
      <span className="text-xs text-muted">
        {quandEnClair(p.quand)}
        {p.territoire ? ` · ${p.territoire}` : ''}
      </span>
      <span className="w-full truncate text-xs text-muted" title={p.fichier}>
        {p.fichier}
      </span>
    </li>
  );
}

/** Page « Mes modèles et productions » : tous les modèles (appliquer, modifier, supprimer) et l'historique des téléchargements. */
export default function MesModeles() {
  const { etat, espace, nom, modeles, productions, supprimer, viderHistorique, recharger } = useModeles();
  const [edition, setEdition] = useState<string | null>(null);
  const [avis, setAvis] = useAvis();
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Mes modèles</h2>
          {etat === 'pret' && edition !== 'nouveau' && (
            <button type="button" onClick={() => setEdition('nouveau')} className={bouton.principal}>
              Nouveau modèle
            </button>
          )}
        </div>
        <EtatServeur etat={etat} recharger={recharger} />
        {etat === 'pret' && (
          <div className="space-y-3">
            <Espace espace={espace} nom={nom} />
            <p className="text-sm text-muted">
              Un modèle règle d’un clic le territoire de tous les outils, le format des images (Presse, Facebook, TikTok…) et le logo des outils qui le proposent simplement
              (Studio Presse, Actu, tableaux, observations en direct). Les autres outils gardent leur propre choix de logo.
            </p>
            {edition === 'nouveau' && <FormulaireModele fin={() => setEdition(null)} />}
            {modeles.length === 0 && edition !== 'nouveau' && <p className="text-sm">Aucun modèle pour l’instant.</p>}
            <ul className="grid gap-3 md:grid-cols-2">
              {modeles.map((m) =>
                edition === m.id ? (
                  <li key={m.id} className="md:col-span-2">
                    <FormulaireModele modele={m} fin={() => setEdition(null)} />
                  </li>
                ) : (
                  <li key={m.id} className="rounded-xl border border-border bg-bg p-3">
                    <p className="font-semibold">{m.nom}</p>
                    <p className="text-sm text-muted">{resume(m)}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          appliquerModele(m);
                          setAvis(`« ${m.nom} » appliqué : les outils que vous ouvrez le reprennent.`);
                        }}
                        className={bouton.principal}
                      >
                        Appliquer
                      </button>
                      <button type="button" onClick={() => setEdition(m.id)} className={bouton.secondaire}>
                        Modifier
                      </button>
                      <button type="button" onClick={() => window.confirm(`Supprimer le modèle « ${m.nom} » ?`) && void supprimer(m.id)} className={bouton.secondaire}>
                        Supprimer
                      </button>
                    </div>
                  </li>
                )
              )}
            </ul>
            <p aria-live="polite" className="min-h-[1.25rem] text-sm font-semibold text-brand">
              {avis}
            </p>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Mes productions</h2>
          {etat === 'pret' && productions.length > 0 && (
            <button type="button" onClick={() => window.confirm('Vider tout l’historique des productions ?') && void viderHistorique()} className={bouton.secondaire}>
              Vider l’historique
            </button>
          )}
        </div>
        {etat === 'pret' &&
          (productions.length === 0 ? (
            <p className="text-sm text-muted">Les images et vidéos téléchargées depuis les outils s’ajoutent ici, avec l’outil, le territoire et l’heure.</p>
          ) : (
            <>
              <p className="mb-2 text-xs text-muted">{productions.length === 1 ? 'Le dernier téléchargement' : `Les ${productions.length} derniers téléchargements`}. Cliquez sur un outil pour le rouvrir.</p>
              <ul className="text-sm">
                {productions.map((p) => (
                  <LigneProduction key={`${p.quand}-${p.fichier}`} p={p} />
                ))}
              </ul>
            </>
          ))}
        {etat !== 'pret' && <EtatServeur etat={etat} recharger={recharger} />}
      </section>
    </div>
  );
}

/** Aperçu du tableau de bord : modèles à appliquer d'un clic et dernières productions. */
export function ApercuModeles() {
  const { etat, modeles, productions, recharger } = useModeles();
  const [avis, setAvis] = useAvis();
  if (etat !== 'pret') return <EtatServeur etat={etat} recharger={recharger} />;
  return (
    <div className="space-y-3">
      {modeles.length === 0 ? (
        <p className="text-sm text-muted">
          Enregistrez vos réglages habituels (territoire, logo, format) par journal ou par réseau.{' '}
          <Link href="/outils/mes-modeles/" className={bouton.lien}>
            Créer un modèle
          </Link>
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Appliquer un modèle">
          {modeles.map((m) => (
            <button
              key={m.id}
              type="button"
              title={resume(m)}
              onClick={() => {
                appliquerModele(m);
                setAvis(`« ${m.nom} » appliqué`);
              }}
              className="rounded-full border border-border bg-bg px-3 py-1 text-[13px] font-semibold hover:border-brand"
            >
              {m.nom}
            </button>
          ))}
        </div>
      )}
      {avis && (
        <p aria-live="polite" className="text-sm font-semibold text-brand">
          {avis}
        </p>
      )}
      {productions.length > 0 && (
        <ul className="text-sm">
          {productions.slice(0, 4).map((p) => (
            <LigneProduction key={`${p.quand}-${p.fichier}`} p={p} />
          ))}
        </ul>
      )}
    </div>
  );
}
