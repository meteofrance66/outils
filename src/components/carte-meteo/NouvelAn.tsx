'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche, type Dessin } from './AfficheFiche';
import { lire } from './ChoixStation';
import { dessinerNouvelAn, dessinerPression, type VueNouvelAn } from '@/lib/carte-meteo/nouvel-an-dessin';
import { bilanNouvelAn, bilanPression, indicePression, sourceNouvelAn, sourcePression, sousNouvelAn, sousPression, texteNouvelAn, textePression, titreNouvelAn, titrePression, type FichierNouvelAn, type FichierPression, type PrevisionNouvelAn } from '@/lib/carte-meteo/nouvel-an';

/** Les années de la branche de données remplacent celles du site quand elles vont plus loin (1er janvier ajouté début janvier). */
function plusRecent<F extends { annees: { a: number }[] }>(f: F, annees: F['annees'] | null | undefined): F {
  const fin = (l: { a: number }[]) => l.reduce((m, x) => Math.max(m, x.a), 0);
  return annees && annees.length >= f.annees.length && fin(annees) > fin(f.annees) ? { ...f, annees } : f;
}

let promesse: Promise<{ fichier: FichierNouvelAn; prevision: PrevisionNouvelAn | null }> | null = null;
/** Les jours de l'An mesurés depuis 1950 et la prévision du prochain (nulle hors saison ou si les modèles ne répondent pas). */
export const chargerNouvelAn = () =>
  (promesse ??= Promise.all([
    lire<FichierNouvelAn>('/nouvel-an.json'),
    fetch('/api/nouvel-an/').then((r) => r.json() as Promise<{ prevision: PrevisionNouvelAn | null; annees?: FichierNouvelAn['annees'] | null }>).catch(() => null),
  ]).then(([fichier, api]) => ({ fichier: plusRecent(fichier, api?.annees), prevision: api?.prevision ?? null })).catch((e) => {
    promesse = null;
    throw e;
  }));

let promessePression: Promise<FichierPression> | null = null;
/** Mesures livrées avec le site ; la prévision la plus récente vient de l'API (refaite deux fois par jour en fin d'année). */
const chargerPression = () => (promessePression ??= Promise.all([
  lire<FichierPression>('/nouvel-an-pression.json'),
  fetch('/api/nouvel-an-pression/').then((r) => r.json() as Promise<{ prevision: FichierPression['prevision']; annees?: FichierPression['annees'] | null }>).catch(() => null),
]).then(([f0, api]) => {
  const f = plusRecent(f0, api?.annees);
  const p = api?.prevision;
  return p && (!f.prevision || p.passage > f.prevision.passage) ? { ...f, prevision: p } : f;
}).catch((e) => {
  promessePression = null;
  throw e;
}));

/** « Le Nouvel An le plus perturbé » : indice de perturbation de chaque 1er janvier depuis 1950 (France), avec la prévision du prochain. */
export default function NouvelAn({ logoId, miniature }: { logoId: string; miniature?: boolean }) {
  const [donnees, setDonnees] = useState<Awaited<ReturnType<typeof chargerNouvelAn>> | null>(null);
  const [erreur, setErreur] = useState('');
  const [combien, setCombien] = useState(10);
  const [avecPrevision, setAvecPrevision] = useState(true);
  const [vue, setVue] = useState<VueNouvelAn>('classement');
  const [indice, setIndice] = useState<'stations' | 'pression'>('stations');
  const [cinq, setCinq] = useState(false);
  const [pression, setPression] = useState<FichierPression | null>(null);
  useEffect(() => {
    if (indice !== 'pression' || pression) return;
    let actif = true;
    chargerPression().then((f) => actif && setPression(f), () => actif && setErreur('Indice des cartes de pression momentanément indisponible.'));
    return () => {
      actif = false;
    };
  }, [indice, pression]);
  const bp = useMemo(() => (pression ? bilanPression(pression, avecPrevision, combien) : null), [pression, avecPrevision, combien]);
  useEffect(() => {
    let actif = true;
    chargerNouvelAn().then((d) => actif && setDonnees(d), () => actif && setErreur('Mesures des jours de l’An momentanément indisponibles.'));
    return () => {
      actif = false;
    };
  }, []);
  const b = useMemo(() => (donnees ? bilanNouvelAn(donnees.fichier, avecPrevision ? donnees.prevision : null, combien, cinq) : null), [donnees, avecPrevision, combien, cinq]);
  const dessiner = useCallback<Dessin>((ctx, mise, hab, textes, ratio, t) => dessinerNouvelAn(ctx, b!, mise, hab, textes, ratio, t, vue), [b, vue]);
  const dessinerP = useCallback<Dessin>((ctx, mise, hab, textes, ratio, t) => dessinerPression(ctx, bp!, mise, hab, textes, ratio, t, vue), [bp, vue]);
  const surPression = indice === 'pression';
  const cellule = 'px-2 py-1';

  return (
    <AfficheFiche
      dessiner={surPression ? bp && dessinerP : b && dessiner}
      aJour={surPression ? !!bp : !!b}
      titre={surPression ? (bp ? titrePression(bp) : '') : b ? titreNouvelAn(b) : ''}
      sous={surPression ? sousPression : sousNouvelAn(cinq)}
      source={surPression ? (bp ? sourcePression(bp) : '') : b ? sourceNouvelAn(b) : ''}
      nom={`nouvel an perturbe${surPression ? ' pression' : ''}${b?.prevu ? ` ${b.prevu.a}` : ''}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={surPression ? (bp ? textePression(bp) : '') : b ? texteNouvelAn(b) : ''}
      reglages={
        <>
          <label className="text-sm font-medium">
            <span className="mb-1 block">Indice</span>
            <select className={champFiche} value={indice} onChange={(e) => setIndice(e.target.value as 'stations' | 'pression')}>
              <option value="stations">Stations : vent, pluie, neige (0 à 100)</option>
              <option value="pression">Cartes de pression (0 = jour de l’An moyen)</option>
            </select>
          </label>
          {!surPression && (
            <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium">
              <input type="checkbox" checked={cinq} onChange={(e) => setCinq(e.target.checked)} />
              Compter la neige en plaine et le verglas dans l’indice
            </label>
          )}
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
      {surPression && bp && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm tabular-nums">
            <thead className="sticky top-0 bg-surface text-left">
              <tr>{['Rang', '1er janvier', 'Indice', 'Vent vers 5 500 m', 'Isobares (hPa pour 100 km)', 'Niveau 500 hPa'].map((x) => <th key={x} className={cellule}>{x}</th>)}</tr>
            </thead>
            <tbody>
              {bp.lignes.map((l, i) => (
                <tr key={l.a} className={`border-t border-border ${l.prevu ? 'font-bold text-[#e00020]' : ''}`}>
                  <td className={cellule}>{i + 1}</td>
                  <td className={cellule}>{l.a}{l.prevu ? ' (prévision)' : ''}</td>
                  <td className={cellule}>{indicePression(l.indice)}</td>
                  <td className={cellule}>{Math.round(l.vent500)} km/h</td>
                  <td className={cellule}>{l.isobares.toFixed(2).replace('.', ',')}</td>
                  <td className={cellule}>{Math.round(l.z500).toLocaleString('fr-FR')} m</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!surPression && b && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm tabular-nums">
            <thead className="sticky top-0 bg-surface text-left">
              <tr>{['Rang', '1er janvier', 'Indice', 'Rafales 60 km/h', 'Pluie 10 mm', 'Neige 10 cm (800 m et +)', 'Neige probable en plaine', 'Risque de verglas'].map((x) => <th key={x} className={cellule}>{x}</th>)}</tr>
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
                  <td className={cellule}>{l.plaine} %</td>
                  <td className={cellule}>{l.verglas} %</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {surPression && (
        <p className="max-w-3xl text-sm text-muted">
          Indice « cartes de pression » : sur la France, à 13h00, trois paramètres comptant chacun pour un tiers : l’altitude du niveau 500 hPa (vers 5 500 m ; plus elle est basse, plus l’air d’altitude est froid et dépressionnaire), la force du vent à ce niveau (courant-jet) et le resserrement des isobares au niveau de la mer (plus elles sont serrées, plus le vent peut souffler fort). Chacun est comparé à la moyenne et à la dispersion des 1er janvier depuis 1950 ; 0 = jour de l’An moyen. Mesures : réanalyse ERA5 (ECMWF, Copernicus). Prévision : modèle IFS de l’ECMWF{pression?.prevision ? `, passage du ${pression.prevision.passage.slice(8, 10)}/${pression.prevision.passage.slice(5, 7)} à ${Number(pression.prevision.passage.slice(11, 13)) + 1}h00` : ''}.
        </p>
      )}
      <p className={`max-w-3xl text-sm text-muted ${surPression ? 'hidden' : ''}`}>
        Indice de perturbation : la moyenne de trois parts, de 0 à 100 : les stations de Météo-France qui ont mesuré une rafale de 60 km/h ou plus le 1er janvier, celles qui ont reçu 10 mm de pluie ou plus (de 7h00 le 1er à 7h00 le 2), et celles de 800 m et plus avec 10 cm de
        neige fraîche ou plus. À côté (ou dans l’indice, case cochée : cinq parts au lieu de trois) : la neige probable en plaine, stations sous 500 m avec 1 mm de précipitations ou plus et une maxi de 2°C ou moins, et le risque de verglas, précipitations de 0,5 mm ou plus avec une minimale de 0°C ou moins. Ce sont des indicateurs calculés : la neige en plaine n’est mesurée que par peu de stations (et avant 2010, la plupart n’écrivaient rien les jours sans neige), le verglas ne l’est pas du tout. Il y avait moins de stations dans les années 1950 (une centaine pour le vent, une dizaine en montagne), d’où des parts moins sûres. La prévision applique les mêmes seuils aux modèles ARPEGE et CEP, sur un point par carré de 10 km : c’est un
        ordre de grandeur, qui peut encore changer.
      </p>
    </AfficheFiche>
  );
}
