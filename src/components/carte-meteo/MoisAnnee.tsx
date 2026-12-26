'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import type { useZone } from './ChoixZone';
import { useZoneAffiche } from './useZoneAffiche';
import { lireJson } from '@/lib/carte-meteo/lire-json';
import { couleurMois, ecrireP, ecrireT, nomMois, sourceMois, sousMois, texteMois, titreMois, villesMois, VUES_MOIS, type FichierMois, type VueMois } from '@/lib/carte-meteo/mois-annee';
import { dessinateurMois } from '@/lib/carte-meteo/mois-annee-dessin';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

/** `deps` vide : toute la France. `leger` : les chiffres de la zone seulement (liste des sujets). */
export async function chargerMois(deps: string, leger = false): Promise<FichierMois> {
  const r = await fetch(`/api/mois-annee/?deps=${deps}${leger ? '&leger=1' : ''}`);
  if (!r.ok) throw new Error('Bilan mois par mois momentanément indisponible.');
  return lireJson<FichierMois>(r);
}

/** « L'année mois par mois » : douze petites cartes de température ou de pluie (JPG, MP4, GIF). */
export default function MoisAnnee({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [recu, setRecu] = useState<{ deps: string; f: FichierMois } | null>(null);
  const [erreur, setErreur] = useState('');
  const [vue, setVue] = useState<VueMois>('temperature');
  const [nomVille, setNomVille] = useState('');
  const [nbVilles, setNbVilles] = useState(15);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  const deps = niveau === 'france' ? '' : [...selection].sort().join(',');
  useEffect(() => {
    let actif = true;
    setErreur('');
    chargerMois(deps).then((f) => actif && setRecu({ deps, f }), () => actif && setErreur('Bilan mois par mois momentanément indisponible.'));
    return () => {
      actif = false;
    };
  }, [deps]);

  const f = recu?.deps === deps ? recu.f : null;
  const villes = useMemo(() => (f ? villesMois(f, VILLES_REPERES, (d) => niveau === 'france' || selection.has(d)) : []), [f, niveau, selection]);
  const ville = nomVille === 'aucune' ? null : (villes.find((v) => v.nom === nomVille) ?? villes[0] ?? null);
  const dessiner = useMemo(
    () => (f && contours.length ? dessinateurMois({ fichier: f, vue, ville, fond: { france: contours, selection: niveau === 'france' ? new Set(contours.map((c) => c.code)) : selection, terres: [], frontieres: [], boite } }) : null),
    [f, contours, vue, ville, selection, boite, niveau]
  );

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={f ? titreMois(f, vue, lieu) : ''}
      sous={f ? sousMois(f) : ''}
      source={f ? sourceMois(f) : ''}
      nom={f ? `${f.annee} mois par mois ${niveau === 'france' ? 'france' : lieu} ${vue}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={f ? texteMois(f, villes, lieu) : ''}
      reglages={
        <>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Couleurs des cartes</span>
          <select className={champFiche} value={vue} onChange={(e) => setVue(e.target.value as VueMois)}>
            {VUES_MOIS.map((v) => <option key={v.id} value={v.id}>{v.nom}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Ville sous chaque carte</span>
          <select className={champFiche} value={ville?.nom ?? 'aucune'} onChange={(e) => setNomVille(e.target.value)}>
            {villes.map((v) => <option key={v.nom} value={v.nom}>{v.nom}</option>)}
            <option value="aucune">Aucune</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Villes dans le tableau</span>
          <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} villes</option>)}
          </select>
        </label>
        </>
      }
    >
      {f && villes.length > 0 && (
        <div className="max-h-96 overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville</th>{f.mois.map((m) => <th key={m.du} className="p-2">{nomMois(m)}</th>)}</tr></thead>
            <tbody>
              {villes.slice(0, nbVilles).map((v) => (
                <tr key={v.nom} className="border-t border-border">
                  <td className="p-2 font-semibold">{v.nom} ({v.dep})</td>
                  {f.mois.map((m, i) => (
                    <td key={m.du} className="whitespace-nowrap p-2" style={{ boxShadow: `inset 4px 0 ${couleurMois(vue, vue === 'pluie' ? v.p[i] : v.t[i])}` }}>{ecrireT(v.t[i])}<br />{ecrireP(v.p[i])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Comment lire la carte : une petite carte par mois. Les couleurs disent si le mois a été plus chaud ou plus froid (ou plus sec, ou plus arrosé) qu’un mois normal, c’est-à-dire la moyenne de ce mois de 1991 à 2020. Sous chaque carte, les deux cases donnent la moyenne de la zone : la température (thermomètre) et la pluie (goutte). « −40 % » veut dire
        qu’il a manqué 40 % de la pluie habituelle ; « +100 % », qu’il est tombé le double. « Record » : jamais aussi chaud ou froid (ou sec, ou arrosé) pour ce mois dans la zone depuis 1959. Le mois en cours est comparé aux mêmes jours des autres années et n’a pas encore de record. Ces moyennes viennent de l’analyse de Météo-France, qui
        contrôle et recoupe toutes les stations : une mesure fausse ne peut pas créer un record. Mise à jour chaque nuit ; en janvier et février, la carte montre l’année qui vient de finir.
      </p>
    </AfficheFiche>
  );
}
