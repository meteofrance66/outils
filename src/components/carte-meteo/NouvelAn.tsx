'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche, type Dessin } from './AfficheFiche';
import { lire } from './ChoixStation';
import { dessinerNouvelAn, type VueNouvelAn } from '@/lib/carte-meteo/nouvel-an-dessin';
import { bilanNouvelAn, sourceNouvelAn, sousNouvelAn, texteNouvelAn, titreNouvelAn, type FichierNouvelAn, type PrevisionNouvelAn } from '@/lib/carte-meteo/nouvel-an';

let promesse: Promise<{ fichier: FichierNouvelAn; prevision: PrevisionNouvelAn | null }> | null = null;
/** Les jours de l'An mesurés depuis 1950 et la prévision du prochain (nulle hors saison ou si les modèles ne répondent pas). */
export const chargerNouvelAn = () =>
  (promesse ??= Promise.all([
    lire<FichierNouvelAn>('/nouvel-an.json'),
    fetch('/api/nouvel-an/').then((r) => r.json() as Promise<{ prevision: PrevisionNouvelAn | null }>).then((x) => x.prevision).catch(() => null),
  ]).then(([fichier, prevision]) => ({ fichier, prevision })).catch((e) => {
    promesse = null;
    throw e;
  }));

/** « Le Nouvel An le plus perturbé » : indice de perturbation de chaque 1er janvier depuis 1950 (France), avec la prévision du prochain. */
export default function NouvelAn({ logoId, miniature }: { logoId: string; miniature?: boolean }) {
  const [donnees, setDonnees] = useState<Awaited<ReturnType<typeof chargerNouvelAn>> | null>(null);
  const [erreur, setErreur] = useState('');
  const [combien, setCombien] = useState(10);
  const [avecPrevision, setAvecPrevision] = useState(true);
  const [vue, setVue] = useState<VueNouvelAn>('classement');
  useEffect(() => {
    let actif = true;
    chargerNouvelAn().then((d) => actif && setDonnees(d), () => actif && setErreur('Mesures des jours de l’An momentanément indisponibles.'));
    return () => {
      actif = false;
    };
  }, []);
  const b = useMemo(() => (donnees ? bilanNouvelAn(donnees.fichier, avecPrevision ? donnees.prevision : null, combien) : null), [donnees, avecPrevision, combien]);
  const dessiner = useCallback<Dessin>((ctx, mise, hab, textes, ratio, t) => dessinerNouvelAn(ctx, b!, mise, hab, textes, ratio, t, vue), [b, vue]);
  const cellule = 'px-2 py-1';

  return (
    <AfficheFiche
      dessiner={b && dessiner}
      aJour={!!b}
      titre={b ? titreNouvelAn(b) : ''}
      sous={sousNouvelAn}
      source={b ? sourceNouvelAn(b) : ''}
      nom={`nouvel an perturbe${b?.prevu ? ` ${b.prevu.a}` : ''}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={b ? texteNouvelAn(b) : ''}
      reglages={
        <>
          <label className="text-sm font-medium">
            <span className="mb-1 block">Graphique</span>
            <select className={champFiche} value={vue} onChange={(e) => setVue(e.target.value as VueNouvelAn)}>
              <option value="classement">Classement (les plus perturbés)</option>
              <option value="annees">Année par année depuis 1950</option>
            </select>
          </label>
          <label className="text-sm font-medium">
            <span className="mb-1 block">Années sur l’affiche</span>
            <select className={champFiche} value={combien} disabled={vue === 'annees'} onChange={(e) => setCombien(Number(e.target.value))}>
              {[5, 8, 10, 12].map((n) => <option key={n} value={n}>{n} années</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium">
            <input type="checkbox" checked={avecPrevision} disabled={!donnees?.prevision} onChange={(e) => setAvecPrevision(e.target.checked)} />
            {donnees?.prevision ? `Prévision du 1er janvier ${donnees.prevision.jour.slice(0, 4)}` : 'Prévision (du 18 décembre au 1er janvier)'}
          </label>
        </>
      }
    >
      {b && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm tabular-nums">
            <thead className="sticky top-0 bg-surface text-left">
              <tr>{['Rang', '1er janvier', 'Indice', 'Rafales 60 km/h', 'Pluie 10 mm', 'Neige 10 cm (800 m et +)'].map((x) => <th key={x} className={cellule}>{x}</th>)}</tr>
            </thead>
            <tbody>
              {b.lignes.map((l, i) => (
                <tr key={l.a} className={`border-t border-border ${l.prevu ? 'font-bold text-[#e00020]' : ''}`}>
                  <td className={cellule}>{i + 1}</td>
                  <td className={cellule}>{l.a}{l.prevu ? ' (prévision)' : ''}</td>
                  <td className={cellule}>{l.indice}</td>
                  <td className={cellule}>{l.vent} %</td>
                  <td className={cellule}>{l.pluie} %</td>
                  <td className={cellule}>{l.neige} %</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Indice de perturbation : la moyenne de trois parts, de 0 à 100 : les stations de Météo-France qui ont mesuré une rafale de 60 km/h ou plus le 1er janvier, celles qui ont reçu 10 mm de pluie ou plus (de 7h00 le 1er à 7h00 le 2), et celles de 800 m et plus avec 10 cm de
        neige fraîche ou plus. Il y avait moins de stations dans les années 1950 (une centaine pour le vent, une dizaine en montagne), d’où des parts moins sûres. La prévision applique les mêmes seuils aux modèles ARPEGE et CEP, sur un point par carré de 10 km : c’est un
        ordre de grandeur, qui peut encore changer.
      </p>
    </AfficheFiche>
  );
}
