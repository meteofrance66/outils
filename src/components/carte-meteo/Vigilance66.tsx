'use client';

import { useMemo, useState } from 'react';
import { dessinateurVigilance } from '@/lib/carte-meteo/affiche-vigilance';
import { NIVEAUX_VIGILANCE, type AfficheVigilance, type Vigilance66 as Donnees } from '@/lib/carte-meteo/vigilance-officielle';
import AfficheFiche from './AfficheFiche';

const OFFICIEL = 'https://vigilance.meteofrance.fr/';
const PASTILLE = ['', 'bg-green-700 text-white', 'bg-yellow-300 text-black', 'bg-orange-500 text-black', 'bg-red-700 text-white'];

function Affiche({ a }: { a: AfficheVigilance }) {
  const dessiner = useMemo(() => dessinateurVigilance(a), [a]);
  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour
      sansHabillage
      titre={a.titre}
      sous={a.quand}
      source={`Source : Météo-France, vigilance officielle. ${a.bulletin}. Heures de Paris.`}
      nom={`vigilance 66 ${a.dessin} ${NIVEAUX_VIGILANCE[a.niveau]}`}
      logoId=""
      erreur=""
      texte={a.texte}
      reglages={null}
    />
  );
}

/** Vigilance officielle du 66 : l'affiche se remplit seule avec le bulletin. Rien n'est inventé quand le bulletin manque. */
export default function Vigilance66({ v }: { v: Donnees | null }) {
  const [ouverte, setOuverte] = useState('');
  const lien = <a href={OFFICIEL} target="_blank" rel="noopener noreferrer" className="font-semibold underline">vigilance.meteofrance.fr ↗</a>;
  if (!v) return <section id="vigilance-66" aria-label="Vigilance du 66" className="rounded-xl border-2 border-orange-500 bg-surface p-4"><p role="alert"><b>⚠️ Vigilance du 66 illisible pour le moment.</b> Vérifiez {lien} avant de publier un jeu ou un duel.</p></section>;
  if (v.niveau < 2) return <section id="vigilance-66" aria-label="Vigilance du 66" className="rounded-xl border border-border bg-surface p-4 text-sm"><p>🟢 <b>66 : pas de vigilance particulière.</b> {v.bulletin}. À vérifier sur {lien}.</p></section>;
  const affiche = v.affiches.find((a) => a.id === ouverte);
  return (
    <section id="vigilance-66" aria-label="Vigilance du 66" className={`scroll-mt-36 rounded-xl border-2 bg-surface p-4 ${v.niveau === 2 ? 'border-yellow-400' : v.niveau === 3 ? 'border-orange-500' : 'border-red-700'}`}>
      <h2 className="text-2xl font-bold">🚨 Vigilance du 66</h2>
      <p className="mt-1 text-sm text-muted">{v.bulletin}. {v.niveau === 2 ? 'Le jaune est fréquent : gardez les publications d’alerte pour l’orange et le rouge.' : 'À publier tout de suite, sans humour. Pas de duel ni de jeu.'} Un nouveau bulletin peut tout changer : vérifiez {lien}.</p>
      <ul className="mt-3 grid gap-2">
        {v.affiches.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2">
            <span className={`rounded px-2 py-0.5 text-sm font-extrabold ${PASTILLE[a.niveau]}`}>{NIVEAUX_VIGILANCE[a.niveau]}</span>
            <b>{a.titre}</b><span className="text-sm">{a.quand}</span>
            <button type="button" aria-expanded={ouverte === a.id} onClick={() => setOuverte((o) => (o === a.id ? '' : a.id))} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700">{ouverte === a.id ? 'Fermer l’affiche' : '🖼️ Affiche d’alerte'}</button>
          </li>
        ))}
        {v.autres.map((a) => (
          <li key={a.nom} className="flex flex-wrap items-center gap-2">
            <span className={`rounded px-2 py-0.5 text-sm font-extrabold ${PASTILLE[a.niveau]}`}>{NIVEAUX_VIGILANCE[a.niveau]}</span>
            <b className="first-letter:uppercase">{a.nom}</b><span className="text-sm">{a.quand}. Pas d’affiche : relayez la carte officielle.</span>
          </li>
        ))}
      </ul>
      {affiche && <div className="mt-4"><Affiche a={affiche} /></div>}
    </section>
  );
}
