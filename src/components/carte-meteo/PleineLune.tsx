'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche } from './AfficheFiche';
import type { useZone } from './ChoixZone';
import { sourcePleineLune, sousPleineLune, textePleineLune, titrePleineLune, type PleineLune as Donnees } from '@/lib/carte-meteo/pleine-lune';
import { dessinateurPleineLune, DUREE_PLEINE_LUNE } from '@/lib/carte-meteo/pleine-lune-dessin';

/** Photo de la Lune (NASA/GSFC/ASU, domaine public), chargée une fois pour toutes les affiches. */
let photo: Promise<HTMLImageElement | null> | null = null;
function chargerPhoto() {
  photo ??= new Promise((ok) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => ok(null);
    im.src = '/studio/lune.jpg';
  });
  return photo;
}

/** « Pleine Lune » : la prochaine, son nom, l'heure de son lever dans les villes de la zone et le ciel prévu (JPG, MP4, GIF). */
export default function PleineLune({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const cle = zone.zone;
  const [donnees, setDonnees] = useState<Record<string, Donnees[]>>({});
  const [erreur, setErreur] = useState('');
  const [rang, setRang] = useState(0);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let actif = true;
    chargerPhoto().then((im) => actif && setImage(im));
    return () => {
      actif = false;
    };
  }, []);
  useEffect(() => {
    if (donnees[cle]) return;
    let actif = true;
    setErreur('');
    fetch(`/api/pleine-lune/?zone=${encodeURIComponent(cle)}`)
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as { lunes?: Donnees[]; erreur?: string };
        if (!r.ok || !j.lunes?.length) throw new Error(j.erreur ?? 'Pleine Lune momentanément indisponible.');
        if (actif) setDonnees((x) => ({ ...x, [cle]: j.lunes! }));
      })
      .catch((e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [cle, donnees]);
  const lunes = donnees[cle] ?? null;
  const l = lunes ? (lunes[Math.min(rang, lunes.length - 1)] ?? null) : null;
  const dessiner = useMemo(() => (l ? dessinateurPleineLune(l, image) : null), [l, image]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_PLEINE_LUNE}
      aJour={!!dessiner}
      titre={l ? titrePleineLune(l) : 'Pleine Lune'}
      sous={l ? sousPleineLune(l) : ''}
      source={l ? sourcePleineLune(l) : ''}
      nom={l ? `pleine-lune ${zone.nomFichier} ${l.soir}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={l ? textePleineLune(l) : ''}
      reglages={
        lunes && (
          <div className="flex w-full flex-col gap-2">
            <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-sm">
              Pleine Lune
              <select className={`${champFiche} max-w-full`} value={rang} onChange={(e) => setRang(Number(e.target.value))}>
                {lunes.map((x, k) => (
                  <option key={x.instant} value={k}>{`${x.soirTexte} ${x.annee} : ${x.nom}${x.rang ? ` (la plus ${x.rang} de l’année)` : ''}`}</option>
                ))}
              </select>
            </label>
            {l?.eclipse && <p className="text-sm font-semibold text-amber-700 dark:text-amber-400">Attention : {l.eclipse}</p>}
          </div>
        )
      }
    >
      <p className="max-w-3xl text-sm text-muted">
        La prochaine pleine Lune, son nom traditionnel et l’heure de son lever dans les villes du territoire choisi en haut de la page, le soir où elle se lève au plus près du coucher du Soleil. À moins de 15 jours, l’affiche ajoute le ciel prévu pendant les 3 heures qui suivent le lever. La Lune est dessinée à sa taille apparente : la plus proche de l’année paraît 13 % plus grosse que la plus lointaine. À publier 2 ou 3 jours avant.
      </p>
    </AfficheFiche>
  );
}
