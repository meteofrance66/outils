'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { dansLieu } from '@/lib/carte-meteo/liste';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurPalmares } from '@/lib/carte-meteo/affiche-tableau';
import { MOIS_FR } from '@/lib/carte-meteo/bilans-temperature';
import type { ReponseTemperature } from '@/lib/carte-meteo/obs-temperature';
import { ALTITUDES_PALMARES, DEBUTS_PALMARES, degPalmares, NB_PALMARES, nomPalmares, palmares, quandPalmares, sourcePalmares, sousPalmares, textePalmares, titrePalmares, type FichierPalmares, type LignePalmares, type SensPalmares } from '@/lib/carte-meteo/palmares';

const jourParis = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const moisCourant = () => Number(jourParis(0).slice(5, 7));
const maj = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

/** « Palmarès des températures » : les plus hautes ou les plus basses d'un mois, en France, dans une région ou un département (JPG, MP4, GIF). */
export default function Palmares({ zone, logoId, miniature, sensDepart = 'x' }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean; sensDepart?: SensPalmares }) {
  const [mois, setMois] = useState(moisCourant);
  const [sens, setSens] = useState<SensPalmares>(sensDepart);
  const [nb, setNb] = useState(12);
  const [unique, setUnique] = useState(sensDepart === 'n');
  const [depuis, setDepuis] = useState(0);
  const [alt, setAlt] = useState(ALTITUDES_PALMARES[0][0]);
  const [direct, setDirect] = useState(true);
  const [recu, setRecu] = useState<{ cle: string; f: FichierPalmares } | null>(null);
  const [vives, setVives] = useState<{ sens: SensPalmares; lignes: LignePalmares[] } | null>(null);
  const [erreur, setErreur] = useState('');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const { selection, lieu: nomLieu, niveau } = useZoneAffiche(zone, contours);
  const lieu = dansLieu(nomLieu);

  const cle = `mois=${mois}&alt=${alt}&depuis=${depuis}`;
  useEffect(() => {
    let actif = true;
    setErreur('');
    lire<FichierPalmares>(`/api/palmares/?${cle}`).then((f) => actif && setRecu({ cle, f }), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [cle]);
  // Mesures d'hier et du jour, pas encore dans les fichiers officiels : seulement pour le mois en cours.
  useEffect(() => {
    let actif = true;
    if (mois !== moisCourant()) {
      setVives({ sens, lignes: [] });
      return;
    }
    const mode = sens === 'x' ? 'maxi' : 'mini';
    Promise.all([0, -1].map((j) => lire<ReponseTemperature>(`/api/carte-meteo/observations-temperature/?mode=${mode}&jour=${j}`).catch(() => null))).then((rr) => {
      if (!actif) return;
      const lignes = rr.flatMap((r) => (r && Number(r.jour.slice(5, 7)) === mois ? r.stations.map((s): LignePalmares => ({ v: s.v, jour: r.jour, nom: nomPalmares(s.nom), dep: s.dep, alt: s.alt ?? 0, recente: true })) : []));
      setVives({ sens, lignes });
    });
    return () => {
      actif = false;
    };
  }, [mois, sens]);

  const pret = recu?.cle === cle && vives?.sens === sens;
  const p = useMemo(
    () => (pret && recu && vives && selection.size ? palmares(recu.f, { sens, nb, deps: niveau === 'france' ? null : selection, depuis, unique, altMax: alt }, direct ? vives.lignes : [], direct ? jourParis(-1) : undefined) : null),
    [pret, recu, vives, sens, nb, niveau, selection, depuis, unique, alt, direct],
  );
  const lignes = p?.lignes.length ? p.lignes : null;
  const dessiner = useMemo(() => (p && p.lignes.length ? dessinateurPalmares(p.lignes, p.hors, sens, `Mois de ${MOIS_FR[mois - 1]}`.replace(/de (?=[ao])/, 'd’')) : null), [p, sens, mois]);
  const recent = !!(p && (p.hors || p.lignes.some((l) => l.recente)));
  const source = recu ? sourcePalmares(recu.f, recent) : '';
  const choix = 'flex w-fit items-center gap-2 text-sm font-medium';

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={titrePalmares(sens, mois - 1, lieu)}
      sous={lignes ? sousPalmares(lignes, depuis, unique, sens, alt) : ''}
      source={source}
      nom={`palmares ${sens === 'x' ? 'chaleur' : 'froid'} ${MOIS_FR[mois - 1]} ${niveau === 'france' ? 'france' : lieu}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (p && !lignes ? 'Aucune valeur vérifiée pour ces réglages. Choisissez une zone plus grande ou toutes les années.' : '')}
      texte={lignes && p ? textePalmares(lignes, p.hors, sens, mois - 1, lieu, source) : ''}
      reglages={<>
        <div role="group" aria-label="Palmarès" className="flex flex-wrap gap-1.5">
          {([['x', '🔥 Les plus élevées'], ['n', '❄️ Les plus basses']] as const).map(([k, l]) => (
            <button key={k} type="button" className={boutonFiche(sens === k)} aria-pressed={sens === k} onClick={() => { setSens(k); setUnique(k === 'n'); }}>{l}</button>
          ))}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Mois</span>
          <select className={champFiche} value={mois} onChange={(e) => setMois(Number(e.target.value))}>
            {MOIS_FR.map((m, i) => <option key={m} value={i + 1}>{maj(m)}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Lignes</span>
          <select className={champFiche} value={nb} onChange={(e) => setNb(Number(e.target.value))}>
            {NB_PALMARES.map((n) => <option key={n} value={n}>{n} valeurs</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Années</span>
          <select className={champFiche} value={depuis} onChange={(e) => setDepuis(Number(e.target.value))}>
            <option value={0}>Toutes</option>
            {DEBUTS_PALMARES.filter(Boolean).map((a) => <option key={a} value={a}>Depuis {a}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">⛰️ Stations de montagne</span>
          <select className={champFiche} value={alt} onChange={(e) => setAlt(Number(e.target.value))}>
            {ALTITUDES_PALMARES.map(([a, l]) => <option key={a} value={a}>{l}</option>)}
          </select>
        </label>
        <div className="grid gap-1.5">
          <label className={choix}><input type="checkbox" checked={unique} onChange={(e) => setUnique(e.target.checked)} />Une seule ligne par ville</label>
          <label className={choix}><input type="checkbox" checked={direct} onChange={(e) => setDirect(e.target.checked)} />Comparer avec hier et aujourd’hui (ligne dorée)</label>
        </div>
      </>}
    >
      {lignes && (
        <div className="max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-surface text-left"><tr>{['Rang', 'Température', 'Ville ou station', 'Date', 'Altitude'].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={`${l.nom}${l.dep}${l.jour}`} className="border-t border-border">
                  <td className="p-2">{l.rang}</td>
                  <td className="p-2 font-semibold">{degPalmares(l.v)}</td>
                  <td className="p-2">{l.nom} ({l.dep})</td>
                  <td className="p-2">{quandPalmares(l).slice(3)}{l.recente ? ' (provisoire)' : ''}</td>
                  <td className="p-2">{l.alt} m</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Toutes les stations de Météo-France, ouvertes ou fermées, depuis le début de leurs mesures. Une valeur n’est gardée que si d’autres stations du département ou une station voisine la confirment ce jour-là : les mesures très anciennes et isolées ne sont donc pas montrées. Les sommets (plus de 2 200 m) sont laissés de côté. Une ligne
        dorée est une mesure d’hier ou d’aujourd’hui, provisoire tant que Météo-France ne l’a pas validée. Ce classement ne remplace pas la liste officielle des records.
      </p>
    </AfficheFiche>
  );
}
